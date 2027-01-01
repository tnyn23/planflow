// Man hinh Doi file theo Kieu 3B: header 1 ghi chu + popover cong cu, 4 the nhom ngang tu nhan dien, vong tron tu co gian 2 cot va dai huong dan 3 buoc
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Restart, TrashBinTrash, Upload } from "../../components/icons/SolarIcons";
import { AiSpinner } from "../../components/ui/AiLoadingBar";
import { IosSwitch } from "../../components/uiverse/IosSwitch";
import {
  ALL_CONVERTER_ACCEPT,
  computeCommonTargets,
  CONVERSION_MAP,
  CONVERTER_GROUPS,
  ConverterGroupId,
  detectConverterGroup,
  EXT_COLOR,
  extractImageUrlFromClipboard,
  formatTargetLabel,
  getBaseName,
  getFileExt,
  pickDonutSlice,
  resolveDonutTargets,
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

const GUIDE_STORAGE_KEY = "pf_converter_guide_hidden";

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

function readGuideHidden(): boolean {
  try {
    return window.localStorage.getItem(GUIDE_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeGuideHidden(hidden: boolean) {
  try {
    window.localStorage.setItem(GUIDE_STORAGE_KEY, hidden ? "1" : "0");
  } catch {
    // Bo qua loi quota/private mode cua WebView
  }
}

function GroupIcon({ id }: { id: ConverterGroupId }) {
  if (id === "doc") {
    return (
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
        <path d="M14 2v6h6M8 13h8M8 17h6" />
      </svg>
    );
  }
  if (id === "img") {
    return (
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="3" />
        <circle cx="9" cy="9" r="1.5" />
        <path d="m21 15-5-5L5 21" />
      </svg>
    );
  }
  if (id === "vid") {
    return (
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="2" y="5" width="14" height="14" rx="2.5" />
        <path d="m16 10 6-3v10l-6-3Z" />
      </svg>
    );
  }
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </svg>
  );
}

const GROUP_ICON_STYLE: Record<ConverterGroupId, { bg: string; fg: string }> = {
  doc: { bg: "color-mix(in srgb, #2563eb 13%, var(--pf-card))", fg: "#2563eb" },
  img: { bg: "color-mix(in srgb, #9333ea 13%, var(--pf-card))", fg: "#9333ea" },
  vid: { bg: "color-mix(in srgb, var(--pf-accent) 14%, var(--pf-card))", fg: "var(--pf-accent)" },
  aud: { bg: "color-mix(in srgb, #0f766e 13%, var(--pf-card))", fg: "#0f766e" },
};

function getGroupEngineBadge(
  groupId: ConverterGroupId,
  engines: ConverterEnginesDto | null,
): { label: string; ok: boolean } {
  if (groupId === "doc") {
    if (engines?.ms_word || engines?.ms_excel || engines?.ms_powerpoint) {
      return { label: "Word · Rust", ok: true };
    }
    if (engines?.libreoffice) {
      return { label: "Libre · Rust", ok: true };
    }
    return { label: "Rust Native", ok: true };
  }
  if (groupId === "img") {
    return { label: "Rust Native", ok: true };
  }
  return { label: "FFmpeg", ok: engines?.ffmpeg ?? false };
}

function normalizeTargetExt(target: TargetOption): string {
  const cleaned = target.to.replace(/^mp4_.*$/, "mp4").replace(/^jpg\d+$/, "jpg");
  return cleaned.toUpperCase();
}

export function ConverterView() {
  const { desktopPrefs, saveDesktopPrefs, pushToast } = usePlanFlowStore();
  const [mode, setMode] = useState<ConverterMode>("donut");
  const [activeGroup, setActiveGroup] = useState<ConverterGroupId>("doc");
  const [autoDetected, setAutoDetected] = useState(false);
  const [engines, setEngines] = useState<ConverterEnginesDto | null>(null);
  const [engineOpen, setEngineOpen] = useState(false);
  const [guideHidden, setGuideHidden] = useState<boolean>(readGuideHidden);
  const [stagedItems, setStagedItems] = useState<ConverterItem[]>([]);
  const [queue, setQueue] = useState<ConverterItem[]>([]);
  const [history, setHistory] = useState<ConvertFileResultDto[]>([]);
  const [dragPaths, setDragPaths] = useState<string[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [fetchingUrl, setFetchingUrl] = useState(false);
  const [donutHoverIdx, setDonutHoverIdx] = useState<number | null>(null);
  const [donutStatus, setDonutStatus] = useState<DonutStatus>("idle");
  const [donutProgress, setDonutProgress] = useState(0);
  const [donutDoneExt, setDonutDoneExt] = useState("");
  const [donutNote, setDonutNote] = useState("Kéo file vào lát để đổi ngay");

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const donutWrapRef = useRef<HTMLDivElement | null>(null);
  const engineWrapRef = useRef<HTMLDivElement | null>(null);
  const lastDropRef = useRef<{ key: string; ts: number }>({ key: "", ts: 0 });
  const resetTimerRef = useRef<number | null>(null);

  const modeRef = useRef<ConverterMode>(mode);
  const activeGroupRef = useRef<ConverterGroupId>(activeGroup);
  const stagedRef = useRef<ConverterItem[]>(stagedItems);
  const dragPathsRef = useRef<string[]>(dragPaths);
  const donutHoverIdxRef = useRef<number | null>(donutHoverIdx);
  const donutStatusRef = useRef<DonutStatus>(donutStatus);

  modeRef.current = mode;
  activeGroupRef.current = activeGroup;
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

  // Dong popover cong cu khi bam ra ngoai hoac nhan Escape
  useEffect(() => {
    if (!engineOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (engineWrapRef.current && !engineWrapRef.current.contains(e.target as Node)) {
        setEngineOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setEngineOpen(false);
      }
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [engineOpen]);

  const activeGroupMeta = useMemo(
    () => CONVERTER_GROUPS.find((g) => g.id === activeGroup) ?? CONVERTER_GROUPS[0],
    [activeGroup],
  );

  const engineList = useMemo(
    () => [
      { label: "MS Word 16", cap: "DOCX ↔ PDF", ok: engines?.ms_word ?? false },
      { label: "MS Excel 16", cap: "XLSX ↔ PDF", ok: engines?.ms_excel ?? false },
      { label: "MS PowerPoint 16", cap: "PPTX → PDF", ok: engines?.ms_powerpoint ?? false },
      { label: "FFmpeg", cap: "Video · Âm thanh", ok: engines?.ffmpeg ?? false },
      { label: "Rust Native", cap: "Ảnh · MD · EPUB", ok: true },
      { label: "LibreOffice", cap: "Dự phòng", ok: engines?.libreoffice ?? false },
    ],
    [engines],
  );
  const readyEngineCount = useMemo(() => engineList.filter((e) => e.ok).length, [engineList]);

  const activeDonutNames = useMemo(
    () => (dragPaths.length > 0 ? dragPaths : stagedItems.map((i) => i.name)),
    [dragPaths, stagedItems],
  );
  const donutTargets = useMemo(
    () => resolveDonutTargets(activeDonutNames, activeGroup),
    [activeDonutNames, activeGroup],
  );

  const scheduleDonutReset = useCallback(() => {
    if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
    resetTimerRef.current = window.setTimeout(() => {
      setDonutStatus("idle");
      setDonutProgress(0);
      setDonutDoneExt("");
      setDonutHoverIdx(null);
      setDonutNote("Kéo file vào lát để đổi ngay");
    }, 2200);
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
      setDonutDoneExt("");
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
        setDonutDoneExt(normalizeTargetExt(opt));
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
      const detectedGroup = detectConverterGroup(items[0].ext);
      setActiveGroup(detectedGroup);
      setAutoDetected(true);
      if (modeRef.current === "donut") {
        setStagedItems((prev) => [...items, ...prev]);
      } else {
        setQueue((prev) => [...items, ...prev]);
      }
      if (toastText) pushToast(toastText);
    },
    [pushToast],
  );

  const enqueueImageBlob = useCallback(
    (file: Blob, mimeHint: string) => {
      const { name, ext } = clipboardImageName(file.type || mimeHint);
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
    },
    [addIncomingItems, pushToast],
  );

  const fetchClipboardImageUrl = useCallback(
    (url: string) => {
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
    },
    [addIncomingItems, pushToast],
  );

  const handlePasteButtonClick = useCallback(async () => {
    try {
      if (navigator.clipboard?.read) {
        const items = await navigator.clipboard.read();
        for (const item of items) {
          const imgType = item.types.find((t) => t.startsWith("image/"));
          if (imgType) {
            const blob = await item.getType(imgType);
            enqueueImageBlob(blob, imgType);
            return;
          }
        }
        for (const item of items) {
          const plain = item.types.includes("text/plain")
            ? await (await item.getType("text/plain")).text()
            : "";
          const html = item.types.includes("text/html")
            ? await (await item.getType("text/html")).text()
            : "";
          const url = extractImageUrlFromClipboard(plain, html);
          if (url) {
            fetchClipboardImageUrl(url);
            return;
          }
        }
      }
      if (navigator.clipboard?.readText) {
        const plain = await navigator.clipboard.readText();
        const url = extractImageUrlFromClipboard(plain, "");
        if (url) {
          fetchClipboardImageUrl(url);
          return;
        }
      }
      pushToast("Bấm Ctrl+V để dán ảnh hoặc link ảnh từ web");
    } catch {
      pushToast("Bấm Ctrl+V để dán ảnh hoặc link ảnh từ web");
    }
  }, [enqueueImageBlob, fetchClipboardImageUrl, pushToast]);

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
              setActiveGroup(detectConverterGroup(getFileExt(p.paths[0])));
              setAutoDetected(true);
            }
            const list = resolveDonutTargets(
              incomingPaths.length > 0 ? incomingPaths : stagedRef.current.map((s) => s.name),
              activeGroupRef.current,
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
          if (stagedRef.current.length === 0) {
            setAutoDetected(false);
          }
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

          setActiveGroup(detectConverterGroup(items[0].ext));
          setAutoDetected(true);

          const targets = computeCommonTargets(items.map((i) => i.name));
          if (targets.length === 0) {
            pushToast(
              "Các tệp vừa thả không có định dạng đích chung — hãy chuyển sang tab Nhiều đích riêng",
            );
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

      const imgItem = Array.from(cd.items).find((it) => it.type.startsWith("image/"));
      if (imgItem) {
        const file = imgItem.getAsFile();
        if (file) {
          e.preventDefault();
          enqueueImageBlob(file, imgItem.type);
          return;
        }
      }

      const url = extractImageUrlFromClipboard(
        cd.getData("text/plain"),
        cd.getData("text/html"),
      );
      if (!url) return;
      e.preventDefault();
      fetchClipboardImageUrl(url);
    };

    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [enqueueImageBlob, fetchClipboardImageUrl]);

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

  const toggleGuide = () => {
    setGuideHidden((prev) => {
      const next = !prev;
      writeGuideHidden(next);
      return next;
    });
  };

  const hasSideTray = stagedItems.length > 0 || history.length > 0;
  const visualStatus: DonutStatus =
    donutStatus !== "idle" ? donutStatus : dragOver && mode === "donut" ? "dragging" : "idle";
  const centerTop =
    donutStatus === "done"
      ? "Hoàn tất"
      : fetchingUrl
        ? "Đang tải..."
        : dragPaths.length > 0
          ? `${dragPaths.length} file`
          : stagedItems.length > 0
            ? `${stagedItems.length} file`
            : `Thả ${activeGroupMeta.label}`;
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
              : `Chọn → ${formatTargetLabel(donutTargets[donutHoverIdx])}`
            : donutTargets.length === 0
              ? "Không có đích chung"
              : stagedItems.length > 0
                ? "Bấm lát để đổi ngay"
                : "hoặc bấm chọn tệp";

  return (
    <div className="flex flex-col gap-3 pb-16">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={mode === "donut" ? activeGroupMeta.accept : ALL_CONVERTER_ACCEPT}
        className="hidden"
        onChange={(e) => {
          enqueueBrowserFiles(e.target.files);
          e.target.value = "";
        }}
      />

      {/* Dau trang hop nhat (1 dong ghi chu duy nhat + popover cong cu) */}
      <section className="pf-card relative z-20 flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: "var(--pf-accent-soft)", color: "var(--pf-accent)" }}
          >
            <Restart weight="BoldDuotone" size={19} color="currentColor" />
          </div>
          <div className="min-w-0">
            <h1 className="m-0 text-[15px] font-bold leading-tight">
              Đổi định dạng Tài liệu &amp; Media
            </h1>
            <p className="m-0 mt-0.5 text-[11.8px]" style={{ color: "var(--pf-muted)" }}>
              Chọn nhóm, thả thẳng tệp vào lát hoặc bấm <b className="pf-mono">Ctrl+V</b> dán ảnh từ web.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-xl p-1"
            style={{ backgroundColor: "var(--pf-sidebar)", border: "1px solid var(--pf-border)" }}
            role="tablist"
            aria-label="Chế độ đổi định dạng"
          >
            {(
              [
                { id: "donut", label: "Vòng tròn nhanh" },
                { id: "batch", label: "Nhiều đích riêng" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={mode === t.id}
                onClick={() => setMode(t.id)}
                className="cursor-pointer whitespace-nowrap rounded-lg px-2.5 py-1 text-[11.5px] font-semibold transition-colors"
                style={{
                  backgroundColor: mode === t.id ? "var(--pf-card)" : "transparent",
                  color: mode === t.id ? "var(--pf-accent)" : "var(--pf-muted)",
                  boxShadow: mode === t.id ? "0 1px 2px rgba(0,0,0,0.08)" : "none",
                }}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div ref={engineWrapRef} className="relative">
            <button
              type="button"
              onClick={() => setEngineOpen((prev) => !prev)}
              aria-expanded={engineOpen}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[11.5px] font-semibold transition-colors"
              style={{
                backgroundColor: "var(--pf-sidebar)",
                border: "1px solid var(--pf-border)",
                color: "var(--pf-text)",
              }}
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: "var(--pf-success)" }}
              />
              <span className="pf-mono">{readyEngineCount}/6 công cụ</span>
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                style={{
                  transform: engineOpen ? "rotate(180deg)" : "rotate(0deg)",
                  transition: "transform 160ms ease",
                }}
                aria-hidden="true"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>

            {engineOpen && (
              <div
                role="dialog"
                aria-label="Trạng thái công cụ sẵn có"
                className="pf-popover-enter absolute right-0 top-[calc(100%+8px)] z-50 flex w-[276px] flex-col gap-1.5 rounded-2xl p-2.5 shadow-xl"
                style={{
                  backgroundColor: "var(--pf-card)",
                  border: "1px solid var(--pf-border)",
                }}
              >
                <div
                  className="flex items-center justify-between border-b px-1 pb-1.5 text-[11.5px] font-bold"
                  style={{ borderColor: "var(--pf-border)" }}
                >
                  <span>Công cụ sẵn có trên máy</span>
                  <span style={{ color: "var(--pf-success)" }}>{readyEngineCount}/6 sẵn sàng</span>
                </div>
                {engineList.map((eng) => (
                  <div
                    key={eng.label}
                    className="flex items-center justify-between rounded-lg px-2 py-1.5 text-[11.5px]"
                    style={{ backgroundColor: "var(--pf-sidebar)" }}
                  >
                    <span className="inline-flex items-center gap-2 font-semibold">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{
                          backgroundColor: eng.ok ? "var(--pf-success)" : "var(--pf-muted)",
                          opacity: eng.ok ? 1 : 0.45,
                        }}
                      />
                      {eng.label}
                    </span>
                    <span className="text-[10.5px]" style={{ color: "var(--pf-muted)" }}>
                      {eng.cap}
                    </span>
                  </div>
                ))}
                <p className="m-0 px-1 pt-0.5 text-[10.5px] leading-snug" style={{ color: "var(--pf-muted)" }}>
                  PlanFlow tự chọn công cụ phù hợp theo từng loại tệp. Khi thiếu LibreOffice, máy ưu tiên dùng MS Office.
                </p>
              </div>
            )}
          </div>

          <label className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap px-1 text-[11.5px] font-semibold">
            <span>Ctrl + Kéo</span>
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
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 text-[11.5px] font-semibold transition-colors"
              style={{
                backgroundColor: "var(--pf-sidebar)",
                border: "1px solid var(--pf-border)",
              }}
              title={engines.output_dir}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
              </svg>
              Mở thư mục
            </button>
          )}
        </div>
      </section>

      <div key={mode} className="pf-view-enter flex flex-col gap-3">
      {mode === "donut" ? (
        <>
          {/* Thanh 4 the nhom ngang thong minh (badge gon, khong bao gio gian rong) */}
          <section
            className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4"
            aria-label="Chọn nhóm định dạng"
          >
            {CONVERTER_GROUPS.map((g) => {
              const isActive = activeGroup === g.id;
              const isAuto = isActive && autoDetected;
              const iconStyle = GROUP_ICON_STYLE[g.id];
              const badge = getGroupEngineBadge(g.id, engines);
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    setActiveGroup(g.id);
                    setAutoDetected(false);
                  }}
                  className="flex min-w-0 cursor-pointer items-center gap-2.5 rounded-2xl px-3 py-2.5 text-left transition-all"
                  style={{
                    backgroundColor: isActive
                      ? "color-mix(in srgb, var(--pf-accent-soft) 45%, var(--pf-card))"
                      : "var(--pf-card)",
                    border: isActive
                      ? "1.5px solid var(--pf-accent)"
                      : "1.5px solid var(--pf-border)",
                    boxShadow: isActive
                      ? "0 0 0 3px color-mix(in srgb, var(--pf-accent) 12%, transparent)"
                      : "0 1px 2px rgba(28, 25, 23, 0.04)",
                  }}
                >
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                    style={{ backgroundColor: iconStyle.bg, color: iconStyle.fg }}
                  >
                    <GroupIcon id={g.id} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[13px] font-bold leading-tight">
                        {g.label}
                      </span>
                      {isAuto ? (
                        <span
                          className="inline-flex w-fit shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold leading-none"
                          style={{
                            backgroundColor: "var(--pf-accent-soft)",
                            color: "var(--pf-accent)",
                          }}
                        >
                          Tự nhận
                        </span>
                      ) : (
                        <span
                          className="inline-flex w-fit shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold leading-none"
                          style={{
                            backgroundColor: "var(--pf-sidebar)",
                            border: "1px solid var(--pf-border)",
                            color: badge.ok ? "var(--pf-text)" : "var(--pf-muted)",
                          }}
                        >
                          <span
                            className="h-1.5 w-1.5 shrink-0 rounded-full"
                            style={{
                              backgroundColor: badge.ok ? "var(--pf-success)" : "var(--pf-muted)",
                              opacity: badge.ok ? 1 : 0.45,
                            }}
                          />
                          {badge.label}
                        </span>
                      )}
                    </div>
                    <div
                      className="mt-1 truncate text-[10.5px] font-medium"
                      style={{ color: "var(--pf-muted)" }}
                    >
                      {g.sub}
                    </div>
                  </div>
                </button>
              );
            })}
          </section>

          {/* Khung Kieu 3B tu co gian: rong can giua, co tep cho / lich su tu tach 2 cot */}
          <section className="pf-card p-4">
            <div
              className={
                hasSideTray
                  ? "grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(320px,1fr)]"
                  : "grid grid-cols-1"
              }
            >
              <div
                className="flex min-h-[372px] flex-col items-center justify-center gap-4 rounded-2xl border-[1.5px] border-dashed p-5 transition-colors"
                style={{
                  borderColor: dragOver ? "var(--pf-accent)" : "var(--pf-border)",
                  backgroundColor: dragOver
                    ? "color-mix(in srgb, var(--pf-accent-soft) 30%, var(--pf-card))"
                    : "color-mix(in srgb, var(--pf-sidebar) 36%, var(--pf-card))",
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
                    doneExt={donutDoneExt}
                    size={292}
                    onHoverIdx={setDonutHoverIdx}
                    onPickSlice={handleDonutClickSlice}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-bold transition-transform active:scale-[0.98]"
                    style={{
                      backgroundColor: "var(--pf-accent)",
                      color: "var(--pf-accent-fg)",
                    }}
                  >
                    <Upload weight="BoldDuotone" size={14} color="currentColor" />
                    {activeGroupMeta.pickLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handlePasteButtonClick()}
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors"
                    style={{
                      backgroundColor: "var(--pf-sidebar)",
                      border: "1px solid var(--pf-border)",
                      color: "var(--pf-text)",
                    }}
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect x="9" y="2" width="6" height="4" rx="1" />
                      <path d="M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2" />
                    </svg>
                    Dán ảnh Ctrl+V
                  </button>
                  {fetchingUrl && (
                    <span
                      className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px] font-semibold"
                      style={{ color: "var(--pf-accent)" }}
                    >
                      <AiSpinner size={12} />
                      Đang tải ảnh...
                    </span>
                  )}
                </div>
              </div>

              {hasSideTray && (
                <aside
                  className="pf-conv-tray-in flex min-h-[372px] flex-col gap-3.5 rounded-2xl p-3.5"
                  style={{
                    backgroundColor: "color-mix(in srgb, var(--pf-sidebar) 40%, var(--pf-card))",
                    border: "1px solid var(--pf-border)",
                  }}
                >
                  {stagedItems.length > 0 && (
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2 text-xs font-bold">
                        <span className="inline-flex items-center gap-1.5">
                          Đang chờ trên Vòng tròn
                          <span
                            className="pf-mono rounded-full px-1.5 py-0.5 text-[10px]"
                            style={{ backgroundColor: "var(--pf-sidebar)", color: "var(--pf-muted)" }}
                          >
                            {stagedItems.length}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setStagedItems([]);
                            setAutoDetected(false);
                          }}
                          className="cursor-pointer rounded-lg px-2 py-0.5 text-[11px] font-semibold"
                          style={{
                            backgroundColor: "var(--pf-card)",
                            border: "1px solid var(--pf-border)",
                          }}
                        >
                          Xóa chờ
                        </button>
                      </div>
                      <div className="flex max-h-[180px] flex-col gap-1.5 overflow-y-auto pr-0.5">
                        {stagedItems.map((item) => (
                          <div
                            key={item.id}
                            className="flex min-w-0 items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs"
                            style={{
                              backgroundColor: "var(--pf-card)",
                              border: "1px solid var(--pf-border)",
                            }}
                          >
                            {item.base64Data && item.base64Data.startsWith("data:image/") ? (
                              <img
                                src={item.base64Data}
                                alt={item.name}
                                className="h-9 w-9 shrink-0 rounded-lg object-cover"
                                style={{ border: "1px solid var(--pf-border)" }}
                              />
                            ) : (
                              <span
                                className="pf-mono inline-flex h-8 min-w-[40px] shrink-0 items-center justify-center rounded-lg px-1.5 text-[10px] font-bold text-white"
                                style={{ backgroundColor: EXT_COLOR[item.ext] ?? "#6e675b" }}
                              >
                                {item.ext.toUpperCase()}
                              </span>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="truncate font-semibold" title={item.name}>
                                {item.name}
                              </div>
                              <div className="pf-mono text-[10.5px]" style={{ color: "var(--pf-muted)" }}>
                                {item.ext.toUpperCase()}
                                {item.sizeBytes !== undefined ? ` • ${formatFileSize(item.sizeBytes)}` : ""}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setStagedItems((prev) => {
                                  const next = prev.filter((x) => x.id !== item.id);
                                  if (next.length === 0) setAutoDetected(false);
                                  return next;
                                })
                              }
                              className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg opacity-65 hover:opacity-100"
                              style={{ border: "1px solid var(--pf-border)" }}
                              aria-label={`Bỏ tệp ${item.name}`}
                            >
                              <TrashBinTrash weight="BoldDuotone" size={13} color="currentColor" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {history.length > 0 && (
                    <div className="flex min-h-0 flex-1 flex-col gap-2">
                      <div className="flex items-center justify-between gap-2 text-xs font-bold">
                        <span className="inline-flex items-center gap-1.5">
                          Tệp vừa đổi
                          <span
                            className="pf-mono rounded-full px-1.5 py-0.5 text-[10px]"
                            style={{ backgroundColor: "var(--pf-sidebar)", color: "var(--pf-muted)" }}
                          >
                            {history.length}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setHistory([])}
                          className="cursor-pointer rounded-lg px-2 py-0.5 text-[11px] font-semibold"
                          style={{
                            backgroundColor: "var(--pf-card)",
                            border: "1px solid var(--pf-border)",
                          }}
                        >
                          Xóa xong
                        </button>
                      </div>
                      <div className="flex max-h-[300px] flex-col gap-1.5 overflow-y-auto pr-0.5">
                        {history.map((h, idx) => {
                          const outExt = getFileExt(h.output_name);
                          return (
                            <div
                              key={`${h.output_path}-${idx}`}
                              className="flex min-w-0 items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs"
                              style={{
                                backgroundColor: "var(--pf-card)",
                                border: "1px solid var(--pf-border)",
                              }}
                            >
                              <div className="flex min-w-0 flex-1 items-center gap-2">
                                <span
                                  className="pf-mono inline-flex h-8 min-w-[40px] shrink-0 items-center justify-center rounded-lg px-1.5 text-[10px] font-bold text-white"
                                  style={{ backgroundColor: EXT_COLOR[outExt] ?? "var(--pf-success)" }}
                                >
                                  {(outExt || "FILE").toUpperCase()}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div className="truncate font-semibold" title={h.output_name}>
                                    {h.output_name}
                                  </div>
                                  <div
                                    className="pf-mono truncate text-[10.2px]"
                                    style={{ color: "var(--pf-muted)" }}
                                    title={h.output_path}
                                  >
                                    {h.engine_used} • {formatFileSize(h.size_bytes)} • {h.duration_ms}ms
                                  </div>
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openPath(h.output_path)}
                                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg px-2 text-[11px] font-semibold"
                                  style={{
                                    backgroundColor: "var(--pf-sidebar)",
                                    border: "1px solid var(--pf-border)",
                                  }}
                                >
                                  Mở
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setHistory((prev) => prev.filter((_, i) => i !== idx))
                                  }
                                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg opacity-65 hover:opacity-100"
                                  style={{ border: "1px solid var(--pf-border)" }}
                                  aria-label={`Xóa lịch sử ${h.output_name}`}
                                >
                                  <TrashBinTrash weight="BoldDuotone" size={13} color="currentColor" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </aside>
              )}
            </div>
          </section>

          {/* Dai huong dan 3 buoc thu gon duoc */}
          <section className="pf-card flex flex-col gap-2.5 px-3.5 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold" style={{ color: "var(--pf-text)" }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--pf-accent)" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 16v-4M12 8h.01" />
                </svg>
                Hướng dẫn dùng nhanh
              </span>
              <button
                type="button"
                onClick={toggleGuide}
                className="cursor-pointer rounded-lg px-2 py-1 text-[11px] font-semibold"
                style={{
                  backgroundColor: "var(--pf-sidebar)",
                  border: "1px solid var(--pf-border)",
                }}
              >
                {guideHidden ? "Hiện hướng dẫn" : "Ẩn hướng dẫn"}
              </button>
            </div>

            {!guideHidden && (
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
                {[
                  {
                    num: "01",
                    title: "Thả thẳng vào lát",
                    desc: "Kéo tệp từ Windows Explorer thả vào 1 lát trên Vòng tròn để đổi ngay — không cần giữ Ctrl.",
                  },
                  {
                    num: "02",
                    title: "Dán ảnh web (Ctrl+V)",
                    desc: "Chuột phải Copy image trên trình duyệt rồi bấm Ctrl+V — tự nhảy nhóm Ảnh và giữ sẵn để chọn lát.",
                  },
                  {
                    num: "03",
                    title: "Gọi ngoài Windows",
                    desc: "Khi đang mở Explorer, giữ Ctrl + Kéo (hoặc Alt+Shift+D) để bật vòng tròn ngay cạnh con trỏ.",
                  },
                ].map((step) => (
                  <div
                    key={step.num}
                    className="flex items-start gap-2.5 rounded-xl px-3 py-2.5"
                    style={{
                      backgroundColor: "var(--pf-sidebar)",
                      border: "1px solid var(--pf-border)",
                    }}
                  >
                    <span
                      className="pf-mono flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[10.5px] font-extrabold"
                      style={{
                        backgroundColor: "var(--pf-card)",
                        border: "1px solid var(--pf-border)",
                        color: "var(--pf-accent)",
                      }}
                    >
                      {step.num}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[11.8px] font-bold">{step.title}</div>
                      <p className="m-0 mt-0.5 text-[10.8px] leading-snug" style={{ color: "var(--pf-muted)" }}>
                        {step.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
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
            <b className="text-xs">
              Kéo thả nhiều tệp (hoặc Ctrl+V ảnh web) để chọn định dạng đích riêng cho từng tệp
            </b>
            <span className="text-[11px]" style={{ color: "var(--pf-muted)" }}>
              Phù hợp khi muốn đổi đồng thời VD: file Word → PDF, bảng Excel → JSON, ảnh PNG → JPG 70%
            </span>
          </div>

          <div className="flex flex-col gap-2">
            {queue.length === 0 ? (
              <div className="py-6 text-center text-xs" style={{ color: "var(--pf-muted)" }}>
                Hàng đợi đang trống — kéo thả tệp vào khung trên hoặc bấm{" "}
                <b className="pf-mono">Ctrl+V</b> để dán ảnh từ web.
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
                        aria-label={`Bỏ tệp ${item.name}`}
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
    </div>
  );
}
