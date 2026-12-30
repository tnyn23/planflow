// Man hinh Dashboard Buong lai dau ngay (D2): 4 KPI, 3 MIT, Card Stack Moc 3D (A3), Radar 5 mang (LF1) & Mood Picker
import { useState } from "react";

import { Flag, Star, Widget2 } from "../../components/icons/SolarIcons";
import { MoodReactionPicker } from "../../components/uiverse/MoodReactionPicker";
import { usePlanFlowStore } from "../../store/usePlanFlowStore";
import { TaskCard } from "../daily/TaskCard";

export function DashboardView() {
  const {
    dayTasks,
    weekTasks,
    milestones,
    latestReview,
    settings,
    extras,
    setActiveTab,
    mutateExtras,
  } = usePlanFlowStore();

  const [stackIdx, setStackIdx] = useState(0);

  const mits = dayTasks.filter((t) => t.is_mit);
  const doneCount = weekTasks.filter((t) => t.status === "done").length;
  const activeMins = dayTasks
    .filter((t) => t.status !== "done" && t.status !== "archived")
    .reduce((s, t) => s + (t.estimate_minutes ?? 30), 0);
  const score =
    latestReview?.score_0_100 ??
    (activeMins > settings.daily_capacity_minutes ? 64 : 88);

  // Radar 5 mang cuoc song (LF1)
  const keys = Object.keys(extras.radar);
  const vals = Object.values(extras.radar);
  const cx = 110;
  const cy = 100;
  const rMax = 72;
  const pts = vals.map((v, i) => {
    const ang = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    const r = (v / 100) * rMax;
    return [cx + r * Math.cos(ang), cy + r * Math.sin(ang)] as const;
  });
  const gridPolys = [0.33, 0.66, 1].map((f) =>
    keys
      .map((_, i) => {
        const ang = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
        return `${(cx + f * rMax * Math.cos(ang)).toFixed(1)},${(cy + f * rMax * Math.sin(ang)).toFixed(1)}`;
      })
      .join(" "),
  );

  return (
    <div className="flex flex-col gap-4">
      {/* 4 The KPI dau trang */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="pf-card p-4">
          <div className="text-xs" style={{ color: "var(--pf-muted)" }}>
            Điểm AI Hôm nay
          </div>
          <div className="pf-mono mt-1 text-2xl font-bold" style={{ color: "var(--pf-accent)" }}>
            {score}/100
          </div>
        </div>
        <div className="pf-card p-4">
          <div className="text-xs" style={{ color: "var(--pf-muted)" }}>
            Công việc hoàn thành
          </div>
          <div className="pf-mono mt-1 text-2xl font-bold" style={{ color: "var(--pf-success)" }}>
            {doneCount}/{weekTasks.length}
          </div>
        </div>
        <div className="pf-card p-4">
          <div className="text-xs" style={{ color: "var(--pf-muted)" }}>
            Tải còn lại hôm nay
          </div>
          <div className="pf-mono mt-1 text-2xl font-bold">
            {activeMins}/{settings.daily_capacity_minutes}m
          </div>
        </div>
        <div className="pf-card p-4">
          <div className="text-xs" style={{ color: "var(--pf-muted)" }}>
            Mốc đang theo dõi
          </div>
          <div className="pf-mono mt-1 text-2xl font-bold" style={{ color: "var(--pf-p1)" }}>
            {milestones.length} mốc
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Cot trai: 3 MIT + Cam xuc & Nang luong */}
        <div className="flex flex-col gap-4">
          <div className="pf-card flex flex-col gap-2.5 p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-bold">
                <Star weight="BoldDuotone" size={17} color="#c96442" />
                Tiêu điểm 3 Việc Quan Trọng Nhất (MITs)
              </span>
              <span className="pf-mono text-xs" style={{ color: "var(--pf-muted)" }}>
                {mits.length}/3
              </span>
            </div>
            {mits.length > 0 ? (
              mits.map((t) => <TaskCard key={t.id} task={t} compact />)
            ) : (
              <div className="py-5 text-center text-xs" style={{ color: "var(--pf-muted)" }}>
                Chưa gắn MIT nào — sang tab Hôm nay và bấm nút MIT trên tối đa 3 việc quan trọng.
              </div>
            )}
          </div>

          <MoodReactionPicker
            mood={extras.mood}
            energy={extras.energy}
            onMoodChange={(m, lbl) =>
              mutateExtras((p) => ({ ...p, mood: m }), `Đã ghi nhận cảm xúc: ${lbl}`, true)
            }
            onEnergyChange={(e) => mutateExtras((p) => ({ ...p, energy: e }))}
          />
        </div>

        {/* Cot phai: Card Stack Moc 3D (A3) + Radar 5 Mang (LF1) */}
        <div className="flex flex-col gap-4">
          <div className="pf-card p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-bold">
                <Flag weight="BoldDuotone" size={17} color="#e05a5a" />
                Các Mốc Sắp Tới
              </span>
              <span className="pf-mono text-xs" style={{ color: "var(--pf-muted)" }}>
                {milestones.length ? `${(stackIdx % milestones.length) + 1}/${milestones.length}` : "0/0"}
              </span>
            </div>

            {milestones.length > 0 ? (
              <div
                role="button"
                tabIndex={0}
                onClick={() => setStackIdx((i) => (i + 1) % milestones.length)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setStackIdx((i) => (i + 1) % milestones.length);
                  }
                }}
                title="Bấm để lật sang Mốc tiếp theo"
                className="relative h-[156px] cursor-pointer select-none"
              >
                {milestones.map((m, idx) => {
                  const rel = (idx - (stackIdx % milestones.length) + milestones.length) % milestones.length;
                  const vis = rel < 3;
                  return (
                    <div
                      key={m.id}
                      className="pf-card absolute inset-0 flex flex-col justify-between p-4 transition-all duration-300"
                      style={{
                        zIndex: 10 - rel,
                        transform: `translateY(${rel * 10}px) scale(${1 - rel * 0.04})`,
                        opacity: vis ? 1 - rel * 0.22 : 0,
                        pointerEvents: rel === 0 ? "auto" : "none",
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className="pf-mono inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold uppercase"
                          style={{ backgroundColor: "var(--pf-sidebar)", color: m.color_hex }}
                        >
                          <Flag weight="BoldDuotone" size={13} color={m.color_hex} />
                          {m.kind}
                        </span>
                        <span className="pf-mono text-xs font-bold" style={{ color: m.color_hex }}>
                          {m.progress_pct}%
                        </span>
                      </div>
                      <div>
                        <div className="text-[15px] font-bold">{m.title}</div>
                        <div className="pf-mono mt-0.5 text-xs" style={{ color: "var(--pf-muted)" }}>
                          Đích: {m.target_date} • {m.completed_tasks}/{m.total_tasks} việc
                        </div>
                      </div>
                      <div>
                        <div
                          className="h-1.5 overflow-hidden rounded-full"
                          style={{ backgroundColor: "var(--pf-sidebar)" }}
                        >
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${m.progress_pct}%`, backgroundColor: m.color_hex }}
                          />
                        </div>
                        <div className="mt-1.5 text-[11px]" style={{ color: "var(--pf-muted)" }}>
                          Bấm vào thẻ để lật sang Mốc tiếp theo
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-8 text-center text-xs" style={{ color: "var(--pf-muted)" }}>
                Chưa có Mốc quan trọng nào.
              </div>
            )}
          </div>

          <div className="pf-card p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-bold">
                <Widget2 weight="BoldDuotone" size={17} color="#c96442" />
                Cân bằng 5 Mảng Cuộc Sống
              </span>
              <button
                type="button"
                onClick={() => setActiveTab("milestones")}
                className="cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold"
                style={{
                  backgroundColor: "var(--pf-card)",
                  border: "1px solid var(--pf-border)",
                }}
              >
                Xem Thành tựu
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <svg width="220" height="196" viewBox="0 0 220 200" aria-label="Biểu đồ cân bằng 5 mảng">
                {gridPolys.map((p, idx) => (
                  <polygon key={idx} points={p} fill="none" stroke="var(--pf-border)" strokeWidth="1" />
                ))}
                <polygon
                  points={pts.map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" ")}
                  fill="var(--pf-accent-soft)"
                  stroke="var(--pf-accent)"
                  strokeWidth="2"
                />
                {pts.map((p, idx) => (
                  <circle key={idx} cx={p[0]} cy={p[1]} r="3.5" fill="var(--pf-accent)" />
                ))}
                {keys.map((k, i) => {
                  const ang = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
                  const x = cx + (rMax + 22) * Math.cos(ang);
                  const y = cy + (rMax + 16) * Math.sin(ang);
                  return (
                    <text
                      key={k}
                      x={x.toFixed(1)}
                      y={y.toFixed(1)}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="600"
                      fill="var(--pf-muted)"
                    >
                      {k}
                    </text>
                  );
                })}
              </svg>
              <div className="flex min-w-[140px] flex-1 flex-col gap-1.5">
                {keys.map((k) => (
                  <div key={k} className="flex items-center justify-between text-xs">
                    <span>{k}</span>
                    <span className="pf-mono font-bold">{extras.radar[k]}%</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
