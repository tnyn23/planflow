// Vong tron Donut chon dinh dang dich (kieu Filee): ve SVG, vong tien do % va tick xanh la khi hoan tat
import { getFileExt, TargetOption } from "../../lib/converterMeta";

export type DonutStatus = "idle" | "dragging" | "converting" | "done" | "error";

interface RadialDonutWheelProps {
  targets: TargetOption[];
  activeIdx: number | null;
  status: DonutStatus;
  progress: number;
  centerTop: string;
  centerSub: string;
  doneExt?: string;
  size?: number;
  onHoverIdx?: (idx: number | null) => void;
  onPickSlice?: (target: TargetOption) => void;
}

function polar(cx: number, cy: number, r: number, angleRad: number): [number, number] {
  return [cx + r * Math.cos(angleRad), cy + r * Math.sin(angleRad)];
}

function describeRingSlice(
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  startAngle: number,
  endAngle: number,
): string {
  const large = endAngle - startAngle > Math.PI ? 1 : 0;
  const [x1, y1] = polar(cx, cy, outerR, startAngle);
  const [x2, y2] = polar(cx, cy, outerR, endAngle);
  const [x3, y3] = polar(cx, cy, innerR, endAngle);
  const [x4, y4] = polar(cx, cy, innerR, startAngle);
  return [
    `M ${x1.toFixed(2)} ${y1.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`,
    `L ${x3.toFixed(2)} ${y3.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${large} 0 ${x4.toFixed(2)} ${y4.toFixed(2)}`,
    "Z",
  ].join(" ");
}

export function RadialDonutWheel({
  targets,
  activeIdx,
  status,
  progress,
  centerTop,
  centerSub,
  doneExt,
  size = 300,
  onHoverIdx,
  onPickSlice,
}: RadialDonutWheelProps) {
  const resolvedExt = (() => {
    if (doneExt && doneExt.trim()) return doneExt.trim().replace(/^\./, "").toUpperCase();
    const detected = getFileExt(centerSub);
    return /^[a-z0-9]{2,5}$/i.test(detected) ? detected.toUpperCase() : "";
  })();
  const cx = 150;
  const cy = 150;
  const innerR = 58;
  const outerR = 132;
  const gap = targets.length > 1 ? 0.045 : 0;
  const step = targets.length > 0 ? (2 * Math.PI) / targets.length : 2 * Math.PI;
  const ringCircumference = 2 * Math.PI * 52;
  const clampedPct = Math.max(0, Math.min(100, progress));
  const strokeOffset = ringCircumference * (1 - clampedPct / 100);
  const isCollapsed = status === "converting" || status === "done";

  return (
    <div
      className="relative flex select-none items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 300 300"
        aria-label="Vòng tròn chọn định dạng chuyển đổi"
        style={{
          filter: "drop-shadow(0 16px 32px rgba(24, 20, 16, 0.24))",
        }}
      >
        {/* Thu gon vong ngoai muot ma khi dang chuyen doi hoac hoan tat (kieu Filee) */}
        <g
          style={{
            transformBox: "view-box",
            transformOrigin: "150px 150px",
            opacity: isCollapsed ? 0 : 1,
            transform: isCollapsed ? "scale(0.75)" : "scale(1)",
            transition: "opacity 260ms ease, transform 300ms cubic-bezier(0.2, 0.8, 0.2, 1)",
            pointerEvents: isCollapsed ? "none" : "auto",
          }}
        >
          {/* Nen vong ngoai */}
          <circle cx={cx} cy={cy} r={outerR + 4} fill="var(--pf-card)" opacity={0.96} />

          {targets.length === 1 ? (
            // Truong hop chi co 1 dinh dang dich chung (VD: chon cung luc .docx + .xlsx + .pptx -> PDF)
            <g
              className="cursor-pointer"
              onPointerEnter={() => onHoverIdx?.(0)}
              onPointerLeave={() => onHoverIdx?.(null)}
              onClick={() => onPickSlice?.(targets[0])}
            >
              <circle
                cx={cx}
                cy={cy}
                r={(outerR + innerR) / 2}
                fill="none"
                stroke={activeIdx === 0 ? "var(--pf-accent)" : "var(--pf-sidebar)"}
                strokeWidth={outerR - innerR}
                style={{ transition: "stroke 160ms ease" }}
              />
              {targets[0].sub ? (
                <>
                  <text
                    x={cx}
                    y={cy - (outerR + innerR) / 2 - 1}
                    textAnchor="middle"
                    fontSize="15"
                    fontWeight="800"
                    fill={activeIdx === 0 ? "#ffffff" : "var(--pf-text)"}
                  >
                    {targets[0].label}
                  </text>
                  <text
                    x={cx}
                    y={cy - (outerR + innerR) / 2 + 11}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    opacity={0.85}
                    fill={activeIdx === 0 ? "#ffffff" : "var(--pf-text)"}
                  >
                    {targets[0].sub}
                  </text>
                </>
              ) : (
                <text
                  x={cx}
                  y={cy - (outerR + innerR) / 2 + 5}
                  textAnchor="middle"
                  fontSize="16"
                  fontWeight="800"
                  fill={activeIdx === 0 ? "#ffffff" : "var(--pf-text)"}
                >
                  {targets[0].label}
                </text>
              )}
            </g>
          ) : targets.length > 1 ? (
            targets.map((opt, idx) => {
              const centerAng = -Math.PI / 2 + idx * step;
              const startAng = centerAng - step / 2 + gap / 2;
              const endAng = centerAng + step / 2 - gap / 2;
              const isActive = activeIdx === idx && !isCollapsed;
              const [lx, ly] = polar(cx, cy, (innerR + outerR) / 2, centerAng);
              const [tx, ty] = polar(0, 0, isActive ? 5 : 0, centerAng);

              return (
                <g
                  key={opt.to}
                  className="cursor-pointer"
                  transform={`translate(${tx.toFixed(1)}, ${ty.toFixed(1)})`}
                  style={{ transition: "transform 180ms cubic-bezier(0.34, 1.45, 0.64, 1)" }}
                  onPointerEnter={() => onHoverIdx?.(idx)}
                  onPointerLeave={() => onHoverIdx?.(null)}
                  onClick={() => onPickSlice?.(opt)}
                >
                  <path
                    d={describeRingSlice(cx, cy, innerR, outerR, startAng, endAng)}
                    fill={isActive ? "var(--pf-accent)" : "var(--pf-sidebar)"}
                    stroke="var(--pf-border)"
                    strokeWidth={1.2}
                    style={{ transition: "fill 160ms ease" }}
                  />
                  {opt.sub ? (
                    <>
                      <text
                        x={lx.toFixed(1)}
                        y={(ly - 1).toFixed(1)}
                        textAnchor="middle"
                        fontSize="13"
                        fontWeight="800"
                        fill={isActive ? "#ffffff" : "var(--pf-text)"}
                        style={{ pointerEvents: "none" }}
                      >
                        {opt.label}
                      </text>
                      <text
                        x={lx.toFixed(1)}
                        y={(ly + 11).toFixed(1)}
                        textAnchor="middle"
                        fontSize="9.5"
                        fontWeight="700"
                        opacity={0.85}
                        fill={isActive ? "#ffffff" : "var(--pf-text)"}
                        style={{ pointerEvents: "none" }}
                      >
                        {opt.sub}
                      </text>
                    </>
                  ) : (
                    <text
                      x={lx.toFixed(1)}
                      y={(ly + 5).toFixed(1)}
                      textAnchor="middle"
                      fontSize="13"
                      fontWeight="800"
                      fill={isActive ? "#ffffff" : "var(--pf-text)"}
                      style={{ pointerEvents: "none" }}
                    >
                      {opt.label}
                    </text>
                  )}
                </g>
              );
            })
          ) : (
            <circle
              cx={cx}
              cy={cy}
              r={(outerR + innerR) / 2}
              fill="none"
              stroke="var(--pf-border)"
              strokeWidth={outerR - innerR}
              strokeDasharray="6 6"
            />
          )}
        </g>

        {/* Tam trang va vong tien do */}
        {status !== "done" && (
          <>
            <circle cx={cx} cy={cy} r={innerR - 1} fill="var(--pf-card)" />
            <circle
              cx={cx}
              cy={cy}
              r={52}
              fill="none"
              stroke="var(--pf-border)"
              strokeWidth={4}
              opacity={isCollapsed ? 0.35 : 0.6}
            />
          </>
        )}
        {status === "converting" && (
          <circle
            cx={cx}
            cy={cy}
            r={52}
            fill="none"
            stroke="var(--pf-accent)"
            strokeWidth={5}
            strokeLinecap="round"
            strokeDasharray={ringCircumference}
            strokeDashoffset={strokeOffset}
            transform={`rotate(-90 ${cx} ${cy})`}
            style={{ transition: "stroke-dashoffset 180ms ease, stroke 200ms ease" }}
          />
        )}
      </svg>

      {/* Noi dung tam vong tron */}
      <div
        className={`pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center ${
          status === "done" ? "px-4" : "px-16"
        }`}
      >
        {status === "done" ? (
          <div className="flex flex-col items-center">
            <div className="pf-donut-done-circle">
              <svg
                className="pf-donut-done-check"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m5 12.6 4.7 4.7L19.2 7.5" />
              </svg>
              <span
                className="pf-donut-done-label text-[11px] font-bold"
                style={{ color: "var(--pf-success)" }}
              >
                {centerTop === "Xong!" ? "Hoàn tất" : centerTop}
              </span>
            </div>
            {centerSub && (
              <div
                className="pf-donut-done-pill mt-2.5 inline-flex max-w-[248px] items-center gap-1.5 rounded-full px-3 py-1.5 shadow-sm"
                style={{
                  backgroundColor: "var(--pf-card)",
                  border: "1px solid color-mix(in srgb, var(--pf-success) 38%, var(--pf-border))",
                }}
              >
                <span
                  className="max-w-[168px] truncate text-[11.5px] font-semibold"
                  style={{ color: "var(--pf-text)" }}
                  title={centerSub}
                >
                  {centerSub}
                </span>
                {resolvedExt && (
                  <span
                    className="pf-mono shrink-0 rounded-full px-1.5 py-0.5 text-[9.5px] font-extrabold leading-none"
                    style={{
                      backgroundColor: "color-mix(in srgb, var(--pf-success) 15%, transparent)",
                      color: "var(--pf-success)",
                    }}
                  >
                    {resolvedExt}
                  </span>
                )}
              </div>
            )}
          </div>
        ) : (
          <>
            <span
              className="pf-mono text-sm font-extrabold"
              style={{
                color:
                  status === "error"
                    ? "var(--pf-danger)"
                    : status === "converting"
                      ? "var(--pf-accent)"
                      : "var(--pf-text)",
              }}
            >
              {status === "converting" ? `${Math.round(clampedPct)}%` : centerTop}
            </span>
            <span
              className="mt-0.5 max-w-[100px] text-[10.5px] font-semibold leading-tight"
              style={{ color: "var(--pf-muted)" }}
            >
              {centerSub}
            </span>
          </>
        )}
      </div>
    </div>
  );
}
