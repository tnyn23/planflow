// Logic thuan cho Truc gio Timebox linh hoat: preset ca nhan, phat hien trung gio, tu xep lich thong minh
export interface TimeboxPrefs {
  startHour: number;
  endHour: number;
  stepMins: 30 | 60;
}

export interface TimeboxSlot {
  mins: number;
  label: string;
  isCustom: boolean;
}

export interface TimeboxOverlapInfo {
  overlapMins: number;
  suggestedStartMin: number;
}

export interface TimeboxTaskLike {
  id: string;
  timebox_start_min: number | null;
  estimate_minutes: number | null;
}

export interface SmartPlanTaskLike extends TimeboxTaskLike {
  status: string;
  is_mit: boolean;
  priority: string;
}

export const DEFAULT_TIMEBOX_PREFS: TimeboxPrefs = {
  startHour: 8,
  endHour: 22,
  stepMins: 60,
};

export const TIMEBOX_PRESETS: { id: string; label: string; prefs: TimeboxPrefs }[] = [
  { id: "early", label: "Dậy sớm", prefs: { startHour: 6, endHour: 21, stepMins: 60 } },
  { id: "office", label: "Hành chính", prefs: { startHour: 8, endHour: 19, stepMins: 60 } },
  { id: "student", label: "Cú đêm", prefs: { startHour: 8, endHour: 24, stepMins: 60 } },
];

export const DURATION_QUICK_OPTIONS = [15, 30, 45, 60, 90, 120, 180];

export function normalizeTimeboxPrefs(raw?: Partial<TimeboxPrefs> | null): TimeboxPrefs {
  const startRaw = Number(raw?.startHour);
  const startHour = Number.isFinite(startRaw)
    ? Math.max(0, Math.min(22, Math.floor(startRaw)))
    : DEFAULT_TIMEBOX_PREFS.startHour;
  const endRaw = Number(raw?.endHour);
  const endHour = Number.isFinite(endRaw)
    ? Math.max(startHour + 1, Math.min(24, Math.floor(endRaw)))
    : Math.max(startHour + 1, DEFAULT_TIMEBOX_PREFS.endHour);
  const stepMins: 30 | 60 = raw?.stepMins === 30 ? 30 : 60;
  return { startHour, endHour, stepMins };
}

export function formatMinsToHHMM(mins: number): string {
  const clamped = Math.max(0, Math.min(1440, Math.round(mins)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function parseHHMMToMins(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec((hhmm || "").trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isInteger(h) || !Number.isInteger(min) || h < 0 || h > 23 || min < 0 || min > 59) {
    return null;
  }
  return h * 60 + min;
}

export function formatDurationLabel(mins: number | null | undefined): string {
  const total = Math.max(1, Math.round(mins ?? 30));
  if (total < 60) return `${total}p`;
  const h = Math.floor(total / 60);
  const rem = total % 60;
  return rem === 0 ? `${h}h` : `${h}h${String(rem).padStart(2, "0")}`;
}

// Sinh danh sach khung gio + an cac moc trong bi chiem boi viec keo dai + giu moc le/ngoai khung/trung gio
export function buildTimeboxSlots(
  prefs: TimeboxPrefs,
  scheduledTasks: TimeboxTaskLike[],
): TimeboxSlot[] {
  const norm = normalizeTimeboxPrefs(prefs);
  const gridSet = new Set<number>();
  for (let m = norm.startHour * 60; m < norm.endHour * 60; m += norm.stepMins) {
    gridSet.add(m);
  }

  const startSet = new Set<number>();
  const ranges: { start: number; end: number }[] = [];
  for (const t of scheduledTasks) {
    if (t.timebox_start_min === null || !Number.isFinite(t.timebox_start_min)) continue;
    const start = Math.round(t.timebox_start_min);
    if (start < 0 || start >= 1440) continue;
    startSet.add(start);
    ranges.push({ start, end: start + Math.max(15, t.estimate_minutes ?? 30) });
  }

  const allMins = new Set<number>(startSet);
  for (const m of gridSet) {
    if (startSet.has(m)) continue;
    const coveredByPrevTask = ranges.some((r) => r.start < m && m < r.end);
    if (!coveredByPrevTask) {
      allMins.add(m);
    }
  }

  return Array.from(allMins)
    .sort((a, b) => a - b)
    .map((mins) => ({
      mins,
      label: formatMinsToHHMM(mins),
      isCustom: !gridSet.has(mins),
    }));
}

// Phat hien cac viec bi chong lan gio voi viec truoc do va goi y moc bat dau khong trung
export function detectTimeboxOverlaps(
  tasks: TimeboxTaskLike[],
): Record<string, TimeboxOverlapInfo> {
  const scheduled = tasks
    .filter((t): t is TimeboxTaskLike & { timebox_start_min: number } => t.timebox_start_min !== null)
    .map((t) => ({
      id: t.id,
      start: t.timebox_start_min,
      end: t.timebox_start_min + Math.max(15, t.estimate_minutes ?? 30),
    }))
    .sort((a, b) => a.start - b.start || a.end - b.end);

  const overlaps: Record<string, TimeboxOverlapInfo> = {};
  let prevMaxEnd = -1;
  for (const item of scheduled) {
    if (prevMaxEnd > item.start) {
      overlaps[item.id] = {
        overlapMins: prevMaxEnd - item.start,
        suggestedStartMin: Math.min(1425, prevMaxEnd),
      };
    }
    if (item.end > prevMaxEnd) {
      prevMaxEnd = item.end;
    }
  }
  return overlaps;
}

function priorityRank(p: string): number {
  if (p === "P1") return 1;
  if (p === "P2") return 2;
  if (p === "P3") return 3;
  return 4;
}

function ceilTo15(mins: number): number {
  return Math.ceil(mins / 15) * 15;
}

// Tu dong xep cac viec chua co gio vao khoang trong trong khung gio cua nguoi dung (MIT -> P1..P4, nghi 15p)
export function planSmartTimebox(
  tasks: SmartPlanTaskLike[],
  prefs: TimeboxPrefs,
): { id: string; startMin: number }[] {
  const norm = normalizeTimeboxPrefs(prefs);
  const windowStart = norm.startHour * 60;
  const windowEnd = norm.endHour * 60;
  const breakMins = 15;

  const busy: [number, number][] = tasks
    .filter((t): t is SmartPlanTaskLike & { timebox_start_min: number } => t.timebox_start_min !== null)
    .map(
      (t): [number, number] => [
        t.timebox_start_min,
        t.timebox_start_min + Math.max(15, t.estimate_minutes ?? 30),
      ],
    )
    .sort((a, b) => a[0] - b[0]);

  const unboxed = tasks
    .filter((t) => t.timebox_start_min === null && t.status !== "done")
    .sort((a, b) => {
      if (a.is_mit !== b.is_mit) return a.is_mit ? -1 : 1;
      const prDiff = priorityRank(a.priority) - priorityRank(b.priority);
      if (prDiff !== 0) return prDiff;
      return (b.estimate_minutes ?? 30) - (a.estimate_minutes ?? 30);
    });

  const placements: { id: string; startMin: number }[] = [];

  for (const task of unboxed) {
    const dur = Math.max(15, task.estimate_minutes ?? 30);
    let candidate = windowStart;
    let placed = false;

    while (candidate + dur <= windowEnd) {
      const conflict = busy.find(([bs, be]) => candidate < be && candidate + dur > bs);
      if (!conflict) {
        placements.push({ id: task.id, startMin: candidate });
        busy.push([candidate, candidate + dur]);
        busy.sort((a, b) => a[0] - b[0]);
        placed = true;
        break;
      }
      candidate = ceilTo15(conflict[1] + breakMins);
    }

    if (!placed) {
      // Khong du cho trong khung -> dung lai de khong day vuot gio nguoi dung chon
      continue;
    }
  }

  return placements;
}

export interface ExplicitTimeboxTaskLike extends TimeboxTaskLike {
  title: string;
  status: string;
}

export interface ExplicitTimeboxPlacement {
  id: string;
  startMin: number;
  hasConflict: boolean;
}

// Chi tu dong chen cac viec co ghi ro gio trong tieu de vao dung gio do; bo qua viec khong ghi gio de nguoi dung xep tay
export function planExplicitTimebox(
  tasks: ExplicitTimeboxTaskLike[],
  inferStartMin: (title: string) => number | null,
): ExplicitTimeboxPlacement[] {
  const busy: [number, number][] = tasks
    .filter(
      (t): t is ExplicitTimeboxTaskLike & { timebox_start_min: number } =>
        t.status !== "done" && t.timebox_start_min !== null,
    )
    .map((t): [number, number] => [
      t.timebox_start_min,
      t.timebox_start_min + Math.max(15, t.estimate_minutes ?? 30),
    ]);

  const placements: ExplicitTimeboxPlacement[] = [];
  for (const task of tasks) {
    if (task.status === "done" || task.timebox_start_min !== null) continue;
    const startMin = inferStartMin(task.title);
    if (startMin === null) continue;
    const endMin = startMin + Math.max(15, task.estimate_minutes ?? 30);
    const hasConflict = busy.some(([bs, be]) => startMin < be && endMin > bs);
    placements.push({ id: task.id, startMin, hasConflict });
    busy.push([startMin, endMin]);
  }
  return placements;
}

export type NowLinePlacement =
  | { kind: "none" }
  | { kind: "before_slot"; index: number }
  | { kind: "after_last" };

// Xac dinh vi tri dat vach do BAY GIO tren danh sach khung gio (ke ca truoc moc dau va sau moc cuoi)
export function resolveNowLinePlacement(
  slots: readonly TimeboxSlot[],
  nowMins: number,
  isToday: boolean,
): NowLinePlacement {
  if (!isToday || slots.length === 0) return { kind: "none" };
  const idx = slots.findIndex((sl) => sl.mins >= nowMins);
  if (idx === -1) return { kind: "after_last" };
  return { kind: "before_slot", index: idx };
}
