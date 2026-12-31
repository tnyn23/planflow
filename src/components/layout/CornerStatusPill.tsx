// Vien thuoc trang thai goc trai duoi (SB2 Corner Pill): hien trang thai SQLite + nguon AI dang ket noi
import { isTauriRuntime } from "../../lib/ipc";
import { tr } from "../../lib/i18n";
import { usePlanFlowStore } from "../../store/usePlanFlowStore";

export function CornerStatusPill() {
  const { dayTasks, settings, aiConfig, openSettingsAt } = usePlanFlowStore();

  const activeMins = dayTasks
    .filter((item) => item.status !== "done" && item.status !== "archived")
    .reduce((sum, item) => sum + (item.estimate_minutes ?? 30), 0);

  const overloaded = activeMins > settings.daily_capacity_minutes;
  const dbLabel = isTauriRuntime() ? "SQLite" : "Local";
  const aiOnline =
    aiConfig.provider === "ollama" ||
    ((aiConfig.provider === "gemini" || aiConfig.provider === "openai_compatible") &&
      aiConfig.has_api_key);
  const aiLabel =
    aiConfig.provider === "gemini" && aiConfig.has_api_key
      ? "Gemini AI"
      : aiConfig.provider === "openai_compatible" && aiConfig.has_api_key
        ? "OpenAI"
        : aiConfig.provider === "ollama"
          ? "Ollama"
          : "Offline AI";

  return (
    <button
      type="button"
      onClick={() => openSettingsAt("ai_connect")}
      title="Bấm để mở Cài đặt Kết nối AI"
      className="pf-no-print fixed bottom-3 left-4 z-20 flex cursor-pointer items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium shadow-md backdrop-blur-md transition-transform hover:-translate-y-0.5"
      style={{
        backgroundColor: "var(--pf-card)",
        border: "1px solid var(--pf-border)",
        color: "var(--pf-muted)",
      }}
    >
      {/* Cham xanh nhip song chi danh rieng cho trang thai ket noi AI (khong bi do khi qua tai phut) */}
      <span className="relative flex h-2.5 w-2.5 items-center justify-center">
        {aiOnline && (
          <span
            className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-55"
            style={{ backgroundColor: "var(--pf-success)" }}
          />
        )}
        <span
          className="relative inline-flex h-2 w-2 rounded-full"
          style={{
            backgroundColor: aiOnline ? "var(--pf-success)" : "var(--pf-muted)",
          }}
        />
      </span>
      <span
        style={{ color: aiOnline ? "var(--pf-success)" : "var(--pf-muted)" }}
        className="font-semibold"
      >
        {aiOnline
          ? `${aiLabel} · ${tr(settings.language, "status.connected")}`
          : `AI ${tr(settings.language, "status.offline")}`}
      </span>
      <span>•</span>
      <span>{dbLabel}</span>
      <span>•</span>
      <span
        className="pf-mono font-semibold"
        style={{ color: overloaded ? "var(--pf-danger)" : "var(--pf-text)" }}
      >
        {activeMins}/{settings.daily_capacity_minutes}m
      </span>
    </button>
  );
}
