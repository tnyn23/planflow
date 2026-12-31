// Man hinh Ke hoach Tuan: Ma tran Eisenhower 2x2 keo-tha (Drag & Drop) + Form inline @NguoiLienQuan (WA1) + #someday (PK2)
import { useState } from "react";

import { SliderVertical, UsersGroupRounded } from "../../components/icons/SolarIcons";
import { tr } from "../../lib/i18n";
import { usePlanFlowStore } from "../../store/usePlanFlowStore";
import { TaskCard } from "../daily/TaskCard";

const QUADRANTS = [
  { key: "do_now", label: "Làm ngay • Quan trọng & Khẩn", enLabel: "Do Now • Urgent & Important", color: "var(--pf-p1)" },
  { key: "schedule", label: "Lên lịch • Quan trọng", enLabel: "Schedule • Important", color: "var(--pf-p2)" },
  { key: "delegate", label: "Ủy thác • Đang chờ ai (WA1)", enLabel: "Delegate • Waiting On (WA1)", color: "var(--pf-p3)" },
  { key: "eliminate", label: "Loại bỏ • Ưu tiên thấp", enLabel: "Eliminate • Low Priority", color: "var(--pf-p4)" },
] as const;

export function WeeklyView() {
  const {
    settings,
    weekTasks,
    weeklyWaitingOnly,
    selectedDate,
    setWeeklyWaitingOnly,
    manualUpdateTask,
  } = usePlanFlowStore();

  const [dragOverZone, setDragOverZone] = useState<string | null>(null);
  const [editingWaitId, setEditingWaitId] = useState<string | null>(null);
  const [waitDraft, setWaitDraft] = useState("");

  const source = weeklyWaitingOnly
    ? weekTasks.filter((t) => Boolean(t.waiting_for_person))
    : weekTasks;

  const somedayItems = weekTasks.filter((t) => t.quadrant === "someday");

  const openWaitEditor = (taskId: string, current: string | null) => {
    if (editingWaitId === taskId) {
      setEditingWaitId(null);
      return;
    }
    setEditingWaitId(taskId);
    setWaitDraft(current ?? "");
  };

  const saveWaiting = (taskId: string) => {
    const clean = waitDraft.trim().replace(/^@/, "");
    setEditingWaitId(null);
    void manualUpdateTask(
      { id: taskId, waiting_for_person: clean || null, quadrant: "delegate" },
      clean ? `Đã gắn chờ phản hồi @${clean}` : "Đã xóa người chờ phản hồi",
    );
  };

  const handleDropToQuadrant = (targetQuadrant: string, e: React.DragEvent) => {
    e.preventDefault();
    setDragOverZone(null);
    const taskId = e.dataTransfer.getData("text/plain");
    if (!taskId) return;
    const target = weekTasks.find((t) => t.id === taskId);
    if (!target || target.quadrant === targetQuadrant) return;
    const lbl = QUADRANTS.find((q) => q.key === targetQuadrant)?.label ?? targetQuadrant;
    void manualUpdateTask(
      {
        id: taskId,
        quadrant: targetQuadrant,
        planned_date: targetQuadrant === "someday" ? null : target.planned_date ?? selectedDate,
      },
      targetQuadrant === "someday"
        ? `Đã chuyển "${target.title}" vào #someday`
        : `Đã kéo "${target.title}" sang "${lbl}"`,
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="pf-card flex flex-wrap items-center justify-between gap-2 p-3.5">
        <div className="flex items-center gap-2 text-sm font-bold">
          <SliderVertical weight="BoldDuotone" size={18} color="#4f93d2" />
          {tr(settings.language, "weekly.title")}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setWeeklyWaitingOnly(false)}
            className="cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold"
            style={
              !weeklyWaitingOnly
                ? { backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }
                : { backgroundColor: "var(--pf-sidebar)" }
            }
          >
            {tr(settings.language, "weekly.all")}
          </button>
          <button
            type="button"
            onClick={() => setWeeklyWaitingOnly(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold"
            style={
              weeklyWaitingOnly
                ? { backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }
                : { backgroundColor: "var(--pf-sidebar)" }
            }
          >
            <UsersGroupRounded weight="BoldDuotone" size={15} color="currentColor" />
            {tr(settings.language, "weekly.waitingOnly")}
          </button>
        </div>
      </div>

      <div className="text-[11px]" style={{ color: "var(--pf-muted)" }}>
        Mẹo: Kéo thả trực tiếp thẻ công việc giữa 4 ô ma trận hoặc xuống bãi đậu #someday (giữ đúng khóa sửa tay BR-002).
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {QUADRANTS.map((q) => {
          const items = source.filter((t) => t.quadrant === q.key);
          const isOver = dragOverZone === q.key;
          return (
            <div
              key={q.key}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverZone(q.key);
              }}
              onDragLeave={() => {
                if (dragOverZone === q.key) setDragOverZone(null);
              }}
              onDrop={(e) => handleDropToQuadrant(q.key, e)}
              className="pf-card flex flex-col gap-2.5 p-4 transition-all"
              style={
                isOver
                  ? {
                      borderColor: q.color,
                      backgroundColor: "var(--pf-accent-soft)",
                    }
                  : undefined
              }
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[13.5px] font-bold">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: q.color }}
                  />
                  {settings.language === "en" ? q.enLabel : q.label}
                </span>
                <span className="pf-mono text-xs" style={{ color: "var(--pf-muted)" }}>
                  {items.length}
                </span>
              </div>

              {items.length > 0 ? (
                items.map((t) => (
                  <div
                    key={t.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/plain", t.id);
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    className="flex cursor-grab flex-col gap-1 active:cursor-grabbing"
                  >
                    <TaskCard task={t} compact />
                    {q.key === "delegate" && (
                      <div className="flex flex-col gap-1.5 pl-1">
                        <button
                          type="button"
                          onClick={() => openWaitEditor(t.id, t.waiting_for_person)}
                          className="w-fit cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-bold"
                          style={{
                            backgroundColor: "rgba(79,147,210,0.16)",
                            color: "#4f93d2",
                          }}
                        >
                          {t.waiting_for_person
                            ? `@${t.waiting_for_person} • Chờ ${t.waiting_days ?? 0} ngày`
                            : "+ Gắn @NgườiLiênQuan"}
                        </button>
                        {editingWaitId === t.id && (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              saveWaiting(t.id);
                            }}
                            className="flex flex-wrap items-center gap-1.5"
                          >
                            <input
                              autoFocus
                              value={waitDraft}
                              onChange={(e) => setWaitDraft(e.target.value)}
                              placeholder="VD: Nam, Linh, thầy Tuấn..."
                              className="min-w-[140px] flex-1 rounded-lg px-2.5 py-1 text-xs outline-none"
                              style={{
                                backgroundColor: "var(--pf-bg)",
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
                            <button
                              type="button"
                              onClick={() => setEditingWaitId(null)}
                              className="cursor-pointer rounded-lg px-2 py-1 text-[11px] font-semibold"
                              style={{ backgroundColor: "var(--pf-sidebar)" }}
                            >
                              Hủy
                            </button>
                          </form>
                        )}
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <div className="py-5 text-center text-xs" style={{ color: "var(--pf-muted)" }}>
                  Kéo thẻ vào đây hoặc để trống
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Bai dau #someday (PK2) */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOverZone("someday");
        }}
        onDragLeave={() => {
          if (dragOverZone === "someday") setDragOverZone(null);
        }}
        onDrop={(e) => handleDropToQuadrant("someday", e)}
        className="pf-card flex flex-col gap-3 p-4 transition-all"
        style={
          dragOverZone === "someday"
            ? { borderColor: "var(--pf-purple)", backgroundColor: "var(--pf-accent-soft)" }
            : undefined
        }
      >
        <div className="flex items-center justify-between">
          <b className="text-sm">{tr(settings.language, "weekly.someday")}</b>
          <span className="pf-mono text-xs" style={{ color: "var(--pf-muted)" }}>
            {somedayItems.length}
          </span>
        </div>
        {somedayItems.length > 0 ? (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {somedayItems.map((t) => (
              <div
                key={t.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", t.id);
                  e.dataTransfer.effectAllowed = "move";
                }}
                className="flex cursor-grab flex-col gap-1.5 active:cursor-grabbing"
              >
                <TaskCard task={t} compact />
                <button
                  type="button"
                  onClick={() =>
                    void manualUpdateTask(
                      { id: t.id, quadrant: "do_now", planned_date: selectedDate },
                      `Đã kéo "${t.title}" vào Hôm nay`,
                    )
                  }
                  className="w-fit cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold"
                  style={{ backgroundColor: "var(--pf-accent-soft)", color: "var(--pf-accent)" }}
                >
                  → Kéo vào Hôm nay
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-xs" style={{ color: "var(--pf-muted)" }}>
            Chưa có mục #someday.
          </div>
        )}
      </div>
    </div>
  );
}
