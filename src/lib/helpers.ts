// Cac hang so nghiep vu, lich am UTC+7, am thanh 60ms va bo chia dong AI cho Ghi chu
import { extractDateCueLabel } from "./dateParser.ts";
import { formatLunarLabel } from "./lunar.ts";
import type { TaskCategory } from "./ipc.ts";

export const TASK_CATEGORIES: { id: TaskCategory; label: string; color: string }[] = [
  { id: "work", label: "Công việc", color: "#c96442" },
  { id: "finance", label: "Tài chính", color: "#d98a3c" },
  { id: "health", label: "Sức khỏe", color: "#2f9e66" },
  { id: "family", label: "Gia đình", color: "#e05a5a" },
  { id: "personal", label: "Cá nhân", color: "#4f93d2" },
];

export const QUADRANT_META: Record<string, { label: string; color: string }> = {
  do_now: { label: "Làm ngay", color: "#e05a5a" },
  schedule: { label: "Lên lịch", color: "#d98a3c" },
  delegate: { label: "Ủy thác", color: "#4f93d2" },
  eliminate: { label: "Loại bỏ", color: "#8e8679" },
  someday: { label: "Để sau", color: "#8b5cf6" },
  inbox: { label: "Hộp chờ", color: "#6e675b" },
};

export const PRIORITY_META = [
  { id: "P1" as const, label: "P1 · Rất gấp", color: "var(--pf-p1)" },
  { id: "P2" as const, label: "P2 · Quan trọng", color: "var(--pf-p2)" },
  { id: "P3" as const, label: "P3 · Bình thường", color: "var(--pf-p3)" },
  { id: "P4" as const, label: "P4 · Thấp", color: "var(--pf-p4)" },
];

export const LOCK_LABELS: Record<string, string> = {
  priority: "Ưu tiên",
  category: "Nhóm",
  quadrant: "Ma trận",
  estimate_minutes: "Thời lượng",
  planned_date: "Ngày",
  status: "Trạng thái",
};

export type PaperThemeId = "lavender" | "cream" | "butter" | "mint" | "sky";

export const PAPER_THEMES: { id: PaperThemeId; label: string; swatch: string }[] = [
  { id: "lavender", label: "Tím oải hương", swatch: "#e6d1fa" },
  { id: "cream", label: "Giấy kem ấm", swatch: "#f2ece0" },
  { id: "butter", label: "Vàng nắng", swatch: "#f7e6a1" },
  { id: "mint", label: "Xanh bạc hà", swatch: "#c8edd9" },
  { id: "sky", label: "Xanh da trời", swatch: "#cce2fb" },
];

export function isoFromYmd(y: number, m0: number, d: number): string {
  return `${y}-${String(m0 + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function formatViDate(iso: string): string {
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

// Chuyen doi ngay Am lich Viet Nam UTC+7 chinh xac theo thuat toan Ho Ngoc Duc
export function approxLunarLabel(y: number, m0: number, d: number): string {
  return formatLunarLabel(y, m0, d);
}

export function formatRecTime(sec: number): string {
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

export function formatFileSize(bytes: number): string {
  return bytes < 1_048_576
    ? `${Math.max(1, Math.round(bytes / 1024))}KB`
    : `${(bytes / 1_048_576).toFixed(1)}MB`;
}

export function isAudioFile(f: File): boolean {
  return Boolean(
    f.type?.startsWith("audio/") ||
      /\.(mp3|wav|m4a|ogg|webm|aac|flac|opus)$/i.test(f.name || ""),
  );
}

export function playCrispPop(enabled: boolean): void {
  if (!enabled) return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(520, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(920, ctx.currentTime + 0.055);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.065);
  } catch {
    // Bo qua khi WebView chan audio chua co tuong tac
  }
}

export type AiNoteMode = "paragraphs" | "bullets" | "meeting";

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);
}

// Chuyen Markdown co ban tu AI (tieu de, in dam, in nghieng, danh sach, code) sang HTML an toan (escape truoc, khong can DOM)
export function markdownToSafeHtml(raw: string): string {
  if (!raw || !raw.trim()) return "";
  const formatInline = (text: string): string => {
    let s = escapeHtml(text);
    s = s.replace(
      /`([^`]+)`/g,
      '<code style="padding:1px 4px;border-radius:4px;background:rgba(0,0,0,0.06);font-family:var(--pf-font-mono);font-size:0.92em">$1</code>',
    );
    s = s.replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>");
    s = s.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, "$1<i>$2</i>");
    return s;
  };

  // Xu ly ca truong hop LLM tra tieu de ### tren cung mot dong
  const normalized = raw.replace(/\r\n/g, "\n").replace(/\s+(#{1,4}\s+)/g, "\n$1");
  const lines = normalized.split("\n");
  const out: string[] = [];
  let listType: "ul" | "ol" | null = null;
  let paraLines: string[] = [];

  const flushPara = () => {
    if (paraLines.length === 0) return;
    out.push(`<p>${paraLines.map(formatInline).join("<br/>")}</p>`);
    paraLines = [];
  };
  const closeList = () => {
    if (!listType) return;
    out.push(`</${listType}>`);
    listType = null;
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushPara();
      closeList();
      continue;
    }
    const headingMatch = /^#{1,4}\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      flushPara();
      closeList();
      out.push(`<h4>${formatInline(headingMatch[1])}</h4>`);
      continue;
    }
    const ulMatch = /^[-*•]\s+(.+)$/.exec(trimmed);
    if (ulMatch) {
      flushPara();
      if (listType !== "ul") {
        closeList();
        out.push("<ul>");
        listType = "ul";
      }
      out.push(`<li>${formatInline(ulMatch[1])}</li>`);
      continue;
    }
    const olMatch = /^\d+\.\s+(.+)$/.exec(trimmed);
    if (olMatch) {
      flushPara();
      if (listType !== "ol") {
        closeList();
        out.push("<ol>");
        listType = "ol";
      }
      out.push(`<li>${formatInline(olMatch[1])}</li>`);
      continue;
    }
    closeList();
    paraLines.push(trimmed);
  }
  flushPara();
  closeList();
  return out.join("");
}

const ALLOWED_NOTE_TAGS = new Set([
  "P",
  "BR",
  "B",
  "STRONG",
  "I",
  "EM",
  "U",
  "S",
  "STRIKE",
  "UL",
  "OL",
  "LI",
  "HR",
  "BLOCKQUOTE",
  "H1",
  "H2",
  "H3",
  "H4",
  "DIV",
  "SPAN",
]);

// Loc sach HTML ghi chu de chan XSS khi dan noi dung hoac tai file ghi am vao WebView Tauri
export function sanitizeNoteHtml(rawHtml: string): string {
  if (!rawHtml) return "";
  if (typeof DOMParser === "undefined") return escapeHtml(rawHtml);
  const doc = new DOMParser().parseFromString(rawHtml, "text/html");
  const cleanNode = (node: Node): Node | null => {
    if (node.nodeType === Node.TEXT_NODE) {
      return document.createTextNode(node.textContent ?? "");
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return null;
    const el = node as Element;
    const tag = el.tagName.toUpperCase();
    if (tag === "SCRIPT" || tag === "STYLE" || tag === "IFRAME" || tag === "OBJECT" || tag === "EMBED") {
      return null;
    }
    const container = ALLOWED_NOTE_TAGS.has(tag)
      ? document.createElement(tag.toLowerCase())
      : document.createDocumentFragment();
    Array.from(el.childNodes).forEach((child) => {
      const cleaned = cleanNode(child);
      if (cleaned) container.appendChild(cleaned);
    });
    return container;
  };
  const wrapper = document.createElement("div");
  Array.from(doc.body.childNodes).forEach((child) => {
    const cleaned = cleanNode(child);
    if (cleaned) wrapper.appendChild(cleaned);
  });
  return wrapper.innerHTML;
}

function highlightSmartPhrases(text: string): string {
  let s = escapeHtml(text.trim());
  s = s.replace(
    /(\b\d{1,2}[:h]\d{2}\b|\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b|\bQuý\s+\d(?:\/\d{4})?\b|\btháng\s+\d{1,2}\b|\b\d+\s*(?:phút|giờ|ngày|km|triệu|%)\b)/gi,
    "<b>$1</b>",
  );
  s = s.replace(/(\b(?:thầy|cô|bạn|anh|chị)\s+[A-ZÀ-Ỹ][a-zà-ỹ]+\b)/g, "<b>$1</b>");
  return s;
}

export function buildAiNoteSuggestion(
  rawText: string,
  mode: AiNoteMode = "paragraphs",
): { html: string; tasks: string[] } {
  const cleaned = rawText.replace(/\s+/g, " ").trim();
  if (!cleaned) {
    return {
      html: "<p><i>Chưa có nội dung để biên tập. Hãy gõ ghi chú hoặc bấm <b>Ghi âm</b> ở tờ bên trái!</i></p>",
      tasks: [],
    };
  }

  const roughParts = cleaned
    .replace(/\s+(sau đó|đồng thời|ngoài ra|tiếp theo|cuối cùng|tuy nhiên|lưu ý là)\s+/gi, ". $1 ")
    .split(/(?:[.!?;\n]+)\s*/)
    .map((p) => p.trim().replace(/^[-•*]\s*/, ""))
    .filter((p) => p.length > 3)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1));

  const sentences = roughParts.length ? roughParts : [cleaned];
  const taskActionRe =
    /(gửi|chốt|nhắc|họp|đặt|chuẩn bị|hoàn thiện|đóng tiền|gọi|mua|duyệt|nộp|chạy bộ|chạy bền|sửa|viết|làm|ôn)/i;
  const lineTasks: string[] = [];
  let activeDateCtx: string | null = null;
  for (const rawLine of rawText.split(/\r?\n/)) {
    const line = rawLine.trim().replace(/^[-•*]\s*/, "");
    if (!line) continue;
    const cue = extractDateCueLabel(line);
    const isHeadingLine = /:$/.test(line) || (Boolean(cue) && line.split(/\s+/).length <= 5);
    if (isHeadingLine && cue) {
      activeDateCtx = cue;
      continue;
    }
    if (taskActionRe.test(line)) {
      const normalizedLine = line.charAt(0).toUpperCase() + line.slice(1);
      const finalTask =
        !cue && activeDateCtx ? `${activeDateCtx}: ${normalizedLine}` : normalizedLine;
      lineTasks.push(finalTask);
    }
  }
  const tasks = (
    lineTasks.length > 0
      ? lineTasks
      : sentences.filter((s) =>
          /(gửi|chốt|nhắc|họp|đặt|chuẩn bị|hoàn thiện|đóng tiền|gọi|mua|duyệt|nộp|chạy bộ)/i.test(
            s,
          ),
        )
  ).slice(0, 3);

  let html = "";
  if (mode === "bullets") {
    html = `<h4>Ý chính đã được chia dòng gọn:</h4><ul>${sentences
      .map((s) => `<li>${highlightSmartPhrases(s)}.</li>`)
      .join("")}</ul>`;
  } else if (mode === "meeting") {
    const decisions = sentences.filter((s) =>
      /(chốt|ưu tiên|thống nhất|quyết định|giữ đúng|quan trọng)/i.test(s),
    );
    const notesOnly = sentences.filter((s) => !decisions.includes(s) && !tasks.includes(s));
    html =
      `<h3>BIÊN BẢN HỌP</h3>` +
      `<p><i>(V/v. Tổng hợp nội dung trao đổi và phân công công việc)</i></p>` +
      `<h4>I. THỜI GIAN, ĐỊA ĐIỂM VÀ THÀNH PHẦN</h4>` +
      `<ol><li><b>Thời gian:</b> Ghi nhận theo nội dung cuộc họp</li><li><b>Địa điểm / Hình thức:</b> Trực tiếp / Online</li></ol>` +
      `<h4>II. NỘI DUNG VÀ CHƯƠNG TRÌNH</h4>` +
      `<p><b>1. Nội dung trao đổi chính</b></p>` +
      `<ul>${(notesOnly.length ? notesOnly : [sentences[0]])
        .map((s) => `<li>${highlightSmartPhrases(s)}.</li>`)
        .join("")}</ul>` +
      `<p><b>2. Điểm thống nhất quan trọng</b></p>` +
      `<ul>${(decisions.length ? decisions : sentences.slice(0, 2))
        .map((s) => `<li>${highlightSmartPhrases(s)}.</li>`)
        .join("")}</ul>` +
      `<h4>III. PHÂN CÔNG VÀ MỘT SỐ VIỆC LIÊN QUAN</h4>` +
      `<ul>${(tasks.length
        ? tasks
        : ["Rà lại nội dung và phân công người phụ trách cụ thể"]
      )
        .map((s) => `<li>${highlightSmartPhrases(s)}.</li>`)
        .join("")}</ul>`;
  } else {
    const paras: string[] = [];
    for (let i = 0; i < sentences.length; i += 2) {
      const chunk = sentences
        .slice(i, i + 2)
        .map((s) => `${highlightSmartPhrases(s)}.`)
        .join(" ");
      paras.push(`<p>${chunk}</p>`);
    }
    html = paras.join("");
  }
  return { html, tasks };
}

export function generateTranscriptFromAudioName(fileName: string): string {
  const lower = (fileName || "").toLowerCase();
  if (/(hop|meeting|cuoc-hop|do-an|trao-doi)/.test(lower)) {
    return "Tổng hợp buổi họp nhóm đồ án tốt nghiệp: nhóm thống nhất hoàn thiện bản thảo Chương 1–3 trước 17:00 ngày 03/01, bạn Nam gửi slide demo trước 15:00 hôm nay, bạn Linh gửi tổng hợp khảo sát người dùng trước tối mai, sáng mai 09:00 cả nhóm họp duyệt bài với thầy Tuấn.";
  }
  if (/(chi-tieu|tai-chinh|phong-tro|ngan-sach)/.test(lower)) {
    return "Ghi chú chi tiêu sinh viên tháng này: tiền phòng trọ và điện nước đã đóng đủ, cần ghi lại tiền ăn và tiền quỹ lớp tuần này trước 18:00 hôm nay để cân đối khoản tiết kiệm.";
  }
  if (/(gia-dinh|ve-que|ca-nhan|lich-trinh)/.test(lower)) {
    return "Nhắc việc cá nhân và gia đình: đặt vé xe về quê trước thứ 6, mua ít quà nhỏ cho bố mẹ, tối nay nhớ chạy bộ 30 phút và đi ngủ trước 23:30.";
  }
  return `Nội dung xuất lời từ tệp "${fileName}": ưu tiên hoàn thành phần đồ án quan trọng nhất trong buổi sáng trước 11:30, sau đó trao đổi tiến độ với nhóm bạn và kiểm tra lại lịch học tuần tới.`;
}

export function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export type NoteKind = "daily" | "meeting" | "study" | "personal";

export const NOTE_KIND_META: Record<NoteKind, { label: string; color: string }> = {
  daily: { label: "Nhật ký ngày", color: "#c96442" },
  meeting: { label: "Biên bản họp", color: "#4f93d2" },
  study: { label: "Học tập", color: "#2f9e66" },
  personal: { label: "Cá nhân", color: "#8b5cf6" },
};

// Suy ra ngay (YYYY-MM-DD) va loai ghi chu cho ca ghi chu cu chua luu metadata
export function inferNoteMeta(
  note: { id: string; title: string; path?: string[]; date?: string; kind?: NoteKind },
  fallbackDate: string,
): { date: string; kind: NoteKind } {
  let date = note.date && /^\d{4}-\d{2}-\d{2}$/.test(note.date) ? note.date : "";
  if (!date) {
    const vnMatch = /(\d{2})\/(\d{2})\/(\d{4})/.exec(note.title || "");
    if (vnMatch) {
      date = `${vnMatch[3]}-${vnMatch[2]}-${vnMatch[1]}`;
    } else {
      const isoMatch = /(\d{4}-\d{2}-\d{2})/.exec(note.id || "");
      if (isoMatch) {
        date = isoMatch[1];
      } else {
        const tsMatch = /(\d{13})/.exec(note.id || "");
        if (tsMatch) {
          const dt = new Date(Number(tsMatch[1]));
          if (!Number.isNaN(dt.getTime())) {
            date = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
          }
        }
      }
    }
  }
  if (!date) date = fallbackDate;

  let kind: NoteKind | undefined = note.kind;
  if (!kind) {
    const hay = `${note.title} ${(note.path ?? []).join(" ")}`.toLowerCase();
    if (/(biên bản|họp|meeting|trao đổi)/.test(hay)) kind = "meeting";
    else if (/(nhật ký|daily|hôm nay)/.test(hay)) kind = "daily";
    else if (/(đồ án|học|bài giảng|cv|thực tập|ôn|sách|tài liệu|nghiên cứu)/.test(hay)) kind = "study";
    else kind = "personal";
  }

  return { date, kind };
}

// Tach URL https://... trong noi dung ghi chu de goi y luu nhanh vao danh sach tai lieu
export function extractUrlsFromText(text: string): string[] {
  if (!text) return [];
  const matches = text.match(/https?:\/\/[^\s<>"')\]}]+/gi) ?? [];
  const cleaned = matches
    .map((u) => u.replace(/[.,;:!?]+$/, ""))
    .filter((u) => u.length > 10);
  return Array.from(new Set(cleaned));
}

// Tao dai so trang rut gon co dau ... (chi render toi da 7 phan tu ngay ca voi 1000+ ghi chu)
export function buildCompactPages(current: number, total: number): (number | "...")[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const safe = Math.max(1, Math.min(total, current));
  const pages = new Set<number>([1, total, safe]);
  if (safe - 1 > 1) pages.add(safe - 1);
  if (safe + 1 < total) pages.add(safe + 1);
  if (safe <= 3) {
    pages.add(2);
    pages.add(3);
    pages.add(4);
  }
  if (safe >= total - 2) {
    pages.add(total - 1);
    pages.add(total - 2);
    pages.add(total - 3);
  }
  const sorted = Array.from(pages).sort((a, b) => a - b);
  const result: (number | "...")[] = [];
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) {
      result.push("...");
    }
    result.push(sorted[i]);
  }
  return result;
}

// Tinh nhan dem nguoc ngan gon va muc canh bao cho Moc han chot
export function describeCountdown(
  targetIso: string,
  todayIso: string,
  status?: string,
  progressPct?: number,
): { text: string; tone: "done" | "danger" | "warn" | "muted" } {
  if (status === "completed" || (typeof progressPct === "number" && progressPct >= 100)) {
    return { text: "Hoàn thành", tone: "done" };
  }
  const [ty, tm, td] = todayIso.split("-").map(Number);
  const [my, mm, md] = targetIso.split("-").map(Number);
  if (!ty || !tm || !td || !my || !mm || !md) {
    return { text: targetIso, tone: "muted" };
  }
  const diffDays = Math.round(
    (Date.UTC(my, mm - 1, md) - Date.UTC(ty, tm - 1, td)) / 86_400_000,
  );
  if (diffDays < 0) return { text: `Quá hạn ${Math.abs(diffDays)} ngày`, tone: "danger" };
  if (diffDays === 0) return { text: "Hôm nay", tone: "danger" };
  if (diffDays <= 3) return { text: `Còn ${diffDays} ngày`, tone: "warn" };
  return { text: `Còn ${diffDays} ngày`, tone: "muted" };
}

export interface FiveAreaStat {
  id: TaskCategory;
  label: string;
  color: string;
  total: number;
  done: number;
  pct: number;
}

// Tinh ty le hoan thanh thuc te cua 5 mang tu TASK_CATEGORIES (bo qua viec da luu tru)
export function computeFiveAreaBalance(
  tasks: readonly { category: string; status: string }[],
): { areas: FiveAreaStat[]; lowestArea: FiveAreaStat | null } {
  const active = tasks.filter((t) => t.status !== "archived");
  const areas: FiveAreaStat[] = TASK_CATEGORIES.map((cat) => {
    const items = active.filter((t) => t.category === cat.id);
    const done = items.filter((t) => t.status === "done").length;
    const total = items.length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return {
      id: cat.id,
      label: cat.label,
      color: cat.color,
      total,
      done,
      pct,
    };
  });
  const withTasks = areas.filter((a) => a.total > 0);
  const lowestArea =
    withTasks.length > 0
      ? withTasks.reduce((min, cur) => (cur.pct < min.pct ? cur : min))
      : null;
  return { areas, lowestArea };
}

export interface SevenDayBarStat {
  iso: string;
  dow: string;
  dayNum: number;
  total: number;
  done: number;
  pct: number;
  isToday: boolean;
}

// Sinh thong ke nhip do 7 ngay (T2..CN) cua tuan chua todayIso
export function buildSevenDayRhythm(
  tasks: readonly { planned_date: string | null; status: string }[],
  todayIso: string,
): SevenDayBarStat[] {
  const [y, m, d] = todayIso.split("-").map(Number);
  const base = new Date(y || 2027, (m || 1) - 1, d || 1);
  const monOffset = (base.getDay() + 6) % 7;
  const dowLabels = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
  const active = tasks.filter((t) => t.status !== "archived");

  return Array.from({ length: 7 }, (_, i) => {
    const dt = new Date(base.getFullYear(), base.getMonth(), base.getDate() - monOffset + i);
    const iso = isoFromYmd(dt.getFullYear(), dt.getMonth(), dt.getDate());
    const dayItems = active.filter((t) => t.planned_date === iso);
    const total = dayItems.length;
    const done = dayItems.filter((t) => t.status === "done").length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return {
      iso,
      dow: dowLabels[i],
      dayNum: dt.getDate(),
      total,
      done,
      pct,
      isToday: iso === todayIso,
    };
  });
}
