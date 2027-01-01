// Lucian UX/UI Prompt #432, #415, #449 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#432
// Man hinh Ghi chu: Sticky Paper 5 mau + Rich Text + Screenshot/Ctrl+V + Ghi am & Tai file ghi am + So sanh AI 2 cot + #415/#432/#449
import { useEffect, useMemo, useRef, useState } from "react";

import {
  Camera,
  CheckCircle,
  DocumentText,
  MagicStick3,
  Microphone3,
  Pin,
  Restart,
  Upload,
} from "../../components/icons/SolarIcons";
import { AiSpinner, AiThinkingText } from "../../components/ui/AiLoadingBar";
import {
  findDuplicateTaskInDay,
  findTimeboxConflict,
  inferTaskDateWithNoteContext,
  inferTimeboxStartFromText,
} from "../../lib/dateParser";
import { formatMinsToHHMM } from "../../lib/timebox";
import {
  AiNoteMode,
  buildAiNoteSuggestion,
  escapeHtml,
  extractUrlsFromText,
  formatFileSize,
  formatRecTime,
  formatViDate,
  generateTranscriptFromAudioName,
  inferNoteMeta,
  isAudioFile,
  NOTE_KIND_META,
  NoteKind,
  PAPER_THEMES,
  PaperThemeId,
  sanitizeNoteHtml,
} from "../../lib/helpers";
import { formatApiError, ipc, isTauriRuntime, openUrlExternally } from "../../lib/ipc";
import { formatLocalIsoDate, NoteItem, usePlanFlowStore } from "../../store/usePlanFlowStore";

function LinkChainIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </svg>
  );
}

export function NotesView() {
  const {
    selectedDate,
    weekTasks,
    extras,
    extrasHydrated,
    aiConfig,
    activeNoteId,
    pinnedNoteId,
    noteAiOpen,
    noteAiMode,
    setActiveNoteId,
    togglePinNote,
    setNoteAiOpen,
    setNoteAiMode,
    quickCapture,
    mutateExtras,
    refreshAiMeta,
    ensureDailyNoteToday,
    pushToast,
  } = usePlanFlowStore();

  const note: NoteItem =
    extras.notes.find((n) => n.id === activeNoteId) ??
    extras.notes[0] ?? {
      id: "n-fallback",
      paper: "cream",
      title: "Ghi chú mới",
      path: ["Trang chủ", "Ghi chú"],
      body: "",
      html: "",
      attachments: [],
      recordings: [],
    };

  const [noteListOpen, setNoteListOpen] = useState(!noteAiOpen);
  const [linksDrawerOpen, setLinksDrawerOpen] = useState(false);
  const [sheetMenuOpen, setSheetMenuOpen] = useState(false);
  const [sheetMenuAlign, setSheetMenuAlign] = useState<"right" | "left">("right");
  const [visibleNoteLimit, setVisibleNoteLimit] = useState(40);
  const [noteSearch, setNoteSearch] = useState("");
  const [noteKindFilter, setNoteKindFilter] = useState<"all" | NoteKind>("all");
  const [noteMonthFilter, setNoteMonthFilter] = useState<string>("all");
  const [readScope, setReadScope] = useState<"current" | "all">("current");
  const [attachToCurrent, setAttachToCurrent] = useState(true);
  const [slashOpen, setSlashOpen] = useState(false);
  const [showAddRead, setShowAddRead] = useState(false);
  const [readTitle, setReadTitle] = useState("");
  const [readUrl, setReadUrl] = useState("");
  const [lightbox, setLightbox] = useState<{ name: string; dataUrl: string | null } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [aiRewriting, setAiRewriting] = useState(false);
  const [hasAiThought, setHasAiThought] = useState(false);
  const [aiThoughtKind, setAiThoughtKind] = useState<"rewrite" | "audio">("rewrite");
  const [aiProviderTag, setAiProviderTag] = useState<string>("");
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [addingExtractedKey, setAddingExtractedKey] = useState<string | null>(null);

  // Trang thai ghi am truc tiep
  const [recActive, setRecActive] = useState(false);
  const [recSec, setRecSec] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState("");
  const recTimerRef = useRef<number | null>(null);
  const recSimRef = useRef<number | null>(null);
  const transcriptRef = useRef("");
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const speechRef = useRef<{ stop: () => void } | null>(null);

  const editorRef = useRef<HTMLDivElement | null>(null);
  const aiEditorRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const noteSearchRef = useRef<HTMLInputElement | null>(null);
  const sheetMenuRef = useRef<HTMLDivElement | null>(null);

  // Lang nghe nut "Kho Ghi chu" tu Sidebar: mo cot danh sach va focus o tim kiem
  useEffect(() => {
    const onOpenLibrary = () => {
      setNoteListOpen(true);
      window.setTimeout(() => {
        noteSearchRef.current?.focus({ preventScroll: true });
      }, 60);
    };
    window.addEventListener("planflow:open-notes-library", onOpenLibrary);
    return () => window.removeEventListener("planflow:open-notes-library", onOpenLibrary);
  }, []);

  // Dong menu ..., Drawer Link hoac Lightbox bang phim Escape / bam ra ngoai
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (sheetMenuOpen) setSheetMenuOpen(false);
      else if (lightbox) setLightbox(null);
      else if (linksDrawerOpen) setLinksDrawerOpen(false);
    };
    const onMouseDown = (e: MouseEvent) => {
      if (sheetMenuOpen && sheetMenuRef.current && !sheetMenuRef.current.contains(e.target as Node)) {
        setSheetMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("mousedown", onMouseDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("mousedown", onMouseDown);
    };
  }, [sheetMenuOpen, lightbox, linksDrawerOpen]);

  useEffect(() => {
    setHasAiThought(false);
    setAiNotice(null);
  }, [note.id]);

  useEffect(() => {
    const safeHtml = sanitizeNoteHtml(note.html);
    if (editorRef.current && editorRef.current.innerHTML !== safeHtml) {
      editorRef.current.innerHTML = safeHtml;
    }
  }, [note.id, note.html]);

  // Giai phong micro, SpeechRecognition va bo dem khi roi khoi trang Ghi chu
  useEffect(() => {
    return () => {
      if (recTimerRef.current) window.clearInterval(recTimerRef.current);
      if (recSimRef.current) window.clearInterval(recSimRef.current);
      try {
        speechRef.current?.stop();
      } catch {
        // Bo qua
      }
      const mr = mediaRecRef.current;
      if (mr) {
        try {
          if (mr.state !== "inactive") mr.stop();
        } catch {
          // Bo qua
        }
        mr.stream.getTracks().forEach((tr) => tr.stop());
      }
    };
  }, []);

  useEffect(() => {
    if (!extrasHydrated || !noteAiOpen) return;
    if (!note.aiDraftHtml) {
      const res = buildAiNoteSuggestion(note.body, noteAiMode);
      mutateExtras((p) => ({
        ...p,
        notes: p.notes.map((n) =>
          n.id === note.id
            ? { ...n, aiDraftHtml: res.html, aiExtractedTasks: res.tasks }
            : n,
        ),
      }));
    }
  }, [extrasHydrated, note.id, noteAiOpen, note.aiDraftHtml, note.body, noteAiMode, mutateExtras]);

  useEffect(() => {
    const safeDraft = note.aiDraftHtml ? sanitizeNoteHtml(note.aiDraftHtml) : "";
    if (aiEditorRef.current && safeDraft && aiEditorRef.current.innerHTML !== safeDraft) {
      aiEditorRef.current.innerHTML = safeDraft;
    }
  }, [note.id, note.aiDraftHtml, noteAiOpen]);

  const updateActiveNote = (
    updater: (n: NoteItem) => NoteItem,
    toastMsg?: string,
    allowUndo = false,
  ) => {
    mutateExtras(
      (p) => ({
        ...p,
        notes: p.notes.map((n) => (n.id === note.id ? updater(n) : n)),
      }),
      toastMsg,
      allowUndo,
    );
  };

  const regenerateAi = (mode: AiNoteMode = noteAiMode, sourceBody?: string) => {
    const body = (sourceBody ?? note.body).trim();
    setNoteAiOpen(true);
    setAiNotice(null);

    if (!body) {
      updateActiveNote((n) => ({
        ...n,
        aiDraftHtml: "<p><i>Chưa có nội dung để AI biên tập. Hãy viết ghi chú hoặc ghi âm ở tờ bên trái.</i></p>",
        aiExtractedTasks: [],
      }));
      return;
    }

    // Neu da ket noi AI that (Gemini / OpenAI / Ollama) -> goi LLM that, KHONG dung du lieu gia lap
    if (isTauriRuntime() && aiConfig.provider !== "offline") {
      setAiThoughtKind("rewrite");
      setHasAiThought(true);
      setAiRewriting(true);
      void ipc
        .aiRewriteNote(body, mode)
        .then((res) => {
          if (!res.used_fallback && res.html.trim()) {
            setAiProviderTag(res.provider_used);
            updateActiveNote(
              (n) => ({
                ...n,
                aiDraftHtml: sanitizeNoteHtml(res.html),
                aiExtractedTasks: res.tasks,
              }),
              `AI (${res.provider_used}) đã biên tập & chia dòng ghi chú`,
            );
            void refreshAiMeta();
            return;
          }
          setAiNotice("Đã chạm hạn mức Token ngày hoặc chưa có Key — đang dùng chế độ chia dòng Offline.");
          setAiProviderTag("offline:heuristic");
          const localRes = buildAiNoteSuggestion(body, mode);
          updateActiveNote((n) => ({ ...n, aiDraftHtml: localRes.html, aiExtractedTasks: localRes.tasks }));
        })
        .catch((err) => {
          setAiNotice(`Không gọi được AI (${formatApiError(err)}) — bạn có thể thử lại hoặc kiểm tra Cài đặt AI.`);
        })
        .finally(() => {
          setAiRewriting(false);
        });
      return;
    }

    setAiProviderTag("offline:heuristic");
    const localRes = buildAiNoteSuggestion(body, mode);
    updateActiveNote((n) => ({ ...n, aiDraftHtml: localRes.html, aiExtractedTasks: localRes.tasks }));
  };

  const handleAddExtractedTask = async (tk: string, idx: number, targetIso: string) => {
    const targetNoteId = note.id;
    const key = `${targetNoteId}:${idx}:${tk}`;
    if (addingExtractedKey === key) return;
    setAddingExtractedKey(key);
    const restoreExtractedTask = () => {
      mutateExtras((prev) => ({
        ...prev,
        notes: prev.notes.map((n) => {
          if (n.id !== targetNoteId) return n;
          const list = n.aiExtractedTasks ?? [];
          if (list.includes(tk)) return n;
          const next = [...list];
          next.splice(Math.min(idx, next.length), 0, tk);
          return { ...n, aiExtractedTasks: next };
        }),
      }));
    };
    try {
      await quickCapture(tk, undefined, targetIso, restoreExtractedTask);
      if (!usePlanFlowStore.getState().errorBanner) {
        mutateExtras((prev) => ({
          ...prev,
          notes: prev.notes.map((n) =>
            n.id === targetNoteId
              ? {
                  ...n,
                  aiExtractedTasks: (n.aiExtractedTasks ?? []).filter(
                    (item, i) => !(i === idx && item === tk),
                  ),
                }
              : n,
          ),
        }));
      }
    } finally {
      setAddingExtractedKey(null);
    }
  };

  const execFmt = (cmd: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false);
    if (editorRef.current) {
      const html = editorRef.current.innerHTML;
      const body = editorRef.current.innerText;
      updateActiveNote((n) => ({ ...n, html, body }));
    }
  };

  const insertBlockHtml = (snippet: string) => {
    setSlashOpen(false);
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const nextHtml = `${el.innerHTML}${snippet}`;
    el.innerHTML = nextHtml;
    updateActiveNote((n) => ({ ...n, html: nextHtml, body: el.innerText }));
  };

  const deleteActiveNote = () => {
    const targetId = note.id;
    const targetTitle = note.title;
    mutateExtras(
      (p) => {
        const left = p.notes.filter((n) => n.id !== targetId);
        if (left.length > 0) return { ...p, notes: left };
        return {
          ...p,
          notes: [
            {
              id: `n-blank-${Date.now()}`,
              paper: "cream",
              title: "Ghi chú mới",
              path: ["Trang chủ", "Ghi chú"],
              body: "",
              html: "",
              attachments: [],
              recordings: [],
            },
          ],
        };
      },
      `Đã xóa ghi chú "${targetTitle}"`,
      true,
    );
    const nextNote = extras.notes.find((n) => n.id !== targetId);
    if (nextNote) setActiveNoteId(nextNote.id);
  };

  const captureScreenshot = () => {
    const stamp = new Date().toTimeString().slice(0, 8).replace(/:/g, "");
    const svgSnap = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="240" viewBox="0 0 480 240"><rect width="480" height="240" rx="14" fill="#f4e8ff"/><rect x="20" y="20" width="440" height="32" rx="8" fill="#e6d1fa"/><rect x="20" y="70" width="260" height="14" rx="4" fill="#2d2a24" opacity="0.7"/><rect x="20" y="98" width="380" height="11" rx="4" fill="#6e675b" opacity="0.4"/><text x="24" y="160" font-family="sans-serif" font-size="13" font-weight="700" fill="#c96442">Snapshot ${stamp} — Mẹo: bấm Win+Shift+S rồi Ctrl+V dán ảnh thật</text></svg>`;
    const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgSnap)}`;
    updateActiveNote(
      (n) => ({
        ...n,
        attachments: [
          ...n.attachments,
          { name: `screenshot-${stamp}.png`, size: "128KB", color: "#7c3aed", dataUrl },
        ],
      }),
      "Đã chèn ảnh Screenshot (hỗ trợ cả Ctrl+V dán ảnh thật)",
      true,
    );
  };

  const handleAudioFileUpload = (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    if (f.size > 52_428_800) {
      pushToast("File ghi âm vượt quá giới hạn 50 MB");
      return;
    }
    const audioUrl = URL.createObjectURL(f);
    const probe = new Audio();
    let done = false;

    const commit = (durSec: number) => {
      if (done) return;
      done = true;
      const durLabel = durSec > 0 && Number.isFinite(durSec) ? formatRecTime(Math.round(durSec)) : "00:45";

      const applyTranscriptResult = (
        transcript: string,
        aiHtml: string,
        aiTasks: string[],
        toastLabel: string,
      ) => {
        const rawBlock = `<p><i>[Xuất lời từ file: ${escapeHtml(f.name)} • ${escapeHtml(durLabel)}]</i> ${escapeHtml(transcript)}</p>`;
        setNoteAiOpen(true);
        updateActiveNote(
          (n) => ({
            ...n,
            html: n.html + rawBlock,
            body: n.body ? `${n.body}\n${transcript}` : transcript,
            recordings: [
              { name: f.name, duration: durLabel, size: formatFileSize(f.size), audioUrl },
              ...(n.recordings ?? []),
            ],
            aiDraftHtml: sanitizeNoteHtml(aiHtml),
            aiExtractedTasks: aiTasks,
          }),
          toastLabel,
          true,
        );
      };

      // Neu dang ket noi Gemini va file <= 12MB -> gui file ghi am that len Gemini xuat loi tieng Viet
      if (isTauriRuntime() && aiConfig.provider === "gemini" && f.size <= 12_582_912) {
        setNoteAiOpen(true);
        setAiThoughtKind("audio");
        setHasAiThought(true);
        setAiRewriting(true);
        setAiNotice(null);
        pushToast(`Đang gửi "${f.name}" cho Gemini nghe & xuất lời thật...`);
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = typeof reader.result === "string" ? reader.result : "";
          const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : "";
          const mime = f.type || (f.name.toLowerCase().endsWith(".wav") ? "audio/wav" : "audio/mpeg");
          void ipc
            .aiTranscribeAudio(f.name, mime, base64, noteAiMode)
            .then((res) => {
              if (!res.used_fallback && res.transcript.trim()) {
                setAiProviderTag(res.provider_used);
                applyTranscriptResult(
                  res.transcript,
                  res.html || `<p>${escapeHtml(res.transcript)}</p>`,
                  res.tasks,
                  `Gemini (${res.provider_used}) đã xuất lời thật từ "${f.name}"`,
                );
                void refreshAiMeta();
                return;
              }
              setAiNotice("Không nhận được phản hồi từ Gemini (kiểm tra Token Guard hoặc kết nối mạng).");
            })
            .catch((err) => {
              setAiNotice(`Lỗi Gemini xuất lời "${f.name}": ${formatApiError(err)}`);
            })
            .finally(() => {
              setAiRewriting(false);
            });
        };
        reader.readAsDataURL(f);
        return;
      }

      const transcript = generateTranscriptFromAudioName(f.name);
      const nextBody = note.body ? `${note.body}\n${transcript}` : transcript;
      const res = buildAiNoteSuggestion(nextBody, noteAiMode);
      applyTranscriptResult(
        transcript,
        res.html,
        res.tasks,
        `Đã tải "${f.name}" — kết nối Gemini trong Cài đặt để xuất lời âm thanh thật`,
      );
    };

    probe.onloadedmetadata = () => commit(probe.duration);
    probe.onerror = () => commit(0);
    probe.src = audioUrl;
    window.setTimeout(() => commit(0), 1000);
  };

  const handleGeneralFiles = (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    if (isAudioFile(f)) {
      handleAudioFileUpload(files);
      return;
    }
    if (f.size > 20 * 1024 * 1024) {
      pushToast("Tệp vượt quá giới hạn 20 MB");
      return;
    }
    const ext = (f.name.split(".").pop() || "").toLowerCase();
    const isReadableDoc = ["docx", "xlsx", "xls", "ods", "csv"].includes(ext);

    const attach = (dataUrl: string | null, extraToast?: string) => {
      updateActiveNote(
        (n) => ({
          ...n,
          attachments: [
            ...n.attachments,
            { name: f.name, size: formatFileSize(f.size), color: "#3f8f5f", dataUrl },
          ],
        }),
        extraToast ?? `Đã đính kèm tệp "${f.name}"`,
        true,
      );
    };

    if (f.type.startsWith("image/")) {
      const reader = new FileReader();
      reader.onload = () => attach(typeof reader.result === "string" ? reader.result : null);
      reader.readAsDataURL(f);
      return;
    }

    if (isReadableDoc && isTauriRuntime()) {
      const reader = new FileReader();
      reader.onload = () => {
        const b64 = typeof reader.result === "string" ? reader.result : "";
        attach(null, `Đã đính kèm "${f.name}" — AI đang đọc nội dung...`);
        if (!b64) return;
        setNoteAiOpen(true);
        void ipc
          .converterExtractDocument(f.name, b64)
          .then((doc) => {
            if (!doc.plain_text.trim()) {
              setAiNotice(`Tệp "${f.name}" không có văn bản để đọc.`);
              return;
            }
            const truncHint = doc.truncated ? "\n(Nội dung đã rút gọn 12.000 ký tự đầu)" : "";
            const aiPrompt = `Hãy đọc tài liệu "${doc.file_name}" đính kèm dưới đây, tóm tắt các ý chính và rút ra đầu việc cần làm:\n\n${doc.plain_text}${truncHint}`;
            regenerateAi(noteAiMode, aiPrompt);
          })
          .catch((err) => {
            setAiNotice(`Chưa đọc được nội dung "${f.name}": ${formatApiError(err)}`);
          });
      };
      reader.readAsDataURL(f);
      return;
    }

    attach(null);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = Array.from(e.clipboardData.items);
    const img = items.find((it) => it.type.startsWith("image/"));
    if (!img) {
      const htmlData = e.clipboardData.getData("text/html");
      const textData = e.clipboardData.getData("text/plain");
      if (htmlData || textData) {
        e.preventDefault();
        const cleanHtml = htmlData
          ? sanitizeNoteHtml(htmlData)
          : escapeHtml(textData).replace(/\r?\n/g, "<br>");
        document.execCommand("insertHTML", false, cleanHtml);
        if (editorRef.current) {
          const el = editorRef.current;
          updateActiveNote((n) => ({ ...n, html: sanitizeNoteHtml(el.innerHTML), body: el.innerText }));
        }
      }
      return;
    }
    e.preventDefault();
    const f = img.getAsFile();
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const stamp = new Date().toTimeString().slice(0, 8).replace(/:/g, "");
      updateActiveNote(
        (n) => ({
          ...n,
          attachments: [
            ...n.attachments,
            {
              name: `anh-dan-${stamp}.png`,
              size: formatFileSize(f.size),
              color: "#7c3aed",
              dataUrl: typeof reader.result === "string" ? reader.result : null,
            },
          ],
        }),
        "Đã dán ảnh từ Clipboard (Ctrl+V)",
        true,
      );
    };
    reader.readAsDataURL(f);
  };

  const startSimulatedChunks = () => {
    if (recSimRef.current) return;
    const chunks = [
      "Họp nhanh buổi chiều nay đã chốt gửi báo cáo tháng cho quản lý trước 15:00",
      "sau đó nhắc anh Minh duyệt bảng dự trù chi phí sự kiện",
      "đồng thời đặt lịch gặp khách hàng lúc 14:00 tuần tới để trình bày kế hoạch Quý mới",
      "cuối cùng tối nay nhớ chạy bộ 30 phút và sắp xếp việc gia đình",
    ];
    let i = 0;
    recSimRef.current = window.setInterval(() => {
      if (i >= chunks.length) return;
      transcriptRef.current = transcriptRef.current
        ? `${transcriptRef.current}, ${chunks[i++]}`
        : chunks[i++];
      setLiveTranscript(transcriptRef.current);
    }, 1100);
  };

  const toggleRecording = () => {
    if (recActive) {
      setRecActive(false);
      if (recTimerRef.current) window.clearInterval(recTimerRef.current);
      if (recSimRef.current) window.clearInterval(recSimRef.current);
      recTimerRef.current = null;
      recSimRef.current = null;
      try {
        speechRef.current?.stop();
      } catch {
        // Bo qua
      }
      speechRef.current = null;

      const durLabel = formatRecTime(Math.max(1, recSec));
      const stamp = new Date().toTimeString().slice(0, 8).replace(/:/g, "");
      const commitRec = (audioUrl: string | null, audioBlob: Blob | null) => {
        const recName = `ghi-am-${stamp}.webm`;
        // Neu da ket noi Gemini va ghi duoc am thanh that -> gui truc tiep len Gemini xuat loi that
        if (isTauriRuntime() && aiConfig.provider === "gemini" && audioBlob && audioBlob.size > 0) {
          setNoteAiOpen(true);
          setAiThoughtKind("audio");
          setHasAiThought(true);
          setAiRewriting(true);
          setAiNotice(null);
          pushToast("Đang gửi bản ghi âm thật cho Gemini xuất lời...");
          const reader = new FileReader();
          reader.onload = () => {
            const dataUrl = typeof reader.result === "string" ? reader.result : "";
            const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : "";
            void ipc
              .aiTranscribeAudio(recName, "audio/webm", base64, noteAiMode)
              .then((res) => {
                if (!res.used_fallback && res.transcript.trim()) {
                  setAiProviderTag(res.provider_used);
                  updateActiveNote(
                    (n) => ({
                      ...n,
                      html: `${n.html}<p>${escapeHtml(res.transcript)}</p>`,
                      body: n.body ? `${n.body}\n${res.transcript}` : res.transcript,
                      recordings: [
                        { name: recName, duration: durLabel, audioUrl },
                        ...(n.recordings ?? []),
                      ],
                      aiDraftHtml: sanitizeNoteHtml(res.html || `<p>${escapeHtml(res.transcript)}</p>`),
                      aiExtractedTasks: res.tasks,
                    }),
                    `Gemini (${res.provider_used}) đã xuất lời bản ghi âm`,
                    true,
                  );
                  void refreshAiMeta();
                  return;
                }
                setAiNotice("Không xuất lời được qua Gemini — kiểm tra kết nối mạng hoặc hạn mức Token.");
              })
              .catch((err) => {
                setAiNotice(`Lỗi Gemini xuất lời ghi âm: ${formatApiError(err)}`);
              })
              .finally(() => {
                setAiRewriting(false);
              });
          };
          reader.readAsDataURL(audioBlob);
          return;
        }

        const captured = transcriptRef.current.trim();
        if (!captured && aiConfig.provider !== "offline") {
          updateActiveNote(
            (n) => ({
              ...n,
              recordings: [{ name: recName, duration: durLabel, audioUrl }, ...(n.recordings ?? [])],
            }),
            "Đã lưu tệp ghi âm (không nhận diện được giọng nói từ micro)",
          );
          return;
        }

        const finalText =
          captured ||
          "Ghi chú nhanh (chế độ offline không có micro): hãy kết nối Gemini AI để xuất lời ghi âm thật.";
        setNoteAiOpen(true);
        updateActiveNote(
          (n) => ({
            ...n,
            html: `${n.html}<p>${escapeHtml(finalText)}</p>`,
            body: n.body ? `${n.body}\n${finalText}` : finalText,
            recordings: [{ name: recName, duration: durLabel, audioUrl }, ...(n.recordings ?? [])],
          }),
          "Đã lưu ghi âm — đang tạo bản AI gợi ý",
          true,
        );
        regenerateAi(noteAiMode, note.body ? `${note.body}\n${finalText}` : finalText);
      };

      const mr = mediaRecRef.current;
      if (mr && mr.state !== "inactive") {
        mr.onstop = () => {
          const blob = new Blob(audioChunksRef.current, { type: "audio/webm" });
          const url = blob.size > 0 ? URL.createObjectURL(blob) : null;
          mr.stream.getTracks().forEach((tr) => tr.stop());
          mediaRecRef.current = null;
          commitRec(url, blob.size > 0 ? blob : null);
        };
        try {
          mr.stop();
        } catch {
          mediaRecRef.current = null;
          commitRec(null, null);
        }
      } else {
        commitRec(null, null);
      }
      return;
    }

    setRecActive(true);
    setRecSec(0);
    setLiveTranscript("");
    transcriptRef.current = "";
    audioChunksRef.current = [];
    recTimerRef.current = window.setInterval(() => setRecSec((s) => s + 1), 1000);

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    let started = false;
    if (SR) {
      try {
        const sr = new SR();
        sr.lang = "vi-VN";
        sr.continuous = true;
        sr.interimResults = true;
        sr.onresult = (ev) => {
          let txt = "";
          for (let i = 0; i < ev.results.length; i++) {
            txt += `${ev.results[i][0].transcript} `;
          }
          transcriptRef.current = txt.trim();
          setLiveTranscript(transcriptRef.current);
        };
        sr.onerror = () => {
          if (aiConfig.provider === "offline") startSimulatedChunks();
        };
        sr.start();
        speechRef.current = sr;
        started = true;
      } catch {
        started = false;
      }
    }
    if (!started) {
      if (aiConfig.provider === "offline") {
        startSimulatedChunks();
      } else {
        setLiveTranscript("Đang thu âm thật từ micro... Nói xong bấm Dừng để gửi Gemini xuất lời & biên tập.");
      }
    }

    if (navigator.mediaDevices?.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({ audio: true })
        .then((stream) => {
          const mr = new MediaRecorder(stream);
          mr.ondataavailable = (ev) => {
            if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
          };
          mr.start();
          mediaRecRef.current = mr;
        })
        .catch(() => {
          // Khong co micro thi van dung mo phong chuan
        });
    }
  };

  const promoteAiToMain = () => {
    const rawHtml = aiEditorRef.current?.innerHTML ?? note.aiDraftHtml ?? "";
    const finalHtml = sanitizeNoteHtml(rawHtml);
    const finalBody = aiEditorRef.current?.innerText ?? note.body;
    if (!finalHtml.trim()) return;
    updateActiveNote(
      (n) => ({
        ...n,
        prevBackup: { html: n.html, body: n.body },
        html: finalHtml,
        body: finalBody,
      }),
      "Đã đưa bản AI gợi ý lên bản chính",
      true,
    );
  };

  const appendAiToMain = () => {
    const rawHtml = aiEditorRef.current?.innerHTML ?? note.aiDraftHtml ?? "";
    const addHtml = sanitizeNoteHtml(rawHtml);
    const addBody = aiEditorRef.current?.innerText ?? "";
    if (!addHtml.trim()) return;
    updateActiveNote(
      (n) => ({
        ...n,
        prevBackup: { html: n.html, body: n.body },
        html: `${n.html}<hr style="border:0;border-top:1px dashed var(--pf-border);margin:10px 0">${addHtml}`,
        body: `${n.body}\n\n${addBody}`,
      }),
      "Đã nối bản AI gợi ý vào cuối bản chính",
      true,
    );
  };

  const createNote = () => {
    const id = `n-${Date.now()}`;
    const todayIso = formatLocalIsoDate(new Date());
    const nextPaper = PAPER_THEMES[extras.notes.length % PAPER_THEMES.length].id;
    mutateExtras(
      (p) => ({
        ...p,
        notes: [
          {
            id,
            paper: nextPaper,
            title: "Ghi chú mới",
            path: ["Trang chủ", "Ghi chú", "Nháp", "Ghi chú mới"],
            date: todayIso,
            kind: "personal",
            body: "",
            html: "",
            attachments: [],
            recordings: [],
          },
          ...p.notes,
        ],
      }),
      "Đã tạo tờ ghi chú mới",
      true,
    );
    setActiveNoteId(id);
    setVisibleNoteLimit(40);
  };

  const todayIso = formatLocalIsoDate(new Date());
  const yesterdayDt = new Date();
  yesterdayDt.setDate(yesterdayDt.getDate() - 1);
  const yesterdayIso = formatLocalIsoDate(yesterdayDt);
  const activeMeta = inferNoteMeta(note, todayIso);

  const enrichedNotes = useMemo(
    () =>
      extras.notes
        .map((n) => ({ note: n, meta: inferNoteMeta(n, todayIso) }))
        .sort((a, b) => b.meta.date.localeCompare(a.meta.date)),
    [extras.notes, todayIso],
  );

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const item of enrichedNotes) set.add(item.meta.date.slice(0, 7));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [enrichedNotes]);

  const filteredNotes = useMemo(() => {
    const q = noteSearch.trim().toLowerCase();
    return enrichedNotes.filter(({ note: n, meta }) => {
      if (noteKindFilter !== "all" && meta.kind !== noteKindFilter) return false;
      if (noteMonthFilter !== "all" && !meta.date.startsWith(noteMonthFilter)) return false;
      if (!q) return true;
      return n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q);
    });
  }, [enrichedNotes, noteSearch, noteKindFilter, noteMonthFilter]);

  const visibleNotes = filteredNotes.slice(0, visibleNoteLimit);
  const remainingNotes = Math.max(0, filteredNotes.length - visibleNotes.length);

  const groupLabelForDate = (iso: string): string => {
    if (iso === todayIso) return "Hôm nay";
    if (iso === yesterdayIso) return "Hôm qua";
    const [ty, tm, td] = todayIso.split("-").map(Number);
    const [ny, nm, nd] = iso.split("-").map(Number);
    const diff = Math.round(
      (Date.UTC(ty, (tm || 1) - 1, td || 1) - Date.UTC(ny, (nm || 1) - 1, nd || 1)) / 86_400_000,
    );
    if (diff > 1 && diff <= 7) return "7 ngày gần đây";
    return `Tháng ${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
  };

  // Ghep tai lieu theo dung to ghi chu (du lieu cu chua co noteId se khop tu dong theo loai/tu khoa de khong hien lech ngu canh)
  const itemMatchesNote = (r: { title: string; url: string; noteId?: string | null }, target: NoteItem): boolean => {
    if (r.noteId) return r.noteId === target.id;
    const targetKind = inferNoteMeta(target, todayIso).kind;
    const txt = `${r.title} ${r.url}`.toLowerCase();
    if (targetKind === "meeting") return /(biên bản|họp|slide|meeting|thuyết trình)/.test(txt);
    if (targetKind === "study") {
      if (/(cv|phỏng vấn|thực tập)/i.test(target.title)) return /(cv|phỏng vấn|thực tập|interview)/.test(txt);
      return /(đồ án|tài liệu|sách|nghiên cứu|cấu trúc)/.test(txt);
    }
    if (targetKind === "daily") return /(đồ án|kế hoạch|hôm nay|quản lý thời gian)/.test(txt);
    return false;
  };

  const currentNoteReadings = extras.readingList
    .map((r, realIdx) => ({ r, realIdx }))
    .filter(({ r }) => itemMatchesNote(r, note));

  const detectedUrls = useMemo(
    () =>
      extractUrlsFromText(note.body).filter(
        (u) => !extras.readingList.some((r) => r.url === u),
      ),
    [note.body, extras.readingList],
  );

  const backlinks = extras.notes.filter(
    (n) => n.id !== note.id && n.body.includes(`[[${note.title}]]`),
  );

  const mySheet = (
    <div
      className={`pf-sticky-sheet pf-paper-${note.paper} flex min-w-0 flex-col`}
      style={{
        overflow: "visible",
        ...(dragOver ? { outline: "2px dashed var(--pf-accent)", outlineOffset: "2px" } : {}),
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setDragOver(false);
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        handleGeneralFiles(e.dataTransfer.files);
      }}
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 rounded-t-[14.5px] border-b px-3 py-2"
        style={{ backgroundColor: "var(--paper-head)", borderColor: "var(--paper-border)" }}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setNoteListOpen((v) => !v)}
            aria-expanded={noteListOpen}
            title={noteListOpen ? "Ẩn danh sách ghi chú" : `Mở danh sách ghi chú (${extras.notes.length})`}
            className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-[11px] font-bold transition-colors"
            style={
              noteListOpen
                ? {
                    backgroundColor: "var(--pf-accent-soft)",
                    color: "var(--pf-accent)",
                    border: "1px solid transparent",
                  }
                : {
                    backgroundColor: "rgba(255,255,255,0.72)",
                    color: "var(--pf-text)",
                    border: "1px solid rgba(0,0,0,0.1)",
                  }
            }
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <rect x="3" y="4" width="18" height="16" rx="2.5" />
              <path d="M9 4v16" />
            </svg>
            {!noteListOpen && <span>Danh sách</span>}
          </button>

          <span
            className="rounded-md px-2 py-0.5 text-[11px] font-bold"
            style={{ backgroundColor: "rgba(255,255,255,0.65)" }}
          >
            Bản của mình
          </span>
          <select
            value={activeMeta.kind}
            aria-label="Loại ghi chú"
            onChange={(e) =>
              updateActiveNote((n) => ({
                ...n,
                kind: e.target.value as NoteKind,
                date: activeMeta.date,
              }))
            }
            className="cursor-pointer rounded-md border border-black/10 bg-white/65 px-2 py-0.5 text-[10.5px] font-bold outline-none"
            style={{ color: NOTE_KIND_META[activeMeta.kind].color }}
          >
            {(Object.keys(NOTE_KIND_META) as NoteKind[]).map((k) => (
              <option key={k} value={k}>
                {NOTE_KIND_META[k].label}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-1 rounded-full border border-black/10 bg-white/55 px-1.5 py-0.5">
            {PAPER_THEMES.map((pt) => (
              <button
                key={pt.id}
                type="button"
                title={pt.label}
                onClick={() => updateActiveNote((n) => ({ ...n, paper: pt.id as PaperThemeId }))}
                className="h-3.5 w-3.5 cursor-pointer rounded-full border border-black/20"
                style={{
                  backgroundColor: pt.swatch,
                  boxShadow: note.paper === pt.id ? "0 0 0 2px var(--pf-accent)" : undefined,
                }}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1">
          {note.prevBackup && (
            <button
              type="button"
              onClick={() =>
                updateActiveNote(
                  (n) =>
                    n.prevBackup
                      ? { ...n, html: n.prevBackup.html, body: n.prevBackup.body, prevBackup: null }
                      : n,
                  "Đã khôi phục bản ghi chú gốc",
                )
              }
              className="cursor-pointer rounded-lg px-2 py-1 text-[11px] font-bold"
              style={{ backgroundColor: "var(--pf-card)" }}
            >
              Hoàn tác
            </button>
          )}
          <button
            type="button"
            onClick={() => setLinksDrawerOpen(true)}
            title={`Link tham khảo (${currentNoteReadings.length})`}
            aria-label={`Mở Link tham khảo (${currentNoteReadings.length})`}
            className="relative flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg hover:bg-black/5"
            style={{
              backgroundColor: "rgba(255,255,255,0.72)",
              border: "1px solid rgba(0,0,0,0.08)",
              color: "var(--pf-text)",
            }}
          >
            <LinkChainIcon size={14} />
            {currentNoteReadings.length > 0 && (
              <span
                className="pf-mono absolute -right-1 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full px-0.5 text-[8.5px] font-extrabold leading-none"
                style={{
                  backgroundColor: "var(--pf-card)",
                  color: "var(--pf-text)",
                  border: "1px solid var(--pf-border)",
                }}
              >
                {currentNoteReadings.length}
              </span>
            )}
          </button>
          <button
            type="button"
            disabled={aiRewriting}
            onClick={() => {
              setNoteListOpen(false);
              regenerateAi();
            }}
            title="Tạo lại gợi ý AI cho ghi chú này"
            className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg px-2 text-[11px] font-bold hover:opacity-90 disabled:opacity-65"
            style={{
              backgroundColor: "rgba(139,92,246,0.12)",
              color: "#7c3aed",
              border: "1px solid rgba(139,92,246,0.22)",
            }}
          >
            <Restart weight="BoldDuotone" size={12} color="currentColor" />
            <span>Tạo lại gợi ý</span>
          </button>
          <button
            type="button"
            disabled={aiRewriting}
            onClick={() => {
              if (!noteAiOpen) {
                setNoteAiOpen(true);
                setNoteListOpen(false);
                if (!note.aiDraftHtml) regenerateAi();
              } else {
                setNoteAiOpen(false);
              }
            }}
            className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg px-2 text-[11px] font-bold disabled:opacity-65"
            style={
              noteAiOpen
                ? { backgroundColor: "#7c3aed", color: "#fff" }
                : { backgroundColor: "rgba(139,92,246,0.16)", color: "#7c3aed" }
            }
          >
            {aiRewriting ? (
              <AiSpinner size={12} />
            ) : (
              <MagicStick3 weight="BoldDuotone" size={13} color={noteAiOpen ? "#fff" : "#7c3aed"} />
            )}
            <span>{aiRewriting ? "Đang xử lý..." : "AI 2 cột"}</span>
          </button>

          <div ref={sheetMenuRef} className="relative">
            <button
              type="button"
              onClick={() => {
                if (!sheetMenuOpen && sheetMenuRef.current) {
                  const btnRect = sheetMenuRef.current.getBoundingClientRect();
                  const sheetEl = sheetMenuRef.current.closest(".pf-sticky-sheet");
                  const minLeft = sheetEl ? sheetEl.getBoundingClientRect().left : 0;
                  setSheetMenuAlign(btnRect.right - minLeft < 224 ? "left" : "right");
                }
                setSheetMenuOpen((v) => !v);
              }}
              aria-expanded={sheetMenuOpen}
              aria-label="Thêm thao tác ghi chú"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg hover:bg-black/5"
              style={{
                backgroundColor: sheetMenuOpen ? "rgba(0,0,0,0.08)" : "transparent",
                color: "var(--pf-text)",
              }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <circle cx="5" cy="12" r="1.8" />
                <circle cx="12" cy="12" r="1.8" />
                <circle cx="19" cy="12" r="1.8" />
              </svg>
            </button>
            {sheetMenuOpen && (
              <div
                role="menu"
                className={`pf-popover-enter absolute top-[calc(100%+6px)] z-50 flex w-[212px] flex-col gap-0.5 rounded-xl p-1.5 shadow-xl ${
                  sheetMenuAlign === "left" ? "left-0" : "right-0"
                }`}
                style={{
                  backgroundColor: "var(--pf-card)",
                  border: "1px solid var(--pf-border)",
                }}
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setSheetMenuOpen(false);
                    ensureDailyNoteToday(true);
                  }}
                  className="flex h-8 cursor-pointer items-center gap-2 rounded-lg px-2.5 text-left text-[11.5px] font-semibold hover:bg-black/5"
                >
                  <DocumentText weight="BoldDuotone" size={14} color="#3f8f5f" />
                  Nhật ký hôm nay
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setSheetMenuOpen(false);
                    togglePinNote(note.id);
                  }}
                  className="flex h-8 cursor-pointer items-center gap-2 rounded-lg px-2.5 text-left text-[11.5px] font-semibold hover:bg-black/5"
                >
                  <Pin weight="BoldDuotone" size={14} color={pinnedNoteId === note.id ? "var(--pf-accent)" : "#5c564b"} />
                  {pinnedNoteId === note.id ? "Bỏ ghim nổi" : "Ghim nổi góc màn hình"}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setSheetMenuOpen(false);
                    setLinksDrawerOpen(true);
                  }}
                  className="flex h-8 cursor-pointer items-center gap-2 rounded-lg px-2.5 text-left text-[11.5px] font-semibold hover:bg-black/5"
                >
                  <LinkChainIcon size={14} />
                  Link tham khảo ({currentNoteReadings.length})
                </button>
                <div className="my-1 h-[1px]" style={{ backgroundColor: "var(--pf-border)" }} />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setSheetMenuOpen(false);
                    deleteActiveNote();
                  }}
                  className="flex h-8 cursor-pointer items-center gap-2 rounded-lg px-2.5 text-left text-[11.5px] font-bold hover:bg-black/5"
                  style={{ color: "var(--pf-danger)" }}
                >
                  Xóa ghi chú
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div key={note.id} className="pf-note-swap flex flex-col">
        <input
          value={note.title}
          onChange={(e) => updateActiveNote((n) => ({ ...n, title: e.target.value }))}
          placeholder="Tiêu đề ghi chú..."
          className="w-full border-0 bg-transparent px-4 pt-3.5 text-[17px] font-bold outline-none"
        />

        {recActive && (
          <div
            className="mx-4 mt-2 flex flex-col gap-1.5 rounded-xl p-2.5"
            style={{
              backgroundColor: "rgba(214,69,69,0.1)",
              border: "1.5px solid rgba(214,69,69,0.4)",
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold" style={{ color: "var(--pf-danger)" }}>
                Đang ghi âm & xuất lời tiếng Việt...{" "}
                <span className="pf-mono">{formatRecTime(recSec)}</span>
              </span>
              <button
                type="button"
                onClick={toggleRecording}
                className="cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold text-white"
                style={{ backgroundColor: "var(--pf-danger)" }}
              >
                Dừng & AI xuất lời
              </button>
            </div>
            <div className="text-xs italic">
              {liveTranscript || "Hãy nói tự nhiên — hoặc chờ 1 giây để xem mẫu tự động chép lời..."}
            </div>
          </div>
        )}

        <div
          ref={editorRef}
          contentEditable
          spellCheck={false}
          suppressContentEditableWarning
          data-placeholder="Viết ghi chú tự do, bấm Ghi âm / Tải ghi âm ở đáy để AI tự chép lời, hoặc Ctrl+V dán ảnh..."
          onInput={(e) => {
            const el = e.currentTarget;
            updateActiveNote((n) => ({ ...n, html: el.innerHTML, body: el.innerText }));
          }}
          onPaste={handlePaste}
          className="pf-sticky-editor pf-note-richtext min-h-[210px] px-4 py-3 text-sm leading-relaxed outline-none"
        />
      </div>

      {/* Danh sach file ghi am dinh kem + trinh phat audio */}
      {(note.recordings ?? []).length > 0 && (
        <div className="flex flex-wrap gap-2 px-4 pb-2">
          {(note.recordings ?? []).map((rc, idx) => (
            <div
              key={`${rc.name}-${idx}`}
              className="inline-flex flex-wrap items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-semibold"
              style={{
                backgroundColor: "rgba(139,92,246,0.1)",
                border: "1px solid rgba(139,92,246,0.28)",
              }}
            >
              <Microphone3 weight="BoldDuotone" size={14} color="#7c3aed" />
              <span>{rc.name}</span>
              <span className="pf-mono text-[10.5px]" style={{ color: "var(--pf-muted)" }}>
                {rc.duration}
                {rc.size ? ` · ${rc.size}` : ""}
              </span>
              {rc.audioUrl && <audio controls src={rc.audioUrl} className="h-6 max-w-[180px]" />}
              <button
                type="button"
                onClick={() => regenerateAi()}
                className="cursor-pointer rounded px-1.5 py-0.5 text-[10.5px] font-bold"
                style={{ backgroundColor: "rgba(139,92,246,0.16)", color: "#7c3aed" }}
              >
                AI gợi ý lại
              </button>
              <button
                type="button"
                onClick={() =>
                  updateActiveNote(
                    (n) => ({
                      ...n,
                      recordings: (n.recordings ?? []).filter((_, i) => i !== idx),
                    }),
                    "Đã gỡ bản ghi âm",
                    true,
                  )
                }
                className="cursor-pointer px-1 text-xs"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Tep & anh dinh kem */}
      {note.attachments.length > 0 && (
        <div className="flex flex-wrap gap-2 px-4 pb-3">
          {note.attachments.map((att, idx) => (
            <div
              key={`${att.name}-${idx}`}
              className="inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs font-semibold"
              style={{
                backgroundColor: "rgba(255,255,255,0.65)",
                borderColor: "var(--paper-border)",
              }}
            >
              <button
                type="button"
                onClick={() => setLightbox({ name: att.name, dataUrl: att.dataUrl })}
                className="inline-flex cursor-pointer items-center gap-1.5"
              >
                {att.dataUrl ? (
                  <img
                    src={att.dataUrl}
                    alt={att.name}
                    className="h-5 w-6 rounded object-cover"
                  />
                ) : (
                  <DocumentText weight="BoldDuotone" size={14} color={att.color} />
                )}
                <span>{att.name}</span>
                <span className="pf-mono text-[10.5px]" style={{ color: "var(--pf-muted)" }}>
                  {att.size}
                </span>
              </button>
              <button
                type="button"
                onClick={() =>
                  updateActiveNote(
                    (n) => ({
                      ...n,
                      attachments: n.attachments.filter((_, i) => i !== idx),
                    }),
                    "Đã gỡ tệp đính kèm",
                    true,
                  )
                }
                className="cursor-pointer px-1"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Thanh cong cu day giay: B/I/U/S/List + Screenshot + Ghi am + Tai ghi am */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-t px-3.5 py-2"
        style={{ borderColor: "var(--paper-border)" }}
      >
        <div className="flex flex-wrap items-center gap-1">
          {[
            { cmd: "bold", label: "B", cls: "font-bold" },
            { cmd: "italic", label: "I", cls: "italic font-serif" },
            { cmd: "underline", label: "U", cls: "underline" },
            { cmd: "strikeThrough", label: "S", cls: "line-through" },
            { cmd: "insertUnorderedList", label: "•", cls: "font-bold" },
          ].map((b) => (
            <button
              key={b.cmd}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => execFmt(b.cmd)}
              className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-sm hover:bg-black/10 ${b.cls}`}
            >
              {b.label}
            </button>
          ))}

          <span className="mx-1 h-4 w-[1px] bg-black/15" />

          <button
            type="button"
            onClick={() => setSlashOpen((v) => !v)}
            title="Chèn nhanh khối cấu trúc (Slash menu K1)"
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-xs font-bold"
            style={{
              borderColor: slashOpen ? "var(--pf-accent)" : "var(--pf-border)",
              color: slashOpen ? "var(--pf-accent)" : "var(--pf-text)",
              backgroundColor: slashOpen ? "var(--pf-accent-soft)" : "transparent",
            }}
          >
            / Khối
          </button>

          <button
            type="button"
            onClick={captureScreenshot}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold"
            style={{ borderColor: "var(--pf-text)" }}
          >
            <Camera weight="BoldDuotone" size={14} color="currentColor" />
            Screenshot
          </button>

          <button
            type="button"
            onClick={toggleRecording}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold"
            style={
              recActive
                ? { backgroundColor: "var(--pf-danger)", borderColor: "var(--pf-danger)", color: "#fff" }
                : {
                    backgroundColor: "var(--pf-accent-soft)",
                    borderColor: "var(--pf-accent)",
                    color: "var(--pf-accent)",
                  }
            }
          >
            <Microphone3 weight="BoldDuotone" size={14} color="currentColor" />
            {recActive ? `Dừng (${formatRecTime(recSec)})` : "Ghi âm"}
          </button>

          <input
            ref={audioInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm,.aac,.flac"
            className="hidden"
            onChange={(e) => {
              handleAudioFileUpload(e.target.files);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => audioInputRef.current?.click()}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold"
            style={{ borderColor: "rgba(139,92,246,0.5)", color: "#7c3aed" }}
          >
            <Upload weight="BoldDuotone" size={14} color="#7c3aed" />
            Tải ghi âm
          </button>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              handleGeneralFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Đính kèm Word (.docx), Excel (.xlsx), ảnh hoặc ghi âm (hỗ trợ kéo thả & Ctrl+V)"
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold"
            style={{ borderColor: "var(--pf-border)", backgroundColor: "var(--pf-card)" }}
          >
            <Upload weight="BoldDuotone" size={13} color="var(--pf-accent)" />
            Đính kèm tệp
          </button>
        </div>

        <span className="pf-mono text-[11px]" style={{ color: "var(--pf-muted)" }}>
          {note.body.trim().split(/\s+/).filter(Boolean).length} từ
        </span>
      </div>

      {slashOpen && (
        <div
          className="pf-popover-enter flex flex-wrap items-center gap-1.5 border-t px-3.5 py-2"
          style={{ borderColor: "var(--paper-border)", backgroundColor: "rgba(255,255,255,0.5)" }}
        >
          {[
            { label: "Tiêu đề La Mã (I.)", html: "<h4>I. MỤC TIÊU</h4>" },
            { label: "Checklist (☐)", html: "<ul><li>☐ Việc cần làm</li></ul>" },
            { label: "Trích dẫn", html: "<blockquote>Ghi chú nổi bật...</blockquote>" },
            { label: "Đường kẻ", html: "<hr/>" },
            {
              label: "Mốc giờ hiện tại",
              html: `<p><b>[${new Date().toTimeString().slice(0, 5)}]</b> </p>`,
            },
          ].map((blk) => (
            <button
              key={blk.label}
              type="button"
              onClick={() => insertBlockHtml(blk.html)}
              className="cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold"
              style={{ backgroundColor: "var(--pf-card)", border: "1px solid var(--pf-border)" }}
            >
              + {blk.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );

  const aiSheet = (
    <div
      className="pf-sheet-enter flex min-w-0 flex-col overflow-hidden rounded-2xl shadow-lg"
      style={{
        backgroundColor: "var(--pf-card)",
        border: "1.5px solid rgba(139,92,246,0.35)",
      }}
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2"
        style={{
          backgroundColor: "rgba(139,92,246,0.1)",
          borderColor: "rgba(139,92,246,0.22)",
        }}
      >
        <span className="flex flex-wrap items-center gap-1.5 text-xs font-bold" style={{ color: "#7c3aed" }}>
          <MagicStick3 weight="BoldDuotone" size={15} color="#7c3aed" />
          <span>Bản AI gợi ý</span>
          <span
            className="rounded-full px-2 py-0.5 text-[10px] font-bold"
            style={{
              backgroundColor: aiRewriting
                ? "rgba(139,92,246,0.22)"
                : aiConfig.provider !== "offline"
                  ? "color-mix(in srgb, var(--pf-success) 16%, var(--pf-card))"
                  : "var(--pf-card)",
              color: aiRewriting
                ? "#7c3aed"
                : aiConfig.provider !== "offline"
                  ? "var(--pf-success)"
                  : "var(--pf-muted)",
            }}
          >
            {aiRewriting
              ? "Đang biên tập bằng AI..."
              : aiProviderTag
                ? aiProviderTag
                : aiConfig.provider !== "offline"
                  ? `${aiConfig.provider}:${aiConfig.model}`
                  : "Offline"}
          </span>
        </span>
        <div className="flex items-center gap-1">
          {(
            [
              { id: "paragraphs", label: "Chia đoạn" },
              { id: "bullets", label: "Gạch đầu dòng" },
              { id: "meeting", label: "Biên bản họp" },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              disabled={aiRewriting}
              onClick={() => {
                setNoteAiMode(m.id);
                regenerateAi(m.id);
              }}
              className="cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-bold disabled:opacity-50"
              style={
                noteAiMode === m.id
                  ? { backgroundColor: "#7c3aed", color: "#fff" }
                  : { backgroundColor: "var(--pf-sidebar)", color: "var(--pf-text)" }
              }
            >
              {m.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setNoteAiOpen(false)}
            className="ml-1 flex h-6 w-6 cursor-pointer items-center justify-center rounded text-sm font-bold"
          >
            ×
          </button>
        </div>
      </div>

      {(aiRewriting || hasAiThought) && (
        <div className="px-4 pt-2">
          <AiThinkingText
            thinking={aiRewriting}
            thinkingLabel={
              aiThoughtKind === "audio"
                ? "Đang nghe ghi âm & suy nghĩ…"
                : "Đang suy nghĩ…"
            }
            doneLabel={(sec) =>
              aiThoughtKind === "audio"
                ? `Đã xuất lời & biên tập trong ${sec}s`
                : `Đã suy nghĩ trong ${sec}s`
            }
            thoughts={
              aiThoughtKind === "audio"
                ? [
                    `Gửi bản ghi âm tới ${aiConfig.model} để tách giọng nói tiếng Việt`,
                    "Rà soát mốc giờ, tên người và các việc cần làm trong đoạn nói",
                    "Trình bày lại rõ ý theo mẫu đang chọn và trích xuất đầu việc",
                  ]
                : [
                    `Đọc nội dung ghi chú gốc bằng ${aiConfig.model}`,
                    `Sắp xếp lại theo kiểu "${
                      noteAiMode === "paragraphs"
                        ? "Chia đoạn"
                        : noteAiMode === "bullets"
                          ? "Gạch đầu dòng"
                          : "Biên bản họp"
                    }" và quy tắc cá nhân`,
                    "Làm nổi bật mốc thời gian, nhân sự và tách danh sách đầu việc",
                  ]
            }
          />
        </div>
      )}

      {!aiRewriting && (
        <div className="px-4 pt-1.5 text-[11px]" style={{ color: "var(--pf-muted)" }}>
          Bạn có thể bấm sửa trực tiếp trong khung này trước khi đưa lên bản chính:
        </div>
      )}

      {aiNotice && (
        <div
          className="mx-3.5 mt-2 flex flex-col gap-2 rounded-xl px-3 py-2.5 text-[11.5px]"
          style={{
            backgroundColor: "color-mix(in srgb, var(--pf-danger) 10%, var(--pf-bg))",
            border: "1px solid color-mix(in srgb, var(--pf-danger) 55%, var(--pf-border))",
            color: "var(--pf-danger)",
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <span className="leading-snug">{aiNotice}</span>
            <button
              type="button"
              aria-label="Đóng thông báo lỗi"
              onClick={() => setAiNotice(null)}
              className="flex h-5 w-5 flex-none cursor-pointer items-center justify-center rounded text-sm font-bold hover:bg-black/10"
            >
              ×
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={aiRewriting}
              onClick={() => regenerateAi(noteAiMode)}
              className="cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold text-white disabled:opacity-50"
              style={{ backgroundColor: "var(--pf-accent)" }}
            >
              Thử lại ngay
            </button>
            <button
              type="button"
              onClick={() => {
                setAiNotice(null);
                setAiProviderTag("offline:heuristic");
                const localRes = buildAiNoteSuggestion(note.body, noteAiMode);
                updateActiveNote(
                  (n) => ({ ...n, aiDraftHtml: localRes.html, aiExtractedTasks: localRes.tasks }),
                  "Đã chia dòng nhanh ở chế độ Offline tạm",
                );
              }}
              className="cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold"
              style={{ backgroundColor: "var(--pf-card)", color: "var(--pf-text)", border: "1px solid var(--pf-border)" }}
            >
              Chia dòng Offline tạm
            </button>
          </div>
        </div>
      )}

      <div
        ref={aiEditorRef}
        contentEditable
        spellCheck={false}
        suppressContentEditableWarning
        onInput={(e) => {
          const html = e.currentTarget.innerHTML;
          updateActiveNote((n) => ({ ...n, aiDraftHtml: html }));
        }}
        className="pf-note-richtext min-h-[210px] px-4 py-3 text-sm leading-relaxed outline-none"
      />

      {(note.aiExtractedTasks ?? []).length > 0 && (() => {
        const todayIso = formatLocalIsoDate(new Date());
        return (
          <div
            className="mx-3.5 mb-3 flex flex-col gap-1.5 rounded-xl border border-dashed p-2.5"
            style={{ backgroundColor: "var(--pf-sidebar)", borderColor: "var(--pf-border)" }}
          >
            <div className="text-[11px] font-bold" style={{ color: "var(--pf-accent)" }}>
              AI phát hiện {note.aiExtractedTasks?.length} đầu việc trong ghi chú:
            </div>
            {note.aiExtractedTasks?.map((tk, idx) => {
              const inferred = inferTaskDateWithNoteContext(
                tk,
                note.body,
                note.aiDraftHtml ?? "",
                todayIso,
                selectedDate,
              );
              const dup = findDuplicateTaskInDay(weekTasks, inferred.iso, tk);
              const inferredTime = inferTimeboxStartFromText(tk);
              const conflict =
                !dup && inferredTime !== null
                  ? findTimeboxConflict(weekTasks, inferred.iso, inferredTime, 45)
                  : null;
              const key = `${note.id}:${idx}:${tk}`;
              const isAdding = addingExtractedKey === key;
              const btnLabel = dup
                ? `Đã có · ${inferred.label}`
                : conflict
                  ? `+ Chưa xếp giờ · ${inferred.label}`
                  : inferredTime !== null
                    ? `+ Thêm ${formatMinsToHHMM(inferredTime)} · ${inferred.label}`
                    : `+ Thêm vào ${inferred.label}`;
              return (
                <div key={key} className="flex flex-col gap-0.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate">{tk}</span>
                    <button
                      type="button"
                      disabled={isAdding || Boolean(dup)}
                      onClick={() => void handleAddExtractedTask(tk, idx, inferred.iso)}
                      className="flex-none cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-bold disabled:cursor-not-allowed disabled:opacity-60"
                      style={
                        dup
                          ? {
                              backgroundColor: "var(--pf-card)",
                              color: "var(--pf-muted)",
                              border: "1px solid var(--pf-border)",
                            }
                          : conflict
                            ? {
                                backgroundColor: "color-mix(in srgb, var(--pf-danger) 12%, transparent)",
                                color: "var(--pf-danger)",
                                border: "1px solid color-mix(in srgb, var(--pf-danger) 40%, transparent)",
                              }
                            : { backgroundColor: "var(--pf-accent-soft)", color: "var(--pf-accent)" }
                      }
                    >
                      {isAdding ? "Đang thêm..." : btnLabel}
                    </button>
                  </div>
                  {conflict && conflict.timebox_start_min !== null && inferredTime !== null && (
                    <div className="text-[10.5px] font-semibold" style={{ color: "var(--pf-danger)" }}>
                      Trùng {formatMinsToHHMM(inferredTime)} với &ldquo;{conflict.title}&rdquo; (
                      {formatMinsToHHMM(conflict.timebox_start_min)}–
                      {formatMinsToHHMM(
                        conflict.timebox_start_min + Math.max(15, conflict.estimate_minutes ?? 30),
                      )}
                      ) — sẽ lưu vào Chưa xếp giờ
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        );
      })()}

      <div
        className="flex flex-wrap items-center justify-between gap-2 border-t px-3.5 py-2.5"
        style={{ backgroundColor: "var(--pf-sidebar)", borderColor: "var(--pf-border)" }}
      >
        <button
          type="button"
          onClick={appendAiToMain}
          className="cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold"
          style={{ backgroundColor: "var(--pf-card)", border: "1px solid var(--pf-border)" }}
        >
          Nối vào cuối bản chính
        </button>
        <button
          type="button"
          onClick={promoteAiToMain}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold"
          style={{ backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }}
        >
          <CheckCircle weight="BoldDuotone" size={14} color="currentColor" />
          OK — Đưa lên bản chính
        </button>
      </div>
    </div>
  );

  const linksSource =
    readScope === "current"
      ? currentNoteReadings
      : extras.readingList.map((r, realIdx) => ({ r, realIdx }));

  return (
    <div className={`pf-notes-shell ${noteListOpen ? "is-list-open" : ""}`}>
      {/* Cot danh sach Ghi chu ben trai (luon mount de truot mo/dong muot 2 chieu) */}
      <div className="pf-notes-rail" aria-hidden={!noteListOpen}>
        <aside
          id="sec-notes-list"
          aria-label="Kho Ghi chú"
          className="pf-card pf-notes-rail-inner flex flex-col gap-2.5 p-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold">
              <DocumentText weight="BoldDuotone" size={15} color="#3f8f5f" />
              Kho Ghi chú
              <span
                className="pf-mono rounded-full px-1.5 py-0.5 text-[10px]"
                style={{ backgroundColor: "var(--pf-sidebar)", color: "var(--pf-muted)" }}
              >
                {filteredNotes.length}
              </span>
            </span>
            <button
              type="button"
              onClick={() => setNoteListOpen(false)}
              className="cursor-pointer rounded-lg px-2 py-1 text-[10.5px] font-semibold"
              style={{ backgroundColor: "var(--pf-sidebar)", color: "var(--pf-muted)" }}
            >
              Ẩn
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={createNote}
              className="h-8 cursor-pointer rounded-xl text-[11.5px] font-bold"
              style={{ backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }}
            >
              + Mới
            </button>
            <button
              type="button"
              onClick={() => ensureDailyNoteToday(true)}
              className="h-8 cursor-pointer rounded-xl text-[11.5px] font-bold"
              style={{
                backgroundColor: "var(--pf-card)",
                border: "1px solid var(--pf-border)",
                color: "var(--pf-text)",
              }}
            >
              Hôm nay
            </button>
          </div>

          <input
            ref={noteSearchRef}
            value={noteSearch}
            onChange={(e) => {
              setNoteSearch(e.target.value);
              setVisibleNoteLimit(40);
            }}
            placeholder="Tìm tiêu đề hoặc nội dung..."
            className="w-full rounded-xl px-2.5 py-1.5 text-xs outline-none"
            style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
          />

          <div className="flex items-center gap-1.5">
            <select
              value={noteMonthFilter}
              onChange={(e) => {
                setNoteMonthFilter(e.target.value);
                setVisibleNoteLimit(40);
              }}
              aria-label="Lọc theo tháng"
              className="pf-mono min-w-0 flex-1 cursor-pointer rounded-lg px-2 py-1 text-[10.5px] font-semibold outline-none"
              style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
            >
              <option value="all">Mọi thời gian</option>
              {availableMonths.map((ym) => (
                <option key={ym} value={ym}>
                  Tháng {ym.slice(5, 7)}/{ym.slice(0, 4)}
                </option>
              ))}
            </select>
            {(noteSearch || noteKindFilter !== "all" || noteMonthFilter !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setNoteSearch("");
                  setNoteKindFilter("all");
                  setNoteMonthFilter("all");
                  setVisibleNoteLimit(40);
                }}
                className="shrink-0 cursor-pointer rounded-lg px-2 py-1 text-[10.5px] font-bold"
                style={{ backgroundColor: "var(--pf-sidebar)", color: "var(--pf-muted)" }}
              >
                Xóa lọc
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1">
            {(
              [
                { id: "all", label: "Tất cả" },
                { id: "daily", label: "Nhật ký" },
                { id: "meeting", label: "Họp" },
                { id: "study", label: "Học tập" },
                { id: "personal", label: "Cá nhân" },
              ] as const
            ).map((f) => {
              const active = noteKindFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setNoteKindFilter(f.id);
                    setVisibleNoteLimit(40);
                  }}
                  className="cursor-pointer rounded-full px-2 py-0.5 text-[10px] font-bold transition-colors"
                  style={
                    active
                      ? { backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }
                      : { backgroundColor: "var(--pf-sidebar)", color: "var(--pf-muted)" }
                  }
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-0.5">
            {visibleNotes.length > 0 ? (
              (() => {
                let lastGroup = "";
                return visibleNotes.map(({ note: n, meta }) => {
                  const pt = PAPER_THEMES.find((p) => p.id === n.paper) ?? PAPER_THEMES[0];
                  const active = n.id === note.id;
                  const grp = groupLabelForDate(meta.date);
                  const showGrp = grp !== lastGroup;
                  lastGroup = grp;
                  const kMeta = NOTE_KIND_META[meta.kind];
                  const words = n.body.trim().split(/\s+/).filter(Boolean).length;
                  const snippet = n.body.trim() || "Chưa có nội dung...";
                  return (
                    <div key={n.id} className="flex flex-col gap-1">
                      {showGrp && (
                        <div
                          className="px-1 pt-1 text-[10px] font-bold uppercase tracking-wider"
                          style={{ color: "var(--pf-muted)" }}
                        >
                          {grp}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => setActiveNoteId(n.id)}
                        className={`flex w-full cursor-pointer flex-col gap-1 rounded-xl px-2.5 py-2 text-left transition-all ${
                          active ? `pf-paper-${n.paper}` : ""
                        }`}
                        style={{
                          backgroundColor: active ? "var(--paper-bg)" : "var(--pf-sidebar)",
                          border: active
                            ? "1.5px solid var(--pf-accent)"
                            : "1.5px solid transparent",
                          boxShadow: active
                            ? "0 0 0 2px color-mix(in srgb, var(--pf-accent) 12%, transparent)"
                            : "none",
                        }}
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/20"
                            style={{ backgroundColor: pt.swatch }}
                          />
                          <span className="min-w-0 flex-1 truncate text-[12px] font-bold">
                            {n.title}
                          </span>
                          {pinnedNoteId === n.id && (
                            <span
                              className="pf-mono shrink-0 rounded px-1 py-0.5 text-[9px] font-bold"
                              style={{
                                backgroundColor: "var(--pf-accent-soft)",
                                color: "var(--pf-accent)",
                              }}
                            >
                              Ghim
                            </span>
                          )}
                        </div>
                        <p
                          className="m-0 line-clamp-2 text-[11px] leading-snug"
                          style={{ color: "var(--pf-muted)" }}
                        >
                          {snippet}
                        </p>
                        <div className="flex items-center justify-between gap-1.5">
                          <span
                            className="inline-flex w-fit items-center rounded-full px-1.5 py-0.5 text-[9.5px] font-bold leading-none"
                            style={{
                              backgroundColor: `color-mix(in srgb, ${kMeta.color} 14%, transparent)`,
                              color: kMeta.color,
                            }}
                          >
                            {kMeta.label}
                          </span>
                          <span className="pf-mono text-[9.8px]" style={{ color: "var(--pf-muted)" }}>
                            {formatViDate(meta.date).slice(0, 5)} · {words} từ
                          </span>
                        </div>
                      </button>
                    </div>
                  );
                });
              })()
            ) : (
              <div className="py-8 text-center text-xs" style={{ color: "var(--pf-muted)" }}>
                Không tìm thấy ghi chú phù hợp.
              </div>
            )}

            {remainingNotes > 0 && (
              <button
                type="button"
                onClick={() => setVisibleNoteLimit((prev) => prev + 40)}
                className="mt-1 w-full cursor-pointer rounded-xl py-1.5 text-[11px] font-bold"
                style={{
                  backgroundColor: "var(--pf-sidebar)",
                  border: "1px solid var(--pf-border)",
                  color: "var(--pf-accent)",
                }}
              >
                Xem thêm (+{remainingNotes})
              </button>
            )}
          </div>
        </aside>
      </div>

      {/* Cot lam viec chinh ben phai (Cach 3: khong con thanh noi phia tren) */}
      <div className="flex min-w-0 flex-col gap-3.5">
        {/* Khu soan thao: 2 cot song song (items-start de khong bi keo dai theo nhau) */}
        <div
          className={`grid gap-3.5 ${
            noteAiOpen ? "grid-cols-1 items-start xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" : "grid-cols-1"
          }`}
        >
          {mySheet}
          {noteAiOpen && aiSheet}
        </div>

        {/* Chi hien dai chip [[Backlinks]] khi thuc su co lien ket nguoc */}
        {backlinks.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 px-1 text-xs">
            <span className="font-bold" style={{ color: "var(--pf-muted)" }}>
              Liên kết ngược:
            </span>
            {backlinks.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setActiveNoteId(b.id)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold"
                style={{ backgroundColor: "var(--pf-accent-soft)", color: "var(--pf-accent)" }}
              >
                <DocumentText weight="BoldDuotone" size={12} color="var(--pf-accent)" />
                {b.title}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* GPU Slide-Over Drawer cho Link tham khao */}
      <div
        className={`pf-drawer-backdrop ${linksDrawerOpen ? "is-open" : ""}`}
        onClick={() => setLinksDrawerOpen(false)}
      />
      <aside
        aria-label="Link tham khảo"
        aria-hidden={!linksDrawerOpen}
        className={`pf-drawer-panel flex w-[420px] max-w-[94vw] flex-col gap-3 p-4 ${
          linksDrawerOpen ? "is-open" : ""
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-sm font-bold">
            <LinkChainIcon size={16} />
            Link tham khảo ({readScope === "current" ? currentNoteReadings.length : extras.readingList.length})
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setAttachToCurrent(true);
                setShowAddRead((v) => !v);
              }}
              className="cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold"
              style={{ backgroundColor: "var(--pf-accent-soft)", color: "var(--pf-accent)" }}
            >
              {showAddRead ? "Đóng form" : "+ Thêm"}
            </button>
            <button
              type="button"
              onClick={() => setLinksDrawerOpen(false)}
              className="cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-semibold"
              style={{ backgroundColor: "var(--pf-sidebar)" }}
            >
              Đóng
            </button>
          </div>
        </div>

        <div
          className="grid grid-cols-2 gap-1 rounded-xl p-1"
          style={{ backgroundColor: "var(--pf-sidebar)", border: "1px solid var(--pf-border)" }}
        >
          <button
            type="button"
            onClick={() => setReadScope("current")}
            className="cursor-pointer rounded-lg py-1 text-[11px] font-bold"
            style={
              readScope === "current"
                ? { backgroundColor: "var(--pf-card)", color: "var(--pf-accent)" }
                : { color: "var(--pf-muted)" }
            }
          >
            Của ghi chú này ({currentNoteReadings.length})
          </button>
          <button
            type="button"
            onClick={() => setReadScope("all")}
            className="cursor-pointer rounded-lg py-1 text-[11px] font-bold"
            style={
              readScope === "all"
                ? { backgroundColor: "var(--pf-card)", color: "var(--pf-accent)" }
                : { color: "var(--pf-muted)" }
            }
          >
            Toàn kho ({extras.readingList.length})
          </button>
        </div>

        {detectedUrls.length > 0 && (
          <div
            className="flex flex-col gap-1 rounded-xl px-2.5 py-2 text-[11px]"
            style={{
              backgroundColor: "color-mix(in srgb, var(--pf-p3) 12%, var(--pf-bg))",
              border: "1px dashed var(--pf-p3)",
            }}
          >
            <span className="font-bold" style={{ color: "var(--pf-p3)" }}>
              Phát hiện {detectedUrls.length} link trong ghi chú đang mở:
            </span>
            {detectedUrls.slice(0, 2).map((u) => (
              <div key={u} className="flex items-center justify-between gap-2">
                <span className="pf-mono min-w-0 truncate">{u}</span>
                <button
                  type="button"
                  onClick={() =>
                    mutateExtras(
                      (p) => ({
                        ...p,
                        readingList: [
                          {
                            title: u.replace(/^https?:\/\//i, "").slice(0, 48),
                            url: u,
                            status: "Chưa đọc",
                            noteId: note.id,
                          },
                          ...p.readingList,
                        ],
                      }),
                      "Đã lưu link vào tài liệu của ghi chú này",
                      true,
                    )
                  }
                  className="flex-none cursor-pointer rounded-md px-2 py-0.5 font-bold text-white"
                  style={{ backgroundColor: "var(--pf-p3)" }}
                >
                  + Lưu
                </button>
              </div>
            ))}
          </div>
        )}

        {showAddRead && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!readTitle.trim()) return;
              mutateExtras(
                (p) => ({
                  ...p,
                  readingList: [
                    {
                      title: readTitle.trim(),
                      url: readUrl.trim() || "ghi-chu-ca-nhan",
                      status: "Chưa đọc",
                      noteId: attachToCurrent ? note.id : null,
                    },
                    ...p.readingList,
                  ],
                }),
                attachToCurrent
                  ? `Đã gắn tài liệu vào "${note.title}"`
                  : "Đã lưu vào kho tài liệu chung",
                true,
              );
              setReadTitle("");
              setReadUrl("");
              setShowAddRead(false);
            }}
            className="pf-popover-enter flex flex-col gap-1.5 rounded-xl p-2.5"
            style={{ backgroundColor: "var(--pf-sidebar)", border: "1px solid var(--pf-border)" }}
          >
            <input
              required
              value={readTitle}
              onChange={(e) => setReadTitle(e.target.value)}
              placeholder="Tên tài liệu / slide / bài báo..."
              className="rounded-lg px-2.5 py-1.5 text-xs outline-none"
              style={{ backgroundColor: "var(--pf-card)", border: "1px solid var(--pf-border)" }}
            />
            <div className="flex gap-1.5">
              <input
                value={readUrl}
                onChange={(e) => setReadUrl(e.target.value)}
                placeholder="Link hoặc nguồn (tùy chọn)..."
                className="min-w-0 flex-1 rounded-lg px-2.5 py-1.5 text-xs outline-none"
                style={{ backgroundColor: "var(--pf-card)", border: "1px solid var(--pf-border)" }}
              />
              <button
                type="submit"
                className="cursor-pointer rounded-lg px-3 py-1 text-[11px] font-bold"
                style={{ backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }}
              >
                Lưu
              </button>
            </div>
            <label
              className="flex cursor-pointer items-center gap-1.5 text-[11px]"
              style={{ color: "var(--pf-muted)" }}
            >
              <input
                type="checkbox"
                checked={attachToCurrent}
                onChange={(e) => setAttachToCurrent(e.target.checked)}
              />
              Gắn riêng cho ghi chú đang mở (<b className="truncate">{note.title}</b>)
            </label>
          </form>
        )}

        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-0.5">
          {linksSource.map(({ r, realIdx }) => {
            const ownerNote = r.noteId
              ? extras.notes.find((n) => n.id === r.noteId)
              : undefined;
            return (
              <div
                key={`${r.title}-${realIdx}`}
                className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs"
                style={{
                  backgroundColor: "var(--pf-sidebar)",
                  border: "1px solid var(--pf-border)",
                }}
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate font-bold">{r.title}</div>
                  <div className="flex flex-wrap items-center gap-2">
                    {r.url && /\S+\.\S+/.test(r.url) && !/\s/.test(r.url) ? (
                      <a
                        href={/^https?:\/\//i.test(r.url) ? r.url : `https://${r.url}`}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => {
                          e.preventDefault();
                          void openUrlExternally(r.url).catch((err) =>
                            pushToast(formatApiError(err)),
                          );
                        }}
                        className="pf-mono truncate text-[10.5px] underline-offset-2 hover:underline"
                        style={{ color: "var(--pf-accent)" }}
                      >
                        {r.url}
                      </a>
                    ) : (
                      <span className="pf-mono text-[10.5px]" style={{ color: "var(--pf-muted)" }}>
                        {r.url}
                      </span>
                    )}
                    {readScope === "all" && ownerNote && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveNoteId(ownerNote.id);
                          setReadScope("current");
                          setLinksDrawerOpen(false);
                        }}
                        className="max-w-[140px] cursor-pointer truncate rounded px-1.5 py-0.5 text-[10px] font-semibold"
                        style={{ backgroundColor: "var(--pf-card)", color: "var(--pf-muted)" }}
                        title={`Thuộc ghi chú: ${ownerNote.title}`}
                      >
                        {ownerNote.title}
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex flex-none items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      const ord: ("Chưa đọc" | "Đang đọc" | "Đã đọc")[] = [
                        "Chưa đọc",
                        "Đang đọc",
                        "Đã đọc",
                      ];
                      const nextStatus = ord[(ord.indexOf(r.status) + 1) % 3];
                      mutateExtras((p) => ({
                        ...p,
                        readingList: p.readingList.map((item, idx) =>
                          idx === realIdx ? { ...item, status: nextStatus } : item,
                        ),
                      }));
                    }}
                    className="cursor-pointer rounded-lg px-2 py-1 text-[10.5px] font-bold"
                    style={{ backgroundColor: "var(--pf-card)" }}
                  >
                    {r.status}
                  </button>
                  <button
                    type="button"
                    aria-label={`Xóa ${r.title}`}
                    onClick={() =>
                      mutateExtras(
                        (p) => ({
                          ...p,
                          readingList: p.readingList.filter((_, idx) => idx !== realIdx),
                        }),
                        "Đã xóa tài liệu",
                        true,
                      )
                    }
                    className="cursor-pointer rounded px-1.5 py-0.5 text-xs font-bold opacity-60 hover:opacity-100"
                  >
                    ×
                  </button>
                </div>
              </div>
            );
          })}
          {linksSource.length === 0 && (
            <div className="py-8 text-center text-xs" style={{ color: "var(--pf-muted)" }}>
              {readScope === "current"
                ? `Chưa có tài liệu riêng cho "${note.title}". Bấm + Thêm hoặc chuyển sang Toàn kho.`
                : "Kho tài liệu đang trống."}
            </div>
          )}
        </div>
      </aside>

      {/* Lightbox xem truoc tep/anh AT1 */}
      {lightbox && (
        <div
          className="pf-modal-backdrop fixed inset-0 z-60 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setLightbox(null)}
        >
          <div
            className="pf-modal-enter flex w-[560px] max-w-[95vw] flex-col gap-3 rounded-2xl p-4 shadow-2xl"
            style={{ backgroundColor: "var(--pf-card)", border: "1.5px solid var(--pf-border)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <b className="text-sm">{lightbox.name}</b>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                className="cursor-pointer rounded-lg px-2.5 py-1 text-xs font-bold"
                style={{ backgroundColor: "var(--pf-sidebar)" }}
              >
                Đóng
              </button>
            </div>
            {lightbox.dataUrl ? (
              <img
                src={lightbox.dataUrl}
                alt={lightbox.name}
                className="max-h-[360px] w-full rounded-xl object-contain"
              />
            ) : (
              <div
                className="flex h-48 items-center justify-center rounded-xl text-xs"
                style={{ backgroundColor: "var(--pf-bg)", color: "var(--pf-muted)" }}
              >
                Tệp đính kèm: {lightbox.name}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
