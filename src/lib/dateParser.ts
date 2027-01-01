// Phan tich moc ngay/thu tieng Viet tu nhien tu noi dung ghi chu va dau viec AI

export interface InferredDateResult {
  iso: string;
  label: string;
  shortDate: string;
  matched: boolean;
}

const WEEKDAY_VN_SHORT = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

function stripVietnamese(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

function parseIsoUtcMs(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== mo - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return dt.getTime();
}

function formatUtcMsToIso(ms: number): string {
  const dt = new Date(ms);
  const y = dt.getUTCFullYear();
  const mo = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${mo}-${d}`;
}

function addDaysIso(baseIso: string, deltaDays: number): string {
  const baseMs = parseIsoUtcMs(baseIso);
  if (baseMs === null) return baseIso;
  return formatUtcMsToIso(baseMs + deltaDays * 86_400_000);
}

function formatShortDate(iso: string): string {
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}`;
}

export function formatDateActionLabel(iso: string, todayIso: string): string {
  if (iso === todayIso) return "Hôm nay";
  const ms = parseIsoUtcMs(iso);
  if (ms === null) return iso;
  const dow = new Date(ms).getUTCDay();
  const dowLabel = WEEKDAY_VN_SHORT[dow] ?? "";
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  return `${dowLabel} ngày ${Number(parts[2])}/${Number(parts[1])}`;
}

function makeValidIso(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return formatUtcMsToIso(dt.getTime());
}

function resolveWeekdayIso(todayIso: string, targetDow: number, nextWeek: boolean): string {
  const baseMs = parseIsoUtcMs(todayIso);
  if (baseMs === null) return todayIso;
  const refDow = new Date(baseMs).getUTCDay();
  if (nextWeek) {
    // Tinh Thu 2 cua tuan ke tiep roi cong offset den thu muc tieu
    const offsetFromMonday = (refDow + 6) % 7;
    const targetOffsetInWeek = (targetDow + 6) % 7;
    return addDaysIso(todayIso, 7 - offsetFromMonday + targetOffsetInWeek);
  }
  const delta = (targetDow - refDow + 7) % 7;
  return addDaysIso(todayIso, delta);
}

interface DateMatch {
  index: number;
  iso: string;
}

const WEEKDAY_PATTERNS: { regex: RegExp; dow: number }[] = [
  { regex: /\b(?:chu nhat|cn)\b/g, dow: 0 },
  { regex: /\b(?:thu\s*(?:2|hai)|t2)\b/g, dow: 1 },
  { regex: /\b(?:thu\s*(?:3|ba)|t3)\b/g, dow: 2 },
  { regex: /\b(?:thu\s*(?:4|tu|bon)|t4)\b/g, dow: 3 },
  { regex: /\b(?:thu\s*(?:5|nam)|t5)\b/g, dow: 4 },
  { regex: /\b(?:thu\s*(?:6|sau)|t6)\b/g, dow: 5 },
  { regex: /\b(?:thu\s*(?:7|bay)|t7)\b/g, dow: 6 },
];

const FALSE_PREFIX_RE = /(?:chuong|phan|buoc|muc|bai|tap|trang|nhom|dot|lan|nguoi|cach|dong|hang)\s+$/;
const DAY_WORD_PREFIX_RE = /(?:ngay|hom|den|truoc|han)\s+$/;

export function extractDateCueLabel(text: string): string | null {
  const norm = stripVietnamese(text);
  if (!norm.trim()) return null;

  const isoMatch = /\b\d{4}-\d{2}-\d{2}\b/.exec(text);
  if (isoMatch) return isoMatch[0];

  const dmyMatch = /\b\d{1,2}\/\d{1,2}\/\d{4}\b/.exec(text);
  if (dmyMatch) return dmyMatch[0];

  const dmMatch = /(?<!\d)(\d{1,2}\/\d{1,2})(?!\/|\d)/.exec(norm);
  if (dmMatch && dmMatch.index !== undefined) {
    const before = norm.slice(0, dmMatch.index);
    const hasTwoDigits = /^\d{2}\/\d{2}$/.test(dmMatch[1]);
    if (!FALSE_PREFIX_RE.test(before) && (hasTwoDigits || DAY_WORD_PREFIX_RE.test(before))) {
      return text.slice(dmMatch.index, dmMatch.index + dmMatch[1].length);
    }
  }

  if (/\b(?:chu nhat|cn)\b/.test(norm)) return "Chủ nhật";
  const weekdayMatch = /\bthu\s*(2|3|4|5|6|7|hai|ba|tu|bon|nam|sau|bay)\b/.exec(norm);
  if (weekdayMatch) {
    const map: Record<string, string> = {
      "2": "Thứ 2",
      hai: "Thứ 2",
      "3": "Thứ 3",
      ba: "Thứ 3",
      "4": "Thứ 4",
      tu: "Thứ 4",
      bon: "Thứ 4",
      "5": "Thứ 5",
      nam: "Thứ 5",
      "6": "Thứ 6",
      sau: "Thứ 6",
      "7": "Thứ 7",
      bay: "Thứ 7",
    };
    const lbl = map[weekdayMatch[1]];
    if (lbl) {
      const after = norm.slice(weekdayMatch.index);
      return /\btuan\s+(?:sau|toi)\b/.test(after) ? `${lbl} tuần sau` : lbl;
    }
  }
  const shortT = /\bt([2-7])\b/.exec(norm);
  if (shortT) {
    return `Thứ ${shortT[1]}`;
  }
  if (/\b(?:ngay\s+kia|ngay\s+mot)\b/.test(norm)) return "Ngày kia";
  if (/\b(?:ngay\s+mai|(?:sang|trua|chieu|toi)\s+mai)\b/.test(norm) || /^mai\b/.test(norm.trim())) {
    return "Ngày mai";
  }
  if (/\bhom\s+nay\b/.test(norm)) return "Hôm nay";
  return null;
}

export function inferPlannedDateFromText(
  text: string,
  todayIso: string,
  fallbackIso?: string,
): InferredDateResult {
  const safeFallback = fallbackIso ?? todayIso;
  const norm = stripVietnamese(text);
  const todayParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(todayIso);
  const todayYear = todayParts ? Number(todayParts[1]) : new Date().getUTCFullYear();

  const explicitMatches: DateMatch[] = [];

  // 1. ISO YYYY-MM-DD
  for (const m of norm.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) {
    const iso = makeValidIso(Number(m[1]), Number(m[2]), Number(m[3]));
    if (iso && m.index !== undefined) {
      explicitMatches.push({ index: m.index, iso });
    }
  }

  // 2. DD/MM/YYYY
  for (const m of norm.matchAll(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g)) {
    const iso = makeValidIso(Number(m[3]), Number(m[2]), Number(m[1]));
    if (iso && m.index !== undefined) {
      explicitMatches.push({ index: m.index, iso });
    }
  }

  // 3. DD/MM (chan nham "chuong 1/3", "buoc 1/2")
  for (const m of norm.matchAll(/(?<!\d)(\d{1,2})\/(\d{1,2})(?!\/|\d)/g)) {
    if (m.index === undefined) continue;
    const before = norm.slice(0, m.index);
    if (FALSE_PREFIX_RE.test(before)) continue;
    const isTwoDigit = m[1].length === 2 && m[2].length === 2;
    if (!isTwoDigit && !DAY_WORD_PREFIX_RE.test(before)) continue;

    let iso = makeValidIso(todayYear, Number(m[2]), Number(m[1]));
    if (iso && iso < todayIso) {
      iso = makeValidIso(todayYear + 1, Number(m[2]), Number(m[1]));
    }
    if (iso) {
      explicitMatches.push({ index: m.index, iso });
    }
  }

  if (explicitMatches.length > 0) {
    explicitMatches.sort((a, b) => a.index - b.index);
    const chosen = explicitMatches[0].iso;
    return {
      iso: chosen,
      label: formatDateActionLabel(chosen, todayIso),
      shortDate: formatShortDate(chosen),
      matched: true,
    };
  }

  const relativeMatches: DateMatch[] = [];
  const nextWeekCtx = /\btuan\s+(?:sau|toi)\b/.test(norm);

  // 4. Tu khoa ngay tuong doi
  for (const m of norm.matchAll(/\bhom\s+nay\b/g)) {
    if (m.index !== undefined) relativeMatches.push({ index: m.index, iso: todayIso });
  }
  for (const m of norm.matchAll(/\b(?:ngay\s+mai|(?:sang|trua|chieu|toi)\s+mai)\b/g)) {
    if (m.index !== undefined) {
      relativeMatches.push({ index: m.index, iso: addDaysIso(todayIso, 1) });
    }
  }
  const leadingMai = /^\s*mai\b/.exec(norm);
  if (leadingMai) {
    relativeMatches.push({ index: 0, iso: addDaysIso(todayIso, 1) });
  }
  for (const m of norm.matchAll(/\b(?:ngay\s+kia|ngay\s+mot)\b/g)) {
    if (m.index !== undefined) {
      relativeMatches.push({ index: m.index, iso: addDaysIso(todayIso, 2) });
    }
  }

  // 5. Thu trong tuan (uu tien moc xuat hien dau tien trong cau)
  for (const { regex, dow } of WEEKDAY_PATTERNS) {
    regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(norm)) !== null) {
      const before = norm.slice(0, m.index);
      if (FALSE_PREFIX_RE.test(before)) continue;
      relativeMatches.push({
        index: m.index,
        iso: resolveWeekdayIso(todayIso, dow, nextWeekCtx),
      });
    }
  }

  if (relativeMatches.length > 0) {
    relativeMatches.sort((a, b) => a.index - b.index);
    const chosen = relativeMatches[0].iso;
    return {
      iso: chosen,
      label: formatDateActionLabel(chosen, todayIso),
      shortDate: formatShortDate(chosen),
      matched: true,
    };
  }

  return {
    iso: safeFallback,
    label: formatDateActionLabel(safeFallback, todayIso),
    shortDate: formatShortDate(safeFallback),
    matched: false,
  };
}

function htmlToPlainLines(html: string): string[] {
  if (!html) return [];
  return html
    .replace(/<\/(?:p|li|h[1-6]|div|tr)>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

function extractKeywords(text: string): string[] {
  const norm = stripVietnamese(text);
  const words = norm.match(/[a-z0-9]{2,}/g) ?? [];
  return Array.from(new Set(words));
}

// Suy ra ngay tu ban than dau viec, neu thieu thi do nguoc trong noteBody va aiDraftHtml
export function inferTaskDateWithNoteContext(
  taskText: string,
  noteBody: string,
  aiDraftHtml: string,
  todayIso: string,
  fallbackIso?: string,
): InferredDateResult {
  const direct = inferPlannedDateFromText(taskText, todayIso, fallbackIso);
  if (direct.matched) return direct;

  const keywords = extractKeywords(taskText);
  if (keywords.length === 0) return direct;

  const sources: string[][] = [
    noteBody
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean),
    htmlToPlainLines(aiDraftHtml),
  ];

  for (const lines of sources) {
    if (lines.length === 0) continue;
    let bestIdx = -1;
    let bestScore = 0;

    for (let i = 0; i < lines.length; i++) {
      const lineWords = new Set(extractKeywords(lines[i]));
      let score = 0;
      for (const kw of keywords) {
        if (lineWords.has(kw)) score += 1;
      }
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    const meetsThreshold =
      bestScore >= 2 || (bestScore >= 1 && bestScore / keywords.length >= 0.5);
    if (bestIdx < 0 || !meetsThreshold) continue;

    // Kiem tra dong khop nhat truoc, sau do quet nguoc len toi da 5 dong phia tren de tim heading ngay/thu
    const startIdx = Math.max(0, bestIdx - 5);
    for (let i = bestIdx; i >= startIdx; i--) {
      const ctxMatch = inferPlannedDateFromText(lines[i], todayIso, fallbackIso);
      if (ctxMatch.matched) return ctxMatch;
    }
  }

  return direct;
}

const DURATION_PREFIX_RE = /(?:~|\b(?:trong|mat|khoang|keo dai|het|tam|them|hon|gan)\s+)$/;
const TIME_CUE_PREFIX_RE = /\b(?:luc|vao|tu|truoc|den|sau)\s+$/;
const PM_SUFFIX_RE = /^\s*(?:chieu|toi|dem)\b/;
const PERIOD_SUFFIX_RE = /^\s*(?:sang|trua|chieu|toi|dem)\b/;

function applyDayPeriod(hour: number, after: string): number {
  const isPm = PM_SUFFIX_RE.test(after);
  if (isPm && hour >= 1 && hour <= 11) return hour + 12;
  if (isPm && hour === 12 && /^\s*dem\b/.test(after)) return 0;
  return hour;
}

// Tach gio bat dau tu van ban tieng Viet (17h, 20h, 19h30, 19:00, 7h toi, 8 gio ruoi...)
export function inferTimeboxStartFromText(text: string): number | null {
  const norm = stripVietnamese(text);
  if (!norm.trim()) return null;

  // Uu tien 1: HH:MM
  for (const m of norm.matchAll(/\b(\d{1,2}):(\d{2})\b/g)) {
    if (m.index === undefined) continue;
    const before = norm.slice(0, m.index);
    if (before.endsWith("~")) continue;
    let h = Number(m[1]);
    const min = Number(m[2]);
    if (h < 0 || h > 23 || min < 0 || min > 59) continue;
    const after = norm.slice(m.index + m[0].length);
    h = applyDayPeriod(h, after);
    return h * 60 + min;
  }

  // Uu tien 2: XhMM / X gio MM / Xh ruoi / X gio ruoi
  for (const m of norm.matchAll(/\b(\d{1,2})\s*(?:h|gio)\s*(\d{2}|ruoi)\b/g)) {
    if (m.index === undefined) continue;
    const before = norm.slice(0, m.index);
    if (DURATION_PREFIX_RE.test(before)) continue;
    let h = Number(m[1]);
    const min = m[2] === "ruoi" ? 30 : Number(m[2]);
    if (h < 0 || h > 23 || min < 0 || min > 59) continue;
    const after = norm.slice(m.index + m[0].length);
    h = applyDayPeriod(h, after);
    return h * 60 + min;
  }

  // Uu tien 3: Xh / X gio
  for (const m of norm.matchAll(/\b(\d{1,2})\s*(?:h|gio)\b/g)) {
    if (m.index === undefined) continue;
    const before = norm.slice(0, m.index);
    if (DURATION_PREFIX_RE.test(before)) continue;
    const after = norm.slice(m.index + m[0].length);
    let h = Number(m[1]);
    if (h < 0 || h > 23) continue;
    const hasCue = TIME_CUE_PREFIX_RE.test(before) || PERIOD_SUFFIX_RE.test(after);
    if (h < 6 && !hasCue) continue;
    h = applyDayPeriod(h, after);
    return h * 60;
  }

  return null;
}

export interface TimeboxConflictCandidate {
  id?: string;
  title: string;
  planned_date: string | null;
  status: string;
  timebox_start_min: number | null;
  estimate_minutes: number | null;
}

// Tim cong viec chua xong dau tien bi trung khung gio [startMin, startMin + estimateMins)
export function findTimeboxConflict<T extends TimeboxConflictCandidate>(
  tasks: T[],
  targetDate: string | null,
  startMin: number,
  estimateMins: number,
  excludeId?: string,
): T | null {
  if (!targetDate) return null;
  const endMin = startMin + Math.max(15, estimateMins);
  for (const t of tasks) {
    if (excludeId && t.id === excludeId) continue;
    if (t.status === "done") continue;
    if (t.planned_date !== targetDate) continue;
    if (t.timebox_start_min === null) continue;
    const exStart = t.timebox_start_min;
    const exEnd = exStart + Math.max(15, t.estimate_minutes ?? 30);
    if (startMin < exEnd && endMin > exStart) {
      return t;
    }
  }
  return null;
}

function normalizeTaskTitleKey(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").toLowerCase();
}

export interface DuplicateTaskCandidate {
  title: string;
  planned_date: string | null;
  status: string;
}

// Kiem tra cong viec chua xong trung tieu de trong cung mot ngay de chan bam them trung 2 lan
export function findDuplicateTaskInDay<T extends DuplicateTaskCandidate>(
  tasks: T[],
  targetDate: string | null,
  rawTitle: string,
): T | null {
  if (!targetDate) return null;
  const key = normalizeTaskTitleKey(rawTitle);
  if (!key) return null;
  for (const t of tasks) {
    if (t.status === "done") continue;
    if (t.planned_date !== targetDate) continue;
    if (normalizeTaskTitleKey(t.title) === key) {
      return t;
    }
  }
  return null;
}
