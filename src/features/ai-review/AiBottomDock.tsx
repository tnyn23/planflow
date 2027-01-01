// Thanh Tro ly AI noi gon o day man hinh (Ctrl+J) — khong chiem dien tich trang chinh
import { useEffect, useRef, useState } from "react";

import { usePlanFlowStore } from "../../store/usePlanFlowStore";
import { LockKeyhole, MagicStick3 } from "../../components/icons/SolarIcons";
import { AiSpinner, AiThinkingText } from "../../components/ui/AiLoadingBar";
import { MessageBoxInput } from "../../components/uiverse/MessageBoxInput";
import { markdownToSafeHtml } from "../../lib/helpers";

export function AiBottomDock() {
  const {
    aiDockOpen,
    setAiDockOpen,
    openSettingsAt,
    latestReview,
    dayTasks,
    settings,
    aiConfig,
    aiTokenUsage,
    extras,
    loadingAi,
    aiChatLoading,
    runAiReview,
    applyAiSuggestion,
    sendAiChat,
  } = usePlanFlowStore();

  const [chatText, setChatText] = useState("");
  const [lastDockThought, setLastDockThought] = useState<"review" | "chat" | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (loadingAi) setLastDockThought("review");
    else if (aiChatLoading) setLastDockThought("chat");
  }, [loadingAi, aiChatLoading]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (aiDockOpen && wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setAiDockOpen(false);
      }
    };
    document.addEventListener("click", onDocClick);
    return () => document.removeEventListener("click", onDocClick);
  }, [aiDockOpen, setAiDockOpen]);

  const totalMins = dayTasks.reduce((s, t) => s + (t.estimate_minutes ?? 30), 0);
  const cap = settings.daily_capacity_minutes;
  const score = latestReview?.score_0_100 ?? (totalMins > cap ? 64 : 88);
  const scoreColor =
    score >= 80 ? "var(--pf-success)" : score >= 65 ? "var(--pf-accent)" : "var(--pf-danger)";
  const suggestions = latestReview?.suggestions ?? [];
  const tokenPct = Math.min(
    100,
    (aiTokenUsage.total_tokens_today / Math.max(1, aiTokenUsage.daily_token_limit)) * 100,
  );
  const providerLabel =
    aiConfig.provider === "offline"
      ? "Offline Heuristic"
      : `${aiConfig.provider === "gemini" ? "Gemini" : aiConfig.provider === "ollama" ? "Ollama" : "OpenAI"} · ${aiConfig.model}`;

  return (
    <div className="pf-ai-dock-wrap pf-no-print" ref={wrapRef}>
      {aiDockOpen && (
        <section
          aria-label="Trợ lý AI PlanFlow"
          className="pf-dock-enter flex w-[560px] max-w-[calc(100vw-32px)] flex-col overflow-hidden rounded-[18px]"
          style={{
            backgroundColor: "var(--pf-card)",
            border: "1.5px solid var(--pf-border)",
            boxShadow: "0 24px 64px rgba(0,0,0,0.28), 0 0 0 1px rgba(139,92,246,0.18)",
          }}
        >
          <div
            className="flex items-center justify-between gap-2 border-b px-3.5 py-2.5"
            style={{ backgroundColor: "var(--pf-sidebar)", borderColor: "var(--pf-border)" }}
          >
            <div className="flex items-center gap-2">
              <MagicStick3 weight="BoldDuotone" size={18} color="#7c3aed" />
              <div>
                <div className="flex items-center gap-1.5 text-[13px] font-bold leading-tight">
                  <span>Trợ lý AI</span>
                  <span
                    className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                    style={{
                      backgroundColor:
                        aiConfig.provider === "offline"
                          ? "var(--pf-card)"
                          : "color-mix(in srgb, var(--pf-success) 16%, var(--pf-card))",
                      color: aiConfig.provider === "offline" ? "var(--pf-muted)" : "var(--pf-success)",
                    }}
                  >
                    {providerLabel}
                  </span>
                </div>
                <div className="pf-mono text-[10.5px]" style={{ color: "var(--pf-muted)" }}>
                  {aiTokenUsage.total_tokens_today.toLocaleString()} /{" "}
                  {aiTokenUsage.daily_token_limit.toLocaleString()} tok • $
                  {aiTokenUsage.estimated_usd_today.toFixed(4)}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => openSettingsAt("ai_connect")}
                className="cursor-pointer rounded-lg px-2 py-1 text-[11px] font-bold"
                style={{
                  backgroundColor: "var(--pf-card)",
                  border: "1px solid var(--pf-border)",
                  color: "var(--pf-text)",
                }}
              >
                Kết nối AI
              </button>
              <span
                className="pf-mono rounded-full px-2.5 py-0.5 text-xs font-bold"
                style={{ backgroundColor: "rgba(139,92,246,0.12)", color: scoreColor }}
              >
                {score} / 100
              </span>
              <button
                type="button"
                onClick={() => void runAiReview()}
                disabled={loadingAi}
                className="cursor-pointer rounded-lg px-2.5 py-1 text-[11.5px] font-bold"
                style={{ backgroundColor: "var(--pf-accent-soft)", color: "var(--pf-accent)" }}
              >
                {loadingAi ? "Đang chấm..." : "Đánh giá lại"}
              </button>
              <button
                type="button"
                onClick={() => setAiDockOpen(false)}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-sm font-bold"
                title="Thu gọn xuống đáy (Esc)"
              >
                —
              </button>
            </div>
          </div>

          <div className="flex max-h-[340px] flex-col gap-2.5 overflow-y-auto p-3.5">
            <div
              className="pf-note-richtext rounded-xl p-2.5 text-xs leading-relaxed"
              style={{
                backgroundColor: "var(--pf-bg)",
                border: "1px solid var(--pf-border)",
              }}
              dangerouslySetInnerHTML={{
                __html: markdownToSafeHtml(
                  latestReview?.summary_md ??
                    `Tải hôm nay hiện ở mức **${totalMins}/${cap}m**. Bấm **Đánh giá lại** để Rust Heuristic chấm điểm chi tiết và kiểm tra rủi ro Mốc.`,
                ),
              }}
            />

            {suggestions.length > 0 && (
              <div className="flex flex-col gap-2">
                {suggestions.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-col gap-1.5 rounded-xl p-2.5"
                    style={{
                      backgroundColor: "var(--pf-sidebar)",
                      border: "1px solid var(--pf-border)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold">{s.title}</span>
                      {s.blocked_by_manual_lock && (
                        <span
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold"
                          style={{
                            backgroundColor: "color-mix(in srgb, var(--pf-danger) 14%, transparent)",
                            color: "var(--pf-danger)",
                          }}
                        >
                          <LockKeyhole weight="BoldDuotone" size={11} color="currentColor" />
                          BR-002
                        </span>
                      )}
                    </div>
                    <p className="m-0 text-[11px]" style={{ color: "var(--pf-muted)" }}>
                      {s.reason}
                    </p>
                    <button
                      type="button"
                      disabled={Boolean(s.applied_at_utc)}
                      onClick={() => void applyAiSuggestion(s.id)}
                      className="w-full cursor-pointer rounded-lg py-1.5 text-xs font-bold disabled:opacity-50"
                      style={{
                        backgroundColor: s.applied_at_utc ? "var(--pf-card)" : "var(--pf-accent)",
                        color: s.applied_at_utc ? "var(--pf-muted)" : "var(--pf-accent-fg)",
                      }}
                    >
                      {s.applied_at_utc ? "Đã áp dụng" : "Áp dụng 1-click"}
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              {extras.aiChat.map((m, idx) => (
                <div
                  key={idx}
                  className="rounded-xl px-3 py-2 text-xs leading-relaxed"
                  style={
                    m.role === "user"
                      ? {
                          backgroundColor: "var(--pf-accent-soft)",
                          marginLeft: "28px",
                        }
                      : {
                          backgroundColor: "var(--pf-bg)",
                          border: "1px solid var(--pf-border)",
                          marginRight: "18px",
                        }
                  }
                >
                  <div className="mb-0.5 text-[10px] font-bold" style={{ color: "var(--pf-muted)" }}>
                    {m.role === "user" ? "Bạn" : "Trợ lý AI"}
                  </div>
                  {m.role === "ai" ? (
                    <div
                      className="pf-note-richtext"
                      dangerouslySetInnerHTML={{ __html: markdownToSafeHtml(m.text) }}
                    />
                  ) : (
                    <div className="whitespace-pre-wrap">{m.text}</div>
                  )}
                </div>
              ))}
              {(loadingAi || aiChatLoading || lastDockThought !== null) && (
                <div className="px-1 pt-0.5">
                  <AiThinkingText
                    thinking={loadingAi || aiChatLoading}
                    thinkingLabel={loadingAi ? "Đang phân tích lịch ngày…" : "Đang suy nghĩ…"}
                    doneLabel={(sec) => `Đã suy nghĩ trong ${sec}s`}
                    thoughts={
                      (loadingAi || lastDockThought === "review")
                        ? [
                            `Rà soát ${dayTasks.length} đầu việc hôm nay (${totalMins}/${cap}m)`,
                            "Đối chiếu hạn các mốc quan trọng và khóa thủ công (BR-002)",
                            `Chấm điểm cân bằng và gợi ý điều chỉnh qua ${providerLabel}`,
                          ]
                        : [
                            "Đọc câu hỏi cùng lịch ngày, lịch tuần và các mốc đang theo dõi",
                            "Áp dụng quy tắc cá nhân và các ví dụ bạn đã dạy AI",
                            `Soạn câu trả lời ngắn gọn qua ${providerLabel}`,
                          ]
                    }
                  />
                </div>
              )}
            </div>
          </div>

          <div
            className="flex flex-col gap-2 border-t px-3.5 py-2.5"
            style={{ borderColor: "var(--pf-border)" }}
          >
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: "Đánh giá hôm nay", q: "Đánh giá tải công việc hôm nay giúp tôi" },
                { label: "Giảm quá tải", q: "Nên dời việc nào để đỡ quá tải?" },
                { label: "Mốc sắp đến hạn", q: "Tóm tắt các mốc sắp đến hạn" },
              ].map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => void sendAiChat(chip.q)}
                  className="cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold"
                  style={{
                    backgroundColor: "var(--pf-bg)",
                    border: "1px solid var(--pf-border)",
                  }}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            <MessageBoxInput
              value={chatText}
              onChange={setChatText}
              placeholder="Hỏi Trợ lý AI về lịch ngày, tuần hoặc mốc..."
              tooltipText="Chèn gợi ý nhanh"
              onSubmit={(val) => {
                void sendAiChat(val);
                setChatText("");
              }}
            />

            <div className="h-[3px] overflow-hidden rounded-full" style={{ backgroundColor: "var(--pf-border)" }}>
              <div
                className="h-full transition-all"
                style={{ width: `${tokenPct}%`, backgroundColor: "var(--pf-purple)" }}
              />
            </div>
          </div>
        </section>
      )}

      {/* Thanh vien thuoc AI gon dep o giua day man hinh */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setAiDockOpen(!aiDockOpen)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setAiDockOpen(!aiDockOpen);
          }
        }}
        title="Mở Trợ lý AI (Ctrl+J)"
        className="flex h-11 cursor-pointer items-center gap-2.5 rounded-full pl-3 pr-1.5 backdrop-blur-md transition-transform hover:-translate-y-0.5"
        style={{
          backgroundColor: "var(--pf-surface)",
          border: "1.5px solid var(--pf-border)",
          boxShadow: "0 12px 32px rgba(0,0,0,0.16)",
        }}
      >
        <MagicStick3 weight="BoldDuotone" size={17} color="#7c3aed" />
        <span className="text-xs font-bold">
          {aiConfig.provider === "offline"
            ? "Trợ lý AI"
            : aiConfig.provider === "gemini"
              ? "Gemini AI"
              : aiConfig.provider === "ollama"
                ? "Ollama AI"
                : "OpenAI"}
        </span>
        <span
          className="pf-mono rounded-full px-2 py-0.5 text-[11px] font-bold"
          style={{ backgroundColor: "rgba(139,92,246,0.12)", color: scoreColor }}
        >
          {score}/100
        </span>
        <span
          className="hidden max-w-[180px] truncate text-[11.5px] sm:inline"
          style={{ color: "var(--pf-muted)" }}
        >
          {suggestions.length ? `${suggestions.length} gợi ý tối ưu` : "Lịch cân bằng • Hỏi nhanh..."}
        </span>
        <span
          className="pf-mono hidden rounded px-1.5 py-0.5 text-[10px] sm:inline"
          style={{ backgroundColor: "var(--pf-sidebar)", border: "1px solid var(--pf-border)" }}
        >
          Ctrl+J
        </span>
        <button
          type="button"
          disabled={loadingAi}
          onClick={(e) => {
            e.stopPropagation();
            void runAiReview();
          }}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-bold disabled:opacity-75"
          style={{ backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }}
        >
          {loadingAi && <AiSpinner size={12} />}
          {loadingAi ? "Đang chấm..." : "Đánh giá"}
        </button>
      </div>
    </div>
  );
}
