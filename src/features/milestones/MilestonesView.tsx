// Man hinh Muc tieu: 4 loai Moc quan trong + AI Chia lo trinh nguoc (BP1) + Habit Heatmap 5 tuan (H3) + Win Jar (WJ1)
import { useState } from "react";

import {
  CupStar,
  Flag,
  MagicStick3,
  Star,
  TrashBinTrash,
} from "../../components/icons/SolarIcons";
import { AiSpinner, AiThinkingText } from "../../components/ui/AiLoadingBar";
import { formatLocalIsoDate, usePlanFlowStore } from "../../store/usePlanFlowStore";

export function MilestonesView() {
  const {
    milestones,
    extras,
    aiConfig,
    planningMilestoneId,
    createMilestone,
    softDeleteMilestone,
    runBackPlanner,
    mutateExtras,
  } = usePlanFlowStore();

  const [title, setTitle] = useState("");
  const [kind, setKind] = useState("deadline");
  const [targetDate, setTargetDate] = useState(formatLocalIsoDate(new Date()));
  const [colorHex, setColorHex] = useState("#c96442");
  const [thoughtMilestoneId, setThoughtMilestoneId] = useState<string | null>(null);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    void createMilestone(title.trim(), kind, targetDate, colorHex);
    setTitle("");
  };

  const toggleHabitCell = (habitIdx: number, dayIdx: number) => {
    mutateExtras((prev) => ({
      ...prev,
      xp: prev.xp + 5,
      habits: prev.habits.map((h, hi) =>
        hi !== habitIdx
          ? h
          : { ...h, days: h.days.map((v, di) => (di === dayIdx ? (v ? 0 : 1) : v)) },
      ),
    }));
  };

  const addWin = () => {
    const text = window.prompt("Ghi lại thành tựu đáng tự hào hôm nay:");
    if (!text?.trim()) return;
    const todayVi = formatLocalIsoDate(new Date()).split("-").reverse().join("/");
    mutateExtras(
      (p) => ({
        ...p,
        xp: p.xp + 30,
        wins: [{ date: todayVi, text: text.trim() }, ...p.wins],
      }),
      "Đã lưu vào Hũ Thành Tựu (+30 XP)",
      true,
    );
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Muc 1: Moc quan trong */}
      <div id="sec-milestones" className="pf-card flex flex-wrap items-center justify-between gap-2 p-4">
        <span className="flex items-center gap-2 text-sm font-bold">
          <Flag weight="BoldDuotone" size={18} color="#e05a5a" />
          4 Loại Mốc Quan Trọng & AI Chia Lộ Trình Ngược (BP1)
        </span>
        <button
          type="button"
          onClick={() => window.print()}
          className="cursor-pointer rounded-xl px-3.5 py-1.5 text-xs font-bold"
          style={{ backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }}
        >
          Xuất PDF A4 Executive
        </button>
      </div>

      {/* Form tao moc nhanh */}
      <form
        onSubmit={handleCreate}
        className="pf-card grid grid-cols-1 gap-2.5 p-4 md:grid-cols-12"
      >
        <input
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Tên mốc mới (VD: Hoàn thành mục tiêu Quý 1)..."
          className="rounded-xl px-3 py-2 text-xs outline-none md:col-span-5"
          style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
        />
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value)}
          className="rounded-xl px-2.5 py-2 text-xs md:col-span-2"
          style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
        >
          <option value="deadline">Deadline</option>
          <option value="okr">Mục tiêu OKR</option>
          <option value="annual">Sự kiện năm</option>
          <option value="learning">Học tập / Thể lực</option>
        </select>
        <input
          type="date"
          value={targetDate}
          onChange={(e) => setTargetDate(e.target.value)}
          className="pf-mono rounded-xl px-2.5 py-2 text-xs md:col-span-2"
          style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
        />
        <select
          value={colorHex}
          onChange={(e) => setColorHex(e.target.value)}
          className="rounded-xl px-2 py-2 text-xs md:col-span-1"
          style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
        >
          <option value="#c96442">Cam</option>
          <option value="#4f93d2">Xanh</option>
          <option value="#2f9e66">Lá</option>
          <option value="#d98a3c">Vàng</option>
        </select>
        <button
          type="submit"
          className="cursor-pointer rounded-xl px-3 py-2 text-xs font-bold md:col-span-2"
          style={{ backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }}
        >
          + Lưu Mốc
        </button>
      </form>

      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        {milestones.map((m) => (
          <div key={m.id} className="pf-card flex flex-col gap-2.5 p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                <Flag weight="BoldDuotone" size={18} color={m.color_hex} />
                <div>
                  <div className="text-sm font-bold">{m.title}</div>
                  <div className="pf-mono text-[11px]" style={{ color: "var(--pf-muted)" }}>
                    {m.kind.toUpperCase()} • Đích {m.target_date} • {m.completed_tasks}/
                    {m.total_tasks} việc
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="pf-mono text-xs font-bold" style={{ color: m.color_hex }}>
                  {m.progress_pct}%
                </span>
                <button
                  type="button"
                  onClick={() => void softDeleteMilestone(m.id)}
                  className="cursor-pointer rounded p-1"
                  title="Xóa mốc"
                >
                  <TrashBinTrash weight="BoldDuotone" size={14} color="#6e675b" />
                </button>
              </div>
            </div>
            <div
              className="h-1.5 overflow-hidden rounded-full"
              style={{ backgroundColor: "var(--pf-sidebar)" }}
            >
              <div
                className="h-full rounded-full"
                style={{ width: `${m.progress_pct}%`, backgroundColor: m.color_hex }}
              />
            </div>
            <button
              type="button"
              disabled={planningMilestoneId === m.id}
              onClick={() => {
                setThoughtMilestoneId(m.id);
                void runBackPlanner(m.id);
              }}
              className="inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold disabled:opacity-60"
              style={{ backgroundColor: "var(--pf-accent-soft)", color: "var(--pf-accent)" }}
            >
              {planningMilestoneId === m.id ? (
                <AiSpinner size={13} />
              ) : (
                <MagicStick3 weight="BoldDuotone" size={14} color="#7c3aed" />
              )}
              {planningMilestoneId === m.id
                ? "AI đang chia lộ trình..."
                : "AI Chia lộ trình ngược (BP1)"}
            </button>
            {(planningMilestoneId === m.id || thoughtMilestoneId === m.id) && (
              <AiThinkingText
                thinking={planningMilestoneId === m.id}
                thinkingLabel="Đang chia lộ trình ngược…"
                doneLabel={(sec) => `Đã suy nghĩ trong ${sec}s`}
                thoughts={[
                  `Đọc mục tiêu "${m.title}" và ngày đích ${m.target_date}`,
                  `Tính quỹ thời gian còn lại bằng ${aiConfig.provider === "offline" ? "Offline Heuristic" : aiConfig.model}`,
                  "Chia ngược thành 3 chặng ưu tiên và lưu vào danh sách công việc",
                ]}
              />
            )}
          </div>
        ))}
      </div>

      {/* Muc 2: Habit Heatmap 5 tuan H3 */}
      <div id="sec-habits" className="pf-card flex flex-col gap-3 p-4">
        <div className="flex items-center gap-2 text-sm font-bold">
          <CupStar weight="BoldDuotone" size={17} color="#d98a3c" />
          Thói quen 5 Tuần (Habit Heatmap H3) — Bấm trực tiếp từng ô để tick
        </div>
        <div className="flex flex-col gap-2 overflow-x-auto">
          {extras.habits.map((h, hi) => (
            <div
              key={h.id}
              className="grid min-w-[540px] items-center gap-[3px]"
              style={{ gridTemplateColumns: "180px repeat(35, minmax(0, 1fr))" }}
            >
              <span className="truncate text-xs font-semibold">{h.name}</span>
              {h.days.map((v, di) => (
                <button
                  key={di}
                  type="button"
                  onClick={() => toggleHabitCell(hi, di)}
                  title={`${h.name} • Ngày ${di + 1}`}
                  className="aspect-square cursor-pointer rounded-[3px] border transition-transform hover:scale-125"
                  style={{
                    borderColor: v ? "var(--pf-accent)" : "var(--pf-border)",
                    backgroundColor: v ? "var(--pf-accent)" : "var(--pf-sidebar)",
                  }}
                />
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* Muc 3: Hu Thanh Tuu (Win Jar WJ1) */}
      <div id="sec-wins" className="pf-card flex flex-col gap-2.5 p-4">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-sm font-bold">
            <Star weight="BoldDuotone" size={17} color="#d98a3c" />
            Hũ Thành Tựu — Win Jar (WJ1)
          </span>
          <button
            type="button"
            onClick={addWin}
            className="cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold"
            style={{ backgroundColor: "var(--pf-sidebar)" }}
          >
            + Ghim thành tựu
          </button>
        </div>
        {extras.wins.map((w, idx) => (
          <div
            key={`${w.date}-${idx}`}
            className="rounded-xl px-3.5 py-2.5 text-xs"
            style={{ backgroundColor: "var(--pf-sidebar)" }}
          >
            <span className="pf-mono mr-2.5 font-semibold" style={{ color: "var(--pf-muted)" }}>
              {w.date}
            </span>
            <b>{w.text}</b>
          </div>
        ))}
      </div>
    </div>
  );
}
