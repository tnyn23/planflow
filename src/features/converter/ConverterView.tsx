// Man hinh Doi file theo Cach 1: 1 cho tha duy nhat la Vong tron Donut (khong can Ctrl), dan anh/URL web bang Ctrl+V, kem tab phu Doi nhieu dich rieng
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Restart, Upload } from "../../components/icons/SolarIcons";
import { AiSpinner } from "../../components/ui/AiLoadingBar";
import { IosSwitch } from "../../components/uiverse/IosSwitch";
import {
  computeCommonTargets,
  CONVERSION_MAP,
  EXT_COLOR,
  extractImageUrlFromClipboard,
  formatTargetLabel,
  getBaseName,
  getFileExt,
  pickDonutSlice,
  TargetOption,
} from "../../lib/converterMeta";
import { formatFileSize } from "../../lib/helpers";
import {
  ConverterEnginesDto,
  ConvertFileResultDto,
  formatApiError,
  ipc,
  isTauriRuntime,
} from "../../lib/ipc";
import { usePlanFlowStore } from "../../store/usePlanFlowStore";
import { DonutStatus, RadialDonutWheel } from "./RadialDonutWheel";

type ConverterMode = "donut" | "batch";

interface ConverterItem {
  id: string;
  name: string;
  ext: string;
  sizeBytes?: number;
  sourcePath?: string;
  base64Data?: string;
  target: string;
  status: "ready" | "running" | "done" | "error";
  result?: ConvertFileResultDto;
  error?: string;
}

function makeItemId(): string {
  return `cv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function clipboardImageName(mimeType: string): { name: string; ext: string } {
  const rawSub = (mimeType.split("/")[1] || "png").toLowerCase().split(";")[0];
  const ext = rawSub === "jpeg" ? "jpg" : rawSub in CONVERSION_MAP ? rawSub : "png";
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return { name: `anh-clipboard-${stamp}.${ext}`, ext };
}

export function ConverterView() {
  const { desktopPrefs, saveDesktopPrefs, pushToast } = usePlanFlowStore();
  const [mode, setMode] = useState<ConverterMode>("donut");
  const [engines, setEngines] = useState<ConverterEnginesDto | null>(null);
  const [stagedItems, setStagedItems] = useState<ConverterItem[]>([]);
  const [queue, setQueue] = useState<ConverterItem[]>([]);
  const [history, setHistory] = useState<ConvertFileResultDto[]>([]);
  const [dragPaths, setDragPaths] = useState<string[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [fetchingUrl, setFetchingUrl] = useState(false);
  const [donutHoverIdx, setDonutHoverIdx] = useState<number | null>(null);
  const [donutStatus, setDonutStatus] = useState<DonutStatus>("idle");
  const [donutProgress, setDonutProgress] = useState(0);
  const [donutNote, setDonutNote] = useState("Kéo file vào lát để đổi ngay");

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const donutWrapRef = useRef<HTMLDivElement | null>(null);
  const lastDropRef = useRef<{ key: string; ts: number }>({ key: "", ts: 0 });
  const resetTimerRef = useRef<number | null>(null);

  const modeRef = useRef<ConverterMode>(mode);
  const stagedRef = useRef<ConverterItem[]>(stagedItems);
  const dragPathsRef = useRef<string[]>(dragPaths);
  const donutHoverIdxRef = useRef<number | null>(donutHoverIdx);
  const donutStatusRef = useRef<DonutStatus>(donutStatus);

  modeRef.current = mode;
  stagedRef.current = stagedItems;
  dragPathsRef.current = dragPaths;
  donutHoverIdxRef.current = donutHoverIdx;
  donutStatusRef.current = donutStatus;

  useEffect(() => {
    if (!isTauriRuntime()) return;
    void ipc
      .converterGetEngines()
      .then(setEngines)
      .catch(() => {});
  }, []);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
    };
  }, []);

  const activeDonutNames = useMemo(
    () => (dragPaths.length > 0 ? dragPaths : stagedItems.map((i) => i.name)),
    [dragPaths, stagedItems],
  );
  const donutTargets = useMemo(() => computeCommonTargets(activeDonutNames), [activeDonutNames]);

  const scheduleDonutReset = useCallback(() => {
    if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
    resetTimerRef.current = window.setTimeout(() => {
      setDonutStatus("idle");
      setDonutProgress(0);
      setDonutHoverIdx(null);
      setDonutNote("Kéo file vào lát để đổi ngay");
    }, 1700);
  }, []);

  const convertItemRaw = useCallback(
    async (item: ConverterItem, targetFmt: string): Promise<ConvertFileResultDto | null> => {
      if (!isTauriRuntime()) {
        pushToast("Hãy mở bản Desktop PlanFlow để chuyển đổi tệp thật trên máy Windows");
        return null;
      }
      const result = await ipc.converterConvertFile({
        source_path: item.sourcePath ?? null,
        file_name: item.sourcePath ? null : item.name,
        base64_data: item.sourcePath ? null : (item.base64Data ?? null),
        target_format: targetFmt,
      });
      setHistory((prev) => [result, ...prev].slice(0, 20));
      return result;
    },
    [pushToast],
  );

  const runDonutConvertBatch = useCallback(
    async (items: ConverterItem[], opt: TargetOption, clearStaged: boolean) => {
      if (items.length === 0) return;
      if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
      setDonutStatus("converting");
      setDonutProgress(8);
      setDonutNote(`${items.length} file → ${formatTargetLabel(opt)}`);

      let okCount = 0;
      let lastOutput = "";
      let firstError = "";
      for (let i = 0; i < items.length; i++) {
        try {
          const res = await convertItemRaw(items[i], opt.to);
          if (res) {
            okCount++;
            lastOutput = res.output_name;
          }
        } catch (err) {
          if (!firstError) firstError = formatApiError(err);
        }
        setDonutProgress(Math.round(((i + 1) / items.length) * 100));
      }

      if (okCount > 0) {
        if (clearStaged) setStagedItems([]);
        setDonutStatus("done");
        setDonutNote(items.length === 1 ? lastOutput : `${okCount}/${items.length} file xong`);
        pushToast(
          items.length === 1
            ? `Đã đổi "${items[0].name}" → "${lastOutput}"`
            : `Đã đổi ${okCount}/${items.length} tệp sang ${formatTargetLabel(opt)}`,
        );
      } else {
        setDonutStatus("error");
        setDonutNote(firstError ? firstError.slice(0, 40) : "Đổi thất bại");
        if (firstError) pushToast(firstError);
      }
      scheduleDonutReset();
    },
    [convertItemRaw, pushToast, scheduleDonutReset],
  );

  const buildItemsFromPaths = useCallback(
    (paths: string[]): ConverterItem[] => {
      const fresh: ConverterItem[] = [];
      for (const fullPath of paths) {
        const name = getBaseName(fullPath);
        const ext = getFileExt(name);
        const opts = CONVERSION_MAP[ext];
        if (!opts || opts.length === 0) {
          pushToast(`Chưa hỗ trợ chuyển đổi định dạng .${ext || "?"} (${name})`);
          continue;
        }
        fresh.push({
          id: makeItemId(),
          name,
          ext,
          sourcePath: fullPath,
          target: opts[0].to,
          status: "ready",
        });
      }
      return fresh;
    },
    [pushToast],
  );

  const addIncomingItems = useCallback(
    (items: ConverterItem[], toastText?: string) => {
      if (items.length === 0) return;
      if (modeRef.current === "donut") {
        setStagedItems((prev) => [...items, ...prev]);
      } else {
        setQueue((prev) => [...items, ...prev]);
      }
      if (toastText) pushToast(toastText);
    },
    [pushToast],
  );

  const runBatchSingle = async (item: ConverterItem): Promise<boolean> => {
    setQueue((prev) =>
      prev.map((q) => (q.id === item.id ? { ...q, status: "running", error: undefined } : q)),
    );
    try {
      const result = await convertItemRaw(item, item.target);
      if (!result) {
        setQueue((prev) => prev.map((q) => (q.id === item.id ? { ...q, status: "ready" } : q)));
        return false;
      }
      setQueue((prev) =>
        prev.map((q) => (q.id === item.id ? { ...q, status: "done", result } : q)),
      );
      pushToast(`Đã đổi "${item.name}" → "${result.output_name}" (${result.engine_used})`);
      return true;
    } catch (err) {
      const msg = formatApiError(err);
      setQueue((prev) =>
        prev.map((q) => (q.id === item.id ? { ...q, status: "error", error: msg } : q)),
      );
      return false;
    }
  };

  const runBatchAll = async () => {
    const pending = queue.filter((q) => q.status === "ready" || q.status === "error");
    if (pending.length === 0) {
      pushToast("Không có tệp nào đang chờ chuyển đổi");
      return;
    }
    for (const item of pending) {
      await runBatchSingle(item);
    }
  };

  const enqueueBrowserFiles = useCallback(
    (files: FileList | null) => {
      const list = Array.from(files ?? []);
      if (list.length === 0) return;

      for (const f of list) {
        const ext = getFileExt(f.name);
        const opts = CONVERSION_MAP[ext];
        if (!opts || opts.length === 0) {
          pushToast(`Chưa hỗ trợ định dạng .${ext || "?"} (${f.name})`);
          continue;
        }
        if (f.size > 25 * 1024 * 1024) {
          pushToast(`Tệp "${f.name}" vượt quá giới hạn 25 MB`);
          continue;
        }
        const reader = new FileReader();
        reader.onload = () => {
          const b64 = typeof reader.result === "string" ? reader.result : "";
          if (!b64) return;
          addIncomingItems([
            {
              id: makeItemId(),
              name: f.name,
              ext,
              sizeBytes: f.size,
              base64Data: b64,
              target: opts[0].to,
              status: "ready",
            },
          ]);
        };
        reader.readAsDataURL(f);
      }
    },
    [addIncomingItems, pushToast],
  );

  // Quy doi toa do physical cua Tauri DragDrop sang toa do viewBox 300x300 cua Vong tron Donut
  const resolveDonutHover = useCallback((physX: number, physY: number, count: number) => {
    const el = donutWrapRef.current;
    if (!el || count <= 0) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const dpr = window.devicePixelRatio || 1;
    const lx = physX / dpr;
    const ly = physY / dpr;
    const scale = 300 / rect.width;
    const dx = (lx - (rect.left + rect.width / 2)) * scale;
    const dy = (ly - (rect.top + rect.height / 2)) * scale;
    return pickDonutSlice(dx, dy, count, 52, 148);
  }, []);

  // Lang nghe keo tha tep that tu Windows Explorer (khong can giu Ctrl trong app, chong double-drop StrictMode)
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let cancelled = false;
    let unlisten: (() => void) | null = null;
    void getCurrentWebview()
      .onDragDropEvent((event) => {
        if (donutStatusRef.current === "converting") return;
        const p = event.payload;
        if (p.type === "enter" || p.type === "over") {
          setDragOver(true);
          if (modeRef.current === "donut") {
            const incomingPaths =
              p.type === "enter" && p.paths.length > 0 ? p.paths : dragPathsRef.current;
            if (p.type === "enter" && p.paths.length > 0) {
              setDragPaths(p.paths);
            }
            const list = computeCommonTargets(
              incomingPaths.length > 0
                ? incomingPaths
                : stagedRef.current.map((s) => s.name),
            );
            const idx = resolveDonutHover(p.position.x, p.position.y, list.length);
            setDonutHoverIdx(idx);
            if (idx !== null && list[idx]) {
              setDonutNote(`Thả → ${formatTargetLabel(list[idx])}`);
            } else if (list.length === 0) {
              setDonutNote("Không có định dạng chung");
            } else {
              setDonutNote("Rê vào lát rồi thả tay");
            }
          }
        } else if (p.type === "leave") {
          setDragOver(false);
          setDragPaths([]);
          setDonutHoverIdx(null);
          if (donutStatusRef.current === "idle") {
            setDonutNote("Kéo file vào lát để đổi ngay");
          }
        } else if (p.type === "drop") {
          setDragOver(false);
          const paths = p.paths;
          setDragPaths([]);
          if (paths.length === 0) return;

          const key = paths.join("|");
          const now = Date.now();
          if (key === lastDropRef.current.key && now - lastDropRef.current.ts < 400) {
            return;
          }
          lastDropRef.current = { key, ts: now };

          const items = buildItemsFromPaths(paths);
          if (items.length === 0) return;

          if (modeRef.current === "batch") {
            addIncomingItems(items, `Đã thêm ${items.length} tệp vào hàng đợi`);
            return;
          }

          const targets = computeCommonTargets(items.map((i) => i.name));
          if (targets.length === 0) {
            pushToast("Các tệp vừa thả không có định dạng đích chung — hãy chuyển sang tab Đổi nhiều đích riêng");
            return;
          }
          const idx =
            resolveDonutHover(p.position.x, p.position.y, targets.length) ??
            donutHoverIdxRef.current;
          const picked =
            idx !== null && targets[idx] ? targets[idx] : targets.length === 1 ? targets[0] : null;
          if (picked) {
            void runDonutConvertBatch(items, picked, false);
          } else {
            addIncomingItems(
              items,
              `Đã nạp ${items.length} tệp — bấm 1 lát trên Vòng tròn để đổi ngay`,
            );
          }
        }
      })
      .then((fn) => {
        if (cancelled) {
          fn();
          return;
        }
        unlisten = fn;
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (unlisten) unlisten();
    };
  }, [addIncomingItems, buildItemsFromPaths, pushToast, resolveDonutHover, runDonutConvertBatch]);

  // Lang nghe Ctrl+V dan anh hoac link anh tu trinh duyet tren ca 2 tab
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
      ) {
        return;
      }
      const cd = e.clipboardData;
      if (!cd) return;

      // Uu tien 1: anh nhi phan trong clipboard (Copy image tu Chrome/Edge/Zalo/Snipping Tool)
      const imgItem = Array.from(cd.items).find((it) => it.type.startsWith("image/"));
      if (imgItem) {
        const file = imgItem.getAsFile();
        if (file) {
          e.preventDefault();
          const { name, ext } = clipboardImageName(file.type || imgItem.type);
          const opts = CONVERSION_MAP[ext] ?? CONVERSION_MAP.png;
          if (file.size > 25 * 1024 * 1024) {
            pushToast("Ảnh trong Clipboard vượt quá giới hạn 25 MB");
            return;
          }
          const reader = new FileReader();
          reader.onload = () => {
            const b64 = typeof reader.result === "string" ? reader.result : "";
            if (!b64) return;
            addIncomingItems(
              [
                {
                  id: makeItemId(),
                  name,
                  ext,
                  sizeBytes: file.size,
                  base64Data: b64,
                  target: opts[0].to,
                  status: "ready",
                },
              ],
              modeRef.current === "donut"
                ? "Đã dán ảnh từ Clipboard — bấm 1 lát trên Vòng tròn để đổi ngay"
                : "Đã dán ảnh từ Clipboard vào hàng đợi",
            );
          };
          reader.readAsDataURL(file);
          return;
        }
      }

      // Uu tien 2: URL anh hoac <img src="https://..."> copy tu trang web
      const url = extractImageUrlFromClipboard(
        cd.getData("text/plain"),
        cd.getData("text/html"),
      );
      if (!url) return;
      e.preventDefault();
      if (!isTauriRuntime()) {
        pushToast("Hãy mở bản Desktop PlanFlow để tải ảnh trực tiếp từ link web");
        return;
      }
      setFetchingUrl(true);
      void ipc
        .converterFetchUrlImage(url)
        .then((dto) => {
          const opts = CONVERSION_MAP[dto.ext] ?? CONVERSION_MAP.png;
          addIncomingItems(
            [
              {
                id: makeItemId(),
                name: dto.file_name,
                ext: dto.ext,
                sizeBytes: dto.size_bytes,
                base64Data: dto.base64_data,
                target: opts[0].to,
                status: "ready",
              },
            ],
            `Đã tải ảnh "${dto.file_name}" (${formatFileSize(dto.size_bytes)}) — bấm 1 lát để đổi ngay`,
          );
        })
        .catch((err) => {
          pushToast(formatApiError(err));
        })
        .finally(() => {
          setFetchingUrl(false);
        });
    };

    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [addIncomingItems, pushToast]);

  const handleDonutClickSlice = (opt: TargetOption) => {
    if (donutStatus === "converting") return;
    if (stagedItems.length === 0) {
      fileInputRef.current?.click();
      return;
    }
    void runDonutConvertBatch(stagedItems, opt, true);
  };

  const openPath = (targetPath: string) => {
    if (!isTauriRuntime()) return;
    void ipc.converterOpenInExplorer(targetPath).catch((err) => pushToast(formatApiError(err)));
  };

  const visualStatus: DonutStatus =
    donutStatus !== "idle" ? donutStatus : dragOver && mode === "donut" ? "dragging" : "idle";
  const centerTop =
    donutStatus === "done"
      ? "Xong!"
      : fetchingUrl
        ? "Đang tải..."
        : dragPaths.length > 0
          ? `${dragPaths.length} file`
          : stagedItems.length > 0
            ? `${stagedItems.length} file`
            : "Thả file";
  const centerSub =
    donutStatus === "converting" || donutStatus === "done" || donutStatus === "error"
      ? donutNote
      : fetchingUrl
        ? "Đang lấy ảnh từ web"
        : dragPaths.length > 0
          ? donutNote
          : donutHoverIdx !== null && donutTargets[donutHoverIdx]
            ? stagedItems.length > 0
              ? `Bấm → ${formatTargetLabel(donutTargets[donutHoverIdx])}`
              : `Chọn file → ${formatTargetLabel(donutTargets[donutHoverIdx])}`
            : donutTargets.length === 0
              ? "Không có đích chung"
              : stagedItems.length > 0
                ? "Bấm lát để đổi ngay"
                : "hoặc bấm chọn tệp";

  return (
    <div className="flex flex-col gap-4 pb-16">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".doc,.docx,.xls,.xlsx,.ods,.csv,.ppt,.pptx,.md,.txt,.pdf,.png,.jpg,.jpeg,.webp,.heic,.heif,.bmp,.ico,.tiff,.tif,.gif,.mov,.mp4,.mkv,.avi,.webm,.m4v,.wmv,.flv,.mp3,.wav,.m4a,.flac,.ogg,.aac,.wma"
        className="hidden"
        onChange={(e) => {
          enqueueBrowserFiles(e.target.files);
          e.target.value = "";
        }}
      />

      {/* Dau trang + chuyen che do */}
      <div className="pf-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-9 w-9 items-center justify-center rounded-xl"
            style={{ backgroundColor: "rgba(79, 147, 210, 0.14)", color: "#4f93d2" }}
          >
            <Restart weight="BoldDuotone" size={20} color="currentColor" />
          </div>
          <div>
            <h1 className="m-0 text-base font-bold">Đổi định dạng Tài liệu & Media</h1>
            <p className="m-0 text-xs" style={{ color: "var(--pf-muted)" }}>
              Trong app: thả thẳng vào Vòng tròn (không cần <b className="pf-mono">Ctrl</b>) hoặc <b className="pf-mono">Ctrl+V</b> dán ảnh web • Ngoài Windows: giữ <b className="pf-mono">Ctrl + Kéo</b> (<b className="pf-mono">Alt+Shift+D</b>).
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs font-semibold">
            <span>Ctrl + Kéo toàn Windows</span>
            <IosSwitch
              checked={desktopPrefs.ctrl_drag_donut}
              ariaLabel="Bật vòng tròn Donut khi giữ Ctrl và kéo file"
              onChange={(v) => void saveDesktopPrefs({ ctrl_drag_donut: v })}
            />
          </label>
          {engines?.output_dir && (
            <button
              type="button"
              onClick={() => openPath(engines.output_dir)}
              className="cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold"
              style={{ backgroundColor: "var(--pf-sidebar)", border: "1px solid var(--pf-border)" }}
              title={engines.output_dir}
            >
              Mở thư mục lưu
            </button>
          )}
        </div>
      </div>

      {/* Trang thai engine thuc te + 2 tab che do */}
      <div className="pf-card flex flex-wrap items-center justify-between gap-2 p-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold" style={{ color: "var(--pf-muted)" }}>
            Công cụ sẵn có:
          </span>
          {[
            { label: "MS Word 16", ok: engines?.ms_word ?? false },
            { label: "MS Excel 16", ok: engines?.ms_excel ?? false },
            { label: "MS PowerPoint 16", ok: engines?.ms_powerpoint ?? false },
            { label: "FFmpeg (Video/Audio/HEIC)", ok: engines?.ffmpeg ?? false },
            { label: "Rust Native (Ảnh/DOCX/XLSX/HTML/EPUB/PDF)", ok: true },
            { label: "LibreOffice (dự phòng)", ok: engines?.libreoffice ?? false },
          ].map((eng) => (
            <span
              key={eng.label}
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold"
              style={{
                backgroundColor: eng.ok ? "var(--pf-sidebar)" : "transparent",
                border: "1px solid var(--pf-border)",
                color: eng.ok ? "var(--pf-text)" : "var(--pf-muted)",
              }}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: eng.ok ? "var(--pf-success)" : "var(--pf-muted)" }}
              />
              {eng.label}
            </span>
          ))}
        </div>

        <div
          className="inline-flex rounded-xl p-1"
          style={{ backgroundColor: "var(--pf-sidebar)", border: "1px solid var(--pf-border)" }}
        >
          {(
            [
              { id: "donut", label: "Đổi nhanh (Vòng tròn)" },
              { id: "batch", label: "Đổi nhiều đích riêng" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setMode(t.id)}
              className="cursor-pointer rounded-lg px-3 py-1 text-[11.5px] font-bold transition-colors"
              style={{
                backgroundColor: mode === t.id ? "var(--pf-card)" : "transparent",
                color: mode === t.id ? "var(--pf-accent)" : "var(--pf-muted)",
                boxShadow: mode === t.id ? "0 1px 3px rgba(0,0,0,0.08)" : "none",
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* CHE DO 1: VONG TRON DONUT LA CHO THA DUY NHAT */}
      {mode === "donut" ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div
            className="pf-card flex flex-col items-center justify-center gap-3 p-5 transition-colors lg:col-span-6"
            style={{
              border: dragOver ? "2px dashed var(--pf-accent)" : undefined,
              backgroundColor: dragOver ? "var(--pf-accent-soft)" : undefined,
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (!isTauriRuntime()) {
                enqueueBrowserFiles(e.dataTransfer.files);
              }
            }}
          >
            <div ref={donutWrapRef} className="relative flex items-center justify-center">
              <RadialDonutWheel
                targets={donutTargets}
                activeIdx={donutHoverIdx}
                status={visualStatus}
                progress={donutProgress}
                centerTop={centerTop}
                centerSub={centerSub}
                size={292}
                onHoverIdx={setDonutHoverIdx}
                onPickSlice={handleDonutClickSlice}
              />
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold"
                style={{ backgroundColor: "var(--pf-sidebar)", border: "1px solid var(--pf-border)" }}
              >
                <Upload weight="BoldDuotone" size={14} color="var(--pf-accent)" />
                Chọn tệp từ máy
              </button>
              {fetchingUrl && (
                <span
                  className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px] font-semibold"
                  style={{ color: "var(--pf-accent)" }}
                >
                  <AiSpinner size={12} />
                  Đang tải ảnh từ web...
                </span>
              )}
            </div>

            <p className="m-0 text-center text-[11.5px]" style={{ color: "var(--pf-muted)" }}>
              Kéo thả file trực tiếp vào lát để đổi ngay • hoặc bấm <b className="pf-mono">Ctrl+V</b> dán ảnh / link ảnh từ web
            </p>
          </div>

          <div className="pf-card flex flex-col gap-3 p-4 lg:col-span-6">
            {stagedItems.length > 0 && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold" style={{ color: "var(--pf-accent)" }}>
                    Đang chờ trên vòng tròn ({stagedItems.length} tệp) — bấm 1 lát bên trái để đổi
                  </span>
                  <button
                    type="button"
                    onClick={() => setStagedItems([])}
                    className="cursor-pointer text-[11px] font-semibold opacity-70 hover:opacity-100"
                  >
                    Xóa tất cả
                  </button>
                </div>
                <div className="flex max-h-[200px] flex-col gap-1.5 overflow-y-auto pr-0.5">
                  {stagedItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs"
                      style={{
                        backgroundColor: "var(--pf-bg)",
                        border: "1px solid var(--pf-border)",
                      }}
                    >
                      {item.base64Data && item.base64Data.startsWith("data:image/") ? (
                        <img
                          src={item.base64Data}
                          alt={item.name}
                          className="h-9 w-9 flex-none rounded-lg object-cover"
                          style={{ border: "1px solid var(--pf-border)" }}
                        />
                      ) : (
                        <span
                          className="pf-mono rounded-lg px-2 py-1 text-[10px] font-bold text-white"
                          style={{ backgroundColor: EXT_COLOR[item.ext] ?? "#6e675b" }}
                        >
                          {item.ext.toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-bold">{item.name}</div>
                        <div className="pf-mono text-[10.5px]" style={{ color: "var(--pf-muted)" }}>
                          {item.ext.toUpperCase()}
                          {item.sizeBytes !== undefined ? ` • ${formatFileSize(item.sizeBytes)}` : ""}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setStagedItems((prev) => prev.filter((x) => x.id !== item.id))
                        }
                        className="cursor-pointer rounded px-1.5 py-0.5 text-sm font-bold opacity-60 hover:opacity-100"
                        aria-label={`Bỏ tệp ${item.name}`}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between">
              <div className="text-sm font-bold">
                Tệp vừa đổi xong {history.length > 0 ? `(${history.length})` : ""}
              </div>
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={() => setHistory([])}
                  className="cursor-pointer text-[11px] font-semibold opacity-65 hover:opacity-100"
                >
                  Xóa lịch sử
                </button>
              )}
            </div>

            {history.length === 0 ? (
              <div
                className="flex flex-1 flex-col justify-center gap-2 rounded-2xl p-4 text-xs"
                style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
              >
                <div className="font-bold">3 cách dùng cực nhanh:</div>
                <div style={{ color: "var(--pf-muted)" }}>
                  1. Kéo file (Word, Excel, PDF, Ảnh/HEIC, Video, Âm thanh) từ Windows Explorer thả thẳng vào <b>1 lát trên Vòng tròn</b> — không cần giữ <b className="pf-mono">Ctrl</b>.
                </div>
                <div style={{ color: "var(--pf-muted)" }}>
                  2. Chuột phải ảnh trên web → <b>Copy image</b> → sang đây bấm <b className="pf-mono">Ctrl+V</b> rồi chọn lát (<b className="pf-mono">PNG / JPG 70% / WEBP / PDF</b>).
                </div>
                <div style={{ color: "var(--pf-muted)" }}>
                  3. Đang ở ngoài Windows Explorer? Giữ <b className="pf-mono">Ctrl + Kéo</b> (hoặc <b className="pf-mono">Alt+Shift+D</b>) để bật vòng tròn ngay cạnh con trỏ.
                </div>
              </div>
            ) : (
              <div className="flex max-h-[340px] flex-col gap-2 overflow-y-auto pr-0.5">
                {history.map((h, idx) => (
                  <div
                    key={`${h.output_path}-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs"
                    style={{ backgroundColor: "var(--pf-sidebar)" }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-bold">{h.output_name}</div>
                      <div
                        className="pf-mono truncate text-[10.5px]"
                        style={{ color: "var(--pf-muted)" }}
                      >
                        {h.engine_used} • {formatFileSize(h.size_bytes)} • {h.duration_ms}ms
                      </div>
                      <div
                        className="pf-mono truncate text-[10.5px]"
                        style={{ color: "var(--pf-muted)" }}
                        title={h.output_path}
                      >
                        {h.output_path}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openPath(h.output_path)}
                      className="cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold"
                      style={{ backgroundColor: "var(--pf-card)" }}
                    >
                      Mở thư mục
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* CHE DO 2: HANG DOI CHON DICH RIENG CHO TUNG FILE */
        <div className="pf-card flex flex-col gap-3 p-4">
          <div
            role="button"
            tabIndex={0}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (!isTauriRuntime()) {
                enqueueBrowserFiles(e.dataTransfer.files);
              }
            }}
            className="flex min-h-[104px] cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed p-4 text-center transition-colors"
            style={{
              borderColor: dragOver ? "var(--pf-accent)" : "var(--pf-border)",
              backgroundColor: dragOver ? "var(--pf-accent-soft)" : "var(--pf-bg)",
            }}
          >
            <Upload weight="BoldDuotone" size={24} color="var(--pf-accent)" />
            <b className="text-xs">Kéo thả nhiều tệp (hoặc Ctrl+V ảnh web) để chọn định dạng đích riêng cho từng tệp</b>
            <span className="text-[11px]" style={{ color: "var(--pf-muted)" }}>
              Phù hợp khi muốn đổi đồng thời VD: file Word → PDF, bảng Excel → JSON, ảnh PNG → JPG 70%
            </span>
          </div>

          <div className="flex flex-col gap-2">
            {queue.length === 0 ? (
              <div className="py-6 text-center text-xs" style={{ color: "var(--pf-muted)" }}>
                Hàng đợi đang trống — kéo thả tệp vào khung trên hoặc bấm <b className="pf-mono">Ctrl+V</b> để dán ảnh từ web.
              </div>
            ) : (
              queue.map((item) => {
                const opts = CONVERSION_MAP[item.ext] ?? [];
                const chosen = opts.find((o) => o.to === item.target) ?? opts[0];
                return (
                  <div
                    key={item.id}
                    className="flex flex-col gap-1.5 rounded-xl p-2.5"
                    style={{
                      backgroundColor: "var(--pf-bg)",
                      border:
                        item.status === "done"
                          ? "1.5px solid var(--pf-success)"
                          : item.status === "error"
                            ? "1.5px solid var(--pf-danger)"
                            : "1.5px solid var(--pf-border)",
                    }}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="pf-mono rounded-lg px-2 py-0.5 text-[10px] font-bold text-white"
                        style={{ backgroundColor: EXT_COLOR[item.ext] ?? "#6e675b" }}
                      >
                        {item.ext.toUpperCase()}
                      </span>
                      <div className="min-w-[140px] flex-1">
                        <div className="truncate text-xs font-bold">{item.name}</div>
                        <div
                          className="flex flex-wrap items-center gap-2 text-[10.5px]"
                          style={{ color: "var(--pf-muted)" }}
                        >
                          {item.sizeBytes !== undefined && (
                            <span className="pf-mono">{formatFileSize(item.sizeBytes)}</span>
                          )}
                          {chosen && (
                            <span
                              className="font-semibold"
                              style={{
                                color:
                                  chosen.kind === "media"
                                    ? "#8a56d6"
                                    : chosen.kind === "office"
                                      ? "#4f93d2"
                                      : "var(--pf-accent)",
                              }}
                            >
                              {chosen.engine}
                            </span>
                          )}
                        </div>
                      </div>
                      <select
                        disabled={item.status === "running"}
                        value={item.target}
                        onChange={(e) =>
                          setQueue((prev) =>
                            prev.map((q) =>
                              q.id === item.id
                                ? {
                                    ...q,
                                    target: e.target.value,
                                    status: "ready",
                                    result: undefined,
                                    error: undefined,
                                  }
                                : q,
                            ),
                          )
                        }
                        className="pf-mono cursor-pointer rounded-lg px-2 py-1 text-[11px] font-bold outline-none"
                        style={{
                          backgroundColor: "var(--pf-card)",
                          border: "1px solid var(--pf-border)",
                        }}
                      >
                        {opts.map((o) => (
                          <option key={o.to} value={o.to}>
                            → {formatTargetLabel(o)}
                          </option>
                        ))}
                      </select>
                      {item.status === "done" && item.result ? (
                        <button
                          type="button"
                          onClick={() => openPath(item.result!.output_path)}
                          className="cursor-pointer rounded-lg px-2 py-1 text-[11px] font-bold"
                          style={{
                            backgroundColor:
                              "color-mix(in srgb, var(--pf-success) 16%, transparent)",
                            color: "var(--pf-success)",
                          }}
                        >
                          Mở thư mục
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={item.status === "running"}
                          onClick={() => void runBatchSingle(item)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold disabled:opacity-60"
                          style={{
                            backgroundColor: "var(--pf-accent)",
                            color: "var(--pf-accent-fg)",
                          }}
                        >
                          {item.status === "running" && <AiSpinner size={11} />}
                          {item.status === "running" ? "Đang đổi..." : "Đổi ngay"}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setQueue((prev) => prev.filter((q) => q.id !== item.id))}
                        className="cursor-pointer rounded px-1.5 py-0.5 text-sm font-bold opacity-60 hover:opacity-100"
                      >
                        ×
                      </button>
                    </div>
                    {item.status === "done" && item.result && (
                      <div
                        className="pf-mono truncate text-[10.5px]"
                        style={{ color: "var(--pf-muted)" }}
                        title={item.result.output_path}
                      >
                        Đã lưu: {item.result.output_path}
                      </div>
                    )}
                    {item.error && (
                      <div className="text-[11px] font-semibold" style={{ color: "var(--pf-danger)" }}>
                        {item.error}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div
            className="flex flex-wrap items-center justify-end gap-2 border-t pt-2.5"
            style={{ borderColor: "var(--pf-border)" }}
          >
            <button
              type="button"
              onClick={() => setQueue((prev) => prev.filter((q) => q.status !== "done"))}
              className="cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold"
              style={{ backgroundColor: "var(--pf-sidebar)" }}
            >
              Xóa mục xong
            </button>
            <button
              type="button"
              onClick={() => void runBatchAll()}
              className="cursor-pointer rounded-xl px-4 py-1.5 text-xs font-bold"
              style={{ backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }}
            >
              Chuyển đổi tất cả
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
