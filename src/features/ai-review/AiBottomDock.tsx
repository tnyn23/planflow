// Thanh Bo nao AI noi gon o day man hinh (Ctrl+J) — Nguoi ban, Nguoi thay & Hanh dong 1-click
import { useEffect, useRef, useState } from "react";

import { AugmentAiLogo } from "../../components/icons/BrandIcons";
import { CheckCircle, LockKeyhole, MagicStick3, TrashBinTrash } from "../../components/icons/SolarIcons";
import { AiSpinner, AiThinkingText } from "../../components/ui/AiLoadingBar";
import { MessageBoxInput } from "../../components/uiverse/MessageBoxInput";
import { markdownToSafeHtml } from "../../lib/helpers";
import type { AiChatActionDto } from "../../lib/ipc";
import { type ActiveTab, usePlanFlowStore } from "../../store/usePlanFlowStore";

const TONE_LABELS: Record<string, string> = {
  companion_mentor: "Người bạn & Người thầy",
  gentle: "Nhẹ nhàng",
  concise: "Ngắn gọn",
  strict_mentor: "Kỷ luật",
};

function getContextChips(tab: ActiveTab): { label: string; q: string }[] {
  switch (tab) {
    case "dashboard":
      return [
        { label: "Nhịp độ hôm nay thế nào?", q: "Đánh giá nhịp độ hôm nay và gợi ý hướng đi hợp lý giúp mình" },
        { label: "Cân bằng 5 mảng tuần này", q: "Phân tích cân bằng 5 mảng tuần này và gợi ý mảng cần chăm chút thêm" },
        { label: "Gợi ý ưu tiên lúc này", q: "Ngay lúc này mình nên tập trung vào việc gì trước và vì sao?" },
      ];
    case "daily":
    case "weekly":
    case "calendar":
      return [
        { label: "Tìm giờ trống hôm nay", q: "Hôm nay mình còn những khoảng giờ trống nào và nên bố trí việc gì vào đó?" },
        { label: "Sắp xếp lại lịch hợp lý hơn", q: "Gợi ý sắp xếp lại lịch hôm nay cho nhẹ nhàng và hiệu quả hơn" },
        { label: "Việc tuần chưa xong", q: "Tổng hợp các việc còn lại trong tuần và đề xuất thứ tự xử lý" },
      ];
    case "notes":
      return [
        { label: "Diễn giải & mở rộng ghi chú này", q: "Đọc ghi chú đang mở, diễn giải rõ hơn và gợi ý các ý mở rộng hữu ích" },
        { label: "Rút đầu việc từ ghi chú", q: "Rút ra các đầu việc cụ thể có thể thêm vào Kế hoạch từ ghi chú đang mở" },
        { label: "Tìm ý liên quan trong kho", q: "Kết nối ghi chú đang mở với các ghi chú hoặc biên bản họp liên quan trong PlanFlow" },
      ];
    case "meetings":
      return [
        { label: "Tổng hợp biên bản gần đây", q: "Tổng hợp các ý chính và kết luận quan trọng từ biên bản họp đang mở hoặc gần đây" },
        { label: "Lọc việc cần làm từ cuộc họp", q: "Liệt kê các đầu việc cần làm từ cuộc họp và gợi ý cách xếp vào lịch trống" },
        { label: "Soạn báo cáo ngắn từ biên bản", q: "Giúp mình soạn một đoạn email/tin nhắn báo cáo ngắn gọn, chuyên nghiệp từ biên bản họp này" },
      ];
    case "converter":
      return [
        { label: "Nên chọn định dạng file nào?", q: "Giải thích nhanh khi nào nên dùng PDF, DOCX, PNG hay WEBP cho công việc" },
        { label: "Hỏi nhanh kiến thức / gỡ rối", q: "Mình muốn hỏi nhanh một vấn đề tư duy hoặc kỹ năng làm việc" },
      ];
  }
}

function getActionBadge(kind: AiChatActionDto["kind"]): string {
  switch (kind) {
    case "add_task":
      return "+ Thêm việc";
    case "open_note":
      return "Mở ghi chú";
    case "open_meeting":
      return "Mở biên bản";
    case "open_tab":
      return "Chuyển trang";
    default:
      return "Thực hiện";
  }
}

export function AiBottomDock() {
  const {
    activeTab,
    aiDockOpen,
    setAiDockOpen,
    openSettingsAt,
    latestReview,
    dayTasks,
    aiConfig,
    aiTokenUsage,
    extras,
    activeNoteId,
    activeMeetingTitle,
    loadingAi,
    aiChatLoading,
    runAiReview,
    applyAiSuggestion,
    sendAiChat,
    clearAiChat,
    executeAiChatAction,
  } = usePlanFlowStore();

  const [chatText, setChatText] = useState("");
  const [dockMode, setDockMode] = useState<"chat" | "review">("chat");
  const [lastDockThought, setLastDockThought] = useState<"review" | "chat" | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (loadingAi) {
      setLastDockThought("review");
      setDockMode("review");
    } else if (aiChatLoading) {
      setLastDockThought("chat");
      setDockMode("chat");
    }
  }, [loadingAi, aiChatLoading]);

  useEffect(() => {
    // Dung mousedown de tranh bi unmount nut (Chat moi / followUps) truoc khi click noi toi document
    const onDocMouseDown = (e: MouseEvent) => {
      if (aiDockOpen && wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setAiDockOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, [aiDockOpen, setAiDockOpen]);

  // Tu dong cuon xuong tin nhan moi nhat khi mo dock hoac co phan hoi moi
  useEffect(() => {
    if (!aiDockOpen || dockMode !== "chat" || !scrollRef.current) return;
    scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [aiDockOpen, dockMode, extras.aiChat.length, aiChatLoading]);

  const remainingCount = dayTasks.filter(
    (t) => t.status !== "done" && t.status !== "archived",
  ).length;
  const suggestions = latestReview?.suggestions ?? [];
  const tokenPct = Math.min(
    100,
    (aiTokenUsage.total_tokens_today / Math.max(1, aiTokenUsage.daily_token_limit)) * 100,
  );
  const providerLabel =
    aiConfig.provider === "offline"
      ? "Offline"
      : `${aiConfig.provider === "gemini" ? "Gemini" : aiConfig.provider === "ollama" ? "Ollama" : "OpenAI"} · ${aiConfig.model}`;
  const toneLabel = TONE_LABELS[aiConfig.persona_tone] ?? "Người bạn & Người thầy";
  const contextChips = getContextChips(activeTab);

  const activeNoteTitle =
    activeTab === "notes"
      ? extras.notes.find((n) => n.id === activeNoteId)?.title ?? null
      : null;

  const focusInputSoon = () => {
    window.setTimeout(() => {
      const input = wrapRef.current?.querySelector<HTMLInputElement>(".pf-msgbox-input");
      input?.focus();
    }, 60);
  };

  const submitChat = (text: string) => {
    setDockMode("chat");
    void sendAiChat(text);
  };

  return (
    <div className="pf-ai-dock-wrap pf-no-print" ref={wrapRef}>
      {aiDockOpen && (
        <section
          aria-label="Bộ não PlanFlow"
          className="pf-dock-enter flex max-h-[min(640px,calc(100vh-96px))] w-[590px] max-w-[calc(100vw-32px)] flex-col overflow-hidden rounded-[18px]"
          style={{
            backgroundColor: "var(--pf-card)",
            border: "1.5px solid var(--pf-border)",
            boxShadow: "0 24px 64px rgba(0,0,0,0.28), 0 0 0 1px rgba(139,92,246,0.18)",
          }}
        >
          <div
            className="flex shrink-0 items-center justify-between gap-2 border-b px-3.5 py-2.5"
            style={{ backgroundColor: "var(--pf-sidebar)", borderColor: "var(--pf-border)" }}
          >
            <div className="flex min-w-0 items-center gap-2">
              <AugmentAiLogo size={18} className="shrink-0 text-[#7c3aed]" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[13px] font-bold leading-tight">
                  <span className="truncate">Bộ não PlanFlow</span>
                  <span
                    className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold"
                    style={{
                      backgroundColor:
                        aiConfig.provider === "offline"
                          ? "var(--pf-card)"
                          : "color-mix(in srgb, var(--pf-success) 16%, var(--pf-card))",
                      color:
                        aiConfig.provider === "offline" ? "var(--pf-muted)" : "var(--pf-success)",
                    }}
                  >
                    {providerLabel}
                  </span>
                </div>
                <div className="pf-mono truncate text-[10.5px]" style={{ color: "var(--pf-muted)" }}>
                  {toneLabel} · {aiTokenUsage.total_tokens_today.toLocaleString()} /{" "}
                  {aiTokenUsage.daily_token_limit.toLocaleString()} tok
                </div>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {extras.aiChat.length > 0 && (
                <button
                  type="button"
                  onClick={() => clearAiChat()}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold"
                  style={{
                    backgroundColor: "var(--pf-card)",
                    border: "1px solid var(--pf-border)",
                    color: "var(--pf-muted)",
                  }}
                  title="Bắt đầu cuộc trò chuyện mới"
                >
                  <TrashBinTrash weight="BoldDuotone" size={12} color="currentColor" />
                  Chat mới
                </button>
              )}
              <button
                type="button"
                onClick={() => openSettingsAt("ai_train")}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold"
                style={{
                  backgroundColor: "var(--pf-card)",
                  border: "1px solid var(--pf-border)",
                  color: "var(--pf-text)",
                }}
              >
                <MagicStick3 weight="BoldDuotone" size={12} color="#7c3aed" />
                Dạy AI
              </button>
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
                Kết nối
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

          {/* Thanh tab don gian: chi 1 vung cuon duy nhat de khong bao gio cat cut the */}
          <div
            className="flex shrink-0 items-center justify-between gap-2 border-b px-3.5 py-2"
            style={{ backgroundColor: "var(--pf-bg)", borderColor: "var(--pf-border)" }}
          >
            <div
              className="inline-flex rounded-lg p-0.5"
              style={{ backgroundColor: "var(--pf-sidebar)", border: "1px solid var(--pf-border)" }}
            >
              <button
                type="button"
                onClick={() => setDockMode("chat")}
                className="cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors"
                style={{
                  backgroundColor: dockMode === "chat" ? "var(--pf-card)" : "transparent",
                  color: dockMode === "chat" ? "var(--pf-text)" : "var(--pf-muted)",
                  boxShadow: dockMode === "chat" ? "0 1px 2px rgba(0,0,0,0.08)" : "none",
                }}
              >
                Hội thoại
              </button>
              <button
                type="button"
                onClick={() => setDockMode("review")}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors"
                style={{
                  backgroundColor: dockMode === "review" ? "var(--pf-card)" : "transparent",
                  color: dockMode === "review" ? "var(--pf-text)" : "var(--pf-muted)",
                  boxShadow: dockMode === "review" ? "0 1px 2px rgba(0,0,0,0.08)" : "none",
                }}
              >
                <span>Nhìn lại ngày</span>
                {suggestions.length > 0 && (
                  <span
                    className="rounded-full px-1.5 py-0 text-[10px] font-bold"
                    style={{
                      backgroundColor: "var(--pf-accent-soft)",
                      color: "var(--pf-accent)",
                    }}
                  >
                    {suggestions.length}
                  </span>
                )}
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setDockMode("review");
                void runAiReview();
              }}
              disabled={loadingAi}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold disabled:opacity-60"
              style={{ backgroundColor: "var(--pf-accent-soft)", color: "var(--pf-accent)" }}
            >
              {loadingAi && <AiSpinner size={11} />}
              {loadingAi ? "Đang xem..." : latestReview ? "Cập nhật" : "Nhìn lại ngay"}
            </button>
          </div>

          <div
            ref={scrollRef}
            className="flex min-h-[220px] flex-1 flex-col gap-2.5 overflow-y-auto p-3.5"
          >
            {dockMode === "review" ? (
              <div className="flex flex-col gap-2.5">
                <div
                  className="pf-note-richtext rounded-xl p-3 text-xs leading-relaxed"
                  style={{
                    backgroundColor: "var(--pf-bg)",
                    border: "1px solid var(--pf-border)",
                  }}
                  dangerouslySetInnerHTML={{
                    __html: markdownToSafeHtml(
                      latestReview?.summary_md ??
                        `Hôm nay còn **${remainingCount} việc** chưa xong. Bấm **Nhìn lại ngay** để Bộ não AI tóm tắt nhịp độ, khung giờ trống và gợi ý cân bằng 5 mảng.`,
                    ),
                  }}
                />
                {suggestions.length > 0 && (
                  <div className="flex flex-col gap-2">
                    {suggestions.map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between gap-2.5 rounded-xl px-3 py-2.5"
                        style={{
                          backgroundColor: "var(--pf-sidebar)",
                          border: "1px solid var(--pf-border)",
                        }}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold">{s.title}</span>
                            {s.blocked_by_manual_lock && (
                              <span
                                className="inline-flex shrink-0 items-center gap-0.5 rounded px-1 py-0.5 text-[9.5px] font-bold"
                                style={{
                                  backgroundColor:
                                    "color-mix(in srgb, var(--pf-danger) 14%, transparent)",
                                  color: "var(--pf-danger)",
                                }}
                              >
                                <LockKeyhole weight="BoldDuotone" size={10} color="currentColor" />
                                BR-002
                              </span>
                            )}
                          </div>
                          <p
                            className="m-0 mt-0.5 text-[11px] leading-snug"
                            style={{ color: "var(--pf-muted)" }}
                          >
                            {s.reason}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={Boolean(s.applied_at_utc)}
                          onClick={() => void applyAiSuggestion(s.id)}
                          className="shrink-0 cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] font-bold disabled:opacity-50"
                          style={{
                            backgroundColor: s.applied_at_utc ? "var(--pf-card)" : "var(--pf-accent)",
                            color: s.applied_at_utc ? "var(--pf-muted)" : "var(--pf-accent-fg)",
                          }}
                        >
                          {s.applied_at_utc ? "Đã áp dụng" : "Áp dụng"}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {(loadingAi || lastDockThought === "review") && (
                  <div className="px-1 pt-0.5">
                    <AiThinkingText
                      thinking={loadingAi}
                      thinkingLabel="Đang nhìn lại lịch ngày…"
                      doneLabel={(sec) => `Đã nhìn lại trong ${sec}s`}
                      thoughts={[
                        `Rà soát ${dayTasks.length} đầu việc và trục giờ Timebox hôm nay`,
                        "Tính khoảng giờ trống và cân bằng 5 mảng trong tuần",
                        `Soạn nhận xét đồng hành qua ${providerLabel}`,
                      ]}
                    />
                  </div>
                )}
              </div>
            ) : (
              <>
                {extras.aiChat.length === 0 && (
              <div
                className="rounded-xl p-3 text-xs leading-relaxed"
                style={{
                  backgroundColor: "var(--pf-bg)",
                  border: "1px dashed var(--pf-border)",
                  color: "var(--pf-muted)",
                }}
              >
                <div className="mb-1 font-bold" style={{ color: "var(--pf-text)" }}>
                  Mình là Bộ não PlanFlow — đồng hành như người bạn, giải đáp như người thầy.
                </div>
                <p className="m-0">
                  Mình nắm được lịch Timebox, khoảng giờ trống, cân bằng 5 mảng, kho ghi chú và biên
                  bản họp của bạn. Bạn có thể hỏi về kế hoạch, nhờ diễn giải tài liệu, soạn báo cáo
                  hoặc hỏi bất kỳ kiến thức nào.
                </p>
                {(activeNoteTitle || activeMeetingTitle) && (
                  <div
                    className="mt-2 inline-flex rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold"
                    style={{
                      backgroundColor: "var(--pf-accent-soft)",
                      color: "var(--pf-accent)",
                    }}
                  >
                    Đang đọc: {activeNoteTitle ?? activeMeetingTitle}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-col gap-2">
              {extras.aiChat.map((m, idx) => {
                const isLastAi =
                  m.role === "ai" &&
                  idx === extras.aiChat.length - 1 &&
                  !aiChatLoading;
                const appliedSet = new Set(m.appliedActionIndices ?? []);
                return (
                  <div
                    key={idx}
                    className="rounded-xl px-3 py-2 text-xs leading-relaxed"
                    style={
                      m.role === "user"
                        ? {
                            backgroundColor: "var(--pf-accent-soft)",
                            marginLeft: "36px",
                          }
                        : {
                            backgroundColor: "var(--pf-bg)",
                            border: "1px solid var(--pf-border)",
                            marginRight: "16px",
                          }
                    }
                  >
                    <div
                      className="mb-0.5 text-[10px] font-bold"
                      style={{ color: "var(--pf-muted)" }}
                    >
                      {m.role === "user" ? "Bạn" : "Bộ não PlanFlow"}
                    </div>
                    {m.role === "ai" ? (
                      <div
                        className="pf-note-richtext"
                        dangerouslySetInnerHTML={{ __html: markdownToSafeHtml(m.text) }}
                      />
                    ) : (
                      <div className="whitespace-pre-wrap">{m.text}</div>
                    )}

                    {m.role === "ai" && m.actions && m.actions.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5 border-t pt-2" style={{ borderColor: "var(--pf-border)" }}>
                        {m.actions.map((act, aIdx) => {
                          const done = appliedSet.has(aIdx);
                          return (
                            <button
                              key={`${idx}-${aIdx}-${act.label}`}
                              type="button"
                              disabled={done}
                              onClick={() => void executeAiChatAction(idx, aIdx, act)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-opacity disabled:cursor-default disabled:opacity-65"
                              style={{
                                backgroundColor: done
                                  ? "var(--pf-sidebar)"
                                  : "var(--pf-accent)",
                                color: done ? "var(--pf-muted)" : "var(--pf-accent-fg)",
                              }}
                            >
                              {done && (
                                <CheckCircle weight="BoldDuotone" size={12} color="currentColor" />
                              )}
                              <span>{done ? "Đã thực hiện" : act.label}</span>
                              {!done && (
                                <span className="opacity-80">· {getActionBadge(act.kind)}</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {isLastAi && m.followUps && m.followUps.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {m.followUps.map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() => submitChat(q)}
                            className="cursor-pointer rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold transition-colors"
                            style={{
                              backgroundColor: "var(--pf-card)",
                              border: "1px solid var(--pf-border)",
                              color: "var(--pf-accent)",
                            }}
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {(aiChatLoading || lastDockThought === "chat") && (
                <div className="px-1 pt-0.5">
                  <AiThinkingText
                    thinking={aiChatLoading}
                    thinkingLabel="Bộ não đang suy nghĩ…"
                    doneLabel={(sec) => `Đã suy nghĩ trong ${sec}s`}
                    thoughts={[
                      "Đọc màn hình đang mở, lịch Timebox, ghi chú và biên bản họp liên quan",
                      "Áp dụng phong cách, hồ sơ và bài học bạn đã dạy AI",
                      `Diễn giải câu trả lời và đề xuất hành động qua ${providerLabel}`,
                    ]}
                  />
                </div>
              )}
            </div>
              </>
            )}
          </div>

          <div
            className="flex shrink-0 flex-col gap-2 border-t px-3.5 py-2.5"
            style={{ borderColor: "var(--pf-border)" }}
          >
            <div className="flex flex-wrap gap-1.5">
              {contextChips.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => submitChat(chip.q)}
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
              placeholder="Hỏi Bộ não AI về lịch, ghi chú, biên bản hay kiến thức..."
              tooltipText="Chèn gợi ý nhanh"
              onSubmit={(val) => {
                submitChat(val);
                setChatText("");
              }}
            />

            <div
              className="h-[3px] overflow-hidden rounded-full"
              style={{ backgroundColor: "var(--pf-border)" }}
            >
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
        title="Mở Bộ não AI PlanFlow (Ctrl+J)"
        className="flex h-11 cursor-pointer items-center gap-2.5 rounded-full pl-3 pr-1.5 backdrop-blur-md transition-transform hover:-translate-y-0.5"
        style={{
          backgroundColor: "var(--pf-surface)",
          border: "1.5px solid var(--pf-border)",
          boxShadow: "0 12px 32px rgba(0,0,0,0.16)",
        }}
      >
        <AugmentAiLogo size={17} className="text-[#7c3aed]" />
        <span className="text-xs font-bold">
          {aiConfig.provider === "offline"
            ? "Bộ não AI"
            : aiConfig.provider === "gemini"
              ? "Gemini AI"
              : aiConfig.provider === "ollama"
                ? "Ollama AI"
                : "OpenAI"}
        </span>
        <span
          className="hidden max-w-[200px] truncate text-[11.5px] sm:inline"
          style={{ color: "var(--pf-muted)" }}
        >
          {remainingCount > 0
            ? `Còn ${remainingCount} việc · Hỏi nhanh...`
            : "Sẵn sàng đồng hành..."}
        </span>
        <span
          className="pf-mono hidden rounded px-1.5 py-0.5 text-[10px] sm:inline"
          style={{ backgroundColor: "var(--pf-sidebar)", border: "1px solid var(--pf-border)" }}
        >
          Ctrl+J
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setAiDockOpen(true);
            focusInputSoon();
          }}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-bold"
          style={{ backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }}
        >
          {aiChatLoading && <AiSpinner size={12} />}
          {aiChatLoading ? "Đang nghĩ..." : "Hỏi AI"}
        </button>
      </div>
    </div>
  );
}
