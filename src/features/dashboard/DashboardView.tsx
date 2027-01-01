// Man hinh Tong quan Bento 3E (7-5 / 4-4-4): Tieu diem & Viec + Radar 5 mang loc cheo + Nhip do 7 ngay + Lich hen + Ghi chu
import { useMemo, useState } from "react";

import {
  Calendar,
  CheckCircle,
  DocumentText,
  Restart,
  Star,
  Widget2,
} from "../../components/icons/SolarIcons";
import {
  buildSevenDayRhythm,
  computeFiveAreaBalance,
  describeCountdown,
  formatViDate,
  PAPER_THEMES,
  TASK_CATEGORIES,
} from "../../lib/helpers";
import type { TaskCategory } from "../../lib/ipc";
import { formatDurationLabel, formatMinsToHHMM } from "../../lib/timebox";
import { formatLocalIsoDate, usePlanFlowStore } from "../../store/usePlanFlowStore";

type TaskTabId = "mit" | "today" | "overdue";
type RadarViewMode = "radar" | "bars";

function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export function DashboardView() {
  const {
    dayTasks,
    weekTasks,
    selectedDate,
    extras,
    setActiveTab,
    setSelectedDate,
    setActiveNoteId,
    manualUpdateTask,
    rolloverYesterday,
  } = usePlanFlowStore();

  const todayIso = formatLocalIsoDate(new Date());

  const [taskTab, setTaskTab] = useState<TaskTabId>("mit");
  const [radarView, setRadarView] = useState<RadarViewMode>("radar");
  const [selectedArea, setSelectedArea] = useState<TaskCategory | null>(null);
  const [selectedBarIso, setSelectedBarIso] = useState<string>(todayIso);

  // Luon lay danh sach viec cua ngay hom nay ke ca khi dang xem ngay khac o trang Ke hoach
  const todayTasks = useMemo(() => {
    const fromWeek = weekTasks.filter(
      (t) => t.planned_date === todayIso && t.status !== "archived",
    );
    if (fromWeek.length > 0 || weekTasks.length > 0) return fromWeek;
    return selectedDate === todayIso
      ? dayTasks.filter((t) => t.status !== "archived")
      : [];
  }, [weekTasks, dayTasks, selectedDate, todayIso]);

  const todayMits = useMemo(
    () => todayTasks.filter((t) => t.is_mit),
    [todayTasks],
  );

  const overdueTasks = useMemo(
    () =>
      weekTasks
        .filter(
          (t) =>
            t.planned_date !== null &&
            t.planned_date < todayIso &&
            t.status !== "done" &&
            t.status !== "archived",
        )
        .sort((a, b) => (a.planned_date ?? "").localeCompare(b.planned_date ?? "")),
    [weekTasks, todayIso],
  );

  const balance = useMemo(
    () => computeFiveAreaBalance(weekTasks),
    [weekTasks],
  );

  const sevenDays = useMemo(
    () => buildSevenDayRhythm(weekTasks, todayIso),
    [weekTasks, todayIso],
  );

  const selectedDayBar = useMemo(
    () =>
      sevenDays.find((d) => d.iso === selectedBarIso) ??
      sevenDays.find((d) => d.isToday) ??
      sevenDays[0],
    [sevenDays, selectedBarIso],
  );

  const upcomingMarkers = useMemo(
    () =>
      [...extras.calMarkers]
        .filter((mk) => mk.date >= todayIso)
        .sort((a, b) => a.date.localeCompare(b.date) || (a.time || "").localeCompare(b.time || ""))
        .slice(0, 4),
    [extras.calMarkers, todayIso],
  );

  const recentNotes = useMemo(() => extras.notes.slice(0, 4), [extras.notes]);

  const visibleTasks = useMemo(() => {
    const base =
      selectedArea !== null
        ? weekTasks.filter(
            (t) => t.category === selectedArea && t.status !== "archived",
          )
        : taskTab === "mit"
          ? todayMits
          : taskTab === "today"
            ? todayTasks
            : overdueTasks;

    if (taskTab === "overdue" && selectedArea === null) return base;
    return [...base].sort((a, b) => {
      const aDone = a.status === "done";
      const bDone = b.status === "done";
      if (aDone !== bDone) return aDone ? 1 : -1;
      return (a.timebox_start_min ?? 9999) - (b.timebox_start_min ?? 9999);
    });
  }, [selectedArea, weekTasks, taskTab, todayMits, todayTasks, overdueTasks]);

  const activeAreaMeta = selectedArea
    ? balance.areas.find((a) => a.id === selectedArea) ?? null
    : null;

  const toggleArea = (id: TaskCategory) => {
    setSelectedArea((prev) => (prev === id ? null : id));
  };

  const openDayInDaily = (iso: string) => {
    void setSelectedDate(iso);
    setActiveTab("daily");
  };

  const handleRolloverAll = async () => {
    await setSelectedDate(todayIso);
    await rolloverYesterday();
  };

  // Thong so SVG ngu giac Radar 5 mang
  const radarSize = 204;
  const cx = radarSize / 2;
  const cy = radarSize / 2 + 2;
  const rMax = 62;
  const labelPad = 27;

  const gridPolys = [0.33, 0.66, 1].map((f) =>
    balance.areas
      .map((_, i) => {
        const ang = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
        return `${(cx + f * rMax * Math.cos(ang)).toFixed(1)},${(cy + f * rMax * Math.sin(ang)).toFixed(1)}`;
      })
      .join(" "),
  );

  const dataPoints = balance.areas.map((area, i) => {
    const ang = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    const r = (Math.max(area.total > 0 ? 8 : 4, area.pct) / 100) * rMax;
    return {
      area,
      x: cx + r * Math.cos(ang),
      y: cy + r * Math.sin(ang),
      spokeX: cx + rMax * Math.cos(ang),
      spokeY: cy + rMax * Math.sin(ang),
      labelX: cx + (rMax + labelPad) * Math.cos(ang),
      labelY: cy + (rMax + (labelPad - 5)) * Math.sin(ang) + 3,
    };
  });

  const isOverdueMode = selectedArea === null && taskTab === "overdue";

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Hang 1 - Trai (7 cot): Tieu diem & Viec + chip loc cheo tu Radar */}
      <section className="pf-card flex min-w-0 flex-col p-4 lg:col-span-7">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold">
            <Star weight="BoldDuotone" size={17} color="var(--pf-accent)" />
            Tiêu điểm &amp; Việc
          </h2>

          <div
            className="inline-flex rounded-lg p-0.5"
            style={{
              backgroundColor: "var(--pf-sidebar)",
              border: "1px solid var(--pf-border)",
            }}
            role="tablist"
            aria-label="Lọc danh sách việc"
          >
            {(
              [
                { id: "mit", label: `MIT (${todayMits.length})` },
                { id: "today", label: `Hôm nay (${todayTasks.length})` },
                { id: "overdue", label: `Tồn (${overdueTasks.length})` },
              ] as const
            ).map((tab) => {
              const active = selectedArea === null && taskTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setSelectedArea(null);
                    setTaskTab(tab.id);
                  }}
                  className="cursor-pointer rounded-md px-2.5 py-1 text-[11.5px] font-bold transition-colors"
                  style={{
                    backgroundColor: active ? "var(--pf-card)" : "transparent",
                    color: active ? "var(--pf-text)" : "var(--pf-muted)",
                    boxShadow: active ? "var(--pf-surface-shadow)" : "none",
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {activeAreaMeta && (
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold"
              style={{
                backgroundColor: `color-mix(in srgb, ${activeAreaMeta.color} 14%, var(--pf-card))`,
                color: activeAreaMeta.color,
                border: `1px solid color-mix(in srgb, ${activeAreaMeta.color} 35%, transparent)`,
              }}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: activeAreaMeta.color }}
              />
              Đang lọc: {activeAreaMeta.label} ({visibleTasks.length})
              <button
                type="button"
                onClick={() => setSelectedArea(null)}
                aria-label="Xóa bộ lọc mảng"
                className="ml-0.5 cursor-pointer font-extrabold opacity-80 hover:opacity-100"
              >
                ×
              </button>
            </span>
          </div>
        )}

        {isOverdueMode && overdueTasks.length > 0 && (
          <div
            className="mb-2.5 flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[11.5px]"
            style={{
              backgroundColor: "var(--pf-accent-soft)",
              border: "1px solid color-mix(in srgb, var(--pf-accent) 28%, transparent)",
            }}
          >
            <span className="flex items-center gap-1.5 font-semibold">
              <Restart weight="BoldDuotone" size={14} color="var(--pf-accent)" />
              Còn {overdueTasks.length} việc tồn chưa hoàn thành từ trước hôm nay
            </span>
            <button
              type="button"
              onClick={() => void handleRolloverAll()}
              className="shrink-0 cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold"
              style={{
                backgroundColor: "var(--pf-accent)",
                color: "var(--pf-accent-fg)",
              }}
            >
              Dời tất cả
            </button>
          </div>
        )}

        <div className="flex flex-1 flex-col gap-2">
          {visibleTasks.length > 0 ? (
            visibleTasks.slice(0, 6).map((task) => {
              const isDone = task.status === "done";
              const cat = TASK_CATEGORIES.find((c) => c.id === task.category);
              const catColor = cat?.color ?? "var(--pf-muted)";
              return (
                <div
                  key={task.id}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 transition-colors"
                  style={{
                    backgroundColor: isDone
                      ? "color-mix(in srgb, var(--pf-success) 10%, var(--pf-card))"
                      : "var(--pf-bg)",
                    border: `1px solid ${
                      isDone
                        ? "color-mix(in srgb, var(--pf-success) 26%, transparent)"
                        : "var(--pf-border)"
                    }`,
                    opacity: isDone ? 0.68 : 1,
                  }}
                >
                  {isOverdueMode ? (
                    <button
                      type="button"
                      onClick={() =>
                        void manualUpdateTask(
                          {
                            id: task.id,
                            planned_date: todayIso,
                            timebox_start_min: null,
                          },
                          `Đã dời "${task.title}" sang hôm nay`,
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
                  ) : (
                    <button
                      type="button"
                      aria-label={isDone ? "Mở lại công việc" : "Đánh dấu hoàn thành"}
                      onClick={() =>
                        void manualUpdateTask(
                          { id: task.id, status: isDone ? "todo" : "done" },
                          isDone
                            ? `Đã mở lại "${task.title}"`
                            : `Hoàn thành "${task.title}"`,
                        )
                      }
                      className="grid h-5 w-5 shrink-0 cursor-pointer place-items-center rounded-full"
                      style={
                        isDone
                          ? { color: "var(--pf-success)" }
                          : {
                              border: "1.8px solid var(--pf-muted)",
                              backgroundColor: "var(--pf-card)",
                            }
                      }
                    >
                      {isDone && (
                        <CheckCircle weight="BoldDuotone" size={18} color="currentColor" />
                      )}
                    </button>
                  )}

                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => openDayInDaily(task.planned_date ?? todayIso)}
                      className="block w-full cursor-pointer truncate text-left text-[12.5px] font-semibold hover:underline"
                      style={{
                        textDecoration: isDone ? "line-through" : undefined,
                        color: isDone ? "var(--pf-muted)" : "var(--pf-text)",
                      }}
                    >
                      {task.title}
                    </button>
                    <div
                      className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10.5px]"
                      style={{ color: "var(--pf-muted)" }}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: catColor }}
                      />
                      <span>{cat?.label ?? task.category}</span>
                      <span>·</span>
                      <span className="pf-mono">
                        {formatDurationLabel(task.estimate_minutes)}
                      </span>
                      <span>·</span>
                      <span className="pf-mono font-bold">{task.priority}</span>
                      {task.planned_date && (isOverdueMode || selectedArea !== null) && (
                        <>
                          <span>·</span>
                          <span className="pf-mono">{formatViDate(task.planned_date)}</span>
                        </>
                      )}
                    </div>
                  </div>

                  {task.is_mit && (
                    <span
                      className="shrink-0 rounded px-1.5 py-0.5 text-[9.5px] font-extrabold"
                      style={{
                        backgroundColor: "var(--pf-accent-soft)",
                        color: "var(--pf-accent)",
                      }}
                    >
                      MIT
                    </span>
                  )}

                  {!isOverdueMode && task.timebox_start_min !== null && (
                    <span
                      className="pf-mono shrink-0 text-[11px] font-semibold"
                      style={{ color: "var(--pf-muted)" }}
                    >
                      {formatMinsToHHMM(task.timebox_start_min)}
                    </span>
                  )}
                </div>
              );
            })
          ) : (
            <div
              className="flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-8 text-center text-xs"
              style={{ borderColor: "var(--pf-border)", color: "var(--pf-muted)" }}
            >
              <span>
                {activeAreaMeta
                  ? `Chưa có công việc nào thuộc mảng ${activeAreaMeta.label}.`
                  : taskTab === "mit"
                    ? "Chưa gắn việc trọng tâm MIT nào cho hôm nay."
                    : taskTab === "today"
                      ? "Hôm nay chưa có công việc nào."
                      : "Tuyệt vời — không có việc tồn nào từ các ngày trước."}
              </span>
              {!activeAreaMeta && taskTab === "mit" && todayTasks.length > 0 && (
                <button
                  type="button"
                  onClick={() => setTaskTab("today")}
                  className="cursor-pointer rounded-lg px-3 py-1 text-[11.5px] font-bold"
                  style={{
                    backgroundColor: "var(--pf-accent-soft)",
                    color: "var(--pf-accent)",
                  }}
                >
                  Xem việc hôm nay ({todayTasks.length})
                </button>
              )}
            </div>
          )}
        </div>

        <div
          className="mt-3 flex items-center justify-between border-t pt-2.5 text-[11.5px]"
          style={{ borderColor: "var(--pf-border)", color: "var(--pf-muted)" }}
        >
          <span>
            {visibleTasks.length > 6
              ? `Đang hiện 6/${visibleTasks.length} việc`
              : `${visibleTasks.length} việc`}
          </span>
          <button
            type="button"
            onClick={() => openDayInDaily(todayIso)}
            className="cursor-pointer font-bold hover:underline"
            style={{ color: "var(--pf-accent)" }}
          >
            Mở trang Hôm nay →
          </button>
        </div>
      </section>

      {/* Hang 1 - Phai (5 cot): Can bang 5 mang (Radar | Thanh) loc cheo */}
      <section className="pf-card flex min-w-0 flex-col p-4 lg:col-span-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold">
            <Widget2 weight="BoldDuotone" size={17} color="var(--pf-accent)" />
            Cân bằng 5 Mảng
          </h2>

          <div
            className="inline-flex rounded-lg p-0.5"
            style={{
              backgroundColor: "var(--pf-sidebar)",
              border: "1px solid var(--pf-border)",
            }}
          >
            {(
              [
                { id: "radar", label: "Radar" },
                { id: "bars", label: "Thanh" },
              ] as const
            ).map((v) => {
              const active = radarView === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setRadarView(v.id)}
                  className="cursor-pointer rounded-md px-2.5 py-1 text-[11.5px] font-bold transition-colors"
                  style={{
                    backgroundColor: active ? "var(--pf-card)" : "transparent",
                    color: active ? "var(--pf-text)" : "var(--pf-muted)",
                    boxShadow: active ? "var(--pf-surface-shadow)" : "none",
                  }}
                >
                  {v.label}
                </button>
              );
            })}
          </div>
        </div>

        {radarView === "radar" ? (
          <div className="flex flex-1 flex-wrap items-center justify-center gap-3">
            <svg
              width={radarSize}
              height={radarSize - 6}
              viewBox={`0 0 ${radarSize} ${radarSize}`}
              aria-label="Biểu đồ cân bằng 5 mảng cuộc sống"
              className="shrink-0"
            >
              {gridPolys.map((pts, idx) => (
                <polygon
                  key={idx}
                  points={pts}
                  fill="none"
                  stroke="var(--pf-border)"
                  strokeWidth="1"
                />
              ))}
              {dataPoints.map((pt) => (
                <line
                  key={`spoke-${pt.area.id}`}
                  x1={cx}
                  y1={cy}
                  x2={pt.spokeX.toFixed(1)}
                  y2={pt.spokeY.toFixed(1)}
                  stroke="var(--pf-border)"
                  strokeWidth="0.9"
                  strokeDasharray="2 3"
                />
              ))}
              <polygon
                points={dataPoints
                  .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
                  .join(" ")}
                fill="var(--pf-accent-soft)"
                stroke="var(--pf-accent)"
                strokeWidth="2"
              />
              {dataPoints.map((pt) => {
                const isAct = selectedArea === pt.area.id;
                return (
                  <g key={pt.area.id}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isAct ? 6 : 4.2}
                      fill={pt.area.color}
                      stroke="var(--pf-card)"
                      strokeWidth="1.5"
                      className="cursor-pointer transition-all"
                      onClick={() => toggleArea(pt.area.id)}
                    >
                      <title>
                        {`${pt.area.label}: ${pt.area.done}/${pt.area.total} (${pt.area.pct}%)`}
                      </title>
                    </circle>
                    <text
                      x={pt.labelX.toFixed(1)}
                      y={pt.labelY.toFixed(1)}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight={isAct ? "800" : "600"}
                      fill={isAct ? pt.area.color : "var(--pf-muted)"}
                      className="cursor-pointer select-none"
                      onClick={() => toggleArea(pt.area.id)}
                    >
                      {pt.area.label}
                    </text>
                  </g>
                );
              })}
            </svg>

            <div className="flex min-w-[132px] flex-1 flex-col gap-1">
              {balance.areas.map((area) => {
                const isAct = selectedArea === area.id;
                return (
                  <button
                    key={area.id}
                    type="button"
                    onClick={() => toggleArea(area.id)}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1 text-left text-[11.5px] transition-colors"
                    style={{
                      backgroundColor: isAct ? "var(--pf-accent-soft)" : "transparent",
                      border: `1px solid ${
                        isAct
                          ? "color-mix(in srgb, var(--pf-accent) 36%, transparent)"
                          : "transparent"
                      }`,
                      fontWeight: isAct ? 700 : 500,
                    }}
                  >
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: area.color }}
                      />
                      <span className="truncate">{area.label}</span>
                    </span>
                    <span
                      className="pf-mono shrink-0 text-[11px] font-bold"
                      style={{ color: "var(--pf-muted)" }}
                    >
                      {area.pct}%
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="flex flex-1 flex-col justify-center gap-2">
            {balance.areas.map((area) => {
              const isAct = selectedArea === area.id;
              return (
                <button
                  key={area.id}
                  type="button"
                  onClick={() => toggleArea(area.id)}
                  className="block w-full cursor-pointer rounded-xl px-2.5 py-2 text-left transition-colors"
                  style={{
                    backgroundColor: isAct ? "var(--pf-accent-soft)" : "var(--pf-bg)",
                    border: `1px solid ${
                      isAct
                        ? "color-mix(in srgb, var(--pf-accent) 36%, transparent)"
                        : "var(--pf-border)"
                    }`,
                  }}
                >
                  <div className="mb-1 flex items-center justify-between text-[12px]">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: area.color }}
                      />
                      {area.label}
                    </span>
                    <span
                      className="pf-mono text-[11px] font-bold"
                      style={{ color: "var(--pf-muted)" }}
                    >
                      {area.done}/{area.total} ({area.pct}%)
                    </span>
                  </div>
                  <div
                    className="h-2 w-full overflow-hidden rounded-full"
                    style={{ backgroundColor: "var(--pf-sidebar)" }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${area.pct}%`, backgroundColor: area.color }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        )}

        <div
          className="mt-3 rounded-xl px-3 py-2 text-[11.5px]"
          style={{
            backgroundColor: "var(--pf-bg)",
            border: "1px solid var(--pf-border)",
            color: "var(--pf-muted)",
          }}
        >
          {activeAreaMeta ? (
            <>
              Đang lọc việc mảng{" "}
              <strong style={{ color: activeAreaMeta.color }}>
                {activeAreaMeta.label}
              </strong>{" "}
              ({activeAreaMeta.done}/{activeAreaMeta.total}) — bấm lại để bỏ lọc.
            </>
          ) : balance.lowestArea ? (
            <>
              Mảng thấp nhất:{" "}
              <strong style={{ color: balance.lowestArea.color }}>
                {balance.lowestArea.label} ({balance.lowestArea.pct}%)
              </strong>{" "}
              — bấm vào mảng để lọc việc.
            </>
          ) : (
            "Thêm việc thuộc 5 nhóm để biểu đồ Radar tự động cập nhật."
          )}
        </div>
      </section>

      {/* Hang 2 - 1/3: Nhip do 7 ngay (T2..CN) */}
      <section className="pf-card flex min-w-0 flex-col p-4 lg:col-span-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold">Nhịp độ 7 ngày</h2>
          <span className="pf-mono text-[11px] font-semibold" style={{ color: "var(--pf-muted)" }}>
            {selectedDayBar.dow} {String(selectedDayBar.dayNum).padStart(2, "0")}:{" "}
            {selectedDayBar.done}/{selectedDayBar.total} ({selectedDayBar.pct}%)
          </span>
        </div>

        <div className="grid flex-1 grid-cols-7 items-end gap-2 pt-3">
          {sevenDays.map((day) => {
            const isSel = day.iso === selectedDayBar.iso;
            const fillColor =
              day.pct === 100 && day.total > 0
                ? "var(--pf-success)"
                : day.isToday || isSel
                  ? "var(--pf-accent)"
                  : "color-mix(in srgb, var(--pf-accent) 45%, var(--pf-card))";
            return (
              <button
                key={day.iso}
                type="button"
                onClick={() => setSelectedBarIso(day.iso)}
                className="flex cursor-pointer flex-col items-center gap-1.5"
              >
                <span className="pf-mono text-[9.5px]" style={{ color: "var(--pf-muted)" }}>
                  {day.total > 0 ? `${day.done}/${day.total}` : "–"}
                </span>
                <div
                  className="flex h-[96px] w-full max-w-[30px] items-end overflow-hidden rounded-lg"
                  style={{
                    backgroundColor: "var(--pf-bg)",
                    border: `1px solid ${isSel ? "var(--pf-accent)" : "var(--pf-border)"}`,
                  }}
                >
                  <div
                    className="w-full rounded-t-md transition-all duration-300"
                    style={{
                      height: `${day.total === 0 ? 0 : Math.max(8, day.pct)}%`,
                      backgroundColor: fillColor,
                    }}
                  />
                </div>
                <span
                  className="text-[11px]"
                  style={{
                    color: day.isToday ? "var(--pf-accent)" : "var(--pf-text)",
                    fontWeight: day.isToday || isSel ? 800 : 600,
                  }}
                >
                  {day.dow}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={() => openDayInDaily(selectedDayBar.iso)}
            className="cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold"
            style={{
              backgroundColor: "var(--pf-bg)",
              border: "1px solid var(--pf-border)",
            }}
          >
            Mở {selectedDayBar.dow} {String(selectedDayBar.dayNum).padStart(2, "0")} →
          </button>
        </div>
      </section>

      {/* Hang 2 - 2/3: Lich hen sap toi (danh sach thang, thay card stack 3D) */}
      <section className="pf-card flex min-w-0 flex-col p-4 lg:col-span-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold">
            <Calendar weight="BoldDuotone" size={16} color="#d98a3c" />
            Lịch hẹn sắp tới
          </h2>
          <button
            type="button"
            onClick={() => setActiveTab("calendar")}
            className="cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold"
            style={{
              backgroundColor: "var(--pf-bg)",
              border: "1px solid var(--pf-border)",
            }}
          >
            Mở Lịch
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-2">
          {upcomingMarkers.length > 0 ? (
            upcomingMarkers.map((mk) => {
              const cd = describeCountdown(mk.date, todayIso, "active", 0);
              const badgeColor =
                cd.tone === "danger"
                  ? "var(--pf-danger)"
                  : cd.tone === "warn"
                    ? "var(--pf-accent)"
                    : "var(--pf-muted)";
              return (
                <button
                  key={mk.id}
                  type="button"
                  onClick={() => {
                    void setSelectedDate(mk.date);
                    setActiveTab("calendar");
                  }}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:opacity-90"
                  style={{
                    backgroundColor: "var(--pf-bg)",
                    border: "1px solid var(--pf-border)",
                  }}
                >
                  <span
                    className="w-1 self-stretch rounded-full"
                    style={{ backgroundColor: mk.color }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12px] font-semibold">{mk.title}</div>
                    <div
                      className="pf-mono text-[10.5px]"
                      style={{ color: "var(--pf-muted)" }}
                    >
                      {formatViDate(mk.date)}
                      {mk.time ? ` · ${mk.time}` : ""}
                    </div>
                  </div>
                  <span
                    className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold"
                    style={{
                      backgroundColor:
                        cd.tone === "muted"
                          ? "var(--pf-card)"
                          : `color-mix(in srgb, ${badgeColor} 14%, var(--pf-card))`,
                      color: badgeColor,
                      border:
                        cd.tone === "muted" ? "1px solid var(--pf-border)" : "none",
                    }}
                  >
                    {cd.text}
                  </span>
                </button>
              );
            })
          ) : (
            <div
              className="flex flex-1 items-center justify-center rounded-xl border border-dashed px-3 py-6 text-center text-xs"
              style={{ borderColor: "var(--pf-border)", color: "var(--pf-muted)" }}
            >
              Chưa có lịch hẹn sắp tới.
            </div>
          )}
        </div>
      </section>

      {/* Hang 2 - 3/3: Ghi chu gan day */}
      <section className="pf-card flex min-w-0 flex-col p-4 lg:col-span-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold">
            <DocumentText weight="BoldDuotone" size={16} color="var(--pf-success)" />
            Ghi chú gần đây
          </h2>
          <button
            type="button"
            onClick={() => setActiveTab("notes")}
            className="cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold"
            style={{
              backgroundColor: "var(--pf-bg)",
              border: "1px solid var(--pf-border)",
            }}
          >
            Mở Ghi chú
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-2">
          {recentNotes.length > 0 ? (
            recentNotes.map((note) => {
              const paperSwatch =
                PAPER_THEMES.find((p) => p.id === note.paper)?.swatch ?? "#f6e59c";
              const words = countWords(note.body || "");
              return (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => {
                    setActiveNoteId(note.id);
                    setActiveTab("notes");
                  }}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:opacity-90"
                  style={{
                    backgroundColor: "var(--pf-bg)",
                    border: "1px solid var(--pf-border)",
                  }}
                >
                  <span
                    className="h-3 w-3 shrink-0 rounded-[4px]"
                    style={{
                      backgroundColor: paperSwatch,
                      border: "1px solid rgba(0, 0, 0, 0.14)",
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12px] font-semibold">
                      {note.title || "Ghi chú không tiêu đề"}
                    </div>
                    <div className="text-[10.5px]" style={{ color: "var(--pf-muted)" }}>
                      {note.date ? `${formatViDate(note.date)} · ` : ""}
                      {words} từ
                    </div>
                  </div>
                </button>
              );
            })
          ) : (
            <div
              className="flex flex-1 items-center justify-center rounded-xl border border-dashed px-3 py-6 text-center text-xs"
              style={{ borderColor: "var(--pf-border)", color: "var(--pf-muted)" }}
            >
              Chưa có ghi chú nào.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
