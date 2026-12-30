// Lucian UX/UI Prompt #431 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#431
// Viet hoa & tuan bat dau Thu Hai (T2..CN) cho PlanFlow

import { useEffect, useLayoutEffect, useRef, useState } from "react";

import "./SpringDatePicker.css";

type Lang = "vi" | "en";

interface SpringDatePickerProps {
  value: string; // YYYY-MM-DD
  onChange: (isoDate: string) => void;
  lang: Lang;
}

const MONTHS_VI = [
  "Tháng 1",
  "Tháng 2",
  "Tháng 3",
  "Tháng 4",
  "Tháng 5",
  "Tháng 6",
  "Tháng 7",
  "Tháng 8",
  "Tháng 9",
  "Tháng 10",
  "Tháng 11",
  "Tháng 12",
];

const MONTHS_EN = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const WD_VI = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const WD_EN = ["M", "T", "W", "T", "F", "S", "S"];

function parseIso(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d);
}

function toIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function SpringDatePicker({ value, onChange, lang }: SpringDatePickerProps) {
  const selected = parseIso(value);
  const [viewYear, setViewYear] = useState(selected.getFullYear());
  const [viewMonth, setViewMonth] = useState(selected.getMonth());
  const [animDir, setAnimDir] = useState<"is-l" | "is-r" | "">("");

  const gridRef = useRef<HTMLDivElement>(null);
  const selRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const parsed = parseIso(value);
    setViewYear(parsed.getFullYear());
    setViewMonth(parsed.getMonth());
  }, [value]);

  // Chuyen chu nhat = 6, thu hai = 0 de tuan bat dau Thu Hai
  const firstWeekdayMon = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const todayIso = toIso(new Date());

  useLayoutEffect(() => {
    const grid = gridRef.current;
    const selEl = selRef.current;
    if (!grid || !selEl) return;
    const activeBtn = grid.querySelector<HTMLButtonElement>('[aria-selected="true"]');
    if (activeBtn) {
      selEl.style.setProperty("--sx", `${activeBtn.offsetLeft}px`);
      selEl.style.setProperty("--sy", `${activeBtn.offsetTop}px`);
      selEl.style.setProperty("--ss", "1");
    } else {
      selEl.style.setProperty("--ss", "0");
    }
  }, [value, viewYear, viewMonth]);

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setAnimDir(delta > 0 ? "is-l" : "is-r");
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const monthNames = lang === "vi" ? MONTHS_VI : MONTHS_EN;
  const weekdays = lang === "vi" ? WD_VI : WD_EN;

  return (
    <div className="u431-c">
      <div className="u431-hd">
        <b aria-live="polite">
          {monthNames[viewMonth]} {viewYear}
        </b>
        <button
          type="button"
          className="u431-nav"
          aria-label={lang === "vi" ? "Tháng trước" : "Previous month"}
          onClick={() => shiftMonth(-1)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m14.5 6-6 6 6 6" />
          </svg>
        </button>
        <button
          type="button"
          className="u431-nav"
          aria-label={lang === "vi" ? "Tháng sau" : "Next month"}
          onClick={() => shiftMonth(1)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m9.5 6 6 6-6 6" />
          </svg>
        </button>
      </div>

      <div className="u431-wk" aria-hidden="true">
        {weekdays.map((w, idx) => (
          <span key={idx}>{w}</span>
        ))}
      </div>

      <div className="u431-gw">
        <i ref={selRef} className="u431-sel" aria-hidden="true" />
        <div
          key={`${viewYear}-${viewMonth}`}
          ref={gridRef}
          className={`u431-g ${animDir}`}
          role="grid"
          aria-label={lang === "vi" ? "Chọn ngày" : "Dates"}
        >
          {Array.from({ length: 42 }, (_, idx) => {
            const day = idx - firstWeekdayMon + 1;
            if (day < 1 || day > daysInMonth) {
              return <span key={idx} role="gridcell" />;
            }
            const iso = toIso(new Date(viewYear, viewMonth, day));
            const isSelected = iso === value;
            const isToday = iso === todayIso;
            return (
              <button
                key={idx}
                type="button"
                role="gridcell"
                className="u431-d"
                aria-selected={isSelected}
                aria-current={isToday ? "date" : undefined}
                onClick={() => onChange(iso)}
              >
                {day}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
