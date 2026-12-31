// Cua so Vong tron Donut trong suot toan Windows (Muc 2 — kieu Filee): giu Ctrl+Keo file tha vao lat PDF/CSV/DOCX
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { useEffect, useRef, useState } from "react";

import { DonutStatus, RadialDonutWheel } from "../../features/converter/RadialDonutWheel";
import {
  computeCommonTargets,
  DEFAULT_DONUT_TARGETS,
  formatTargetLabel,
  getFileExt,
  pickDonutSlice,
  TargetOption,
} from "../../lib/converterMeta";
import { formatApiError, ipc, isTauriRuntime } from "../../lib/ipc";
import { resolveEffectiveTheme } from "../../store/usePlanFlowStore";

export function DonutOverlayWindow() {
  const [targets, setTargets] = useState<TargetOption[]>(DEFAULT_DONUT_TARGETS);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const [status, setStatus] = useState<DonutStatus>("idle");
  const [progress, setProgress] = useState(0);
  const [centerTop, setCenterTop] = useState("Thả file");
  const [centerSub, setCenterSub] = useState("vào định dạng muốn đổi");

  const statusRef = useRef<DonutStatus>("idle");
  const targetsRef = useRef<TargetOption[]>(DEFAULT_DONUT_TARGETS);
  const activeIdxRef = useRef<number | null>(null);

  statusRef.current = status;
  targetsRef.current = targets;
  activeIdxRef.current = activeIdx;

  const resetView = () => {
    setTargets(DEFAULT_DONUT_TARGETS);
    setActiveIdx(null);
    setStatus("idle");
    setProgress(0);
    setCenterTop("Thả file");
    setCenterSub("vào định dạng muốn đổi");
  };

  // Lam trong suot nen HTML/Body de cua so chi hien dung hinh Vong tron Donut
  useEffect(() => {
    const prevHtmlBg = document.documentElement.style.background;
    const prevBodyBg = document.body.style.background;
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
    document.body.style.overflow = "hidden";

    if (isTauriRuntime()) {
      void ipc
        .settingsGet()
        .then((s) => {
          document.documentElement.setAttribute(
            "data-theme",
            resolveEffectiveTheme(s.theme_mode),
          );
        })
        .catch(() => {});
    }

    return () => {
      document.documentElement.style.background = prevHtmlBg;
      document.body.style.background = prevBodyBg;
    };
  }, []);

  const hideNow = async () => {
    resetView();
    if (isTauriRuntime()) {
      await ipc.donutSetBusy(false);
      await ipc.donutHide();
    }
  };

  const runBatchConvert = async (paths: string[], target: TargetOption) => {
    if (paths.length === 0) return;
    setStatus("converting");
    setProgress(8);
    setCenterSub(`${paths.length} → ${formatTargetLabel(target)}`);
    if (isTauriRuntime()) {
      await ipc.donutSetBusy(true);
    }

    let lastName = "";
    try {
      for (let i = 0; i < paths.length; i++) {
        const res = await ipc.converterConvertFile({
          source_path: paths[i],
          target_format: target.to,
        });
        lastName = res.output_name;
        setProgress(Math.round(((i + 1) / paths.length) * 100));
      }
      setStatus("done");
      setCenterTop("Xong!");
      setCenterSub(paths.length === 1 ? lastName : `${paths.length} file đã đổi`);
      if (isTauriRuntime()) {
        await ipc.quickCaptureNotifySaved();
      }
      window.setTimeout(() => {
        void hideNow();
      }, 1500);
    } catch (err) {
      setStatus("error");
      setCenterTop("Lỗi");
      setCenterSub(formatApiError(err).slice(0, 42));
      if (isTauriRuntime()) {
        await ipc.donutSetBusy(false);
      }
      window.setTimeout(() => {
        void hideNow();
      }, 2200);
    }
  };

  useEffect(() => {
    if (!isTauriRuntime()) return;
    let cancelled = false;
    let unlistenDrop: (() => void) | null = null;
    let unlistenOpen: (() => void) | null = null;
    let unlistenAutoHide: (() => void) | null = null;

    const resolveHoverFromPhysical = (physX: number, physY: number, count: number) => {
      const dpr = window.devicePixelRatio || 1;
      const lx = physX / dpr;
      const ly = physY / dpr;
      return pickDonutSlice(lx - window.innerWidth / 2, ly - window.innerHeight / 2, count, 50, 155);
    };

    void getCurrentWebview()
      .onDragDropEvent((event) => {
        if (statusRef.current === "converting" || statusRef.current === "done") return;
        const p = event.payload;
        if (p.type === "enter") {
          const nextTargets = computeCommonTargets(p.paths);
          setTargets(nextTargets);
          setStatus("dragging");
          const label =
            p.paths.length === 1
              ? `1 ${getFileExt(p.paths[0]).toUpperCase() || "FILE"}`
              : `${p.paths.length} file`;
          setCenterTop(label);
          const idx = resolveHoverFromPhysical(p.position.x, p.position.y, nextTargets.length);
          setActiveIdx(idx);
          setCenterSub(
            nextTargets.length === 0
              ? "Không có định dạng chung"
              : idx !== null && nextTargets[idx]
                ? `Thả → ${formatTargetLabel(nextTargets[idx])}`
                : "Chọn định dạng",
          );
        } else if (p.type === "over") {
          const list = targetsRef.current;
          const idx = resolveHoverFromPhysical(p.position.x, p.position.y, list.length);
          setActiveIdx(idx);
          if (idx !== null && list[idx]) {
            setCenterSub(`Thả → ${formatTargetLabel(list[idx])}`);
          } else if (list.length > 0) {
            setCenterSub("Chọn định dạng");
          }
        } else if (p.type === "leave") {
          setActiveIdx(null);
        } else if (p.type === "drop") {
          const list = computeCommonTargets(p.paths);
          const idx =
            resolveHoverFromPhysical(p.position.x, p.position.y, list.length) ??
            activeIdxRef.current;
          const picked =
            idx !== null && list[idx]
              ? list[idx]
              : list.length === 1
                ? list[0]
                : null;
          if (!picked) {
            void hideNow();
            return;
          }
          void runBatchConvert(p.paths, picked);
        }
      })
      .then((fn) => {
        if (cancelled) {
          fn();
          return;
        }
        unlistenDrop = fn;
      })
      .catch(() => {});

    void listen("planflow:donut-opened", () => {
      if (statusRef.current !== "converting") {
        resetView();
      }
    }).then((fn) => {
      if (cancelled) {
        fn();
        return;
      }
      unlistenOpen = fn;
    });

    void listen("planflow:donut-auto-hide", () => {
      if (statusRef.current === "idle") {
        void hideNow();
      }
    }).then((fn) => {
      if (cancelled) {
        fn();
        return;
      }
      unlistenAutoHide = fn;
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        void hideNow();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      cancelled = true;
      if (unlistenDrop) unlistenDrop();
      if (unlistenOpen) unlistenOpen();
      if (unlistenAutoHide) unlistenAutoHide();
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  return (
    <div
      className="flex h-screen w-screen items-center justify-center"
      style={{ backgroundColor: "transparent" }}
      onClick={(e) => {
        if (e.target === e.currentTarget && status !== "converting") {
          void hideNow();
        }
      }}
    >
      <RadialDonutWheel
        targets={targets}
        activeIdx={activeIdx}
        status={status}
        progress={progress}
        centerTop={centerTop}
        centerSub={centerSub}
        size={304}
      />
    </div>
  );
}
