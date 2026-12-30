// Lucian UX/UI Prompt #453 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#453
// Thanh trang thai AI Thinking text (ngoi sao xoay tho, shimmer quet chu, bam mo xem tung buoc suy nghi, tu gap khi xong)
import { useEffect, useId, useRef, useState } from "react";

const SPIN_MS = 2400;
const LINE_DELAYS_MS = [450, 1500, 2650, 3850];

export interface AiThinkingTextProps {
  thinking: boolean;
  thinkingLabel?: string;
  doneLabel?: (seconds: number) => string;
  thoughts?: string[];
  className?: string;
}

const DEFAULT_THOUGHTS = [
  "Đọc ngữ cảnh và dữ liệu hiện tại",
  "Đối chiếu quy tắc làm việc và ưu tiên của bạn",
  "Tổng hợp câu trả lời rõ ràng, dễ áp dụng",
];

export function AiSpinner({ size = 14 }: { size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="pf-ai-spinner inline-block flex-none rounded-full"
      style={{ width: size, height: size }}
    />
  );
}

export function AiThinkingText({
  thinking,
  thinkingLabel = "Đang suy nghĩ…",
  doneLabel = (sec) => `Đã suy nghĩ trong ${sec}s`,
  thoughts = DEFAULT_THOUGHTS,
  className = "",
}: AiThinkingTextProps) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(0);
  const [finalSec, setFinalSec] = useState(1);
  const [liveStatus, setLiveStatus] = useState("");

  const svgRef = useRef<SVGSVGElement | null>(null);
  const spinAnimRef = useRef<Animation | null>(null);
  const startedAtRef = useRef<number>(performance.now());
  const wasThinkingRef = useRef<boolean>(false);

  const reducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const isDone = !thinking;

  useEffect(() => {
    const ic = svgRef.current;
    const timers: number[] = [];

    if (thinking) {
      wasThinkingRef.current = true;
      startedAtRef.current = performance.now();
      setVisibleCount(reducedMotion ? thoughts.length : 0);
      setLiveStatus(thinkingLabel);

      if (spinAnimRef.current) {
        spinAnimRef.current.cancel();
        spinAnimRef.current = null;
      }
      if (ic && !reducedMotion && typeof ic.animate === "function") {
        spinAnimRef.current = ic.animate(
          [
            { transform: "rotate(0deg) scale(1)" },
            { transform: "rotate(180deg) scale(.78)" },
            { transform: "rotate(360deg) scale(1)" },
          ],
          { duration: SPIN_MS, iterations: Infinity },
        );
      }

      if (!reducedMotion) {
        thoughts.forEach((_, idx) => {
          const delay = LINE_DELAYS_MS[idx] ?? 2650 + (idx - 2) * 1150;
          timers.push(
            window.setTimeout(() => {
              setVisibleCount((prev) => Math.max(prev, idx + 1));
            }, delay),
          );
        });
      }
    } else if (wasThinkingRef.current) {
      wasThinkingRef.current = false;
      const elapsedSec = Math.max(
        1,
        Math.round((performance.now() - startedAtRef.current) / 1000),
      );
      setFinalSec(elapsedSec);
      setVisibleCount(thoughts.length);
      setOpen(false);
      setLiveStatus(doneLabel(elapsedSec));

      const spin = spinAnimRef.current;
      if (spin && ic && !reducedMotion && typeof ic.animate === "function") {
        const currentTime = typeof spin.currentTime === "number" ? spin.currentTime : 0;
        const p = (currentTime % SPIN_MS) / SPIN_MS;
        const deg = p * 360;
        const s = p < 0.5 ? 1 - 0.44 * p : 0.78 + 0.44 * (p - 0.5);
        spin.cancel();
        spinAnimRef.current = null;
        ic.animate(
          [
            { transform: `rotate(${deg}deg) scale(${s})` },
            { transform: `rotate(${Math.ceil((deg + 25) / 90) * 90}deg) scale(1)` },
          ],
          {
            duration: 750,
            easing: "cubic-bezier(.3,1.45,.5,1)",
            fill: "forwards",
          },
        );
      }
    }

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thinking, reducedMotion, thoughts.length]);

  useEffect(() => {
    return () => {
      spinAnimRef.current?.cancel();
      spinAnimRef.current = null;
    };
  }, []);

  return (
    <div className={`u453${isDone ? " is-done" : ""}${className ? ` ${className}` : ""}`}>
      <div className="u453-w">
        <button
          type="button"
          className="u453-h"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((v) => !v)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && open) {
              e.preventDefault();
              e.stopPropagation();
              setOpen(false);
            }
          }}
        >
          <span className="u453-ic" aria-hidden="true">
            <svg ref={svgRef} viewBox="0 0 24 24">
              <path d="M12 1.6c.8 5.3 5.1 9.6 10.4 10.4-5.3.8-9.6 5.1-10.4 10.4C11.2 17.1 6.9 12.8 1.6 12 6.9 11.2 11.2 6.9 12 1.6Z" />
            </svg>
          </span>
          <span className="u453-tx">
            <span className="u453-a" aria-hidden={isDone}>
              {thinkingLabel}
            </span>
            <span className="u453-b" aria-hidden={!isDone}>
              {doneLabel(finalSec)}
            </span>
          </span>
          <svg className="u453-cv" viewBox="0 0 24 24" aria-hidden="true">
            <path d="m9.5 6 6 6-6 6" />
          </svg>
        </button>

        <div id={panelId} className="u453-pn">
          <div className="u453-in">
            <div className="u453-ls">
              {thoughts.map((line, idx) => (
                <p
                  key={`${idx}-${line}`}
                  className={`u453-ln${idx < visibleCount ? " is-on" : ""}`}
                >
                  <span>
                    <span>{line}</span>
                  </span>
                </p>
              ))}
            </div>
          </div>
        </div>
      </div>
      <p className="u453-live" role="status">
        {liveStatus}
      </p>
    </div>
  );
}

interface AiLoadingBarProps {
  label: string;
  compact?: boolean;
  thoughts?: string[];
}

export function AiLoadingBar({ label, thoughts }: AiLoadingBarProps) {
  return <AiThinkingText thinking={true} thinkingLabel={label} thoughts={thoughts} />;
}
