// Cac thanh phan noi desktop: Pomodoro ZM3, Command Palette Ctrl+K, Spotlight Q1, Cai dat ST3 (#479) & Sticky Note Ghim noi
import { useEffect, useState } from "react";

import { downloadTextFile, formatRecTime, sanitizeNoteHtml } from "../../lib/helpers";
import { resolveEffectiveTheme, usePlanFlowStore } from "../../store/usePlanFlowStore";
import { HsvColorPicker } from "../lucian/HsvColorPicker";
import { IosSwitch } from "../uiverse/IosSwitch";
import { AiConnectTab, AiTrainTab } from "./AiSettingsPanel";

export function DesktopOverlays() {
  const {
    settings,
    extras,
    dayTasks,
    weekTasks,
    milestones,
    settingsOpen,
    settingsTab,
    paletteOpen,
    spotlightOpen,
    pinnedNoteId,
    pomoTaskTitle,
    setActiveTab,
    setSettingsOpen,
    setSettingsTab,
    openSettingsAt,
    setPaletteOpen,
    setSpotlightOpen,
    togglePinNote,
    quickCapture,
    runAiReview,
    updateSettings,
    mutateExtras,
    seedStarterData,
    pushToast,
  } = usePlanFlowStore();

  // Pomodoro state (56px orb -> 278px on hover)
  const [pomoSec, setPomoSec] = useState(25 * 60);
  const [pomoRunning, setPomoRunning] = useState(false);

  // Command palette & Spotlight inputs
  const [palQuery, setPalQuery] = useState("");
  const [spotInput, setSpotInput] = useState("");
  const [pinnedCollapsed, setPinnedCollapsed] = useState(false);

  useEffect(() => {
    if (!pomoRunning) return;
    const t = window.setInterval(() => {
      setPomoSec((prev) => {
        if (prev <= 1) {
          setPomoRunning(false);
          mutateExtras((p) => ({ ...p, xp: p.xp + 40 }), "Hoàn thành phiên tập trung Pomodoro (+40 XP)");
          return 25 * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [pomoRunning, mutateExtras]);

  const palCommands = [
    { label: "Mở Tổng quan (Dashboard)", fn: () => setActiveTab("dashboard") },
    { label: "Mở Kế hoạch Hôm nay & Timebox", fn: () => setActiveTab("daily") },
    { label: "Mở Tuần Eisenhower 2×2", fn: () => setActiveTab("weekly") },
    { label: "Mở Lịch & Âm lịch UTC+7", fn: () => setActiveTab("calendar") },
    { label: "Mở Ghi chú, Ghi âm & AI chia dòng", fn: () => setActiveTab("notes") },
    { label: "Mở Mục tiêu, Thói quen & Hũ Thành Tựu", fn: () => setActiveTab("milestones") },
    { label: "Chạy AI Đánh giá tải hôm nay", fn: () => void runAiReview() },
    {
      label: "Đổi Chế độ Ngày ↔ Đêm",
      fn: () =>
        void updateSettings({
          theme_mode: resolveEffectiveTheme(settings.theme_mode) === "dark" ? "light" : "dark",
        }),
    },
    { label: "Mở Cài đặt & Chọn màu (#479)", fn: () => openSettingsAt("appearance") },
    { label: "Kết nối AI thật (Gemini / OpenAI / Ollama)", fn: () => openSettingsAt("ai_connect") },
    { label: "Dạy AI cá nhân hóa (Hồ sơ, Luật & Bài học)", fn: () => openSettingsAt("ai_train") },
    ...weekTasks.slice(0, 8).map((t) => ({
      label: `Công việc: ${t.title} (${t.priority})`,
      fn: () => setActiveTab("daily"),
    })),
  ].filter((c) => c.label.toLowerCase().includes(palQuery.toLowerCase()));

  const pinnedNote = pinnedNoteId
    ? extras.notes.find((n) => n.id === pinnedNoteId) ?? null
    : null;

  return (
    <>
      {/* Floating Pomodoro Morphing Widget ZM3 */}
      <div
        className={`pf-pomo-float ${pomoRunning ? "expanded" : ""}`}
        title="Rê chuột vào để điều khiển Pomodoro"
      >
        <div
          className="pf-mono flex h-11 w-11 flex-none items-center justify-center rounded-full text-[11px] font-bold"
          style={{ backgroundColor: "var(--pf-accent-soft)", color: "var(--pf-accent)" }}
        >
          {formatRecTime(pomoSec)}
        </div>
        <div className="flex items-center gap-1.5 whitespace-nowrap">
          <span className="max-w-[92px] truncate text-[11.5px] font-bold">{pomoTaskTitle}</span>
          <button
            type="button"
            onClick={() => setPomoRunning((r) => !r)}
            className="cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold"
            style={{ backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }}
          >
            {pomoRunning ? "Tạm dừng" : "Bắt đầu"}
          </button>
          <button
            type="button"
            onClick={() => {
              setPomoRunning(false);
              setPomoSec(25 * 60);
            }}
            className="cursor-pointer rounded-lg px-2 py-1 text-[11px] font-semibold"
            style={{ backgroundColor: "var(--pf-sidebar)" }}
          >
            Đặt lại
          </button>
        </div>
      </div>

      {/* Floating Pinned Sticky Note (Ghim noi khi chuyen tab) */}
      {pinnedNote && (
        <div
          className={`pf-sticky-sheet pf-paper-${pinnedNote.paper} fixed bottom-16 left-5 z-40 w-[330px] max-w-[calc(100vw-40px)] shadow-2xl`}
        >
          <div
            className="flex items-center justify-between border-b px-3 py-2"
            style={{
              backgroundColor: "var(--paper-head)",
              borderColor: "var(--paper-border)",
            }}
          >
            <span className="max-w-[200px] truncate text-xs font-bold">{pinnedNote.title}</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPinnedCollapsed((c) => !c)}
                className="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-xs font-bold"
                title="Thu gọn / Mở rộng"
              >
                —
              </button>
              <button
                type="button"
                onClick={() => togglePinNote(pinnedNote.id)}
                className="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-sm font-bold"
                title="Đóng cửa sổ ghim"
              >
                ×
              </button>
            </div>
          </div>
          {!pinnedCollapsed && (
            <div
              className="max-h-[210px] overflow-y-auto px-3.5 py-2.5 text-xs leading-relaxed"
              dangerouslySetInnerHTML={{ __html: sanitizeNoteHtml(pinnedNote.html) }}
            />
          )}
        </div>
      )}

      {/* Slide-Over Settings ST3 + Theme Studio (#479 HSV Picker) */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-60 flex justify-end bg-black/45 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSettingsOpen(false);
          }}
        >
          <div
            className="flex h-full w-[420px] max-w-[95vw] flex-col gap-3.5 overflow-y-auto border-l p-5 shadow-2xl"
            style={{ backgroundColor: "var(--pf-card)", borderColor: "var(--pf-border)" }}
          >
            <div className="flex items-center justify-between">
              <h2 className="m-0 text-base font-bold">Cài đặt & Trợ lý AI</h2>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="cursor-pointer rounded-lg px-3 py-1 text-xs font-semibold"
                style={{ backgroundColor: "var(--pf-sidebar)" }}
              >
                Đóng
              </button>
            </div>

            {/* 3 Tab Cai dat: Giao dien | Ket noi AI | Day AI */}
            <div
              className="grid grid-cols-3 gap-1 rounded-xl p-1"
              style={{ backgroundColor: "var(--pf-sidebar)", border: "1px solid var(--pf-border)" }}
            >
              {(
                [
                  { id: "appearance", label: "Giao diện" },
                  { id: "ai_connect", label: "Kết nối AI" },
                  { id: "ai_train", label: "Dạy AI" },
                ] as const
              ).map((t) => {
                const active = settingsTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSettingsTab(t.id)}
                    className="cursor-pointer rounded-lg py-1.5 text-xs font-bold transition-colors"
                    style={
                      active
                        ? { backgroundColor: "var(--pf-card)", color: "var(--pf-accent)" }
                        : { color: "var(--pf-muted)" }
                    }
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            {settingsTab === "ai_connect" ? (
              <AiConnectTab />
            ) : settingsTab === "ai_train" ? (
              <AiTrainTab />
            ) : (
              <>
            <div className="pf-card flex flex-col gap-2.5 p-3.5">
              <div className="text-xs font-bold">Chọn màu chủ đạo (Lucian #479)</div>
              <HsvColorPicker
                value={settings.accent_hex}
                onChange={(hex) => void updateSettings({ accent_hex: hex })}
              />
            </div>

            <div className="pf-card flex flex-col gap-3 p-3.5">
              <div className="text-xs font-bold">Tùy chọn Trải nghiệm</div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span>AI tự phân loại ngay khi thêm việc (Kiểu A)</span>
                <IosSwitch
                  checked={settings.auto_classify_on_add}
                  ariaLabel="AI tự phân loại khi thêm việc"
                  onChange={(v) => {
                    void updateSettings({ auto_classify_on_add: v });
                    pushToast(
                      v ? "Đã bật: AI tự phân loại ngay khi thêm việc" : "Đã tắt: Phân loại thủ công",
                    );
                  }}
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span>Tự chuyển chế độ Đêm sau 19:00</span>
                <IosSwitch
                  checked={settings.theme_mode === "auto"}
                  ariaLabel="Tự chuyển chế độ Đêm sau 19:00"
                  onChange={(v) =>
                    void updateSettings({ theme_mode: v ? "auto" : resolveEffectiveTheme(settings.theme_mode) })
                  }
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span>Âm thanh nhấn nhẹ khi hoàn thành (60ms)</span>
                <IosSwitch
                  checked={settings.sound_enabled}
                  ariaLabel="Âm thanh phản hồi"
                  onChange={(v) => void updateSettings({ sound_enabled: v })}
                />
              </div>
            </div>

            <div className="pf-card flex flex-col gap-2.5 p-3.5">
              <div className="text-xs font-bold">Sao lưu dữ liệu ngoại tuyến</div>
              <p className="m-0 text-[11.5px]" style={{ color: "var(--pf-muted)" }}>
                Lưu cục bộ 100% trong SQLite • Thùng rác giữ 30 ngày • Xuất tệp sao lưu JSON an toàn.
              </p>
              <button
                type="button"
                onClick={() => {
                  downloadTextFile(
                    "planflow-backup.json",
                    JSON.stringify({ settings, dayTasks, weekTasks, milestones, extras }, null, 2),
                    "application/json",
                  );
                  pushToast("Đã xuất tệp sao lưu planflow-backup.json");
                }}
                className="cursor-pointer rounded-xl px-3.5 py-2 text-xs font-bold"
                style={{ backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }}
              >
                Xuất gói sao lưu JSON
              </button>
              <button
                type="button"
                onClick={() => void seedStarterData()}
                className="cursor-pointer rounded-xl px-3.5 py-2 text-xs font-semibold"
                style={{
                  backgroundColor: "var(--pf-sidebar)",
                  border: "1px solid var(--pf-border)",
                  color: "var(--pf-text)",
                }}
              >
                Nạp thêm bộ dữ liệu mẫu vào SQLite DB
              </button>
            </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Command Palette Ctrl+K */}
      {paletteOpen && (
        <div
          className="fixed inset-0 z-60 flex items-start justify-center bg-black/45 pt-[12vh] backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPaletteOpen(false);
          }}
        >
          <div
            className="flex w-[540px] max-w-[94vw] flex-col gap-2.5 rounded-2xl p-4 shadow-2xl"
            style={{ backgroundColor: "var(--pf-card)", border: "1.5px solid var(--pf-border)" }}
          >
            <input
              autoFocus
              value={palQuery}
              onChange={(e) => setPalQuery(e.target.value)}
              placeholder="Gõ lệnh hoặc tìm công việc / ghi chú... (Esc để đóng)"
              className="w-full rounded-xl px-3 py-2.5 text-sm outline-none"
              style={{ backgroundColor: "var(--pf-bg)", border: "1.5px solid var(--pf-accent)" }}
            />
            <div className="flex max-h-[300px] flex-col gap-1 overflow-y-auto">
              {palCommands.slice(0, 9).map((cmd) => (
                <button
                  key={cmd.label}
                  type="button"
                  onClick={() => {
                    cmd.fn();
                    setPaletteOpen(false);
                    setPalQuery("");
                  }}
                  className="w-full cursor-pointer rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors hover:opacity-90"
                  style={{ backgroundColor: "var(--pf-sidebar)" }}
                >
                  {cmd.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Spotlight Quick Capture Q1 (Ctrl+Shift+Space) */}
      {spotlightOpen && (
        <div
          className="fixed inset-0 z-60 flex items-start justify-center bg-black/45 pt-[14vh] backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSpotlightOpen(false);
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void quickCapture(spotInput);
              setSpotInput("");
              setSpotlightOpen(false);
            }}
            className="flex w-[540px] max-w-[94vw] flex-col gap-3 rounded-2xl p-4 shadow-2xl"
            style={{ backgroundColor: "var(--pf-card)", border: "1.5px solid var(--pf-border)" }}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold">Spotlight Ghi Nhanh (Ctrl+Shift+Space)</span>
              <span className="pf-mono text-[10.5px]" style={{ color: "var(--pf-muted)" }}>
                AI tự phân loại ngay (Kiểu A)
              </span>
            </div>
            <input
              autoFocus
              required
              value={spotInput}
              onChange={(e) => setSpotInput(e.target.value)}
              placeholder="VD: Viết Chương 2 đồ án trước 17h, Đóng tiền trọ, Chạy bộ 30 phút..."
              className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none"
              style={{ backgroundColor: "var(--pf-bg)", border: "1.5px solid var(--pf-accent)" }}
            />
            <div className="flex items-center justify-between">
              <span className="text-[11px]" style={{ color: "var(--pf-muted)" }}>
                Hỗ trợ gõ tự nhiên hoặc cú pháp nhanh !P1 @Mốc ~45m #tag
              </span>
              <button
                type="submit"
                className="cursor-pointer rounded-xl px-4 py-1.5 text-xs font-bold"
                style={{ backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }}
              >
                Lưu công việc
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
