// 2 tab Cai dat AI trong Slide-Over ST3: "Ket noi AI" (Gemini/OpenAI/Ollama + Key Windows + Token Guard) & "Day AI (Train)"
import { useEffect, useState } from "react";

import type { AiConnectionTestDto } from "../../lib/ipc";
import { usePlanFlowStore } from "../../store/usePlanFlowStore";
import { CheckCircle, LockKeyhole, MagicStick3, TrashBinTrash } from "../icons/SolarIcons";
import { AiThinkingText } from "../ui/AiLoadingBar";

const PROVIDERS = [
  {
    id: "gemini" as const,
    name: "Google Gemini",
    desc: "Có gói miễn phí • Hỗ trợ đọc file ghi âm thật",
    defaultModel: "gemini-3.5-flash-lite",
    defaultUrl: "https://generativelanguage.googleapis.com/v1beta",
    presets: ["gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-2.5-pro"],
  },
  {
    id: "openai_compatible" as const,
    name: "OpenAI / OpenRouter",
    desc: "GPT-4o-mini, Claude, DeepSeek hoặc proxy nội bộ",
    defaultModel: "gpt-4o-mini",
    defaultUrl: "https://api.openai.com/v1",
    presets: ["gpt-4o-mini", "gpt-4.1-mini", "anthropic/claude-3.5-sonnet"],
  },
  {
    id: "ollama" as const,
    name: "Ollama (Offline trên máy)",
    desc: "Miễn phí 100% • Dữ liệu không rời khỏi máy tính",
    defaultModel: "qwen2.5:7b",
    defaultUrl: "http://127.0.0.1:11434",
    presets: ["qwen2.5:7b", "llama3.2", "gemma3:4b"],
  },
  {
    id: "offline" as const,
    name: "Offline Heuristic",
    desc: "Quy tắc Rust cục bộ (<10ms), không cần mạng",
    defaultModel: "rust-heuristic",
    defaultUrl: "",
    presets: [],
  },
];

export function AiConnectTab() {
  const {
    aiConfig,
    aiTokenUsage,
    saveAiConfig,
    saveAiApiKey,
    clearAiApiKey,
    testAiConnection,
  } = usePlanFlowStore();

  const [provider, setProvider] = useState(aiConfig.provider);
  const [model, setModel] = useState(aiConfig.model);
  const [baseUrl, setBaseUrl] = useState(aiConfig.base_url);
  const [tokenLimit, setTokenLimit] = useState(String(aiConfig.daily_token_limit));
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<AiConnectionTestDto | null>(null);

  useEffect(() => {
    setProvider(aiConfig.provider);
    setModel(aiConfig.model);
    setBaseUrl(aiConfig.base_url);
    setTokenLimit(String(aiConfig.daily_token_limit));
  }, [aiConfig]);

  const activeMeta = PROVIDERS.find((p) => p.id === provider) ?? PROVIDERS[0];
  const needsKey = provider === "gemini" || provider === "openai_compatible";
  const hasStoredKey =
    provider === "gemini"
      ? aiConfig.gemini_has_key
      : provider === "openai_compatible"
        ? aiConfig.openai_has_key
        : true;

  const usagePct = Math.min(
    100,
    Math.round((aiTokenUsage.total_tokens_today / Math.max(1, aiTokenUsage.daily_token_limit)) * 100),
  );

  const selectProvider = (id: (typeof PROVIDERS)[number]["id"]) => {
    const meta = PROVIDERS.find((p) => p.id === id);
    setProvider(id);
    if (meta) {
      setModel(meta.defaultModel);
      setBaseUrl(meta.defaultUrl);
    }
    setTestResult(null);
  };

  const handleSave = async () => {
    const parsedLimit = Math.max(1000, Math.min(5_000_000, Number(tokenLimit) || 50_000));
    await saveAiConfig({
      provider,
      model: model.trim() || activeMeta.defaultModel,
      base_url: baseUrl.trim(),
      daily_token_limit: parsedLimit,
    });
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    await handleSave();
    try {
      const res = await testAiConnection();
      setTestResult(res);
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Chon nha cung cap AI */}
      <div className="pf-card flex flex-col gap-2 p-3.5">
        <div className="text-xs font-bold">1. Chọn nguồn AI kết nối</div>
        <div className="grid grid-cols-1 gap-1.5">
          {PROVIDERS.map((p) => {
            const active = provider === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => selectProvider(p.id)}
                className="flex cursor-pointer items-start justify-between gap-2 rounded-xl px-3 py-2 text-left transition-colors"
                style={{
                  backgroundColor: active ? "var(--pf-accent-soft)" : "var(--pf-bg)",
                  border: `1.5px solid ${active ? "var(--pf-accent)" : "var(--pf-border)"}`,
                }}
              >
                <div>
                  <div className="text-xs font-bold">{p.name}</div>
                  <div className="text-[11px]" style={{ color: "var(--pf-muted)" }}>
                    {p.desc}
                  </div>
                </div>
                {active && <CheckCircle weight="BoldDuotone" size={16} color="var(--pf-accent)" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Cau hinh Model + Endpoint + API Key an toan */}
      {provider !== "offline" && (
        <div className="pf-card flex flex-col gap-2.5 p-3.5">
          <div className="text-xs font-bold">2. Thông số kết nối & Khóa bảo mật</div>

          <label className="flex flex-col gap-1 text-[11px] font-semibold">
            <span>Tên Model</span>
            <input
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder={activeMeta.defaultModel}
              className="pf-mono rounded-lg px-2.5 py-1.5 text-xs outline-none"
              style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
            />
          </label>

          {activeMeta.presets.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {activeMeta.presets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setModel(preset)}
                  className="pf-mono cursor-pointer rounded-md px-2 py-0.5 text-[10.5px] font-semibold"
                  style={{
                    backgroundColor: model === preset ? "var(--pf-accent-soft)" : "var(--pf-sidebar)",
                    color: model === preset ? "var(--pf-accent)" : "var(--pf-muted)",
                  }}
                >
                  {preset}
                </button>
              ))}
            </div>
          )}

          <label className="flex flex-col gap-1 text-[11px] font-semibold">
            <span>Base URL</span>
            <input
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder={activeMeta.defaultUrl}
              className="pf-mono rounded-lg px-2.5 py-1.5 text-xs outline-none"
              style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
            />
          </label>

          {needsKey && (
            <div
              className="flex flex-col gap-1.5 rounded-xl p-2.5"
              style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
            >
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span className="flex items-center gap-1">
                  <LockKeyhole weight="BoldDuotone" size={13} color="var(--pf-success)" />
                  API Key (Windows Credential)
                </span>
                <span
                  className="rounded-full px-2 py-0.5 text-[10px]"
                  style={{
                    backgroundColor: hasStoredKey
                      ? "color-mix(in srgb, var(--pf-success) 16%, transparent)"
                      : "var(--pf-sidebar)",
                    color: hasStoredKey ? "var(--pf-success)" : "var(--pf-muted)",
                  }}
                >
                  {hasStoredKey ? "Đã lưu an toàn" : "Chưa có Key"}
                </span>
              </div>
              <div className="flex gap-1.5">
                <input
                  type="password"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder="Dán API Key mới..."
                  className="pf-mono min-w-0 flex-1 rounded-lg px-2.5 py-1.5 text-xs outline-none"
                  style={{ backgroundColor: "var(--pf-card)", border: "1px solid var(--pf-border)" }}
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!apiKeyInput.trim()) return;
                    const parsedLimit = Math.max(
                      1000,
                      Math.min(5_000_000, Number(tokenLimit) || 50_000),
                    );
                    await saveAiApiKey(provider, apiKeyInput);
                    // Tu dong kich hoat nha cung cap vua luu key de khong bi quay lai che do offline
                    await saveAiConfig({
                      provider,
                      model: model.trim() || activeMeta.defaultModel,
                      base_url: baseUrl.trim(),
                      daily_token_limit: parsedLimit,
                    });
                    setApiKeyInput("");
                  }}
                  className="cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] font-bold"
                  style={{ backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }}
                >
                  Lưu Key
                </button>
              </div>
              <div className="flex items-center justify-between text-[10.5px]" style={{ color: "var(--pf-muted)" }}>
                <span>Không lưu trong SQLite hay tệp backup JSON.</span>
                {hasStoredKey && (
                  <button
                    type="button"
                    onClick={() => void clearAiApiKey(provider)}
                    className="cursor-pointer font-bold underline"
                    style={{ color: "var(--pf-danger)" }}
                  >
                    Xóa Key
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Token Guard CS1 + Luu & Kiem tra ket noi */}
      <div className="pf-card flex flex-col gap-2.5 p-3.5">
        <div className="flex items-center justify-between text-xs font-bold">
          <span>3. Giới hạn Token / ngày (Token Guard)</span>
          <span className="pf-mono text-[11px]" style={{ color: "var(--pf-muted)" }}>
            {aiTokenUsage.total_tokens_today.toLocaleString()} /{" "}
            {aiTokenUsage.daily_token_limit.toLocaleString()}
          </span>
        </div>

        <div className="h-1.5 overflow-hidden rounded-full" style={{ backgroundColor: "var(--pf-sidebar)" }}>
          <div
            className="h-full transition-all"
            style={{
              width: `${usagePct}%`,
              backgroundColor: usagePct >= 90 ? "var(--pf-danger)" : "var(--pf-purple)",
            }}
          />
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span style={{ color: "var(--pf-muted)" }}>
            Hôm nay: {aiTokenUsage.calls_today} lượt • ~${aiTokenUsage.estimated_usd_today.toFixed(4)}
          </span>
          <input
            type="number"
            min={1000}
            max={5000000}
            step={5000}
            value={tokenLimit}
            onChange={(e) => setTokenLimit(e.target.value)}
            className="pf-mono w-[108px] rounded-lg px-2 py-1 text-right text-xs outline-none"
            style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
          />
        </div>

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={() => void handleSave()}
            className="flex-1 cursor-pointer rounded-xl px-3 py-2 text-xs font-bold"
            style={{ backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }}
          >
            Lưu cấu hình AI
          </button>
          <button
            type="button"
            disabled={testing}
            onClick={() => void handleTest()}
            className="flex-1 cursor-pointer rounded-xl px-3 py-2 text-xs font-bold"
            style={{
              backgroundColor: "var(--pf-sidebar)",
              border: "1px solid var(--pf-border)",
              color: "var(--pf-text)",
            }}
          >
            {testing ? "Đang kiểm tra..." : "Kiểm tra kết nối"}
          </button>
        </div>

        {(testing || testResult !== null) && (
          <AiThinkingText
            thinking={testing}
            thinkingLabel="Đang kiểm tra kết nối AI…"
            doneLabel={(sec) => `Đã kiểm tra trong ${sec}s`}
            thoughts={[
              `Nạp cấu hình ${provider}:${model || activeMeta.defaultModel}`,
              "Đọc khóa bảo mật từ Windows Credential Manager",
              "Gửi yêu cầu xác thực và đo độ trễ phản hồi từ máy chủ AI",
            ]}
          />
        )}

        {testResult && (
          <div
            className="rounded-xl p-2.5 text-[11.5px] leading-relaxed"
            style={{
              backgroundColor: testResult.ok
                ? "color-mix(in srgb, var(--pf-success) 13%, var(--pf-bg))"
                : "color-mix(in srgb, var(--pf-danger) 13%, var(--pf-bg))",
              border: `1px solid ${testResult.ok ? "var(--pf-success)" : "var(--pf-danger)"}`,
              color: testResult.ok ? "var(--pf-success)" : "var(--pf-danger)",
            }}
          >
            {testResult.message}
          </div>
        )}
      </div>
    </div>
  );
}

export function AiTrainTab() {
  const {
    aiConfig,
    aiLearningExamples,
    saveAiConfig,
    addLearningExample,
    deleteLearningExample,
  } = usePlanFlowStore();

  const [tone, setTone] = useState(aiConfig.persona_tone);
  const [profile, setProfile] = useState(aiConfig.user_profile_md);
  const [rules, setRules] = useState<string[]>(aiConfig.custom_rules);
  const [newRule, setNewRule] = useState("");

  const [exInput, setExInput] = useState("");
  const [exWrong, setExWrong] = useState("");
  const [exRight, setExRight] = useState("");

  useEffect(() => {
    setTone(aiConfig.persona_tone);
    setProfile(aiConfig.user_profile_md);
    setRules(aiConfig.custom_rules);
  }, [aiConfig]);

  const addRule = () => {
    const clean = newRule.trim();
    if (!clean) return;
    const next = [...rules, clean];
    setRules(next);
    setNewRule("");
    void saveAiConfig({ custom_rules: next });
  };

  const removeRule = (idx: number) => {
    const next = rules.filter((_, i) => i !== idx);
    setRules(next);
    void saveAiConfig({ custom_rules: next });
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Tang 1: Ho so & Giong dieu AI */}
      <div className="pf-card flex flex-col gap-2.5 p-3.5">
        <div className="flex items-center gap-1.5 text-xs font-bold">
          <MagicStick3 weight="BoldDuotone" size={15} color="#7c3aed" />
          Tầng 1: Hồ sơ & Phong cách Bộ não AI
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              {
                id: "companion_mentor",
                label: "Người bạn & Người thầy",
                desc: "Khuyên dùng · Diễn giải sâu, ấm áp, gợi mở",
              },
              {
                id: "gentle",
                label: "Nhẹ nhàng",
                desc: "Khích lệ, gần gũi, giảm áp lực",
              },
              {
                id: "concise",
                label: "Ngắn gọn",
                desc: "Súc tích, thẳng trọng tâm",
              },
              {
                id: "strict_mentor",
                label: "Kỷ luật (Strict)",
                desc: "Thẳng thắn, tập trung nút thắt",
              },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTone(t.id)}
              className="flex cursor-pointer flex-col items-start gap-0.5 rounded-lg px-2.5 py-2 text-left"
              style={{
                backgroundColor: tone === t.id ? "var(--pf-accent-soft)" : "var(--pf-bg)",
                border: `1px solid ${tone === t.id ? "var(--pf-accent)" : "var(--pf-border)"}`,
                color: tone === t.id ? "var(--pf-accent)" : "var(--pf-text)",
              }}
            >
              <span className="text-[11px] font-bold">{t.label}</span>
              <span className="text-[10px] font-normal leading-snug" style={{ color: "var(--pf-muted)" }}>
                {t.desc}
              </span>
            </button>
          ))}
        </div>

        <textarea
          rows={3}
          value={profile}
          onChange={(e) => setProfile(e.target.value)}
          placeholder="Ví dụ: Mình là sinh viên năm 4 CNTT / quản lý vận hành, thích giải thích có ví dụ thực tế, khung giờ tập trung tốt nhất là 08:30–11:30..."
          className="rounded-xl p-2.5 text-xs leading-relaxed outline-none"
          style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
        />

        <button
          type="button"
          onClick={() => void saveAiConfig({ persona_tone: tone, user_profile_md: profile })}
          className="cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold"
          style={{ backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }}
        >
          Lưu hồ sơ & giọng điệu
        </button>
      </div>

      {/* Luat ca nhan */}
      <div className="pf-card flex flex-col gap-2 p-3.5">
        <div className="text-xs font-bold">Luật cá nhân bắt buộc AI tuân theo</div>
        <div className="flex flex-col gap-1.5">
          {rules.length === 0 ? (
            <div className="text-[11px]" style={{ color: "var(--pf-muted)" }}>
              Chưa có luật riêng. Ví dụ: &ldquo;Việc có tên anh Minh luôn P1&rdquo;, &ldquo;Không xếp việc nặng sau 19:00&rdquo;.
            </div>
          ) : (
            rules.map((r, idx) => (
              <div
                key={`${r}-${idx}`}
                className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs"
                style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
              >
                <span className="min-w-0 flex-1">{r}</span>
                <button
                  type="button"
                  onClick={() => removeRule(idx)}
                  className="cursor-pointer opacity-60 hover:opacity-100"
                  title="Xóa luật"
                >
                  <TrashBinTrash weight="BoldDuotone" size={14} color="var(--pf-danger)" />
                </button>
              </div>
            ))
          )}
        </div>
        <div className="flex gap-1.5">
          <input
            value={newRule}
            onChange={(e) => setNewRule(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") addRule();
            }}
            placeholder="Nhập luật mới cho AI (Enter)..."
            className="min-w-0 flex-1 rounded-lg px-2.5 py-1.5 text-xs outline-none"
            style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
          />
          <button
            type="button"
            onClick={addRule}
            className="cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold"
            style={{ backgroundColor: "var(--pf-sidebar)", border: "1px solid var(--pf-border)" }}
          >
            Thêm
          </button>
        </div>
      </div>

      {/* Tang 2: Bo nho AI tu hoc tu cac lan sua tay */}
      <div className="pf-card flex flex-col gap-2.5 p-3.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold">
            Tầng 2: Bài học AI tự ghi nhớ ({aiLearningExamples.length})
          </span>
        </div>
        <p className="m-0 text-[11px] leading-relaxed" style={{ color: "var(--pf-muted)" }}>
          Mỗi khi bạn sửa tay Nhóm / P1–P4 / Ma trận trên việc AI gợi ý, PlanFlow tự ghi lại vào
          SQLite để các lần gọi AI sau học đúng thói quen của bạn.
        </p>

        <div className="flex max-h-[175px] flex-col gap-1.5 overflow-y-auto">
          {aiLearningExamples.length === 0 ? (
            <div className="rounded-lg p-2 text-[11px]" style={{ backgroundColor: "var(--pf-bg)", color: "var(--pf-muted)" }}>
              Chưa có bài học nào. Hãy thử sửa tay 1 thẻ công việc hoặc thêm ví dụ mẫu bên dưới.
            </div>
          ) : (
            aiLearningExamples.map((ex) => (
              <div
                key={ex.id}
                className="flex items-start justify-between gap-2 rounded-lg p-2 text-[11px]"
                style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
              >
                <div className="min-w-0 flex-1">
                  <div className="font-bold">&ldquo;{ex.input_text}&rdquo;</div>
                  <div style={{ color: "var(--pf-muted)" }}>
                    {ex.ai_output ? `${ex.ai_output} → ` : ""}
                    <b style={{ color: "var(--pf-accent)" }}>{ex.user_output}</b>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void deleteLearningExample(ex.id)}
                  className="cursor-pointer opacity-60 hover:opacity-100"
                  title="Quên bài học này"
                >
                  <TrashBinTrash weight="BoldDuotone" size={13} color="var(--pf-danger)" />
                </button>
              </div>
            ))
          )}
        </div>

        <div className="flex flex-col gap-1.5 border-t pt-2" style={{ borderColor: "var(--pf-border)" }}>
          <div className="text-[11px] font-bold">Dạy thêm ví dụ thủ công</div>
          <input
            value={exInput}
            onChange={(e) => setExInput(e.target.value)}
            placeholder="Ví dụ đầu vào: 'Chốt hợp đồng đối tác A'"
            className="rounded-lg px-2.5 py-1.5 text-xs outline-none"
            style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
          />
          <div className="grid grid-cols-2 gap-1.5">
            <input
              value={exWrong}
              onChange={(e) => setExWrong(e.target.value)}
              placeholder="AI đoán cũ (tùy chọn)"
              className="rounded-lg px-2 py-1 text-[11.5px] outline-none"
              style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
            />
            <input
              value={exRight}
              onChange={(e) => setExRight(e.target.value)}
              placeholder="Cách bạn muốn: 'Công việc / P1'"
              className="rounded-lg px-2 py-1 text-[11.5px] outline-none"
              style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
            />
          </div>
          <button
            type="button"
            onClick={async () => {
              if (!exInput.trim() || !exRight.trim()) return;
              await addLearningExample({
                kind: "manual_lesson",
                input_text: exInput,
                ai_output: exWrong || "chưa rõ",
                user_output: exRight,
              });
              setExInput("");
              setExWrong("");
              setExRight("");
            }}
            className="cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold"
            style={{ backgroundColor: "var(--pf-sidebar)", border: "1px solid var(--pf-border)" }}
          >
            + Lưu bài học vào SQLite
          </button>
        </div>
      </div>
    </div>
  );
}
