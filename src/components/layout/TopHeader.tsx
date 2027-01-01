// Thanh dau cua so toi gian: Logo IC1, Command Palette Ctrl+K, VI/EN, Dem, Cai dat
import {
  Magnifer,
  Moon,
  Settings,
} from "../icons/SolarIcons";
import { PlanFlowLogo } from "../icons/BrandIcons";

import { resolveEffectiveTheme, usePlanFlowStore } from "../../store/usePlanFlowStore";
import { tr } from "../../lib/i18n";
import { IosSwitch } from "../uiverse/IosSwitch";

export function TopHeader() {
  const {
    settings,
    updateSettings,
    setPaletteOpen,
    setSettingsOpen,
  } = usePlanFlowStore();

  const isDark = resolveEffectiveTheme(settings.theme_mode) === "dark";

  return (
    <header
      className="pf-no-print sticky top-0 z-30 border-b px-5 py-2.5 backdrop-blur-md"
      style={{
        backgroundColor: "var(--pf-surface)",
        borderColor: "var(--pf-border)",
      }}
    >
      <div className="flex w-full flex-wrap items-center justify-between gap-3">
        {/* Logo chinh thuc PlanFlow (#01 Frosted Flow Sheets) */}
        <div className="flex items-center gap-2.5">
          <PlanFlowLogo size={34} className="shrink-0 drop-shadow-sm" />
          <div>
            <div className="text-[15px] font-bold leading-tight tracking-tight">PlanFlow</div>
            <div className="pf-mono text-[10.5px]" style={{ color: "var(--pf-muted)" }}>
              {tr(settings.language, "app.subtitle")}
            </div>
          </div>
        </div>

        {/* Thanh Command Palette Ctrl+K (P1) */}
        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          className="flex min-w-[220px] max-w-[380px] flex-1 cursor-pointer items-center justify-between rounded-xl px-3.5 py-2 text-xs font-medium transition-colors"
          style={{
            backgroundColor: "var(--pf-bg)",
            border: "1.5px solid var(--pf-border)",
            color: "var(--pf-muted)",
          }}
        >
          <span className="flex items-center gap-2">
            <Magnifer weight="BoldDuotone" size={15} color="#6e675b" />
            <span>{tr(settings.language, "header.searchPlaceholder")}</span>
          </span>
          <span
            className="pf-mono rounded px-1.5 py-0.5 text-[10px]"
            style={{
              backgroundColor: "var(--pf-sidebar)",
              border: "1px solid var(--pf-border)",
            }}
          >
            Ctrl+K
          </span>
        </button>

        {/* Cum tien ich ben phai */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() =>
              void updateSettings({ language: settings.language === "vi" ? "en" : "vi" })
            }
            className="pf-mono cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-bold uppercase"
            style={{
              backgroundColor: "var(--pf-card)",
              border: "1.5px solid var(--pf-border)",
            }}
          >
            {settings.language}
          </button>

          <div className="flex items-center gap-1.5">
            <Moon weight="BoldDuotone" size={16} color={isDark ? "#e07a5f" : "#6e675b"} />
            <IosSwitch
              checked={isDark}
              ariaLabel="Chế độ Đêm"
              onChange={(checked) => void updateSettings({ theme_mode: checked ? "dark" : "light" })}
            />
          </div>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label={tr(settings.language, "header.settings")}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl"
            style={{
              backgroundColor: "var(--pf-card)",
              border: "1.5px solid var(--pf-border)",
            }}
          >
            <Settings weight="BoldDuotone" size={16} color="#6e675b" />
          </button>
        </div>
      </div>
    </header>
  );
}
