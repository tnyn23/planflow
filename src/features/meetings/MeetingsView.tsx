// Trang Hop & Boc bang (M6) theo bo cuc Option 3: Phong thu moi (Hero Recorder) <-> Kho bien ban (Ghi chu gon & Word .docx)
import { listen } from "@tauri-apps/api/event";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  AugmentAiLogo,
  DiscordLogo,
  GoogleMeetLogo,
  MediaFolderLogo,
  MicColorIcon,
  MicrosoftEdgeLogo,
  MicrosoftWordLogo,
  VideoColorIcon,
  ZoomLogo,
} from "../../components/icons/BrandIcons";
import {
  CheckCircle,
  ClockCircle,
  Download,
  Microphone3,
  Restart,
  TrashBinTrash,
  Upload,
} from "../../components/icons/SolarIcons";
import {
  CapturableScreenDto,
  CapturableWindowDto,
  ExtensionInfoDto,
  formatApiError,
  ipc,
  isTauriRuntime,
  MeetingRecordDto,
  MeetingRecordingStatusDto,
} from "../../lib/ipc";
import {
  buildMeetingNoteHtml,
  buildMeetingNotePlain,
  detectMeetingSourceKind,
  formatMeetingClock,
  formatMeetingDurationVi,
  MeetingIconKind,
  parseTimestampToSecs,
} from "../../lib/meetings";
import { usePlanFlowStore } from "../../store/usePlanFlowStore";

// Chong xu ly trung su kien upload khi React StrictMode mount/unmount 2 lan
const handledTabUploads = new Set<string>();

type SpaceMode = "studio" | "library";
type SourceMode = "tab" | "app" | "screen" | "file";
type RecMode = "audio" | "video";
type OutputTab = "note" | "docx";

const INDUSTRY_SUGGESTIONS = [
  "CNTT / Họp đồ án",
  "Kinh doanh / Marketing",
  "Họp nhóm dự án",
  "Học tập / Bài giảng",
];

const AUTO_STOP_OPTIONS = [
  { label: "Im lặng 5 phút", autoStopMins: 0, silenceStopMins: 5 },
  { label: "Tự dừng 60 phút", autoStopMins: 60, silenceStopMins: 0 },
  { label: "Tự dừng 90 phút", autoStopMins: 90, silenceStopMins: 0 },
  { label: "Tự dừng 120 phút", autoStopMins: 120, silenceStopMins: 0 },
  { label: "Không giới hạn", autoStopMins: 0, silenceStopMins: 0 },
];

const EMPTY_STATUS: MeetingRecordingStatusDto = {
  active: false,
  source_kind: "",
  title: "",
  mode: "audio",
  elapsed_secs: 0,
  audio_level: 0,
  extension_connected: false,
  extension_recording: false,
  extension_tab_title: "",
  extension_elapsed_secs: 0,
  auto_stop_reason: null,
  last_saved_path: null,
};

function SourceBrandIcon({ kind, size = 18 }: { kind: MeetingIconKind; size?: number }) {
  if (kind === "meet") return <GoogleMeetLogo size={size} />;
  if (kind === "zoom") return <ZoomLogo size={size} />;
  if (kind === "discord") return <DiscordLogo size={size} />;
  if (kind === "edge") return <MicrosoftEdgeLogo size={size} />;
  return <MediaFolderLogo size={size} />;
}

interface ExtensionInstallGuideProps {
  connected: boolean;
  extInfo: ExtensionInfoDto | null;
  onOpenFolder: () => void;
  onCheckConnection: () => void;
  onCopy: (text: string, label: string) => void;
}

// Huong dan cai Extension 4 buoc de hieu danh cho nguoi khong ranh cong nghe
function ExtensionInstallGuide({
  connected,
  extInfo,
  onOpenFolder,
  onCheckConnection,
  onCopy,
}: ExtensionInstallGuideProps) {
  const [browser, setBrowser] = useState<"edge" | "chrome">("edge");
  const [expanded, setExpanded] = useState(!connected);

  useEffect(() => {
    if (connected) {
      setExpanded(false);
    }
  }, [connected]);

  const extUrl = browser === "edge" ? "edge://extensions" : "chrome://extensions";
  const folderPath = extInfo?.folder_path ?? "extensions\\planflow-tab-recorder";
  const devTogglePos = browser === "edge" ? "cột bên trái" : "góc trên cùng bên phải";
  const loadBtnName =
    browser === "edge"
      ? "Tải giải nén / Load unpacked"
      : "Tải tiện ích đã giải nén / Load unpacked";

  return (
    <div
      className="flex flex-col gap-3 rounded-xl p-3.5 text-left text-[12.5px]"
      style={{
        backgroundColor: connected
          ? "color-mix(in srgb, var(--pf-success) 9%, var(--pf-card))"
          : "color-mix(in srgb, var(--pf-accent) 8%, var(--pf-card))",
        border: `1.5px solid ${connected ? "var(--pf-success)" : "color-mix(in srgb, var(--pf-accent) 45%, var(--pf-border))"}`,
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
            style={{ backgroundColor: "var(--pf-card)", border: "1px solid var(--pf-border)" }}
          >
            <MicrosoftEdgeLogo size={18} />
          </span>
          <div className="min-w-0">
            <div className="font-bold">
              {connected
                ? "Đã cài & kết nối Extension PlanFlow 1-Tab!"
                : "Chưa phát hiện Extension — Cài 1 lần duy nhất (30 giây)"}
            </div>
            <div className="text-[11.5px]" style={{ color: "var(--pf-muted)" }}>
              {connected
                ? "Khi họp Meet/Teams, chỉ cần bấm biểu tượng PlanFlow ở góc trên phải trình duyệt."
                : "Chỉ cần khi bạn vừa họp Meet vừa mở nhạc YouTube trên cùng 1 trình duyệt."}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {!connected && (
            <button
              type="button"
              onClick={onCheckConnection}
              className="cursor-pointer rounded-lg px-2.5 py-1.5 text-[11.5px] font-bold"
              style={{
                backgroundColor: "var(--pf-card)",
                border: "1px solid var(--pf-border)",
              }}
            >
              Kiểm tra kết nối
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="cursor-pointer rounded-lg px-2.5 py-1.5 text-[11.5px] font-bold"
            style={{
              backgroundColor: connected ? "var(--pf-card)" : "var(--pf-accent)",
              color: connected ? "var(--pf-text)" : "#fff",
              border: connected ? "1px solid var(--pf-border)" : "none",
            }}
          >
            {expanded ? "Thu gọn" : connected ? "Xem lại hướng dẫn cài" : "Xem hướng dẫn"}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="flex flex-col gap-3 border-t pt-3" style={{ borderColor: "var(--pf-border)" }}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11.5px] font-semibold" style={{ color: "var(--pf-muted)" }}>
              Bạn đang dùng trình duyệt nào?
            </span>
            <button
              type="button"
              onClick={() => setBrowser("edge")}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11.5px] font-bold"
              style={{
                backgroundColor: browser === "edge" ? "var(--pf-card)" : "transparent",
                border: `1.5px solid ${browser === "edge" ? "var(--pf-accent)" : "var(--pf-border)"}`,
              }}
            >
              <MicrosoftEdgeLogo size={14} /> Microsoft Edge
            </button>
            <button
              type="button"
              onClick={() => setBrowser("chrome")}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11.5px] font-bold"
              style={{
                backgroundColor: browser === "chrome" ? "var(--pf-card)" : "transparent",
                border: `1.5px solid ${browser === "chrome" ? "var(--pf-accent)" : "var(--pf-border)"}`,
              }}
            >
              <GoogleMeetLogo size={14} /> Google Chrome
            </button>
          </div>

          <div className="flex flex-col gap-2">
            <div
              className="flex gap-2.5 rounded-xl p-2.5"
              style={{ backgroundColor: "var(--pf-card)", border: "1px solid var(--pf-border)" }}
            >
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-bold text-white"
                style={{ backgroundColor: "var(--pf-accent)" }}
              >
                1
              </span>
              <div className="min-w-0 flex-1">
                <div className="font-bold">Lấy thư mục tiện ích</div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <code
                    className="pf-mono max-w-full truncate rounded px-2 py-1 text-[11px]"
                    style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
                  >
                    {folderPath}
                  </code>
                  <button
                    type="button"
                    onClick={onOpenFolder}
                    className="cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold text-white"
                    style={{ backgroundColor: "var(--pf-accent)" }}
                  >
                    Mở thư mục
                  </button>
                  <button
                    type="button"
                    onClick={() => onCopy(folderPath, "đường dẫn thư mục")}
                    className="cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold"
                    style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
                  >
                    Sao chép đường dẫn
                  </button>
                </div>
              </div>
            </div>

            <div
              className="flex gap-2.5 rounded-xl p-2.5"
              style={{ backgroundColor: "var(--pf-card)", border: "1px solid var(--pf-border)" }}
            >
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-bold text-white"
                style={{ backgroundColor: "var(--pf-accent)" }}
              >
                2
              </span>
              <div className="min-w-0 flex-1">
                <div className="font-bold">Mở trang Quản lý tiện ích</div>
                <div className="mt-0.5 text-[11.5px]" style={{ color: "var(--pf-muted)" }}>
                  Bấm nút <b>Sao chép</b> bên dưới, dán vào thanh địa chỉ (chỗ gõ tên web) của{" "}
                  {browser === "edge" ? "Microsoft Edge" : "Google Chrome"} rồi nhấn phím <b>Enter</b>.
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <code
                    className="pf-mono rounded px-2 py-1 text-[11.5px] font-bold"
                    style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
                  >
                    {extUrl}
                  </code>
                  <button
                    type="button"
                    onClick={() => onCopy(extUrl, extUrl)}
                    className="cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold"
                    style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
                  >
                    Sao chép {extUrl}
                  </button>
                </div>
              </div>
            </div>

            <div
              className="flex gap-2.5 rounded-xl p-2.5"
              style={{ backgroundColor: "var(--pf-card)", border: "1px solid var(--pf-border)" }}
            >
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-bold text-white"
                style={{ backgroundColor: "var(--pf-accent)" }}
              >
                3
              </span>
              <div className="flex-1">
                <div className="font-bold">Bật công tắc &ldquo;Chế độ nhà phát triển&rdquo;</div>
                <div className="mt-0.5 text-[11.5px]" style={{ color: "var(--pf-muted)" }}>
                  Nhìn sang <b>{devTogglePos}</b>, gạt bật công tắc{" "}
                  <b>Chế độ nhà phát triển / Developer mode</b>.
                </div>
              </div>
            </div>

            <div
              className="flex gap-2.5 rounded-xl p-2.5"
              style={{ backgroundColor: "var(--pf-card)", border: "1px solid var(--pf-border)" }}
            >
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-bold text-white"
                style={{ backgroundColor: "var(--pf-accent)" }}
              >
                4
              </span>
              <div className="flex-1">
                <div className="font-bold">Chọn thư mục &amp; ghim nút lên thanh công cụ</div>
                <div className="mt-0.5 text-[11.5px] leading-relaxed" style={{ color: "var(--pf-muted)" }}>
                  Bấm nút <b>{loadBtnName}</b> → dán đường dẫn ở Bước 1 → chọn thư mục{" "}
                  <b>planflow-tab-recorder</b> → bấm <b>Select Folder</b>. Sau đó bấm biểu tượng{" "}
                  <b>mảnh ghép (Extensions)</b> ở góc trên phải trình duyệt và bấm <b>Ghim (Pin)</b>{" "}
                  cạnh <b>PlanFlow 1-Tab</b>.
                </div>
              </div>
            </div>
          </div>

          <details className="rounded-xl px-3 py-2 text-[11.5px]" style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}>
            <summary className="cursor-pointer font-bold">Gặp khó khăn? Xem cách xử lý nhanh</summary>
            <ul className="mt-1.5 flex list-disc flex-col gap-1 pl-4 leading-relaxed" style={{ color: "var(--pf-muted)" }}>
              <li>
                <b>Hiện &ldquo;Chưa mở app&rdquo;:</b> giữ ứng dụng PlanFlow Desktop đang mở, chờ 2 giây rồi bấm lại nút <b>Kiểm tra kết nối</b>.
              </li>
              <li>
                <b>Nút ghi bị mờ trên trang cài đặt:</b> trình duyệt không cho ghi trang <code>edge://</code> hoặc <code>chrome://</code>. Hãy chuyển sang tab Google Meet / YouTube rồi bấm lại icon PlanFlow.
              </li>
              <li>
                <b>Tab đang im lặng:</b> kiểm tra biểu tượng loa trên tab có bị tắt tiếng (Mute) hay không; thanh âm thanh chỉ chuyển xanh khi tab thật sự phát tiếng.
              </li>
            </ul>
          </details>
        </div>
      )}
    </div>
  );
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const raw = typeof reader.result === "string" ? reader.result : "";
      const comma = raw.indexOf(",");
      resolve(comma >= 0 ? raw.slice(comma + 1) : raw);
    };
    reader.onerror = () => reject(new Error("Không đọc được tệp đã chọn."));
    reader.readAsDataURL(file);
  });
}

export function MeetingsView() {
  const { pushToast, quickCapture, mutateExtras, setActiveNoteId, setActiveTab } =
    usePlanFlowStore();

  const [space, setSpace] = useState<SpaceMode>("studio");
  const [recMode, setRecMode] = useState<RecMode>("audio");
  const [includeMic, setIncludeMic] = useState(false);
  const [autoStopIdx, setAutoStopIdx] = useState(2);

  const toggleIncludeMic = useCallback(() => {
    setIncludeMic((prev) => {
      const next = !prev;
      if (isTauriRuntime()) {
        void ipc.meetingSetIncludeMic(next).catch(() => {});
      }
      return next;
    });
  }, []);

  // Ngu canh AI: chi 2 truong tuy chon (de trong -> AI tu dong phan loai)
  const [industry, setIndustry] = useState("");
  const [customPrompt, setCustomPrompt] = useState("");

  const [windows, setWindows] = useState<CapturableWindowDto[]>([]);
  const [selectedPid, setSelectedPid] = useState<number>(0);
  const [screens, setScreens] = useState<CapturableScreenDto[]>([]);
  const [selectedScreenIdx, setSelectedScreenIdx] = useState<number>(0);
  const [loadingScreens, setLoadingScreens] = useState(false);
  const [includeSystemAudio, setIncludeSystemAudio] = useState(true);
  const [status, setStatus] = useState<MeetingRecordingStatusDto>(EMPTY_STATUS);
  const [records, setRecords] = useState<MeetingRecordDto[]>([]);
  const [selectedRecordId, setSelectedRecordId] = useState<string>("");
  const [outTab, setOutTab] = useState<OutputTab>("note");
  const [processingMsg, setProcessingMsg] = useState<string | null>(null);
  const [draggingFile, setDraggingFile] = useState(false);
  const [addedKeys, setAddedKeys] = useState<Record<string, boolean>>({});
  const [lastExportPath, setLastExportPath] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerTab, setPickerTab] = useState<SourceMode>("app");
  const [meetingTitleInput, setMeetingTitleInput] = useState("");
  const customAppTitleRef = useRef("");
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [extInfo, setExtInfo] = useState<ExtensionInfoDto | null>(null);
  const [silentSecs, setSilentSecs] = useState(0);
  const mediaRef = useRef<HTMLVideoElement | HTMLAudioElement | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const industryRef = useRef(industry);
  const promptRef = useRef(customPrompt);
  industryRef.current = industry;
  promptRef.current = customPrompt;

  const refreshRecords = useCallback(async () => {
    if (!isTauriRuntime()) return;
    try {
      const list = await ipc.meetingListRecords();
      setRecords(list);
      setSelectedRecordId((prev) =>
        list.some((r) => r.id === prev) ? prev : (list[0]?.id ?? ""),
      );
    } catch (err) {
      pushToast(formatApiError(err));
    }
  }, [pushToast]);

  const refreshWindows = useCallback(async () => {
    if (!isTauriRuntime()) return;
    try {
      const list = await ipc.meetingListWindows();
      setWindows(list);
      setSelectedPid((prev) => (list.some((w) => w.pid === prev) ? prev : (list[0]?.pid ?? 0)));
    } catch (err) {
      pushToast(formatApiError(err));
    }
  }, [pushToast]);

  const refreshScreens = useCallback(async () => {
    if (!isTauriRuntime()) return;
    setLoadingScreens(true);
    try {
      const list = await ipc.meetingListScreens();
      setScreens(list);
      setSelectedScreenIdx((prev) =>
        list.some((s) => s.index === prev) ? prev : (list[0]?.index ?? 0),
      );
    } catch (err) {
      pushToast(formatApiError(err));
    } finally {
      setLoadingScreens(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void refreshRecords();
    void refreshWindows();
    void refreshScreens();
    if (isTauriRuntime()) {
      void ipc
        .meetingGetExtensionInfo()
        .then((info) => setExtInfo(info))
        .catch(() => setExtInfo(null));
    }
  }, [refreshRecords, refreshWindows, refreshScreens]);

  // Cap nhat trang thai ghi am + extension moi giay
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let alive = true;
    const poll = async () => {
      try {
        const st = await ipc.meetingGetStatus();
        if (alive) setStatus(st);
      } catch {
        // Bo qua loi polling tam thoi
      }
    };
    void poll();
    const t = window.setInterval(() => {
      void poll();
    }, 1000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, []);

  // Tu dong boc bang khi trinh duyet / Extension 1-tab gui ban ghi ve PlanFlow (chong double do StrictMode)
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let disposed = false;
    let unlisten: (() => void) | null = null;
    void listen<{
      file_path: string;
      title: string;
      mode: string;
      duration_secs: number;
    }>("planflow:meeting-tab-uploaded", async (ev) => {
      const payload = ev.payload;
      if (!payload.file_path || handledTabUploads.has(payload.file_path)) return;
      handledTabUploads.add(payload.file_path);
      setProcessingMsg("Đang nén âm thanh 1-Tab & bóc băng qua Gemini AI...");
      try {
        const rec = await ipc.meetingProcessRecording({
          file_path: payload.file_path,
          title: payload.title || "Cuộc họp 1-Tab",
          mode: payload.mode === "video" ? "video" : "audio",
          source_kind: "tab",
          source_label: "1 Tab trình duyệt (Cách ly)",
          industry_context: industryRef.current,
          custom_instructions: promptRef.current,
          duration_secs: payload.duration_secs,
        });
        setRecords((prev) => [rec, ...prev.filter((r) => r.id !== rec.id && r.media_path !== rec.media_path)]);
        setSelectedRecordId(rec.id);
        setSpace("library");
        setOutTab("note");
        pushToast("Đã bóc băng xong bản ghi 1-Tab!");
      } catch (err) {
        const msg = formatApiError(err);
        if (!msg.includes("MEETING_ALREADY_PROCESSING")) {
          handledTabUploads.delete(payload.file_path);
          pushToast(msg);
        }
      } finally {
        setProcessingMsg(null);
      }
    }).then((fn) => {
      if (disposed) {
        fn();
      } else {
        unlisten = fn;
      }
    });
    return () => {
      disposed = true;
      if (unlisten) unlisten();
    };
  }, [pushToast]);

  const handleToggleAppRecord = async () => {
    if (!isTauriRuntime()) {
      pushToast("Ghi âm theo ứng dụng chỉ hoạt động trên PlanFlow Desktop (Windows).");
      return;
    }
    if (status.active) {
      setProcessingMsg("Đang hoàn tất tệp ghi & bóc băng qua Gemini AI...");
      try {
        const stopped = await ipc.meetingStopAppRecording();
        const isScreen = stopped.source_kind === "screen";
        const win = windows.find((w) => w.pid === selectedPid);
        const label = isScreen
          ? "Toàn màn hình (Windows)"
          : win
            ? `${win.process_name} (WASAPI cách ly)`
            : "Ứng dụng Windows (WASAPI)";
        const rec = await ipc.meetingProcessRecording({
          file_path: stopped.file_path,
          title:
            customAppTitleRef.current ||
            stopped.title ||
            (isScreen ? "Quay toàn màn hình" : win?.title || "Cuộc họp Windows"),
          mode: stopped.mode === "video" ? "video" : "audio",
          source_kind: isScreen ? "screen" : "app",
          source_label: label,
          industry_context: industry,
          custom_instructions: customPrompt,
          duration_secs: stopped.duration_secs,
        });
        setRecords((prev) => [rec, ...prev.filter((r) => r.id !== rec.id)]);
        setSelectedRecordId(rec.id);
        setSpace("library");
        setOutTab("note");
        pushToast(
          stopped.auto_stop_reason
            ? `Đã tự dừng & bóc băng xong (${stopped.auto_stop_reason})`
            : "Đã dừng ghi & tạo xong biên bản!",
        );
      } catch (err) {
        pushToast(formatApiError(err));
      } finally {
        setProcessingMsg(null);
      }
      return;
    }

    if (status.extension_recording) {
      try {
        await ipc.meetingStopTabRecording();
        pushToast("Đã gửi lệnh dừng tới tab đang ghi — đang chờ nhận file...");
      } catch (err) {
        pushToast(formatApiError(err));
      }
      return;
    }

    // Luon mo hop chon nguon duy nhat (Cua so ung dung | 1 Tab Extension | Tep co san)
    void refreshWindows();
    setPickerOpen(true);
  };

  const handleImportFile = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    if (!isTauriRuntime()) {
      pushToast("Vui lòng chạy trong PlanFlow Desktop để xử lý file qua ffmpeg & Gemini.");
      return;
    }
    setProcessingMsg(`Đang nén "${file.name}" & bóc băng qua Gemini AI...`);
    try {
      const base64Data = await readFileAsBase64(file);
      const isVideo = /\.(mp4|webm|mkv|mov)$/i.test(file.name);
      const rec = await ipc.meetingProcessRecording({
        base64_data: base64Data,
        file_name: file.name,
        title: file.name.replace(/\.[^.]+$/, ""),
        mode: isVideo ? "video" : "audio",
        source_kind: "file",
        source_label: `Tệp nhập: ${file.name}`,
        industry_context: industry,
        custom_instructions: customPrompt,
      });
      setRecords((prev) => [rec, ...prev.filter((r) => r.id !== rec.id)]);
      setSelectedRecordId(rec.id);
      setSpace("library");
      setOutTab("note");
      pushToast("Đã bóc băng & tạo biên bản xong!");
    } catch (err) {
      pushToast(formatApiError(err));
    } finally {
      setProcessingMsg(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleOpenExtensionFolder = async () => {
    try {
      const p = await ipc.meetingOpenExtensionFolder();
      pushToast(`Đã mở thư mục Extension: ${p}`);
    } catch (err) {
      pushToast(formatApiError(err));
    }
  };

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      pushToast(`Đã sao chép ${label}!`);
    } catch {
      pushToast("Không sao chép được — hãy bôi đen và nhấn Ctrl+C.");
    }
  };

  const handleCheckExtensionConnection = async () => {
    if (!isTauriRuntime()) return;
    try {
      const st = await ipc.meetingGetStatus();
      setStatus(st);
      pushToast(
        st.extension_connected
          ? "Đã kết nối thành công với Extension PlanFlow 1-Tab!"
          : "Chưa thấy tín hiệu từ Extension. Hãy cài theo 4 bước bên dưới rồi mở popup Extension 1 lần.",
      );
    } catch (err) {
      pushToast(formatApiError(err));
    }
  };

  const handleReprocessRecord = async (rec: MeetingRecordDto) => {
    if (!isTauriRuntime()) return;
    setProcessingMsg(`Đang bóc băng lại "${rec.title}" bằng Gemini AI...`);
    try {
      const updated = await ipc.meetingReprocessRecord({
        id: rec.id,
        industryContext: industry.trim() || rec.industry_input,
        customInstructions: customPrompt.trim() || rec.custom_instructions,
      });
      setRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      pushToast(
        updated.transcript.length > 0
          ? `Đã bóc băng lại xong (${updated.transcript.length} đoạn)!`
          : "Gemini AI đã kiểm tra xong — chưa phát hiện lời nói rõ trong bản ghi này.",
      );
    } catch (err) {
      pushToast(formatApiError(err));
    } finally {
      setProcessingMsg(null);
    }
  };

  const handleSaveAsNote = (rec: MeetingRecordDto) => {
    const noteId = `meeting-${rec.id}`;
    const html = buildMeetingNoteHtml(rec);
    const body = buildMeetingNotePlain(rec);
    mutateExtras(
      (prev) => {
        const filtered = prev.notes.filter((n) => n.id !== noteId);
        return {
          ...prev,
          notes: [
            {
              id: noteId,
              paper: "lavender",
              title: `Biên bản: ${rec.title}`,
              path: ["Họp & Bóc băng"],
              body,
              html,
              attachments: [],
              date: rec.created_at_iso,
              kind: "meeting",
            },
            ...filtered,
          ],
        };
      },
      "Đã lưu biên bản gọn vào mục Ghi chú",
    );
    setActiveNoteId(noteId);
    setActiveTab("notes");
  };

  const handleExportDocx = async (rec: MeetingRecordDto) => {
    if (!isTauriRuntime()) {
      pushToast("Xuất Word .docx chỉ hoạt động trên PlanFlow Desktop.");
      return;
    }
    try {
      const res = await ipc.meetingExportDocx(rec);
      setLastExportPath(res.output_path);
      pushToast(`Đã xuất file Word: ${res.output_name}`);
    } catch (err) {
      pushToast(formatApiError(err));
    }
  };

  const handleDeleteRecord = async (id: string) => {
    try {
      await ipc.meetingDeleteRecord(id);
      setRecords((prev) => {
        const next = prev.filter((r) => r.id !== id);
        if (selectedRecordId === id) setSelectedRecordId(next[0]?.id ?? "");
        return next;
      });
      pushToast("Đã xóa biên bản họp.");
    } catch (err) {
      pushToast(formatApiError(err));
    }
  };

  const handleAddActionTask = async (recId: string, idx: number, title: string, priority: string) => {
    const key = `${recId}:${idx}`;
    if (addedKeys[key]) return;
    await quickCapture(`[${priority}] ${title}`);
    setAddedKeys((prev) => ({ ...prev, [key]: true }));
  };

  const selectedRecord = records.find((r) => r.id === selectedRecordId) ?? records[0] ?? null;

  // Nap URL stream video/audio local (co token + HTTP Range 206 de tua muot)
  useEffect(() => {
    setEditingTitle(false);
    const mp = selectedRecord?.media_path;
    if (!mp || !isTauriRuntime()) {
      setMediaUrl(null);
      return;
    }
    let alive = true;
    void ipc
      .meetingGetMediaUrl(mp)
      .then((url) => {
        if (alive) setMediaUrl(url);
      })
      .catch(() => {
        if (alive) setMediaUrl(null);
      });
    return () => {
      alive = false;
    };
  }, [selectedRecord?.id, selectedRecord?.media_path]);

  const handleRenameSubmit = async () => {
    if (!selectedRecord) return;
    const trimmed = titleDraft.trim();
    if (!trimmed || trimmed === selectedRecord.title) {
      setEditingTitle(false);
      return;
    }
    try {
      const updated = await ipc.meetingRenameRecord(selectedRecord.id, trimmed);
      setRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setEditingTitle(false);
      pushToast("Đã đổi tên cuộc họp.");
    } catch (err) {
      pushToast(formatApiError(err));
    }
  };

  const seekMediaToTimestamp = (ts: string) => {
    const el = mediaRef.current;
    if (!el) return;
    el.currentTime = parseTimestampToSecs(ts);
    void el.play().catch(() => {});
  };

  const isVideoMedia = Boolean(
    selectedRecord &&
      (selectedRecord.mode === "video" ||
        /\.(mp4|mkv|mov)$/i.test(selectedRecord.media_path ?? "")),
  );
  const isRecordingLive = status.active || status.extension_recording;
  const liveClock = status.active ? status.elapsed_secs : status.extension_elapsed_secs;
  // Chi dung muc am luong THAT tu WASAPI hoac AnalyserNode cua Extension
  const liveLevel = isRecordingLive ? status.audio_level : 0;

  useEffect(() => {
    if (!isRecordingLive || liveLevel >= 2) {
      setSilentSecs(0);
      return;
    }
    const timer = window.setInterval(() => {
      setSilentSecs((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isRecordingLive, liveLevel]);

  return (
    <div className="flex flex-col gap-4 pb-10">
      {/* Thanh chuyen 2 khong gian (Option 3) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex items-center gap-1 rounded-xl p-1"
          style={{ backgroundColor: "var(--pf-sidebar)", border: "1px solid var(--pf-border)" }}
        >
          <button
            type="button"
            onClick={() => setSpace("studio")}
            className="flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-[13px] font-bold transition-all"
            style={{
              backgroundColor: space === "studio" ? "var(--pf-card)" : "transparent",
              color: space === "studio" ? "var(--pf-text)" : "var(--pf-muted)",
              boxShadow: space === "studio" ? "0 2px 8px rgba(0,0,0,0.08)" : "none",
            }}
          >
            <MicColorIcon size={16} />
            Phòng thu mới
          </button>
          <button
            type="button"
            onClick={() => setSpace("library")}
            className="flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-[13px] font-bold transition-all"
            style={{
              backgroundColor: space === "library" ? "var(--pf-card)" : "transparent",
              color: space === "library" ? "var(--pf-text)" : "var(--pf-muted)",
              boxShadow: space === "library" ? "0 2px 8px rgba(0,0,0,0.08)" : "none",
            }}
          >
            <MicrosoftWordLogo size={15} />
            Kho biên bản ({records.length})
          </button>
        </div>

        <div
          className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[12px] font-semibold"
          style={{
            backgroundColor: industry.trim()
              ? "color-mix(in srgb, var(--pf-success) 13%, var(--pf-card))"
              : "color-mix(in srgb, var(--pf-purple) 12%, var(--pf-card))",
            color: industry.trim() ? "var(--pf-success)" : "var(--pf-purple)",
          }}
        >
          <AugmentAiLogo size={14} />
          {industry.trim() ? `Ngữ cảnh: ${industry.trim()}` : "AI tự động phân loại"}
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".mp3,.wav,.m4a,.mp4,.webm,.mkv,.ogg,.aac,.flac"
        className="hidden"
        onChange={(e) => void handleImportFile(e.target.files)}
      />

      {processingMsg && (
        <div
          className="flex items-center justify-center gap-2.5 rounded-xl px-4 py-3 text-[13px] font-semibold"
          style={{
            backgroundColor: "color-mix(in srgb, var(--pf-purple) 12%, var(--pf-card))",
            border: "1.5px solid color-mix(in srgb, var(--pf-purple) 35%, var(--pf-border))",
            color: "var(--pf-purple)",
          }}
        >
          <AugmentAiLogo size={16} className="animate-pulse" />
          <span>{processingMsg}</span>
        </div>
      )}

      {space === "studio" ? (
        <div className="mx-auto flex w-full max-w-[680px] flex-col gap-4">
          {/* The Hero Recorder */}
          <section
            className="rounded-[20px] p-6 text-center transition-all"
            style={{
              background: isRecordingLive
                ? "linear-gradient(135deg, var(--pf-card) 0%, color-mix(in srgb, var(--pf-danger) 14%, transparent) 100%)"
                : "linear-gradient(135deg, var(--pf-card) 0%, var(--pf-accent-soft) 100%)",
              border: `1.5px solid ${isRecordingLive ? "var(--pf-danger)" : "color-mix(in srgb, var(--pf-accent) 34%, var(--pf-border))"}`,
              boxShadow: "var(--pf-card-shadow)",
            }}
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!isRecordingLive) {
                    void refreshWindows();
                    setPickerOpen(true);
                  }
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold transition-opacity hover:opacity-85"
                style={{
                  backgroundColor: isRecordingLive
                    ? "color-mix(in srgb, var(--pf-danger) 15%, var(--pf-card))"
                    : status.extension_connected
                      ? "color-mix(in srgb, var(--pf-success) 13%, var(--pf-card))"
                      : "var(--pf-bg)",
                  color: isRecordingLive
                    ? "var(--pf-danger)"
                    : status.extension_connected
                      ? "var(--pf-success)"
                      : "var(--pf-muted)",
                  border: `1px solid ${isRecordingLive ? "var(--pf-danger)" : status.extension_connected ? "transparent" : "var(--pf-border)"}`,
                }}
              >
                {status.extension_recording || status.extension_connected ? (
                  <MicrosoftEdgeLogo size={14} />
                ) : (
                  <ZoomLogo size={14} />
                )}
                {status.extension_recording
                  ? `Đang ghi Tab: ${status.extension_tab_title || "Meet"}`
                  : status.active
                    ? `Đang ghi App: ${status.title}`
                    : status.extension_connected
                      ? "Extension 1-Tab: Đã nối"
                      : "Chọn nguồn để bắt đầu ghi"}
              </button>
              <span
                className="rounded-full px-3 py-1 text-[12px] font-semibold"
                style={{
                  backgroundColor: "color-mix(in srgb, var(--pf-purple) 12%, var(--pf-card))",
                  color: "var(--pf-purple)",
                }}
              >
                {recMode === "audio" ? "MP3 nhẹ" : "MP4 Video"}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void handleToggleAppRecord()}
              disabled={Boolean(processingMsg)}
              aria-label={isRecordingLive ? "Dừng ghi và bóc băng" : "Bắt đầu ghi"}
              className="mx-auto my-2 flex h-[76px] w-[76px] cursor-pointer items-center justify-center rounded-full text-white transition-transform hover:scale-105 active:scale-95 disabled:opacity-50"
              style={{
                backgroundColor: isRecordingLive ? "var(--pf-danger)" : "var(--pf-accent)",
                boxShadow: isRecordingLive
                  ? "0 0 0 11px color-mix(in srgb, var(--pf-danger) 20%, transparent), 0 8px 22px rgba(217,74,85,0.35)"
                  : "0 0 0 9px var(--pf-accent-soft), 0 8px 22px rgba(201,100,66,0.32)",
              }}
            >
              {isRecordingLive ? (
                <span className="h-5 w-5 rounded-[4px] bg-white" />
              ) : (
                <span className="h-3.5 w-3.5 rounded-full bg-white" />
              )}
            </button>

            <div className="pf-mono mt-2 text-[28px] font-bold tracking-tight">
              {formatMeetingClock(liveClock)}
            </div>
            <p className="mt-0.5 text-[12.5px]" style={{ color: "var(--pf-muted)" }}>
              {isRecordingLive
                ? "Bấm nút vuông đỏ để dừng và tự động bóc băng qua Gemini AI"
                : "Bấm nút tròn cam để chọn Cửa sổ ứng dụng, 1 Tab (Extension) hoặc Tệp có sẵn"}
            </p>

            {/* Song am phan hoi trung thuc theo muc am luong THAT (0 = dung phang) */}
            <div className="mt-4 flex h-7 items-center justify-center gap-1">
              {Array.from({ length: 28 }).map((_, i) => {
                const wave =
                  isRecordingLive && liveLevel > 0
                    ? 6 + Math.round((liveLevel / 100) * 20 * (0.4 + 0.6 * Math.abs(Math.sin(i * 0.7 + liveClock))))
                    : 6;
                return (
                  <span
                    key={i}
                    className="w-[4px] rounded-full transition-all duration-150"
                    style={{
                      height: `${Math.min(26, wave)}px`,
                      backgroundColor:
                        isRecordingLive && liveLevel >= 2
                          ? "var(--pf-success)"
                          : isRecordingLive && silentSecs >= 4
                            ? "var(--pf-accent)"
                            : "var(--pf-border)",
                    }}
                  />
                );
              })}
            </div>

            {isRecordingLive && (
              <div
                className="mx-auto mt-2.5 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold"
                style={{
                  backgroundColor:
                    liveLevel >= 2
                      ? "color-mix(in srgb, var(--pf-success) 14%, var(--pf-card))"
                      : silentSecs >= 4
                        ? "color-mix(in srgb, var(--pf-accent) 16%, var(--pf-card))"
                        : "var(--pf-bg)",
                  color:
                    liveLevel >= 2
                      ? "var(--pf-success)"
                      : silentSecs >= 4
                        ? "var(--pf-accent)"
                        : "var(--pf-muted)",
                }}
              >
                {liveLevel >= 2
                  ? `Đang thu âm thanh thật (${liveLevel}%)`
                  : silentSecs >= 4
                    ? "Chưa thấy âm thanh từ nguồn này — hãy kiểm tra cửa sổ/tab đang phát tiếng hoặc bật Mic"
                    : "Đang chờ tín hiệu âm thanh..."}
              </div>
            )}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2 border-t pt-3.5" style={{ borderColor: "var(--pf-rule)" }}>
              <button
                type="button"
                onClick={() => setRecMode("audio")}
                className="flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold"
                style={{
                  backgroundColor: recMode === "audio" ? "var(--pf-accent-soft)" : "var(--pf-bg)",
                  border: `1.5px solid ${recMode === "audio" ? "var(--pf-accent)" : "var(--pf-border)"}`,
                }}
              >
                <MicColorIcon size={14} /> MP3 nhẹ
              </button>
              <button
                type="button"
                onClick={() => setRecMode("video")}
                className="flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold"
                style={{
                  backgroundColor: recMode === "video" ? "var(--pf-accent-soft)" : "var(--pf-bg)",
                  border: `1.5px solid ${recMode === "video" ? "var(--pf-accent)" : "var(--pf-border)"}`,
                }}
              >
                <VideoColorIcon size={14} /> MP4 Video
              </button>
              <button
                type="button"
                role="switch"
                aria-checked={includeMic}
                onClick={toggleIncludeMic}
                title="Tắt khi đi ra ngoài để tránh dính tiếng ồn phòng"
                className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold"
                style={{
                  backgroundColor: includeMic ? "color-mix(in srgb, var(--pf-success) 10%, var(--pf-card))" : "var(--pf-bg)",
                  border: `1.5px solid ${includeMic ? "var(--pf-success)" : "var(--pf-border)"}`,
                }}
              >
                <Microphone3 weight="BoldDuotone" size={14} color="currentColor" />
                <span>Thu kèm Mic</span>
                <span
                  className="relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors duration-200"
                  style={{ backgroundColor: includeMic ? "var(--pf-success)" : "var(--pf-border)" }}
                >
                  <span
                    className={`inline-block h-3 w-3 rounded-full bg-white shadow-sm transition-transform duration-200 ${includeMic ? "translate-x-[14px]" : "translate-x-0.5"}`}
                  />
                </span>
              </button>
              <select
                value={autoStopIdx}
                onChange={(e) => setAutoStopIdx(Number(e.target.value))}
                className="rounded-lg px-2.5 py-1.5 text-[12px] font-semibold outline-none"
                style={{
                  backgroundColor: "var(--pf-bg)",
                  border: "1.5px solid var(--pf-border)",
                }}
              >
                {AUTO_STOP_OPTIONS.map((opt, idx) => (
                  <option key={opt.label} value={idx}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </section>

          {/* The Ngu canh AI: chi 2 truong tuy chon */}
          <section className="pf-card flex flex-col gap-2.5 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[13.5px] font-bold">
                <span
                  className="flex h-7 w-7 items-center justify-center rounded-lg"
                  style={{ backgroundColor: "color-mix(in srgb, var(--pf-purple) 14%, var(--pf-card))", color: "var(--pf-purple)" }}
                >
                  <AugmentAiLogo size={16} />
                </span>
                Ngữ cảnh AI (Tùy chọn)
              </div>
              <span
                className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                style={{
                  backgroundColor: industry.trim()
                    ? "color-mix(in srgb, var(--pf-success) 13%, var(--pf-card))"
                    : "color-mix(in srgb, var(--pf-purple) 12%, var(--pf-card))",
                  color: industry.trim() ? "var(--pf-success)" : "var(--pf-purple)",
                }}
              >
                {industry.trim() ? "Đã chỉ định ngành" : "Để trống → AI tự phân loại"}
              </span>
            </div>

            <input
              type="text"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              placeholder="Ngành nghề / loại cuộc họp (vd: CNTT / Họp đồ án)"
              className="rounded-xl px-3 py-2 text-[12.5px] outline-none"
              style={{
                backgroundColor: "var(--pf-bg)",
                border: "1.5px solid var(--pf-border)",
              }}
            />

            <div className="flex flex-wrap gap-1.5">
              {INDUSTRY_SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setIndustry(s)}
                  className="cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold"
                  style={{
                    backgroundColor:
                      industry === s
                        ? "color-mix(in srgb, var(--pf-purple) 15%, var(--pf-card))"
                        : "var(--pf-bg)",
                    border: `1px solid ${industry === s ? "var(--pf-purple)" : "var(--pf-border)"}`,
                    color: industry === s ? "var(--pf-purple)" : "var(--pf-muted)",
                  }}
                >
                  {s}
                </button>
              ))}
              {industry.trim() && (
                <button
                  type="button"
                  onClick={() => setIndustry("")}
                  className="cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold"
                  style={{
                    backgroundColor: "var(--pf-bg)",
                    border: "1px solid var(--pf-border)",
                    color: "var(--pf-muted)",
                  }}
                >
                  Xóa để AI tự nhận
                </button>
              )}
            </div>

            <textarea
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              placeholder="Chỉ dẫn riêng cho AI (tùy bạn nhập, vd: ghi kỹ yêu cầu sửa bài, con số, tên người nói và deadline...)"
              rows={2}
              className="resize-y rounded-xl px-3 py-2 text-[12.5px] leading-relaxed outline-none"
              style={{
                backgroundColor: "var(--pf-bg)",
                border: "1.5px solid var(--pf-border)",
              }}
            />
          </section>
        </div>
      ) : (
        /* Kho bien ban (2 cot can doi) */
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[290px_minmax(0,1fr)]">
          <aside className="pf-card flex flex-col gap-2.5 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <strong className="text-[13.5px]">Lịch sử ({records.length})</strong>
              <button
                type="button"
                onClick={() => setSpace("studio")}
                className="cursor-pointer rounded-lg px-2.5 py-1 text-[11.5px] font-bold text-white"
                style={{ backgroundColor: "var(--pf-accent)" }}
              >
                + Ghi mới
              </button>
            </div>

            {records.length === 0 ? (
              <div className="py-8 text-center text-[12.5px]" style={{ color: "var(--pf-muted)" }}>
                Chưa có biên bản họp nào. Chuyển sang <strong>Phòng thu mới</strong> để ghi hoặc thả file.
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {records.map((rec) => {
                  const active = rec.id === selectedRecord?.id;
                  const kind = detectMeetingSourceKind(rec.source_kind, rec.source_label);
                  return (
                    <div
                      key={rec.id}
                      onClick={() => setSelectedRecordId(rec.id)}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-xl p-2.5 transition-all"
                      style={{
                        backgroundColor: active ? "var(--pf-accent-soft)" : "var(--pf-bg)",
                        border: `1.5px solid ${active ? "var(--pf-accent)" : "var(--pf-border)"}`,
                      }}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                          style={{ backgroundColor: "var(--pf-card)", border: "1px solid var(--pf-border)" }}
                        >
                          <SourceBrandIcon kind={kind} size={18} />
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-[12.5px] font-bold">{rec.title}</div>
                          <div className="truncate text-[11px]" style={{ color: "var(--pf-muted)" }}>
                            {rec.created_at_iso} · {formatMeetingClock(rec.duration_secs)}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label="Xóa biên bản"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDeleteRecord(rec.id);
                        }}
                        className="cursor-pointer rounded-md p-1 opacity-65 hover:opacity-100"
                      >
                        <TrashBinTrash weight="BoldDuotone" size={14} color="var(--pf-danger)" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </aside>

          <section className="pf-card flex min-w-0 flex-col gap-3.5 p-4">
            {!selectedRecord ? (
              <div className="py-12 text-center text-[13px]" style={{ color: "var(--pf-muted)" }}>
                Chọn một cuộc họp bên trái để xem bản tóm tắt gọn hoặc xuất Word `.docx` chi tiết.
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3" style={{ borderColor: "var(--pf-border)" }}>
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                      style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
                    >
                      <SourceBrandIcon
                        kind={detectMeetingSourceKind(selectedRecord.source_kind, selectedRecord.source_label)}
                        size={22}
                      />
                    </span>
                    <div className="min-w-0">
                      {editingTitle ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            autoFocus
                            value={titleDraft}
                            onChange={(e) => setTitleDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") void handleRenameSubmit();
                              if (e.key === "Escape") setEditingTitle(false);
                            }}
                            className="rounded-lg px-2 py-1 text-[14px] font-bold outline-none"
                            style={{ backgroundColor: "var(--pf-bg)", border: "1.5px solid var(--pf-accent)" }}
                          />
                          <button
                            type="button"
                            onClick={() => void handleRenameSubmit()}
                            className="cursor-pointer rounded-lg px-2.5 py-1 text-[11.5px] font-bold text-white"
                            style={{ backgroundColor: "var(--pf-accent)" }}
                          >
                            Lưu
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <h2 className="truncate text-[16px] font-bold">{selectedRecord.title}</h2>
                          <button
                            type="button"
                            onClick={() => {
                              setTitleDraft(selectedRecord.title);
                              setEditingTitle(true);
                            }}
                            className="shrink-0 cursor-pointer rounded-md px-1.5 py-0.5 text-[11px] font-semibold"
                            style={{ backgroundColor: "var(--pf-bg)", color: "var(--pf-muted)", border: "1px solid var(--pf-border)" }}
                          >
                            Đổi tên
                          </button>
                          {selectedRecord.media_path && (
                            <button
                              type="button"
                              disabled={Boolean(processingMsg)}
                              onClick={() => void handleReprocessRecord(selectedRecord)}
                              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold disabled:opacity-50"
                              style={{
                                backgroundColor: "color-mix(in srgb, var(--pf-purple) 12%, var(--pf-card))",
                                color: "var(--pf-purple)",
                                border: "1px solid color-mix(in srgb, var(--pf-purple) 30%, var(--pf-border))",
                              }}
                            >
                              <AugmentAiLogo size={12} />
                              Bóc băng lại (Gemini)
                            </button>
                          )}
                        </div>
                      )}
                      <div className="text-[11.5px]" style={{ color: "var(--pf-muted)" }}>
                        {selectedRecord.created_at_iso} ·{" "}
                        {formatMeetingDurationVi(selectedRecord.duration_secs)} ·{" "}
                        {selectedRecord.source_label}
                      </div>
                    </div>
                  </div>
                  <div
                    className="inline-flex rounded-xl p-1"
                    style={{ backgroundColor: "var(--pf-sidebar)", border: "1px solid var(--pf-border)" }}
                  >
                    <button
                      type="button"
                      onClick={() => setOutTab("note")}
                      className="cursor-pointer rounded-lg px-3 py-1.5 text-[12px] font-bold"
                      style={{
                        backgroundColor: outTab === "note" ? "var(--pf-card)" : "transparent",
                        color: outTab === "note" ? "var(--pf-text)" : "var(--pf-muted)",
                      }}
                    >
                      Ghi chú gọn
                    </button>
                    <button
                      type="button"
                      onClick={() => setOutTab("docx")}
                      className="flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-bold"
                      style={{
                        backgroundColor: outTab === "docx" ? "var(--pf-card)" : "transparent",
                        color: outTab === "docx" ? "var(--pf-text)" : "var(--pf-muted)",
                      }}
                    >
                      <MicrosoftWordLogo size={14} /> Word .docx
                    </button>
                  </div>
                </div>

                {/* Trinh phat lai Video / Audio goc (ho tro tua muot bang HTTP Range) */}
                {mediaUrl && (
                  <div
                    className="flex flex-col gap-2 rounded-xl p-3"
                    style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
                  >
                    <div className="flex items-center justify-between gap-2 text-[12px]">
                      <strong className="flex items-center gap-1.5">
                        {isVideoMedia ? <VideoColorIcon size={15} /> : <MicColorIcon size={15} />}
                        {isVideoMedia ? "Xem lại video đã quay" : "Nghe lại bản ghi âm"}
                      </strong>
                      {selectedRecord.media_path && (
                        <button
                          type="button"
                          onClick={() => void ipc.converterOpenInExplorer(selectedRecord.media_path!)}
                          className="cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                          style={{ backgroundColor: "var(--pf-card)", border: "1px solid var(--pf-border)" }}
                        >
                          Mở thư mục file
                        </button>
                      )}
                    </div>
                    {isVideoMedia ? (
                      <video
                        ref={(el) => {
                          mediaRef.current = el;
                        }}
                        src={mediaUrl}
                        controls
                        playsInline
                        className="max-h-[340px] w-full rounded-lg bg-black"
                      />
                    ) : (
                      <audio
                        ref={(el) => {
                          mediaRef.current = el;
                        }}
                        src={mediaUrl}
                        controls
                        className="w-full"
                      />
                    )}
                  </div>
                )}

                {outTab === "note" ? (
                  <div className="flex flex-col gap-3">
                    <div
                      className="flex items-start gap-3 rounded-xl p-3.5 text-[13px] leading-relaxed"
                      style={{
                        backgroundColor: "color-mix(in srgb, var(--pf-purple) 10%, var(--pf-card))",
                        border: "1px solid color-mix(in srgb, var(--pf-purple) 26%, var(--pf-border))",
                      }}
                    >
                      <span
                        className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                        style={{ backgroundColor: "var(--pf-card)", color: "var(--pf-purple)" }}
                      >
                        <AugmentAiLogo size={15} />
                      </span>
                      <div>
                        <div className="mb-0.5 text-[12px] font-bold" style={{ color: "var(--pf-purple)" }}>
                          Tóm tắt nhanh ({selectedRecord.industry_input.trim() || selectedRecord.detected_industry})
                        </div>
                        {selectedRecord.note_summary}
                      </div>
                    </div>

                    <div className="rounded-xl p-3.5" style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}>
                      <div className="mb-2 flex items-center gap-1.5 text-[13px] font-bold">
                        <CheckCircle weight="BoldDuotone" size={16} color="var(--pf-success)" />
                        Ý chính &amp; Quyết định đã chốt
                      </div>
                      {selectedRecord.key_decisions.length === 0 ? (
                        <div className="text-[12.5px]" style={{ color: "var(--pf-muted)" }}>
                          Chưa ghi nhận quyết định riêng.
                        </div>
                      ) : (
                        <ul className="flex flex-col gap-1.5 pl-5 text-[13px]">
                          {selectedRecord.key_decisions.map((d, i) => (
                            <li key={i} className="list-disc leading-relaxed">
                              {d}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="flex flex-col gap-2">
                      <strong className="text-[13px]">
                        Đầu việc phát hiện ({selectedRecord.action_items.length})
                      </strong>
                      {selectedRecord.action_items.map((item, idx) => {
                        const key = `${selectedRecord.id}:${idx}`;
                        const done = Boolean(addedKeys[key]);
                        return (
                          <div
                            key={key}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2.5"
                            style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
                          >
                            <div>
                              <div className="text-[13px] font-semibold">{item.title}</div>
                              <div className="text-[11px]" style={{ color: "var(--pf-muted)" }}>
                                {item.owner}
                                {item.due_date ? ` · Hạn ${item.due_date}` : ""} · {item.priority}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={done}
                              onClick={() =>
                                void handleAddActionTask(
                                  selectedRecord.id,
                                  idx,
                                  item.title,
                                  item.priority,
                                )
                              }
                              className="cursor-pointer rounded-lg px-3 py-1.5 text-[12px] font-bold text-white disabled:opacity-75"
                              style={{
                                backgroundColor: done ? "var(--pf-success)" : "var(--pf-accent)",
                              }}
                            >
                              {done ? "Đã thêm" : "+ Vào Kế hoạch"}
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setOutTab("docx")}
                        className="flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-[12.5px] font-semibold"
                        style={{ backgroundColor: "var(--pf-bg)", border: "1.5px solid var(--pf-border)" }}
                      >
                        <MicrosoftWordLogo size={15} /> Xem bản Word chi tiết
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveAsNote(selectedRecord)}
                        className="cursor-pointer rounded-xl px-3.5 py-2 text-[12.5px] font-bold text-white"
                        style={{ backgroundColor: "var(--pf-success)" }}
                      >
                        Lưu vào Ghi chú
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold" style={{ color: "var(--pf-muted)" }}>
                        <MicrosoftWordLogo size={15} /> Bản xem trước Word (.docx) đầy đủ &amp; chi tiết
                      </span>
                      <div className="flex items-center gap-2">
                        {lastExportPath && (
                          <button
                            type="button"
                            onClick={() => void ipc.converterOpenInExplorer(lastExportPath)}
                            className="cursor-pointer rounded-lg px-3 py-1.5 text-[12px] font-semibold"
                            style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
                          >
                            Mở thư mục
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleExportDocx(selectedRecord)}
                          className="flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-[12.5px] font-bold text-white"
                          style={{ backgroundColor: "var(--pf-accent)" }}
                        >
                          <Download weight="BoldDuotone" size={14} color="currentColor" />
                          Xuất file Word .docx
                        </button>
                      </div>
                    </div>

                    <div
                      className="flex flex-col gap-3 rounded-xl p-5 text-[13px] leading-relaxed"
                      style={{ backgroundColor: "var(--pf-bg)", border: "1.5px solid var(--pf-border)" }}
                    >
                      <div>
                        <h3 className="text-[17px] font-bold">BIÊN BẢN CUỘC HỌP CHI TIẾT</h3>
                        <div className="text-[11.5px]" style={{ color: "var(--pf-muted)" }}>
                          PlanFlow · {selectedRecord.provider_used} · OOXML tiếng Việt UTF-8
                        </div>
                      </div>

                      <div className="grid grid-cols-[150px_1fr] gap-px overflow-hidden rounded-lg text-[12px]" style={{ backgroundColor: "var(--pf-border)" }}>
                        <div className="p-2 font-bold" style={{ backgroundColor: "var(--pf-sidebar)" }}>Tên cuộc họp</div>
                        <div className="p-2" style={{ backgroundColor: "var(--pf-card)" }}>{selectedRecord.title}</div>
                        <div className="p-2 font-bold" style={{ backgroundColor: "var(--pf-sidebar)" }}>Thời lượng &amp; Nguồn</div>
                        <div className="p-2" style={{ backgroundColor: "var(--pf-card)" }}>
                          {formatMeetingDurationVi(selectedRecord.duration_secs)} · {selectedRecord.source_label}
                        </div>
                        <div className="p-2 font-bold" style={{ backgroundColor: "var(--pf-sidebar)" }}>Ngành / Ngữ cảnh AI</div>
                        <div className="p-2" style={{ backgroundColor: "var(--pf-card)" }}>
                          {selectedRecord.industry_input.trim()
                            ? `${selectedRecord.industry_input} (người dùng chỉ định)`
                            : `${selectedRecord.detected_industry} (AI tự động phân loại)`}
                        </div>
                      </div>

                      <div>
                        <h4 className="mb-1.5 border-b pb-1 text-[13px] font-bold" style={{ color: "var(--pf-accent)", borderColor: "var(--pf-border)" }}>
                          1. Diễn biến chi tiết theo từng chủ đề
                        </h4>
                        {selectedRecord.detailed_topics.map((t, i) => (
                          <div key={i} className="mb-2.5">
                            <div className="font-bold">
                              {t.heading}{" "}
                              {t.time_range && (
                                <span className="pf-mono text-[11.5px]" style={{ color: "var(--pf-muted)" }}>
                                  ({t.time_range})
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 whitespace-pre-line text-[12.5px]">{t.details}</p>
                          </div>
                        ))}
                      </div>

                      <div>
                        <h4 className="mb-1.5 flex items-center gap-1.5 border-b pb-1 text-[13px] font-bold" style={{ color: "var(--pf-accent)", borderColor: "var(--pf-border)" }}>
                          <ClockCircle weight="BoldDuotone" size={14} color="currentColor" />
                          2. Phụ lục bóc băng đầy đủ ({selectedRecord.transcript.length} đoạn)
                        </h4>
                        <div className="max-h-[280px] overflow-y-auto pr-1">
                          {selectedRecord.transcript.map((seg, i) => (
                            <div
                              key={i}
                              className="grid grid-cols-[58px_1fr] gap-2 border-b border-dashed py-1.5 text-[12.5px]"
                              style={{ borderColor: "var(--pf-border)" }}
                            >
                              <button
                                type="button"
                                onClick={() => seekMediaToTimestamp(seg.timestamp)}
                                title="Bấm để tua tới mốc này"
                                className="pf-mono h-fit cursor-pointer rounded px-1.5 py-0.5 text-center text-[11px] font-bold hover:opacity-80"
                                style={{ backgroundColor: "color-mix(in srgb, #4f93d2 15%, var(--pf-card))", color: "#4f93d2" }}
                              >
                                {seg.timestamp}
                              </button>
                              <div>
                                <strong>{seg.speaker}:</strong> {seg.text}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}

      {/* Hop chon nguon ghi kieu Google Meet (4 tab: 1 Tab | Cua so ung dung | Toan man hinh | Tep co san) */}
      {pickerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(18, 16, 14, 0.58)", backdropFilter: "blur(5px)" }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setPickerOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-label="Chọn nguồn ghi kiểu Google Meet"
            className="flex w-full max-w-[700px] flex-col overflow-hidden rounded-[20px]"
            style={{
              backgroundColor: "var(--pf-card)",
              border: "1.5px solid var(--pf-border)",
              boxShadow: "0 28px 68px rgba(0, 0, 0, 0.42)",
            }}
          >
            <div className="px-6 pt-5 pb-2">
              <h3 className="text-[17px] font-bold">Chọn nguồn muốn ghi (PlanFlow)</h3>
              <p className="mt-0.5 text-[12px]" style={{ color: "var(--pf-muted)" }}>
                Chọn đúng tab, cửa sổ ứng dụng, toàn màn hình hoặc nhập tệp có sẵn.
              </p>
            </div>

            {/* 4 underline tabs giong Google Meet */}
            <div className="grid grid-cols-4 border-b px-3" style={{ borderColor: "var(--pf-border)" }}>
              {(
                [
                  ["tab", "1 Tab (Extension)"],
                  ["app", "Cửa sổ ứng dụng"],
                  ["screen", "Toàn màn hình"],
                  ["file", "Tệp có sẵn"],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setPickerTab(k);
                    if (k === "app") void refreshWindows();
                    if (k === "screen") void refreshScreens();
                  }}
                  className="cursor-pointer border-b-2 px-2 py-2.5 text-[12.2px] font-bold whitespace-nowrap transition-colors"
                  style={{
                    borderColor: pickerTab === k ? "var(--pf-accent)" : "transparent",
                    color: pickerTab === k ? "var(--pf-accent)" : "var(--pf-muted)",
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="p-5">
              {pickerTab === "tab" && (
                <div className="flex flex-col gap-3">
                  <ExtensionInstallGuide
                    connected={status.extension_connected}
                    extInfo={extInfo}
                    onOpenFolder={() => void handleOpenExtensionFolder()}
                    onCheckConnection={() => void handleCheckExtensionConnection()}
                    onCopy={(text, label) => void handleCopyText(text, label)}
                  />
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setPickerOpen(false)}
                      className="cursor-pointer rounded-xl px-4 py-2 text-[12.5px] font-semibold"
                      style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
                    >
                      Đóng
                    </button>
                  </div>
                </div>
              )}

              {pickerTab === "app" && (() => {
                const picked = windows.find((w) => w.pid === selectedPid) ?? windows[0] ?? null;
                return (
                  <div className="flex flex-col gap-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1.15fr_1fr]">
                      <div
                        className="max-h-[250px] overflow-y-auto rounded-xl p-1.5"
                        style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
                      >
                        {windows.length === 0 ? (
                          <div className="p-4 text-center text-[12px]" style={{ color: "var(--pf-muted)" }}>
                            Chưa tìm thấy cửa sổ ứng dụng đang mở.
                          </div>
                        ) : (
                          windows.map((w) => {
                            const active = picked?.pid === w.pid;
                            const kind = detectMeetingSourceKind("app", `${w.process_name} ${w.title}`);
                            return (
                              <button
                                key={w.pid}
                                type="button"
                                onClick={() => setSelectedPid(w.pid)}
                                className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12px] transition-colors"
                                style={{
                                  backgroundColor: active ? "var(--pf-accent-soft)" : "transparent",
                                  color: active ? "var(--pf-text)" : "var(--pf-muted)",
                                }}
                              >
                                <SourceBrandIcon kind={kind} size={17} />
                                <span className="truncate font-semibold">{w.title}</span>
                              </button>
                            );
                          })
                        )}
                      </div>

                      <div
                        className="flex flex-col items-center justify-center rounded-xl p-4 text-center"
                        style={{
                          background: "linear-gradient(135deg, var(--pf-bg), var(--pf-accent-soft))",
                          border: "1.5px solid var(--pf-border)",
                        }}
                      >
                        {picked ? (
                          <>
                            <span
                              className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl"
                              style={{ backgroundColor: "var(--pf-card)", border: "1px solid var(--pf-border)" }}
                            >
                              <SourceBrandIcon
                                kind={detectMeetingSourceKind("app", `${picked.process_name} ${picked.title}`)}
                                size={26}
                              />
                            </span>
                            <div className="line-clamp-2 text-[13px] font-bold">{picked.title}</div>
                            <div className="pf-mono mt-1 text-[11px]" style={{ color: "var(--pf-muted)" }}>
                              {picked.process_name} · PID {picked.pid}
                            </div>
                            <input
                              type="text"
                              value={meetingTitleInput}
                              onChange={(e) => setMeetingTitleInput(e.target.value)}
                              placeholder="Tên cuộc họp (tùy chọn)"
                              className="mt-3 w-full rounded-lg px-2.5 py-1.5 text-[12px] outline-none"
                              style={{ backgroundColor: "var(--pf-card)", border: "1px solid var(--pf-border)" }}
                            />
                          </>
                        ) : (
                          <span className="text-[12px]" style={{ color: "var(--pf-muted)" }}>
                            Chọn 1 cửa sổ bên trái
                          </span>
                        )}
                      </div>
                    </div>

                    <div
                      className="flex items-center justify-between rounded-xl px-3.5 py-2.5 text-[12px]"
                      style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
                    >
                      <span className="font-semibold">Thu kèm Mic của bạn (khi bạn nói trong cuộc họp)</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={includeMic}
                        aria-label="Thu kèm Mic của bạn"
                        onClick={toggleIncludeMic}
                        className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200"
                        style={{ backgroundColor: includeMic ? "var(--pf-success)" : "var(--pf-border)" }}
                      >
                        <span
                          className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${includeMic ? "translate-x-[22px]" : "translate-x-0.5"}`}
                        />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void refreshWindows()}
                        className="flex cursor-pointer items-center gap-1 rounded-xl px-3 py-2 text-[12px] font-semibold"
                        style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
                      >
                        <Restart weight="BoldDuotone" size={14} color="currentColor" /> Làm mới
                      </button>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPickerOpen(false)}
                          className="cursor-pointer rounded-xl px-4 py-2 text-[12.5px] font-semibold"
                          style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
                        >
                          Hủy
                        </button>
                        <button
                          type="button"
                          disabled={!picked}
                          onClick={() => {
                            if (!picked) return;
                            setSelectedPid(picked.pid);
                            setPickerOpen(false);
                            const stopRule = AUTO_STOP_OPTIONS[autoStopIdx] ?? AUTO_STOP_OPTIONS[2];
                            customAppTitleRef.current = meetingTitleInput.trim();
                            void ipc
                              .meetingStartAppRecording({
                                pid: picked.pid,
                                windowTitle: picked.title,
                                mode: recMode,
                                includeMic,
                                autoStopMins: stopRule.autoStopMins,
                                silenceStopMins: stopRule.silenceStopMins,
                              })
                              .then((next) => {
                                setStatus(next);
                                setMeetingTitleInput("");
                                pushToast(`Đang ghi riêng "${picked.process_name}" — không dính âm thanh app khác.`);
                              })
                              .catch((err) => pushToast(formatApiError(err)));
                          }}
                          className="cursor-pointer rounded-xl px-4 py-2 text-[12.5px] font-bold text-white disabled:opacity-50"
                          style={{ backgroundColor: "var(--pf-accent)" }}
                        >
                          Ghi kèm âm thanh cửa sổ
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {pickerTab === "screen" && (() => {
                const picked =
                  screens.find((s) => s.index === selectedScreenIdx) ?? screens[0] ?? null;
                return (
                  <div className="flex flex-col gap-3.5">
                    {loadingScreens && screens.length === 0 ? (
                      <div
                        className="py-14 text-center text-[12.5px]"
                        style={{ color: "var(--pf-muted)" }}
                      >
                        Đang chụp ảnh xem trước màn hình...
                      </div>
                    ) : screens.length === 0 ? (
                      <div
                        className="py-12 text-center text-[12.5px]"
                        style={{ color: "var(--pf-muted)" }}
                      >
                        Chưa đọc được danh sách màn hình Windows.
                      </div>
                    ) : (
                      <div
                        className={
                          screens.length >= 2
                            ? "grid grid-cols-1 gap-4 sm:grid-cols-2"
                            : "mx-auto w-full max-w-[340px]"
                        }
                      >
                        {screens.map((s) => {
                          const active = picked?.index === s.index;
                          return (
                            <button
                              key={s.index}
                              type="button"
                              onClick={() => setSelectedScreenIdx(s.index)}
                              className="group flex cursor-pointer flex-col items-center gap-2 rounded-xl p-2 text-center transition-all"
                              style={{
                                backgroundColor: active ? "var(--pf-accent-soft)" : "transparent",
                              }}
                            >
                              <div
                                className="relative aspect-video w-full overflow-hidden rounded-lg transition-all"
                                style={{
                                  backgroundColor: "#1e1b18",
                                  border: `2.5px solid ${active ? "var(--pf-accent)" : "var(--pf-border)"}`,
                                  boxShadow: active
                                    ? "0 8px 20px rgba(201,100,66,0.22)"
                                    : "0 2px 8px rgba(0,0,0,0.08)",
                                }}
                              >
                                {s.thumbnail_data_url ? (
                                  <img
                                    src={s.thumbnail_data_url}
                                    alt={s.name}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <div
                                    className="flex h-full w-full items-center justify-center"
                                    style={{ color: "rgba(255,255,255,0.65)" }}
                                  >
                                    <svg
                                      width="36"
                                      height="36"
                                      viewBox="0 0 24 24"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="1.8"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                    >
                                      <rect x="2" y="3" width="20" height="14" rx="2" />
                                      <path d="M8 21h8" />
                                      <path d="M12 17v4" />
                                    </svg>
                                  </div>
                                )}
                              </div>
                              <div>
                                <div className="text-[13px] font-bold">
                                  {s.name}
                                  {s.primary ? " (Chính)" : ""}
                                </div>
                                <div className="pf-mono text-[11px]" style={{ color: "var(--pf-muted)" }}>
                                  {s.width}×{s.height}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={meetingTitleInput}
                        onChange={(e) => setMeetingTitleInput(e.target.value)}
                        placeholder="Tên cuộc họp (tùy chọn)"
                        className="min-w-[200px] flex-1 rounded-xl px-3 py-2 text-[12px] outline-none"
                        style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
                      />
                      <div
                        className="inline-flex rounded-xl p-0.5"
                        style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
                      >
                        <button
                          type="button"
                          onClick={() => setRecMode("video")}
                          className="cursor-pointer rounded-lg px-3 py-1.5 text-[11.5px] font-bold"
                          style={{
                            backgroundColor: recMode === "video" ? "var(--pf-card)" : "transparent",
                            color: recMode === "video" ? "var(--pf-accent)" : "var(--pf-muted)",
                          }}
                        >
                          Video MP4
                        </button>
                        <button
                          type="button"
                          onClick={() => setRecMode("audio")}
                          className="cursor-pointer rounded-lg px-3 py-1.5 text-[11.5px] font-bold"
                          style={{
                            backgroundColor: recMode === "audio" ? "var(--pf-card)" : "transparent",
                            color: recMode === "audio" ? "var(--pf-accent)" : "var(--pf-muted)",
                          }}
                        >
                          Chỉ âm thanh
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2">
                      <div
                        className="flex items-center justify-between rounded-xl px-3.5 py-2.5 text-[12px]"
                        style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
                      >
                        <span className="font-semibold">Thu âm thanh hệ thống (loa máy tính)</span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={includeSystemAudio}
                          aria-label="Thu âm thanh hệ thống"
                          onClick={() => setIncludeSystemAudio((v) => !v)}
                          className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200"
                          style={{
                            backgroundColor: includeSystemAudio
                              ? "var(--pf-success)"
                              : "var(--pf-border)",
                          }}
                        >
                          <span
                            className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${includeSystemAudio ? "translate-x-[22px]" : "translate-x-0.5"}`}
                          />
                        </button>
                      </div>
                      <div
                        className="flex items-center justify-between rounded-xl px-3.5 py-2.5 text-[12px]"
                        style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
                      >
                        <span className="font-semibold">Thu kèm Mic của bạn (khi bạn nói)</span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={includeMic}
                          aria-label="Thu kèm Mic của bạn"
                          onClick={toggleIncludeMic}
                          className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200"
                          style={{
                            backgroundColor: includeMic ? "var(--pf-success)" : "var(--pf-border)",
                          }}
                        >
                          <span
                            className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${includeMic ? "translate-x-[22px]" : "translate-x-0.5"}`}
                          />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        disabled={loadingScreens}
                        onClick={() => void refreshScreens()}
                        className="flex cursor-pointer items-center gap-1 rounded-xl px-3 py-2 text-[12px] font-semibold disabled:opacity-60"
                        style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
                      >
                        <Restart weight="BoldDuotone" size={14} color="currentColor" />{" "}
                        {loadingScreens ? "Đang chụp..." : "Làm mới"}
                      </button>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPickerOpen(false)}
                          className="cursor-pointer rounded-xl px-4 py-2 text-[12.5px] font-semibold"
                          style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
                        >
                          Hủy
                        </button>
                        <button
                          type="button"
                          disabled={!picked}
                          onClick={() => {
                            if (!picked) return;
                            setPickerOpen(false);
                            const stopRule = AUTO_STOP_OPTIONS[autoStopIdx] ?? AUTO_STOP_OPTIONS[2];
                            customAppTitleRef.current = meetingTitleInput.trim();
                            void ipc
                              .meetingStartScreenRecording({
                                screenName: picked.name,
                                x: picked.x,
                                y: picked.y,
                                width: picked.width,
                                height: picked.height,
                                mode: recMode,
                                includeSystemAudio,
                                includeMic,
                                autoStopMins: stopRule.autoStopMins,
                                silenceStopMins: stopRule.silenceStopMins,
                              })
                              .then((next) => {
                                setStatus(next);
                                setMeetingTitleInput("");
                                pushToast(
                                  `Đang ${recMode === "video" ? "quay" : "ghi âm"} "${picked.name}" (${picked.width}×${picked.height}).`,
                                );
                              })
                              .catch((err) => pushToast(formatApiError(err)));
                          }}
                          className="cursor-pointer rounded-xl px-4 py-2 text-[12.5px] font-bold text-white disabled:opacity-50"
                          style={{ backgroundColor: "var(--pf-accent)" }}
                        >
                          {recMode === "video" ? "Quay toàn màn hình" : "Ghi âm toàn màn hình"}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {pickerTab === "file" && (
                <div className="flex flex-col gap-3">
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDraggingFile(true);
                    }}
                    onDragLeave={() => setDraggingFile(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDraggingFile(false);
                      setPickerOpen(false);
                      void handleImportFile(e.dataTransfer.files);
                    }}
                    onClick={() => {
                      setPickerOpen(false);
                      fileInputRef.current?.click();
                    }}
                    className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed py-8 text-center transition-colors"
                    style={{
                      borderColor: draggingFile ? "var(--pf-accent)" : "var(--pf-border)",
                      backgroundColor: draggingFile ? "var(--pf-accent-soft)" : "var(--pf-bg)",
                    }}
                  >
                    <Upload weight="BoldDuotone" size={28} color="var(--pf-accent)" />
                    <div className="text-[13.5px] font-bold">
                      Kéo thả file ghi âm / video vào đây hoặc bấm để chọn
                    </div>
                    <div className="text-[12px]" style={{ color: "var(--pf-muted)" }}>
                      Hỗ trợ .mp3, .wav, .m4a, .mp4, .webm, .mkv — tự chia đoạn 12 phút để Gemini bóc băng.
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setPickerOpen(false)}
                      className="cursor-pointer rounded-xl px-4 py-2 text-[12.5px] font-semibold"
                      style={{ backgroundColor: "var(--pf-bg)", border: "1px solid var(--pf-border)" }}
                    >
                      Đóng
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
