// The cong viec gon sach 1 dong metadata + popover 1 cham cho Nhom/P1-P4/Moc/#The/Khoa Manual/Tuy chon
import { useEffect, useRef, useState } from "react";

import {
  CheckCircle,
  ClockCircle,
  LockKeyhole,
  MagicStick3,
  Star,
  TrashBinTrash,
} from "../../components/icons/SolarIcons";
import { AiSpinner } from "../../components/ui/AiLoadingBar";
import {
  LOCK_LABELS,
  PRESET_TAGS,
  PRIORITY_META,
  QUADRANT_META,
  TASK_CATEGORIES,
} from "../../lib/helpers";
import type { TaskCategory, WorkItemDto } from "../../lib/ipc";
import {
  DURATION_QUICK_OPTIONS,
  formatDurationLabel,
  formatMinsToHHMM,
} from "../../lib/timebox";
import { usePlanFlowStore } from "../../store/usePlanFlowStore";

interface TaskCardProps {
  task: WorkItemDto;
  compact?: boolean;
  isDragging?: boolean;
  onPointerDragStart?: (task: WorkItemDto, e: React.PointerEvent<HTMLDivElement>) => void;
}

type OpenMenuKind = "category" | "priority" | "tags" | "locks" | "duration" | "more" | null;

const SIGNAL_HEIGHTS = [4, 7, 10, 12];

function SignalBars({ priority, color }: { priority: string; color: string }) {
  const lvl = priority === "P1" ? 4 : priority === "P2" ? 3 : priority === "P3" ? 2 : 1;
  return (
    <span className="inline-flex items-end gap-[1.5px]" style={{ color }}>
      {SIGNAL_HEIGHTS.map((h, i) => (
        <span
          key={h}
          className="w-[2px] rounded-xs"
          style={{
            height: `${h}px`,
            backgroundColor: i < lvl ? "currentColor" : "var(--pf-border)",
          }}
        />
      ))}
    </span>
  );
}

export function TaskCard({
  task,
  compact = false,
  isDragging = false,
  onPointerDragStart,
}: TaskCardProps) {
  const {
    selectedDate,
    reclassifyingTaskId,
    breakingDownTaskId,
    manualUpdateTask,
    unlockTaskField,
    reclassifyTask,
    breakDownTask,
    softDeleteTask,
    setPomoTaskTitle,
    pushToast,
  } = usePlanFlowStore();

  const [openMenu, setOpenMenu] = useState<OpenMenuKind>(null);
  const [newTag, setNewTag] = useState("");
  const [customMins, setCustomMins] = useState(String(task.estimate_minutes ?? 30));
  const cardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onDocClick = (e: MouseEvent) => {
      if (cardRef.current && !cardRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenu(null);
    };
    document.addEventListener("click", onDocClick);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onDocClick);
      window.removeEventListener("keydown", onKey);
    };
  }, [openMenu]);

  const cat = TASK_CATEGORIES.find((c) => c.id === task.category) ?? TASK_CATEGORIES[0];
  const qMeta = QUADRANT_META[task.quadrant] ?? QUADRANT_META.schedule;
  const pCol =
    task.priority === "P1"
      ? "var(--pf-p1)"
      : task.priority === "P2"
        ? "var(--pf-p2)"
        : task.priority === "P3"
          ? "var(--pf-p3)"
          : "var(--pf-p4)";
  const isDone = task.status === "done";

  // Chi hien khoa cho cac truong AI co the de xuat (an khoa status de tranh roi mat)
  const visibleLocks = task.locked_fields.filter((f) => f !== "status");
  const primaryTag = task.tags[0] ?? null;
  const extraTagCount = Math.max(0, task.tags.length - 1);

  const cycleStatus = () => {
    const next =
      task.status === "todo" ? "in_progress" : task.status === "in_progress" ? "done" : "todo";
    void manualUpdateTask(
      { id: task.id, status: next },
      next === "done" ? `Hoàn thành "${task.title}" (+25 XP)` : undefined,
    );
  };

  const setExactMinutes = (mins: number) => {
    const clamped = Math.max(15, Math.min(1440, Math.round(mins)));
    setCustomMins(String(clamped));
    setOpenMenu(null);
    void manualUpdateTask(
      { id: task.id, estimate_minutes: clamped },
      `Đã đặt thời lượng dự kiến ${formatDurationLabel(clamped)}`,
    );
  };

  const stepMinutes = (delta: number) => {
    const next = Math.max(15, Math.min(1440, (task.estimate_minutes ?? 30) + delta));
    setCustomMins(String(next));
    void manualUpdateTask(
      { id: task.id, estimate_minutes: next },
      `Đã cập nhật thời lượng ${formatDurationLabel(next)}`,
    );
  };

  const selectCategory = (catId: TaskCategory) => {
    const lbl = TASK_CATEGORIES.find((c) => c.id === catId)?.label ?? catId;
    setOpenMenu(null);
    void manualUpdateTask({ id: task.id, category: catId }, `Đã chọn nhóm "${lbl}"`);
  };

  const selectPriority = (p: string) => {
    setOpenMenu(null);
    void manualUpdateTask({ id: task.id, priority: p }, `Đã chọn ưu tiên ${p}`);
  };

  const selectQuadrant = (q: string) => {
    setOpenMenu(null);
    void manualUpdateTask(
      {
        id: task.id,
        quadrant: q,
        planned_date: q === "someday" ? null : task.planned_date ?? selectedDate,
      },
      `Đã chuyển sang "${QUADRANT_META[q]?.label ?? q}"`,
    );
  };

  const toggleTag = (tag: string) => {
    const next = task.tags.includes(tag)
      ? task.tags.filter((x) => x !== tag)
      : [...task.tags, tag];
    void manualUpdateTask({ id: task.id, tags: next });
  };

  const addCustomTag = (raw: string) => {
    const clean = raw.trim().replace(/^#+/, "").toLowerCase().replace(/\s+/g, "-");
    if (!clean) return;
    if (!task.tags.includes(clean)) {
      void manualUpdateTask({ id: task.id, tags: [...task.tags, clean] }, `Đã thêm thẻ #${clean}`);
    }
    setNewTag("");
  };

  const canDrag = !compact && !isDone && Boolean(onPointerDragStart);

  return (
    <div
      ref={cardRef}
      onPointerDown={(e) => {
        if (!canDrag || e.button !== 0 || !onPointerDragStart) return;
        const target = e.target as HTMLElement | null;
        if (target?.closest("button, input, select, a, [data-no-drag]")) return;
        onPointerDragStart(task, e);
      }}
      className={`pf-card group relative flex items-center justify-between gap-3 px-3.5 py-2.5 transition-all ${canDrag ? "cursor-grab active:cursor-grabbing" : "cursor-default"}`}
      style={{
        opacity: isDragging ? 0.35 : isDone ? 0.72 : 1,
        borderLeft: isDone ? "3px solid var(--pf-success)" : undefined,
        backgroundColor: isDone
          ? "color-mix(in srgb, var(--pf-success) 6%, var(--pf-card))"
          : undefined,
        outline: isDragging ? "1.5px dashed var(--pf-accent)" : "none",
      }}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        {/* Vong trang thai Plane Ring */}
        <button
          type="button"
          onClick={cycleStatus}
          title="Đổi trạng thái công việc"
          className="mt-0.5 flex h-[19px] w-[19px] flex-none cursor-pointer items-center justify-center rounded-full border-2 transition-transform active:scale-90"
          style={{
            borderColor: isDone
              ? "var(--pf-success)"
              : task.status === "in_progress"
                ? "var(--pf-accent)"
                : "var(--pf-muted)",
            backgroundColor: isDone ? "var(--pf-success)" : "transparent",
          }}
        >
          {isDone && <CheckCircle weight="BoldDuotone" size={13} color="#fff" />}
          {task.status === "in_progress" && (
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: "var(--pf-accent)" }} />
          )}
        </button>

        <div className="min-w-0 flex-1">
          {/* Tieu de cong viec */}
          <div className="flex items-center gap-2">
            <div
              className="text-[13.5px] font-semibold leading-snug"
              style={{ textDecoration: isDone ? "line-through" : "none" }}
            >
              {task.title}
            </div>
            {(reclassifyingTaskId === task.id || breakingDownTaskId === task.id) && (
              <span
                className="inline-flex flex-none items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold"
                style={{ backgroundColor: "rgba(139,92,246,0.14)", color: "var(--pf-purple)" }}
              >
                <AiSpinner size={10} />
                {breakingDownTaskId === task.id ? "AI đang tách 3 bước..." : "AI đang phân loại..."}
              </span>
            )}
          </div>

          {/* 1 dong metadata sieu gon: Nhom • P1 • MIT (neu bat) • Moc (neu co) • 1 #tag (+N) • Khoa gon */}
          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px]">
            {/* Nhom */}
            <div className="relative">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpenMenu(openMenu === "category" ? null : "category");
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 font-semibold transition-colors hover:bg-black/5"
                style={{ color: cat.color }}
              >
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: cat.color }} />
                {cat.label}
              </button>
              {openMenu === "category" && (
                <div
                  className="absolute left-0 top-6 z-40 flex min-w-[170px] flex-col gap-0.5 rounded-xl p-1.5 shadow-xl"
                  style={{
                    backgroundColor: "var(--pf-card)",
                    border: "1.5px solid var(--pf-border)",
                  }}
                >
                  <div
                    className="mb-1 border-b px-2 py-1 text-[10px] font-bold"
                    style={{ color: "var(--pf-muted)", borderColor: "var(--pf-border)" }}
                  >
                    Nhóm công việc
                  </div>
                  {TASK_CATEGORIES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => selectCategory(c.id)}
                      className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs font-semibold"
                      style={{
                        backgroundColor:
                          task.category === c.id ? "var(--pf-accent-soft)" : "transparent",
                        color: task.category === c.id ? "var(--pf-accent)" : "var(--pf-text)",
                      }}
                    >
                      <span className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: c.color }} />
                        {c.label}
                      </span>
                      {task.category === c.id && (
                        <CheckCircle weight="BoldDuotone" size={14} color="currentColor" />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <span className="opacity-30">•</span>

            {/* Uu tien P1-P4 */}
            <div className="relative">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpenMenu(openMenu === "priority" ? null : "priority");
                }}
                className="pf-mono inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 font-bold transition-colors hover:bg-black/5"
                style={{ color: pCol }}
              >
                <SignalBars priority={task.priority} color={pCol} />
                {task.priority}
              </button>
              {openMenu === "priority" && (
                <div
                  className="absolute left-0 top-6 z-40 flex min-w-[170px] flex-col gap-0.5 rounded-xl p-1.5 shadow-xl"
                  style={{
                    backgroundColor: "var(--pf-card)",
                    border: "1.5px solid var(--pf-border)",
                  }}
                >
                  <div
                    className="mb-1 border-b px-2 py-1 text-[10px] font-bold"
                    style={{ color: "var(--pf-muted)", borderColor: "var(--pf-border)" }}
                  >
                    Mức ưu tiên
                  </div>
                  {PRIORITY_META.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => selectPriority(p.id)}
                      className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs font-semibold"
                      style={{
                        backgroundColor:
                          task.priority === p.id ? "var(--pf-accent-soft)" : "transparent",
                        color: task.priority === p.id ? "var(--pf-accent)" : "var(--pf-text)",
                      }}
                    >
                      <span className="flex items-center gap-2">
                        <SignalBars priority={p.id} color={p.color} />
                        {p.label}
                      </span>
                      {task.priority === p.id && (
                        <CheckCircle weight="BoldDuotone" size={14} color="currentColor" />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Chi hien badge MIT khi dang duoc chon lam viec trong tam */}
            {task.is_mit && (
              <span
                className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10.5px] font-bold"
                style={{ backgroundColor: "var(--pf-accent-soft)", color: "var(--pf-accent)" }}
              >
                <Star weight="BoldDuotone" size={11} color="currentColor" />
                MIT
              </span>
            )}

            {/* Hien moc gio Timebox neu viec da duoc xep lich */}
            {task.timebox_start_min !== null && (
              <span
                className="pf-mono inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10.5px] font-semibold"
                style={{ backgroundColor: "var(--pf-sidebar)", color: "var(--pf-text)" }}
                title="Giờ đã xếp trên Trục giờ Timebox"
              >
                <ClockCircle weight="BoldDuotone" size={10} color="var(--pf-accent)" />
                {formatMinsToHHMM(task.timebox_start_min)}
              </span>
            )}

            {/* Hien nguoi dang cho phan hoi neu la viec Uy thac */}
            {task.waiting_for_person && (
              <span
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-semibold"
                style={{
                  backgroundColor: "color-mix(in srgb, #4f93d2 14%, transparent)",
                  color: "#4f93d2",
                }}
              >
                Chờ {task.waiting_for_person}
              </span>
            )}

            {/* Hien toi da 1 #the + (+N) de khong roi mat; bam mo popover chon nhieu the */}
            {primaryTag && (
              <div className="relative">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenMenu(openMenu === "tags" ? null : "tags");
                  }}
                  className="pf-mono inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 font-medium transition-colors hover:bg-black/5"
                  style={{ color: "var(--pf-muted)" }}
                  title={task.tags.map((t) => `#${t}`).join(" ")}
                >
                  #{primaryTag}
                  {extraTagCount > 0 && (
                    <span
                      className="rounded px-1 text-[10px] font-bold"
                      style={{ backgroundColor: "var(--pf-sidebar)" }}
                    >
                      +{extraTagCount}
                    </span>
                  )}
                </button>
                {openMenu === "tags" && (
                  <TagPopover
                    tags={task.tags}
                    newTag={newTag}
                    setNewTag={setNewTag}
                    onToggle={toggleTag}
                    onAdd={addCustomTag}
                  />
                )}
              </div>
            )}

            {/* Gom toan bo khoa BR-002 thanh 1 bieu tuong khoa gon (khong bay 3-4 pill hong) */}
            {visibleLocks.length > 0 && (
              <div className="relative">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenMenu(openMenu === "locks" ? null : "locks");
                  }}
                  title="Đang khóa sửa tay — bấm để xem hoặc mở khóa"
                  className="inline-flex cursor-pointer items-center gap-0.5 rounded px-1 py-0.5 text-[10.5px] font-semibold transition-colors hover:bg-black/5"
                  style={{ color: "var(--pf-muted)" }}
                >
                  <LockKeyhole weight="BoldDuotone" size={11} color="var(--pf-muted)" />
                  {visibleLocks.length > 1 && <span>{visibleLocks.length}</span>}
                </button>
                {openMenu === "locks" && (
                  <div
                    className="absolute left-0 top-6 z-40 flex min-w-[205px] flex-col gap-1 rounded-xl p-2 shadow-xl"
                    style={{
                      backgroundColor: "var(--pf-card)",
                      border: "1.5px solid var(--pf-border)",
                    }}
                  >
                    <div
                      className="border-b pb-1 text-[10px] font-bold"
                      style={{ color: "var(--pf-muted)", borderColor: "var(--pf-border)" }}
                    >
                      Khóa sửa tay (AI không ghi đè)
                    </div>
                    {visibleLocks.map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => void unlockTaskField(task.id, f)}
                        className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-1 text-left text-[11.5px] font-semibold hover:bg-black/5"
                      >
                        <span>{LOCK_LABELS[f] ?? f}</span>
                        <span className="text-[10.5px]" style={{ color: "var(--pf-accent)" }}>
                          Mở khóa
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Cum thao tac gon ben phai: Chip thoi luong du kien + Sao MIT + Nut Tuy chon (...) */}
      {!compact && (
        <div className="relative flex flex-none items-center gap-1">
          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setCustomMins(String(task.estimate_minutes ?? 30));
                setOpenMenu(openMenu === "duration" ? null : "duration");
              }}
              title="Thời lượng dự kiến (tính vào tải ngày & giờ kết thúc trên Trục giờ) — bấm để đổi"
              className="pf-mono inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg px-2 text-[11px] font-bold transition-colors hover:brightness-95"
              style={{
                backgroundColor:
                  openMenu === "duration" ? "var(--pf-accent-soft)" : "var(--pf-sidebar)",
                color: openMenu === "duration" ? "var(--pf-accent)" : "var(--pf-text)",
              }}
            >
              <ClockCircle
                weight="BoldDuotone"
                size={12}
                color={openMenu === "duration" ? "var(--pf-accent)" : "var(--pf-muted)"}
              />
              {formatDurationLabel(task.estimate_minutes)}
            </button>
            {openMenu === "duration" && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute right-0 top-8 z-40 flex w-[238px] flex-col gap-2 rounded-xl p-2.5 shadow-xl"
                style={{
                  backgroundColor: "var(--pf-card)",
                  border: "1.5px solid var(--pf-border)",
                }}
              >
                <div className="border-b pb-1.5" style={{ borderColor: "var(--pf-border)" }}>
                  <div className="text-[11px] font-bold">Thời lượng dự kiến</div>
                  <div className="text-[10px]" style={{ color: "var(--pf-muted)" }}>
                    Tính vào tải ngày & khung giờ trên Trục giờ
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {DURATION_QUICK_OPTIONS.map((m) => {
                    const active = (task.estimate_minutes ?? 30) === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setExactMinutes(m)}
                        className="pf-mono cursor-pointer rounded-lg px-1.5 py-1 text-[11px] font-bold"
                        style={{
                          backgroundColor: active ? "var(--pf-accent)" : "var(--pf-bg)",
                          color: active ? "var(--pf-accent-fg)" : "var(--pf-text)",
                          border: `1px solid ${active ? "var(--pf-accent)" : "var(--pf-border)"}`,
                        }}
                      >
                        {formatDurationLabel(m)}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => stepMinutes(-15)}
                    className="pf-mono cursor-pointer rounded-lg px-2 py-1 text-[11px] font-bold"
                    style={{ backgroundColor: "var(--pf-sidebar)" }}
                  >
                    -15p
                  </button>
                  <button
                    type="button"
                    onClick={() => stepMinutes(15)}
                    className="pf-mono cursor-pointer rounded-lg px-2 py-1 text-[11px] font-bold"
                    style={{ backgroundColor: "var(--pf-sidebar)" }}
                  >
                    +15p
                  </button>
                  <form
                    className="flex min-w-0 flex-1 gap-1"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const val = Number(customMins);
                      if (Number.isFinite(val) && val > 0) setExactMinutes(val);
                    }}
                  >
                    <input
                      type="number"
                      min={15}
                      max={1440}
                      step={5}
                      value={customMins}
                      onChange={(e) => setCustomMins(e.target.value)}
                      className="pf-mono min-w-0 flex-1 rounded-lg px-1.5 py-1 text-center text-[11px] font-bold outline-none"
                      style={{
                        backgroundColor: "var(--pf-bg)",
                        border: "1px solid var(--pf-border)",
                      }}
                    />
                    <button
                      type="submit"
                      className="cursor-pointer rounded-lg px-2 py-1 text-[10.5px] font-bold"
                      style={{
                        backgroundColor: "var(--pf-accent)",
                        color: "var(--pf-accent-fg)",
                      }}
                    >
                      Lưu
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() =>
              void manualUpdateTask(
                { id: task.id, is_mit: !task.is_mit },
                !task.is_mit ? "Đã gắn việc trọng tâm (MIT)" : "Đã gỡ nhãn MIT",
              )
            }
            title={task.is_mit ? "Gỡ nhãn trọng tâm (MIT)" : "Đánh dấu việc trọng tâm (MIT)"}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg transition-colors hover:bg-black/5"
            style={{
              backgroundColor: task.is_mit ? "var(--pf-accent-soft)" : "transparent",
            }}
          >
            <Star
              weight="BoldDuotone"
              size={15}
              color={task.is_mit ? "#c96442" : "#9c9488"}
            />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setOpenMenu(openMenu === "more" ? null : "more");
            }}
            title="Tùy chọn: Ma trận, Mốc, #Thẻ, AI phân lại, Pomodoro, Xóa"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-sm font-bold transition-colors hover:bg-black/5"
            style={{ color: "var(--pf-muted)" }}
          >
            ⋯
          </button>

          {/* Popover Tuy chon tong hop (...) */}
          {openMenu === "more" && (
            <div
              className="absolute right-0 top-8 z-40 flex w-[235px] flex-col gap-1 rounded-xl p-2 shadow-xl"
              style={{
                backgroundColor: "var(--pf-card)",
                border: "1.5px solid var(--pf-border)",
              }}
            >
              <div className="px-2 pt-0.5 text-[10px] font-bold" style={{ color: "var(--pf-muted)" }}>
                Ô Ma trận • Hiện tại: {qMeta.label}
              </div>
              <div className="grid grid-cols-2 gap-1 pb-1.5">
                {(["do_now", "schedule", "delegate", "eliminate", "someday"] as const).map(
                  (qk) => {
                    const qm = QUADRANT_META[qk];
                    const active = task.quadrant === qk;
                    return (
                      <button
                        key={qk}
                        type="button"
                        onClick={() => selectQuadrant(qk)}
                        className="flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold"
                        style={{
                          backgroundColor: active ? "var(--pf-accent-soft)" : "var(--pf-bg)",
                          color: active ? "var(--pf-accent)" : "var(--pf-text)",
                        }}
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: qm.color }}
                        />
                        {qm.label}
                      </button>
                    );
                  },
                )}
              </div>

              <div
                className="flex flex-col gap-0.5 border-t pt-1.5"
                style={{ borderColor: "var(--pf-border)" }}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenMenu("tags");
                  }}
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-semibold hover:bg-black/5"
                >
                  <span className="pf-mono w-3.5 text-center font-bold">#</span>
                  Quản lý #Thẻ ({task.tags.length})
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    void reclassifyTask(task.id);
                  }}
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-semibold hover:bg-black/5"
                  style={{ color: "#7c3aed" }}
                >
                  <MagicStick3 weight="BoldDuotone" size={14} color="#7c3aed" />
                  AI phân loại lại
                </button>

                <button
                  type="button"
                  disabled={breakingDownTaskId === task.id}
                  onClick={() => {
                    setOpenMenu(null);
                    void breakDownTask(task.id);
                  }}
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-semibold hover:bg-black/5 disabled:opacity-50"
                  style={{ color: "#7c3aed" }}
                >
                  <MagicStick3 weight="BoldDuotone" size={14} color="#7c3aed" />
                  AI tách 3 bước nhỏ (X5)
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    setPomoTaskTitle(task.title);
                    pushToast(`Đã nạp Pomodoro cho "${task.title}"`);
                  }}
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-semibold hover:bg-black/5"
                >
                  <ClockCircle weight="BoldDuotone" size={14} color="#d98a3c" />
                  Chạy Pomodoro
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    void softDeleteTask(task.id);
                  }}
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-semibold hover:bg-black/5"
                  style={{ color: "var(--pf-danger)" }}
                >
                  <TrashBinTrash weight="BoldDuotone" size={14} color="currentColor" />
                  Xóa công việc
                </button>
              </div>
            </div>
          )}

          {/* Khi mo The tu menu (...) ma the chua co #The ben trai */}
          {!primaryTag && openMenu === "tags" && (
            <div className="absolute right-0 top-8 z-40">
              <TagPopover
                tags={task.tags}
                newTag={newTag}
                setNewTag={setNewTag}
                onToggle={toggleTag}
                onAdd={addCustomTag}
                inline
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function TagPopover({
  tags,
  newTag,
  setNewTag,
  onToggle,
  onAdd,
  inline = false,
}: {
  tags: string[];
  newTag: string;
  setNewTag: (v: string) => void;
  onToggle: (t: string) => void;
  onAdd: (t: string) => void;
  inline?: boolean;
}) {
  return (
    <div
      className={`${inline ? "" : "absolute left-0 top-6 z-40"} flex w-[240px] flex-col gap-2 rounded-xl p-2 shadow-xl`}
      style={{
        backgroundColor: "var(--pf-card)",
        border: "1.5px solid var(--pf-border)",
      }}
    >
      <div className="text-[10px] font-bold" style={{ color: "var(--pf-muted)" }}>
        Chọn hoặc thêm #Thẻ
      </div>
      <div className="flex flex-wrap gap-1">
        {Array.from(new Set([...tags, ...PRESET_TAGS])).map((g) => {
          const active = tags.includes(g);
          return (
            <button
              key={g}
              type="button"
              onClick={() => onToggle(g)}
              className="pf-mono cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-semibold"
              style={{
                border: `1px solid ${active ? "var(--pf-accent)" : "var(--pf-border)"}`,
                backgroundColor: active ? "var(--pf-accent-soft)" : "var(--pf-bg)",
                color: active ? "var(--pf-accent)" : "var(--pf-text)",
              }}
            >
              #{g}
            </button>
          );
        })}
      </div>
      <form
        className="flex gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          onAdd(newTag);
        }}
      >
        <input
          value={newTag}
          onChange={(e) => setNewTag(e.target.value)}
          placeholder="+ Thẻ mới (Enter)..."
          className="min-w-0 flex-1 rounded-lg px-2 py-1 text-[11.5px] outline-none"
          style={{
            backgroundColor: "var(--pf-bg)",
            border: "1px solid var(--pf-border)",
          }}
        />
        <button
          type="submit"
          className="cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold"
          style={{
            backgroundColor: "var(--pf-accent)",
            color: "var(--pf-accent-fg)",
          }}
        >
          Thêm
        </button>
      </form>
    </div>
  );
}
