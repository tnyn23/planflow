// Man hinh Lich Full 100% ngang + Ngan truot Slide-over Drawer (Kieu 2) + Dong thoi gian & Am lich
import { useEffect, useState } from "react";

import {
  Calendar,
  CheckCircle,
  ClockCircle,
  CloseCircle,
  TrashBinTrash,
} from "../../components/icons/SolarIcons";
import {
  approxLunarLabel,
  isoFromYmd,
  TASK_CATEGORIES,
} from "../../lib/helpers";
import { tr } from "../../lib/i18n";
import { formatDurationLabel, formatMinsToHHMM } from "../../lib/timebox";
import { formatLocalIsoDate, usePlanFlowStore } from "../../store/usePlanFlowStore";

const WEEKDAY_VN = [
  "Chủ nhật",
  "Thứ Hai",
  "Thứ Ba",
  "Thứ Tư",
  "Thứ Năm",
  "Thứ Sáu",
  "Thứ Bảy",
];

function parseIsoParts(iso: string): [number, number, number] | null {
  const parts = iso.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  const [y, m, d] = parts;
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return null;
  return [y, m, d];
}

function formatDateShort(iso: string): string {
  const p = parseIsoParts(iso);
  if (!p) return iso;
  return `${String(p[2]).padStart(2, "0")}/${String(p[1]).padStart(2, "0")}`;
}

function formatDateVn(iso: string): string {
  const p = parseIsoParts(iso);
  if (!p) return iso;
  const dt = new Date(p[0], p[1] - 1, p[2]);
  const dow = WEEKDAY_VN[dt.getDay()] ?? "";
  return `${dow}, ${String(p[2]).padStart(2, "0")}/${String(p[1]).padStart(2, "0")}/${p[0]}`;
}

function lunarForIso(iso: string): string {
  const p = parseIsoParts(iso);
  if (!p) return "";
  return approxLunarLabel(p[0], p[1] - 1, p[2]);
}

function categoryMeta(catId: string) {
  return TASK_CATEGORIES.find((c) => c.id === catId) ?? {
    id: catId,
    label: catId,
    color: "var(--pf-muted)",
  };
}

export function CalendarView() {
  const {
    settings,
    selectedDate,
    weekTasks,
    extras,
    setSelectedDate,
    manualUpdateTask,
    mutateExtras,
  } = usePlanFlowStore();

  const initParts = parseIsoParts(selectedDate);
  const now = new Date();
  const [calYear, setCalYear] = useState(initParts ? initParts[0] : now.getFullYear());
  const [calMonth, setCalMonth] = useState(initParts ? initParts[1] - 1 : now.getMonth());
  const [mode, setMode] = useState<"month" | "timeline">("month");
  const [sideOpen, setSideOpen] = useState(true);
  const [catFilter, setCatFilter] = useState<string>("all");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [editingTaskDateId, setEditingTaskDateId] = useState<string | null>(null);
  const [editingMarkerDateId, setEditingMarkerDateId] = useState<string | null>(null);

  // Form them danh dau su kien
  const [mkTitle, setMkTitle] = useState("");
  const [mkDate, setMkDate] = useState(selectedDate);
  const [mkTime, setMkTime] = useState("09:00");
  const [mkCat, setMkCat] = useState("Lịch hẹn");
  const [mkColor, setMkColor] = useState("#c96442");
  const [mkNote, setMkNote] = useState("");

  const todayIso = formatLocalIsoDate(new Date());

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  const shiftMonth = (delta: number) => {
    const dt = new Date(calYear, calMonth + delta, 1);
    setCalYear(dt.getFullYear());
    setCalMonth(dt.getMonth());
  };

  const selectDate = (iso: string, openDrawer = false) => {
    const p = parseIsoParts(iso);
    if (p) {
      setCalYear(p[0]);
      setCalMonth(p[1] - 1);
    }
    setMkDate(iso);
    setEditingTaskDateId(null);
    setEditingMarkerDateId(null);
    if (openDrawer) setDrawerOpen(true);
    void setSelectedDate(iso);
  };

  const switchMode = (nextMode: "month" | "timeline") => {
    setMode(nextMode);
    if (nextMode === "timeline") {
      setDrawerOpen(false);
    }
  };

  const handleAddMarker = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mkTitle.trim()) return;
    const targetDate = mkDate || selectedDate;
    mutateExtras(
      (prev) => ({
        ...prev,
        calMarkers: [
          {
            id: `mk-${Date.now()}`,
            date: targetDate,
            time: mkTime,
            title: mkTitle.trim(),
            category: mkCat,
            color: mkColor,
            note: mkNote.trim(),
          },
          ...prev.calMarkers,
        ],
      }),
      `Đã đánh dấu "${mkTitle.trim()}" vào ngày ${targetDate}`,
      true,
    );
    setMkTitle("");
    setMkNote("");
    setAddOpen(false);
    selectDate(targetDate, true);
  };

  const firstDowMon = (new Date(calYear, calMonth, 1).getDay() + 6) % 7;
  const cells = Array.from({ length: 42 }, (_, idx) => {
    const dt = new Date(calYear, calMonth, idx - firstDowMon + 1);
    const iso = isoFromYmd(dt.getFullYear(), dt.getMonth(), dt.getDate());
    return {
      iso,
      d: dt.getDate(),
      other: dt.getMonth() !== calMonth,
      isToday: iso === todayIso,
      lunar: approxLunarLabel(dt.getFullYear(), dt.getMonth(), dt.getDate()),
    };
  });

  const dayMarkers = [...extras.calMarkers]
    .filter((mk) => mk.date === selectedDate)
    .sort((a, b) => (a.time || "").localeCompare(b.time || ""));

  const dayTasks = [...weekTasks]
    .filter((t) => t.planned_date === selectedDate)
    .sort((a, b) => {
      const aDone = a.status === "done";
      const bDone = b.status === "done";
      if (aDone !== bDone) return aDone ? 1 : -1;
      return (a.timebox_start_min ?? 9999) - (b.timebox_start_min ?? 9999);
    });

  const doneCount = dayTasks.filter((t) => t.status === "done").length;
  const sortedMarkers = [...extras.calMarkers].sort((a, b) => a.date.localeCompare(b.date));
  const showMarkersInGrid = catFilter === "all" || catFilter === "markers";
  const showTaskInGrid = (category: string) =>
    catFilter === "all" || (catFilter !== "markers" && category === catFilter);

  return (
    <>
      <div className={`pf-cal-shell ${sideOpen ? "is-side-open" : ""}`}>
        {/* Cot trai Cach 5: + Them su kien, Mini-Calendar & Bo loc mau */}
        <div className="pf-cal-side-rail" aria-hidden={!sideOpen}>
          <aside className="pf-card pf-cal-side-inner flex flex-col gap-3.5 p-3.5">
            <button
              type="button"
              onClick={() => {
                setMode("month");
                setMkDate(selectedDate);
                setAddOpen(true);
                setDrawerOpen(true);
              }}
              className="inline-flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-opacity hover:opacity-90"
              style={{ backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
              Thêm sự kiện
            </button>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold">
                  Tháng {calMonth + 1}/{calYear}
                </span>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => shiftMonth(-1)}
                    aria-label="Tháng trước"
                    className="grid h-6 w-6 cursor-pointer place-items-center rounded-md text-xs font-bold hover:bg-black/5"
                    style={{ color: "var(--pf-muted)" }}
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    onClick={() => shiftMonth(1)}
                    aria-label="Tháng sau"
                    className="grid h-6 w-6 cursor-pointer place-items-center rounded-md text-xs font-bold hover:bg-black/5"
                    style={{ color: "var(--pf-muted)" }}
                  >
                    ›
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-7 gap-0.5 text-center text-[9.5px] font-bold" style={{ color: "var(--pf-muted)" }}>
                {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((w) => (
                  <span key={w}>{w}</span>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-0.5 text-center text-[10.5px]">
                {cells.map((c) => {
                  const hasAny =
                    extras.calMarkers.some((m) => m.date === c.iso) ||
                    weekTasks.some((t) => t.planned_date === c.iso);
                  const isSel = c.iso === selectedDate;
                  return (
                    <button
                      key={`mini-${c.iso}`}
                      type="button"
                      onClick={() => selectDate(c.iso, true)}
                      className="pf-mono relative grid h-6 cursor-pointer place-items-center rounded-md transition-colors hover:bg-black/5"
                      style={{
                        backgroundColor: c.isToday
                          ? "var(--pf-accent)"
                          : isSel
                            ? "var(--pf-accent-soft)"
                            : "transparent",
                        color: c.isToday
                          ? "var(--pf-accent-fg)"
                          : isSel
                            ? "var(--pf-accent)"
                            : c.other
                              ? "var(--pf-muted)"
                              : "var(--pf-text)",
                        opacity: c.other ? 0.45 : 1,
                        fontWeight: c.isToday || isSel || hasAny ? 700 : 500,
                      }}
                    >
                      {c.d}
                      {hasAny && !c.isToday && (
                        <span
                          className="absolute bottom-[1px] h-1 w-1 rounded-full"
                          style={{ backgroundColor: "var(--pf-accent)" }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-1 border-t pt-3" style={{ borderColor: "var(--pf-border)" }}>
              <span className="mb-0.5 text-[10.5px] font-bold uppercase tracking-wide" style={{ color: "var(--pf-muted)" }}>
                Bộ lọc hiển thị
              </span>
              {[
                { id: "all", label: "Tất cả mục", color: "var(--pf-text)" },
                { id: "markers", label: "Sự kiện đánh dấu", color: "var(--pf-accent)" },
                ...TASK_CATEGORIES.map((c) => ({ id: c.id, label: c.label, color: c.color })),
              ].map((flt) => {
                const active = catFilter === flt.id;
                return (
                  <button
                    key={flt.id}
                    type="button"
                    onClick={() => setCatFilter(flt.id)}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[11.5px] font-semibold transition-colors hover:bg-black/5"
                    style={{
                      backgroundColor: active ? "var(--pf-accent-soft)" : "transparent",
                      color: active ? "var(--pf-accent)" : "var(--pf-text)",
                    }}
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: flt.color }}
                      />
                      <span className="truncate">{flt.label}</span>
                    </span>
                    {active && <span className="text-[10px] font-extrabold">•</span>}
                  </button>
                );
              })}
            </div>
          </aside>
        </div>

        {/* Khu lich chinh sach se ben phai */}
        <div className="flex min-w-0 flex-col gap-3">
          <div className="pf-card w-full min-w-0 overflow-hidden p-3.5 sm:p-4">
            <div
              className="mb-3 flex flex-wrap items-center justify-between gap-2 pb-2.5"
              style={{ borderBottom: "1px solid var(--pf-border)" }}
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSideOpen((v) => !v)}
                  aria-expanded={sideOpen}
                  aria-label="Đóng/mở thanh bên lịch"
                  title={sideOpen ? "Ẩn lịch mini & bộ lọc" : "Hiện lịch mini & bộ lọc"}
                  className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg transition-colors"
                  style={
                    sideOpen
                      ? { backgroundColor: "var(--pf-accent-soft)", color: "var(--pf-accent)" }
                      : { backgroundColor: "var(--pf-sidebar)", color: "var(--pf-text)" }
                  }
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <rect x="3" y="4" width="18" height="16" rx="2.5" />
                    <path d="M9 4v16" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg text-sm font-bold"
                  style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
                  aria-label="Tháng trước"
                >
                  ‹
                </button>
                <h1 className="m-0 min-w-[126px] px-1 text-center text-[15px] font-bold">
                  Tháng {calMonth + 1}, {calYear}
                </h1>
                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg text-sm font-bold"
                  style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
                  aria-label="Tháng sau"
                >
                  ›
                </button>
                <button
                  type="button"
                  onClick={() => selectDate(todayIso, true)}
                  className="ml-0.5 cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-bold"
                  style={{ backgroundColor: "var(--pf-accent-soft)", color: "var(--pf-accent)" }}
                >
                  Hôm nay
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {mode === "month" && (
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(true)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors hover:opacity-90"
                    style={{
                      backgroundColor: "var(--pf-sidebar)",
                      border: "1px solid var(--pf-border)",
                      color: "var(--pf-text)",
                    }}
                  >
                    <Calendar weight="BoldDuotone" size={14} color="var(--pf-accent)" />
                    <span>Chi tiết {formatDateShort(selectedDate)}</span>
                  </button>
                )}
                <div
                  className="inline-flex rounded-xl p-0.5"
                  style={{ backgroundColor: "var(--pf-sidebar)", border: "1px solid var(--pf-border)" }}
                >
                  <button
                    type="button"
                    onClick={() => switchMode("month")}
                    className="cursor-pointer rounded-lg px-3 py-1 text-xs font-bold transition-colors"
                    style={
                      mode === "month"
                        ? { backgroundColor: "var(--pf-card)", color: "var(--pf-accent)" }
                        : { color: "var(--pf-muted)" }
                    }
                  >
                    {tr(settings.language, "calendar.monthView")}
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode("timeline")}
                    className="cursor-pointer rounded-lg px-3 py-1 text-xs font-bold transition-colors"
                    style={
                      mode === "timeline"
                        ? { backgroundColor: "var(--pf-card)", color: "var(--pf-accent)" }
                        : { color: "var(--pf-muted)" }
                    }
                  >
                    {tr(settings.language, "calendar.timelineView")}
                  </button>
                </div>
              </div>
            </div>

            {mode === "month" ? (
              <>
                <div
                  className="pf-cal-grid mb-2 text-center text-[11px] font-bold tracking-wide"
                  style={{ color: "var(--pf-muted)" }}
                >
                  {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((w) => (
                    <div key={w}>{w}</div>
                  ))}
                </div>
                <div className="pf-cal-grid">
                  {cells.map((c) => {
                    const mkList = showMarkersInGrid
                      ? extras.calMarkers
                          .filter((mk) => mk.date === c.iso)
                          .sort((a, b) => (a.time || "").localeCompare(b.time || ""))
                      : [];
                    const tList = weekTasks
                      .filter((t) => t.planned_date === c.iso && showTaskInGrid(t.category))
                      .sort((a, b) => {
                        const aDone = a.status === "done";
                        const bDone = b.status === "done";
                        if (aDone !== bDone) return aDone ? 1 : -1;
                        return (a.timebox_start_min ?? 9999) - (b.timebox_start_min ?? 9999);
                      });

                    const totalItems = mkList.length + tList.length;
                    const combined = [
                      ...mkList.map((mk) => ({ kind: "marker" as const, data: mk })),
                      ...tList.map((t) => ({ kind: "task" as const, data: t })),
                    ];
                    const visibleChips = combined.slice(0, 3);
                    const remainCount = totalItems - visibleChips.length;
                    const isSel = c.iso === selectedDate;
                    const isSpecialLunar = c.lunar.includes("ÂL");

                    return (
                      <button
                        key={c.iso}
                        type="button"
                        onClick={() => selectDate(c.iso, true)}
                        className="flex min-h-[104px] min-w-0 cursor-pointer flex-col gap-1.5 overflow-hidden rounded-xl p-2 text-left transition-all active:scale-[0.98] hover:shadow-[0_0_0_2px_color-mix(in_srgb,var(--pf-accent)_28%,transparent)] sm:min-h-[112px]"
                        style={{
                          border: `1.5px solid ${isSel ? "var(--pf-accent)" : "var(--pf-border)"}`,
                          backgroundColor: isSel
                            ? "color-mix(in srgb, var(--pf-accent-soft) 50%, var(--pf-card))"
                            : "var(--pf-card)",
                          opacity: c.other ? 0.45 : 1,
                        }}
                      >
                        <div className="flex w-full items-center justify-between gap-1">
                          <span
                            className="pf-mono inline-grid h-6 min-w-6 place-items-center rounded-full px-1 text-xs font-bold"
                            style={
                              c.isToday
                                ? { backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }
                                : undefined
                            }
                          >
                            {c.d}
                          </span>
                          {totalItems > 0 && (
                            <span
                              className="pf-mono rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none"
                              style={{ backgroundColor: "var(--pf-sidebar)", color: "var(--pf-muted)" }}
                            >
                              {totalItems}
                            </span>
                          )}
                        </div>

                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                          {visibleChips.map((item) => {
                            if (item.kind === "marker") {
                              const mk = item.data;
                              return (
                                <div
                                  key={mk.id}
                                  className="flex min-w-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold leading-tight"
                                  style={{
                                    borderLeft: `2.5px solid ${mk.color}`,
                                    backgroundColor: `color-mix(in srgb, ${mk.color} 14%, transparent)`,
                                    color: mk.color,
                                  }}
                                  title={mk.title}
                                >
                                  {mk.time && <span className="pf-mono flex-none opacity-90">{mk.time}</span>}
                                  <span className="truncate">{mk.title}</span>
                                </div>
                              );
                            }
                            const t = item.data;
                            const isDone = t.status === "done";
                            const dotColor = isDone ? "var(--pf-success)" : categoryMeta(t.category).color;
                            return (
                              <div
                                key={t.id}
                                className="flex min-w-0 items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[10.5px] leading-tight"
                                style={{
                                  borderLeft: `2.5px solid ${dotColor}`,
                                  backgroundColor: isDone
                                    ? "color-mix(in srgb, var(--pf-success) 14%, transparent)"
                                    : "var(--pf-bg)",
                                  color: isDone ? "var(--pf-success)" : "var(--pf-text)",
                                }}
                                title={t.title}
                              >
                                <span className={`truncate ${isDone ? "line-through" : ""}`}>{t.title}</span>
                              </div>
                            );
                          })}
                          {remainCount > 0 && (
                            <div className="pl-1 text-[10px] font-semibold" style={{ color: "var(--pf-muted)" }}>
                              +{remainCount} mục nữa
                            </div>
                          )}
                        </div>

                        <div className="mt-auto flex w-full items-center justify-end">
                          <span
                            className={`pf-mono text-[10px] ${isSpecialLunar ? "font-bold" : ""}`}
                            style={{ color: isSpecialLunar ? "var(--pf-accent)" : "var(--pf-muted)" }}
                          >
                            {c.lunar}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="flex flex-col gap-3 pt-1">
                <div className="flex items-center justify-between text-sm font-bold">
                  <span>Dòng thời gian Lịch hẹn &amp; Sự kiện sắp tới</span>
                  <span className="pf-mono text-xs" style={{ color: "var(--pf-muted)" }}>
                    Cửa sổ 21 ngày (từ -3 đến +18 ngày)
                  </span>
                </div>
                {sortedMarkers.length === 0 ? (
                  <div className="py-6 text-center text-xs" style={{ color: "var(--pf-muted)" }}>
                    Chưa có sự kiện nào — bấm <b>+ Thêm sự kiện</b> ở cột trái để ghim mốc mới.
                  </div>
                ) : (
                  sortedMarkers.map((mk) => {
                    const [ty, tm, td] = todayIso.split("-").map(Number);
                    const [my, mm, md] = mk.date.split("-").map(Number);
                    const diffDays = Math.round(
                      (Date.UTC(my, (mm || 1) - 1, md || 1) - Date.UTC(ty, (tm || 1) - 1, td || 1)) /
                        86_400_000,
                    );
                    const clampedStart = 3;
                    const endPos = Math.max(1, Math.min(21, clampedStart + diffDays));
                    const leftPct = (Math.min(clampedStart, endPos) / 21) * 100;
                    const widthPct = Math.max(18, (Math.abs(endPos - clampedStart) / 21) * 100);
                    const statusLabel =
                      diffDays < 0
                        ? `Quá hạn ${Math.abs(diffDays)} ngày`
                        : diffDays === 0
                          ? "Hôm nay"
                          : `Còn ${diffDays} ngày`;
                    return (
                      <button
                        key={mk.id}
                        type="button"
                        onClick={() => {
                          selectDate(mk.date, true);
                          switchMode("month");
                        }}
                        className="grid cursor-pointer grid-cols-1 items-center gap-2 rounded-lg p-1 text-left transition-colors hover:bg-black/5 sm:grid-cols-12"
                      >
                        <div className="flex items-center gap-2 text-xs font-bold sm:col-span-4">
                          <span
                            className="h-2.5 w-2.5 flex-none rounded-full"
                            style={{ backgroundColor: mk.color }}
                          />
                          <span className="truncate">{mk.title}</span>
                        </div>
                        <div
                          className="relative h-8 overflow-hidden rounded-lg sm:col-span-8"
                          style={{ backgroundColor: "var(--pf-sidebar)" }}
                        >
                          <div
                            aria-hidden="true"
                            className="absolute top-0 bottom-0 w-[2px]"
                            style={{ left: `${(clampedStart / 21) * 100}%`, backgroundColor: "var(--pf-accent)" }}
                            title="Hôm nay"
                          />
                          <div
                            className="pf-mono absolute top-1 bottom-1 flex items-center gap-1.5 overflow-hidden rounded-md px-2.5 text-[11px] font-bold text-white"
                            style={{
                              left: `${Math.min(leftPct, 100 - widthPct)}%`,
                              width: `${widthPct}%`,
                              backgroundColor: mk.color,
                            }}
                          >
                            <span className="truncate">
                              {mk.date}
                              {mk.time ? ` ${mk.time}` : ""} • {statusLabel} • {mk.category}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Ngan truot Slide-over Drawer (z-70/75: tren Pomodoro 50 & AI Dock 52, duoi Toast 98) */}
      <div
        onClick={() => setDrawerOpen(false)}
        aria-hidden="true"
        className={`pf-cal-backdrop ${drawerOpen ? "is-open" : ""}`}
      />
      <aside
        role="dialog"
        aria-modal="false"
        aria-label="Chi tiết ngày"
        aria-hidden={!drawerOpen}
        className={`pf-cal-drawer flex flex-col overflow-hidden rounded-2xl shadow-2xl ${
          drawerOpen ? "is-open" : ""
        }`}
        style={{
          backgroundColor: "var(--pf-card)",
          border: "1.5px solid var(--pf-border)",
        }}
      >
        {/* Header co dinh */}
        <div
          className="flex flex-none items-center justify-between gap-2 px-4 py-3.5"
          style={{ borderBottom: "1px solid var(--pf-border)" }}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className="grid h-8 w-8 flex-none place-items-center rounded-xl"
              style={{ backgroundColor: "var(--pf-accent-soft)", color: "var(--pf-accent)" }}
            >
              <Calendar weight="BoldDuotone" size={17} color="currentColor" />
            </span>
            <div className="min-w-0">
              <div className="truncate text-sm font-bold">{formatDateVn(selectedDate)}</div>
              <div className="pf-mono text-[11px]" style={{ color: "var(--pf-muted)" }}>
                Âm lịch: {lunarForIso(selectedDate)}
              </div>
                </div>
              </div>
              <div className="flex flex-none items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setMkDate(selectedDate);
                    setAddOpen((v) => !v);
                  }}
                  className="cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-bold"
                  style={{ backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }}
                >
                  {addOpen ? "Đóng form" : "+ Thêm đánh dấu"}
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg transition-colors hover:bg-black/5"
                  style={{ color: "var(--pf-muted)" }}
                  aria-label="Đóng chi tiết ngày"
                  title="Đóng (Esc)"
                >
                  <CloseCircle weight="BoldDuotone" size={19} color="currentColor" />
                </button>
              </div>
            </div>

            {/* Than Drawer cuon doc lap */}
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <div key={selectedDate} className="pf-cal-day-swap flex flex-col gap-4">
              {addOpen && (
                <form
                  onSubmit={handleAddMarker}
                  className="flex flex-col gap-2 rounded-xl p-3"
                  style={{
                    backgroundColor: "var(--pf-sidebar)",
                    border: "1.5px solid var(--pf-accent)",
                  }}
                >
                  <div className="text-xs font-bold" style={{ color: "var(--pf-accent)" }}>
                    Đánh dấu sự kiện / nhắc việc mới
                  </div>
                  <input
                    required
                    value={mkTitle}
                    onChange={(e) => setMkTitle(e.target.value)}
                    placeholder="Tên sự kiện (VD: Khám sức khỏe định kỳ)"
                    className="rounded-lg px-2.5 py-1.5 text-xs outline-none"
                    style={{ backgroundColor: "var(--pf-card)", border: "1px solid var(--pf-border)" }}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      value={mkDate}
                      onChange={(e) => setMkDate(e.target.value)}
                      className="pf-mono rounded-lg px-2 py-1 text-xs"
                      style={{ backgroundColor: "var(--pf-card)", border: "1px solid var(--pf-border)" }}
                    />
                    <input
                      type="time"
                      value={mkTime}
                      onChange={(e) => setMkTime(e.target.value)}
                      className="pf-mono rounded-lg px-2 py-1 text-xs"
                      style={{ backgroundColor: "var(--pf-card)", border: "1px solid var(--pf-border)" }}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={mkCat}
                      onChange={(e) => setMkCat(e.target.value)}
                      className="rounded-lg px-2 py-1 text-xs"
                      style={{ backgroundColor: "var(--pf-card)", border: "1px solid var(--pf-border)" }}
                    >
                      <option value="Lịch hẹn">Lịch hẹn / Họp</option>
                      <option value="Mốc quan trọng">Mốc quan trọng</option>
                      <option value="Cá nhân">Cá nhân / Gia đình</option>
                      <option value="Nhắc việc">Nhắc việc</option>
                    </select>
                    <select
                      value={mkColor}
                      onChange={(e) => setMkColor(e.target.value)}
                      className="rounded-lg px-2 py-1 text-xs"
                      style={{ backgroundColor: "var(--pf-card)", border: "1px solid var(--pf-border)" }}
                    >
                      <option value="#c96442">Cam đất</option>
                      <option value="#e05a5a">Đỏ san hô</option>
                      <option value="#4f93d2">Xanh dương</option>
                      <option value="#2f9e66">Xanh lá</option>
                      <option value="#d98a3c">Vàng ấm</option>
                    </select>
                  </div>
                  <input
                    value={mkNote}
                    onChange={(e) => setMkNote(e.target.value)}
                    placeholder="Ghi chú ngắn (tùy chọn)..."
                    className="rounded-lg px-2.5 py-1.5 text-xs outline-none"
                    style={{ backgroundColor: "var(--pf-card)", border: "1px solid var(--pf-border)" }}
                  />
                  <button
                    type="submit"
                    className="cursor-pointer rounded-lg py-1.5 text-xs font-bold"
                    style={{ backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }}
                  >
                    Lưu đánh dấu lên lịch
                  </button>
                </form>
              )}

              {/* Muc 1: Su kien danh dau */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs font-bold" style={{ color: "var(--pf-muted)" }}>
                  <span>Sự kiện đánh dấu ({dayMarkers.length})</span>
                </div>
                {dayMarkers.length === 0 ? (
                  <div
                    className="rounded-xl border border-dashed px-3 py-3 text-center text-xs"
                    style={{ borderColor: "var(--pf-border)", color: "var(--pf-muted)" }}
                  >
                    Chưa có sự kiện đánh dấu nào.
                  </div>
                ) : (
                  dayMarkers.map((mk) => {
                    const isEditingDate = editingMarkerDateId === mk.id;
                    return (
                      <div
                        key={mk.id}
                        className="flex flex-col gap-1.5 rounded-xl p-2.5"
                        style={{
                          backgroundColor: "var(--pf-bg)",
                          border: "1px solid var(--pf-border)",
                          borderLeft: `3.5px solid ${mk.color}`,
                        }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-bold leading-snug">{mk.title}</span>
                          <div className="flex flex-none items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() =>
                                setEditingMarkerDateId((prev) => (prev === mk.id ? null : mk.id))
                              }
                              className="grid h-6 w-6 cursor-pointer place-items-center rounded-md transition-colors hover:bg-black/5"
                              style={{
                                color: isEditingDate ? "var(--pf-accent)" : "var(--pf-muted)",
                                backgroundColor: isEditingDate ? "var(--pf-accent-soft)" : undefined,
                              }}
                              title="Đổi ngày sự kiện"
                              aria-label="Đổi ngày sự kiện"
                            >
                              <Calendar weight="BoldDuotone" size={13} color="currentColor" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                mutateExtras(
                                  (p) => ({ ...p, calMarkers: p.calMarkers.filter((x) => x.id !== mk.id) }),
                                  "Đã xóa đánh dấu trên lịch",
                                  true,
                                )
                              }
                              className="grid h-6 w-6 cursor-pointer place-items-center rounded-md transition-colors hover:bg-black/5"
                              style={{ color: "var(--pf-muted)" }}
                              title="Xóa đánh dấu"
                              aria-label="Xóa đánh dấu"
                            >
                              <TrashBinTrash weight="BoldDuotone" size={13} color="currentColor" />
                            </button>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span
                            className="rounded px-1.5 py-0.5 font-bold"
                            style={{
                              backgroundColor: `color-mix(in srgb, ${mk.color} 16%, transparent)`,
                              color: mk.color,
                            }}
                          >
                            {mk.category}
                          </span>
                          {mk.time && (
                            <span className="pf-mono" style={{ color: "var(--pf-muted)" }}>
                              {mk.time}
                            </span>
                          )}
                        </div>
                        {mk.note && (
                          <div className="text-[11.5px] leading-snug" style={{ color: "var(--pf-muted)" }}>
                            {mk.note}
                          </div>
                        )}
                        {isEditingDate && (
                          <div
                            className="mt-0.5 flex items-center gap-2 rounded-lg px-2 py-1.5 text-[11px]"
                            style={{ backgroundColor: "var(--pf-sidebar)", border: "1px solid var(--pf-border)" }}
                          >
                            <span style={{ color: "var(--pf-muted)" }}>Chuyển sang:</span>
                            <input
                              type="date"
                              value={mk.date}
                              onChange={(e) => {
                                const nextDate = e.target.value;
                                if (!nextDate || nextDate === mk.date) return;
                                mutateExtras(
                                  (p) => ({
                                    ...p,
                                    calMarkers: p.calMarkers.map((x) =>
                                      x.id === mk.id ? { ...x, date: nextDate } : x,
                                    ),
                                  }),
                                  `Đã đổi ngày đánh dấu sang ${nextDate}`,
                                  true,
                                );
                                selectDate(nextDate, true);
                              }}
                              className="pf-mono flex-1 rounded px-1.5 py-0.5 text-[11px]"
                              style={{ backgroundColor: "var(--pf-card)", border: "1px solid var(--pf-border)" }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Muc 2: Cong viec trong ngay */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs font-bold" style={{ color: "var(--pf-muted)" }}>
                  <span>Công việc trong ngày ({dayTasks.length})</span>
                  {dayTasks.length > 0 && (
                    <span className="pf-mono text-[11px] font-semibold">
                      {doneCount}/{dayTasks.length} xong
                    </span>
                  )}
                </div>
                {dayTasks.length > 0 && (
                  <div className="flex flex-col gap-2">
                    {dayTasks.map((t) => {
                      const isDone = t.status === "done";
                      const cat = categoryMeta(t.category);
                      const isEditingDate = editingTaskDateId === t.id;
                      return (
                        <div
                          key={t.id}
                          className="flex flex-col gap-1.5 rounded-xl p-2.5 transition-colors"
                          style={{
                            backgroundColor: isDone
                              ? "color-mix(in srgb, var(--pf-success) 12%, transparent)"
                              : "var(--pf-bg)",
                            border: `1px solid ${
                              isDone
                                ? "color-mix(in srgb, var(--pf-success) 42%, var(--pf-border))"
                                : "var(--pf-border)"
                            }`,
                          }}
                        >
                          <div className="flex items-start gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                void manualUpdateTask(
                                  { id: t.id, status: isDone ? "todo" : "done" },
                                  isDone ? "Đã mở lại công việc" : "Đã hoàn thành công việc",
                                )
                              }
                              aria-label={isDone ? "Mở lại công việc" : "Đánh dấu hoàn thành"}
                              className="mt-0.5 grid h-5 w-5 flex-none cursor-pointer place-items-center rounded-full transition-colors"
                              style={
                                isDone
                                  ? { color: "var(--pf-success)" }
                                  : { border: "1.8px solid var(--pf-border)", backgroundColor: "var(--pf-card)" }
                              }
                            >
                              {isDone && <CheckCircle weight="BoldDuotone" size={20} color="currentColor" />}
                            </button>

                            <div className="min-w-0 flex-1">
                              <div
                                className={`line-clamp-2 text-[12.5px] font-semibold leading-snug ${
                                  isDone ? "line-through" : ""
                                }`}
                                style={{ color: isDone ? "var(--pf-success)" : "var(--pf-text)" }}
                              >
                                {t.title}
                              </div>
                              <div
                                className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10.5px]"
                                style={{ color: "var(--pf-muted)" }}
                              >
                                <span className="inline-flex items-center gap-1">
                                  <span
                                    className="h-1.5 w-1.5 rounded-full"
                                    style={{ backgroundColor: cat.color }}
                                  />
                                  {cat.label}
                                </span>
                                <span className="pf-mono font-bold">{t.priority}</span>
                                {t.is_mit && (
                                  <span
                                    className="rounded px-1.5 py-0.5 text-[9.5px] font-bold"
                                    style={{
                                      backgroundColor: "var(--pf-accent-soft)",
                                      color: "var(--pf-accent)",
                                    }}
                                  >
                                    MIT
                                  </span>
                                )}
                                {isDone && (
                                  <span
                                    className="rounded px-1.5 py-0.5 text-[9.5px] font-bold"
                                    style={{
                                      backgroundColor: "var(--pf-card)",
                                      color: "var(--pf-success)",
                                      border: "1px solid color-mix(in srgb, var(--pf-success) 35%, transparent)",
                                    }}
                                  >
                                    Đã xong
                                  </span>
                                )}
                                {t.timebox_start_min !== null && (
                                  <span
                                    className="pf-mono inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-semibold"
                                    style={{ backgroundColor: "var(--pf-sidebar)", color: "var(--pf-text)" }}
                                  >
                                    <ClockCircle weight="BoldDuotone" size={11} color="currentColor" />
                                    {formatMinsToHHMM(t.timebox_start_min)}
                                    {t.estimate_minutes ? ` · ${formatDurationLabel(t.estimate_minutes)}` : ""}
                                  </span>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                setEditingTaskDateId((prev) => (prev === t.id ? null : t.id))
                              }
                              className="grid h-7 w-7 flex-none cursor-pointer place-items-center rounded-lg transition-colors hover:bg-black/5"
                              style={{
                                backgroundColor: isEditingDate ? "var(--pf-accent-soft)" : "var(--pf-sidebar)",
                                color: isEditingDate ? "var(--pf-accent)" : "var(--pf-muted)",
                                border: "1px solid var(--pf-border)",
                              }}
                              title="Đổi ngày công việc"
                              aria-label="Đổi ngày công việc"
                            >
                              <Calendar weight="BoldDuotone" size={13} color="currentColor" />
                            </button>
                          </div>

                          {isEditingDate && (
                            <div
                              className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[11px]"
                              style={{ backgroundColor: "var(--pf-sidebar)", border: "1px solid var(--pf-border)" }}
                            >
                              <span style={{ color: "var(--pf-muted)" }}>Chuyển sang:</span>
                              <input
                                type="date"
                                value={t.planned_date ?? selectedDate}
                                onChange={(e) => {
                                  const nd = e.target.value;
                                  if (!nd || nd === t.planned_date) return;
                                  void manualUpdateTask(
                                    { id: t.id, planned_date: nd },
                                    `Đã đổi ngày công việc sang ${nd}`,
                                  );
                                  selectDate(nd, true);
                                }}
                                className="pf-mono flex-1 rounded px-1.5 py-0.5 text-[11px]"
                                style={{ backgroundColor: "var(--pf-card)", border: "1px solid var(--pf-border)" }}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {dayMarkers.length === 0 && dayTasks.length === 0 && (
                <div
                  className="rounded-xl border border-dashed px-3 py-6 text-center text-xs"
                  style={{ borderColor: "var(--pf-border)", color: "var(--pf-muted)" }}
                >
                  Ngày này đang trống. Bấm <b>+ Thêm đánh dấu</b> phía trên để ghim lịch hẹn hoặc sự kiện.
                </div>
              )}
          </div>
        </div>
      </aside>
    </>
  );
}
