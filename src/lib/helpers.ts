// Cac hang so nghiep vu, lich am uoc tinh, am thanh 60ms va bo chia dong AI cho Ghi chu
import type { TaskCategory } from "./ipc";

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

export const PRESET_TAGS = [
  "doan",
  "thuctap",
  "hop",
  "quantrong",
  "taichinh",
  "suckhoe",
  "giadinh",
  "phoi-hop",
  "canhan",
  "dondep",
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

// Uoc tinh nhanh ngay Am lich UTC+7 (shortcut: bang quy doi xap xi cho lich thang, nang cap bang Ho Ngoc Duc khi can do chinh xac thien van)
export function approxLunarLabel(y: number, m0: number, d: number): string {
  const base = Date.UTC(2026, 11, 30); // 2026-12-30 = 21/11 AL
  const diffDays = Math.round((Date.UTC(y, m0, d) - base) / 86_400_000);
  let ld = 21 + diffDays;
  let lm = 11;
  while (ld > 30) {
    ld -= 30;
    lm = (lm % 12) + 1;
  }
  while (ld < 1) {
    ld += 30;
    lm = lm === 1 ? 12 : lm - 1;
  }
  return ld === 1 ? `1/${lm} ÂL` : `${ld}/${lm} ÂL`;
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
  const tasks = sentences
    .filter((s) =>
      /(gửi|chốt|nhắc|họp|đặt|chuẩn bị|hoàn thiện|đóng tiền|gọi|mua|duyệt|nộp|chạy bộ)/i.test(s),
    )
    .slice(0, 3);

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
