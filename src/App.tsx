// Ung dung chinh PlanFlow: TopHeader + CollapsibleSidebar (#417) + 3 nhom chinh (Dashboard, Ke hoach, Ghi chu) + Bottom AI Dock + Toast #435 + QuickCaptureWindow (G1)
import { listen } from "@tauri-apps/api/event";
import { lazy, Suspense, useEffect } from "react";

import { CloseCircle, DangerTriangle } from "./components/icons/SolarIcons";
import { CornerStatusPill } from "./components/layout/CornerStatusPill";
import { DesktopOverlays } from "./components/layout/DesktopOverlays";
import { TopHeader } from "./components/layout/TopHeader";
import { CollapsibleSidebar } from "./components/lucian/CollapsibleSidebar";
import { ToastStack } from "./components/lucian/ToastStack";
import { AiBottomDock } from "./features/ai-review/AiBottomDock";
import { isTauriRuntime } from "./lib/ipc";
import { resolveEffectiveTheme, usePlanFlowStore } from "./store/usePlanFlowStore";

const DonutOverlayWindow = lazy(() =>
  import("./components/layout/DonutOverlayWindow").then((m) => ({
    default: m.DonutOverlayWindow,
  })),
);
const QuickCaptureWindow = lazy(() =>
  import("./components/layout/QuickCaptureWindow").then((m) => ({
    default: m.QuickCaptureWindow,
  })),
);
const DashboardView = lazy(() =>
  import("./features/dashboard/DashboardView").then((m) => ({ default: m.DashboardView })),
);
const CalendarView = lazy(() =>
  import("./features/calendar/CalendarView").then((m) => ({ default: m.CalendarView })),
);
const DailyView = lazy(() =>
  import("./features/daily/DailyView").then((m) => ({ default: m.DailyView })),
);
const WeeklyView = lazy(() =>
  import("./features/weekly/WeeklyView").then((m) => ({ default: m.WeeklyView })),
);
const NotesView = lazy(() =>
  import("./features/notes/NotesView").then((m) => ({ default: m.NotesView })),
);
const MeetingsView = lazy(() =>
  import("./features/meetings/MeetingsView").then((m) => ({ default: m.MeetingsView })),
);
const ConverterView = lazy(() =>
  import("./features/converter/ConverterView").then((m) => ({ default: m.ConverterView })),
);

const windowMode =
  typeof window !== "undefined"
    ? new URLSearchParams(window.location.search).get("mode")
    : null;

export function App() {
  if (windowMode === "quick-capture") {
    return (
      <Suspense fallback={null}>
        <QuickCaptureWindow />
      </Suspense>
    );
  }
  if (windowMode === "donut") {
    return (
      <Suspense fallback={null}>
        <DonutOverlayWindow />
      </Suspense>
    );
  }
  return <MainApp />;
}

function MainApp() {
  const {
    activeTab,
    sidebarRail,
    errorBanner,
    clearError,
    bootstrap,
    refreshAll,
    reloadExtras,
    settings,
    aiDockOpen,
    setAiDockOpen,
    setPaletteOpen,
    setSettingsOpen,
  } = usePlanFlowStore();

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  // Dong bo du lieu khi cua so ghi nhanh toan cuc (G1) vua luu xong
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let unlisten: (() => void) | null = null;
    void listen("planflow:data-updated", () => {
      void refreshAll();
      void reloadExtras();
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, [refreshAll, reloadExtras]);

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

  // Phim tat noi bo KY1: Ctrl+K, Ctrl+J, Ctrl+Shift+Space, Ctrl+,, Esc
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen(true);
      } else if (e.ctrlKey && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setAiDockOpen(!aiDockOpen);
      } else if (e.ctrlKey && e.key === ",") {
        e.preventDefault();
        setSettingsOpen(true);
      } else if (e.key === "Escape") {
        setPaletteOpen(false);
        setSettingsOpen(false);
        setAiDockOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [aiDockOpen, setAiDockOpen, setPaletteOpen, setSettingsOpen]);

  return (
    <div className="pf-ruled-canvas flex min-h-full flex-col">
      <TopHeader />

      <CollapsibleSidebar />
      <main className={`pf-shell ${sidebarRail ? "is-rail" : ""}`}>
        <div className="mx-auto max-w-[1220px] min-w-0">
          {errorBanner && (
            <div
              role="alert"
              className="mb-3 flex w-full items-center justify-between gap-2 rounded-xl px-4 py-2 text-xs font-semibold"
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
          <Suspense
            fallback={
              <div className="pf-card py-12 text-center text-xs" style={{ color: "var(--pf-muted)" }}>
                Đang tải...
              </div>
            }
          >
            <div key={activeTab} className="pf-view-enter">
              {activeTab === "dashboard" && <DashboardView />}
              {activeTab === "calendar" && <CalendarView />}
              {activeTab === "daily" && <DailyView />}
              {activeTab === "weekly" && <WeeklyView />}
              {activeTab === "notes" && <NotesView />}
              {activeTab === "meetings" && <MeetingsView />}
              {activeTab === "converter" && <ConverterView />}
            </div>
          </Suspense>
        </div>
      </main>

      <AiBottomDock />
      <CornerStatusPill />
      <DesktopOverlays />
      <ToastStack />
    </div>
  );
}
