// Thanh dau cua so toi gian: Logo IC1, Command Palette Ctrl+K, Spotlight, XP, VI/EN, Dem, Cai dat
import {
  Bolt,
  CupStar,
  Magnifer,
  Moon,
  Settings,
} from "../icons/SolarIcons";

import { resolveEffectiveTheme, usePlanFlowStore } from "../../store/usePlanFlowStore";
import { tr } from "../../lib/i18n";
import { IosSwitch } from "../uiverse/IosSwitch";

export function TopHeader() {
  const {
    settings,
    extras,
    updateSettings,
    setPaletteOpen,
    setSpotlightOpen,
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
        {/* Logo so tay cam dat IC1 */}
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-lg shadow-sm"
            style={{ backgroundColor: "var(--pf-accent)" }}
            aria-hidden="true"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <rect x="4" y="3" width="16" height="18" rx="3" fill="#f7f3ea" />
              <path d="M8 8.5h8M8 12.5h5.5" stroke="#2d2a24" strokeWidth="2" strokeLinecap="round" />
              <path d="M16.5 14l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2z" fill="#c96442" />
            </svg>
          </div>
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
            onClick={() => setSpotlightOpen(true)}
            title="Ghi nhanh toàn cục (Ctrl+Shift+Space)"
            className="flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold"
            style={{
              backgroundColor: "var(--pf-accent-soft)",
              color: "var(--pf-accent)",
            }}
          >
            <Bolt weight="BoldDuotone" size={15} color="var(--pf-accent)" />
            <span>{tr(settings.language, "header.spotlight")}</span>
          </button>

          <span
            className="pf-mono hidden items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold sm:inline-flex"
            style={{
              backgroundColor: "var(--pf-accent-soft)",
              color: "var(--pf-accent)",
            }}
          >
            <CupStar weight="BoldDuotone" size={14} color="var(--pf-accent)" />
            Lv.{Math.floor(extras.xp / 100)} • {extras.xp} XP
          </span>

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
