// Lucian UX/UI Prompt #479 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#479
// Bo chon mau HSV truc quan cho Theme Studio trong Cai dat ST3
import { useRef, useState } from "react";

interface HsvColorPickerProps {
  value: string;
  onChange: (hex: string) => void;
}

function hsvToHex(h: number, s: number, v: number): string {
  const f = (n: number, k = (n + h / 60) % 6) =>
    v - v * s * Math.max(Math.min(k, 4 - k, 1), 0);
  const toH = (x: number) => Math.round(x * 255).toString(16).padStart(2, "0");
  return `#${toH(f(5))}${toH(f(3))}${toH(f(1))}`;
}

const PRESETS = [
  { hex: "#c96442", name: "Terracotta" },
  { hex: "#d98a3c", name: "Amber" },
  { hex: "#3f8f5f", name: "Sage" },
  { hex: "#4f93d2", name: "Slate Blue" },
];

export function HsvColorPicker({ value, onChange }: HsvColorPickerProps) {
  const [hsv, setHsv] = useState({ h: 15, s: 0.67, v: 0.79 });
  const svRef = useRef<HTMLDivElement | null>(null);
  const hueRef = useRef<HTMLDivElement | null>(null);

  const updateSv = (clientX: number, clientY: number) => {
    const r = svRef.current?.getBoundingClientRect();
    if (!r) return;
    const s = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
    const v = Math.max(0, Math.min(1, 1 - (clientY - r.top) / r.height));
    const next = { ...hsv, s, v };
    setHsv(next);
    onChange(hsvToHex(next.h, next.s, next.v));
  };

  const updateHue = (clientX: number) => {
    const r = hueRef.current?.getBoundingClientRect();
    if (!r) return;
    const h = Math.max(0, Math.min(360, ((clientX - r.left) / r.width) * 360));
    const next = { ...hsv, h };
    setHsv(next);
    onChange(hsvToHex(next.h, next.s, next.v));
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div
        ref={svRef}
        className="relative h-[124px] w-full cursor-crosshair rounded-xl"
        style={{
          background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${hsv.h}, 100%, 50%))`,
        }}
        onPointerDown={(e) => {
          updateSv(e.clientX, e.clientY);
          const onMove = (ev: PointerEvent) => updateSv(ev.clientX, ev.clientY);
          const onUp = () => {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
          };
          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", onUp);
        }}
      >
        <div
          className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow"
          style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%` }}
        />
      </div>

      <div
        ref={hueRef}
        className="relative h-3.5 w-full cursor-ew-resize rounded-full"
        style={{
          background: "linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)",
        }}
        onPointerDown={(e) => {
          updateHue(e.clientX);
          const onMove = (ev: PointerEvent) => updateHue(ev.clientX);
          const onUp = () => {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
          };
          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", onUp);
        }}
      >
        <div
          className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-white shadow"
          style={{ left: `${(hsv.h / 360) * 100}%`, borderColor: "var(--pf-text)" }}
        />
      </div>

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="rounded-lg px-2.5 py-1 text-xs font-bold text-white"
            style={{ backgroundColor: value }}
          >
            Aa
          </span>
          <input
            type="text"
            value={value}
            onChange={(e) => {
              if (/^#[0-9a-fA-F]{6}$/.test(e.target.value)) onChange(e.target.value);
            }}
            className="pf-mono w-24 rounded-lg px-2 py-1 text-xs"
            style={{
              backgroundColor: "var(--pf-bg)",
              border: "1px solid var(--pf-border)",
            }}
          />
        </div>

        <div className="flex items-center gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.hex}
              type="button"
              title={p.name}
              onClick={() => onChange(p.hex)}
              className="h-5 w-5 cursor-pointer rounded-full border border-black/15"
              style={{ backgroundColor: p.hex }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
