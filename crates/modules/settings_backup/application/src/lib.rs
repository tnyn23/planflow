// Lop Application module SettingsBackup: doc/luu cau hinh theme, ngon ngu, ket noi AI va kho bi mat
use std::sync::Arc;

use serde::{Deserialize, Serialize};

use planflow_building_blocks_domain::{Clock, DomainError, DomainResult};
use planflow_settings_backup_domain::{
    AiConnectionConfig, AiPersonaTone, AiProviderKind, AppLanguage, AppSettings, SecretStore,
    SettingsRepository, ThemeMode,
};

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct AppSettingsDto {
    pub theme_mode: String,
    pub language: String,
    pub daily_capacity_minutes: i32,
    pub accent_hex: String,
    pub auto_classify_on_add: bool,
    pub sound_enabled: bool,
}

impl From<&AppSettings> for AppSettingsDto {
    fn from(s: &AppSettings) -> Self {
        Self {
            theme_mode: s.theme_mode.as_str().to_string(),
            language: s.language.as_str().to_string(),
            daily_capacity_minutes: s.daily_capacity_minutes,
            accent_hex: s.accent_hex.clone(),
            auto_classify_on_add: s.auto_classify_on_add,
            sound_enabled: s.sound_enabled,
        }
    }
}

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
pub struct UpdateSettingsRequest {
    pub theme_mode: Option<String>,
    pub language: Option<String>,
    pub daily_capacity_minutes: Option<i32>,
    pub accent_hex: Option<String>,
    pub auto_classify_on_add: Option<bool>,
    pub sound_enabled: Option<bool>,
}

// DTO tra ve UI: CHI cho biet da luu key hay chua (has_api_key), khong bao gio tra plaintext API key
#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct AiConfigDto {
    pub provider: String,
    pub model: String,
    pub base_url: String,
    pub daily_token_limit: i64,
    pub persona_tone: String,
    pub user_profile_md: String,
    pub custom_rules: Vec<String>,
    pub has_api_key: bool,
    pub gemini_has_key: bool,
    pub openai_has_key: bool,
}

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
pub struct UpdateAiConfigRequest {
    pub provider: Option<String>,
    pub model: Option<String>,
    pub base_url: Option<String>,
    pub daily_token_limit: Option<i64>,
    pub persona_tone: Option<String>,
    pub user_profile_md: Option<String>,
    pub custom_rules: Option<Vec<String>>,
}

pub trait SettingsModuleApi: Send + Sync {
    fn get_settings(&self) -> DomainResult<AppSettingsDto>;
    fn update_settings(&self, request: UpdateSettingsRequest) -> DomainResult<AppSettingsDto>;
    fn get_ai_config(&self) -> DomainResult<AiConfigDto>;
    fn update_ai_config(&self, request: UpdateAiConfigRequest) -> DomainResult<AiConfigDto>;
    fn set_ai_api_key(&self, provider: &str, api_key: &str) -> DomainResult<AiConfigDto>;
    fn clear_ai_api_key(&self, provider: &str) -> DomainResult<AiConfigDto>;
    // Chi dung noi bo giua cac module Rust (khong lo ra lenh Tauri IPC nao)
    fn get_ai_api_key(&self, provider: &str) -> DomainResult<Option<String>>;
    fn get_workspace_blob(&self, key: &str) -> DomainResult<Option<String>>;
    fn set_workspace_blob(&self, key: &str, value_json: &str) -> DomainResult<()>;
}

pub struct SettingsService {
    repository: Arc<dyn SettingsRepository>,
    secrets: Arc<dyn SecretStore>,
    clock: Arc<dyn Clock>,
}

impl std::fmt::Debug for SettingsService {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("SettingsService").finish_non_exhaustive()
    }
}

impl SettingsService {
    pub fn new(
        repository: Arc<dyn SettingsRepository>,
        secrets: Arc<dyn SecretStore>,
        clock: Arc<dyn Clock>,
    ) -> Self {
        Self {
            repository,
            secrets,
            clock,
        }
    }

    fn secret_account(provider: AiProviderKind) -> &'static str {
        match provider {
            AiProviderKind::Gemini => "ai_key_gemini",
            AiProviderKind::OpenAiCompatible => "ai_key_openai_compatible",
            AiProviderKind::Ollama => "ai_key_ollama",
            AiProviderKind::Offline => "ai_key_offline",
        }
    }

    fn to_ai_dto(&self, cfg: &AiConnectionConfig) -> DomainResult<AiConfigDto> {
        let gemini_has_key = self
            .secrets
            .get_secret(Self::secret_account(AiProviderKind::Gemini))?
            .is_some();
        let openai_has_key = self
            .secrets
            .get_secret(Self::secret_account(AiProviderKind::OpenAiCompatible))?
            .is_some();
        let has_api_key = match cfg.provider {
            AiProviderKind::Gemini => gemini_has_key,
            AiProviderKind::OpenAiCompatible => openai_has_key,
            AiProviderKind::Ollama | AiProviderKind::Offline => true,
        };
        Ok(AiConfigDto {
            provider: cfg.provider.as_str().to_string(),
            model: cfg.model.clone(),
            base_url: cfg.base_url.clone(),
            daily_token_limit: cfg.daily_token_limit,
            persona_tone: cfg.persona_tone.as_str().to_string(),
            user_profile_md: cfg.user_profile_md.clone(),
            custom_rules: cfg.custom_rules.clone(),
            has_api_key,
            gemini_has_key,
            openai_has_key,
        })
    }
}

impl SettingsModuleApi for SettingsService {
    fn get_settings(&self) -> DomainResult<AppSettingsDto> {
        let settings = self.repository.load()?;
        Ok(AppSettingsDto::from(&settings))
    }

    fn update_settings(&self, request: UpdateSettingsRequest) -> DomainResult<AppSettingsDto> {
        let mut current = self.repository.load()?;
        if let Some(ref mode) = request.theme_mode {
            current.theme_mode = ThemeMode::parse(mode)?;
        }
        if let Some(ref lang) = request.language {
            current.language = AppLanguage::parse(lang)?;
        }
        if let Some(cap) = request.daily_capacity_minutes {
            current.daily_capacity_minutes = cap;
        }
        if let Some(ref accent) = request.accent_hex {
            current.accent_hex = accent.trim().to_string();
        }
        if let Some(auto_cls) = request.auto_classify_on_add {
            current.auto_classify_on_add = auto_cls;
        }
        if let Some(sound) = request.sound_enabled {
            current.sound_enabled = sound;
        }
        current.validate()?;
        self.repository.save(&current, self.clock.now_utc_ms())?;
        Ok(AppSettingsDto::from(&current))
    }

    fn get_ai_config(&self) -> DomainResult<AiConfigDto> {
        let cfg = self.repository.load_ai_config()?;
        self.to_ai_dto(&cfg)
    }

    fn update_ai_config(&self, request: UpdateAiConfigRequest) -> DomainResult<AiConfigDto> {
        let mut current = self.repository.load_ai_config()?;
        if let Some(ref raw_provider) = request.provider {
            let next_provider = AiProviderKind::parse(raw_provider)?;
            if next_provider != current.provider {
                current.provider = next_provider;
                if request.model.is_none() {
                    current.model = next_provider.default_model().to_string();
                }
                if request.base_url.is_none() {
                    current.base_url = next_provider.default_base_url().to_string();
                }
            }
        }
        if let Some(ref model) = request.model {
            current.model = model.trim().to_string();
        }
        if let Some(ref base_url) = request.base_url {
            current.base_url = base_url.trim().trim_end_matches('/').to_string();
        }
        if let Some(limit) = request.daily_token_limit {
            current.daily_token_limit = limit;
        }
        if let Some(ref tone) = request.persona_tone {
            current.persona_tone = AiPersonaTone::parse(tone)?;
        }
        if let Some(ref profile) = request.user_profile_md {
            current.user_profile_md = profile.trim().to_string();
        }
        if let Some(rules) = request.custom_rules {
            current.custom_rules = rules
                .into_iter()
                .map(|r| r.trim().to_string())
                .filter(|r| !r.is_empty())
                .collect();
        }
        current.validate()?;
        self.repository
            .save_ai_config(&current, self.clock.now_utc_ms())?;
        self.to_ai_dto(&current)
    }

    fn set_ai_api_key(&self, provider: &str, api_key: &str) -> DomainResult<AiConfigDto> {
        let parsed = AiProviderKind::parse(provider)?;
        let cleaned = api_key.trim();
        if cleaned.is_empty() {
            return Err(DomainError::validation(
                "AI_EMPTY_API_KEY",
                "API key cannot be empty.",
            ));
        }
        self.secrets
            .set_secret(Self::secret_account(parsed), cleaned)?;
        self.get_ai_config()
    }

    fn clear_ai_api_key(&self, provider: &str) -> DomainResult<AiConfigDto> {
        let parsed = AiProviderKind::parse(provider)?;
        self.secrets.delete_secret(Self::secret_account(parsed))?;
        self.get_ai_config()
    }

    fn get_ai_api_key(&self, provider: &str) -> DomainResult<Option<String>> {
        let parsed = AiProviderKind::parse(provider)?;
        if !parsed.requires_api_key() {
            return Ok(None);
        }
        self.secrets.get_secret(Self::secret_account(parsed))
    }

    fn get_workspace_blob(&self, key: &str) -> DomainResult<Option<String>> {
        let cleaned = key.trim();
        if cleaned.is_empty() || cleaned.len() > 64 {
            return Err(DomainError::validation(
                "WORKSPACE_INVALID_KEY",
                "Workspace blob key must be 1..=64 characters.",
            ));
        }
        self.repository.get_blob(cleaned)
    }

    fn set_workspace_blob(&self, key: &str, value_json: &str) -> DomainResult<()> {
        let cleaned = key.trim();
        if cleaned.is_empty() || cleaned.len() > 64 {
            return Err(DomainError::validation(
                "WORKSPACE_INVALID_KEY",
                "Workspace blob key must be 1..=64 characters.",
            ));
        }
        serde_json::from_str::<serde_json::Value>(value_json).map_err(|err| {
            DomainError::validation(
                "WORKSPACE_INVALID_JSON",
                format!("Workspace blob must be valid JSON: {err}"),
            )
        })?;
        self.repository
            .set_blob(cleaned, value_json, self.clock.now_utc_ms())
    }
}
