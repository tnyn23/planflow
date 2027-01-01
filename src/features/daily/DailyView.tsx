// Man hinh Ke hoach Ngay (N1): Dai tuan truot lo xo manh + Lucian #431 + Loc 5 nhom + Truc gio Timebox Pointer Drag-Drop 60fps
import { useEffect, useMemo, useRef, useState } from "react";

import {
  Calendar,
  CheckCircle,
  ClockCircle,
  DangerTriangle,
  MagicStick3,
  Restart,
  SliderVertical,
  Sun2,
} from "../../components/icons/SolarIcons";
import { SpringDatePicker } from "../../components/lucian/SpringDatePicker";
import { MessageBoxInput } from "../../components/uiverse/MessageBoxInput";
import { findTimeboxConflict, inferTimeboxStartFromText } from "../../lib/dateParser";
import { formatViDate, isoFromYmd, TASK_CATEGORIES } from "../../lib/helpers";
import type { WorkItemDto } from "../../lib/ipc";
import {
  buildTimeboxSlots,
  detectTimeboxOverlaps,
  formatDurationLabel,
  formatMinsToHHMM,
  normalizeTimeboxPrefs,
  parseHHMMToMins,
  planExplicitTimebox,
  TIMEBOX_PRESETS,
  TimeboxPrefs,
} from "../../lib/timebox";
import { formatLocalIsoDate, usePlanFlowStore } from "../../store/usePlanFlowStore";
import { TaskCard } from "./TaskCard";

const START_HOURS = Array.from({ length: 23 }, (_, i) => i);
const END_HOURS = Array.from({ length: 24 }, (_, i) => i + 1);

interface PointerDragState {
  task: WorkItemDto;
  startX: number;
  startY: number;
  x: number;
  y: number;
  active: boolean;
  hoverSlotMins: number | null;
}

export function DailyView() {
  const {
    selectedDate,
    dayTasks,
    weekTasks,
    yesterdayUnfinished,
    settings,
    extras,
    dailyCatFilter,
    setSelectedDate,
    setDailyCatFilter,
    quickCapture,
    manualUpdateTask,
    mutateExtras,
    rolloverYesterday,
    setPomoTaskTitle,
    pushToast,
  } = usePlanFlowStore();

  const [quickInput, setQuickInput] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [showTimeboxSettings, setShowTimeboxSettings] = useState(false);
  const [dragState, setDragState] = useState<PointerDragState | null>(null);
  const [pickSlotMins, setPickSlotMins] = useState<number | null>(null);
  const [editTimeTaskId, setEditTimeTaskId] = useState<string | null>(null);
  const [editTimeValue, setEditTimeValue] = useState("09:00");
  const timeboxRef = useRef<HTMLDivElement | null>(null);
  const timeboxListRef = useRef<HTMLDivElement | null>(null);
  const justDraggedRef = useRef(false);
  const cleanupDragRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cleanupDragRef.current?.();
      document.body.style.userSelect = "";
    };
  }, []);

  useEffect(() => {
    if (pickSlotMins === null && editTimeTaskId === null) return;
    const onDocClick = (e: MouseEvent) => {
      if (timeboxRef.current && !timeboxRef.current.contains(e.target as Node)) {
        setPickSlotMins(null);
        setEditTimeTaskId(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPickSlotMins(null);
        setEditTimeTaskId(null);
      }
    };
    document.addEventListener("click", onDocClick);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onDocClick);
      window.removeEventListener("keydown", onKey);
    };
  }, [pickSlotMins, editTimeTaskId]);

  const timeboxPrefs = useMemo(
    () => normalizeTimeboxPrefs(extras.timeboxPrefs),
    [extras.timeboxPrefs],
  );

  const updateTimeboxPrefs = (patch: Partial<TimeboxPrefs>) => {
    mutateExtras((p) => ({
      ...p,
      timeboxPrefs: normalizeTimeboxPrefs({
        ...normalizeTimeboxPrefs(p.timeboxPrefs),
        ...patch,
      }),
    }));
  };

  const timeboxSlots = useMemo(
    () => buildTimeboxSlots(timeboxPrefs, dayTasks),
    [timeboxPrefs, dayTasks],
  );

  const overlaps = useMemo(
    () => detectTimeboxOverlaps(dayTasks.filter((t) => t.status !== "done")),
    [dayTasks],
  );
  const overlapCount = Object.keys(overlaps).length;

  const unboxedTasks = useMemo(
    () => dayTasks.filter((t) => t.timebox_start_min === null && t.status !== "done"),
    [dayTasks],
  );

  const explicitUnboxed = useMemo(
    () => planExplicitTimebox(dayTasks, inferTimeboxStartFromText),
    [dayTasks],
  );

  const todayIso = formatLocalIsoDate(new Date());

  const strip = useMemo(() => {
    const [sy, sm, sd] = selectedDate.split("-").map(Number);
    const selDt = new Date(sy || 2026, (sm || 12) - 1, sd || 30);
    const monOff = (selDt.getDay() + 6) % 7;
    const wdNames = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
    return Array.from({ length: 7 }, (_, i) => {
      const dt = new Date(selDt.getFullYear(), selDt.getMonth(), selDt.getDate() - monOff + i);
      return {
        iso: isoFromYmd(dt.getFullYear(), dt.getMonth(), dt.getDate()),
        wd: wdNames[i],
        d: dt.getDate(),
      };
    });
  }, [selectedDate]);

  const activeStripIdx = Math.max(
    0,
    strip.findIndex((c) => c.iso === selectedDate),
  );

  const filteredTasks = useMemo(() => {
    if (dailyCatFilter === "all") return dayTasks;
    if (dailyCatFilter === "mit") return dayTasks.filter((t) => t.is_mit);
    return dayTasks.filter((t) => t.category === dailyCatFilter);
  }, [dayTasks, dailyCatFilter]);

  const totalMins = dayTasks.reduce((s, t) => s + (t.estimate_minutes ?? 30), 0);
  const capacity = settings.daily_capacity_minutes;
  const pct = Math.min(100, Math.round((totalMins / capacity) * 100));
  const overloaded = totalMins > capacity;

  const shiftWeek = (deltaDays: number) => {
    const [y, m, d] = selectedDate.split("-").map(Number);
    const nd = new Date(y || 2026, (m || 12) - 1, (d || 30) + deltaDays);
    void setSelectedDate(isoFromYmd(nd.getFullYear(), nd.getMonth(), nd.getDate()));
  };

  const cutAllP4 = async () => {
    const p4s = dayTasks.filter((t) => t.priority === "P4");
    for (const t of p4s) {
      await manualUpdateTask({ id: t.id, quadrant: "someday", planned_date: null });
    }
    pushToast(`Đã dời ${p4s.length} việc P4 sang Để sau (#someday)`);
  };

  // Keo tha / doi cho (Swap) giua cac khung gio Timebox (khoa viec da xong, chay tuan tu tranh race state)
  const handlePlaceOrSwap = async (draggedId: string, targetSlotMins: number) => {
    const dragged = dayTasks.find((t) => t.id === draggedId);
    if (!dragged || dragged.status === "done") return;
    const clampedTarget = Math.max(0, Math.min(1425, targetSlotMins));
    const oldStart = dragged.timebox_start_min;
    if (oldStart === clampedTarget) return;

    const occupant = dayTasks.find(
      (t) => t.id !== dragged.id && t.timebox_start_min === clampedTarget,
    );
    const targetLabel = formatMinsToHHMM(clampedTarget);

    if (occupant && occupant.status === "done") {
      pushToast(`Khung ${targetLabel} đã hoàn thành — hãy thả vào khung giờ khác`);
      return;
    }

    if (occupant && oldStart !== null) {
      await manualUpdateTask({ id: dragged.id, timebox_start_min: clampedTarget });
      await manualUpdateTask({ id: occupant.id, timebox_start_min: oldStart });
      pushToast(`Đã đổi chỗ ${formatMinsToHHMM(oldStart)} ↔ ${targetLabel}`);
      return;
    }

    if (occupant && oldStart === null) {
      const shifted = Math.min(1425, clampedTarget + Math.max(15, dragged.estimate_minutes ?? 30));
      const shiftConflict = findTimeboxConflict(
        dayTasks.filter((t) => t.id !== dragged.id && t.id !== occupant.id),
        selectedDate,
        shifted,
        Math.max(15, occupant.estimate_minutes ?? 30),
        occupant.id,
      );
      if (shiftConflict) {
        pushToast(
          `Không thể xếp vào ${targetLabel} vì dời "${occupant.title}" sẽ trùng "${shiftConflict.title}"`,
        );
        return;
      }
      await manualUpdateTask({ id: dragged.id, timebox_start_min: clampedTarget });
      await manualUpdateTask({ id: occupant.id, timebox_start_min: shifted });
      pushToast(
        `Đã xếp "${dragged.title}" vào ${targetLabel} và dời "${occupant.title}" xuống ${formatMinsToHHMM(shifted)}`,
      );
      return;
    }

    const conflict = findTimeboxConflict(
      dayTasks,
      selectedDate,
      clampedTarget,
      Math.max(15, dragged.estimate_minutes ?? 30),
      dragged.id,
    );
    if (conflict) {
      pushToast(
        `Không thể xếp vào ${targetLabel} vì trùng khung giờ với "${conflict.title}"`,
      );
      return;
    }
    await manualUpdateTask(
      { id: dragged.id, timebox_start_min: clampedTarget },
      oldStart !== null
        ? `Đã dời "${dragged.title}" sang ${targetLabel}`
        : `Đã xếp "${dragged.title}" vào ${targetLabel}`,
    );
  };

  // Keo tha bang Pointer Events muot 60fps (khong bi WebView2 + Tauri dragDropEnabled chan)
  const startPointerDrag = (task: WorkItemDto, e: React.PointerEvent<HTMLElement>) => {
    if (task.status === "done" || e.button !== 0) return;
    cleanupDragRef.current?.();

    const startX = e.clientX;
    const startY = e.clientY;
    let active = false;
    let lastHover: number | null = null;

    const findHoverSlot = (cx: number, cy: number): number | null => {
      const listEl = timeboxListRef.current;
      if (!listEl) return null;
      const listRect = listEl.getBoundingClientRect();
      // Tu cuon muot khi con tro sat mep tren/duoi cua danh sach Truc gio
      if (cx >= listRect.left - 24 && cx <= listRect.right + 24) {
        if (cy < listRect.top + 36 && cy >= listRect.top - 24) {
          listEl.scrollTop -= 12;
        } else if (cy > listRect.bottom - 36 && cy <= listRect.bottom + 24) {
          listEl.scrollTop += 12;
        }
      }
      const rows = listEl.querySelectorAll<HTMLElement>("[data-timebox-slot]");
      for (const row of rows) {
        const r = row.getBoundingClientRect();
        if (cy >= r.top && cy <= r.bottom && cx >= r.left - 18 && cx <= r.right + 18) {
          const val = Number(row.dataset.timeboxSlot);
          if (Number.isFinite(val)) return val;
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
      if (commit && active && lastHover !== null) {
        void handlePlaceOrSwap(task.id, lastHover);
      }
    };

    const onMove = (ev: PointerEvent) => {
      if (!active && Math.hypot(ev.clientX - startX, ev.clientY - startY) >= 5) {
        active = true;
        document.body.style.userSelect = "none";
      }
      if (!active) return;
      lastHover = findHoverSlot(ev.clientX, ev.clientY);
      setDragState({
        task,
        startX,
        startY,
        x: ev.clientX,
        y: ev.clientY,
        active: true,
        hoverSlotMins: lastHover,
      });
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

  const handlePlaceExplicitTasks = async () => {
    if (explicitUnboxed.length === 0) {
      pushToast(
        "Không có việc nào ghi sẵn giờ chưa lên trục giờ — các việc chưa có giờ bạn kéo thả xếp tay nhé",
      );
      return;
    }
    const placed = explicitUnboxed.filter((p) => !p.hasConflict);
    const blocked = explicitUnboxed.filter((p) => p.hasConflict);
    for (const p of placed) {
      await manualUpdateTask({ id: p.id, timebox_start_min: p.startMin });
    }
    if (placed.length === 0) {
      pushToast(
        `Không thể chèn ${blocked.length} việc vì đều trùng khung giờ đang bận — hãy kéo thả sang giờ trống`,
      );
    } else if (blocked.length > 0) {
      pushToast(
        `Đã chèn ${placed.length} việc đúng giờ • Bỏ qua ${blocked.length} việc bị trùng khung giờ (giữ ở Chưa xếp giờ)`,
      );
    } else {
      pushToast(`Đã chèn ${placed.length} việc vào đúng mốc giờ đã ghi`);
    }
  };

  const saveExactTime = (taskId: string, hhmm: string) => {
    const mins = parseHHMMToMins(hhmm);
    if (mins === null) {
      pushToast("Giờ không hợp lệ (định dạng HH:MM)");
      return;
    }
    const targetTask = dayTasks.find((t) => t.id === taskId);
    const conflict = findTimeboxConflict(
      dayTasks,
      selectedDate,
      mins,
      Math.max(15, targetTask?.estimate_minutes ?? 30),
      taskId,
    );
    if (conflict) {
      pushToast(
        `Không thể đặt ${formatMinsToHHMM(mins)} vì trùng khung giờ với "${conflict.title}"`,
      );
      return;
    }
    setEditTimeTaskId(null);
    void manualUpdateTask(
      { id: taskId, timebox_start_min: mins },
      `Đã đổi giờ sang ${formatMinsToHHMM(mins)}`,
    );
  };

  return (
    <div className="flex flex-col gap-3.5">
      {overloaded && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold"
          style={{
            backgroundColor: "color-mix(in srgb, var(--pf-danger) 14%, var(--pf-card))",
            border: "1.5px solid var(--pf-danger)",
            color: "var(--pf-danger)",
          }}
        >
          <span className="flex items-center gap-2">
            <DangerTriangle weight="BoldDuotone" size={16} color="currentColor" />
            Quá tải {totalMins - capacity}m ({totalMins}/{capacity}m) — nên dời bớt việc P4!
          </span>
          <button
            type="button"
            onClick={() => void cutAllP4()}
            className="cursor-pointer rounded-lg px-3 py-1 text-[11.5px] font-bold text-white"
            style={{ backgroundColor: "var(--pf-danger)" }}
          >
            Cắt nhanh việc P4
          </button>
        </div>
      )}

      {yesterdayUnfinished > 0 && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold"
          style={{
            backgroundColor: "var(--pf-accent-soft)",
            border: "1px solid var(--pf-accent)",
          }}
        >
          <span className="flex items-center gap-2">
            <Restart weight="BoldDuotone" size={15} color="var(--pf-accent)" />
            Còn {yesterdayUnfinished} việc chưa hoàn thành từ các ngày trước.
          </span>
          <button
            type="button"
            onClick={() => void rolloverYesterday()}
            className="cursor-pointer rounded-lg px-3 py-1 text-[11.5px] font-bold"
            style={{ backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }}
          >
            Dời sang hôm nay
          </button>
        </div>
      )}

      {/* Dai chon ngay 7 ngay manh + vien thuoc truot lo xo + 1 nut mo Lich #431 */}
      <div className="pf-card relative flex flex-wrap items-center justify-between gap-2 px-3 py-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => shiftWeek(-7)}
            title="Tuần trước"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-sm font-bold"
            style={{ color: "var(--pf-muted)" }}
          >
            ‹
          </button>

          <div className="pf-week-strip">
            <span
              className="pf-week-pill"
              aria-hidden="true"
              style={{ "--wx": `${activeStripIdx * 41}px` } as React.CSSProperties}
            />
            {strip.map((c) => {
              const isSel = c.iso === selectedDate;
              const hasWork = weekTasks.some((t) => t.planned_date === c.iso && t.status !== "done");
              return (
                <button
                  key={c.iso}
                  type="button"
                  onClick={() => void setSelectedDate(c.iso)}
                  className="relative z-10 flex h-[38px] w-[38px] cursor-pointer flex-col items-center justify-center rounded-[9px] transition-colors"
                  style={{ color: isSel ? "var(--pf-accent-fg)" : "var(--pf-text)" }}
                >
                  <span className="text-[9px] font-bold leading-none opacity-75">{c.wd}</span>
                  <span className="pf-mono text-[12.5px] font-bold leading-tight">{c.d}</span>
                  {hasWork && (
                    <span
                      className="absolute bottom-[2px] h-[3.5px] w-[3.5px] rounded-full"
                      style={{
                        backgroundColor: isSel ? "var(--pf-accent-fg)" : "var(--pf-accent)",
                      }}
                    />
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => shiftWeek(7)}
            title="Tuần sau"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-sm font-bold"
            style={{ color: "var(--pf-muted)" }}
          >
            ›
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {selectedDate !== todayIso ? (
            <button
              type="button"
              onClick={() => void setSelectedDate(todayIso)}
              className="cursor-pointer rounded-lg px-2.5 py-1 text-xs font-bold"
              style={{ backgroundColor: "var(--pf-accent-soft)", color: "var(--pf-accent)" }}
            >
              Về hôm nay
            </button>
          ) : (
            <span
              className="rounded-lg px-2.5 py-1 text-[11px] font-bold"
              style={{ backgroundColor: "var(--pf-accent-soft)", color: "var(--pf-accent)" }}
            >
              Hôm nay
            </span>
          )}

          <button
            type="button"
            onClick={() => setPickerOpen((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold"
            style={{ backgroundColor: "var(--pf-card)", border: "1.5px solid var(--pf-border)" }}
          >
            <Calendar weight="BoldDuotone" size={14} color="#d98a3c" />
            <span className="pf-mono">{formatViDate(selectedDate)}</span>
            <span className="text-[9px] opacity-65">▾</span>
          </button>
        </div>

        {pickerOpen && (
          <div className="absolute right-3 top-14 z-40">
            <SpringDatePicker
              value={selectedDate}
              lang={settings.language}
              onChange={(iso) => {
                setPickerOpen(false);
                void setSelectedDate(iso);
              }}
            />
          </div>
        )}
      </div>

      {/* Thanh dung luong ngay W3 */}
      <div className="pf-card px-4 py-3">
        <div className="mb-1.5 flex items-center justify-between text-xs font-bold">
          <span className="flex items-center gap-1.5">
            <Sun2 weight="BoldDuotone" size={16} color="#e09f3e" />
            Dung lượng tải ngày
          </span>
          <span
            className="pf-mono"
            style={{ color: overloaded ? "var(--pf-danger)" : "var(--pf-text)" }}
          >
            {totalMins} / {capacity}m ({pct}%)
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full" style={{ backgroundColor: "var(--pf-sidebar)" }}>
          <div
            className="h-full transition-all"
            style={{
              width: `${pct}%`,
              backgroundColor: overloaded ? "var(--pf-danger)" : "var(--pf-accent)",
            }}
          />
        </div>
      </div>

      {/* O nhap nhanh tu do (Kieu A AI tu phan loai) */}
      <MessageBoxInput
        value={quickInput}
        onChange={setQuickInput}
        placeholder={
          settings.language === "en"
            ? "Quick add: 'Submit thesis chapter 2 ~90m !P1', 'Run 30m'... (Enter)"
            : "Gõ tự do: 'Viết Chương 2 đồ án !P1 ~90m', 'Đóng tiền trọ', 'Chạy bộ 30 phút'... (Enter)"
        }
        tooltipText={settings.language === "en" ? "Insert sample" : "Chèn câu mẫu"}
        onSubmit={(val) => {
          void quickCapture(val);
          setQuickInput("");
        }}
      />

      {/* 1 hang chip loc 5 nhom + MIT */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { id: "all", label: "Tất cả", dot: null, count: dayTasks.length },
            { id: "mit", label: "Trọng tâm (MIT)", dot: "#c96442", count: dayTasks.filter((t) => t.is_mit).length },
            ...TASK_CATEGORIES.map((c) => ({
              id: c.id,
              label: c.label,
              dot: c.color,
              count: dayTasks.filter((t) => t.category === c.id).length,
            })),
          ] as const
        ).map((cf) => {
          const active = dailyCatFilter === cf.id;
          return (
            <button
              key={cf.id}
              type="button"
              onClick={() => setDailyCatFilter(cf.id)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-bold"
              style={
                active
                  ? { backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }
                  : { backgroundColor: "var(--pf-card)", border: "1px solid var(--pf-border)" }
              }
            >
              {cf.dot && (
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: active ? "#fff" : cf.dot }}
                />
              )}
              <span>{cf.label}</span>
              <span className="pf-mono text-[10.5px] opacity-75">{cf.count}</span>
            </button>
          );
        })}
      </div>

      {/* Danh sach cong viec + Truc gio Timebox linh hoat */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-3 lg:col-span-7">
          {filteredTasks.length > 0 ? (() => {
            const unscheduledFiltered = filteredTasks.filter(
              (t) => t.timebox_start_min === null && t.status !== "done",
            );
            const scheduledOrDoneFiltered = filteredTasks.filter(
              (t) => t.timebox_start_min !== null || t.status === "done",
            );
            return (
              <>
                {unscheduledFiltered.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                      <span
                        className="text-[11.5px] font-bold"
                        style={{ color: "var(--pf-muted)" }}
                      >
                        Chưa xếp giờ · Kéo thả xếp tay ({unscheduledFiltered.length})
                      </span>
                      {explicitUnboxed.length > 0 && (
                        <button
                          type="button"
                          onClick={() => void handlePlaceExplicitTasks()}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-bold"
                          style={{
                            backgroundColor: "var(--pf-accent-soft)",
                            color: "var(--pf-accent)",
                          }}
                        >
                          <ClockCircle weight="BoldDuotone" size={12} color="currentColor" />
                          Chèn {explicitUnboxed.length} việc có giờ
                        </button>
                      )}
                    </div>
                    {unscheduledFiltered.map((t) => (
                      <TaskCard
                        key={t.id}
                        task={t}
                        isDragging={dragState?.active === true && dragState.task.id === t.id}
                        onPointerDragStart={startPointerDrag}
                      />
                    ))}
                  </div>
                )}

                {scheduledOrDoneFiltered.length > 0 && (
                  <div className="flex flex-col gap-2">
                    {unscheduledFiltered.length > 0 && (
                      <div
                        className="px-1 pt-1 text-[11.5px] font-bold"
                        style={{ color: "var(--pf-muted)" }}
                      >
                        Đã có giờ trên Trục giờ / Hoàn thành ({scheduledOrDoneFiltered.length})
                      </div>
                    )}
                    {scheduledOrDoneFiltered.map((t) => (
                      <TaskCard
                        key={t.id}
                        task={t}
                        isDragging={dragState?.active === true && dragState.task.id === t.id}
                        onPointerDragStart={startPointerDrag}
                      />
                    ))}
                  </div>
                )}
              </>
            );
          })() : (
            <div className="pf-card py-10 text-center text-xs" style={{ color: "var(--pf-muted)" }}>
              Chưa có công việc nào khớp bộ lọc cho ngày này.
            </div>
          )}
        </div>

        <div ref={timeboxRef} className="pf-card min-w-0 p-4 lg:col-span-5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-sm font-bold">
              <ClockCircle weight="BoldDuotone" size={16} color="#e09f3e" />
              Trục giờ ({formatMinsToHHMM(timeboxPrefs.startHour * 60)}–
              {formatMinsToHHMM(timeboxPrefs.endHour * 60)})
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => void handlePlaceExplicitTasks()}
                title="Chỉ chèn các việc có ghi rõ giờ trong tiêu đề vào đúng mốc giờ (việc chưa có giờ giữ lại để kéo thả xếp tay)"
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold"
                style={{ backgroundColor: "var(--pf-accent-soft)", color: "var(--pf-accent)" }}
              >
                <MagicStick3 weight="BoldDuotone" size={12} color="currentColor" />
                Xếp việc có giờ
                {explicitUnboxed.length > 0 && (
                  <span className="pf-mono rounded px-1 text-[10px]" style={{ backgroundColor: "var(--pf-card)" }}>
                    {explicitUnboxed.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowTimeboxSettings((v) => !v)}
                title="Tùy chỉnh khung giờ hoạt động & bước chia"
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold"
                style={{
                  backgroundColor: showTimeboxSettings
                    ? "var(--pf-accent)"
                    : "var(--pf-sidebar)",
                  color: showTimeboxSettings ? "var(--pf-accent-fg)" : "var(--pf-text)",
                }}
              >
                <SliderVertical weight="BoldDuotone" size={12} color="currentColor" />
                Giờ
              </button>
            </div>
          </div>

          {showTimeboxSettings && (
            <div
              className="mb-3 flex flex-col gap-2 rounded-xl p-2.5 text-[11px]"
              style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
            >
              <div className="flex flex-wrap gap-1">
                {TIMEBOX_PRESETS.map((pr) => {
                  const active =
                    timeboxPrefs.startHour === pr.prefs.startHour &&
                    timeboxPrefs.endHour === pr.prefs.endHour;
                  return (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() => updateTimeboxPrefs(pr.prefs)}
                      className="cursor-pointer rounded-lg px-2 py-1 font-bold"
                      style={{
                        backgroundColor: active ? "var(--pf-accent)" : "var(--pf-card)",
                        color: active ? "var(--pf-accent-fg)" : "var(--pf-text)",
                        border: `1px solid ${active ? "var(--pf-accent)" : "var(--pf-border)"}`,
                      }}
                    >
                      {pr.label} ({formatMinsToHHMM(pr.prefs.startHour * 60)}–
                      {formatMinsToHHMM(pr.prefs.endHour * 60)})
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-1 font-semibold">
                  <span style={{ color: "var(--pf-muted)" }}>Từ</span>
                  <select
                    value={timeboxPrefs.startHour}
                    onChange={(e) => {
                      const startHour = Number(e.target.value);
                      updateTimeboxPrefs({
                        startHour,
                        endHour: Math.max(startHour + 1, timeboxPrefs.endHour),
                      });
                    }}
                    className="pf-mono cursor-pointer rounded-md px-1.5 py-0.5 font-bold outline-none"
                    style={{
                      backgroundColor: "var(--pf-card)",
                      border: "1px solid var(--pf-border)",
                    }}
                  >
                    {START_HOURS.map((h) => (
                      <option key={h} value={h}>
                        {formatMinsToHHMM(h * 60)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-1 font-semibold">
                  <span style={{ color: "var(--pf-muted)" }}>đến</span>
                  <select
                    value={timeboxPrefs.endHour}
                    onChange={(e) => updateTimeboxPrefs({ endHour: Number(e.target.value) })}
                    className="pf-mono cursor-pointer rounded-md px-1.5 py-0.5 font-bold outline-none"
                    style={{
                      backgroundColor: "var(--pf-card)",
                      border: "1px solid var(--pf-border)",
                    }}
                  >
                    {END_HOURS.filter((h) => h > timeboxPrefs.startHour).map((h) => (
                      <option key={h} value={h}>
                        {formatMinsToHHMM(h * 60)}
                      </option>
                    ))}
                  </select>
                </label>
                <div
                  className="ml-auto inline-flex rounded-md p-0.5"
                  style={{
                    backgroundColor: "var(--pf-sidebar)",
                    border: "1px solid var(--pf-border)",
                  }}
                >
                  {([60, 30] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => updateTimeboxPrefs({ stepMins: st })}
                      className="pf-mono cursor-pointer rounded px-1.5 py-0.5 text-[10.5px] font-bold"
                      style={{
                        backgroundColor:
                          timeboxPrefs.stepMins === st ? "var(--pf-card)" : "transparent",
                        color:
                          timeboxPrefs.stepMins === st ? "var(--pf-accent)" : "var(--pf-muted)",
                      }}
                    >
                      {st}p
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <p className="mb-2 mt-0 text-[10.5px]" style={{ color: "var(--pf-muted)" }}>
            Nắm kéo thả tự do để xếp hoặc <b>đổi chỗ</b> • Việc đã xong tự khóa màu xanh
          </p>

          {overlapCount > 0 && (
            <div
              className="mb-2 flex items-start gap-1.5 rounded-lg px-2.5 py-2 text-[11px] font-semibold"
              style={{
                backgroundColor: "color-mix(in srgb, var(--pf-danger) 12%, var(--pf-card))",
                border: "1px solid color-mix(in srgb, var(--pf-danger) 42%, var(--pf-border))",
                color: "var(--pf-danger)",
              }}
            >
              <DangerTriangle weight="BoldDuotone" size={14} color="currentColor" className="mt-0.5 flex-none" />
              <span>
                Có <b>{overlapCount}</b> việc đang bị trùng giờ — bấm <b>Dời →</b> hoặc kéo thả sang giờ trống.
              </span>
            </div>
          )}

          <div
            ref={timeboxListRef}
            className="flex max-h-[560px] min-w-0 flex-col overflow-y-auto pr-0.5"
          >
            {timeboxSlots.map((slot) => {
              const hits = dayTasks.filter((t) => t.timebox_start_min === slot.mins);
              const isDropActive = dragState?.active === true && dragState.hoverSlotMins === slot.mins;
              const slotHasDone = hits.some((h) => h.status === "done");
              const dropBlocked = isDropActive && slotHasDone;
              const dropHint =
                dragState?.active && isDropActive
                  ? dropBlocked
                    ? "Đã hoàn thành — không đổi chỗ"
                    : hits.length > 0
                      ? dragState.task.timebox_start_min !== null
                        ? `Đổi chỗ ↔ ${slot.label}`
                        : `Chèn vào ${slot.label}`
                      : `Thả vào ${slot.label}`
                  : null;
              return (
                <div
                  key={slot.mins}
                  data-timebox-slot={slot.mins}
                  className="relative grid grid-cols-[44px_minmax(0,1fr)] items-start gap-2 rounded-lg border-t border-dashed px-1 py-1.5 transition-all duration-150 first:border-t-0"
                  style={{
                    borderColor: dropBlocked
                      ? "var(--pf-danger)"
                      : isDropActive
                        ? "var(--pf-accent)"
                        : "var(--pf-border)",
                    backgroundColor: dropBlocked
                      ? "color-mix(in srgb, var(--pf-danger) 10%, transparent)"
                      : isDropActive
                        ? "var(--pf-accent-soft)"
                        : "transparent",
                    outline: dropBlocked
                      ? "1.5px dashed var(--pf-danger)"
                      : isDropActive
                        ? "1.5px dashed var(--pf-accent)"
                        : "none",
                  }}
                >
                  <span
                    className="pf-mono pt-1 text-[11px]"
                    style={{
                      color: slot.isCustom ? "var(--pf-accent)" : "var(--pf-muted)",
                      fontWeight: slot.isCustom ? 700 : 400,
                    }}
                    title={slot.isCustom ? "Mốc giờ lẻ / ngoài khung mặc định" : undefined}
                  >
                    {slot.label}
                  </span>

                  {hits.length > 0 ? (
                    <div className="flex min-w-0 flex-col gap-1">
                      {hits.map((hit) => {
                        const dur = Math.max(15, hit.estimate_minutes ?? 30);
                        const endLabel = formatMinsToHHMM(slot.mins + dur);
                        const overlap = overlaps[hit.id];
                        const isEditingTime = editTimeTaskId === hit.id;
                        const isDone = hit.status === "done";
                        const titleStartMin = !isDone ? inferTimeboxStartFromText(hit.title) : null;
                        const isOffTitleTime = titleStartMin !== null && titleStartMin !== slot.mins;
                        const isSelfDragging =
                          dragState?.active === true && dragState.task.id === hit.id;
                        return (
                          <div
                            key={hit.id}
                            onPointerDown={(e) => {
                              if (isDone || isEditingTime) return;
                              const tgt = e.target as HTMLElement | null;
                              if (tgt?.closest("input, [data-no-drag]")) return;
                              startPointerDrag(hit, e);
                            }}
                            title={
                              isDone
                                ? `${hit.title} (${slot.label}–${endLabel}) — đã hoàn thành`
                                : `${hit.title} (${slot.label}–${endLabel}, ${formatDurationLabel(dur)}) — nắm kéo để dời hoặc đổi chỗ`
                            }
                            className={`flex min-w-0 flex-col gap-1 rounded-lg px-2 py-1.5 text-xs transition-all duration-150 ${isDone ? "cursor-default" : "cursor-grab active:cursor-grabbing"}`}
                            style={{
                              opacity: isSelfDragging ? 0.35 : isDone ? 0.85 : 1,
                              backgroundColor: isDone
                                ? "color-mix(in srgb, var(--pf-success) 14%, var(--pf-card))"
                                : overlap
                                  ? "color-mix(in srgb, var(--pf-danger) 10%, var(--pf-card))"
                                  : "var(--pf-accent-soft)",
                              borderLeft: `3px solid ${
                                isDone
                                  ? "var(--pf-success)"
                                  : overlap
                                    ? "var(--pf-danger)"
                                    : "var(--pf-accent)"
                              }`,
                              outline: isSelfDragging ? "1.5px dashed var(--pf-accent)" : "none",
                            }}
                          >
                            <div className="flex min-w-0 items-center justify-between gap-1.5">
                              {isDone && (
                                <CheckCircle
                                  weight="BoldDuotone"
                                  size={14}
                                  color="var(--pf-success)"
                                />
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  if (justDraggedRef.current) return;
                                  setPomoTaskTitle(hit.title);
                                  pushToast(`Đã ghim "${hit.title}" vào Pomodoro`);
                                }}
                                className={`min-w-0 flex-1 truncate text-left font-semibold ${isDone ? "cursor-pointer" : "cursor-grab"}`}
                                style={{
                                  textDecoration: isDone ? "line-through" : "none",
                                  color: isDone ? "var(--pf-muted)" : "var(--pf-text)",
                                }}
                              >
                                {hit.title}
                              </button>
                              <div className="flex flex-none items-center gap-1" data-no-drag>
                                {isDone && (
                                  <span
                                    className="rounded px-1.5 py-0.5 text-[9.5px] font-bold"
                                    style={{
                                      backgroundColor:
                                        "color-mix(in srgb, var(--pf-success) 20%, transparent)",
                                      color: "var(--pf-success)",
                                    }}
                                  >
                                    Đã xong
                                  </span>
                                )}
                                <button
                                  type="button"
                                  aria-label={`Gỡ ${hit.title} khỏi khung giờ ${slot.label}`}
                                  title="Gỡ khỏi trục giờ"
                                  onClick={() =>
                                    void manualUpdateTask(
                                      { id: hit.id, timebox_start_min: null },
                                      `Đã gỡ "${hit.title}" khỏi khung ${slot.label}`,
                                    )
                                  }
                                  className="flex h-4 w-4 cursor-pointer items-center justify-center rounded text-xs font-bold opacity-60 hover:bg-black/10 hover:opacity-100"
                                >
                                  ×
                                </button>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                              {isEditingTime && !isDone ? (
                                <form
                                  data-no-drag
                                  onClick={(e) => e.stopPropagation()}
                                  className="flex items-center gap-1"
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    saveExactTime(hit.id, editTimeValue);
                                  }}
                                >
                                  <input
                                    type="time"
                                    value={editTimeValue}
                                    onChange={(e) => setEditTimeValue(e.target.value)}
                                    className="pf-mono rounded px-1 py-0.5 text-[10.5px] font-bold outline-none"
                                    style={{
                                      backgroundColor: "var(--pf-card)",
                                      border: "1px solid var(--pf-accent)",
                                    }}
                                  />
                                  <button
                                    type="submit"
                                    className="cursor-pointer rounded px-1.5 py-0.5 font-bold"
                                    style={{
                                      backgroundColor: "var(--pf-accent)",
                                      color: "var(--pf-accent-fg)",
                                    }}
                                  >
                                    Đặt
                                  </button>
                                </form>
                              ) : isDone ? (
                                <span
                                  className="pf-mono px-1 py-0.5 font-semibold"
                                  style={{ color: "var(--pf-success)" }}
                                >
                                  {slot.label}–{endLabel} ({formatDurationLabel(dur)})
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  data-no-drag
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setEditTimeTaskId(hit.id);
                                    setEditTimeValue(slot.label);
                                  }}
                                  title="Bấm để chọn giờ chính xác (VD: 09:15, 21:45)"
                                  className="pf-mono cursor-pointer rounded px-1 py-0.5 font-semibold hover:bg-black/5"
                                  style={{ color: "var(--pf-muted)" }}
                                >
                                  {slot.label}–{endLabel} ({formatDurationLabel(dur)})
                                </button>
                              )}

                              {!isDone && isOffTitleTime && titleStartMin !== null && (
                                <button
                                  type="button"
                                  data-no-drag
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const conflict = findTimeboxConflict(
                                      dayTasks,
                                      selectedDate,
                                      titleStartMin,
                                      dur,
                                      hit.id,
                                    );
                                    const targetLbl = formatMinsToHHMM(titleStartMin);
                                    if (conflict) {
                                      pushToast(
                                        `Không thể đặt ${targetLbl} vì trùng khung giờ với "${conflict.title}"`,
                                      );
                                      return;
                                    }
                                    void manualUpdateTask(
                                      { id: hit.id, timebox_start_min: titleStartMin },
                                      `Đã đưa "${hit.title}" về đúng ${targetLbl}`,
                                    );
                                  }}
                                  className="pf-mono cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-bold underline hover:bg-black/5"
                                  style={{
                                    backgroundColor: "var(--pf-accent-soft)",
                                    color: "var(--pf-accent)",
                                  }}
                                >
                                  Về {formatMinsToHHMM(titleStartMin)}
                                </button>
                              )}

                              {!isDone && overlap && (
                                <span
                                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-bold"
                                  style={{ color: "var(--pf-danger)" }}
                                >
                                  <DangerTriangle weight="BoldDuotone" size={11} color="currentColor" />
                                  Trùng {formatDurationLabel(overlap.overlapMins)}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void manualUpdateTask(
                                        { id: hit.id, timebox_start_min: overlap.suggestedStartMin },
                                        `Đã dời "${hit.title}" sang ${formatMinsToHHMM(overlap.suggestedStartMin)}`,
                                      )
                                    }
                                    className="cursor-pointer rounded px-1 py-0.5 underline hover:bg-black/5"
                                  >
                                    Dời → {formatMinsToHHMM(overlap.suggestedStartMin)}
                                  </button>
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                      {dropHint && (
                        <div
                          className="rounded-md px-2 py-0.5 text-[10px] font-bold"
                          style={{
                            color: dropBlocked ? "var(--pf-danger)" : "var(--pf-accent)",
                          }}
                        >
                          {dropHint}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="relative min-w-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPickSlotMins(pickSlotMins === slot.mins ? null : slot.mins);
                        }}
                        className="min-w-0 w-full cursor-pointer rounded px-1 py-1 text-left text-[11px] opacity-60 hover:bg-black/5 hover:opacity-100"
                        style={{
                          color: isDropActive ? "var(--pf-accent)" : "var(--pf-muted)",
                          fontWeight: isDropActive ? 700 : 400,
                          opacity: isDropActive ? 1 : undefined,
                        }}
                      >
                        {dropHint ?? `+ Xếp việc vào ${slot.label}`}
                      </button>

                      {pickSlotMins === slot.mins && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute left-0 top-7 z-40 flex max-h-[210px] w-[260px] flex-col gap-0.5 overflow-y-auto rounded-xl p-1.5 shadow-xl"
                          style={{
                            backgroundColor: "var(--pf-card)",
                            border: "1.5px solid var(--pf-border)",
                          }}
                        >
                          <div
                            className="mb-1 border-b px-2 py-1 text-[10px] font-bold"
                            style={{ color: "var(--pf-muted)", borderColor: "var(--pf-border)" }}
                          >
                            Chọn việc xếp vào {slot.label}
                          </div>
                          {unboxedTasks.length === 0 ? (
                            <div
                              className="px-2 py-2 text-[11px]"
                              style={{ color: "var(--pf-muted)" }}
                            >
                              Tất cả việc hôm nay đã được xếp giờ.
                            </div>
                          ) : (
                            unboxedTasks.map((ut) => (
                              <button
                                key={ut.id}
                                type="button"
                                onClick={() => {
                                  const conflict = findTimeboxConflict(
                                    dayTasks,
                                    selectedDate,
                                    slot.mins,
                                    Math.max(15, ut.estimate_minutes ?? 30),
                                    ut.id,
                                  );
                                  setPickSlotMins(null);
                                  if (conflict) {
                                    pushToast(
                                      `Không thể đặt ${slot.label} vì trùng khung giờ với "${conflict.title}"`,
                                    );
                                    return;
                                  }
                                  void manualUpdateTask(
                                    { id: ut.id, timebox_start_min: slot.mins },
                                    `Đã xếp "${ut.title}" vào ${slot.label}`,
                                  );
                                }}
                                className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[11.5px] font-semibold hover:bg-black/5"
                              >
                                <span className="min-w-0 flex-1 truncate">{ut.title}</span>
                                <span
                                  className="pf-mono flex-none text-[10px]"
                                  style={{ color: "var(--pf-muted)" }}
                                >
                                  {ut.priority} • {formatDurationLabel(ut.estimate_minutes)}
                                </span>
                              </button>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* The noi (floating ghost) bam muot theo con tro khi keo tha Pointer Events */}
      {dragState?.active && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed left-0 top-0 z-[9999] flex max-w-[260px] items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold shadow-2xl"
          style={{
            transform: `translate3d(${dragState.x + 12}px, ${dragState.y - 18}px, 0) rotate(-1deg)`,
            backgroundColor: "var(--pf-card)",
            border: "1.5px solid var(--pf-accent)",
            color: "var(--pf-text)",
          }}
        >
          <ClockCircle weight="BoldDuotone" size={14} color="var(--pf-accent)" />
          <span className="truncate">{dragState.task.title}</span>
          <span className="pf-mono flex-none text-[10.5px]" style={{ color: "var(--pf-muted)" }}>
            {formatDurationLabel(dragState.task.estimate_minutes)}
          </span>
        </div>
      )}
    </div>
  );
}
