// Man hinh Ke hoach Tuan (Kieu 1): Bang 7 ngay T2-CN + Chua xep ngay, mac dinh an viec da xong, keo tha Pointer Events 60fps
import { useEffect, useMemo, useRef, useState } from "react";

import {
  Calendar,
  CheckCircle,
  ClockCircle,
  UsersGroupRounded,
} from "../../components/icons/SolarIcons";
import { isoFromYmd } from "../../lib/helpers";
import { tr } from "../../lib/i18n";
import type { WorkItemDto } from "../../lib/ipc";
import { formatDurationLabel, formatMinsToHHMM } from "../../lib/timebox";
import { formatLocalIsoDate, usePlanFlowStore } from "../../store/usePlanFlowStore";

const UNSCHEDULED_KEY = "__unscheduled__";
const WEEKDAY_NAMES = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

interface DayColumn {
  key: string;
  targetDate: string | null;
  wd: string;
  shortDate: string;
  isToday: boolean;
  isUnscheduled: boolean;
  heading: string;
}

interface WeekDragState {
  task: WorkItemDto;
  x: number;
  y: number;
  active: boolean;
  hoverKey: string | null;
}

function priorityColor(priority: string): string {
  if (priority === "P1") return "var(--pf-p1)";
  if (priority === "P2") return "var(--pf-p2)";
  if (priority === "P3") return "var(--pf-p3)";
  return "var(--pf-p4)";
}

function shortDdMm(d: Date): string {
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function WeeklyView() {
  const {
    settings,
    weekTasks,
    weeklyWaitingOnly,
    selectedDate,
    setWeeklyWaitingOnly,
    setSelectedDate,
    setActiveTab,
    quickCapture,
    manualUpdateTask,
  } = usePlanFlowStore();

  const [hideDone, setHideDone] = useState(true);
  const [addingKey, setAddingKey] = useState<string | null>(null);
  const [addDraft, setAddDraft] = useState("");
  const [editingWaitId, setEditingWaitId] = useState<string | null>(null);
  const [waitDraft, setWaitDraft] = useState("");
  const [weekPopOpen, setWeekPopOpen] = useState(false);
  const [dragState, setDragState] = useState<WeekDragState | null>(null);

  const boardRef = useRef<HTMLDivElement | null>(null);
  const weekPopRef = useRef<HTMLDivElement | null>(null);
  const cleanupDragRef = useRef<(() => void) | null>(null);
  const justDraggedRef = useRef(false);

  useEffect(() => {
    if (!weekPopOpen) return;
    const onDown = (e: MouseEvent) => {
      if (weekPopRef.current && !weekPopRef.current.contains(e.target as Node)) {
        setWeekPopOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setWeekPopOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [weekPopOpen]);

  useEffect(() => {
    return () => {
      cleanupDragRef.current?.();
      document.body.style.userSelect = "";
    };
  }, []);

  const todayIso = formatLocalIsoDate(new Date());
  const capacity = settings.daily_capacity_minutes;

  const columns: DayColumn[] = useMemo(() => {
    const [sy, sm, sd] = selectedDate.split("-").map(Number);
    const selDt = new Date(sy || 2026, (sm || 12) - 1, sd || 31);
    const monOff = (selDt.getDay() + 6) % 7;

    const days: DayColumn[] = Array.from({ length: 7 }, (_, i) => {
      const dt = new Date(selDt.getFullYear(), selDt.getMonth(), selDt.getDate() - monOff + i);
      const iso = isoFromYmd(dt.getFullYear(), dt.getMonth(), dt.getDate());
      const short = shortDdMm(dt);
      return {
        key: iso,
        targetDate: iso,
        wd: WEEKDAY_NAMES[i],
        shortDate: short,
        isToday: iso === todayIso,
        isUnscheduled: false,
        heading: `${WEEKDAY_NAMES[i]} ${short}`,
      };
    });

    days.push({
      key: UNSCHEDULED_KEY,
      targetDate: null,
      wd: "",
      shortDate: "",
      isToday: false,
      isUnscheduled: true,
      heading: tr(settings.language, "weekly.someday"),
    });
    return days;
  }, [selectedDate, todayIso, settings.language]);

  const weekDateSet = useMemo(
    () => new Set(columns.filter((c) => !c.isUnscheduled).map((c) => c.key)),
    [columns],
  );
  const isCurrentWeek = weekDateSet.has(todayIso);
  const weekRangeLabel = `${columns[0].shortDate} – ${columns[6].shortDate}`;

  // Danh sach cac tuan trong thang dang xem de nhay nhanh bang popover (Tuan C)
  const monthWeeks = useMemo(() => {
    const [sy, sm] = selectedDate.split("-").map(Number);
    const year = sy || 2027;
    const monthIdx = (sm || 1) - 1;
    const firstOfMonth = new Date(year, monthIdx, 1);
    const lastOfMonth = new Date(year, monthIdx + 1, 0);
    const firstMonOffset = (firstOfMonth.getDay() + 6) % 7;
    const cursor = new Date(year, monthIdx, 1 - firstMonOffset);
    const list: {
      mondayIso: string;
      code: string;
      rangeLabel: string;
      isSelected: boolean;
      isCurrent: boolean;
    }[] = [];
    let idx = 1;
    while (cursor <= lastOfMonth && idx <= 6) {
      const startDt = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate());
      const endDt = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 6);
      const startIso = isoFromYmd(startDt.getFullYear(), startDt.getMonth(), startDt.getDate());
      const endIso = isoFromYmd(endDt.getFullYear(), endDt.getMonth(), endDt.getDate());
      list.push({
        mondayIso: startIso,
        code: `T${idx}`,
        rangeLabel: `${shortDdMm(startDt)} – ${shortDdMm(endDt)}`,
        isSelected: selectedDate >= startIso && selectedDate <= endIso,
        isCurrent: todayIso >= startIso && todayIso <= endIso,
      });
      cursor.setDate(cursor.getDate() + 7);
      idx++;
    }
    return list;
  }, [selectedDate, todayIso]);

  const weekOnlyTasks = useMemo(
    () => weekTasks.filter((t) => t.planned_date !== null && weekDateSet.has(t.planned_date)),
    [weekTasks, weekDateSet],
  );
  const weekDoneCount = weekOnlyTasks.filter((t) => t.status === "done").length;
  const weekTotalCount = weekOnlyTasks.length;
  const weekPct = weekTotalCount > 0 ? Math.round((weekDoneCount / weekTotalCount) * 100) : 0;

  const waitingTasks = useMemo(
    () =>
      weekTasks.filter(
        (t) => (Boolean(t.waiting_for_person) || t.quadrant === "delegate") && (!hideDone || t.status !== "done"),
      ),
    [weekTasks, hideDone],
  );
  const allWaitingCount = useMemo(
    () =>
      weekTasks.filter((t) => Boolean(t.waiting_for_person) || t.quadrant === "delegate").length,
    [weekTasks],
  );

  const shiftWeek = (deltaDays: number) => {
    const [y, m, d] = selectedDate.split("-").map(Number);
    const nd = new Date(y || 2026, (m || 12) - 1, (d || 31) + deltaDays);
    void setSelectedDate(isoFromYmd(nd.getFullYear(), nd.getMonth(), nd.getDate()));
  };

  const openDayDetail = (iso: string) => {
    void setSelectedDate(iso).then(() => setActiveTab("daily"));
  };

  const toggleDone = (task: WorkItemDto) => {
    const next = task.status === "done" ? "todo" : "done";
    void manualUpdateTask(
      { id: task.id, status: next },
      next === "done" ? `Hoàn thành "${task.title}"` : `Đã mở lại "${task.title}"`,
    );
  };

  const handleMoveToColumn = (task: WorkItemDto, col: DayColumn) => {
    const sameCol = col.isUnscheduled
      ? task.planned_date === null
      : task.planned_date === col.targetDate;
    if (sameCol) return;

    const nextQuadrant = col.isUnscheduled
      ? "someday"
      : task.quadrant === "someday"
        ? "schedule"
        : undefined;

    void manualUpdateTask(
      {
        id: task.id,
        planned_date: col.targetDate,
        ...(nextQuadrant ? { quadrant: nextQuadrant } : {}),
      },
      `Đã dời "${task.title}" sang ${col.heading}`,
    );
  };

  // Keo tha Pointer Events 60fps de san tai giua cac ngay T2-CN (tranh chan HTML5 drag tren WebView2)
  const startPointerDrag = (task: WorkItemDto, e: React.PointerEvent<HTMLElement>) => {
    if (task.status === "done" || e.button !== 0) return;
    cleanupDragRef.current?.();

    const startX = e.clientX;
    const startY = e.clientY;
    let active = false;
    let lastKey: string | null = null;

    const findTargetKey = (cx: number, cy: number): string | null => {
      const root = boardRef.current;
      if (!root) return null;
      const boxes = root.querySelectorAll<HTMLElement>("[data-week-target]");
      for (const box of boxes) {
        const r = box.getBoundingClientRect();
        if (cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom) {
          return box.dataset.weekTarget ?? null;
        }
      }
      return null;
    };

    const finish = (commit: boolean) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onKey);
      cleanupDragRef.current = null;
      document.body.style.userSelect = "";
      setDragState(null);
      if (active) {
        justDraggedRef.current = true;
        window.setTimeout(() => {
          justDraggedRef.current = false;
        }, 160);
      }
      if (commit && active && lastKey) {
        const col = columns.find((c) => c.key === lastKey);
        if (col) handleMoveToColumn(task, col);
      }
    };

    const onMove = (ev: PointerEvent) => {
      if (!active && Math.hypot(ev.clientX - startX, ev.clientY - startY) >= 5) {
        active = true;
        document.body.style.userSelect = "none";
      }
      if (!active) return;
      lastKey = findTargetKey(ev.clientX, ev.clientY);
      setDragState({ task, x: ev.clientX, y: ev.clientY, active: true, hoverKey: lastKey });
    };

    const onUp = () => finish(true);
    const onCancel = () => finish(false);
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") finish(false);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onKey);
    cleanupDragRef.current = () => finish(false);
  };

  const handleQuickAdd = async (e: React.FormEvent, col: DayColumn) => {
    e.preventDefault();
    const text = addDraft.trim();
    if (!text) return;
    setAddDraft("");
    setAddingKey(null);
    await quickCapture(text, col.isUnscheduled ? "someday" : "schedule", col.targetDate);
  };

  const saveWaiting = (taskId: string) => {
    const clean = waitDraft.trim().replace(/^@/, "");
    setEditingWaitId(null);
    void manualUpdateTask(
      { id: taskId, waiting_for_person: clean || null, quadrant: clean ? "delegate" : "schedule" },
      clean ? `Đã gắn chờ phản hồi @${clean}` : "Đã xóa người chờ phản hồi",
    );
  };

  return (
    <div className="flex flex-col gap-3.5 pb-12">
      {/* Tuan C: 2 dao noi gon gang + Popover chon nhanh tuan trong thang */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div
          className="inline-flex flex-wrap items-center gap-0.5 rounded-2xl p-1 shadow-sm"
          style={{ backgroundColor: "var(--pf-card)", border: "1px solid var(--pf-border)" }}
        >
          <button
            type="button"
            onClick={() => shiftWeek(-7)}
            title="Tuần trước"
            aria-label="Tuần trước"
            className="grid h-8 w-8 cursor-pointer place-items-center rounded-xl text-sm font-bold hover:bg-black/5"
            style={{ color: "var(--pf-text)" }}
          >
            ‹
          </button>

          <div ref={weekPopRef} className="relative">
            <button
              type="button"
              onClick={() => setWeekPopOpen((v) => !v)}
              aria-expanded={weekPopOpen}
              className="pf-mono inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 text-xs font-bold transition-colors hover:bg-black/5"
              style={{
                backgroundColor: weekPopOpen ? "var(--pf-accent-soft)" : "transparent",
                color: weekPopOpen ? "var(--pf-accent)" : "var(--pf-text)",
              }}
            >
              <Calendar weight="BoldDuotone" size={14} color="var(--pf-accent)" />
              <span>Tuần {weekRangeLabel}</span>
              <span className="text-[10px] opacity-70">▾</span>
            </button>

            {weekPopOpen && (
              <div
                role="dialog"
                aria-label="Chọn tuần trong tháng"
                className="pf-popover-enter absolute left-0 top-[calc(100%+7px)] z-50 flex w-[252px] flex-col gap-1 rounded-2xl p-2 shadow-xl"
                style={{
                  backgroundColor: "var(--pf-card)",
                  border: "1px solid var(--pf-border)",
                }}
              >
                <div
                  className="mb-0.5 flex items-center justify-between px-1.5 pb-1 text-[10.5px] font-bold uppercase tracking-wide"
                  style={{ color: "var(--pf-muted)", borderBottom: "1px solid var(--pf-border)" }}
                >
                  <span>Các tuần trong tháng</span>
                  {!isCurrentWeek && (
                    <button
                      type="button"
                      onClick={() => {
                        setWeekPopOpen(false);
                        void setSelectedDate(todayIso);
                      }}
                      className="cursor-pointer normal-case tracking-normal"
                      style={{ color: "var(--pf-accent)" }}
                    >
                      Về tuần này
                    </button>
                  )}
                </div>
                {monthWeeks.map((w) => (
                  <button
                    key={w.mondayIso}
                    type="button"
                    onClick={() => {
                      setWeekPopOpen(false);
                      void setSelectedDate(w.mondayIso);
                    }}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold transition-colors hover:bg-black/5"
                    style={{
                      backgroundColor: w.isSelected ? "var(--pf-accent-soft)" : "var(--pf-sidebar)",
                      color: w.isSelected ? "var(--pf-accent)" : "var(--pf-text)",
                    }}
                  >
                    <span className="pf-mono font-bold">
                      {w.code} · {w.rangeLabel}
                    </span>
                    {w.isCurrent && (
                      <span
                        className="rounded-full px-1.5 py-0.5 text-[9.5px] font-bold leading-none"
                        style={{
                          backgroundColor: "var(--pf-card)",
                          color: "var(--pf-accent)",
                        }}
                      >
                        Tuần này
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => shiftWeek(7)}
            title="Tuần sau"
            aria-label="Tuần sau"
            className="grid h-8 w-8 cursor-pointer place-items-center rounded-xl text-sm font-bold hover:bg-black/5"
            style={{ color: "var(--pf-text)" }}
          >
            ›
          </button>

          {!isCurrentWeek && (
            <button
              type="button"
              onClick={() => void setSelectedDate(todayIso)}
              className="ml-0.5 cursor-pointer rounded-xl px-2.5 py-1.5 text-[11px] font-bold"
              style={{ backgroundColor: "var(--pf-accent-soft)", color: "var(--pf-accent)" }}
            >
              Tuần này
            </button>
          )}
        </div>

        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-2xl p-1 shadow-sm"
          style={{ backgroundColor: "var(--pf-card)", border: "1px solid var(--pf-border)" }}
        >
          <span
            className="pf-mono inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px] font-bold"
            style={{ color: "var(--pf-success)" }}
            title={`${weekDoneCount}/${weekTotalCount} việc đã hoàn thành trong tuần`}
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: "var(--pf-success)" }}
            />
            {weekPct}% · {weekDoneCount}/{weekTotalCount}
          </span>

          <button
            type="button"
            onClick={() => setHideDone((v) => !v)}
            className="cursor-pointer rounded-xl px-2.5 py-1.5 text-[11.2px] font-bold transition-colors hover:bg-black/5"
            style={{
              backgroundColor: hideDone ? "transparent" : "var(--pf-accent-soft)",
              color: hideDone ? "var(--pf-muted)" : "var(--pf-accent)",
            }}
          >
            {hideDone ? "Ẩn xong" : "Hiện xong"}
          </button>

          <div
            className="inline-flex rounded-xl p-0.5"
            style={{ backgroundColor: "var(--pf-sidebar)", border: "1px solid var(--pf-border)" }}
          >
            <button
              type="button"
              onClick={() => setWeeklyWaitingOnly(false)}
              className="cursor-pointer rounded-lg px-2.5 py-1 text-[11.2px] font-bold transition-colors"
              style={{
                backgroundColor: !weeklyWaitingOnly ? "var(--pf-card)" : "transparent",
                color: !weeklyWaitingOnly ? "var(--pf-accent)" : "var(--pf-muted)",
              }}
            >
              {tr(settings.language, "weekly.all")}
            </button>
            <button
              type="button"
              onClick={() => setWeeklyWaitingOnly(true)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11.2px] font-bold transition-colors"
              style={{
                backgroundColor: weeklyWaitingOnly ? "var(--pf-card)" : "transparent",
                color: weeklyWaitingOnly ? "var(--pf-accent)" : "var(--pf-muted)",
              }}
            >
              <UsersGroupRounded weight="BoldDuotone" size={13} color="currentColor" />
              Đang chờ ({allWaitingCount})
            </button>
          </div>
        </div>
      </div>

      {!weeklyWaitingOnly ? (
        <>
          <div ref={boardRef} className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            {columns.map((col) => {
              const allInCol = col.isUnscheduled
                ? weekTasks.filter((t) => t.planned_date === null || t.quadrant === "someday")
                : weekTasks.filter((t) => t.planned_date === col.targetDate && t.quadrant !== "someday");
              const openInCol = allInCol.filter((t) => t.status !== "done");
              const visibleItems = (hideDone ? openInCol : allInCol).sort((a, b) => {
                if ((a.status === "done") !== (b.status === "done")) {
                  return a.status === "done" ? 1 : -1;
                }
                if (a.is_mit !== b.is_mit) return a.is_mit ? -1 : 1;
                return a.priority.localeCompare(b.priority);
              });

              const loadMins = openInCol.reduce((s, t) => s + (t.estimate_minutes ?? 30), 0);
              const loadPct = Math.min(100, Math.round((loadMins / capacity) * 100));
              const isOver = !col.isUnscheduled && loadMins > capacity;
              const isBusy = !col.isUnscheduled && !isOver && loadPct >= 75;
              const barColor = isOver
                ? "var(--pf-danger)"
                : isBusy
                  ? "var(--pf-p2)"
                  : "var(--pf-success)";
              const isHover = dragState?.active === true && dragState.hoverKey === col.key;

              return (
                <div
                  key={col.key}
                  data-week-target={col.key}
                  className="pf-card flex min-h-[196px] min-w-0 flex-col gap-2 p-3 transition-all duration-150"
                  style={{
                    borderColor: isHover
                      ? "var(--pf-accent)"
                      : col.isToday
                        ? "color-mix(in srgb, var(--pf-accent) 65%, var(--pf-border))"
                        : undefined,
                    backgroundColor: isHover
                      ? "var(--pf-accent-soft)"
                      : col.isUnscheduled
                        ? "var(--pf-sidebar)"
                        : undefined,
                    outline: isHover ? "1.5px dashed var(--pf-accent)" : "none",
                  }}
                >
                  {/* Dau cot ngay */}
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      {col.isUnscheduled ? (
                        <span className="text-xs font-bold" style={{ color: "var(--pf-muted)" }}>
                          {col.heading}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openDayDetail(col.key)}
                          title={`Mở chi tiết ngày ${col.shortDate}`}
                          className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold hover:underline"
                          style={{ color: col.isToday ? "var(--pf-accent)" : "var(--pf-text)" }}
                        >
                          <span>{col.wd}</span>
                          <span className="pf-mono">{col.shortDate}</span>
                          {col.isToday && (
                            <span
                              className="rounded px-1.5 py-0.5 text-[9.5px] font-bold"
                              style={{
                                backgroundColor: "var(--pf-accent)",
                                color: "var(--pf-accent-fg)",
                              }}
                            >
                              Hôm nay
                            </span>
                          )}
                        </button>
                      )}
                      <span
                        className="pf-mono text-[10.5px] font-semibold"
                        style={{ color: isOver ? "var(--pf-danger)" : "var(--pf-muted)" }}
                      >
                        {openInCol.length > 0
                          ? col.isUnscheduled
                            ? `${openInCol.length} việc`
                            : `${openInCol.length} • ${formatDurationLabel(loadMins)}`
                          : "Trống"}
                      </span>
                    </div>
                    {!col.isUnscheduled && (
                      <div
                        className="h-[3px] overflow-hidden rounded-full"
                        style={{ backgroundColor: "var(--pf-sidebar)" }}
                      >
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${loadPct}%`, backgroundColor: barColor }}
                        />
                      </div>
                    )}
                  </div>

                  {/* Danh sach the rut gon */}
                  <div className="flex flex-1 flex-col gap-1.5">
                    {visibleItems.length > 0 ? (
                      visibleItems.map((t) => {
                        const isDone = t.status === "done";
                        const isSelfDragging =
                          dragState?.active === true && dragState.task.id === t.id;
                        return (
                          <div
                            key={t.id}
                            onPointerDown={(e) => {
                              if (isDone) return;
                              const tgt = e.target as HTMLElement | null;
                              if (tgt?.closest("button, input")) return;
                              startPointerDrag(t, e);
                            }}
                            className={`flex items-start gap-2 rounded-lg px-2 py-1.5 transition-all ${isDone ? "cursor-default" : "cursor-grab active:cursor-grabbing"}`}
                            style={{
                              opacity: isSelfDragging ? 0.35 : isDone ? 0.65 : 1,
                              backgroundColor: isDone
                                ? "color-mix(in srgb, var(--pf-success) 10%, var(--pf-card))"
                                : "var(--pf-bg)",
                              border: `1px solid ${
                                isSelfDragging
                                  ? "var(--pf-accent)"
                                  : isDone
                                    ? "color-mix(in srgb, var(--pf-success) 45%, transparent)"
                                    : "var(--pf-border)"
                              }`,
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => toggleDone(t)}
                              aria-label={isDone ? `Mở lại ${t.title}` : `Hoàn thành ${t.title}`}
                              className="mt-0.5 flex h-4 w-4 flex-none cursor-pointer items-center justify-center rounded-full border-[1.5px]"
                              style={{
                                borderColor: isDone ? "var(--pf-success)" : "var(--pf-muted)",
                                backgroundColor: isDone ? "var(--pf-success)" : "transparent",
                              }}
                            >
                              {isDone && <CheckCircle weight="BoldDuotone" size={11} color="#fff" />}
                            </button>

                            <div className="min-w-0 flex-1">
                              <button
                                type="button"
                                onClick={() => {
                                  if (justDraggedRef.current || col.isUnscheduled) return;
                                  openDayDetail(col.key);
                                }}
                                className="line-clamp-2 w-full cursor-pointer text-left text-[12px] font-semibold leading-snug"
                                style={{
                                  textDecoration: isDone ? "line-through" : "none",
                                  color: isDone ? "var(--pf-muted)" : "var(--pf-text)",
                                }}
                              >
                                {t.title}
                              </button>
                              <div
                                className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px]"
                                style={{ color: "var(--pf-muted)" }}
                              >
                                <span
                                  className="h-1.5 w-1.5 rounded-full"
                                  style={{ backgroundColor: priorityColor(t.priority) }}
                                  title={`Ưu tiên ${t.priority}`}
                                />
                                {t.is_mit && (
                                  <span className="font-bold" style={{ color: "var(--pf-accent)" }}>
                                    MIT
                                  </span>
                                )}
                                <span className="pf-mono">
                                  {formatDurationLabel(t.estimate_minutes)}
                                </span>
                                {t.timebox_start_min !== null && (
                                  <span className="pf-mono">
                                    • {formatMinsToHHMM(t.timebox_start_min)}
                                  </span>
                                )}
                                {t.waiting_for_person && (
                                  <span className="font-semibold" style={{ color: "#4f93d2" }}>
                                    @{t.waiting_for_person}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div
                        className="flex flex-1 items-center justify-center rounded-lg border border-dashed py-4 text-[11px]"
                        style={{
                          borderColor: isHover ? "var(--pf-accent)" : "var(--pf-border)",
                          color: isHover ? "var(--pf-accent)" : "var(--pf-muted)",
                        }}
                      >
                        {isHover
                          ? `Thả vào ${col.heading}`
                          : allInCol.length > 0 && hideDone
                            ? "Đã hoàn thành hết"
                            : "Không có việc"}
                      </div>
                    )}
                  </div>

                  {/* Them nhanh inline */}
                  {addingKey === col.key ? (
                    <form
                      onSubmit={(e) => void handleQuickAdd(e, col)}
                      className="flex items-center gap-1"
                    >
                      <input
                        autoFocus
                        value={addDraft}
                        onChange={(e) => setAddDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") {
                            setAddingKey(null);
                            setAddDraft("");
                          }
                        }}
                        placeholder="Tên việc (Enter)..."
                        className="min-w-0 flex-1 rounded-lg px-2 py-1 text-[11.5px] outline-none"
                        style={{
                          backgroundColor: "var(--pf-card)",
                          border: "1px solid var(--pf-accent)",
                        }}
                      />
                      <button
                        type="submit"
                        className="cursor-pointer rounded-lg px-2 py-1 text-[11px] font-bold"
                        style={{
                          backgroundColor: "var(--pf-accent)",
                          color: "var(--pf-accent-fg)",
                        }}
                      >
                        Thêm
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setAddingKey(col.key);
                        setAddDraft("");
                      }}
                      className="w-full cursor-pointer rounded-lg py-1 text-left text-[11px] font-semibold opacity-65 hover:bg-black/5 hover:opacity-100"
                      style={{ color: "var(--pf-muted)" }}
                    >
                      + Thêm việc
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </>
      ) : (
        /* Che do loc gon cac viec dang cho phan hoi */
        <div className="pf-card flex flex-col gap-2.5 p-4">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-bold">
              <UsersGroupRounded weight="BoldDuotone" size={16} color="#4f93d2" />
              Đang chờ phản hồi ({waitingTasks.length})
            </span>
          </div>
          {waitingTasks.length === 0 ? (
            <div className="py-8 text-center text-xs" style={{ color: "var(--pf-muted)" }}>
              Không có công việc nào đang chờ người khác.
            </div>
          ) : (
            waitingTasks.map((t) => {
              const isDone = t.status === "done";
              return (
                <div
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-xs"
                  style={{
                    backgroundColor: "var(--pf-bg)",
                    border: "1px solid var(--pf-border)",
                    opacity: isDone ? 0.65 : 1,
                  }}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => toggleDone(t)}
                      className="flex h-4 w-4 flex-none cursor-pointer items-center justify-center rounded-full border-[1.5px]"
                      style={{
                        borderColor: isDone ? "var(--pf-success)" : "var(--pf-muted)",
                        backgroundColor: isDone ? "var(--pf-success)" : "transparent",
                      }}
                    >
                      {isDone && <CheckCircle weight="BoldDuotone" size={11} color="#fff" />}
                    </button>
                    <div className="min-w-0">
                      <div
                        className="truncate font-semibold"
                        style={{ textDecoration: isDone ? "line-through" : "none" }}
                      >
                        {t.title}
                      </div>
                      <div className="pf-mono text-[10.5px]" style={{ color: "var(--pf-muted)" }}>
                        {t.planned_date ?? "Chưa xếp ngày"} • {formatDurationLabel(t.estimate_minutes)}
                      </div>
                    </div>
                  </div>

                  {editingWaitId === t.id ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        saveWaiting(t.id);
                      }}
                      className="flex items-center gap-1.5"
                    >
                      <input
                        autoFocus
                        value={waitDraft}
                        onChange={(e) => setWaitDraft(e.target.value)}
                        placeholder="Tên người đang chờ..."
                        className="rounded-lg px-2 py-1 text-xs outline-none"
                        style={{
                          backgroundColor: "var(--pf-card)",
                          border: "1px solid var(--pf-p3)",
                        }}
                      />
                      <button
                        type="submit"
                        className="cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold text-white"
                        style={{ backgroundColor: "var(--pf-p3)" }}
                      >
                        Lưu
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingWaitId(t.id);
                        setWaitDraft(t.waiting_for_person ?? "");
                      }}
                      className="cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold"
                      style={{ backgroundColor: "rgba(79,147,210,0.16)", color: "#4f93d2" }}
                    >
                      {t.waiting_for_person
                        ? `@${t.waiting_for_person} • Chờ ${t.waiting_days ?? 0} ngày`
                        : "+ Gắn @Người"}
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* The noi bam con tro khi keo tha sang ngay khac */}
      {dragState?.active && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed left-0 top-0 z-[9999] flex max-w-[240px] items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold shadow-2xl"
          style={{
            transform: `translate3d(${dragState.x + 12}px, ${dragState.y - 18}px, 0) rotate(-1deg)`,
            backgroundColor: "var(--pf-card)",
            border: "1.5px solid var(--pf-accent)",
            color: "var(--pf-text)",
          }}
        >
          <ClockCircle weight="BoldDuotone" size={13} color="var(--pf-accent)" />
          <span className="truncate">{dragState.task.title}</span>
        </div>
      )}
    </div>
  );
}
