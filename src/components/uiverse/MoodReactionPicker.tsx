// From Uiverse.io by lvloper - https://uiverse.io/lvloper/modern-ladybug-94
// MIT License, Copyright (c) lvloper (Luciano Mizrahi)
// Cum 5 nut tha cam xuc MO1 (net #000 sac net, khong bi cat vien) + iOS Energy Slider SL1
import { Sun2 } from "../icons/SolarIcons";

interface MoodReactionPickerProps {
  mood: string;
  energy: number;
  onMoodChange: (mood: string, label: string) => void;
  onEnergyChange: (energy: number) => void;
}

const MOODS = [
  {
    id: "great",
    label: "Tuyệt vời",
    bg: "#fde047",
    svg: (
      <svg width="26" height="26" viewBox="0 0 26.463 26.647" fill="none" aria-hidden="true">
        <g transform="translate(1.5 1.5)">
          <path d="M7,10V24.188" transform="translate(-1.088 -0.541)" stroke="#000" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.6" />
          <path d="M17.37,6.587l-1.182,4.871h6.893a2.365,2.365,0,0,1,2.27,3.027L22.6,23.944a2.365,2.365,0,0,1-2.27,1.7H4.365A2.365,2.365,0,0,1,2,23.282V13.823a2.365,2.365,0,0,1,2.365-2.365H7.628a2.365,2.365,0,0,0,2.116-1.312L13.823,2A3.7,3.7,0,0,1,17.37,6.587Z" transform="translate(-2 -2)" stroke="#000" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.6" />
        </g>
      </svg>
    ),
  },
  {
    id: "focus",
    label: "Tập trung",
    bg: "#67e8f9",
    svg: (
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="8.5" stroke="#000" strokeWidth="2.4" />
        <circle cx="12" cy="12" r="4" stroke="#000" strokeWidth="2.4" />
        <circle cx="12" cy="12" r="1.3" fill="#000" />
      </svg>
    ),
  },
  {
    id: "calm",
    label: "Bình ổn",
    bg: "#86efac",
    svg: (
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="9" stroke="#000" strokeWidth="2.4" />
        <path d="M8.5 14.2c1 1.4 2.2 2.1 3.5 2.1s2.5-.7 3.5-2.1" stroke="#000" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="9" cy="9.5" r="1.3" fill="#000" />
        <circle cx="15" cy="9.5" r="1.3" fill="#000" />
      </svg>
    ),
  },
  {
    id: "tired",
    label: "Hơi mệt",
    bg: "#fdba74",
    svg: (
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="3" y="7" width="16" height="10" rx="2.5" stroke="#000" strokeWidth="2.4" />
        <path d="M21 10v4M7 10.5v3" stroke="#000" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: "stress",
    label: "Căng thẳng",
    bg: "#fca5a5",
    svg: (
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M13 2L4.5 13.5h6.5L10 22l9.5-12H13V2z" stroke="#000" strokeWidth="2.3" strokeLinejoin="round" />
      </svg>
    ),
  },
];

const ENERGY_LABELS = ["", "Rất thấp", "Thấp", "Ổn định", "Khá tốt", "Tràn đầy"];

export function MoodReactionPicker({
  mood,
  energy,
  onMoodChange,
  onEnergyChange,
}: MoodReactionPickerProps) {
  const pct = ((energy - 1) / 4) * 100;
  return (
    <div className="pf-card p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="flex items-center gap-2 text-sm font-bold">
          <Sun2 weight="BoldDuotone" size={18} color="#e09f3e" />
          Cảm xúc & Mức năng lượng hôm nay
        </span>
        <span
          className="pf-mono rounded-lg px-2 py-0.5 text-[11px] font-bold"
          style={{ backgroundColor: "var(--pf-accent-soft)", color: "var(--pf-accent)" }}
        >
          {energy}/5 • {ENERGY_LABELS[energy] ?? "Ổn định"}
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-around gap-2 py-1">
        {MOODS.map((m) => (
          <button
            key={m.id}
            type="button"
            className={`pf-mood-item ${mood === m.id ? "active" : ""}`}
            onClick={() => onMoodChange(m.id, m.label)}
          >
            <div className="pf-mood-circle" style={{ backgroundColor: m.bg }}>
              {m.svg}
            </div>
            <div className="pf-mood-label">{m.label}</div>
          </button>
        ))}
      </div>

      <div
        className="mt-3 flex items-center gap-3 border-t border-dashed pt-3"
        style={{ borderColor: "var(--pf-border)" }}
      >
        <span className="text-xs font-semibold" style={{ color: "var(--pf-muted)" }}>
          Năng lượng
        </span>
        <input
          type="range"
          min={1}
          max={5}
          step={1}
          value={energy}
          className="pf-ios-range"
          aria-label="Mức năng lượng từ 1 đến 5"
          style={{
            background: `linear-gradient(to right, var(--pf-accent) 0%, var(--pf-accent) ${pct}%, var(--pf-border) ${pct}%, var(--pf-border) 100%)`,
          }}
          onChange={(e) => onEnergyChange(Number(e.target.value))}
        />
        <span className="pf-mono min-w-[30px] text-right text-xs font-bold">{energy}/5</span>
      </div>
    </div>
  );
}
