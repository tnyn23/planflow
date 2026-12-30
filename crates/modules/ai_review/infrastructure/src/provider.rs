// Adapter goi LLM that qua HTTP (ureq): Gemini API, OpenAI/OpenRouter-compatible va Ollama local
use std::time::{Duration, Instant};

use serde_json::{json, Value};

use planflow_ai_review_application::{
    AiCompletionProvider, AiCompletionRequest, AiCompletionResponse,
};
use planflow_building_blocks_domain::{DomainError, DomainResult};

const CONNECT_TIMEOUT_SECS: u64 = 10;
const REQUEST_TIMEOUT_SECS: u64 = 60;

#[derive(Debug, Default, Clone, Copy)]
pub struct MultiProviderAiClient;

impl MultiProviderAiClient {
    fn build_agent() -> ureq::Agent {
        ureq::AgentBuilder::new()
            .timeout_connect(Duration::from_secs(CONNECT_TIMEOUT_SECS))
            .timeout(Duration::from_secs(REQUEST_TIMEOUT_SECS))
            .build()
    }

    fn sanitize_error(raw: &str, api_key: Option<&str>) -> String {
        match api_key {
            Some(key) if !key.is_empty() => raw.replace(key, "[REDACTED]"),
            _ => raw.to_string(),
        }
    }

    fn call_gemini(
        agent: &ureq::Agent,
        req: &AiCompletionRequest,
    ) -> DomainResult<AiCompletionResponse> {
        let api_key = req.api_key.as_deref().ok_or_else(|| {
            DomainError::validation("AI_MISSING_KEY", "Chưa cấu hình Gemini API Key.")
        })?;
        let base = if req.base_url.trim().is_empty() {
            "https://generativelanguage.googleapis.com/v1beta"
        } else {
            req.base_url.trim().trim_end_matches('/')
        };

        let mut parts = vec![json!({ "text": req.user_prompt })];
        if let Some(ref audio) = req.audio_attachment {
            parts.push(json!({
                "inline_data": {
                    "mime_type": audio.mime_type,
                    "data": audio.base64_data,
                }
            }));
        }

        let mut gen_cfg = json!({
            "temperature": 0.35
        });
        if req.expect_json {
            gen_cfg["responseMimeType"] = json!("application/json");
        }

        let body = json!({
            "system_instruction": {
                "parts": [{ "text": req.system_prompt }]
            },
            "contents": [{
                "role": "user",
                "parts": parts
            }],
            "generationConfig": gen_cfg
        });

        // Truyen API key qua header x-goog-api-key (khong dat trong URL de tranh lo trong log)
        // Tu dong thu lai voi backoff khi Google bao 503/429 qua tai tam thoi va failover 2 chieu giua 3.5-flash-lite <-> 3.5-flash
        let requested_model = req.model.trim();
        let mut candidate_models = vec![requested_model.to_string()];
        if requested_model == "gemini-3.5-flash" {
            candidate_models.push("gemini-3.5-flash-lite".to_string());
        } else if requested_model == "gemini-3.5-flash-lite" {
            candidate_models.push("gemini-3.5-flash".to_string());
        }

        let started = Instant::now();
        let mut last_err: Option<DomainError> = None;
        let mut ok_response: Option<ureq::Response> = None;

        'outer: for (model_idx, model_name) in candidate_models.iter().enumerate() {
            let attempt_url = format!("{base}/models/{model_name}:generateContent");
            let max_attempts: u8 = if model_idx == 0 { 2 } else { 1 };
            for attempt in 0..max_attempts {
                match agent
                    .post(&attempt_url)
                    .set("Content-Type", "application/json")
                    .set("x-goog-api-key", api_key)
                    .send_json(body.clone())
                {
                    Ok(resp) => {
                        ok_response = Some(resp);
                        break 'outer;
                    }
                    Err(ureq::Error::Status(code, resp)) if code == 503 || code == 429 => {
                        let err = Self::map_ureq_err(
                            "Gemini",
                            ureq::Error::Status(code, resp),
                            Some(api_key),
                        );
                        last_err = Some(err);
                        if attempt + 1 < max_attempts {
                            std::thread::sleep(Duration::from_millis(1200));
                        }
                    }
                    Err(ureq::Error::Status(404, resp)) if model_idx > 0 => {
                        // Bo qua model du phong neu khong ton tai va giu loi 503/429 goc
                        let _ = resp.into_string();
                        break;
                    }
                    Err(err) => {
                        return Err(Self::map_ureq_err("Gemini", err, Some(api_key)));
                    }
                }
            }
        }

        let response = match ok_response {
            Some(r) => r,
            None => {
                return Err(last_err.unwrap_or_else(|| {
                    DomainError::unexpected("AI_HTTP_ERROR", "Gemini tạm thời quá tải (503).")
                }));
            }
        };

        let latency_ms = u64::try_from(started.elapsed().as_millis()).unwrap_or(u64::MAX);
        let payload: Value = response.into_json().map_err(|err| {
            DomainError::unexpected(
                "AI_PARSE_RESPONSE",
                format!("Gemini JSON parse error: {err}"),
            )
        })?;

        let content = extract_gemini_text(&payload);

        if content.trim().is_empty() {
            return Err(DomainError::unexpected(
                "AI_EMPTY_RESPONSE",
                "Gemini trả về phản hồi trống.",
            ));
        }

        let prompt_tokens = payload
            .pointer("/usageMetadata/promptTokenCount")
            .and_then(Value::as_i64)
            .unwrap_or(0);
        let completion_tokens = payload
            .pointer("/usageMetadata/candidatesTokenCount")
            .and_then(Value::as_i64)
            .unwrap_or(0);

        Ok(AiCompletionResponse {
            content,
            prompt_tokens,
            completion_tokens,
            latency_ms,
        })
    }

    fn call_openai_compatible(
        agent: &ureq::Agent,
        req: &AiCompletionRequest,
    ) -> DomainResult<AiCompletionResponse> {
        let api_key = req.api_key.as_deref().ok_or_else(|| {
            DomainError::validation(
                "AI_MISSING_KEY",
                "Chưa cấu hình OpenAI / OpenRouter API Key.",
            )
        })?;
        let base = if req.base_url.trim().is_empty() {
            "https://api.openai.com/v1"
        } else {
            req.base_url.trim().trim_end_matches('/')
        };
        let url = format!("{base}/chat/completions");

        let mut body = json!({
            "model": req.model.trim(),
            "temperature": 0.35,
            "messages": [
                { "role": "system", "content": req.system_prompt },
                { "role": "user", "content": req.user_prompt }
            ]
        });
        if req.expect_json {
            body["response_format"] = json!({ "type": "json_object" });
        }

        let started = Instant::now();
        let response = agent
            .post(&url)
            .set("Content-Type", "application/json")
            .set("Authorization", &format!("Bearer {api_key}"))
            .send_json(body)
            .map_err(|err| Self::map_ureq_err("OpenAI/OpenRouter", err, Some(api_key)))?;

        let latency_ms = u64::try_from(started.elapsed().as_millis()).unwrap_or(u64::MAX);
        let payload: Value = response.into_json().map_err(|err| {
            DomainError::unexpected(
                "AI_PARSE_RESPONSE",
                format!("OpenAI JSON parse error: {err}"),
            )
        })?;

        let content = payload
            .pointer("/choices/0/message/content")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string();

        if content.trim().is_empty() {
            return Err(DomainError::unexpected(
                "AI_EMPTY_RESPONSE",
                "OpenAI/OpenRouter trả về phản hồi trống.",
            ));
        }

        let prompt_tokens = payload
            .pointer("/usage/prompt_tokens")
            .and_then(Value::as_i64)
            .unwrap_or(0);
        let completion_tokens = payload
            .pointer("/usage/completion_tokens")
            .and_then(Value::as_i64)
            .unwrap_or(0);

        Ok(AiCompletionResponse {
            content,
            prompt_tokens,
            completion_tokens,
            latency_ms,
        })
    }

    fn call_ollama(
        agent: &ureq::Agent,
        req: &AiCompletionRequest,
    ) -> DomainResult<AiCompletionResponse> {
        let base = if req.base_url.trim().is_empty() {
            "http://127.0.0.1:11434"
        } else {
            req.base_url.trim().trim_end_matches('/')
        };
        let url = format!("{base}/api/chat");

        let mut body = json!({
            "model": req.model.trim(),
            "stream": false,
            "messages": [
                { "role": "system", "content": req.system_prompt },
                { "role": "user", "content": req.user_prompt }
            ]
        });
        if req.expect_json {
            body["format"] = json!("json");
        }

        let started = Instant::now();
        let response = agent
            .post(&url)
            .set("Content-Type", "application/json")
            .send_json(body)
            .map_err(|err| Self::map_ureq_err("Ollama", err, None))?;

        let latency_ms = u64::try_from(started.elapsed().as_millis()).unwrap_or(u64::MAX);
        let payload: Value = response.into_json().map_err(|err| {
            DomainError::unexpected(
                "AI_PARSE_RESPONSE",
                format!("Ollama JSON parse error: {err}"),
            )
        })?;

        let content = payload
            .pointer("/message/content")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string();

        if content.trim().is_empty() {
            return Err(DomainError::unexpected(
                "AI_EMPTY_RESPONSE",
                "Ollama trả về phản hồi trống.",
            ));
        }

        let prompt_tokens = payload
            .get("prompt_eval_count")
            .and_then(Value::as_i64)
            .unwrap_or(0);
        let completion_tokens = payload
            .get("eval_count")
            .and_then(Value::as_i64)
            .unwrap_or(0);

        Ok(AiCompletionResponse {
            content,
            prompt_tokens,
            completion_tokens,
            latency_ms,
        })
    }

    fn map_ureq_err(provider_name: &str, err: ureq::Error, api_key: Option<&str>) -> DomainError {
        match err {
            ureq::Error::Status(503, resp) => {
                let _ = resp.into_string();
                DomainError::unexpected(
                    "AI_OVERLOADED",
                    format!(
                        "Máy chủ {provider_name} đang quá tải tạm thời (HTTP 503). Hệ thống đã tự thử lại nhưng phía nhà cung cấp vẫn bận — vui lòng bấm Thử lại sau vài giây."
                    ),
                )
            }
            ureq::Error::Status(429, resp) => {
                let _ = resp.into_string();
                DomainError::unexpected(
                    "AI_RATE_LIMITED",
                    format!(
                        "{provider_name} tạm giới hạn lượt gọi/phút (HTTP 429). Vui lòng đợi khoảng 15–30 giây rồi thử lại."
                    ),
                )
            }
            ureq::Error::Status(code @ (401 | 403), resp) => {
                let _ = resp.into_string();
                DomainError::unexpected(
                    "AI_AUTH_ERROR",
                    format!(
                        "API Key của {provider_name} không hợp lệ hoặc bị từ chối (HTTP {code}). Hãy kiểm tra lại trong Cài đặt → Kết nối AI."
                    ),
                )
            }
            ureq::Error::Status(code, resp) => {
                let body = resp.into_string().unwrap_or_default();
                let snippet: String = body.chars().take(220).collect();
                let clean = Self::sanitize_error(&snippet, api_key);
                DomainError::unexpected(
                    "AI_HTTP_ERROR",
                    format!("{provider_name} lỗi HTTP {code}: {clean}"),
                )
            }
            ureq::Error::Transport(transport) => {
                let clean = Self::sanitize_error(&transport.to_string(), api_key);
                DomainError::unexpected(
                    "AI_NETWORK_ERROR",
                    format!("Không kết nối được {provider_name}: {clean}"),
                )
            }
        }
    }
}

impl AiCompletionProvider for MultiProviderAiClient {
    fn complete(&self, request: &AiCompletionRequest) -> DomainResult<AiCompletionResponse> {
        let agent = Self::build_agent();
        match request.provider.as_str() {
            "gemini" => Self::call_gemini(&agent, request),
            "openai_compatible" => Self::call_openai_compatible(&agent, request),
            "ollama" => Self::call_ollama(&agent, request),
            other => Err(DomainError::validation(
                "AI_UNSUPPORTED_PROVIDER",
                format!("Provider '{other}' is not configured for remote/local LLM calls."),
            )),
        }
    }
}

// Loc bo cac phan suy luan noi bo ("thought": true) cua model Gemini 2.5/3.5 de tranh lam hong JSON tra ve
fn extract_gemini_text(payload: &Value) -> String {
    let Some(parts) = payload
        .pointer("/candidates/0/content/parts")
        .and_then(Value::as_array)
    else {
        return String::new();
    };
    let visible: Vec<&str> = parts
        .iter()
        .filter(|p| !p.get("thought").and_then(Value::as_bool).unwrap_or(false))
        .filter_map(|p| p.get("text").and_then(Value::as_str))
        .collect();
    if !visible.is_empty() {
        return visible.join("\n");
    }
    parts
        .iter()
        .filter_map(|p| p.get("text").and_then(Value::as_str))
        .collect::<Vec<_>>()
        .join("\n")
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used)]
mod tests {
    use super::*;

    #[test]
    fn extract_gemini_text_skips_thinking_parts_for_clean_json() {
        let payload = json!({
            "candidates": [{
                "content": {
                    "parts": [
                        { "thought": true, "text": "Let me think through the steps carefully..." },
                        { "text": "{\"steps\":[{\"title\":\"Chốt phạm vi\"}]}" }
                    ]
                }
            }]
        });
        assert_eq!(
            extract_gemini_text(&payload),
            r#"{"steps":[{"title":"Chốt phạm vi"}]}"#
        );
    }
}
