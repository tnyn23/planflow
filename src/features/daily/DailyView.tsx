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
} from "../../components/icons/SolarIcons";
import { SpringDatePicker } from "../../components/lucian/SpringDatePicker";
import { MessageBoxInput } from "../../components/uiverse/MessageBoxInput";
import { findTimeboxConflict, inferTimeboxStartFromText } from "../../lib/dateParser";
import { formatViDate, isoFromYmd, PRIORITY_META, TASK_CATEGORIES } from "../../lib/helpers";
import type { WorkItemDto } from "../../lib/ipc";
import {
  buildTimeboxSlots,
  detectTimeboxOverlaps,
  formatDurationLabel,
  formatMinsToHHMM,
  normalizeTimeboxPrefs,
  parseHHMMToMins,
  planExplicitTimebox,
  resolveNowLinePlacement,
  TIMEBOX_PRESETS,
  TimeboxPrefs,
} from "../../lib/timebox";
import { formatLocalIsoDate, usePlanFlowStore } from "../../store/usePlanFlowStore";
import { TaskCard } from "./TaskCard";

const START_HOURS = Array.from({ length: 23 }, (_, i) => i);
const END_HOURS = Array.from({ length: 24 }, (_, i) => i + 1);

function formatShortDdMm(iso: string): string {
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}`;
}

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
  const [rolloverOpen, setRolloverOpen] = useState(false);
  const [rolloverTargetDate, setRolloverTargetDate] = useState(selectedDate);
  const [showTimeboxSettings, setShowTimeboxSettings] = useState(false);
  const [dragState, setDragState] = useState<PointerDragState | null>(null);
  const [pickSlotMins, setPickSlotMins] = useState<number | null>(null);
  const [editTimeTaskId, setEditTimeTaskId] = useState<string | null>(null);
  const [editTimeValue, setEditTimeValue] = useState("09:00");
  const [nowDate, setNowDate] = useState(() => new Date());
  const timeboxRef = useRef<HTMLDivElement | null>(null);
  const timeboxListRef = useRef<HTMLDivElement | null>(null);
  const nowBarRef = useRef<HTMLDivElement | null>(null);
  const rolloverRef = useRef<HTMLDivElement | null>(null);
  const justDraggedRef = useRef(false);
  const cleanupDragRef = useRef<(() => void) | null>(null);

  // Cap nhat thoi gian thuc moi 10s va khi focus/hien lai cua so de luon dung tung phut
  useEffect(() => {
    const tick = () => setNowDate(new Date());
    const onVisibility = () => {
      if (!document.hidden) tick();
    };
    const timer = window.setInterval(tick, 10_000);
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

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

  useEffect(() => {
    if (!rolloverOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (rolloverRef.current && !rolloverRef.current.contains(e.target as Node)) {
        setRolloverOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setRolloverOpen(false);
    };
    document.addEventListener("click", onDocClick);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onDocClick);
      window.removeEventListener("keydown", onKey);
    };
  }, [rolloverOpen]);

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

  const todayIso = formatLocalIsoDate(nowDate);
  const tomorrowIso = formatLocalIsoDate(
    new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() + 1),
  );
  const nowMins = nowDate.getHours() * 60 + nowDate.getMinutes();
  const isToday = selectedDate === todayIso;

  useEffect(() => {
    setRolloverTargetDate(selectedDate);
  }, [selectedDate]);

  const overdueTasks = useMemo(
    () =>
      weekTasks
        .filter(
          (t) =>
            t.planned_date !== null &&
            t.planned_date < selectedDate &&
            t.status !== "done" &&
            t.status !== "archived",
        )
        .sort((a, b) => (a.planned_date ?? "").localeCompare(b.planned_date ?? "")),
    [weekTasks, selectedDate],
  );
  const overdueCount = Math.max(yesterdayUnfinished, overdueTasks.length);

  useEffect(() => {
    if (overdueCount === 0 && rolloverOpen) {
      setRolloverOpen(false);
    }
  }, [overdueCount, rolloverOpen]);

  const scrollToNowBar = (behavior: ScrollBehavior = "smooth") => {
    const listEl = timeboxListRef.current;
    const barEl = nowBarRef.current;
    if (!listEl || !barEl) return;
    const top = Math.max(0, barEl.offsetTop - listEl.clientHeight / 2 + barEl.offsetHeight / 2);
    listEl.scrollTo({ top, behavior });
  };

  // Tu cuon khung truc gio dua vach BAY GIO vao tam nhin khi mo ngay hom nay
  useEffect(() => {
    if (!isToday) return;
    const raf = window.requestAnimationFrame(() => {
      scrollToNowBar("smooth");
    });
    return () => window.cancelAnimationFrame(raf);
  }, [selectedDate, isToday, timeboxPrefs.startHour, timeboxPrefs.endHour, timeboxPrefs.stepMins]);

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
  const doneCount = dayTasks.filter((t) => t.status === "done").length;

  const shiftWeek = (deltaDays: number) => {
    const [y, m, d] = selectedDate.split("-").map(Number);
    const nd = new Date(y || 2026, (m || 12) - 1, (d || 30) + deltaDays);
    void setSelectedDate(isoFromYmd(nd.getFullYear(), nd.getMonth(), nd.getDate()));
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

        <div className="flex flex-wrap items-center gap-2">
          <span
            className="hidden items-center gap-1.5 text-[11.5px] font-semibold sm:inline-flex"
            style={{ color: "var(--pf-muted)" }}
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: "var(--pf-success)" }}
            />
            {dayTasks.length === 0
              ? "Chưa có việc"
              : `${doneCount}/${dayTasks.length} xong · ${formatDurationLabel(totalMins)}`}
          </span>

          {overdueCount > 0 && (
            <div ref={rolloverRef} className="relative flex items-center">
              <button
                type="button"
                aria-expanded={rolloverOpen}
                onClick={() => {
                  setPickerOpen(false);
                  setRolloverOpen((v) => {
                    if (!v) setRolloverTargetDate(selectedDate);
                    return !v;
                  });
                }}
                className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-[11.5px] font-bold transition-colors"
                style={{
                  backgroundColor: "var(--pf-accent-soft)",
                  color: "var(--pf-accent)",
                  border: "1px solid color-mix(in srgb, var(--pf-accent) 36%, transparent)",
                }}
              >
                <Restart weight="BoldDuotone" size={13} color="currentColor" />
                <span>Tồn</span>
                <span
                  className="pf-mono inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold"
                  style={{
                    backgroundColor: "var(--pf-accent)",
                    color: "var(--pf-accent-fg)",
                  }}
                >
                  {overdueCount}
                </span>
              </button>

              {rolloverOpen && (
                <div
                  role="dialog"
                  aria-label="Việc tồn ngày trước"
                  className="pf-popover-enter absolute left-0 top-10 z-40 w-[380px] max-w-[calc(100vw-48px)] rounded-xl p-3 shadow-xl"
                  style={{
                    backgroundColor: "var(--pf-card)",
                    border: "1.5px solid var(--pf-border)",
                  }}
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-bold">Việc tồn ngày trước</div>
                      <div className="text-[11px]" style={{ color: "var(--pf-muted)" }}>
                        Còn {overdueCount} việc chưa hoàn thành
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setRolloverOpen(false);
                        void rolloverYesterday(rolloverTargetDate);
                      }}
                      className="shrink-0 cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold"
                      style={{
                        backgroundColor: "var(--pf-accent)",
                        color: "var(--pf-accent-fg)",
                      }}
                    >
                      Dời tất cả → {formatShortDdMm(rolloverTargetDate)}
                    </button>
                  </div>

                  {/* Thanh chon ngay dich de doi tung viec hoac doi tat ca */}
                  <div
                    className="mb-2.5 flex flex-col gap-1.5 rounded-lg p-2"
                    style={{
                      backgroundColor: "var(--pf-bg)",
                      border: "1px solid var(--pf-border)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="text-[11px] font-semibold"
                        style={{ color: "var(--pf-muted)" }}
                      >
                        Dời sang ngày:
                      </span>
                      <input
                        type="date"
                        value={rolloverTargetDate}
                        onChange={(e) => {
                          if (e.target.value) setRolloverTargetDate(e.target.value);
                        }}
                        aria-label="Chọn ngày đích để dời việc tồn"
                        className="pf-mono h-7 cursor-pointer rounded-md px-2 text-[11px] font-semibold outline-none"
                        style={{
                          backgroundColor: "var(--pf-card)",
                          border: "1px solid var(--pf-border)",
                          color: "var(--pf-text)",
                        }}
                      />
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {[
                        { label: "Hôm nay", iso: todayIso },
                        { label: "Ngày mai", iso: tomorrowIso },
                        ...(selectedDate !== todayIso && selectedDate !== tomorrowIso
                          ? [
                              {
                                label: `Đang xem (${formatShortDdMm(selectedDate)})`,
                                iso: selectedDate,
                              },
                            ]
                          : []),
                      ].map((opt) => {
                        const active = rolloverTargetDate === opt.iso;
                        return (
                          <button
                            key={opt.iso}
                            type="button"
                            onClick={() => setRolloverTargetDate(opt.iso)}
                            className="cursor-pointer rounded-md px-2 py-0.5 text-[10.5px] font-bold transition-colors"
                            style={{
                              backgroundColor: active
                                ? "var(--pf-accent-soft)"
                                : "var(--pf-card)",
                              border: `1px solid ${active ? "var(--pf-accent)" : "var(--pf-border)"}`,
                              color: active ? "var(--pf-accent)" : "var(--pf-muted)",
                            }}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {overdueTasks.length > 0 ? (
                    <div className="flex max-h-[260px] flex-col gap-1.5 overflow-y-auto pr-0.5">
                      {overdueTasks.map((item) => {
                        const prioColor =
                          PRIORITY_META.find((p) => p.id === item.priority)?.color ??
                          "var(--pf-p3)";
                        return (
                          <div
                            key={item.id}
                            className="flex items-center gap-2 rounded-lg px-2.5 py-2"
                            style={{
                              backgroundColor: "var(--pf-bg)",
                              border: "1px solid var(--pf-border)",
                            }}
                          >
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: prioColor }}
                              title={item.priority}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-[12px] font-semibold">
                                {item.title}
                              </div>
                              <div
                                className="pf-mono text-[10.5px]"
                                style={{ color: "var(--pf-muted)" }}
                              >
                                {item.planned_date ? formatViDate(item.planned_date) : ""} ·{" "}
                                {formatDurationLabel(item.estimate_minutes)}
                              </div>
                            </div>
                            <button
                              type="button"
                              title={`Dời sang ${formatViDate(rolloverTargetDate)}`}
                              onClick={() =>
                                void manualUpdateTask(
                                  {
                                    id: item.id,
                                    planned_date: rolloverTargetDate,
                                    timebox_start_min: null,
                                  },
                                  `Đã dời "${item.title}" sang ${formatViDate(rolloverTargetDate)}`,
                                )
                              }
                              className="shrink-0 cursor-pointer rounded-md px-2 py-1 text-[11px] font-bold"
                              style={{
                                backgroundColor: "var(--pf-accent-soft)",
                                color: "var(--pf-accent)",
                              }}
                            >
                              Dời
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div
                      className="rounded-lg px-2.5 py-2 text-[11.5px]"
                      style={{
                        backgroundColor: "var(--pf-bg)",
                        color: "var(--pf-muted)",
                      }}
                    >
                      Còn {overdueCount} việc chưa hoàn thành từ các ngày trước.
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <select
            value={dailyCatFilter}
            onChange={(e) => setDailyCatFilter(e.target.value as typeof dailyCatFilter)}
            aria-label="Lọc nhóm công việc"
            className="cursor-pointer rounded-lg px-2 py-1 text-[11.5px] font-bold outline-none"
            style={{ backgroundColor: "var(--pf-sidebar)", border: "1px solid var(--pf-border)" }}
          >
            <option value="all">Tất cả ({dayTasks.length})</option>
            <option value="mit">
              Trọng tâm MIT ({dayTasks.filter((t) => t.is_mit).length})
            </option>
            {TASK_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label} ({dayTasks.filter((t) => t.category === c.id).length})
              </option>
            ))}
          </select>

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
            onClick={() => {
              setRolloverOpen(false);
              setPickerOpen((v) => !v);
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold"
            style={{ backgroundColor: "var(--pf-card)", border: "1.5px solid var(--pf-border)" }}
          >
            <Calendar weight="BoldDuotone" size={14} color="#d98a3c" />
            <span className="pf-mono">{formatViDate(selectedDate)}</span>
            <span className="text-[9px] opacity-65">▾</span>
          </button>
        </div>

        {pickerOpen && (
          <div className="pf-popover-enter absolute right-3 top-14 z-40">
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

      {/* Hom nay E (Structured): Dong thoi gian doc ben trai + Them nhanh & Hang cho ben phai */}
      {(() => {
        const unscheduledFiltered = filteredTasks.filter(
          (t) => t.timebox_start_min === null && t.status !== "done",
        );
        const doneUnboxedFiltered = filteredTasks.filter(
          (t) => t.timebox_start_min === null && t.status === "done",
        );
        const nowPlacement = resolveNowLinePlacement(timeboxSlots, nowMins, isToday);
        const nowLabel = formatMinsToHHMM(nowMins);
        const nowBarNode = (
          <div
            ref={nowBarRef}
            className="flex items-center gap-2 py-1.5 pl-[54px]"
            aria-label={`Thời điểm hiện tại ${nowLabel}`}
          >
            <span
              className="pf-now-dot-pulse h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: "var(--pf-danger)" }}
            />
            <span
              className="pf-mono shrink-0 text-[10px] font-extrabold tracking-wide"
              style={{ color: "var(--pf-danger)" }}
            >
              BÂY GIỜ · {nowLabel}
            </span>
            <span
              className="h-[1.5px] flex-1 rounded-full"
              style={{ backgroundColor: "var(--pf-danger)", opacity: 0.75 }}
            />
          </div>
        );

        return (
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
            {/* Cot trai: Dong thoi gian cham doc co vach BAY GIO */}
            <div ref={timeboxRef} className="pf-card min-w-0 p-4 lg:col-span-7">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 text-sm font-bold">
                  <ClockCircle weight="BoldDuotone" size={16} color="#e09f3e" />
                  Dòng thời gian hôm nay
                  <span className="pf-mono text-[11px] font-semibold" style={{ color: "var(--pf-muted)" }}>
                    ({formatMinsToHHMM(timeboxPrefs.startHour * 60)}–
                    {formatMinsToHHMM(timeboxPrefs.endHour * 60)})
                  </span>
                  {isToday && (
                    <button
                      type="button"
                      onClick={() => scrollToNowBar("smooth")}
                      title="Cuộn tới mốc thời gian hiện tại"
                      className="pf-mono inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-bold"
                      style={{
                        backgroundColor: "color-mix(in srgb, var(--pf-danger) 12%, var(--pf-card))",
                        color: "var(--pf-danger)",
                        border: "1px solid color-mix(in srgb, var(--pf-danger) 30%, transparent)",
                      }}
                    >
                      <span
                        className="pf-now-dot-pulse h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: "var(--pf-danger)" }}
                      />
                      {nowLabel}
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void handlePlaceExplicitTasks()}
                    title="Chỉ chèn các việc có ghi rõ giờ trong tiêu đề vào đúng mốc giờ"
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold"
                    style={{ backgroundColor: "var(--pf-accent-soft)", color: "var(--pf-accent)" }}
                  >
                    <MagicStick3 weight="BoldDuotone" size={12} color="currentColor" />
                    Xếp việc có giờ
                    {explicitUnboxed.length > 0 && (
                      <span
                        className="pf-mono rounded px-1 text-[10px]"
                        style={{ backgroundColor: "var(--pf-card)" }}
                      >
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
                  className="pf-popover-enter mb-3 flex flex-col gap-2 rounded-xl p-2.5 text-[11px]"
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

              {overlapCount > 0 && (
                <div
                  className="mb-2.5 flex items-start gap-1.5 rounded-lg px-2.5 py-2 text-[11px] font-semibold"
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
                className="relative flex max-h-[640px] min-w-0 flex-col overflow-y-auto pr-1"
              >
                {timeboxSlots.map((slot, slotIdx) => {
                  const hits = filteredTasks.filter((t) => t.timebox_start_min === slot.mins);
                  const allSlotHits = dayTasks.filter((t) => t.timebox_start_min === slot.mins);
                  const isDropActive =
                    dragState?.active === true && dragState.hoverSlotMins === slot.mins;
                  const slotHasDone = allSlotHits.some((h) => h.status === "done");
                  const dropBlocked = isDropActive && slotHasDone;
                  const dropHint =
                    dragState?.active && isDropActive
                      ? dropBlocked
                        ? "Đã hoàn thành — không đổi chỗ"
                        : allSlotHits.length > 0
                          ? dragState.task.timebox_start_min !== null
                            ? `Đổi chỗ ↔ ${slot.label}`
                            : `Chèn vào ${slot.label}`
                          : `Thả vào ${slot.label}`
                      : null;
                  const allHitsDone = hits.length > 0 && hits.every((h) => h.status === "done");
                  const isFirst = slotIdx === 0;
                  const isLast = slotIdx === timeboxSlots.length - 1;

                  return (
                    <div key={slot.mins} className="flex flex-col">
                      {nowPlacement.kind === "before_slot" &&
                        slotIdx === nowPlacement.index &&
                        nowBarNode}

                      <div
                        data-timebox-slot={slot.mins}
                        className="relative grid grid-cols-[46px_22px_minmax(0,1fr)] items-stretch gap-2 rounded-xl px-1 transition-all duration-150"
                        style={{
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
                          className="pf-mono pt-2.5 text-right text-[11px]"
                          style={{
                            color: slot.isCustom ? "var(--pf-accent)" : "var(--pf-muted)",
                            fontWeight: slot.isCustom || hits.length > 0 ? 700 : 500,
                          }}
                          title={slot.isCustom ? "Mốc giờ lẻ / ngoài khung mặc định" : undefined}
                        >
                          {slot.label}
                        </span>

                        {/* Truc cham doc ket noi kieu Structured */}
                        <div className="flex flex-col items-center" aria-hidden="true">
                          <span
                            className="w-[2px] flex-none"
                            style={{
                              height: "12px",
                              backgroundColor: isFirst ? "transparent" : "var(--pf-border)",
                            }}
                          />
                          <span
                            className="shrink-0 rounded-full transition-colors"
                            style={
                              allHitsDone
                                ? {
                                    width: "12px",
                                    height: "12px",
                                    backgroundColor: "var(--pf-success)",
                                    border: "2px solid var(--pf-success)",
                                  }
                                : hits.length > 0
                                  ? {
                                      width: "12px",
                                      height: "12px",
                                      backgroundColor: "var(--pf-card)",
                                      border: "2.5px solid var(--pf-accent)",
                                    }
                                  : {
                                      width: "7px",
                                      height: "7px",
                                      margin: "2.5px 0",
                                      backgroundColor: isDropActive
                                        ? "var(--pf-accent)"
                                        : "var(--pf-border)",
                                    }
                            }
                          />
                          <span
                            className="w-[2px] flex-1"
                            style={{
                              minHeight: "14px",
                              backgroundColor: isLast ? "transparent" : "var(--pf-border)",
                            }}
                          />
                        </div>

                        <div className="min-w-0 py-1.5">
                          {hits.length > 0 ? (
                            <div className="flex min-w-0 flex-col gap-1.5">
                              {hits.map((hit) => {
                                const dur = Math.max(15, hit.estimate_minutes ?? 30);
                                const endLabel = formatMinsToHHMM(slot.mins + dur);
                                const overlap = overlaps[hit.id];
                                const isEditingTime = editTimeTaskId === hit.id;
                                const isDone = hit.status === "done";
                                const titleStartMin = !isDone
                                  ? inferTimeboxStartFromText(hit.title)
                                  : null;
                                const isOffTitleTime =
                                  titleStartMin !== null && titleStartMin !== slot.mins;
                                const isSelfDragging =
                                  dragState?.active === true && dragState.task.id === hit.id;
                                const catMeta = TASK_CATEGORIES.find((c) => c.id === hit.category);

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
                                    className={`flex min-w-0 flex-col gap-1 rounded-xl px-2.5 py-2 text-xs transition-all duration-150 ${isDone ? "cursor-default" : "cursor-grab active:cursor-grabbing"}`}
                                    style={{
                                      opacity: isSelfDragging ? 0.35 : isDone ? 0.85 : 1,
                                      backgroundColor: isDone
                                        ? "color-mix(in srgb, var(--pf-success) 13%, var(--pf-card))"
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
                                      outline: isSelfDragging
                                        ? "1.5px dashed var(--pf-accent)"
                                        : "none",
                                    }}
                                  >
                                    <div className="flex min-w-0 items-center justify-between gap-2">
                                      <button
                                        type="button"
                                        data-no-drag
                                        aria-label={
                                          isDone ? "Mở lại công việc" : "Đánh dấu hoàn thành"
                                        }
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          void manualUpdateTask(
                                            { id: hit.id, status: isDone ? "todo" : "done" },
                                            isDone
                                              ? `Đã mở lại "${hit.title}"`
                                              : `Hoàn thành "${hit.title}"`,
                                          );
                                        }}
                                        className="grid h-4 w-4 flex-none cursor-pointer place-items-center rounded-full"
                                        style={
                                          isDone
                                            ? { color: "var(--pf-success)" }
                                            : {
                                                border: "1.8px solid var(--pf-accent)",
                                                backgroundColor: "var(--pf-card)",
                                              }
                                        }
                                      >
                                        {isDone && (
                                          <CheckCircle
                                            weight="BoldDuotone"
                                            size={16}
                                            color="currentColor"
                                          />
                                        )}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (justDraggedRef.current) return;
                                          setPomoTaskTitle(hit.title);
                                          pushToast(`Đã ghim "${hit.title}" vào Pomodoro`);
                                        }}
                                        className={`min-w-0 flex-1 truncate text-left text-[12.5px] font-semibold ${isDone ? "cursor-pointer" : "cursor-grab"}`}
                                        style={{
                                          textDecoration: isDone ? "line-through" : "none",
                                          color: isDone ? "var(--pf-muted)" : "var(--pf-text)",
                                        }}
                                      >
                                        {hit.title}
                                      </button>
                                      <div className="flex flex-none items-center gap-1" data-no-drag>
                                        {hit.is_mit && !isDone && (
                                          <span
                                            className="rounded px-1.5 py-0.5 text-[9.5px] font-bold"
                                            style={{
                                              backgroundColor: "var(--pf-card)",
                                              color: "var(--pf-accent)",
                                            }}
                                          >
                                            MIT
                                          </span>
                                        )}
                                        <button
                                          type="button"
                                          aria-label={`Gỡ ${hit.title} khỏi khung giờ ${slot.label}`}
                                          title="Gỡ khỏi dòng thời gian"
                                          onClick={() =>
                                            void manualUpdateTask(
                                              { id: hit.id, timebox_start_min: null },
                                              `Đã gỡ "${hit.title}" khỏi khung ${slot.label}`,
                                            )
                                          }
                                          className="flex h-5 w-5 cursor-pointer items-center justify-center rounded text-xs font-bold opacity-60 hover:bg-black/10 hover:opacity-100"
                                        >
                                          ×
                                        </button>
                                      </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-1.5 pl-6 text-[10.5px]">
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
                                          className="pf-mono font-semibold"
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
                                          title="Bấm để chọn giờ chính xác"
                                          className="pf-mono cursor-pointer rounded px-1 py-0.5 font-semibold hover:bg-black/5"
                                          style={{ color: "var(--pf-muted)" }}
                                        >
                                          {slot.label}–{endLabel} ({formatDurationLabel(dur)})
                                        </button>
                                      )}

                                      {catMeta && (
                                        <span
                                          className="inline-flex items-center gap-1"
                                          style={{ color: "var(--pf-muted)" }}
                                        >
                                          <span
                                            className="h-1.5 w-1.5 rounded-full"
                                            style={{ backgroundColor: catMeta.color }}
                                          />
                                          {catMeta.label}
                                        </span>
                                      )}
                                      <span className="pf-mono font-bold" style={{ color: "var(--pf-muted)" }}>
                                        {hit.priority}
                                      </span>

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
                                            backgroundColor: "var(--pf-card)",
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
                                                {
                                                  id: hit.id,
                                                  timebox_start_min: overlap.suggestedStartMin,
                                                },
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
                                className="min-w-0 w-full cursor-pointer rounded-lg px-2 py-1 text-left text-[11px] opacity-55 transition-opacity hover:bg-black/5 hover:opacity-100"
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
                                  className="pf-popover-enter absolute left-0 top-7 z-40 flex max-h-[210px] w-[260px] flex-col gap-0.5 overflow-y-auto rounded-xl p-1.5 shadow-xl"
                                  style={{
                                    backgroundColor: "var(--pf-card)",
                                    border: "1.5px solid var(--pf-border)",
                                  }}
                                >
                                  <div
                                    className="mb-1 border-b px-2 py-1 text-[10px] font-bold"
                                    style={{
                                      color: "var(--pf-muted)",
                                      borderColor: "var(--pf-border)",
                                    }}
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
                      </div>
                    </div>
                  );
                })}
                {nowPlacement.kind === "after_last" && nowBarNode}
              </div>
            </div>

            {/* Cot phai: Them nhanh + Hang cho Chua xep gio */}
            <div className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-[68px] lg:col-span-5">
              <MessageBoxInput
                value={quickInput}
                onChange={setQuickInput}
                placeholder={
                  settings.language === "en"
                    ? "Quick add: 'Thesis ch.2 ~90m !P1'..."
                    : "Gõ tự do: 'Ôn SQL 19h ~60m !P1'... (Enter)"
                }
                tooltipText={settings.language === "en" ? "Insert sample" : "Chèn câu mẫu"}
                onSubmit={(val) => {
                  void quickCapture(val);
                  setQuickInput("");
                }}
              />

              <div className="pf-card flex flex-col gap-2.5 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold">
                    Chưa xếp giờ ({unscheduledFiltered.length})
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

                {unscheduledFiltered.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    {unscheduledFiltered.map((t) => (
                      <TaskCard
                        key={t.id}
                        task={t}
                        isDragging={dragState?.active === true && dragState.task.id === t.id}
                        onPointerDragStart={startPointerDrag}
                      />
                    ))}
                  </div>
                ) : (
                  <div
                    className="rounded-xl border border-dashed px-3 py-5 text-center text-xs"
                    style={{ borderColor: "var(--pf-border)", color: "var(--pf-muted)" }}
                  >
                    Tất cả việc hôm nay đã lên Dòng thời gian!
                  </div>
                )}
              </div>

              {doneUnboxedFiltered.length > 0 && (
                <div className="pf-card flex flex-col gap-2 p-3.5">
                  <span className="text-xs font-bold" style={{ color: "var(--pf-success)" }}>
                    Hoàn thành chưa gắn giờ ({doneUnboxedFiltered.length})
                  </span>
                  {doneUnboxedFiltered.map((t) => (
                    <TaskCard
                      key={t.id}
                      task={t}
                      isDragging={dragState?.active === true && dragState.task.id === t.id}
                      onPointerDragStart={startPointerDrag}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })()}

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
