// Ung dung chinh PlanFlow: TopHeader + CollapsibleSidebar (#417) + 6 Man hinh + Bottom AI Dock + Toast #435 + Overlays
import { useEffect } from "react";

import { CloseCircle, DangerTriangle } from "./components/icons/SolarIcons";
import { CornerStatusPill } from "./components/layout/CornerStatusPill";
import { DesktopOverlays } from "./components/layout/DesktopOverlays";
import { TopHeader } from "./components/layout/TopHeader";
import { CollapsibleSidebar } from "./components/lucian/CollapsibleSidebar";
import { ToastStack } from "./components/lucian/ToastStack";
import { AiBottomDock } from "./features/ai-review/AiBottomDock";
import { CalendarView } from "./features/calendar/CalendarView";
import { DailyView } from "./features/daily/DailyView";
import { DashboardView } from "./features/dashboard/DashboardView";
import { MilestonesView } from "./features/milestones/MilestonesView";
import { NotesView } from "./features/notes/NotesView";
import { WeeklyView } from "./features/weekly/WeeklyView";
import { resolveEffectiveTheme, usePlanFlowStore } from "./store/usePlanFlowStore";

export function App() {
  const {
    activeTab,
    sidebarRail,
    errorBanner,
    clearError,
    bootstrap,
    settings,
    aiDockOpen,
    setAiDockOpen,
    setPaletteOpen,
    setSpotlightOpen,
    setSettingsOpen,
  } = usePlanFlowStore();

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  // Tu dong kiem tra moc 19:00 moi phut de chuyen M1 <-> NG1 khi che do auto bat
  useEffect(() => {
    const syncTheme = () => {
      document.documentElement.setAttribute(
        "data-theme",
        resolveEffectiveTheme(settings.theme_mode),
      );
    };
    syncTheme();
    const timer = window.setInterval(syncTheme, 60_000);
    return () => window.clearInterval(timer);
  }, [settings.theme_mode]);

  // Phim tat toan cuc KY1: Ctrl+K, Ctrl+J, Ctrl+Shift+Space, Ctrl+,, Esc
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen(true);
      } else if (e.ctrlKey && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setAiDockOpen(!aiDockOpen);
      } else if (e.ctrlKey && e.shiftKey && e.code === "Space") {
        e.preventDefault();
        setSpotlightOpen(true);
      } else if (e.ctrlKey && e.key === ",") {
        e.preventDefault();
        setSettingsOpen(true);
      } else if (e.key === "Escape") {
        setPaletteOpen(false);
        setSpotlightOpen(false);
        setSettingsOpen(false);
        setAiDockOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [aiDockOpen, setAiDockOpen, setPaletteOpen, setSettingsOpen, setSpotlightOpen]);

  return (
    <div className="pf-ruled-canvas flex min-h-full flex-col">
      <TopHeader />

      {errorBanner && (
        <div
          role="alert"
          className="mx-auto mt-3 flex w-full max-w-[1420px] items-center justify-between gap-2 rounded-xl px-4 py-2 text-xs font-semibold"
          style={{
            backgroundColor: "color-mix(in srgb, var(--pf-danger) 15%, var(--pf-card))",
            border: "1px solid var(--pf-danger)",
            color: "var(--pf-danger)",
          }}
        >
          <span className="flex items-center gap-1.5">
            <DangerTriangle weight="BoldDuotone" size={16} color="currentColor" />
            {errorBanner}
          </span>
          <button
            type="button"
            onClick={clearError}
            className="cursor-pointer"
            aria-label="Đóng thông báo lỗi"
          >
            <CloseCircle weight="BoldDuotone" size={16} color="currentColor" />
          </button>
        </div>
      )}

      <CollapsibleSidebar />
      <main className={`pf-shell ${sidebarRail ? "is-rail" : ""}`}>
        <div className="mx-auto max-w-[1220px] min-w-0">
          {activeTab === "dashboard" && <DashboardView />}
          {activeTab === "calendar" && <CalendarView />}
          {activeTab === "daily" && <DailyView />}
          {activeTab === "weekly" && <WeeklyView />}
          {activeTab === "notes" && <NotesView />}
          {activeTab === "milestones" && <MilestonesView />}
        </div>
      </main>

      <AiBottomDock />
      <CornerStatusPill />
      <DesktopOverlays />
      <ToastStack />
    </div>
  );
}
