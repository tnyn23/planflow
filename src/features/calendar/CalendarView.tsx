// Man hinh Lich & Am lich kieu iPhone (L1 + AL1 + V2 + Y2): 42 o minmax chong tran, + Them danh dau & Doi ngay truc tiep
import { useRef, useState } from "react";

import { Calendar, Flag, MagicStick3, TrashBinTrash } from "../../components/icons/SolarIcons";
import { AiSpinner } from "../../components/ui/AiLoadingBar";
import {
  approxLunarLabel,
  describeCountdown,
  downloadTextFile,
  isoFromYmd,
  MILESTONE_KIND_META,
} from "../../lib/helpers";
import { tr } from "../../lib/i18n";
import { buildIcsCalendar, parseIcsEvents } from "../../lib/ics";
import { formatLocalIsoDate, usePlanFlowStore } from "../../store/usePlanFlowStore";
import { TaskCard } from "../daily/TaskCard";

export function CalendarView() {
  const {
    settings,
    selectedDate,
    weekTasks,
    milestones,
    extras,
    planningMilestoneId,
    setSelectedDate,
    manualUpdateTask,
    createMilestone,
    updateMilestone,
    softDeleteMilestone,
    runBackPlanner,
    mutateExtras,
    pushToast,
  } = usePlanFlowStore();

  const icsInputRef = useRef<HTMLInputElement | null>(null);

  const initParts = selectedDate.split("-").map(Number);
  const [calYear, setCalYear] = useState(initParts[0] || new Date().getFullYear());
  const [calMonth, setCalMonth] = useState((initParts[1] || new Date().getMonth() + 1) - 1);
  const [mode, setMode] = useState<"month" | "timeline">("month");
  const [addOpen, setAddOpen] = useState(false);

  // Form them danh dau su kien
  const [mkTitle, setMkTitle] = useState("");
  const [mkDate, setMkDate] = useState(selectedDate);
  const [mkTime, setMkTime] = useState("09:00");
  const [mkCat, setMkCat] = useState("Lịch hẹn");
  const [mkColor, setMkColor] = useState("#c96442");
  const [mkNote, setMkNote] = useState("");

  // Form gon quan ly Moc han chot ngay tren Lich (thay the trang Muc tieu rieng)
  const [msAddOpen, setMsAddOpen] = useState(false);
  const [msTitle, setMsTitle] = useState("");
  const [msKind, setMsKind] = useState("deadline");
  const [msDate, setMsDate] = useState(selectedDate);
  const [msColor, setMsColor] = useState("#c96442");
  const [editingMsId, setEditingMsId] = useState<string | null>(null);
  const [editMsTitle, setEditMsTitle] = useState("");
  const [editMsDate, setEditMsDate] = useState("");
  const [editMsColor, setEditMsColor] = useState("#c96442");

  const handleCreateMilestone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!msTitle.trim()) return;
    void createMilestone(msTitle.trim(), msKind, msDate || selectedDate, msColor);
    setMsTitle("");
    setMsAddOpen(false);
  };

  const todayIso = formatLocalIsoDate(new Date());

  const shiftMonth = (delta: number) => {
    const dt = new Date(calYear, calMonth + delta, 1);
    setCalYear(dt.getFullYear());
    setCalMonth(dt.getMonth());
  };

  const selectDate = (iso: string) => {
    const [y, m] = iso.split("-").map(Number);
    if (y && m) {
      setCalYear(y);
      setCalMonth(m - 1);
    }
    setMkDate(iso);
    void setSelectedDate(iso);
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
    selectDate(targetDate);
  };

  const exportIcs = () => {
    const content = buildIcsCalendar(milestones, extras.calMarkers);
    downloadTextFile("planflow-calendar.ics", content, "text/calendar");
    pushToast("Đã xuất file lịch planflow-calendar.ics");
  };

  const handleImportIcs = (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const raw = typeof reader.result === "string" ? reader.result : "";
      const events = parseIcsEvents(raw);
      if (events.length === 0) {
        pushToast("Không tìm thấy sự kiện VEVENT hợp lệ trong tệp .ics");
        return;
      }
      const existingKeys = new Set(extras.calMarkers.map((m) => `${m.date}|${m.title.toLowerCase()}`));
      const fresh = events
        .filter((ev) => !existingKeys.has(`${ev.date}|${ev.title.toLowerCase()}`))
        .map((ev, idx) => ({
          id: `mk-ics-${Date.now()}-${idx}`,
          date: ev.date,
          time: ev.time,
          title: ev.title,
          category: "Lịch hẹn",
          color: "#4f93d2",
          note: ev.note,
        }));
      if (fresh.length === 0) {
        pushToast("Tất cả sự kiện trong tệp .ics đã có trên lịch");
        return;
      }
      mutateExtras(
        (prev) => ({
          ...prev,
          calMarkers: [...fresh, ...prev.calMarkers],
        }),
        `Đã nhập ${fresh.length} sự kiện từ "${f.name}"`,
        true,
      );
      selectDate(fresh[0].date);
    };
    reader.readAsText(f, "utf-8");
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

  const dayTasks = weekTasks.filter((t) => t.planned_date === selectedDate);
  const dayMilestones = milestones.filter((m) => m.target_date === selectedDate);
  const dayMarkers = extras.calMarkers.filter((mk) => mk.date === selectedDate);

  return (
    <div className="flex flex-col gap-4">
      <div className="pf-card flex flex-wrap items-center justify-between gap-2 p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Calendar weight="BoldDuotone" size={18} color="#d98a3c" />
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            className="cursor-pointer rounded-lg px-2.5 py-1 text-sm font-bold"
            style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
          >
            ‹
          </button>
          <select
            value={calMonth}
            onChange={(e) => setCalMonth(Number(e.target.value))}
            className="rounded-lg px-2 py-1 text-xs font-bold"
            style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
          >
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i} value={i}>
                Tháng {i + 1}
              </option>
            ))}
          </select>
          <select
            value={calYear}
            onChange={(e) => setCalYear(Number(e.target.value))}
            className="pf-mono rounded-lg px-2 py-1 text-xs font-bold"
            style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
          >
            {[2025, 2026, 2027, 2028].map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            className="cursor-pointer rounded-lg px-2.5 py-1 text-sm font-bold"
            style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
          >
            ›
          </button>
          <button
            type="button"
            onClick={() => selectDate(todayIso)}
            className="cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold"
            style={{ backgroundColor: "var(--pf-sidebar)" }}
          >
            Hôm nay
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMode("month")}
            className="cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold"
            style={
              mode === "month"
                ? { backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }
                : { backgroundColor: "var(--pf-sidebar)" }
            }
          >
            {tr(settings.language, "calendar.monthView")}
          </button>
          <button
            type="button"
            onClick={() => setMode("timeline")}
            className="cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold"
            style={
              mode === "timeline"
                ? { backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }
                : { backgroundColor: "var(--pf-sidebar)" }
            }
          >
            {tr(settings.language, "calendar.timelineView")}
          </button>
          <input
            ref={icsInputRef}
            type="file"
            accept=".ics,text/calendar"
            className="hidden"
            onChange={(e) => {
              handleImportIcs(e.target.files);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => icsInputRef.current?.click()}
            className="cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold"
            style={{ backgroundColor: "var(--pf-sidebar)", border: "1px solid var(--pf-border)" }}
          >
            {tr(settings.language, "calendar.importIcs")}
          </button>
          <button
            type="button"
            onClick={exportIcs}
            className="cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold"
            style={{ backgroundColor: "var(--pf-accent-soft)", color: "var(--pf-accent)" }}
          >
            {tr(settings.language, "calendar.exportIcs")}
          </button>
        </div>
      </div>

      {mode === "month" ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="pf-card min-w-0 overflow-hidden p-3.5 lg:col-span-8">
            <div
              className="pf-cal-grid mb-2 text-center text-[11px] font-bold"
              style={{ color: "var(--pf-muted)" }}
            >
              {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((w) => (
                <div key={w}>{w}</div>
              ))}
            </div>
            <div className="pf-cal-grid">
              {cells.map((c) => {
                const tList = weekTasks.filter((t) => t.planned_date === c.iso);
                const mList = milestones.filter((m) => m.target_date === c.iso);
                const mkList = extras.calMarkers.filter((mk) => mk.date === c.iso);
                const dotColors = [
                  ...mList.map((m) => m.color_hex),
                  ...mkList.map((mk) => mk.color),
                  ...tList
                    .slice(0, 3)
                    .map((t) =>
                      t.priority === "P1"
                        ? "var(--pf-p1)"
                        : t.priority === "P2"
                          ? "var(--pf-p2)"
                          : "var(--pf-p3)",
                    ),
                ].slice(0, 5);
                const firstLabel = mList[0]?.title || mkList[0]?.title || "";
                const firstColor = mList[0]?.color_hex || mkList[0]?.color || "var(--pf-accent)";
                const totalItems = tList.length + mList.length + mkList.length;
                const isSel = c.iso === selectedDate;

                return (
                  <button
                    key={c.iso}
                    type="button"
                    onClick={() => selectDate(c.iso)}
                    className="flex min-h-[76px] min-w-0 cursor-pointer flex-col justify-between gap-1 overflow-hidden rounded-xl p-1.5 text-left transition-all"
                    style={{
                      border: `1.5px solid ${isSel ? "var(--pf-accent)" : "var(--pf-border)"}`,
                      backgroundColor: isSel ? "var(--pf-accent-soft)" : "var(--pf-card)",
                      opacity: c.other ? 0.42 : 1,
                    }}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span
                        className="pf-mono inline-grid h-6 w-6 place-items-center rounded-full text-xs font-bold"
                        style={
                          c.isToday
                            ? { backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }
                            : undefined
                        }
                      >
                        {c.d}
                      </span>
                      {totalItems > 0 && (
                        <span className="pf-mono text-[10px] font-bold" style={{ color: "var(--pf-muted)" }}>
                          {totalItems}
                        </span>
                      )}
                    </div>

                    {firstLabel && (
                      <div
                        className="max-w-full truncate rounded px-1 py-0.5 text-[10px] font-semibold"
                        style={{
                          backgroundColor: `color-mix(in srgb, ${firstColor} 16%, transparent)`,
                          color: firstColor,
                        }}
                      >
                        {firstLabel}
                      </div>
                    )}

                    <div className="flex w-full items-end justify-between gap-1">
                      <div className="flex flex-wrap items-center gap-[3px]">
                        {dotColors.map((col, idx) => (
                          <span
                            key={idx}
                            className="h-1.5 w-1.5 flex-none rounded-full"
                            style={{ backgroundColor: col }}
                          />
                        ))}
                      </div>
                      <span className="pf-mono text-[9.5px]" style={{ color: "var(--pf-muted)" }}>
                        {c.lunar}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Cot phai: Chi tiet ngay + Them danh dau + Doi ngay */}
          <div className="pf-card flex min-w-0 flex-col gap-3 p-4 lg:col-span-4">
            <div className="flex items-center justify-between gap-2">
              <span className="pf-mono flex items-center gap-1.5 text-sm font-bold">
                <Calendar weight="BoldDuotone" size={16} color="#d98a3c" />
                {selectedDate}
              </span>
              <button
                type="button"
                onClick={() => {
                  setMkDate(selectedDate);
                  setAddOpen((v) => !v);
                }}
                className="cursor-pointer rounded-lg px-2.5 py-1 text-xs font-bold"
                style={{ backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }}
              >
                {addOpen ? "Đóng" : "+ Thêm đánh dấu"}
              </button>
            </div>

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

            {dayMilestones.map((m) => (
              <div
                key={m.id}
                className="flex flex-col gap-1 rounded-xl p-2.5"
                style={{
                  backgroundColor: "var(--pf-bg)",
                  border: "1px solid var(--pf-border)",
                  borderLeft: `4px solid ${m.color_hex}`,
                }}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-bold">
                  <span className="flex items-center gap-1.5">
                    <Flag weight="BoldDuotone" size={14} color={m.color_hex} />
                    {m.title}
                  </span>
                  <span className="pf-mono">{m.progress_pct}%</span>
                </div>
                <span className="text-[11px]" style={{ color: "var(--pf-muted)" }}>
                  Mốc quan trọng • Đích {m.target_date}
                </span>
              </div>
            ))}

            {dayMarkers.map((mk) => (
              <div
                key={mk.id}
                className="flex flex-col gap-1.5 rounded-xl p-2.5"
                style={{
                  backgroundColor: "var(--pf-bg)",
                  border: "1px solid var(--pf-border)",
                  borderLeft: `4px solid ${mk.color}`,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold">{mk.title}</span>
                  <button
                    type="button"
                    onClick={() =>
                      mutateExtras(
                        (p) => ({ ...p, calMarkers: p.calMarkers.filter((x) => x.id !== mk.id) }),
                        "Đã xóa đánh dấu trên lịch",
                        true,
                      )
                    }
                    className="cursor-pointer rounded p-1"
                    title="Xóa đánh dấu"
                  >
                    <TrashBinTrash weight="BoldDuotone" size={13} color="#6e675b" />
                  </button>
                </div>
                <div className="flex items-center gap-2 text-[11px]">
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
                  <div className="text-[11.5px]" style={{ color: "var(--pf-muted)" }}>
                    {mk.note}
                  </div>
                )}
                <div className="flex items-center gap-2 text-[11px]">
                  <span style={{ color: "var(--pf-muted)" }}>Đổi ngày:</span>
                  <input
                    type="date"
                    value={mk.date}
                    onChange={(e) => {
                      const nextDate = e.target.value;
                      if (!nextDate) return;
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
                      selectDate(nextDate);
                    }}
                    className="pf-mono rounded px-1.5 py-0.5 text-[11px]"
                    style={{ backgroundColor: "var(--pf-card)", border: "1px solid var(--pf-border)" }}
                  />
                </div>
              </div>
            ))}

            {dayTasks.length > 0 && (
              <div className="flex flex-col gap-2">
                <div className="text-[11.5px] font-bold" style={{ color: "var(--pf-muted)" }}>
                  Công việc trong ngày ({dayTasks.length})
                </div>
                {dayTasks.map((t) => (
                  <div key={t.id} className="flex flex-col gap-1">
                    <TaskCard task={t} compact />
                    <div className="flex items-center gap-2 pl-1 text-[11px]">
                      <span style={{ color: "var(--pf-muted)" }}>Đổi ngày việc:</span>
                      <input
                        type="date"
                        value={t.planned_date ?? selectedDate}
                        onChange={(e) => {
                          const nd = e.target.value;
                          if (!nd) return;
                          void manualUpdateTask(
                            { id: t.id, planned_date: nd },
                            `Đã đổi ngày công việc sang ${nd}`,
                          );
                          selectDate(nd);
                        }}
                        className="pf-mono rounded px-1.5 py-0.5 text-[11px]"
                        style={{ backgroundColor: "var(--pf-card)", border: "1px solid var(--pf-border)" }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {dayMilestones.length === 0 && dayMarkers.length === 0 && dayTasks.length === 0 && (
              <div
                className="rounded-xl border border-dashed px-3 py-6 text-center text-xs"
                style={{ borderColor: "var(--pf-border)", color: "var(--pf-muted)" }}
              >
                Ngày này đang trống. Bấm <b>+ Thêm đánh dấu</b> phía trên để ghim lịch hẹn hoặc sự kiện.
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="pf-card flex flex-col gap-3 p-4">
          <div className="flex items-center justify-between text-sm font-bold">
            <span>Dòng thời gian Các Mốc Sắp Tới</span>
            <span className="pf-mono text-xs" style={{ color: "var(--pf-muted)" }}>
              Cửa sổ 21 ngày (từ -3 đến +18 ngày)
            </span>
          </div>
          {milestones.map((m) => {
            const [ty, tm, td] = todayIso.split("-").map(Number);
            const [my, mm, md] = m.target_date.split("-").map(Number);
            const diffDays = Math.round(
              (Date.UTC(my, (mm || 1) - 1, md || 1) - Date.UTC(ty, (tm || 1) - 1, td || 1)) /
                86_400_000,
            );
            const clampedStart = 3; // vi tri cot hom nay trong cua so 21 ngay
            const endPos = Math.max(1, Math.min(21, clampedStart + diffDays));
            const leftPct = (Math.min(clampedStart, endPos) / 21) * 100;
            const widthPct = Math.max(16, (Math.abs(endPos - clampedStart) / 21) * 100);
            const statusLabel =
              diffDays < 0
                ? `Quá hạn ${Math.abs(diffDays)} ngày`
                : diffDays === 0
                  ? "Hôm nay"
                  : `Còn ${diffDays} ngày`;
            return (
              <div key={m.id} className="grid grid-cols-1 items-center gap-2 sm:grid-cols-12">
                <div className="flex items-center gap-1.5 text-xs font-bold sm:col-span-4">
                  <Flag weight="BoldDuotone" size={14} color={m.color_hex} />
                  <span className="truncate">{m.title}</span>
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
                      backgroundColor: m.color_hex,
                    }}
                  >
                    <span className="truncate">{m.target_date} • {statusLabel} • {m.progress_pct}%</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Khoi quan ly Moc han chot gon ngay tren Lich (thay the trang Muc tieu rieng) */}
      <div className="pf-card flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-2 text-sm font-bold">
            <Flag weight="BoldDuotone" size={17} color="#e05a5a" />
            Mốc hạn chót ({milestones.length})
          </span>
          <button
            type="button"
            onClick={() => {
              setMsDate(selectedDate);
              setMsAddOpen((v) => !v);
            }}
            className="cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold"
            style={{ backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }}
          >
            {msAddOpen ? "Đóng" : "+ Thêm mốc"}
          </button>
        </div>

        {msAddOpen && (
          <form onSubmit={handleCreateMilestone} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
            <input
              required
              value={msTitle}
              onChange={(e) => setMsTitle(e.target.value)}
              placeholder="Tên mốc hạn chót (VD: Nộp báo cáo đồ án)..."
              className="rounded-xl px-3 py-2 text-xs outline-none sm:col-span-5"
              style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
            />
            <select
              value={msKind}
              onChange={(e) => setMsKind(e.target.value)}
              className="rounded-xl px-2.5 py-2 text-xs sm:col-span-2"
              style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
            >
              {Object.entries(MILESTONE_KIND_META).map(([k, meta]) => (
                <option key={k} value={k}>
                  {meta.label}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={msDate}
              onChange={(e) => setMsDate(e.target.value)}
              className="pf-mono rounded-xl px-2 py-2 text-xs sm:col-span-2"
              style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
            />
            <div className="flex items-center gap-1.5 sm:col-span-1">
              {["#c96442", "#4f93d2", "#2f9e66", "#d98a3c"].map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setMsColor(hex)}
                  aria-label={`Chọn màu ${hex}`}
                  className="h-5 w-5 cursor-pointer rounded-full border-2"
                  style={{
                    backgroundColor: hex,
                    borderColor: msColor === hex ? "var(--pf-text)" : "transparent",
                  }}
                />
              ))}
            </div>
            <button
              type="submit"
              className="cursor-pointer rounded-xl px-3 py-2 text-xs font-bold sm:col-span-2"
              style={{ backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }}
            >
              Lưu mốc
            </button>
          </form>
        )}

        {milestones.length === 0 ? (
          <div className="text-xs" style={{ color: "var(--pf-muted)" }}>
            Chưa có mốc hạn chót nào. Bấm <b>+ Thêm mốc</b> để theo dõi ngày nộp hoặc sự kiện quan trọng.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {milestones.map((m) => {
              const cd = describeCountdown(m.target_date, todayIso, m.status, m.progress_pct);
              const kindLabel = MILESTONE_KIND_META[m.kind]?.label ?? m.kind;
              const isEditing = editingMsId === m.id;
              return (
                <div
                  key={m.id}
                  className="flex flex-col gap-2 rounded-xl p-3"
                  style={{ backgroundColor: "var(--pf-sidebar)", border: "1px solid var(--pf-border)" }}
                >
                  {isEditing ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void updateMilestone({
                          id: m.id,
                          title: editMsTitle.trim() || m.title,
                          target_date: editMsDate || m.target_date,
                          color_hex: editMsColor,
                        });
                        setEditingMsId(null);
                      }}
                      className="flex flex-col gap-2"
                    >
                      <input
                        required
                        value={editMsTitle}
                        onChange={(e) => setEditMsTitle(e.target.value)}
                        className="rounded-lg px-2.5 py-1.5 text-xs outline-none"
                        style={{ backgroundColor: "var(--pf-card)", border: "1px solid var(--pf-border)" }}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="date"
                          value={editMsDate}
                          onChange={(e) => setEditMsDate(e.target.value)}
                          className="pf-mono rounded-lg px-2 py-1 text-[11px]"
                          style={{ backgroundColor: "var(--pf-card)", border: "1px solid var(--pf-border)" }}
                        />
                        <div className="flex items-center gap-1">
                          {["#c96442", "#4f93d2", "#2f9e66", "#d98a3c"].map((hex) => (
                            <button
                              key={hex}
                              type="button"
                              onClick={() => setEditMsColor(hex)}
                              className="h-4 w-4 cursor-pointer rounded-full border-2"
                              style={{
                                backgroundColor: hex,
                                borderColor: editMsColor === hex ? "var(--pf-text)" : "transparent",
                              }}
                            />
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => setEditingMsId(null)}
                          className="ml-auto cursor-pointer rounded-lg px-2 py-1 text-[11px] font-semibold"
                          style={{ backgroundColor: "var(--pf-card)" }}
                        >
                          Hủy
                        </button>
                        <button
                          type="submit"
                          className="cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold"
                          style={{ backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }}
                        >
                          Lưu
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-start gap-2">
                          <Flag weight="BoldDuotone" size={16} color={m.color_hex} />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold">{m.title}</div>
                            <div className="pf-mono text-[10.5px]" style={{ color: "var(--pf-muted)" }}>
                              {kindLabel} • Đích {m.target_date} • {m.completed_tasks}/{m.total_tasks} việc ({m.progress_pct}%)
                            </div>
                          </div>
                        </div>
                        <span
                          className="flex-none rounded-full px-2 py-0.5 text-[10.5px] font-bold"
                          style={{
                            backgroundColor:
                              cd.tone === "done"
                                ? "color-mix(in srgb, var(--pf-success) 16%, transparent)"
                                : cd.tone === "danger"
                                  ? "color-mix(in srgb, var(--pf-danger) 15%, transparent)"
                                  : cd.tone === "warn"
                                    ? "color-mix(in srgb, var(--pf-p2) 18%, transparent)"
                                    : "var(--pf-card)",
                            color:
                              cd.tone === "done"
                                ? "var(--pf-success)"
                                : cd.tone === "danger"
                                  ? "var(--pf-danger)"
                                  : cd.tone === "warn"
                                    ? "var(--pf-p2)"
                                    : "var(--pf-muted)",
                          }}
                        >
                          {cd.text}
                        </span>
                      </div>
                      <div
                        className="h-1.5 overflow-hidden rounded-full"
                        style={{ backgroundColor: "var(--pf-card)" }}
                      >
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${m.progress_pct}%`, backgroundColor: m.color_hex }}
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={planningMilestoneId === m.id}
                          onClick={() => void runBackPlanner(m.id)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold disabled:opacity-60"
                          style={{ backgroundColor: "var(--pf-accent-soft)", color: "var(--pf-accent)" }}
                        >
                          {planningMilestoneId === m.id ? (
                            <AiSpinner size={12} />
                          ) : (
                            <MagicStick3 weight="BoldDuotone" size={12} color="currentColor" />
                          )}
                          {planningMilestoneId === m.id ? "Đang chia..." : "AI chia bước"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMsId(m.id);
                            setEditMsTitle(m.title);
                            setEditMsDate(m.target_date);
                            setEditMsColor(m.color_hex);
                          }}
                          className="cursor-pointer rounded-lg px-2 py-1 text-[11px] font-semibold"
                          style={{ backgroundColor: "var(--pf-card)" }}
                        >
                          Sửa
                        </button>
                        <button
                          type="button"
                          onClick={() => void softDeleteMilestone(m.id)}
                          className="ml-auto cursor-pointer rounded-lg p-1"
                          title="Xóa mốc (có Hoàn tác)"
                        >
                          <TrashBinTrash weight="BoldDuotone" size={13} color="#6e675b" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
