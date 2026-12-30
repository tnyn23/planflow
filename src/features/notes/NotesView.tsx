// Lucian UX/UI Prompt #432, #415, #449 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#432
// Man hinh Ghi chu: Sticky Paper 5 mau + Rich Text + Screenshot/Ctrl+V + Ghi am & Tai file ghi am + So sanh AI 2 cot + #415/#432/#449
import { useEffect, useRef, useState } from "react";

import {
  BookBookmark,
  Camera,
  CheckCircle,
  DocumentText,
  MagicStick3,
  Microphone3,
  Pin,
  Upload,
} from "../../components/icons/SolarIcons";
import { AiSpinner, AiThinkingText } from "../../components/ui/AiLoadingBar";
import {
  AiNoteMode,
  buildAiNoteSuggestion,
  escapeHtml,
  formatFileSize,
  formatRecTime,
  generateTranscriptFromAudioName,
  isAudioFile,
  PAPER_THEMES,
  PaperThemeId,
  sanitizeNoteHtml,
} from "../../lib/helpers";
import { formatApiError, ipc, isTauriRuntime } from "../../lib/ipc";
import { NoteItem, usePlanFlowStore } from "../../store/usePlanFlowStore";

export function NotesView() {
  const {
    extras,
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
    pushToast,
  } = usePlanFlowStore();

  const note: NoteItem =
    extras.notes.find((n) => n.id === activeNoteId) ?? extras.notes[0];

  const [bcExpanded, setBcExpanded] = useState(false);
  const [notesPage, setNotesPage] = useState(1);
  const [lightbox, setLightbox] = useState<{ name: string; dataUrl: string | null } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [aiRewriting, setAiRewriting] = useState(false);
  const [hasAiThought, setHasAiThought] = useState(false);
  const [aiThoughtKind, setAiThoughtKind] = useState<"rewrite" | "audio">("rewrite");
  const [aiProviderTag, setAiProviderTag] = useState<string>("");
  const [aiNotice, setAiNotice] = useState<string | null>(null);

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
    if (!noteAiOpen) return;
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
  }, [note.id, noteAiOpen, note.aiDraftHtml, note.body, noteAiMode, mutateExtras]);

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

  const execFmt = (cmd: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false);
    if (editorRef.current) {
      const html = editorRef.current.innerHTML;
      const body = editorRef.current.innerText;
      updateActiveNote((n) => ({ ...n, html, body }));
    }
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
    if (f.size > 10_485_760) {
      pushToast("Tệp vượt quá giới hạn 10 MB");
      return;
    }
    const attach = (dataUrl: string | null) => {
      updateActiveNote(
        (n) => ({
          ...n,
          attachments: [
            ...n.attachments,
            { name: f.name, size: formatFileSize(f.size), color: "#3f8f5f", dataUrl },
          ],
        }),
        `Đã đính kèm tệp "${f.name}"`,
        true,
      );
    };
    if (f.type.startsWith("image/")) {
      const reader = new FileReader();
      reader.onload = () => attach(typeof reader.result === "string" ? reader.result : null);
      reader.readAsDataURL(f);
    } else {
      attach(null);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = Array.from(e.clipboardData.items);
    const img = items.find((it) => it.type.startsWith("image/"));
    if (!img) return;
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
    const finalHtml = aiEditorRef.current?.innerHTML ?? note.aiDraftHtml ?? "";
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
    const addHtml = aiEditorRef.current?.innerHTML ?? note.aiDraftHtml ?? "";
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
    const nextPaper = PAPER_THEMES[extras.notes.length % PAPER_THEMES.length].id;
    mutateExtras(
      (p) => ({
        ...p,
        notes: [
          {
            id,
            paper: nextPaper,
            title: "Ghi chú mới",
            path: ["Trang chủ", "Công việc", "Nháp", "Ghi chú mới"],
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
  };

  const backlinks = extras.notes.filter(
    (n) => n.id !== note.id && n.body.includes(`[[${note.title}]]`),
  );

  const mySheet = (
    <div className={`pf-sticky-sheet pf-paper-${note.paper} flex min-w-0 flex-col`}>
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2"
        style={{ backgroundColor: "var(--paper-head)", borderColor: "var(--paper-border)" }}
      >
        <div className="flex items-center gap-2">
          <span
            className="rounded-md px-2 py-0.5 text-[11px] font-bold"
            style={{ backgroundColor: "rgba(255,255,255,0.65)" }}
          >
            Bản của mình
          </span>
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

        <div className="flex items-center gap-1.5">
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
            disabled={aiRewriting}
            onClick={() => regenerateAi()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11.5px] font-bold disabled:opacity-65"
            style={{ backgroundColor: "rgba(139,92,246,0.16)", color: "#7c3aed" }}
          >
            {aiRewriting ? (
              <AiSpinner size={13} />
            ) : (
              <MagicStick3 weight="BoldDuotone" size={14} color="#7c3aed" />
            )}
            {aiRewriting ? "Đang xử lý..." : noteAiOpen ? "Tạo lại gợi ý" : "AI chia dòng"}
          </button>
          <button
            type="button"
            onClick={() => togglePinNote(note.id)}
            title={pinnedNoteId === note.id ? "Bỏ ghim nổi" : "Ghim nổi góc màn hình"}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg"
            style={{
              backgroundColor:
                pinnedNoteId === note.id ? "var(--pf-accent-soft)" : "transparent",
            }}
          >
            <Pin
              weight="BoldDuotone"
              size={15}
              color={pinnedNoteId === note.id ? "var(--pf-accent)" : "#5c564b"}
            />
          </button>
        </div>
      </div>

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
        </div>

        <span className="pf-mono text-[11px]" style={{ color: "var(--pf-muted)" }}>
          {note.body.trim().split(/\s+/).filter(Boolean).length} từ
        </span>
      </div>
    </div>
  );

  const aiSheet = (
    <div
      className="flex min-w-0 flex-col overflow-hidden rounded-2xl shadow-lg"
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

      {(note.aiExtractedTasks ?? []).length > 0 && (
        <div
          className="mx-3.5 mb-3 flex flex-col gap-1.5 rounded-xl border border-dashed p-2.5"
          style={{ backgroundColor: "var(--pf-sidebar)", borderColor: "var(--pf-border)" }}
        >
          <div className="text-[11px] font-bold" style={{ color: "var(--pf-accent)" }}>
            AI phát hiện {note.aiExtractedTasks?.length} đầu việc trong ghi chú:
          </div>
          {note.aiExtractedTasks?.map((tk, idx) => (
            <div key={idx} className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate">{tk}</span>
              <button
                type="button"
                onClick={() => void quickCapture(tk)}
                className="flex-none cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-bold"
                style={{ backgroundColor: "var(--pf-accent-soft)", color: "var(--pf-accent)" }}
              >
                + Thêm vào Hôm nay
              </button>
            </div>
          ))}
        </div>
      )}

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

  return (
    <div className="flex flex-col gap-4">
      {/* Lucian #415 Folding Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav
          aria-label="Breadcrumb"
          className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs"
          style={{ backgroundColor: "var(--pf-card)", border: "1px solid var(--pf-border)" }}
        >
          <button
            type="button"
            onClick={() => setBcExpanded(false)}
            className="cursor-pointer rounded px-1.5 py-0.5 font-semibold"
            style={{ color: "var(--pf-muted)" }}
          >
            Trang chủ
          </button>
          {!bcExpanded ? (
            <>
              <span style={{ color: "var(--pf-muted)" }}>›</span>
              <button
                type="button"
                onClick={() => setBcExpanded(true)}
                className="cursor-pointer rounded px-1.5 py-0.5 font-extrabold"
                style={{ color: "var(--pf-muted)" }}
              >
                …
              </button>
            </>
          ) : (
            note.path.slice(1, 3).map((seg) => (
              <span key={seg} className="inline-flex items-center gap-1">
                <span style={{ color: "var(--pf-muted)" }}>›</span>
                <span className="font-semibold" style={{ color: "var(--pf-muted)" }}>
                  {seg}
                </span>
              </span>
            ))
          )}
          <span style={{ color: "var(--pf-muted)" }}>›</span>
          <span className="font-bold">{note.title}</span>
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setNoteAiOpen(!noteAiOpen)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold"
            style={
              noteAiOpen
                ? { backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }
                : { backgroundColor: "var(--pf-card)", border: "1.5px solid var(--pf-border)" }
            }
          >
            <MagicStick3
              weight="BoldDuotone"
              size={14}
              color={noteAiOpen ? "#fff" : "#7c3aed"}
            />
            So sánh Bản gốc & AI gợi ý
          </button>
          <button
            type="button"
            onClick={createNote}
            className="cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold"
            style={{ backgroundColor: "var(--pf-accent-soft)", color: "var(--pf-accent)" }}
          >
            + Ghi chú mới
          </button>
        </div>
      </div>

      {/* Khu soan thao: luon hien 2 cot song song (Ban cua minh | Ban AI goi y) khi dang mo so sanh */}
      <div
        className={`grid gap-3.5 ${
          noteAiOpen ? "grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-stretch" : "grid-cols-1"
        }`}
      >
        {mySheet}
        {noteAiOpen && aiSheet}
      </div>

      {/* Lucian #432 Dropzone keo tha file that & file ghi am + Backlinks */}
      <div className="pf-card flex flex-col gap-3 p-4">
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
            handleGeneralFiles(e.dataTransfer.files);
          }}
          className="flex min-h-[104px] cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed p-4 text-center transition-colors"
          style={{
            borderColor: dragOver ? "var(--pf-accent)" : "var(--pf-border)",
            backgroundColor: dragOver ? "var(--pf-accent-soft)" : "var(--pf-sidebar)",
          }}
        >
          <Upload weight="BoldDuotone" size={24} color="var(--pf-accent)" />
          <b className="text-xs">
            Kéo thả tệp / ảnh / file ghi âm (.mp3, .wav, .m4a) hoặc bấm chọn (Lucian #432)
          </b>
          <span className="text-[11px]" style={{ color: "var(--pf-muted)" }}>
            Tự nhận diện file ghi âm để AI xuất lời & gợi ý • Hỗ trợ dán ảnh trực tiếp Ctrl+V
          </span>
        </div>

        <div className="border-t pt-2.5" style={{ borderColor: "var(--pf-border)" }}>
          <div className="mb-1.5 text-xs font-bold">
            Liên kết ngược [[Backlinks]] ({backlinks.length})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {backlinks.length > 0 ? (
              backlinks.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setActiveNoteId(b.id)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold"
                  style={{ backgroundColor: "var(--pf-accent-soft)", color: "var(--pf-accent)" }}
                >
                  <DocumentText weight="BoldDuotone" size={14} color="var(--pf-accent)" />
                  {b.title}
                </button>
              ))
            ) : (
              <span className="text-xs" style={{ color: "var(--pf-muted)" }}>
                Gõ [[Tên Ghi Chú]] trong trang khác để tự động tạo liên kết ngược.
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Danh sach Ghi chu + Reading List & Lucian #449 Pagination */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="pf-card flex flex-col gap-2 p-4">
          <div className="flex items-center gap-1.5 text-sm font-bold">
            <DocumentText weight="BoldDuotone" size={16} color="#3f8f5f" />
            Danh sách Ghi chú ({extras.notes.length})
          </div>
          {extras.notes.map((n) => {
            const pt = PAPER_THEMES.find((p) => p.id === n.paper) ?? PAPER_THEMES[0];
            const active = n.id === note.id;
            return (
              <button
                key={n.id}
                type="button"
                onClick={() => setActiveNoteId(n.id)}
                className="flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold"
                style={
                  active
                    ? { backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }
                    : { backgroundColor: "var(--pf-sidebar)" }
                }
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 flex-none rounded-full border border-black/20"
                    style={{ backgroundColor: pt.swatch }}
                  />
                  <span className="truncate">{n.title}</span>
                </span>
                {pinnedNoteId === n.id && <span className="pf-mono text-[10px]">Ghim</span>}
              </button>
            );
          })}
        </div>

        <div className="pf-card flex flex-col gap-2 p-4">
          <div className="flex items-center gap-1.5 text-sm font-bold">
            <BookBookmark weight="BoldDuotone" size={16} color="#4f93d2" />
            Reading List (BM1)
          </div>
          {extras.readingList.map((r, i) => (
            <div
              key={r.title}
              className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs"
              style={{ backgroundColor: "var(--pf-sidebar)" }}
            >
              <div className="min-w-0">
                <div className="truncate font-bold">{r.title}</div>
                <div className="pf-mono text-[10.5px]" style={{ color: "var(--pf-muted)" }}>
                  {r.url}
                </div>
              </div>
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
                      idx === i ? { ...item, status: nextStatus } : item,
                    ),
                  }));
                }}
                className="flex-none cursor-pointer rounded-lg px-2 py-1 text-[11px] font-bold"
                style={{ backgroundColor: "var(--pf-card)" }}
              >
                {r.status}
              </button>
            </div>
          ))}

          {/* Lucian #449 Rolling Pagination */}
          <div className="mt-1 flex justify-center">
            <nav
              aria-label="Phân trang"
              className="inline-flex items-center gap-1 rounded-xl p-1"
              style={{ backgroundColor: "var(--pf-sidebar)", border: "1px solid var(--pf-border)" }}
            >
              <button
                type="button"
                disabled={notesPage === 1}
                onClick={() => setNotesPage((p) => Math.max(1, p - 1))}
                className="h-7 w-7 cursor-pointer rounded-lg text-xs font-bold disabled:opacity-30"
              >
                ‹
              </button>
              {[1, 2, 3, 4, 5].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setNotesPage(p)}
                  className="pf-mono h-7 w-7 cursor-pointer rounded-lg text-xs font-bold"
                  style={
                    notesPage === p
                      ? { backgroundColor: "var(--pf-accent)", color: "var(--pf-accent-fg)" }
                      : { color: "var(--pf-muted)" }
                  }
                >
                  {p}
                </button>
              ))}
              <button
                type="button"
                disabled={notesPage === 5}
                onClick={() => setNotesPage((p) => Math.min(5, p + 1))}
                className="h-7 w-7 cursor-pointer rounded-lg text-xs font-bold disabled:opacity-30"
              >
                ›
              </button>
            </nav>
          </div>
        </div>
      </div>

      {/* Lightbox xem truoc tep/anh AT1 */}
      {lightbox && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setLightbox(null)}
        >
          <div
            className="flex w-[560px] max-w-[95vw] flex-col gap-3 rounded-2xl p-4 shadow-2xl"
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
