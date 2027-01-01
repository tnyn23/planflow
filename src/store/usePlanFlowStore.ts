// Quan ly state tap trung bang Zustand: ket noi SQLite qua Tauri IPC + Undo Toast #435 + fallback local browser
import { create } from "zustand";

import {
  findDuplicateTaskInDay,
  findTimeboxConflict,
  formatDateActionLabel,
  inferPlannedDateFromText,
  inferTimeboxStartFromText,
} from "../lib/dateParser";
import {
  AiNoteMode,
  escapeHtml,
  NoteKind,
  PaperThemeId,
  playCrispPop,
} from "../lib/helpers";
import { formatMinsToHHMM, type TimeboxPrefs } from "../lib/timebox";
import {
  AiChatActionDto,
  AiConfigDto,
  AiConnectionTestDto,
  AiLearningExampleDto,
  AiPageContextDto,
  AiReviewDto,
  AiTokenUsageDto,
  AppSettingsDto,
  BackupSnapshotInfo,
  CreateLearningExampleRequest,
  DesktopPrefsDto,
  formatApiError,
  ipc,
  isTauriRuntime,
  ManualUpdateTaskRequest,
  MilestoneDto,
  TaskCategory,
  UpdateAiConfigRequest,
  WorkItemDto,
} from "../lib/ipc";

export type ActiveTab = "dashboard" | "calendar" | "daily" | "weekly" | "notes" | "meetings" | "converter";
export type SidebarGroupId = "dashboard" | "plan" | "notes" | "meetings" | "converter";
export type MeetingSubView = "record" | "archive";
export type SettingsTabId = "appearance" | "ai_connect" | "ai_train" | "data";

export interface CalendarMarker {
  id: string;
  date: string;
  time: string;
  title: string;
  category: string;
  color: string;
  note: string;
}

export interface NoteAttachment {
  name: string;
  size: string;
  color: string;
  dataUrl: string | null;
}

export interface NoteRecording {
  name: string;
  duration: string;
  size?: string;
  audioUrl: string | null;
}

export interface NoteItem {
  id: string;
  paper: PaperThemeId;
  title: string;
  path: string[];
  body: string;
  html: string;
  attachments: NoteAttachment[];
  recordings?: NoteRecording[];
  aiDraftHtml?: string;
  aiExtractedTasks?: string[];
  prevBackup?: { html: string; body: string } | null;
  date?: string;
  kind?: NoteKind;
}

export interface ReadingItem {
  title: string;
  url: string;
  status: "Chưa đọc" | "Đang đọc" | "Đã đọc";
  noteId?: string | null;
}

export interface HabitItem {
  id: string;
  name: string;
  days: number[];
}

export interface WinItem {
  date: string;
  text: string;
}

export interface ToastItem {
  id: string;
  message: string;
  undoneText?: string;
  onUndo?: () => Promise<void> | void;
  durationMs?: number;
}

export interface AiChatMessage {
  role: "ai" | "user";
  text: string;
  actions?: AiChatActionDto[];
  followUps?: string[];
  appliedActionIndices?: number[];
}

export interface WorkspaceExtras {
  calMarkers: CalendarMarker[];
  notes: NoteItem[];
  readingList: ReadingItem[];
  habits: HabitItem[];
  wins: WinItem[];
  mood: string;
  energy: number;
  xp: number;
  tokensUsed: number;
  radar: Record<string, number>;
  aiChat: AiChatMessage[];
  timeboxPrefs?: TimeboxPrefs;
}

export function formatLocalIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function resolveEffectiveTheme(mode: "auto" | "light" | "dark"): "light" | "dark" {
  if (mode === "light" || mode === "dark") return mode;
  const hour = new Date().getHours();
  return hour >= 19 || hour < 6 ? "dark" : "light";
}

export function applyAccentColor(hex: string): void {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return;
  document.documentElement.style.setProperty("--pf-accent", hex);
  document.documentElement.style.setProperty("--pf-accent-soft", `${hex}24`);
  document.documentElement.style.setProperty("--pf-accent-glow", `${hex}47`);
}

function defaultExtras(today: string): WorkspaceExtras {
  const nowDt = new Date();
  const d1 = formatLocalIsoDate(new Date(nowDt.getFullYear(), nowDt.getMonth(), nowDt.getDate() + 1));
  const d3 = formatLocalIsoDate(new Date(nowDt.getFullYear(), nowDt.getMonth(), nowDt.getDate() + 3));
  const d6 = formatLocalIsoDate(new Date(nowDt.getFullYear(), nowDt.getMonth(), nowDt.getDate() + 6));
  return {
    calMarkers: [
      { id: "mk-1", date: today, time: "10:30", title: "Trao đổi nhanh tiến độ nhóm đồ án", category: "Lịch hẹn", color: "#c96442", note: "Ghép slide cùng Nam và Linh" },
      { id: "mk-2", date: d1, time: "09:00", title: "Họp nhóm đồ án & gặp thầy Tuấn", category: "Mốc quan trọng", color: "#e05a5a", note: "Phòng bộ môn tầng 3" },
      { id: "mk-3", date: d3, time: "17:00", title: "Hạn chót nộp bản thảo Chương 1–3 Đồ án", category: "Mốc quan trọng", color: "#e05a5a", note: "Nộp file PDF lên cổng sinh viên" },
      { id: "mk-4", date: d6, time: "14:00", title: "Họp online nhóm đồ án chốt lịch test", category: "Lịch hẹn", color: "#4f93d2", note: "Google Meet 60 phút" },
    ],
    notes: [
      {
        id: "n-1",
        paper: "lavender",
        title: `Nhật ký hôm nay — ${today.split("-").reverse().join("/")}`,
        path: ["Trang chủ", "Học tập", "Nhật ký", "Hôm nay"],
        date: today,
        kind: "daily",
        body: "Sáng nay ưu tiên viết xong Chương 2 đồ án tốt nghiệp trước 11:00 rồi xem lại [[Biên bản họp nhóm Đồ án tốt nghiệp]]. Giữ 3 việc trọng tâm (MIT), nhắc bạn Nam gửi slide demo trước 15:00, chiều chạy bộ 30 phút và rà [[Checklist chuẩn bị CV & Thực tập]].",
        html: '<p><i>"Sáng nay ưu tiên viết xong <b>Chương 2 Đồ án tốt nghiệp</b> trước <b>11:00</b>, sau đó rà lại [[Biên bản họp nhóm Đồ án tốt nghiệp]] trước buổi gặp thầy."</i></p><ul><li>Giữ đúng <b>3 việc trọng tâm (MIT)</b>, không để việc lặt vặt làm phân tâm.</li><li>Nhắc <b>bạn Nam</b> gửi phần slide demo trước <b>15:00</b> để kịp ghép bài.</li><li>Chiều chạy bộ 30 phút cho đỡ mỏi lưng và xem lại [[Checklist chuẩn bị CV & Thực tập]].</li></ul>',
        attachments: [],
        recordings: [],
      },
      {
        id: "n-2",
        paper: "cream",
        title: "Biên bản họp nhóm Đồ án tốt nghiệp",
        path: ["Trang chủ", "Học tập", "Đồ án", "Biên bản họp"],
        date: today,
        kind: "meeting",
        body: "Họp nhóm đồ án (mình, Nam, Linh) cùng thầy Tuấn hướng dẫn: chốt nộp bản thảo Chương 1-3 trước 17:00 ngày 03/01. Mình làm phần phân tích hệ thống và ghép báo cáo, Nam làm slide demo chạy thử, Linh hoàn thiện phần khảo sát người dùng gửi trước tối mai. Hẹn họp lại 09:00 sáng mai để tổng duyệt.",
        html: "<p>Họp nhóm đồ án (<b>mình, Nam, Linh</b>) cùng <b>thầy Tuấn</b> hướng dẫn:</p><ul><li><b>Mốc chốt:</b> Nộp bản thảo Chương 1–3 trước <b>17:00</b> lên hệ thống trường.</li><li><b>Phân công:</b> Mình hoàn thiện Chương 2 &amp; ghép báo cáo; <b>Nam</b> làm slide demo; <b>Linh</b> tổng hợp khảo sát người dùng gửi trước tối mai.</li><li><b>Buổi hẹn tiếp theo:</b> <b>09:00</b> sáng mai họp nhóm tổng duyệt slide.</li></ul>",
        attachments: [],
        recordings: [],
      },
      {
        id: "n-3",
        paper: "mint",
        title: "Checklist chuẩn bị CV & Thực tập",
        path: ["Trang chủ", "Cá nhân", "Thực tập", "Chuẩn bị"],
        date: today,
        kind: "study",
        body: "Rút gọn CV trong 1 trang A4, dọn gọn dự án nổi bật trên GitHub, ôn 10 câu hỏi phỏng vấn cơ bản và giữ chi tiêu sinh viên gọn gàng trong tháng.",
        html: "<ul><li>Rút gọn CV trong <b>1 trang A4</b>, nêu rõ vai trò trong đồ án tốt nghiệp.</li><li>Dọn gọn 2–3 dự án tâm đắc trên GitHub kèm ảnh chụp màn hình và README dễ hiểu.</li><li>Ôn trước câu giới thiệu bản thân (2 phút) và 10 câu hỏi phỏng vấn cơ bản.</li><li>Giữ ngân sách sinh viên gọn gàng, đi ngủ trước <b>23:30</b>.</li></ul>",
        attachments: [],
        recordings: [],
      },
    ],
    readingList: [
      { title: "Đề cương & cấu trúc Chương 1–3 Đồ án", url: "tailieusinhvien.vn", status: "Đang đọc", noteId: "n-1" },
      { title: "Slide báo cáo tiến độ & mẫu biên bản họp nhóm", url: "docs.google.com/presentation", status: "Đang đọc", noteId: "n-2" },
      { title: "Hướng dẫn viết CV sinh viên năm 4 gọn trong 1 trang A4", url: "careerviet.vn/cv-tips", status: "Đã đọc", noteId: "n-3" },
      { title: "30 câu hỏi phỏng vấn thực tập sinh phổ biến", url: "interviewguide.dev", status: "Chưa đọc", noteId: "n-3" },
    ],
    habits: [
      { id: "h-1", name: "Tập trung làm đồ án 2h sáng", days: [1,1,1,0,1,1,1,1,1,0,1,1,1,1,0,1,1,1,1,1,0,1,1,1,1,1,1,0,1,1,1,1,1,0,1] },
      { id: "h-2", name: "Chạy bộ / Vận động 30 phút", days: [1,0,1,1,1,0,1,1,0,1,1,1,1,0,1,1,0,1,1,1,1,0,1,1,0,1,1,1,1,0,1,1,1,1,1] },
      { id: "h-3", name: "Đi ngủ trước 23:30", days: [0,1,0,1,0,1,1,0,1,0,1,0,1,1,0,1,0,1,0,1,1,0,1,0,1,0,1,1,0,1,0,1,0,1,1] },
      { id: "h-4", name: "Học tiếng Anh 20 phút buổi tối", days: [1,1,0,1,1,1,0,1,1,1,0,1,1,1,1,0,1,1,1,0,1,1,1,0,1,1,1,0,1,1,1,0,1,1,1] },
    ],
    wins: [
      { date: today.split("-").reverse().join("/"), text: "Được thầy Tuấn duyệt xong đề cương Chương 1 Đồ án tốt nghiệp." },
      { date: "28/12/2026", text: "Duy trì đều đặn chuỗi tự nấu cơm và chạy bộ 10 ngày liên tiếp." },
      { date: "24/12/2026", text: "Quản lý tốt chi tiêu sinh viên, tiết kiệm dư được 1,5 triệu trong tháng." },
    ],
    mood: "great",
    energy: 4,
    xp: 420,
    tokensUsed: 1240,
    radar: { "Học tập": 86, "Sức khỏe": 76, "Thực tập": 78, "Tài chính": 74, "Gia đình": 84 },
    aiChat: [],
  };
}

function emptyExtras(): WorkspaceExtras {
  return {
    calMarkers: [],
    notes: [
      {
        id: "n-blank",
        paper: "cream",
        title: "Ghi chú mới",
        path: ["Trang chủ", "Ghi chú"],
        body: "",
        html: "",
        attachments: [],
        recordings: [],
      },
    ],
    readingList: [],
    habits: [],
    wins: [],
    mood: "great",
    energy: 4,
    xp: 0,
    tokensUsed: 0,
    radar: { "Công việc": 50, "Sức khỏe": 50, "Học hỏi": 50, "Tài chính": 50, "Gia đình": 50 },
    aiChat: [],
  };
}

const EXTRAS_BLOB_KEY = "planflow_workspace_extras_v2";
const BROWSER_FALLBACK_KEY = "planflow_browser_fallback_v2";

async function loadWorkspaceExtras(
  today: string,
): Promise<{ extras: WorkspaceExtras; ok: boolean; error?: string }> {
  const retryDelays = isTauriRuntime() ? [120, 250, 400, 600] : [];
  let lastErr: unknown = null;

  for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
    try {
      const raw = isTauriRuntime()
        ? await ipc.workspaceGetBlob(EXTRAS_BLOB_KEY)
        : localStorage.getItem(EXTRAS_BLOB_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<WorkspaceExtras>;
        const base = emptyExtras();
        return {
          extras: {
            ...base,
            ...parsed,
            notes: parsed.notes && parsed.notes.length > 0 ? parsed.notes : base.notes,
          },
          ok: true,
        };
      }
      // Trong Tauri, du lieu khoi tao da duoc Rust nap 1 lan vao SQLite (src-tauri/src/seed.rs), khong fix cung o UI
      return { extras: isTauriRuntime() ? emptyExtras() : defaultExtras(today), ok: true };
    } catch (err) {
      lastErr = err;
      const delay = retryDelays[attempt];
      if (delay !== undefined) {
        await new Promise((resolve) => window.setTimeout(resolve, delay));
      }
    }
  }

  // Khong danh dau da nap khi loi IPC hoac JSON hong de tranh ghi de mat du lieu SQLite
  return {
    extras: isTauriRuntime() ? emptyExtras() : defaultExtras(today),
    ok: false,
    error: lastErr ? formatApiError(lastErr) : undefined,
  };
}

async function persistWorkspaceExtras(extras: WorkspaceExtras): Promise<void> {
  // Loai bo objectURL tam thoi khoi JSON luu xuong SQLite
  const serializable: WorkspaceExtras = {
    ...extras,
    notes: extras.notes.map((n) => ({
      ...n,
      recordings: (n.recordings ?? []).map((r) => ({
        ...r,
        audioUrl: r.audioUrl?.startsWith("blob:") ? null : r.audioUrl,
      })),
    })),
  };
  const json = JSON.stringify(serializable);
  try {
    if (isTauriRuntime()) {
      await ipc.workspaceSetBlob(EXTRAS_BLOB_KEY, json);
    } else {
      localStorage.setItem(EXTRAS_BLOB_KEY, json);
    }
  } catch {
    // Khong lam gian doan UI neu luu nen loi
  }
}

interface PlanFlowState {
  activeTab: ActiveTab;
  sidebarRail: boolean;
  sidebarOpenGroup: SidebarGroupId | null;
  meetingSubView: MeetingSubView;
  selectedDate: string;
  dailyCatFilter: "all" | "mit" | TaskCategory;
  weeklyWaitingOnly: boolean;
  activeNoteId: string;
  activeMeetingId: string | null;
  activeMeetingTitle: string | null;
  pinnedNoteId: string | null;
  noteAiOpen: boolean;
  noteAiMode: AiNoteMode;
  aiDockOpen: boolean;
  settingsOpen: boolean;
  settingsTab: SettingsTabId;
  paletteOpen: boolean;

  dayTasks: WorkItemDto[];
  weekTasks: WorkItemDto[];
  yesterdayUnfinished: number;
  milestones: MilestoneDto[];
  latestReview: AiReviewDto | null;
  settings: AppSettingsDto;
  desktopPrefs: DesktopPrefsDto;
  aiConfig: AiConfigDto;
  aiTokenUsage: AiTokenUsageDto;
  aiLearningExamples: AiLearningExampleDto[];
  extras: WorkspaceExtras;
  extrasHydrated: boolean;

  loadingAi: boolean;
  aiChatLoading: boolean;
  planningMilestoneId: string | null;
  reclassifyingTaskId: string | null;
  trashTasks: WorkItemDto[];
  trashMilestones: MilestoneDto[];
  snapshots: BackupSnapshotInfo[];
  errorBanner: string | null;
  toasts: ToastItem[];
  pomoTaskTitle: string;

  setActiveTab: (tab: ActiveTab) => void;
  setSidebarRail: (rail: boolean) => void;
  setSidebarOpenGroup: (group: SidebarGroupId | null) => void;
  setMeetingSubView: (view: MeetingSubView) => void;
  setSelectedDate: (date: string) => Promise<void>;
  setDailyCatFilter: (f: "all" | "mit" | TaskCategory) => void;
  setWeeklyWaitingOnly: (v: boolean) => void;
  setActiveNoteId: (id: string) => void;
  setActiveMeetingContext: (id: string | null, title?: string | null) => void;
  togglePinNote: (id: string) => void;
  setNoteAiOpen: (v: boolean) => void;
  setNoteAiMode: (m: AiNoteMode) => void;
  setAiDockOpen: (v: boolean) => void;
  setSettingsOpen: (v: boolean) => void;
  setSettingsTab: (tab: SettingsTabId) => void;
  openSettingsAt: (tab: SettingsTabId) => void;
  setPaletteOpen: (v: boolean) => void;
  setPomoTaskTitle: (title: string) => void;
  clearError: () => void;

  pushToast: (message: string, opts?: { onUndo?: () => Promise<void> | void; undoneText?: string }) => void;
  dismissToast: (id: string) => void;

  bootstrap: () => Promise<void>;
  refreshAll: () => Promise<void>;
  reloadExtras: () => Promise<void>;
  refreshAiMeta: () => Promise<void>;
  quickCapture: (
    rawInput: string,
    quadrant?: string,
    plannedDateOverride?: string | null,
    onAfterUndo?: () => Promise<void> | void,
  ) => Promise<void>;
  manualUpdateTask: (req: ManualUpdateTaskRequest, toastMsg?: string) => Promise<void>;
  unlockTaskField: (id: string, field: string) => Promise<void>;
  reclassifyTask: (id: string) => Promise<void>;
  softDeleteTask: (id: string) => Promise<void>;
  rolloverYesterday: (targetDate?: string) => Promise<void>;

  loadTrashAndSnapshots: () => Promise<void>;
  restoreTrashTask: (id: string) => Promise<void>;
  purgeTrashTask: (id: string) => Promise<void>;
  restoreTrashMilestone: (id: string) => Promise<void>;
  purgeTrashMilestone: (id: string) => Promise<void>;
  createSnapshotNow: () => Promise<void>;
  importBackupJson: (jsonText: string) => Promise<void>;
  ensureDailyNoteToday: (forceOpen?: boolean) => void;

  loadDesktopPrefs: () => Promise<void>;
  saveDesktopPrefs: (patch: Partial<DesktopPrefsDto>) => Promise<void>;
  sendTestNotification: () => Promise<void>;

  runAiReview: () => Promise<void>;
  applyAiSuggestion: (suggestionId: string) => Promise<void>;
  sendAiChat: (text: string) => Promise<void>;
  clearAiChat: () => void;
  executeAiChatAction: (
    msgIndex: number,
    actionIndex: number,
    action: AiChatActionDto,
  ) => Promise<void>;

  saveAiConfig: (patch: UpdateAiConfigRequest) => Promise<void>;
  saveAiApiKey: (provider: string, apiKey: string) => Promise<void>;
  clearAiApiKey: (provider: string) => Promise<void>;
  testAiConnection: () => Promise<AiConnectionTestDto>;
  addLearningExample: (req: CreateLearningExampleRequest) => Promise<void>;
  deleteLearningExample: (id: string) => Promise<void>;

  updateSettings: (patch: {
    theme_mode?: "auto" | "light" | "dark";
    language?: "vi" | "en";
    daily_capacity_minutes?: number;
    accent_hex?: string;
    auto_classify_on_add?: boolean;
    sound_enabled?: boolean;
  }) => Promise<void>;

  mutateExtras: (updater: (prev: WorkspaceExtras) => WorkspaceExtras, toastMsg?: string, allowUndo?: boolean) => void;
  seedStarterData: () => Promise<void>;
}

const initialToday = formatLocalIsoDate(new Date());

export const usePlanFlowStore = create<PlanFlowState>((set, get) => ({
  activeTab: "dashboard",
  sidebarRail: false,
  sidebarOpenGroup: "plan",
  meetingSubView: "record",
  selectedDate: initialToday,
  dailyCatFilter: "all",
  weeklyWaitingOnly: false,
  activeNoteId: "n-1",
  activeMeetingId: null,
  activeMeetingTitle: null,
  pinnedNoteId: null,
  noteAiOpen: true,
  noteAiMode: "paragraphs",
  aiDockOpen: false,
  settingsOpen: false,
  settingsTab: "appearance",
  paletteOpen: false,

  dayTasks: [],
  weekTasks: [],
  yesterdayUnfinished: 0,
  milestones: [],
  latestReview: null,
  settings: {
    theme_mode: "auto",
    language: "vi",
    daily_capacity_minutes: 480,
    accent_hex: "#c96442",
    auto_classify_on_add: true,
    sound_enabled: true,
  },
  desktopPrefs: {
    notifications_enabled: true,
    lead_minutes: 10,
    minimize_to_tray: true,
    ctrl_drag_donut: true,
    launch_at_login: false,
    active_shortcut: "",
  },
  aiConfig: {
    provider: "offline",
    model: "gemini-3.5-flash-lite",
    base_url: "https://generativelanguage.googleapis.com/v1beta",
    daily_token_limit: 50_000,
    persona_tone: "companion_mentor",
    user_profile_md: "",
    custom_rules: [],
    has_api_key: false,
    gemini_has_key: false,
    openai_has_key: false,
  },
  aiTokenUsage: {
    total_tokens_today: 0,
    prompt_tokens_today: 0,
    completion_tokens_today: 0,
    daily_token_limit: 50_000,
    estimated_usd_today: 0,
    calls_today: 0,
  },
  aiLearningExamples: [],
  extras: isTauriRuntime() ? emptyExtras() : defaultExtras(initialToday),
  extrasHydrated: !isTauriRuntime(),

  loadingAi: false,
  aiChatLoading: false,
  planningMilestoneId: null,
  reclassifyingTaskId: null,
  trashTasks: [],
  trashMilestones: [],
  snapshots: [],
  errorBanner: null,
  toasts: [],
  pomoTaskTitle: "Deep Work",

  setActiveTab: (tab) => set({ activeTab: tab }),
  setSidebarRail: (rail) => set({ sidebarRail: rail }),
  setSidebarOpenGroup: (group) => set({ sidebarOpenGroup: group }),
  setMeetingSubView: (view) => set({ meetingSubView: view }),
  setSelectedDate: async (date) => {
    set({ selectedDate: date, errorBanner: null });
    await get().refreshAll();
  },
  setDailyCatFilter: (f) => set({ dailyCatFilter: f }),
  setWeeklyWaitingOnly: (v) => set({ weeklyWaitingOnly: v }),
  setActiveNoteId: (id) => set({ activeNoteId: id }),
  setActiveMeetingContext: (id, title = null) =>
    set({ activeMeetingId: id, activeMeetingTitle: title }),
  togglePinNote: (id) => {
    const next = get().pinnedNoteId === id ? null : id;
    set({ pinnedNoteId: next });
    playCrispPop(get().settings.sound_enabled);
    get().pushToast(next ? "Đã ghim nổi ghi chú góc màn hình" : "Đã bỏ ghim nổi ghi chú");
  },
  setNoteAiOpen: (v) => set({ noteAiOpen: v }),
  setNoteAiMode: (m) => set({ noteAiMode: m }),
  setAiDockOpen: (v) => set({ aiDockOpen: v }),
  setSettingsOpen: (v) => set({ settingsOpen: v }),
  setSettingsTab: (tab) => set({ settingsTab: tab }),
  openSettingsAt: (tab) => set({ settingsOpen: true, settingsTab: tab, aiDockOpen: false }),
  setPaletteOpen: (v) => set({ paletteOpen: v }),
  setPomoTaskTitle: (title) => set({ pomoTaskTitle: title }),
  clearError: () => set({ errorBanner: null }),

  pushToast: (message, opts) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    set((s) => ({
      toasts: [
        ...s.toasts.slice(-2),
        {
          id,
          message,
          undoneText: opts?.undoneText ?? "Đã hoàn tác",
          onUndo: opts?.onUndo,
          durationMs: 5000,
        },
      ],
    }));
  },

  dismissToast: (id) => {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },

  bootstrap: async () => {
    const today = get().selectedDate;
    try {
      const loaded = await loadWorkspaceExtras(today);
      if (loaded.ok) {
        set({
          extras: loaded.extras,
          activeNoteId: loaded.extras.notes[0]?.id ?? "n-1",
          extrasHydrated: true,
        });
      } else {
        set({
          extrasHydrated: false,
          errorBanner: loaded.error
            ? `Không đọc được dữ liệu ghi chú từ SQLite — tạm khóa ghi để bảo vệ dữ liệu. (${loaded.error})`
            : "Không đọc được dữ liệu ghi chú từ SQLite — tạm khóa ghi để bảo vệ dữ liệu.",
        });
      }

      if (isTauriRuntime()) {
        const settings = await ipc.settingsGet();
        document.documentElement.setAttribute(
          "data-theme",
          resolveEffectiveTheme(settings.theme_mode),
        );
        applyAccentColor(settings.accent_hex || "#c96442");
        set({ settings });
        // Toan bo du lieu khoi tao da duoc Rust nap 1 lan trong SQLite (src-tauri/src/seed.rs), chi doc truc tiep tu DB
        await Promise.all([
          get().refreshAll(),
          get().refreshAiMeta(),
          get().loadTrashAndSnapshots(),
          get().loadDesktopPrefs(),
        ]);
        // Chi tu sinh nhat ky hom nay sau 08:00 khi da nap xong du lieu that tu SQLite
        if (loaded.ok && new Date().getHours() >= 8) {
          get().ensureDailyNoteToday(false);
        }
      } else {
        // Fallback xem thu tren trinh duyet Vite khong co Tauri
        const seeded = loadBrowserFallback(today);
        document.documentElement.setAttribute(
          "data-theme",
          resolveEffectiveTheme(get().settings.theme_mode),
        );
        applyAccentColor(get().settings.accent_hex);
        set({
          weekTasks: seeded.tasks,
          dayTasks: seeded.tasks.filter((t) => t.planned_date === today),
          milestones: seeded.milestones,
          yesterdayUnfinished: 1,
        });
      }
    } catch (err) {
      set({ errorBanner: formatApiError(err) });
    }
  },

  refreshAll: async () => {
    const date = get().selectedDate;
    if (!isTauriRuntime()) {
      set((s) => ({ dayTasks: s.weekTasks.filter((t) => t.planned_date === date) }));
      return;
    }
    try {
      const [dayTasks, weekTasks, yesterdayUnfinished, milestones, latestReview] =
        await Promise.all([
          ipc.tasksListByDay(date),
          ipc.tasksListWeek(),
          ipc.tasksCountYesterdayUnfinished(date),
          ipc.milestonesList(),
          ipc.aiGetLatestReview(date),
        ]);
      set({ dayTasks, weekTasks, yesterdayUnfinished, milestones, latestReview });
    } catch (err) {
      set({ errorBanner: formatApiError(err) });
    }
  },

  reloadExtras: async () => {
    try {
      const loaded = await loadWorkspaceExtras(get().selectedDate);
      if (loaded.ok) {
        const curErr = get().errorBanner;
        set({
          extras: loaded.extras,
          extrasHydrated: true,
          errorBanner: curErr?.includes("tạm khóa ghi để bảo vệ dữ liệu") ? null : curErr,
        });
      }
    } catch {
      // Bo qua loi nen khi dong bo lai ghi chu
    }
  },

  refreshAiMeta: async () => {
    if (!isTauriRuntime()) return;
    try {
      const [aiConfig, aiTokenUsage, aiLearningExamples] = await Promise.all([
        ipc.aiGetConfig(),
        ipc.aiGetTokenUsage(),
        ipc.aiListLearningExamples(),
      ]);
      set({ aiConfig, aiTokenUsage, aiLearningExamples });
    } catch {
      // Khong chan luong chinh neu tai meta AI loi
    }
  },

  quickCapture: async (rawInput, quadrant, plannedDateOverride, onAfterUndo) => {
    const trimmed = rawInput.trim();
    if (!trimmed) return;
    const autoClassify = get().settings.auto_classify_on_add;
    const todayIso = formatLocalIsoDate(new Date());
    const inferred =
      plannedDateOverride === undefined && quadrant !== "someday"
        ? inferPlannedDateFromText(trimmed, todayIso, get().selectedDate)
        : null;
    const targetDate =
      plannedDateOverride !== undefined
        ? plannedDateOverride
        : quadrant === "someday"
          ? null
          : inferred?.iso ?? get().selectedDate;
    const destLabel =
      targetDate && (targetDate !== get().selectedDate || (inferred?.matched && targetDate !== todayIso))
        ? formatDateActionLabel(targetDate, todayIso)
        : null;
    const inferredStartMin = targetDate ? inferTimeboxStartFromText(trimmed) : null;
    const existingTasks = get().weekTasks;

    if (targetDate !== null) {
      const dup = findDuplicateTaskInDay(existingTasks, targetDate, trimmed);
      if (dup) {
        get().pushToast(
          `Việc "${dup.title}" đã có trong ${formatDateActionLabel(targetDate, todayIso)}`,
        );
        return;
      }
    }

    const formatConflictToast = (hhmm: string, conflictTitle: string) => {
      const shortTitle =
        conflictTitle.length > 34 ? `${conflictTitle.slice(0, 33)}…` : conflictTitle;
      return `Trùng giờ ${hhmm}${destLabel ? ` (${destLabel})` : ""} với "${shortTitle}" — đã lưu vào mục Chưa xếp giờ để bạn chọn giờ khác`;
    };

    if (!isTauriRuntime()) {
      const newId = `t-${Date.now()}`;
      const conflict =
        inferredStartMin !== null
          ? findTimeboxConflict(existingTasks, targetDate, inferredStartMin, 45, newId)
          : null;
      const assignedStartMin = conflict ? null : inferredStartMin;
      const newTask: WorkItemDto = {
        id: newId,
        milestone_id: null,
        title: trimmed,
        description_md: "",
        status: "todo",
        category: "work",
        classified_by: autoClassify ? "ai" : "manual",
        priority: /gấp|báo cáo|họp/i.test(trimmed) ? "P1" : "P2",
        quadrant: (quadrant as WorkItemDto["quadrant"]) ?? "schedule",
        is_mit: false,
        estimate_minutes: 45,
        planned_date: targetDate,
        timebox_start_min: assignedStartMin,
        waiting_for_person: null,
        waiting_since_utc: null,
        waiting_days: null,
        tags: ["congviec"],
        manual_override_mask: 0,
        locked_fields: [],
        created_at_utc: Date.now(),
        updated_at_utc: Date.now(),
      };
      const prev = get().weekTasks;
      set({ weekTasks: [newTask, ...prev] });
      saveBrowserFallback(get().weekTasks, get().milestones);
      await get().refreshAll();
      playCrispPop(get().settings.sound_enabled);
      const toastMsg =
        inferredStartMin !== null && conflict
          ? formatConflictToast(formatMinsToHHMM(inferredStartMin), conflict.title)
          : assignedStartMin !== null
            ? `Đã xếp ${formatMinsToHHMM(assignedStartMin)} ${destLabel ?? "Hôm nay"} • ${newTask.priority} • 45m`
            : destLabel
              ? `Đã thêm vào ${destLabel}: "${newTask.title}"`
              : `Đã thêm "${newTask.title}"`;
      get().pushToast(toastMsg, {
        onUndo: async () => {
          set({ weekTasks: prev });
          saveBrowserFallback(prev, get().milestones);
          await get().refreshAll();
          if (onAfterUndo) await onAfterUndo();
        },
      });
      return;
    }

    try {
      const created = await ipc.tasksQuickCapture({
        raw_input: trimmed,
        planned_date: targetDate,
        default_quadrant: quadrant ?? null,
        auto_classify: autoClassify,
      });
      const estMins = created.estimate_minutes ?? 45;
      const conflict =
        inferredStartMin !== null && created.timebox_start_min === null
          ? findTimeboxConflict(existingTasks, targetDate, inferredStartMin, estMins, created.id)
          : null;
      const shouldAssignStart =
        inferredStartMin !== null && created.timebox_start_min === null && !conflict;
      if (shouldAssignStart) {
        await ipc.tasksManualUpdate({ id: created.id, timebox_start_min: inferredStartMin });
      }
      set({ errorBanner: null });
      await get().refreshAll();
      playCrispPop(get().settings.sound_enabled);
      const finalStartMin = shouldAssignStart ? inferredStartMin : created.timebox_start_min;
      const toastMsg =
        inferredStartMin !== null && conflict
          ? formatConflictToast(formatMinsToHHMM(inferredStartMin), conflict.title)
          : finalStartMin !== null
            ? `Đã xếp ${formatMinsToHHMM(finalStartMin)} ${destLabel ?? "Hôm nay"} • ${created.priority} • ${estMins}m`
            : autoClassify
              ? destLabel
                ? `Đã xếp vào ${destLabel} • ${created.priority} • ${estMins}m`
                : `AI tự phân: ${created.priority} • ${estMins}m`
              : destLabel
                ? `Đã thêm vào ${destLabel}: "${created.title}"`
                : `Đã thêm "${created.title}"`;
      get().pushToast(toastMsg, {
        onUndo: async () => {
          await ipc.tasksSoftDelete(created.id);
          await get().refreshAll();
          if (onAfterUndo) await onAfterUndo();
        },
      });
    } catch (err) {
      set({ errorBanner: formatApiError(err) });
    }
  },

  manualUpdateTask: async (req, toastMsg) => {
    const before = get().weekTasks.find((t) => t.id === req.id);
    if (!isTauriRuntime()) {
      const prev = get().weekTasks;
      const next = prev.map((t) => {
        if (t.id !== req.id) return t;
        const locks = new Set(t.locked_fields);
        if (req.priority) locks.add("priority");
        if (req.category) locks.add("category");
        if (req.quadrant) locks.add("quadrant");
        if (req.estimate_minutes !== undefined) locks.add("estimate_minutes");
        if (req.planned_date !== undefined) locks.add("planned_date");
        return {
          ...t,
          title: req.title ?? t.title,
          status: (req.status as WorkItemDto["status"]) ?? t.status,
          category: (req.category as TaskCategory) ?? t.category,
          priority: (req.priority as WorkItemDto["priority"]) ?? t.priority,
          quadrant: (req.quadrant as WorkItemDto["quadrant"]) ?? t.quadrant,
          is_mit: req.is_mit ?? t.is_mit,
          estimate_minutes: req.estimate_minutes !== undefined ? req.estimate_minutes : t.estimate_minutes,
          planned_date: req.planned_date !== undefined ? req.planned_date : t.planned_date,
          timebox_start_min: req.timebox_start_min !== undefined ? req.timebox_start_min : t.timebox_start_min,
          milestone_id: req.milestone_id !== undefined ? req.milestone_id : t.milestone_id,
          waiting_for_person: req.waiting_for_person !== undefined ? req.waiting_for_person : t.waiting_for_person,
          tags: req.tags ?? t.tags,
          locked_fields: Array.from(locks),
        };
      });
      set({ weekTasks: next });
      saveBrowserFallback(next, get().milestones);
      await get().refreshAll();
      playCrispPop(get().settings.sound_enabled);
      if (toastMsg) {
        get().pushToast(toastMsg, {
          onUndo: async () => {
            set({ weekTasks: prev });
            saveBrowserFallback(prev, get().milestones);
            await get().refreshAll();
          },
        });
      }
      return;
    }

    try {
      await ipc.tasksManualUpdate(req);
      set({ errorBanner: null });
      // Tang 2 Tu hoc (Train AI): ghi nhan bai hoc vao SQLite khi nguoi dung sua tay phan loai AI
      if (
        before &&
        before.classified_by === "ai" &&
        ((req.category && req.category !== before.category) ||
          (req.priority && req.priority !== before.priority) ||
          (req.quadrant && req.quadrant !== before.quadrant))
      ) {
        const aiOut = `${before.category} / ${before.priority} / ${before.quadrant}`;
        const userOut = `${req.category ?? before.category} / ${req.priority ?? before.priority} / ${req.quadrant ?? before.quadrant}`;
        void ipc
          .aiAddLearningExample({
            kind: "classification",
            input_text: before.title,
            ai_output: aiOut,
            user_output: userOut,
          })
          .then(() => get().refreshAiMeta())
          .catch(() => {});
      }
      await get().refreshAll();
      playCrispPop(get().settings.sound_enabled);
      if (toastMsg && before) {
        // Chi khoi phuc dung cac truong da thay doi trong req de tranh khoa them truong BR-002 ngoai y muon
        const undoPayload: ManualUpdateTaskRequest = { id: before.id };
        if (req.title !== undefined) undoPayload.title = before.title;
        if (req.status !== undefined) undoPayload.status = before.status;
        if (req.category !== undefined) undoPayload.category = before.category;
        if (req.priority !== undefined) undoPayload.priority = before.priority;
        if (req.quadrant !== undefined) undoPayload.quadrant = before.quadrant;
        if (req.is_mit !== undefined) undoPayload.is_mit = before.is_mit;
        if (req.estimate_minutes !== undefined) undoPayload.estimate_minutes = before.estimate_minutes;
        if (req.planned_date !== undefined) undoPayload.planned_date = before.planned_date;
        if (req.timebox_start_min !== undefined) undoPayload.timebox_start_min = before.timebox_start_min;
        if (req.milestone_id !== undefined) undoPayload.milestone_id = before.milestone_id;
        if (req.waiting_for_person !== undefined) undoPayload.waiting_for_person = before.waiting_for_person;
        if (req.tags !== undefined) undoPayload.tags = before.tags;
        get().pushToast(toastMsg, {
          onUndo: async () => {
            await ipc.tasksManualUpdate(undoPayload);
            await get().refreshAll();
          },
        });
      }
    } catch (err) {
      set({ errorBanner: formatApiError(err) });
    }
  },

  unlockTaskField: async (id, field) => {
    if (!isTauriRuntime()) {
      set((s) => ({
        weekTasks: s.weekTasks.map((t) =>
          t.id === id ? { ...t, locked_fields: t.locked_fields.filter((f) => f !== field) } : t,
        ),
      }));
      await get().refreshAll();
      get().pushToast("Đã mở khóa để AI gợi ý lại");
      return;
    }
    try {
      await ipc.tasksUnlockField(id, field);
      await get().refreshAll();
      get().pushToast("Đã mở khóa trường sửa tay — AI có thể đề xuất lại");
    } catch (err) {
      set({ errorBanner: formatApiError(err) });
    }
  },

  reclassifyTask: async (id) => {
    if (!isTauriRuntime()) {
      get().pushToast("AI đã rà lại các trường chưa khóa");
      return;
    }
    set({ reclassifyingTaskId: id });
    try {
      const res = await ipc.aiReclassifyTask(id);
      await Promise.all([get().refreshAll(), get().refreshAiMeta()]);
      playCrispPop(get().settings.sound_enabled);
      get().pushToast(`AI (${res.provider_used}) đã phân lại các trường chưa khóa`);
    } catch (err) {
      set({ errorBanner: formatApiError(err) });
    } finally {
      set({ reclassifyingTaskId: null });
    }
  },

  softDeleteTask: async (id) => {
    const target = get().weekTasks.find((t) => t.id === id);
    if (!isTauriRuntime()) {
      const prev = get().weekTasks;
      const next = prev.filter((t) => t.id !== id);
      set({ weekTasks: next });
      saveBrowserFallback(next, get().milestones);
      await get().refreshAll();
      get().pushToast("Đã chuyển công việc vào Thùng rác 30 ngày", {
        onUndo: async () => {
          set({ weekTasks: prev });
          saveBrowserFallback(prev, get().milestones);
          await get().refreshAll();
        },
      });
      return;
    }
    try {
      await ipc.tasksSoftDelete(id);
      await get().refreshAll();
      get().pushToast(`Đã xóa "${target?.title ?? "công việc"}"`, {
        onUndo: async () => {
          await ipc.tasksRestore(id);
          await get().refreshAll();
        },
      });
    } catch (err) {
      set({ errorBanner: formatApiError(err) });
    }
  },

  rolloverYesterday: async (targetDate) => {
    const beforeDate = get().selectedDate;
    const destDate = targetDate?.trim() || beforeDate;
    const ddMmYyyy = destDate.split("-").reverse().join("/");
    const destLabel =
      destDate === formatLocalIsoDate(new Date())
        ? `hôm nay (${ddMmYyyy})`
        : `ngày ${ddMmYyyy}`;

    if (!isTauriRuntime()) {
      set({ yesterdayUnfinished: 0 });
      get().pushToast(`Đã dời việc chưa xong sang ${destLabel}`);
      return;
    }
    try {
      const res = await ipc.tasksRolloverYesterday(beforeDate, destDate);
      await get().refreshAll();
      playCrispPop(get().settings.sound_enabled);
      get().pushToast(`Đã dời ${res.moved_count} việc sang ${destLabel}`);
    } catch (err) {
      set({ errorBanner: formatApiError(err) });
    }
  },

  loadDesktopPrefs: async () => {
    if (!isTauriRuntime()) return;
    try {
      const prefs = await ipc.desktopGetPrefs();
      set({ desktopPrefs: prefs });
    } catch {
      // Khong chan khoi dong neu chua doc duoc tuy chon desktop
    }
  },

  saveDesktopPrefs: async (patch) => {
    const next: DesktopPrefsDto = { ...get().desktopPrefs, ...patch };
    set({ desktopPrefs: next });
    if (!isTauriRuntime()) {
      get().pushToast("Đã lưu tùy chọn Desktop (xem thử)");
      return;
    }
    try {
      const saved = await ipc.desktopSavePrefs(next);
      set({ desktopPrefs: saved });
      playCrispPop(get().settings.sound_enabled);
      get().pushToast("Đã lưu tùy chọn Khay hệ thống & Thông báo");
    } catch (err) {
      set({ errorBanner: formatApiError(err) });
    }
  },

  sendTestNotification: async () => {
    if (!isTauriRuntime()) {
      get().pushToast("Mở bản Desktop PlanFlow để thử thông báo Windows thật");
      return;
    }
    try {
      await ipc.desktopSendTestNotification();
      get().pushToast("Đã gửi thông báo thử nghiệm lên Windows");
    } catch (err) {
      set({ errorBanner: formatApiError(err) });
    }
  },

  runAiReview: async () => {
    set({ loadingAi: true, errorBanner: null, aiDockOpen: true });
    if (!isTauriRuntime()) {
      const mins = get().dayTasks.reduce((s, t) => s + (t.estimate_minutes ?? 30), 0);
      const cap = get().settings.daily_capacity_minutes;
      const score = mins > cap ? 64 : 88;
      set({
        loadingAi: false,
        latestReview: {
          id: `rev-${Date.now()}`,
          scope_kind: "daily",
          scope_key: get().selectedDate,
          provider: "Rust Heuristic • Offline",
          score_0_100: score,
          summary_md:
            mins > cap
              ? `Tải hôm nay ${mins}/${cap}m đang vượt ngưỡng Deep Work. Nên dời việc P4 sang Để sau.`
              : `Tải hôm nay tối ưu ở mức ${mins}/${cap}m. Hãy giữ nhịp cho 3 việc trọng tâm (MIT).`,
          created_at_utc: Date.now(),
          suggestions: [],
        },
      });
      playCrispPop(get().settings.sound_enabled);
      return;
    }
    try {
      const review = await ipc.aiRunDailyReview(get().selectedDate);
      set({ latestReview: review, loadingAi: false });
      await get().refreshAiMeta();
      playCrispPop(get().settings.sound_enabled);
      get().pushToast(`Trợ lý AI (${review.provider}) đã chấm điểm tải ngày`);
    } catch (err) {
      set({ errorBanner: formatApiError(err), loadingAi: false });
    }
  },

  applyAiSuggestion: async (suggestionId) => {
    if (!isTauriRuntime()) return;
    try {
      await ipc.aiApplySuggestion(suggestionId);
      await get().refreshAll();
      playCrispPop(get().settings.sound_enabled);
      get().pushToast("Đã áp dụng gợi ý 1-click");
    } catch (err) {
      set({ errorBanner: formatApiError(err) });
    }
  },

  sendAiChat: async (text) => {
    const q = text.trim();
    if (!q) return;
    const state = get();
    const history = state.extras.aiChat.slice(-8).map((m) => ({
      role: m.role,
      text: m.text,
    }));
    const activeNote =
      state.activeTab === "notes"
        ? state.extras.notes.find((n) => n.id === state.activeNoteId) ?? null
        : null;
    const pageContext: AiPageContextDto = {
      active_tab: state.activeTab,
      active_note_id: activeNote?.id ?? null,
      active_note_title: activeNote?.title ?? null,
      active_meeting_id: state.activeTab === "meetings" ? state.activeMeetingId : null,
      active_meeting_title: state.activeTab === "meetings" ? state.activeMeetingTitle : null,
    };

    get().mutateExtras((p) => ({
      ...p,
      aiChat: [...p.aiChat, { role: "user", text: q }],
    }));

    if (!isTauriRuntime()) {
      const pending = get().dayTasks.filter(
        (t) => t.status !== "done" && t.status !== "archived",
      ).length;
      const reply = `**Tóm tắt nhanh (xem thử trình duyệt)**\nHiện còn **${pending} việc** hôm nay và **${get().extras.notes.length} ghi chú**. Mở ứng dụng Desktop PlanFlow để kết nối Gemini / OpenAI / Ollama thật.`;
      get().mutateExtras((p) => ({
        ...p,
        aiChat: [
          ...p.aiChat,
          {
            role: "ai",
            text: reply,
            actions: [],
            followUps: ["Tìm giờ trống hôm nay?", "Cân bằng 5 mảng tuần này?"],
            appliedActionIndices: [],
          },
        ],
      }));
      return;
    }

    set({ aiChatLoading: true });
    try {
      const res = await ipc.aiChat(get().selectedDate, q, history, pageContext);
      get().mutateExtras((p) => ({
        ...p,
        aiChat: [
          ...p.aiChat,
          {
            role: "ai",
            text: res.reply,
            actions: res.actions ?? [],
            followUps: res.follow_ups ?? [],
            appliedActionIndices: [],
          },
        ],
      }));
      await get().refreshAiMeta();
    } catch (err) {
      const msg = formatApiError(err);
      get().mutateExtras((p) => ({
        ...p,
        aiChat: [...p.aiChat, { role: "ai", text: `Không gọi được AI: ${msg}` }],
      }));
    } finally {
      set({ aiChatLoading: false });
    }
  },

  clearAiChat: () => {
    get().mutateExtras((p) => ({
      ...p,
      aiChat: [],
    }));
  },

  executeAiChatAction: async (msgIndex, actionIndex, action) => {
    const markApplied = () => {
      get().mutateExtras((p) => ({
        ...p,
        aiChat: p.aiChat.map((m, i) =>
          i === msgIndex
            ? {
                ...m,
                appliedActionIndices: Array.from(
                  new Set([...(m.appliedActionIndices ?? []), actionIndex]),
                ),
              }
            : m,
        ),
      }));
    };

    if (action.kind === "open_note" && action.target_id) {
      const exists = get().extras.notes.some((n) => n.id === action.target_id);
      if (!exists) {
        get().pushToast("Không tìm thấy ghi chú này trong kho.");
        return;
      }
      set({ activeNoteId: action.target_id, activeTab: "notes", aiDockOpen: false });
      markApplied();
      return;
    }

    if (action.kind === "open_meeting" && action.target_id) {
      set({
        activeMeetingId: action.target_id,
        activeMeetingTitle: action.title ?? null,
        meetingSubView: "archive",
        activeTab: "meetings",
        aiDockOpen: false,
      });
      markApplied();
      return;
    }

    if (action.kind === "open_tab" && action.target_tab) {
      const allowedTabs: ActiveTab[] = [
        "dashboard",
        "calendar",
        "daily",
        "weekly",
        "notes",
        "meetings",
        "converter",
      ];
      if (allowedTabs.includes(action.target_tab as ActiveTab)) {
        set({ activeTab: action.target_tab as ActiveTab, aiDockOpen: false });
        markApplied();
      }
      return;
    }

    if (action.kind === "add_task") {
      const title = action.title?.trim();
      if (!title) return;
      const targetDate = action.planned_date?.trim() || get().selectedDate;
      const desiredTime =
        typeof action.timebox_start_min === "number" ? action.timebox_start_min : null;

      if (!isTauriRuntime()) {
        get().pushToast(`Đã mô phỏng thêm việc "${title}" (${targetDate})`);
        markApplied();
        return;
      }

      try {
        const created = await ipc.tasksQuickCapture({
          raw_input: title,
          planned_date: targetDate,
          default_quadrant: "schedule",
          auto_classify: true,
        });

        let conflictNote = "";
        const patch: ManualUpdateTaskRequest = { id: created.id };
        if (action.category) patch.category = action.category;
        if (action.priority) patch.priority = action.priority;
        if (desiredTime !== null) {
          const sameDayTasks =
            targetDate === get().selectedDate
              ? get().dayTasks
              : get().weekTasks.filter((t) => t.planned_date === targetDate);
          const conflict = findTimeboxConflict(
            sameDayTasks,
            targetDate,
            desiredTime,
            created.estimate_minutes ?? 30,
            created.id,
          );
          if (conflict) {
            conflictNote = ` (trùng giờ với "${conflict.title}", đã thêm vào danh sách chưa xếp giờ)`;
          } else {
            patch.timebox_start_min = desiredTime;
          }
        }
        await ipc.tasksManualUpdate(patch);
        await get().refreshAll();
        markApplied();
        playCrispPop(get().settings.sound_enabled);
        const timeSuffix =
          patch.timebox_start_min != null ? ` lúc ${formatMinsToHHMM(patch.timebox_start_min)}` : "";
        get().pushToast(`Đã thêm "${title}" vào ${targetDate}${timeSuffix}${conflictNote}`, {
          onUndo: async () => {
            await ipc.tasksSoftDelete(created.id);
            await get().refreshAll();
          },
        });
      } catch (err) {
        set({ errorBanner: formatApiError(err) });
      }
    }
  },

  saveAiConfig: async (patch) => {
    if (!isTauriRuntime()) {
      set((s) => ({
        aiConfig: {
          ...s.aiConfig,
          ...(patch.provider ? { provider: patch.provider as AiConfigDto["provider"] } : {}),
          ...(patch.model !== undefined ? { model: patch.model } : {}),
          ...(patch.base_url !== undefined ? { base_url: patch.base_url } : {}),
          ...(patch.daily_token_limit !== undefined ? { daily_token_limit: patch.daily_token_limit } : {}),
          ...(patch.persona_tone ? { persona_tone: patch.persona_tone as AiConfigDto["persona_tone"] } : {}),
          ...(patch.user_profile_md !== undefined ? { user_profile_md: patch.user_profile_md } : {}),
          ...(patch.custom_rules !== undefined ? { custom_rules: patch.custom_rules } : {}),
        },
      }));
      get().pushToast("Đã lưu cấu hình AI (xem thử)");
      return;
    }
    try {
      const updated = await ipc.aiSaveConfig(patch);
      set({ aiConfig: updated, errorBanner: null });
      await get().refreshAiMeta();
      playCrispPop(get().settings.sound_enabled);
      get().pushToast("Đã lưu cấu hình kết nối & hồ sơ AI");
    } catch (err) {
      set({ errorBanner: formatApiError(err) });
    }
  },

  saveAiApiKey: async (provider, apiKey) => {
    if (!isTauriRuntime()) {
      get().pushToast("Cần mở ứng dụng Desktop PlanFlow để lưu Key vào Windows Credential Manager");
      return;
    }
    try {
      const updated = await ipc.aiSetApiKey(provider, apiKey);
      set({ aiConfig: updated, errorBanner: null });
      playCrispPop(get().settings.sound_enabled);
      get().pushToast("Đã lưu API Key an toàn vào Windows Credential Manager");
    } catch (err) {
      set({ errorBanner: formatApiError(err) });
    }
  },

  clearAiApiKey: async (provider) => {
    if (!isTauriRuntime()) return;
    try {
      const updated = await ipc.aiClearApiKey(provider);
      set({ aiConfig: updated, errorBanner: null });
      get().pushToast("Đã xóa API Key khỏi Windows Credential Manager");
    } catch (err) {
      set({ errorBanner: formatApiError(err) });
    }
  },

  testAiConnection: async () => {
    if (!isTauriRuntime()) {
      return {
        ok: false,
        provider: get().aiConfig.provider,
        model: get().aiConfig.model,
        latency_ms: 0,
        message: "Hãy mở ứng dụng Desktop (npx tauri dev) để kiểm tra kết nối AI thật.",
      };
    }
    const res = await ipc.aiTestConnection();
    await get().refreshAiMeta();
    return res;
  },

  addLearningExample: async (req) => {
    if (!isTauriRuntime()) return;
    try {
      await ipc.aiAddLearningExample(req);
      await get().refreshAiMeta();
      playCrispPop(get().settings.sound_enabled);
      get().pushToast("Đã dạy AI 1 bài học mới (lưu trong SQLite)");
    } catch (err) {
      set({ errorBanner: formatApiError(err) });
    }
  },

  deleteLearningExample: async (id) => {
    if (!isTauriRuntime()) return;
    try {
      await ipc.aiDeleteLearningExample(id);
      await get().refreshAiMeta();
      get().pushToast("Đã xóa bài học khỏi bộ nhớ AI");
    } catch (err) {
      set({ errorBanner: formatApiError(err) });
    }
  },

  updateSettings: async (patch) => {
    const current = get().settings;
    const merged: AppSettingsDto = { ...current, ...patch };
    document.documentElement.setAttribute("data-theme", resolveEffectiveTheme(merged.theme_mode));
    if (patch.accent_hex) applyAccentColor(patch.accent_hex);

    if (!isTauriRuntime()) {
      set({ settings: merged });
      return;
    }
    try {
      const updated = await ipc.settingsUpdate(patch);
      document.documentElement.setAttribute("data-theme", resolveEffectiveTheme(updated.theme_mode));
      applyAccentColor(updated.accent_hex);
      set({ settings: updated });
    } catch (err) {
      set({ errorBanner: formatApiError(err) });
    }
  },

  mutateExtras: (updater, toastMsg, allowUndo = false) => {
    // Khong cho ghi de xuong SQLite truoc khi bootstrap doc xong du lieu that (tranh race condition)
    if (isTauriRuntime() && !get().extrasHydrated) {
      return;
    }
    const prev = get().extras;
    const next = updater(prev);
    set({ extras: next });
    void persistWorkspaceExtras(next);
    if (toastMsg) {
      get().pushToast(toastMsg, {
        onUndo: allowUndo
          ? () => {
              set({ extras: prev });
              void persistWorkspaceExtras(prev);
            }
          : undefined,
      });
    }
  },

  seedStarterData: async () => {
    const date = get().selectedDate;
    if (!isTauriRuntime()) {
      const seeded = loadBrowserFallback(date);
      set({
        weekTasks: seeded.tasks,
        milestones: seeded.milestones,
        extras: defaultExtras(date),
      });
      await get().refreshAll();
      get().pushToast("Đã nạp bộ dữ liệu mẫu xem thử");
      return;
    }
    try {
      const res = await ipc.workspaceSeedStarterData(date);
      const loaded = await loadWorkspaceExtras(date);
      set({
        extras: loaded.extras,
        extrasHydrated: loaded.ok,
        activeNoteId: loaded.extras.notes[0]?.id ?? "n-blank",
        errorBanner: null,
      });
      await get().refreshAll();
      playCrispPop(get().settings.sound_enabled);
      get().pushToast(
        `Đã nạp ${res.tasks_created} công việc & ${res.milestones_created} mốc vào SQLite DB`,
      );
    } catch (err) {
      set({ errorBanner: formatApiError(err) });
    }
  },

  loadTrashAndSnapshots: async () => {
    if (!isTauriRuntime()) return;
    try {
      const [trash, snapshots] = await Promise.all([
        ipc.trashList(),
        ipc.backupListSnapshots(),
      ]);
      set({
        trashTasks: trash.tasks,
        trashMilestones: trash.milestones,
        snapshots,
      });
    } catch {
      // Khong chan khoi dong neu doc backup/trash loi
    }
  },

  restoreTrashTask: async (id) => {
    if (!isTauriRuntime()) return;
    try {
      await ipc.trashRestoreTask(id);
      await Promise.all([get().refreshAll(), get().loadTrashAndSnapshots()]);
      playCrispPop(get().settings.sound_enabled);
      get().pushToast("Đã khôi phục công việc từ thùng rác");
    } catch (err) {
      set({ errorBanner: formatApiError(err) });
    }
  },

  purgeTrashTask: async (id) => {
    if (!isTauriRuntime()) return;
    try {
      await ipc.trashPurgeTask(id);
      await get().loadTrashAndSnapshots();
      get().pushToast("Đã xóa vĩnh viễn công việc");
    } catch (err) {
      set({ errorBanner: formatApiError(err) });
    }
  },

  restoreTrashMilestone: async (id) => {
    if (!isTauriRuntime()) return;
    try {
      await ipc.trashRestoreMilestone(id);
      await Promise.all([get().refreshAll(), get().loadTrashAndSnapshots()]);
      playCrispPop(get().settings.sound_enabled);
      get().pushToast("Đã khôi phục mốc quan trọng");
    } catch (err) {
      set({ errorBanner: formatApiError(err) });
    }
  },

  purgeTrashMilestone: async (id) => {
    if (!isTauriRuntime()) return;
    try {
      await ipc.trashPurgeMilestone(id);
      await get().loadTrashAndSnapshots();
      get().pushToast("Đã xóa vĩnh viễn mốc quan trọng");
    } catch (err) {
      set({ errorBanner: formatApiError(err) });
    }
  },

  createSnapshotNow: async () => {
    if (!isTauriRuntime()) {
      get().pushToast("Snapshot SQLite khả dụng khi chạy ứng dụng Desktop");
      return;
    }
    try {
      const snap = await ipc.backupCreateSnapshotNow();
      await get().loadTrashAndSnapshots();
      playCrispPop(get().settings.sound_enabled);
      get().pushToast(`Đã tạo snapshot ${snap.file_name}`);
    } catch (err) {
      set({ errorBanner: formatApiError(err) });
    }
  },

  importBackupJson: async (jsonText) => {
    if (!isTauriRuntime()) {
      get().pushToast("Khôi phục JSON vào SQLite khả dụng trên ứng dụng Desktop");
      return;
    }
    try {
      const res = await ipc.backupImportJson(jsonText);
      const loaded = await loadWorkspaceExtras(get().selectedDate);
      const safeExtras = normalizeExtras(loaded.extras);
      set({
        extras: safeExtras,
        extrasHydrated: loaded.ok,
        activeNoteId: safeExtras.notes[0].id,
        errorBanner: null,
      });
      await Promise.all([get().refreshAll(), get().loadTrashAndSnapshots()]);
      playCrispPop(get().settings.sound_enabled);
      get().pushToast(
        `Đã khôi phục ${res.tasks_imported} việc, ${res.milestones_imported} mốc (giữ nguyên API Key)`,
      );
    } catch (err) {
      set({ errorBanner: formatApiError(err) });
    }
  },

  ensureDailyNoteToday: (forceOpen = false) => {
    const today = formatLocalIsoDate(new Date());
    const todayVi = today.split("-").reverse().join("/");
    const title = `Nhật ký hôm nay — ${todayVi}`;
    const existing = get().extras.notes.find((n) => n.title.includes(todayVi));
    if (existing) {
      if (forceOpen) {
        set({ activeNoteId: existing.id, activeTab: "notes" });
      }
      return;
    }
    const id = `n-daily-${today}`;
    const upcoming = get().milestones.slice(0, 3);
    const msSummary = upcoming.length
      ? upcoming
          .map((m) => `<li><b>${escapeHtml(m.title)}</b> (đích ${escapeHtml(m.target_date)})</li>`)
          .join("")
      : "<li>Chưa có mốc sắp tới.</li>";
    const unfinished = get().yesterdayUnfinished;
    const html = `<h4>1. Trọng tâm hôm nay (${todayVi})</h4><ul><li>Chọn tối đa 3 việc quan trọng nhất (MIT).</li><li>Việc tồn từ hôm qua: <b>${unfinished}</b> việc.</li></ul><h4>2. Mốc đang theo dõi</h4><ul>${msSummary}</ul><h4>3. Ghi chép tự do</h4><p>...</p>`;
    const body = `Nhật ký ${todayVi}. Việc tồn hôm qua: ${unfinished}. Mốc sắp tới: ${upcoming.map((m) => m.title).join(", ")}.`;
    get().mutateExtras(
      (prev) => ({
        ...prev,
        notes: [
          {
            id,
            paper: "lavender",
            title,
            path: ["Trang chủ", "Học tập", "Nhật ký", todayVi],
            date: today,
            kind: "daily",
            body,
            html,
            attachments: [],
            recordings: [],
          },
          ...prev.notes,
        ],
      }),
      forceOpen ? `Đã tạo ${title}` : undefined,
      forceOpen,
    );
    if (forceOpen) {
      set({ activeNoteId: id, activeTab: "notes" });
    }
  },
}));

function normalizeExtras(raw: Partial<WorkspaceExtras> | WorkspaceExtras): WorkspaceExtras {
  const base = emptyExtras();
  const notes = Array.isArray(raw.notes) && raw.notes.length > 0 ? raw.notes : base.notes;
  return {
    calMarkers: Array.isArray(raw.calMarkers) ? raw.calMarkers : base.calMarkers,
    notes,
    readingList: Array.isArray(raw.readingList) ? raw.readingList : base.readingList,
    habits: Array.isArray(raw.habits) ? raw.habits : base.habits,
    wins: Array.isArray(raw.wins) ? raw.wins : base.wins,
    mood: typeof raw.mood === "string" ? raw.mood : base.mood,
    energy: typeof raw.energy === "number" ? raw.energy : base.energy,
    xp: typeof raw.xp === "number" ? raw.xp : base.xp,
    tokensUsed: typeof raw.tokensUsed === "number" ? raw.tokensUsed : base.tokensUsed,
    radar: raw.radar && typeof raw.radar === "object" ? raw.radar : base.radar,
    aiChat: Array.isArray(raw.aiChat) ? raw.aiChat : base.aiChat,
  };
}

function loadBrowserFallback(today: string): { tasks: WorkItemDto[]; milestones: MilestoneDto[] } {
  try {
    const raw = localStorage.getItem(BROWSER_FALLBACK_KEY);
    if (raw) return JSON.parse(raw) as { tasks: WorkItemDto[]; milestones: MilestoneDto[] };
  } catch {
    // Bo qua
  }
  const now = Date.now();
  const milestones: MilestoneDto[] = [
    { id: "m-1", title: "Nộp bản thảo Chương 1–3 Đồ án tốt nghiệp", kind: "deadline", target_date: today, is_lunar: false, color_hex: "#c96442", status: "active", total_tasks: 2, completed_tasks: 1, progress_pct: 50, created_at_utc: now, updated_at_utc: now },
    { id: "m-2", title: "Hoàn thiện CV & nộp hồ sơ thực tập", kind: "okr", target_date: today, is_lunar: false, color_hex: "#4f93d2", status: "active", total_tasks: 2, completed_tasks: 0, progress_pct: 35, created_at_utc: now, updated_at_utc: now },
  ];
  const tasks: WorkItemDto[] = [
    { id: "t-1", milestone_id: "m-1", title: "Hoàn thiện Chương 2 Đồ án tốt nghiệp trước buổi gặp thầy", description_md: "", status: "in_progress", category: "work", classified_by: "ai", priority: "P1", quadrant: "do_now", is_mit: true, estimate_minutes: 90, planned_date: today, timebox_start_min: 540, waiting_for_person: null, waiting_since_utc: null, waiting_days: null, tags: ["doan", "quantrong"], manual_override_mask: 1, locked_fields: ["priority"], created_at_utc: now, updated_at_utc: now },
    { id: "t-2", milestone_id: "m-1", title: "Chuẩn bị slide tiến độ cho buổi họp nhóm đồ án sáng mai", description_md: "", status: "todo", category: "work", classified_by: "ai", priority: "P1", quadrant: "do_now", is_mit: true, estimate_minutes: 90, planned_date: today, timebox_start_min: 660, waiting_for_person: null, waiting_since_utc: null, waiting_days: null, tags: ["hop", "doan"], manual_override_mask: 0, locked_fields: [], created_at_utc: now, updated_at_utc: now },
    { id: "t-3", milestone_id: "m-1", title: "Chờ bạn Nam gửi slide phần demo để ghép chung bài nhóm", description_md: "", status: "todo", category: "work", classified_by: "ai", priority: "P2", quadrant: "delegate", is_mit: false, estimate_minutes: 30, planned_date: today, timebox_start_min: 840, waiting_for_person: "Nam", waiting_since_utc: now - 2 * 86_400_000, waiting_days: 2, tags: ["phoi-hop"], manual_override_mask: 0, locked_fields: [], created_at_utc: now, updated_at_utc: now },
    { id: "t-4", milestone_id: null, title: "Ghi lại chi tiêu sinh viên tuần này và tính tiền ăn còn lại", description_md: "", status: "done", category: "finance", classified_by: "ai", priority: "P2", quadrant: "schedule", is_mit: true, estimate_minutes: 30, planned_date: today, timebox_start_min: 930, waiting_for_person: null, waiting_since_utc: null, waiting_days: null, tags: ["taichinh"], manual_override_mask: 4, locked_fields: ["estimate_minutes"], created_at_utc: now, updated_at_utc: now },
    { id: "t-5", milestone_id: null, title: "Dọn gọn ảnh cũ trong điện thoại và thư mục tài liệu môn học", description_md: "", status: "todo", category: "personal", classified_by: "ai", priority: "P4", quadrant: "eliminate", is_mit: false, estimate_minutes: 45, planned_date: today, timebox_start_min: null, waiting_for_person: null, waiting_since_utc: null, waiting_days: null, tags: ["dondep"], manual_override_mask: 0, locked_fields: [], created_at_utc: now, updated_at_utc: now },
  ];
  return { tasks, milestones };
}

function saveBrowserFallback(tasks: WorkItemDto[], milestones: MilestoneDto[]): void {
  try {
    localStorage.setItem(BROWSER_FALLBACK_KEY, JSON.stringify({ tasks, milestones }));
  } catch {
    // Bo qua
  }
}
