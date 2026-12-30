// Man hinh Ke hoach Tuan: Ma tran Eisenhower 2x2 + Bo loc Dang cho ai (WA1) + Bai dau #someday (PK2)
import { SliderVertical, UsersGroupRounded } from "../../components/icons/SolarIcons";
import { usePlanFlowStore } from "../../store/usePlanFlowStore";
import { TaskCard } from "../daily/TaskCard";

const QUADRANTS = [
  { key: "do_now", label: "Làm ngay • Quan trọng & Khẩn", color: "var(--pf-p1)" },
  { key: "schedule", label: "Lên lịch • Quan trọng", color: "var(--pf-p2)" },
  { key: "delegate", label: "Ủy thác • Đang chờ ai (WA1)", color: "var(--pf-p3)" },
  { key: "eliminate", label: "Loại bỏ • Ưu tiên thấp", color: "var(--pf-p4)" },
] as const;

export function WeeklyView() {
  const {
    weekTasks,
    weeklyWaitingOnly,
    selectedDate,
    setWeeklyWaitingOnly,
    manualUpdateTask,
  } = usePlanFlowStore();

  const source = weeklyWaitingOnly
    ? weekTasks.filter((t) => Boolean(t.waiting_for_person))
    : weekTasks;

  const somedayItems = weekTasks.filter((t) => t.quadrant === "someday");

  const assignWaiting = (taskId: string, current: string | null) => {
    const name = window.prompt(
      "Nhập tên @NgườiLiênQuan đang chờ phản hồi (để trống để xóa):",
      current ?? "Minh",
    );
    if (name === null) return;
    const clean = name.trim().replace(/^@/, "");
    void manualUpdateTask(
      { id: taskId, waiting_for_person: clean || null, quadrant: "delegate" },
      clean ? `Đã gắn chờ phản hồi @${clean}` : "Đã xóa người chờ phản hồi",
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="pf-card flex flex-wrap items-center justify-between gap-2 p-3.5">
        <div className="flex items-center gap-2 text-sm font-bold">
          <SliderVertical weight="BoldDuotone" size={18} color="#4f93d2" />
          Kế hoạch Tuần • Ma trận Eisenhower 2×2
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
            Tất cả tuần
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
            Đang chờ phản hồi (WA1)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {QUADRANTS.map((q) => {
          const items = source.filter((t) => t.quadrant === q.key);
          return (
            <div key={q.key} className="pf-card flex flex-col gap-2.5 p-4">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[13.5px] font-bold">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: q.color }}
                  />
                  {q.label}
                </span>
                <span className="pf-mono text-xs" style={{ color: "var(--pf-muted)" }}>
                  {items.length}
                </span>
              </div>

              {items.length > 0 ? (
                items.map((t) => (
                  <div key={t.id} className="flex flex-col gap-1">
                    <TaskCard task={t} compact />
                    {q.key === "delegate" && (
                      <div className="pl-1">
                        <button
                          type="button"
                          onClick={() => assignWaiting(t.id, t.waiting_for_person)}
                          className="cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-bold"
                          style={{
                            backgroundColor: "rgba(79,147,210,0.16)",
                            color: "#4f93d2",
                          }}
                        >
                          {t.waiting_for_person
                            ? `@${t.waiting_for_person} • Chờ ${t.waiting_days ?? 0} ngày`
                            : "+ Gắn @NgườiLiênQuan"}
                        </button>
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <div className="py-5 text-center text-xs" style={{ color: "var(--pf-muted)" }}>
                  Trống
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Bai dau #someday (PK2) */}
      <div className="pf-card flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between">
          <b className="text-sm">Bãi đậu Ý tưởng #someday (PK2)</b>
          <span className="pf-mono text-xs" style={{ color: "var(--pf-muted)" }}>
            {somedayItems.length}
          </span>
        </div>
        {somedayItems.length > 0 ? (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {somedayItems.map((t) => (
              <div key={t.id} className="flex flex-col gap-1.5">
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
