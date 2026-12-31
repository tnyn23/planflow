// Man hinh Ke hoach Ngay (N1): Dai tuan truot lo xo manh + Lucian #431 + Loc 5 nhom + Timebox 08:00-19:00
import { useMemo, useState } from "react";

import {
  Calendar,
  ClockCircle,
  DangerTriangle,
  Restart,
  Sun2,
} from "../../components/icons/SolarIcons";
import { SpringDatePicker } from "../../components/lucian/SpringDatePicker";
import { MessageBoxInput } from "../../components/uiverse/MessageBoxInput";
import { formatViDate, isoFromYmd, TASK_CATEGORIES } from "../../lib/helpers";
import { formatLocalIsoDate, usePlanFlowStore } from "../../store/usePlanFlowStore";
import { TaskCard } from "./TaskCard";

const TIMEBOX_SLOTS = [
  { label: "08:00", mins: 480 },
  { label: "09:00", mins: 540 },
  { label: "10:00", mins: 600 },
  { label: "11:00", mins: 660 },
  { label: "13:00", mins: 780 },
  { label: "14:00", mins: 840 },
  { label: "15:30", mins: 930 },
  { label: "16:30", mins: 990 },
  { label: "18:00", mins: 1080 },
];

export function DailyView() {
  const {
    selectedDate,
    dayTasks,
    weekTasks,
    yesterdayUnfinished,
    settings,
    dailyCatFilter,
    setSelectedDate,
    setDailyCatFilter,
    quickCapture,
    manualUpdateTask,
    rolloverYesterday,
    setPomoTaskTitle,
    pushToast,
  } = usePlanFlowStore();

  const [quickInput, setQuickInput] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);

  const todayIso = formatLocalIsoDate(new Date());

  const strip = useMemo(() => {
    const [sy, sm, sd] = selectedDate.split("-").map(Number);
    const selDt = new Date(sy || 2026, (sm || 12) - 1, sd || 30);
    const monOff = (selDt.getDay() + 6) % 7;
    const wdNames = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
    return Array.from({ length: 7 }, (_, i) => {
      const dt = new Date(selDt.getFullYear(), selDt.getMonth(), selDt.getDate() - monOff + i);
      return {
        iso: isoFromYmd(dt.getFullYear(), dt.getMonth(), dt.getDate()),
        wd: wdNames[i],
        d: dt.getDate(),
      };
    });
  }, [selectedDate]);

  const activeStripIdx = Math.max(
    0,
    strip.findIndex((c) => c.iso === selectedDate),
  );

  const filteredTasks = useMemo(() => {
    if (dailyCatFilter === "all") return dayTasks;
    if (dailyCatFilter === "mit") return dayTasks.filter((t) => t.is_mit);
    return dayTasks.filter((t) => t.category === dailyCatFilter);
  }, [dayTasks, dailyCatFilter]);

  const totalMins = dayTasks.reduce((s, t) => s + (t.estimate_minutes ?? 30), 0);
  const capacity = settings.daily_capacity_minutes;
  const pct = Math.min(100, Math.round((totalMins / capacity) * 100));
  const overloaded = totalMins > capacity;

  const shiftWeek = (deltaDays: number) => {
    const [y, m, d] = selectedDate.split("-").map(Number);
    const nd = new Date(y || 2026, (m || 12) - 1, (d || 30) + deltaDays);
    void setSelectedDate(isoFromYmd(nd.getFullYear(), nd.getMonth(), nd.getDate()));
  };

  const cutAllP4 = async () => {
    const p4s = dayTasks.filter((t) => t.priority === "P4");
    for (const t of p4s) {
      await manualUpdateTask({ id: t.id, quadrant: "someday", planned_date: null });
    }
    pushToast(`Đã dời ${p4s.length} việc P4 sang Để sau (#someday)`);
  };

  const assignFirstUnboxed = (slotMins: number) => {
    const target = dayTasks.find((t) => t.timebox_start_min === null && t.status !== "done");
    if (!target) {
      pushToast("Tất cả công việc hôm nay đã được xếp khung giờ");
      return;
    }
    void manualUpdateTask(
      { id: target.id, timebox_start_min: slotMins },
      `Đã xếp "${target.title}" vào trục giờ`,
    );
  };

  return (
    <div className="flex flex-col gap-3.5">
      {overloaded && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold"
          style={{
            backgroundColor: "color-mix(in srgb, var(--pf-danger) 14%, var(--pf-card))",
            border: "1.5px solid var(--pf-danger)",
            color: "var(--pf-danger)",
          }}
        >
          <span className="flex items-center gap-2">
            <DangerTriangle weight="BoldDuotone" size={16} color="currentColor" />
            Quá tải {totalMins - capacity}m ({totalMins}/{capacity}m) — nên dời bớt việc P4!
          </span>
          <button
            type="button"
            onClick={() => void cutAllP4()}
            className="cursor-pointer rounded-lg px-3 py-1 text-[11.5px] font-bold text-white"
            style={{ backgroundColor: "var(--pf-danger)" }}
          >
            Cắt nhanh việc P4
          </button>
        </div>
      )}

      {yesterdayUnfinished > 0 && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold"
          style={{
            backgroundColor: "var(--pf-accent-soft)",
            border: "1px solid var(--pf-accent)",
          }}
        >
          <span className="flex items-center gap-2">
            <Restart weight="BoldDuotone" size={15} color="var(--pf-accent)" />
            Còn {yesterdayUnfinished} việc chưa hoàn thành từ các ngày trước.
          </span>
          <button
            type="button"
            onClick={() => void rolloverYesterday()}
            className="cursor-pointer rounded-lg px-3 py-1 text-[11.5px] font-bold"
            style={{ backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }}
          >
            Dời sang hôm nay
          </button>
        </div>
      )}

      {/* Dai chon ngay 7 ngay manh + vien thuoc truot lo xo + 1 nut mo Lich #431 */}
      <div className="pf-card relative flex flex-wrap items-center justify-between gap-2 px-3 py-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => shiftWeek(-7)}
            title="Tuần trước"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-sm font-bold"
            style={{ color: "var(--pf-muted)" }}
          >
            ‹
          </button>

          <div className="pf-week-strip">
            <span
              className="pf-week-pill"
              aria-hidden="true"
              style={{ "--wx": `${activeStripIdx * 41}px` } as React.CSSProperties}
            />
            {strip.map((c) => {
              const isSel = c.iso === selectedDate;
              const hasWork = weekTasks.some((t) => t.planned_date === c.iso && t.status !== "done");
              return (
                <button
                  key={c.iso}
                  type="button"
                  onClick={() => void setSelectedDate(c.iso)}
                  className="relative z-10 flex h-[38px] w-[38px] cursor-pointer flex-col items-center justify-center rounded-[9px] transition-colors"
                  style={{ color: isSel ? "var(--pf-accent-fg)" : "var(--pf-text)" }}
                >
                  <span className="text-[9px] font-bold leading-none opacity-75">{c.wd}</span>
                  <span className="pf-mono text-[12.5px] font-bold leading-tight">{c.d}</span>
                  {hasWork && (
                    <span
                      className="absolute bottom-[2px] h-[3.5px] w-[3.5px] rounded-full"
                      style={{
                        backgroundColor: isSel ? "var(--pf-accent-fg)" : "var(--pf-accent)",
                      }}
                    />
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => shiftWeek(7)}
            title="Tuần sau"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-sm font-bold"
            style={{ color: "var(--pf-muted)" }}
          >
            ›
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {selectedDate !== todayIso ? (
            <button
              type="button"
              onClick={() => void setSelectedDate(todayIso)}
              className="cursor-pointer rounded-lg px-2.5 py-1 text-xs font-bold"
              style={{ backgroundColor: "var(--pf-accent-soft)", color: "var(--pf-accent)" }}
            >
              Về hôm nay
            </button>
          ) : (
            <span
              className="rounded-lg px-2.5 py-1 text-[11px] font-bold"
              style={{ backgroundColor: "var(--pf-accent-soft)", color: "var(--pf-accent)" }}
            >
              Hôm nay
            </span>
          )}

          <button
            type="button"
            onClick={() => setPickerOpen((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold"
            style={{ backgroundColor: "var(--pf-card)", border: "1.5px solid var(--pf-border)" }}
          >
            <Calendar weight="BoldDuotone" size={14} color="#d98a3c" />
            <span className="pf-mono">{formatViDate(selectedDate)}</span>
            <span className="text-[9px] opacity-65">▾</span>
          </button>
        </div>

        {pickerOpen && (
          <div className="absolute right-3 top-14 z-40">
            <SpringDatePicker
              value={selectedDate}
              lang={settings.language}
              onChange={(iso) => {
                setPickerOpen(false);
                void setSelectedDate(iso);
              }}
            />
          </div>
        )}
      </div>

      {/* Thanh dung luong ngay W3 */}
      <div className="pf-card px-4 py-3">
        <div className="mb-1.5 flex items-center justify-between text-xs font-bold">
          <span className="flex items-center gap-1.5">
            <Sun2 weight="BoldDuotone" size={16} color="#e09f3e" />
            Dung lượng tải ngày
          </span>
          <span
            className="pf-mono"
            style={{ color: overloaded ? "var(--pf-danger)" : "var(--pf-text)" }}
          >
            {totalMins} / {capacity}m ({pct}%)
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full" style={{ backgroundColor: "var(--pf-sidebar)" }}>
          <div
            className="h-full transition-all"
            style={{
              width: `${pct}%`,
              backgroundColor: overloaded ? "var(--pf-danger)" : "var(--pf-accent)",
            }}
          />
        </div>
      </div>

      {/* O nhap nhanh tu do (Kieu A AI tu phan loai) */}
      <MessageBoxInput
        value={quickInput}
        onChange={setQuickInput}
        placeholder={
          settings.language === "en"
            ? "Quick add: 'Submit thesis chapter 2 ~90m !P1', 'Run 30m'... (Enter)"
            : "Gõ tự do: 'Viết Chương 2 đồ án !P1 ~90m', 'Đóng tiền trọ', 'Chạy bộ 30 phút'... (Enter)"
        }
        tooltipText={settings.language === "en" ? "Insert sample" : "Chèn câu mẫu"}
        onSubmit={(val) => {
          void quickCapture(val);
          setQuickInput("");
        }}
      />

      {/* 1 hang chip loc 5 nhom + MIT */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { id: "all", label: "Tất cả", dot: null, count: dayTasks.length },
            { id: "mit", label: "Trọng tâm (MIT)", dot: "#c96442", count: dayTasks.filter((t) => t.is_mit).length },
            ...TASK_CATEGORIES.map((c) => ({
              id: c.id,
              label: c.label,
              dot: c.color,
              count: dayTasks.filter((t) => t.category === c.id).length,
            })),
          ] as const
        ).map((cf) => {
          const active = dailyCatFilter === cf.id;
          return (
            <button
              key={cf.id}
              type="button"
              onClick={() => setDailyCatFilter(cf.id)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-bold"
              style={
                active
                  ? { backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }
                  : { backgroundColor: "var(--pf-card)", border: "1px solid var(--pf-border)" }
              }
            >
              {cf.dot && (
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: active ? "#fff" : cf.dot }}
                />
              )}
              <span>{cf.label}</span>
              <span className="pf-mono text-[10.5px] opacity-75">{cf.count}</span>
            </button>
          );
        })}
      </div>

      {/* Danh sach cong viec + Truc gio Timebox */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-2.5 lg:col-span-8">
          {filteredTasks.length > 0 ? (
            filteredTasks.map((t) => <TaskCard key={t.id} task={t} />)
          ) : (
            <div className="pf-card py-10 text-center text-xs" style={{ color: "var(--pf-muted)" }}>
              Chưa có công việc nào khớp bộ lọc cho ngày này.
            </div>
          )}
        </div>

        <div className="pf-card min-w-0 overflow-hidden p-4 lg:col-span-4">
          <div className="mb-3 flex items-center gap-1.5 text-sm font-bold">
            <ClockCircle weight="BoldDuotone" size={16} color="#e09f3e" />
            Trục giờ Timebox (08:00–19:00)
          </div>
          <div className="flex min-w-0 flex-col">
            {TIMEBOX_SLOTS.map((slot) => {
              const hit = dayTasks.find((t) => t.timebox_start_min === slot.mins);
              return (
                <div
                  key={slot.label}
                  className="grid grid-cols-[44px_minmax(0,1fr)] items-center gap-2 border-t border-dashed py-1.5 first:border-t-0"
                  style={{ borderColor: "var(--pf-border)" }}
                >
                  <span className="pf-mono text-[11px]" style={{ color: "var(--pf-muted)" }}>
                    {slot.label}
                  </span>
                  {hit ? (
                    <div
                      title={`${hit.title} (${hit.estimate_minutes ?? 30}m)`}
                      className="flex min-w-0 items-center justify-between gap-1.5 overflow-hidden rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                      style={{
                        backgroundColor: "var(--pf-accent-soft)",
                        borderLeft: "3px solid var(--pf-accent)",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setPomoTaskTitle(hit.title);
                          pushToast(`Đã ghim "${hit.title}" vào Pomodoro`);
                        }}
                        className="min-w-0 flex-1 cursor-pointer truncate text-left"
                      >
                        {hit.title}
                      </button>
                      <span className="pf-mono flex-none text-[10.5px]">
                        {hit.estimate_minutes ?? 30}m
                      </span>
                      <button
                        type="button"
                        aria-label={`Gỡ ${hit.title} khỏi khung giờ ${slot.label}`}
                        title="Gỡ khỏi trục giờ"
                        onClick={() =>
                          void manualUpdateTask(
                            { id: hit.id, timebox_start_min: null },
                            `Đã gỡ "${hit.title}" khỏi khung ${slot.label}`,
                          )
                        }
                        className="flex h-4 w-4 flex-none cursor-pointer items-center justify-center rounded text-xs font-bold opacity-60 hover:bg-black/10 hover:opacity-100"
                      >
                        ×
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => assignFirstUnboxed(slot.mins)}
                      className="min-w-0 cursor-pointer truncate text-left text-[11px] opacity-65 hover:opacity-100"
                      style={{ color: "var(--pf-muted)" }}
                    >
                      + Xếp việc vào {slot.label}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
