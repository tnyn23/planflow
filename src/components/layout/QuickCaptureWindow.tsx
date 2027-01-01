// Cua so ghi nhanh toan Windows (G1): hien noi khi bam phim tat toan cuc, luu Viec hom nay hoac Ghi chu nhanh
import { useEffect, useRef, useState } from "react";

import {
  findDuplicateTaskInDay,
  findTimeboxConflict,
  inferPlannedDateFromText,
  inferTimeboxStartFromText,
} from "../../lib/dateParser";
import { escapeHtml } from "../../lib/helpers";
import { formatApiError, ipc, isTauriRuntime } from "../../lib/ipc";
import {
  formatLocalIsoDate,
  resolveEffectiveTheme,
  WorkspaceExtras,
} from "../../store/usePlanFlowStore";

const EXTRAS_BLOB_KEY = "planflow_workspace_extras_v2";

export function QuickCaptureWindow() {
  const [mode, setMode] = useState<"task" | "note">("task");
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const syncThemeAndFocus = () => {
      inputRef.current?.focus();
      if (!isTauriRuntime()) return;
      void ipc
        .settingsGet()
        .then((s) => {
          document.documentElement.setAttribute(
            "data-theme",
            resolveEffectiveTheme(s.theme_mode),
          );
        })
        .catch(() => {});
    };
    syncThemeAndFocus();
    window.addEventListener("focus", syncThemeAndFocus);
    return () => window.removeEventListener("focus", syncThemeAndFocus);
  }, []);

  const hideWindow = async () => {
    setError(null);
    if (isTauriRuntime()) {
      await ipc.quickCaptureHide();
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        void hideWindow();
      } else if (e.key === "Tab" && !e.shiftKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setMode((m) => (m === "task" ? "note" : "task"));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const saveNoteLine = async (content: string) => {
    const now = new Date();
    const todayIso = formatLocalIsoDate(now);
    const todayVi = todayIso.split("-").reverse().join("/");
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    const lineText = `- [${hh}:${mm}] ${content}`;
    const lineHtml = `<p>• <b>${hh}:${mm}</b> — ${escapeHtml(content)}</p>`;

    const raw = isTauriRuntime()
      ? await ipc.workspaceGetBlob(EXTRAS_BLOB_KEY)
      : localStorage.getItem(EXTRAS_BLOB_KEY);
    let parsed: Partial<WorkspaceExtras> = {};
    if (raw) {
      try {
        parsed = JSON.parse(raw) as Partial<WorkspaceExtras>;
      } catch {
        parsed = {};
      }
    }

    const notes = Array.isArray(parsed.notes) ? [...parsed.notes] : [];
    const existingIdx = notes.findIndex((n) => n.title.includes(todayVi));
    if (existingIdx >= 0) {
      const target = notes[existingIdx];
      notes[existingIdx] = {
        ...target,
        body: target.body ? `${target.body}\n${lineText}` : lineText,
        html: `${target.html || ""}${lineHtml}`,
      };
    } else {
      notes.unshift({
        id: `n-daily-${todayIso}`,
        paper: "cream",
        kind: "daily",
        date: todayIso,
        title: `Nhật ký hôm nay — ${todayVi}`,
        path: ["Trang chủ", "Ghi chú", "Nhật ký ngày"],
        body: lineText,
        html: `<h3>Nhật ký hôm nay (${todayVi})</h3>${lineHtml}`,
        attachments: [],
        recordings: [],
      });
    }

    const nextJson = JSON.stringify({ ...parsed, notes });
    if (isTauriRuntime()) {
      await ipc.workspaceSetBlob(EXTRAS_BLOB_KEY, nextJson);
    } else {
      localStorage.setItem(EXTRAS_BLOB_KEY, nextJson);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = text.trim();
    if (!cleaned || saving) return;

    setSaving(true);
    setError(null);
    try {
      if (mode === "task") {
        if (isTauriRuntime()) {
          const todayIso = formatLocalIsoDate(new Date());
          const inferred = inferPlannedDateFromText(cleaned, todayIso, todayIso);
          const inferredStartMin = inferTimeboxStartFromText(cleaned);
          const dayItems = await ipc.tasksListByDay(inferred.iso);
          if (findDuplicateTaskInDay(dayItems, inferred.iso, cleaned)) {
            setError("Công việc này đã có sẵn trong ngày đó.");
            return;
          }
          const created = await ipc.tasksQuickCapture({
            raw_input: cleaned,
            planned_date: inferred.iso,
            auto_classify: true,
          });
          const estMins = created.estimate_minutes ?? 45;
          if (
            inferredStartMin !== null &&
            created.timebox_start_min === null &&
            !findTimeboxConflict(dayItems, inferred.iso, inferredStartMin, estMins, created.id)
          ) {
            await ipc.tasksManualUpdate({ id: created.id, timebox_start_min: inferredStartMin });
          }
        }
      } else {
        await saveNoteLine(cleaned);
      }

      if (isTauriRuntime()) {
        await ipc.quickCaptureNotifySaved();
      }
      setText("");
      await hideWindow();
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="flex h-screen w-screen flex-col justify-between p-4"
      style={{
        backgroundColor: "var(--pf-card)",
        color: "var(--pf-text)",
        border: "1.5px solid var(--pf-border)",
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <div
          className="inline-flex rounded-xl p-1"
          style={{ backgroundColor: "var(--pf-sidebar)", border: "1px solid var(--pf-border)" }}
        >
          <button
            type="button"
            onClick={() => {
              setMode("task");
              inputRef.current?.focus();
            }}
            className="cursor-pointer rounded-lg px-3 py-1 text-xs font-bold"
            style={
              mode === "task"
                ? { backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }
                : { color: "var(--pf-muted)" }
            }
          >
            Việc hôm nay
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("note");
              inputRef.current?.focus();
            }}
            className="cursor-pointer rounded-lg px-3 py-1 text-xs font-bold"
            style={
              mode === "note"
                ? { backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }
                : { color: "var(--pf-muted)" }
            }
          >
            Ghi chú nhanh
          </button>
        </div>
        <button
          type="button"
          onClick={() => void hideWindow()}
          className="cursor-pointer rounded-lg px-2 py-1 text-xs font-bold"
          style={{ backgroundColor: "var(--pf-sidebar)", color: "var(--pf-muted)" }}
          aria-label="Đóng cửa sổ ghi nhanh"
        >
          Esc
        </button>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-2.5">
        <input
          ref={inputRef}
          autoFocus
          required
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            mode === "task"
              ? "Gõ việc cần làm (VD: Nộp bài tập nhóm trước 17h !P1 ~45m)..."
              : "Ghi nhanh ý tưởng hoặc ghi chú cuộc họp..."
          }
          className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none"
          style={{ backgroundColor: "var(--pf-bg)", border: "1.5px solid var(--pf-accent)" }}
        />

        {error && (
          <div className="text-[11px] font-semibold" style={{ color: "var(--pf-danger)" }}>
            {error}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span style={{ color: "var(--pf-muted)" }}>
            <b>Tab</b> đổi chế độ • <b>Enter</b> lưu ngay • <b>Esc</b> đóng
          </span>
          <button
            type="submit"
            disabled={saving}
            className="cursor-pointer rounded-xl px-4 py-1.5 text-xs font-bold disabled:opacity-60"
            style={{ backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }}
          >
            {saving ? "Đang lưu..." : mode === "task" ? "Lưu việc" : "Lưu ghi chú"}
          </button>
        </div>
      </form>
    </div>
  );
}
