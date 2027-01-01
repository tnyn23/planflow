// Cac thanh phan noi desktop: Pomodoro ZM3 (25/15/5 + am thanh), Command Palette Ctrl+K, Spotlight Q1 + Mic VO3, Cai dat ST3 4 tab & Sticky Note Ghim noi
import { useEffect, useRef, useState } from "react";

import { Microphone3 } from "../icons/SolarIcons";
import {
  downloadTextFile,
  formatFileSize,
  formatRecTime,
  playCrispPop,
  sanitizeNoteHtml,
} from "../../lib/helpers";
import { tr } from "../../lib/i18n";
import { resolveEffectiveTheme, usePlanFlowStore } from "../../store/usePlanFlowStore";
import { HsvColorPicker } from "../lucian/HsvColorPicker";
import { IosSwitch } from "../uiverse/IosSwitch";
import { AiConnectTab, AiTrainTab } from "./AiSettingsPanel";

export function DesktopOverlays() {
  const {
    settings,
    desktopPrefs,
    extras,
    dayTasks,
    weekTasks,
    milestones,
    trashTasks,
    trashMilestones,
    snapshots,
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
    saveDesktopPrefs,
    sendTestNotification,
    mutateExtras,
    seedStarterData,
    loadTrashAndSnapshots,
    restoreTrashTask,
    purgeTrashTask,
    restoreTrashMilestone,
    purgeTrashMilestone,
    createSnapshotNow,
    importBackupJson,
    pushToast,
  } = usePlanFlowStore();

  // Pomodoro state (56px orb -> expanded on hover)
  const [pomoPresetMins, setPomoPresetMins] = useState(25);
  const [pomoSec, setPomoSec] = useState(25 * 60);
  const [pomoRunning, setPomoRunning] = useState(false);

  // Command palette & Spotlight inputs + VO3 voice recognition
  const [palQuery, setPalQuery] = useState("");
  const [spotInput, setSpotInput] = useState("");
  const [spotListening, setSpotListening] = useState(false);
  const [pinnedCollapsed, setPinnedCollapsed] = useState(false);
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const spotSpeechRef = useRef<{ stop: () => void } | null>(null);

  // Giu DOM trong 290ms khi dong Settings Drawer de hieu ung truot ra chay muot
  const [settingsMounted, setSettingsMounted] = useState(settingsOpen);
  const [settingsShown, setSettingsShown] = useState(settingsOpen);

  useEffect(() => {
    if (settingsOpen) {
      setSettingsMounted(true);
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => setSettingsShown(true));
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        window.cancelAnimationFrame(raf2);
      };
    }
    setSettingsShown(false);
    const t = window.setTimeout(() => setSettingsMounted(false), 290);
    return () => window.clearTimeout(t);
  }, [settingsOpen]);

  useEffect(() => {
    if (settingsOpen && settingsTab === "data") {
      void loadTrashAndSnapshots();
    }
  }, [settingsOpen, settingsTab, loadTrashAndSnapshots]);

  useEffect(() => {
    if (!pomoRunning) return;
    const t = window.setInterval(() => {
      setPomoSec((prev) => {
        if (prev <= 1) {
          setPomoRunning(false);
          playCrispPop(settings.sound_enabled);
          mutateExtras(
            (p) => ({ ...p, xp: p.xp + 40 }),
            `Hoàn thành phiên Pomodoro ${pomoPresetMins}p (+40 XP)`,
          );
          return pomoPresetMins * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [pomoRunning, pomoPresetMins, settings.sound_enabled, mutateExtras]);

  useEffect(() => {
    if (!spotlightOpen && spotSpeechRef.current) {
      try {
        spotSpeechRef.current.stop();
      } catch {
        // Bo qua
      }
      spotSpeechRef.current = null;
      setSpotListening(false);
    }
  }, [spotlightOpen]);

  const toggleSpotlightVoice = () => {
    if (spotListening) {
      try {
        spotSpeechRef.current?.stop();
      } catch {
        // Bo qua
      }
      spotSpeechRef.current = null;
      setSpotListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      pushToast("WebView chưa hỗ trợ nhận diện giọng nói trực tiếp — hãy gõ nhanh hoặc dùng Ghi âm trong Ghi chú");
      return;
    }
    try {
      const sr = new SR();
      sr.lang = "vi-VN";
      sr.continuous = false;
      sr.interimResults = true;
      sr.onresult = (ev) => {
        let txt = "";
        for (let i = 0; i < ev.results.length; i++) {
          txt += `${ev.results[i][0].transcript} `;
        }
        setSpotInput(txt.trim());
      };
      sr.onerror = () => {
        setSpotListening(false);
        spotSpeechRef.current = null;
      };
      sr.onend = () => {
        setSpotListening(false);
        spotSpeechRef.current = null;
      };
      sr.start();
      spotSpeechRef.current = sr;
      setSpotListening(true);
    } catch {
      setSpotListening(false);
      pushToast("Không thể mở Micro để nhập giọng nói");
    }
  };

  const handleImportBackupFile = (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const raw = typeof reader.result === "string" ? reader.result : "";
      if (raw.trim()) void importBackupJson(raw);
    };
    reader.readAsText(f, "utf-8");
  };

  const palCommands = [
    { label: "Mở Tổng quan (Dashboard)", fn: () => setActiveTab("dashboard") },
    { label: "Mở Kế hoạch Hôm nay & Timebox", fn: () => setActiveTab("daily") },
    { label: "Mở Tuần Eisenhower 2×2", fn: () => setActiveTab("weekly") },
    { label: "Mở Lịch, Âm lịch & Mốc hạn chót", fn: () => setActiveTab("calendar") },
    { label: "Mở Ghi chú, Ghi âm & AI chia dòng", fn: () => setActiveTab("notes") },
    { label: "Mở Công cụ Đổi định dạng file (Word / Excel / PDF)", fn: () => setActiveTab("converter") },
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
    { label: "Sao lưu, Khôi phục JSON & Thùng rác 30 ngày", fn: () => openSettingsAt("data") },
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
        className={`pf-pomo-float pf-no-print ${pomoRunning ? "expanded" : ""}`}
        title="Rê chuột vào để điều khiển Pomodoro (25 / 15 / 5 phút)"
      >
        <div
          className="pf-mono flex h-11 w-11 flex-none items-center justify-center rounded-full text-[11px] font-bold"
          style={{ backgroundColor: "var(--pf-accent-soft)", color: "var(--pf-accent)" }}
        >
          {formatRecTime(pomoSec)}
        </div>
        <div className="flex flex-col gap-0.5 whitespace-nowrap">
          <div className="flex items-center gap-1.5">
            <span className="max-w-[78px] truncate text-[11px] font-bold">{pomoTaskTitle}</span>
            <button
              type="button"
              onClick={() => setPomoRunning((r) => !r)}
              className="cursor-pointer rounded-lg px-2 py-0.5 text-[10.5px] font-bold"
              style={{ backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }}
            >
              {pomoRunning ? "Dừng" : "Bắt đầu"}
            </button>
            <button
              type="button"
              onClick={() => {
                setPomoRunning(false);
                setPomoSec(pomoPresetMins * 60);
              }}
              className="cursor-pointer rounded-lg px-1.5 py-0.5 text-[10.5px] font-semibold"
              style={{ backgroundColor: "var(--pf-sidebar)" }}
            >
              Đặt lại
            </button>
          </div>
          <div className="flex items-center gap-1">
            {[25, 15, 5].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setPomoRunning(false);
                  setPomoPresetMins(m);
                  setPomoSec(m * 60);
                }}
                className="pf-mono cursor-pointer rounded px-1.5 py-0 text-[9.5px] font-bold"
                style={{
                  backgroundColor: pomoPresetMins === m ? "var(--pf-accent-soft)" : "transparent",
                  color: pomoPresetMins === m ? "var(--pf-accent)" : "var(--pf-muted)",
                }}
              >
                {m}p
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Floating Pinned Sticky Note (Ghim noi khi chuyen tab) */}
      {pinnedNote && (
        <div
          className={`pf-sticky-sheet pf-dock-enter pf-no-print pf-paper-${pinnedNote.paper} fixed bottom-16 left-5 z-40 w-[330px] max-w-[calc(100vw-40px)] shadow-2xl`}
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
              className="pf-note-richtext max-h-[210px] overflow-y-auto px-3.5 py-2.5 text-xs leading-relaxed"
              dangerouslySetInnerHTML={{ __html: sanitizeNoteHtml(pinnedNote.html) }}
            />
          )}
        </div>
      )}

      {/* Slide-Over Settings ST3 + Theme Studio (#479 HSV Picker) + 4 Tab */}
      {settingsMounted && (
        <>
          <div
            className={`pf-no-print pf-drawer-backdrop ${settingsShown ? "is-open" : ""}`}
            onClick={() => setSettingsOpen(false)}
          />
          <div
            className={`pf-no-print pf-drawer-panel flex w-[440px] max-w-[95vw] flex-col gap-3.5 overflow-y-auto p-5 ${
              settingsShown ? "is-open" : ""
            }`}
          >
            <div className="flex items-center justify-between">
              <h2 className="m-0 text-base font-bold">{tr(settings.language, "settings.title")}</h2>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="cursor-pointer rounded-lg px-3 py-1 text-xs font-semibold"
                style={{ backgroundColor: "var(--pf-sidebar)" }}
              >
                {tr(settings.language, "settings.close")}
              </button>
            </div>

            {/* 4 Tab Cai dat: Giao dien | Ket noi AI | Day AI | Du lieu */}
            <div
              className="grid grid-cols-4 gap-1 rounded-xl p-1"
              style={{ backgroundColor: "var(--pf-sidebar)", border: "1px solid var(--pf-border)" }}
            >
              {(
                [
                  { id: "appearance", label: tr(settings.language, "settings.tab.appearance") },
                  { id: "ai_connect", label: tr(settings.language, "settings.tab.aiConnect") },
                  { id: "ai_train", label: tr(settings.language, "settings.tab.aiTrain") },
                  { id: "data", label: tr(settings.language, "settings.tab.data") },
                ] as const
              ).map((t) => {
                const active = settingsTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSettingsTab(t.id)}
                    className="cursor-pointer rounded-lg py-1.5 text-[11.5px] font-bold transition-colors"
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

            <div key={settingsTab} className="pf-view-enter flex flex-col gap-3">
            {settingsTab === "ai_connect" ? (
              <AiConnectTab />
            ) : settingsTab === "ai_train" ? (
              <AiTrainTab />
            ) : settingsTab === "data" ? (
              <div className="flex flex-col gap-3">
                {/* Snapshot SQLite tu dong 14 ngay */}
                <div className="pf-card flex flex-col gap-2.5 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">Sao lưu SQLite tự động (giữ 14 ngày)</span>
                    <button
                      type="button"
                      onClick={() => void createSnapshotNow()}
                      className="cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold"
                      style={{ backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }}
                    >
                      Chụp ngay
                    </button>
                  </div>
                  <p className="m-0 text-[11px]" style={{ color: "var(--pf-muted)" }}>
                    Tự tạo bản chụp an toàn (WAL-safe VACUUM INTO) mỗi ngày khi mở PlanFlow. Không chứa API Key.
                  </p>
                  {snapshots.length > 0 ? (
                    <div className="flex max-h-[130px] flex-col gap-1 overflow-y-auto">
                      {snapshots.map((s) => (
                        <div
                          key={s.file_name}
                          className="flex items-center justify-between rounded-lg px-2.5 py-1 text-[11px]"
                          style={{ backgroundColor: "var(--pf-sidebar)" }}
                        >
                          <span className="pf-mono truncate">{s.file_name}</span>
                          <span className="pf-mono flex-none" style={{ color: "var(--pf-muted)" }}>
                            {formatFileSize(s.size_bytes)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-[11px]" style={{ color: "var(--pf-muted)" }}>
                      Chưa có snapshot cục bộ (bấm <b>Chụp ngay</b> khi đang mở Desktop app).
                    </div>
                  )}
                </div>

                {/* Xuat / Nhap goi JSON */}
                <div className="pf-card flex flex-col gap-2 p-3.5">
                  <div className="text-xs font-bold">Xuất & Khôi phục gói JSON</div>
                  <div className="flex gap-2">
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
                      className="flex-1 cursor-pointer rounded-xl px-3 py-2 text-xs font-bold"
                      style={{ backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }}
                    >
                      Xuất JSON
                    </button>
                    <input
                      ref={backupInputRef}
                      type="file"
                      accept=".json,application/json"
                      className="hidden"
                      onChange={(e) => {
                        handleImportBackupFile(e.target.files);
                        e.target.value = "";
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => backupInputRef.current?.click()}
                      className="flex-1 cursor-pointer rounded-xl px-3 py-2 text-xs font-bold"
                      style={{
                        backgroundColor: "var(--pf-sidebar)",
                        border: "1px solid var(--pf-border)",
                      }}
                    >
                      Khôi phục JSON
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => void seedStarterData()}
                    className="cursor-pointer rounded-xl px-3 py-1.5 text-[11.5px] font-semibold"
                    style={{
                      backgroundColor: "var(--pf-bg)",
                      border: "1px dashed var(--pf-border)",
                      color: "var(--pf-muted)",
                    }}
                  >
                    Nạp thêm dữ liệu mẫu Sinh viên năm 4 vào SQLite DB
                  </button>
                </div>

                {/* Thung rac 30 ngay (BR-004, BK3) */}
                <div className="pf-card flex flex-col gap-2 p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">
                      Thùng rác 30 ngày ({trashTasks.length + trashMilestones.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => void loadTrashAndSnapshots()}
                      className="cursor-pointer text-[11px] font-semibold"
                      style={{ color: "var(--pf-accent)" }}
                    >
                      Làm mới
                    </button>
                  </div>
                  {trashTasks.length === 0 && trashMilestones.length === 0 ? (
                    <div className="text-[11px]" style={{ color: "var(--pf-muted)" }}>
                      Thùng rác đang trống. Mục đã xóa sẽ lưu an toàn 30 ngày trước khi tự dọn.
                    </div>
                  ) : (
                    <div className="flex max-h-[210px] flex-col gap-1.5 overflow-y-auto">
                      {trashMilestones.map((m) => (
                        <div
                          key={m.id}
                          className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[11px]"
                          style={{ backgroundColor: "var(--pf-sidebar)" }}
                        >
                          <span className="min-w-0 truncate">
                            <b>[Mốc]</b> {m.title}
                          </span>
                          <div className="flex flex-none gap-1">
                            <button
                              type="button"
                              onClick={() => void restoreTrashMilestone(m.id)}
                              className="cursor-pointer rounded px-2 py-0.5 font-bold"
                              style={{ backgroundColor: "var(--pf-accent-soft)", color: "var(--pf-accent)" }}
                            >
                              Khôi phục
                            </button>
                            <button
                              type="button"
                              onClick={() => void purgeTrashMilestone(m.id)}
                              className="cursor-pointer rounded px-2 py-0.5 font-bold"
                              style={{ color: "var(--pf-danger)" }}
                            >
                              Xóa hẳn
                            </button>
                          </div>
                        </div>
                      ))}
                      {trashTasks.map((t) => (
                        <div
                          key={t.id}
                          className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[11px]"
                          style={{ backgroundColor: "var(--pf-sidebar)" }}
                        >
                          <span className="min-w-0 truncate">{t.title}</span>
                          <div className="flex flex-none gap-1">
                            <button
                              type="button"
                              onClick={() => void restoreTrashTask(t.id)}
                              className="cursor-pointer rounded px-2 py-0.5 font-bold"
                              style={{ backgroundColor: "var(--pf-accent-soft)", color: "var(--pf-accent)" }}
                            >
                              Khôi phục
                            </button>
                            <button
                              type="button"
                              onClick={() => void purgeTrashTask(t.id)}
                              className="cursor-pointer rounded px-2 py-0.5 font-bold"
                              style={{ color: "var(--pf-danger)" }}
                            >
                              Xóa hẳn
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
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
                  <div className="text-xs font-bold">Tùy chọn Trải nghiệm & Dung lượng ngày</div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span>Quỹ thời gian làm việc/ngày</span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="range"
                        min={240}
                        max={720}
                        step={30}
                        value={settings.daily_capacity_minutes}
                        onChange={(e) =>
                          void updateSettings({ daily_capacity_minutes: Number(e.target.value) })
                        }
                        className="w-[100px]"
                      />
                      <span className="pf-mono text-[11px] font-bold">
                        {settings.daily_capacity_minutes}m
                      </span>
                    </div>
                  </div>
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
                        void updateSettings({
                          theme_mode: v ? "auto" : resolveEffectiveTheme(settings.theme_mode),
                        })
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

                <div className="pf-card flex flex-col gap-3 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-bold">Desktop Windows (Khay hệ thống & Thông báo)</div>
                    <button
                      type="button"
                      onClick={() => void sendTestNotification()}
                      className="cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold"
                      style={{ backgroundColor: "var(--pf-accent-soft)", color: "var(--pf-accent)" }}
                    >
                      Gửi thử
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span>Nhắc việc Timebox & hạn chót (G3)</span>
                    <IosSwitch
                      checked={desktopPrefs.notifications_enabled}
                      ariaLabel="Bật thông báo nhắc việc Windows"
                      onChange={(v) => void saveDesktopPrefs({ notifications_enabled: v })}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span>Nhắc trước giờ Timebox</span>
                    <div className="flex items-center gap-1">
                      {[5, 10, 15].map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => void saveDesktopPrefs({ lead_minutes: m })}
                          className="pf-mono cursor-pointer rounded-lg px-2 py-1 text-[11px] font-bold"
                          style={
                            desktopPrefs.lead_minutes === m
                              ? { backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }
                              : { backgroundColor: "var(--pf-sidebar)", color: "var(--pf-muted)" }
                          }
                        >
                          {m}p
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span>Thu xuống khay hệ thống khi bấm đóng</span>
                    <IosSwitch
                      checked={desktopPrefs.minimize_to_tray}
                      ariaLabel="Thu xuống khay hệ thống khi đóng"
                      onChange={(v) => void saveDesktopPrefs({ minimize_to_tray: v })}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span>Khởi động cùng Windows (ẩn khay hệ thống)</span>
                    <IosSwitch
                      checked={desktopPrefs.launch_at_login}
                      ariaLabel="Khởi động PlanFlow cùng Windows"
                      onChange={(v) => void saveDesktopPrefs({ launch_at_login: v })}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span>Giữ Ctrl + Kéo file bật Vòng tròn Donut</span>
                    <IosSwitch
                      checked={desktopPrefs.ctrl_drag_donut}
                      ariaLabel="Bật Vòng tròn Donut khi giữ Ctrl và kéo file"
                      onChange={(v) => void saveDesktopPrefs({ ctrl_drag_donut: v })}
                    />
                  </div>
                  <div className="text-[11px]" style={{ color: "var(--pf-muted)" }}>
                    Ghi nhanh:{" "}
                    <b className="pf-mono">{desktopPrefs.active_shortcut || "Alt+Shift+Space"}</b>
                    {" • "}Đổi file nhanh: <b className="pf-mono">Alt+Shift+D</b>
                  </div>
                </div>
              </>
            )}
            </div>
          </div>
        </>
      )}

      {/* Command Palette Ctrl+K */}
      {paletteOpen && (
        <div
          className="pf-no-print pf-modal-backdrop fixed inset-0 z-60 flex items-start justify-center bg-black/45 pt-[12vh] backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPaletteOpen(false);
          }}
        >
          <div
            className="pf-modal-enter flex w-[540px] max-w-[94vw] flex-col gap-2.5 rounded-2xl p-4 shadow-2xl"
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
              {palCommands.slice(0, 10).map((cmd) => (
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

      {/* Spotlight Quick Capture Q1 (Ctrl+Shift+Space) + Mic VO3 */}
      {spotlightOpen && (
        <div
          className="pf-no-print pf-modal-backdrop fixed inset-0 z-60 flex items-start justify-center bg-black/45 pt-[14vh] backdrop-blur-xs"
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
            className="pf-modal-enter flex w-[540px] max-w-[94vw] flex-col gap-3 rounded-2xl p-4 shadow-2xl"
            style={{ backgroundColor: "var(--pf-card)", border: "1.5px solid var(--pf-border)" }}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold">Spotlight Ghi Nhanh (Ctrl+Shift+Space)</span>
              <span className="pf-mono text-[10.5px]" style={{ color: "var(--pf-muted)" }}>
                AI tự phân loại ngay (Kiểu A)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                autoFocus
                required
                value={spotInput}
                onChange={(e) => setSpotInput(e.target.value)}
                placeholder="VD: Viết Chương 2 đồ án trước 17h, Đóng tiền trọ, Chạy bộ 30 phút..."
                className="min-w-0 flex-1 rounded-xl px-3.5 py-2.5 text-sm outline-none"
                style={{ backgroundColor: "var(--pf-bg)", border: "1.5px solid var(--pf-accent)" }}
              />
              <button
                type="button"
                onClick={toggleSpotlightVoice}
                title="Nhập giọng nói tiếng Việt (VO3)"
                aria-label="Nhập giọng nói tiếng Việt"
                className="flex h-10 w-10 flex-none cursor-pointer items-center justify-center rounded-xl border"
                style={
                  spotListening
                    ? {
                        backgroundColor: "var(--pf-danger)",
                        borderColor: "var(--pf-danger)",
                        color: "#fff",
                      }
                    : {
                        backgroundColor: "var(--pf-sidebar)",
                        borderColor: "var(--pf-border)",
                        color: "var(--pf-accent)",
                      }
                }
              >
                <Microphone3 weight="BoldDuotone" size={18} color="currentColor" />
              </button>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[11px]" style={{ color: "var(--pf-muted)" }}>
                {spotListening
                  ? "Đang nghe tiếng Việt..."
                  : "Hỗ trợ gõ tự nhiên, giọng nói (VO3) hoặc cú pháp !P1 @Mốc ~45m #tag"}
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
