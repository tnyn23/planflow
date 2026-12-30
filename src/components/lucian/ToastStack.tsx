// Lucian UX/UI Prompt #435 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#435
// Thong bao xep chong toi da 3 the, thanh dem nguoc tam dung khi re chuot, vuot ngang de dong va Hoan tac that
import { useEffect, useRef, useState } from "react";

import { ToastItem, usePlanFlowStore } from "../../store/usePlanFlowStore";

const TOAST_H = 56;
const TOAST_GAP = 8;

interface SingleToastProps {
  toast: ToastItem;
  indexFromTop: number;
  expanded: boolean;
  paused: boolean;
  onDismiss: (id: string) => void;
}

function SingleToast({
  toast,
  indexFromTop,
  expanded,
  paused,
  onDismiss,
}: SingleToastProps) {
  const [undone, setUndone] = useState(false);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const leftMsRef = useRef(toast.durationMs ?? 5000);
  const startedAtRef = useRef(Date.now());
  const startXRef = useRef(0);

  useEffect(() => {
    if (paused) {
      const elapsed = Date.now() - startedAtRef.current;
      leftMsRef.current = Math.max(500, leftMsRef.current - elapsed);
      return;
    }
    startedAtRef.current = Date.now();
    const timer = window.setTimeout(() => onDismiss(toast.id), leftMsRef.current);
    return () => window.clearTimeout(timer);
  }, [paused, undone, toast.id, onDismiss]);

  const y = expanded ? -indexFromTop * (TOAST_H + TOAST_GAP) : -indexFromTop * 11;
  const scale = expanded ? 1 : 1 - indexFromTop * 0.055;
  const isBack = !expanded && indexFromTop > 0;

  const handleUndo = () => {
    if (undone || !toast.onUndo) return;
    setUndone(true);
    void toast.onUndo();
    leftMsRef.current = 1800;
  };

  return (
    <div
      role="status"
      className={`u435-t ${undone ? "is-undo" : ""} ${dragging ? "is-drag" : ""} ${isBack ? "is-back" : ""}`}
      style={
        {
          "--x": `${dragX}px`,
          "--y": `${y}px`,
          "--s": scale.toFixed(3),
          "--o": indexFromTop < 3 ? 1 : 0,
          zIndex: 20 - indexFromTop,
          opacity: dragging ? Math.max(0.35, 1 - Math.abs(dragX) / 280) : undefined,
        } as React.CSSProperties
      }
      onPointerDown={(e) => {
        if (e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
        setDragging(true);
        startXRef.current = e.clientX;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!dragging) return;
        setDragX(e.clientX - startXRef.current);
      }}
      onPointerUp={() => {
        if (!dragging) return;
        setDragging(false);
        if (Math.abs(dragX) > 80) {
          onDismiss(toast.id);
        } else {
          setDragX(0);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          onDismiss(toast.id);
        }
      }}
    >
      <span className="u435-ic" aria-hidden="true">
        <span className="ok">
          <svg viewBox="0 0 24 24">
            <path d="m6 12.5 4 4 8-9" />
          </svg>
        </span>
        <span className="bk">
          <svg viewBox="0 0 24 24">
            <path d="M9 14 4.5 9.5 9 5" />
            <path d="M4.5 9.5h9a5.5 5.5 0 0 1 0 11H11" />
          </svg>
        </span>
      </span>

      <span className="u435-tx">
        <b title={toast.message}>{toast.message}</b>
        <b aria-hidden={!undone}>{toast.undoneText ?? "Đã hoàn tác"}</b>
      </span>

      {toast.onUndo && (
        <button type="button" className="u435-un" onClick={handleUndo}>
          Hoàn tác
        </button>
      )}

      <button
        type="button"
        className="u435-x"
        aria-label="Đóng thông báo"
        onClick={() => onDismiss(toast.id)}
      >
        <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>

      <span className="u435-pb" aria-hidden="true">
        <i key={undone ? "u" : "s"} style={{ animationDuration: `${undone ? 1800 : toast.durationMs ?? 5000}ms` }} />
      </span>
    </div>
  );
}

export function ToastStack() {
  const { toasts, dismissToast } = usePlanFlowStore();
  const [expanded, setExpanded] = useState(false);

  if (toasts.length === 0) return null;

  const regionH =
    expanded && toasts.length > 1
      ? toasts.length * TOAST_H + (toasts.length - 1) * TOAST_GAP
      : TOAST_H + 20;

  return (
    <div className="ux u435">
      <section
        className={`u435-rg ${expanded ? "is-paused" : ""}`}
        style={{ height: `${regionH}px` }}
        aria-label="Thông báo lưu & hoàn tác"
        onPointerEnter={() => setExpanded(true)}
        onPointerLeave={() => setExpanded(false)}
        onFocus={() => setExpanded(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setExpanded(false);
          }
        }}
      >
        {toasts.map((toast, idx) => (
          <SingleToast
            key={toast.id}
            toast={toast}
            indexFromTop={toasts.length - 1 - idx}
            expanded={expanded}
            paused={expanded}
            onDismiss={dismissToast}
          />
        ))}
      </section>
    </div>
  );
}
