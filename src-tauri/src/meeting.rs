// Mo-dun Hop & Boc bang (M6): ghi am rieng tung ung dung (WASAPI Process Loopback), cau noi HTTP 1-Tab Extension, chia doan FFmpeg, Gemini AI va xuat Word .docx co bang bieu
use std::collections::{HashSet, VecDeque};
use std::fs::{self, File};
use std::io::{BufRead, BufReader, Cursor, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicU8, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use base64::engine::general_purpose::STANDARD as BASE64_STANDARD;
use base64::Engine as _;
use serde::{Deserialize, Serialize};
use tauri::Emitter;
use zip::write::SimpleFileOptions;
use zip::ZipWriter;

use planflow_ai_review_application::{
    format_timestamp_secs, MeetingActionItemDto, MeetingTopicDetailDto, MeetingTranscriptSegmentDto,
};
use planflow_building_blocks_domain::{DomainError, DomainResult};

use crate::backup;
use crate::converter::{self, ConvertFileResultDto};
use crate::state::AppState;

pub const MEETINGS_BLOB_KEY: &str = "planflow_meetings_v1";
pub const EXTENSION_BRIDGE_ADDR: &str = "127.0.0.1:47821";
const MAX_EXTENSION_UPLOAD_BYTES: u64 = 250 * 1024 * 1024;
const MAX_IMPORT_BYTES: u64 = 200 * 1024 * 1024;
const MAX_MEETING_RECORDS: usize = 100;
const CHUNK_SECONDS: u64 = 720;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

fn now_unix_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CapturableWindowDto {
    pub pid: u32,
    pub hwnd: u64,
    pub process_name: String,
    pub title: String,
    pub app_kind: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CapturableScreenDto {
    pub index: u32,
    pub name: String,
    pub primary: bool,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub thumbnail_data_url: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MeetingRecordingStatusDto {
    pub active: bool,
    pub source_kind: String,
    pub title: String,
    pub mode: String,
    pub elapsed_secs: u64,
    pub audio_level: u8,
    pub extension_connected: bool,
    pub extension_recording: bool,
    pub extension_tab_title: String,
    pub extension_elapsed_secs: u64,
    pub auto_stop_reason: Option<String>,
    pub last_saved_path: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MeetingStopResultDto {
    pub file_path: String,
    pub duration_secs: u64,
    pub size_bytes: u64,
    pub mode: String,
    pub source_kind: String,
    pub title: String,
    pub auto_stop_reason: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MeetingRecordDto {
    pub id: String,
    pub title: String,
    pub created_at_iso: String,
    pub duration_secs: u64,
    pub mode: String,
    pub source_kind: String,
    pub source_label: String,
    pub media_path: Option<String>,
    pub detected_industry: String,
    pub industry_input: String,
    pub custom_instructions: String,
    pub note_summary: String,
    pub key_decisions: Vec<String>,
    pub action_items: Vec<MeetingActionItemDto>,
    pub detailed_topics: Vec<MeetingTopicDetailDto>,
    pub transcript: Vec<MeetingTranscriptSegmentDto>,
    pub provider_used: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct MeetingProcessRequest {
    pub file_path: Option<String>,
    pub base64_data: Option<String>,
    pub file_name: Option<String>,
    pub title: String,
    pub mode: String,
    pub source_kind: String,
    pub source_label: String,
    pub industry_context: String,
    pub custom_instructions: String,
    pub duration_secs: Option<u64>,
}

#[derive(Debug, Clone, Serialize)]
struct TabUploadedEvent {
    file_path: String,
    title: String,
    mode: String,
    duration_secs: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ExtensionInfoDto {
    pub folder_path: Option<String>,
    pub exists: bool,
}

#[derive(Debug, Default)]
struct ExtensionState {
    last_ping_utc: u64,
    recording: bool,
    tab_title: String,
    elapsed_secs: u64,
    audio_level: u8,
}

struct ActiveAppCapture {
    stop_flag: Arc<AtomicBool>,
    started_at: Instant,
    source_kind: String,
    title: String,
    mode: String,
    wav_path: PathBuf,
    mic_wav_path: Option<PathBuf>,
    video_path: Option<PathBuf>,
    final_path: PathBuf,
    auto_stop_reason: Arc<Mutex<Option<String>>>,
    audio_thread: Option<JoinHandle<()>>,
    mic_thread: Option<JoinHandle<()>>,
    video_child: Option<Child>,
}

impl std::fmt::Debug for ActiveAppCapture {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("ActiveAppCapture")
            .field("title", &self.title)
            .field("mode", &self.mode)
            .finish_non_exhaustive()
    }
}

struct ActiveTabMicCapture {
    stop_flag: Arc<AtomicBool>,
    wav_path: PathBuf,
    thread: Option<JoinHandle<()>>,
}

impl std::fmt::Debug for ActiveTabMicCapture {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("ActiveTabMicCapture")
            .field("wav_path", &self.wav_path)
            .finish_non_exhaustive()
    }
}

#[derive(Debug)]
pub struct MeetingManager {
    active_capture: Mutex<Option<ActiveAppCapture>>,
    tab_mic_capture: Mutex<Option<ActiveTabMicCapture>>,
    include_mic: AtomicBool,
    audio_level: Arc<AtomicU8>,
    mic_audio_level: Arc<AtomicU8>,
    elapsed_secs: Arc<AtomicU64>,
    last_saved_path: Mutex<Option<String>>,
    last_auto_stop_reason: Mutex<Option<String>>,
    extension: Mutex<ExtensionState>,
    bridge_token: String,
    pending_tab_stop: AtomicBool,
    in_flight_paths: Mutex<HashSet<String>>,
}

impl Default for MeetingManager {
    fn default() -> Self {
        Self::new()
    }
}

impl MeetingManager {
    pub fn new() -> Self {
        Self {
            active_capture: Mutex::new(None),
            tab_mic_capture: Mutex::new(None),
            include_mic: AtomicBool::new(false),
            audio_level: Arc::new(AtomicU8::new(0)),
            mic_audio_level: Arc::new(AtomicU8::new(0)),
            elapsed_secs: Arc::new(AtomicU64::new(0)),
            last_saved_path: Mutex::new(None),
            last_auto_stop_reason: Mutex::new(None),
            extension: Mutex::new(ExtensionState::default()),
            bridge_token: uuid::Uuid::new_v4().simple().to_string(),
            pending_tab_stop: AtomicBool::new(false),
            in_flight_paths: Mutex::new(HashSet::new()),
        }
    }

    pub fn set_include_mic(&self, enabled: bool) {
        self.include_mic.store(enabled, Ordering::Relaxed);
    }

    pub fn include_mic(&self) -> bool {
        self.include_mic.load(Ordering::Relaxed)
    }

    pub fn start_tab_mic_capture(&self, meetings_dir: &Path) {
        #[cfg(windows)]
        {
            if fs::create_dir_all(meetings_dir).is_err() {
                return;
            }
            let Ok(mut guard) = self.tab_mic_capture.lock() else {
                return;
            };
            if guard.is_some() {
                return;
            }
            let wav_path = meetings_dir.join(format!("tab_mic_{}.wav", now_unix_secs()));
            let stop_flag = Arc::new(AtomicBool::new(false));
            let wav_clone = wav_path.clone();
            let flag_clone = Arc::clone(&stop_flag);
            let mic_level = Arc::clone(&self.mic_audio_level);
            mic_level.store(0, Ordering::Relaxed);
            let handle = thread::spawn(move || {
                run_wasapi_capture_loop(
                    WasapiSource::DefaultMic,
                    wav_clone,
                    flag_clone,
                    Some(mic_level),
                    0,
                    0,
                    None,
                );
            });
            *guard = Some(ActiveTabMicCapture {
                stop_flag,
                wav_path,
                thread: Some(handle),
            });
        }
        #[cfg(not(windows))]
        {
            let _ = meetings_dir;
        }
    }

    pub fn finish_tab_mic_capture(&self) -> Option<PathBuf> {
        let mut cap = self.tab_mic_capture.lock().ok()?.take()?;
        cap.stop_flag.store(true, Ordering::Relaxed);
        if let Some(handle) = cap.thread.take() {
            let _ = handle.join();
        }
        self.mic_audio_level.store(0, Ordering::Relaxed);
        let valid = fs::metadata(&cap.wav_path)
            .map(|m| m.len() > 44)
            .unwrap_or(false);
        if valid {
            Some(cap.wav_path)
        } else {
            let _ = fs::remove_file(&cap.wav_path);
            None
        }
    }

    pub fn try_begin_processing(&self, path_key: &str) -> bool {
        self.in_flight_paths
            .lock()
            .map(|mut s| s.insert(path_key.to_string()))
            .unwrap_or(true)
    }

    pub fn finish_processing(&self, path_key: &str) {
        if let Ok(mut s) = self.in_flight_paths.lock() {
            s.remove(path_key);
        }
    }

    pub fn bridge_token(&self) -> &str {
        &self.bridge_token
    }

    pub fn request_tab_stop(&self) {
        self.pending_tab_stop.store(true, Ordering::Relaxed);
    }

    pub fn take_tab_stop(&self) -> bool {
        self.pending_tab_stop.swap(false, Ordering::Relaxed)
    }

    pub fn status(&self) -> MeetingRecordingStatusDto {
        let (active, active_kind, title, mode, elapsed_secs, live_reason) = self
            .active_capture
            .lock()
            .ok()
            .and_then(|g| {
                g.as_ref().map(|cap| {
                    let reason = cap.auto_stop_reason.lock().ok().and_then(|r| r.clone());
                    (
                        true,
                        cap.source_kind.clone(),
                        cap.title.clone(),
                        cap.mode.clone(),
                        cap.started_at.elapsed().as_secs(),
                        reason,
                    )
                })
            })
            .unwrap_or((
                false,
                String::new(),
                String::new(),
                "audio".to_string(),
                0,
                None,
            ));

        let now = now_unix_secs();
        let (ext_conn, ext_rec, ext_title, ext_elapsed, ext_audio_level) = self
            .extension
            .lock()
            .ok()
            .map(|e| {
                // Nguong 65s de khop nhip alarm MV3 (30s/lan)
                let connected = e.last_ping_utc > 0 && now.saturating_sub(e.last_ping_utc) <= 65;
                (
                    connected,
                    e.recording && connected,
                    e.tab_title.clone(),
                    e.elapsed_secs,
                    if e.recording && connected {
                        e.audio_level
                    } else {
                        0
                    },
                )
            })
            .unwrap_or((false, false, String::new(), 0, 0));

        let last_saved_path = self.last_saved_path.lock().ok().and_then(|g| g.clone());
        let saved_reason = live_reason.or_else(|| {
            self.last_auto_stop_reason
                .lock()
                .ok()
                .and_then(|g| g.clone())
        });

        let live_audio_level = if active {
            self.audio_level
                .load(Ordering::Relaxed)
                .max(self.mic_audio_level.load(Ordering::Relaxed))
        } else if ext_rec {
            ext_audio_level.max(self.mic_audio_level.load(Ordering::Relaxed))
        } else {
            0
        };

        MeetingRecordingStatusDto {
            active,
            source_kind: if active {
                active_kind
            } else if ext_rec {
                "tab".to_string()
            } else {
                String::new()
            },
            title: if active { title } else { ext_title.clone() },
            mode,
            elapsed_secs: if active {
                elapsed_secs
            } else {
                self.elapsed_secs.load(Ordering::Relaxed)
            },
            audio_level: live_audio_level,
            extension_connected: ext_conn,
            extension_recording: ext_rec,
            extension_tab_title: ext_title,
            extension_elapsed_secs: ext_elapsed,
            auto_stop_reason: saved_reason,
            last_saved_path,
        }
    }

    fn set_extension_ping(&self) {
        if let Ok(mut ext) = self.extension.lock() {
            ext.last_ping_utc = now_unix_secs();
        }
    }

    fn update_extension_state(
        &self,
        recording: bool,
        tab_title: String,
        elapsed_secs: u64,
        audio_level: u8,
    ) {
        if let Ok(mut ext) = self.extension.lock() {
            ext.last_ping_utc = now_unix_secs();
            ext.recording = recording;
            ext.tab_title = tab_title;
            ext.elapsed_secs = elapsed_secs;
            ext.audio_level = if recording { audio_level.min(100) } else { 0 };
        }
    }

    fn set_last_saved(&self, path: String) {
        if let Ok(mut g) = self.last_saved_path.lock() {
            *g = Some(path);
        }
    }
}

pub fn classify_window_app_kind(process_name: &str, title: &str) -> String {
    let p = process_name.to_lowercase();
    let t = title.to_lowercase();
    if t.contains("google meet") || t.starts_with("meet -") || t.contains("meet –") {
        "meet".to_string()
    } else if p.contains("zoom") || t.contains("zoom meeting") || t.contains("zoom workplace") {
        "zoom".to_string()
    } else if p.contains("discord") {
        "discord".to_string()
    } else if p.contains("teams") || p.contains("ms-teams") {
        "teams".to_string()
    } else if p.contains("zalo") {
        "zalo".to_string()
    } else if p.contains("msedge") {
        "edge".to_string()
    } else if p.contains("chrome") {
        "chrome".to_string()
    } else {
        "other".to_string()
    }
}

// Kiem tra Origin chi cho phep Chrome/Edge Extension hoac trang /picker local co token hop le
pub fn is_allowed_extension_origin(origin: Option<&str>) -> bool {
    match origin.map(str::trim) {
        None | Some("") => true,
        Some(o) => {
            let lower = o.to_lowercase();
            lower.starts_with("chrome-extension://") || lower.starts_with("extension://")
        }
    }
}

pub fn sanitize_meeting_title(raw: &str) -> String {
    let trimmed = raw.trim();
    let lower = trimmed.to_lowercase();
    if trimmed.is_empty()
        || lower.starts_with("web-contents-media-stream://")
        || lower.starts_with("screen:")
        || lower.starts_with("window:")
        || lower.starts_with("tab:")
    {
        "Cuộc họp 1-Tab".to_string()
    } else {
        trimmed.to_string()
    }
}

fn is_safe_media_filename(name: &str) -> bool {
    !name.is_empty()
        && !name.contains('/')
        && !name.contains('\\')
        && !name.contains("..")
        && name
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'_' | b'-' | b'.'))
}

fn media_mime_for_path(path: &Path) -> &'static str {
    match path
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_lowercase())
        .as_deref()
    {
        Some("mp4") => "video/mp4",
        Some("webm") => "video/webm",
        Some("mkv") => "video/x-matroska",
        Some("mp3") => "audio/mpeg",
        Some("wav") => "audio/wav",
        Some("m4a") => "audio/mp4",
        Some("ogg") => "audio/ogg",
        _ => "application/octet-stream",
    }
}

fn query_param<'a>(path: &'a str, key: &str) -> Option<&'a str> {
    let (_, query) = path.split_once('?')?;
    for pair in query.split('&') {
        if let Some((k, v)) = pair.split_once('=') {
            if k == key {
                return Some(v);
            }
        }
    }
    None
}

fn parse_byte_range(header: &str, file_len: u64) -> Option<(u64, u64)> {
    if file_len == 0 {
        return None;
    }
    let spec = header.trim().strip_prefix("bytes=")?;
    let (start_s, end_s) = spec.split_once('-')?;
    let start = if start_s.trim().is_empty() {
        0
    } else {
        start_s.trim().parse::<u64>().ok()?
    };
    if start >= file_len {
        return None;
    }
    let end = if end_s.trim().is_empty() {
        file_len - 1
    } else {
        end_s.trim().parse::<u64>().ok()?.min(file_len - 1)
    };
    if end < start {
        return None;
    }
    Some((start, end))
}

fn serve_media_file(
    mut stream: TcpStream,
    meetings_dir: &Path,
    file_name: &str,
    range_header: Option<&str>,
) {
    use std::io::{Seek, SeekFrom};
    if !is_safe_media_filename(file_name) {
        send_http_response(
            &mut stream,
            "400 Bad Request",
            "text/plain",
            None,
            "bad_name",
        );
        return;
    }
    let target = meetings_dir.join(file_name);
    let Ok(mut file) = File::open(&target) else {
        send_http_response(
            &mut stream,
            "404 Not Found",
            "text/plain",
            None,
            "not_found",
        );
        return;
    };
    let Ok(meta) = file.metadata() else {
        send_http_response(
            &mut stream,
            "500 Internal Server Error",
            "text/plain",
            None,
            "meta",
        );
        return;
    };
    if !meta.is_file() {
        send_http_response(&mut stream, "404 Not Found", "text/plain", None, "not_file");
        return;
    }
    let file_len = meta.len();
    let mime = media_mime_for_path(&target);

    if let Some((start, end)) = range_header.and_then(|h| parse_byte_range(h, file_len)) {
        if file.seek(SeekFrom::Start(start)).is_err() {
            return;
        }
        let chunk_len = end - start + 1;
        let head = format!(
            "HTTP/1.1 206 Partial Content\r\nContent-Type: {mime}\r\nAccept-Ranges: bytes\r\nContent-Range: bytes {start}-{end}/{file_len}\r\nContent-Length: {chunk_len}\r\nConnection: close\r\n\r\n"
        );
        if stream.write_all(head.as_bytes()).is_ok() {
            let _ = std::io::copy(&mut file.take(chunk_len), &mut stream);
            let _ = stream.flush();
        }
    } else {
        let head = format!(
            "HTTP/1.1 200 OK\r\nContent-Type: {mime}\r\nAccept-Ranges: bytes\r\nContent-Length: {file_len}\r\nConnection: close\r\n\r\n"
        );
        if stream.write_all(head.as_bytes()).is_ok() {
            let _ = std::io::copy(&mut file, &mut stream);
            let _ = stream.flush();
        }
    }
}

pub fn build_media_stream_url(
    meetings_dir: &Path,
    manager: &MeetingManager,
    media_path: &str,
) -> Option<String> {
    let dir_canon = fs::canonicalize(meetings_dir).ok()?;
    let target_canon = fs::canonicalize(media_path.trim()).ok()?;
    if !target_canon.starts_with(&dir_canon) || !target_canon.is_file() {
        return None;
    }
    let file_name = target_canon.file_name()?.to_str()?;
    if !is_safe_media_filename(file_name) {
        return None;
    }
    Some(format!(
        "http://{EXTENSION_BRIDGE_ADDR}/api/meeting/media/{file_name}?token={}",
        manager.bridge_token()
    ))
}

pub fn rename_meeting_record(
    state: &AppState,
    id: &str,
    new_title: &str,
) -> DomainResult<MeetingRecordDto> {
    let cleaned = new_title.trim();
    if cleaned.is_empty() {
        return Err(DomainError::validation(
            "MEETING_TITLE_EMPTY",
            "Tên cuộc họp không được để trống.",
        ));
    }
    let mut records = list_meeting_records(state)?;
    let Some(rec) = records.iter_mut().find(|r| r.id == id) else {
        return Err(DomainError::not_found(
            "MEETING_NOT_FOUND",
            "Không tìm thấy biên bản cuộc họp.",
        ));
    };
    rec.title = cleaned.to_string();
    let updated = rec.clone();
    save_meeting_records_with_settings(state.settings.as_ref(), &records)?;
    Ok(updated)
}

const EXTENSION_CLIENT_ID: &str = "planflow-1tab-ext";

// Chrome/Edge MV3 co the bo qua header Origin o request GET du da co host_permissions
pub fn is_allowed_bridge_request(
    method: &str,
    origin: Option<&str>,
    client_header: Option<&str>,
) -> bool {
    match origin.map(str::trim) {
        Some(o) if !o.is_empty() => {
            let lower = o.to_lowercase();
            lower.starts_with("chrome-extension://") || lower.starts_with("extension://")
        }
        _ => {
            method.eq_ignore_ascii_case("GET")
                || (method.eq_ignore_ascii_case("POST")
                    && client_header.map(str::trim) == Some(EXTENSION_CLIENT_ID))
        }
    }
}

fn sanitize_media_ext(raw: &str) -> String {
    let lower = raw
        .trim()
        .trim_start_matches('.')
        .to_lowercase()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .collect::<String>();
    match lower.as_str() {
        "mp3" | "wav" | "m4a" | "mp4" | "webm" | "mkv" | "ogg" | "aac" | "flac" => lower,
        _ => "webm".to_string(),
    }
}

pub fn list_capturable_windows() -> DomainResult<Vec<CapturableWindowDto>> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let script = r#"[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; Get-Process | Where-Object { $_.MainWindowTitle -ne '' -and $_.ProcessName -notmatch '^(planflow|explorer|TextInputHost|ApplicationFrameHost|SystemSettings|ShellExperienceHost|StartMenuExperienceHost|SearchHost|LockApp|Widgets|Taskmgr|PowerToys.*|HPAudio.*|RtkAudUService.*|SecurityHealth.*|NVDisplay.*|NVIDIA.*|WindowsTerminal|cmd|powershell|pwsh)$' -and $_.MainWindowTitle -notmatch '(?i)(taskbar|PowerToys|HP Audio Center|Settings)$' } | Select-Object Id, @{N='Hwnd';E={[uint64]$_.MainWindowHandle.ToInt64()}}, ProcessName, MainWindowTitle | ConvertTo-Json -Compress"#;
        let out = Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command", script])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|err| {
                DomainError::unexpected(
                    "MEETING_LIST_WINDOWS_FAILED",
                    format!("Khong lay duoc danh sach cua so Windows: {err}"),
                )
            })?;
        let text = String::from_utf8_lossy(&out.stdout).trim().to_string();
        if text.is_empty() {
            return Ok(Vec::new());
        }
        let val: serde_json::Value = serde_json::from_str(&text).unwrap_or(serde_json::Value::Null);
        let arr = match val {
            serde_json::Value::Array(items) => items,
            obj @ serde_json::Value::Object(_) => vec![obj],
            _ => Vec::new(),
        };
        let mut windows = Vec::new();
        for item in arr {
            let pid = item
                .get("Id")
                .and_then(serde_json::Value::as_u64)
                .and_then(|v| u32::try_from(v).ok())
                .unwrap_or(0);
            let hwnd = item
                .get("Hwnd")
                .and_then(serde_json::Value::as_u64)
                .unwrap_or(0);
            let process_name = item
                .get("ProcessName")
                .and_then(serde_json::Value::as_str)
                .unwrap_or("")
                .trim()
                .to_string();
            let title = item
                .get("MainWindowTitle")
                .and_then(serde_json::Value::as_str)
                .unwrap_or("")
                .trim()
                .to_string();
            if pid == 0 || title.is_empty() {
                continue;
            }
            let app_kind = classify_window_app_kind(&process_name, &title);
            windows.push(CapturableWindowDto {
                pid,
                hwnd,
                process_name,
                title,
                app_kind,
            });
        }
        // Uu tien app hop len dau danh sach
        windows.sort_by_key(|w| match w.app_kind.as_str() {
            "meet" => 0,
            "zoom" => 1,
            "discord" => 2,
            "teams" => 3,
            "zalo" => 4,
            "edge" | "chrome" => 5,
            _ => 6,
        });
        Ok(windows)
    }
    #[cfg(not(windows))]
    {
        Ok(Vec::new())
    }
}

fn new_ffmpeg_command() -> Command {
    let mut cmd = Command::new("ffmpeg");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd
}

#[cfg(windows)]
fn write_wav_header(
    file: &mut File,
    sample_rate: u32,
    channels: u16,
    data_bytes: u32,
) -> std::io::Result<()> {
    let byte_rate = sample_rate * u32::from(channels) * 2;
    let block_align = channels * 2;
    file.write_all(b"RIFF")?;
    file.write_all(&data_bytes.saturating_add(36).to_le_bytes())?;
    file.write_all(b"WAVEfmt ")?;
    file.write_all(&16u32.to_le_bytes())?;
    file.write_all(&1u16.to_le_bytes())?;
    file.write_all(&channels.to_le_bytes())?;
    file.write_all(&sample_rate.to_le_bytes())?;
    file.write_all(&byte_rate.to_le_bytes())?;
    file.write_all(&block_align.to_le_bytes())?;
    file.write_all(&16u16.to_le_bytes())?;
    file.write_all(b"data")?;
    file.write_all(&data_bytes.to_le_bytes())?;
    Ok(())
}

#[cfg(windows)]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum WasapiSource {
    AppLoopback(u32),
    SystemLoopback,
    DefaultMic,
}

#[cfg(windows)]
#[allow(deprecated)]
fn run_wasapi_capture_loop(
    source: WasapiSource,
    out_wav: PathBuf,
    stop_flag: Arc<AtomicBool>,
    level_out: Option<Arc<AtomicU8>>,
    auto_stop_mins: u32,
    silence_stop_mins: u32,
    auto_stop_reason: Option<Arc<Mutex<Option<String>>>>,
) {
    use std::io::{Seek, SeekFrom};
    use wasapi::{
        initialize_mta, AudioClient, DeviceEnumerator, Direction, SampleType, StreamMode,
        WaveFormat,
    };

    if initialize_mta().is_err() {
        return;
    }

    let mut audio_client = match source {
        WasapiSource::AppLoopback(target_pid) => {
            match AudioClient::new_application_loopback_client(target_pid, true).join() {
                Ok(client) => client,
                Err(_) => return,
            }
        }
        WasapiSource::SystemLoopback => {
            let Ok(enumerator) = DeviceEnumerator::new() else {
                return;
            };
            let Ok(device) = enumerator.get_default_device(Direction::Render) else {
                return;
            };
            let Ok(client) = device.get_iaudioclient() else {
                return;
            };
            client
        }
        WasapiSource::DefaultMic => {
            let Ok(enumerator) = DeviceEnumerator::new() else {
                return;
            };
            let Ok(device) = enumerator.get_default_device(Direction::Capture) else {
                return;
            };
            let Ok(client) = device.get_iaudioclient() else {
                return;
            };
            client
        }
    };

    let sample_rate: u32 = 48_000;
    let channels: u16 = 2;
    let desired = WaveFormat::new(
        32,
        32,
        SampleType::Float,
        sample_rate as usize,
        channels as usize,
        None,
    );
    let buffer_duration_hns = if matches!(source, WasapiSource::AppLoopback(_)) {
        // Theo wasapi example record_application.rs: dung 0 cho Process Loopback
        0
    } else {
        // Theo wasapi example record.rs / loopback.rs: dung min_period cho loa he thong va Mic
        audio_client
            .get_device_period()
            .map(|(_, min_time)| min_time)
            .unwrap_or(0)
    };
    let make_mode = || StreamMode::EventsShared {
        autoconvert: true,
        buffer_duration_hns,
    };

    let format = if audio_client
        .initialize_client(&desired, Direction::Capture, make_mode(), None)
        .is_ok()
    {
        desired
    } else {
        match audio_client.get_mixformat() {
            Ok(mix) => {
                if audio_client
                    .initialize_client(&mix, Direction::Capture, make_mode(), None)
                    .is_err()
                {
                    return;
                }
                mix
            }
            Err(_) => return,
        }
    };

    let Ok(event) = audio_client.set_get_eventhandle() else {
        return;
    };
    let Ok(capture_client) = audio_client.get_audiocaptureclient() else {
        return;
    };
    let Ok(mut file) = File::create(&out_wav) else {
        return;
    };
    let out_rate = format.get_samplespersec();
    let out_ch = format.get_nchannels();
    if write_wav_header(&mut file, out_rate, out_ch, 0).is_err() {
        return;
    }

    if audio_client.start_stream().is_err() {
        return;
    }

    let started = Instant::now();
    let mut last_voice_at = Instant::now();
    let mut data_bytes: u32 = 0;
    let mut sample_queue: VecDeque<u8> = VecDeque::with_capacity(65_536);
    let mut pcm_buf: Vec<u8> = Vec::with_capacity(16_384);
    let block_align = format.get_blockalign().max(1) as usize;

    while !stop_flag.load(Ordering::Relaxed) {
        let _ = event.wait_for_event(150);
        // Doc het toan bo packet dang cho de khong bo sot am thanh
        let mut read_any = false;
        while let Ok(Some(frames)) = capture_client.get_next_packet_size() {
            if frames == 0 {
                break;
            }
            if capture_client
                .read_from_device_to_deque(&mut sample_queue)
                .is_err()
            {
                break;
            }
            read_any = true;
        }
        if !read_any {
            let _ = capture_client.read_from_device_to_deque(&mut sample_queue);
        }
        if sample_queue.is_empty() {
            if let Some(ref lvl) = level_out {
                lvl.store(0, Ordering::Relaxed);
            }
        } else {
            let drain_len = (sample_queue.len() / block_align) * block_align;
            pcm_buf.clear();
            let mut sum_sq: f64 = 0.0;
            let mut count: usize = 0;
            let bytes_per_sample = (format.get_bitspersample() / 8).max(2) as usize;
            let is_float = format
                .get_subformat()
                .map(|sf| sf == SampleType::Float)
                .unwrap_or(true);

            let mut idx = 0;
            while idx + bytes_per_sample <= drain_len {
                let mut raw = [0u8; 4];
                for b in raw.iter_mut().take(bytes_per_sample.min(4)) {
                    *b = sample_queue.pop_front().unwrap_or(0);
                }
                for _ in bytes_per_sample.min(4)..bytes_per_sample {
                    let _ = sample_queue.pop_front();
                }
                let sample_f32 = if is_float && bytes_per_sample == 4 {
                    f32::from_le_bytes(raw)
                } else if bytes_per_sample == 2 {
                    f32::from(i16::from_le_bytes([raw[0], raw[1]])) / 32768.0
                } else {
                    0.0
                };
                let clamped = sample_f32.clamp(-1.0, 1.0);
                sum_sq += f64::from(clamped * clamped);
                count += 1;
                let s16 = (clamped * 32767.0) as i16;
                pcm_buf.extend_from_slice(&s16.to_le_bytes());
                idx += bytes_per_sample;
            }
            if !pcm_buf.is_empty() && file.write_all(&pcm_buf).is_ok() {
                data_bytes = data_bytes.saturating_add(u32::try_from(pcm_buf.len()).unwrap_or(0));
            }
            if count > 0 {
                let rms = (sum_sq / (count as f64)).sqrt();
                let pct = (rms * 340.0).clamp(0.0, 100.0) as u8;
                if let Some(ref lvl) = level_out {
                    lvl.store(pct, Ordering::Relaxed);
                }
                if pct >= 3 {
                    last_voice_at = Instant::now();
                }
            }
        }

        let elapsed = started.elapsed().as_secs();
        if auto_stop_mins > 0 && elapsed >= u64::from(auto_stop_mins) * 60 {
            if let Some(ref r) = auto_stop_reason {
                if let Ok(mut guard) = r.lock() {
                    *guard = Some(format!("Tu dong dung sau {auto_stop_mins} phut"));
                }
            }
            stop_flag.store(true, Ordering::Relaxed);
            break;
        }
        if silence_stop_mins > 0
            && elapsed >= 15
            && last_voice_at.elapsed().as_secs() >= u64::from(silence_stop_mins) * 60
        {
            if let Some(ref r) = auto_stop_reason {
                if let Ok(mut guard) = r.lock() {
                    *guard = Some(format!("Tu dong dung do im lang {silence_stop_mins} phut"));
                }
            }
            stop_flag.store(true, Ordering::Relaxed);
            break;
        }
    }

    let _ = audio_client.stop_stream();
    if let Some(ref lvl) = level_out {
        lvl.store(0, Ordering::Relaxed);
    }
    let _ = file.seek(SeekFrom::Start(0));
    let _ = write_wav_header(&mut file, out_rate, out_ch, data_bytes);
    let _ = file.flush();
}

// Tim PID goc cua cung mot ten ung dung de WASAPI include_tree bat duoc AudioService con
pub fn find_root_pid_in_table(target_pid: u32, procs: &[(u32, u32, String)]) -> u32 {
    let Some((_, _, target_name)) = procs.iter().find(|(pid, _, _)| *pid == target_pid) else {
        return target_pid;
    };
    let target_lower = target_name.to_lowercase();
    let mut current = target_pid;
    for _ in 0..16 {
        let Some((_, ppid, _)) = procs.iter().find(|(pid, _, _)| *pid == current) else {
            break;
        };
        if *ppid == 0 || *ppid == current {
            break;
        }
        match procs.iter().find(|(pid, _, _)| *pid == *ppid) {
            Some((parent_pid, _, parent_name)) if parent_name.to_lowercase() == target_lower => {
                current = *parent_pid;
            }
            _ => break,
        }
    }
    current
}

#[cfg(windows)]
fn resolve_root_process_pid(pid: u32) -> u32 {
    use std::os::windows::process::CommandExt;
    let script = r#"$ProgressPreference='SilentlyContinue'; Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, Name | ConvertTo-Json -Compress"#;
    let Ok(out) = Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", script])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
    else {
        return pid;
    };
    if !out.status.success() {
        return pid;
    }
    let text = String::from_utf8_lossy(&out.stdout);
    let Ok(val) = serde_json::from_str::<serde_json::Value>(text.trim()) else {
        return pid;
    };
    let arr = match val {
        serde_json::Value::Array(items) => items,
        obj @ serde_json::Value::Object(_) => vec![obj],
        _ => return pid,
    };
    let mut table = Vec::with_capacity(arr.len());
    for item in arr {
        let p = item
            .get("ProcessId")
            .and_then(serde_json::Value::as_u64)
            .and_then(|v| u32::try_from(v).ok())
            .unwrap_or(0);
        let pp = item
            .get("ParentProcessId")
            .and_then(serde_json::Value::as_u64)
            .and_then(|v| u32::try_from(v).ok())
            .unwrap_or(0);
        let name = item
            .get("Name")
            .and_then(serde_json::Value::as_str)
            .unwrap_or("")
            .to_string();
        if p > 0 && !name.is_empty() {
            table.push((p, pp, name));
        }
    }
    find_root_pid_in_table(pid, &table)
}

pub fn sort_screens_primary_first(screens: &mut [CapturableScreenDto]) {
    screens.sort_by_key(|s| (!s.primary, s.index));
}

pub fn list_capturable_screens() -> DomainResult<Vec<CapturableScreenDto>> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let script = r#"[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; Add-Type -AssemblyName System.Windows.Forms, System.Drawing; $i=1; [System.Windows.Forms.Screen]::AllScreens | ForEach-Object { $b=$_.Bounds; $thumbUrl=$null; try { $bmp=New-Object System.Drawing.Bitmap($b.Width,$b.Height); $g=[System.Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($b.X,$b.Y,0,0,$b.Size); $tw=400; $th=[int]([Math]::Max(1,[Math]::Round($b.Height*(400.0/[Math]::Max(1,$b.Width))))); $thumb=New-Object System.Drawing.Bitmap($tw,$th); $tg=[System.Drawing.Graphics]::FromImage($thumb); $tg.InterpolationMode=[System.Drawing.Drawing2D.InterpolationMode]::Bilinear; $tg.DrawImage($bmp,0,0,$tw,$th); $ms=New-Object System.IO.MemoryStream; $thumb.Save($ms,[System.Drawing.Imaging.ImageFormat]::Jpeg); $thumbUrl='data:image/jpeg;base64,'+[Convert]::ToBase64String($ms.ToArray()); $tg.Dispose(); $thumb.Dispose(); $g.Dispose(); $bmp.Dispose(); $ms.Dispose() } catch { $thumbUrl=$null }; [PSCustomObject]@{ index=$i; name="Màn hình $i"; primary=$_.Primary; x=$b.X; y=$b.Y; width=$b.Width; height=$b.Height; thumbnail_data_url=$thumbUrl }; $i++ } | ConvertTo-Json -Compress"#;
        let out = Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command", script])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|err| {
                DomainError::unexpected(
                    "MEETING_LIST_SCREENS_FAILED",
                    format!("Khong lay duoc danh sach man hinh Windows: {err}"),
                )
            })?;
        let text = String::from_utf8_lossy(&out.stdout).trim().to_string();
        let val: serde_json::Value = serde_json::from_str(&text).unwrap_or(serde_json::Value::Null);
        let arr = match val {
            serde_json::Value::Array(items) => items,
            obj @ serde_json::Value::Object(_) => vec![obj],
            _ => Vec::new(),
        };
        let mut screens = Vec::new();
        for item in arr {
            let index = item
                .get("index")
                .and_then(serde_json::Value::as_u64)
                .and_then(|v| u32::try_from(v).ok())
                .unwrap_or(1);
            let name = item
                .get("name")
                .and_then(serde_json::Value::as_str)
                .unwrap_or("Màn hình")
                .trim()
                .to_string();
            let primary = item
                .get("primary")
                .and_then(serde_json::Value::as_bool)
                .unwrap_or(false);
            let x = item
                .get("x")
                .and_then(serde_json::Value::as_i64)
                .and_then(|v| i32::try_from(v).ok())
                .unwrap_or(0);
            let y = item
                .get("y")
                .and_then(serde_json::Value::as_i64)
                .and_then(|v| i32::try_from(v).ok())
                .unwrap_or(0);
            let width = item
                .get("width")
                .and_then(serde_json::Value::as_u64)
                .and_then(|v| u32::try_from(v).ok())
                .unwrap_or(0);
            let height = item
                .get("height")
                .and_then(serde_json::Value::as_u64)
                .and_then(|v| u32::try_from(v).ok())
                .unwrap_or(0);
            let thumbnail_data_url = item
                .get("thumbnail_data_url")
                .and_then(serde_json::Value::as_str)
                .filter(|s| s.starts_with("data:image/"))
                .map(ToOwned::to_owned);
            if width > 0 && height > 0 {
                screens.push(CapturableScreenDto {
                    index,
                    name,
                    primary,
                    x,
                    y,
                    width,
                    height,
                    thumbnail_data_url,
                });
            }
        }
        if screens.is_empty() {
            screens.push(CapturableScreenDto {
                index: 1,
                name: "Màn hình chính".to_string(),
                primary: true,
                x: 0,
                y: 0,
                width: 1920,
                height: 1080,
                thumbnail_data_url: None,
            });
        }
        sort_screens_primary_first(&mut screens);
        Ok(screens)
    }
    #[cfg(not(windows))]
    {
        Ok(Vec::new())
    }
}

#[allow(clippy::too_many_arguments)]
pub fn start_screen_recording(
    manager: &MeetingManager,
    meetings_dir: &Path,
    screen_name: &str,
    x: i32,
    y: i32,
    width: u32,
    height: u32,
    mode: &str,
    include_system_audio: bool,
    include_mic: bool,
    auto_stop_mins: u32,
    silence_stop_mins: u32,
) -> DomainResult<MeetingRecordingStatusDto> {
    #[cfg(not(windows))]
    {
        let _ = (
            manager,
            meetings_dir,
            screen_name,
            x,
            y,
            width,
            height,
            mode,
            include_system_audio,
            include_mic,
            auto_stop_mins,
            silence_stop_mins,
        );
        return Err(DomainError::validation(
            "MEETING_PLATFORM_UNSUPPORTED",
            "Quay toan man hinh chi ho tro tren Windows 10/11.",
        ));
    }
    #[cfg(windows)]
    {
        let mode_clean = if mode == "video" { "video" } else { "audio" };
        if mode_clean == "audio" && !include_system_audio && !include_mic {
            return Err(DomainError::validation(
                "MEETING_NO_AUDIO_SOURCE",
                "Hãy bật âm thanh hệ thống hoặc Mic để ghi âm.",
            ));
        }
        fs::create_dir_all(meetings_dir).map_err(|err| {
            DomainError::unexpected(
                "MEETING_DIR_CREATE",
                format!("Khong tao duoc thu muc meetings: {err}"),
            )
        })?;
        let mut guard = manager.active_capture.lock().map_err(|_| {
            DomainError::unexpected("MEETING_LOCK", "Khong khoa duoc trang thai ghi am.")
        })?;
        if guard.is_some() {
            return Err(DomainError::validation(
                "MEETING_ALREADY_RECORDING",
                "Dang co mot phien ghi am chay. Hay dung phien hien tai truoc.",
            ));
        }
        if let Ok(mut r) = manager.last_auto_stop_reason.lock() {
            *r = None;
        }
        let ts = now_unix_secs();
        let wav_path = meetings_dir.join(format!("screen_{ts}.wav"));
        let mic_wav_path = if include_system_audio && include_mic {
            Some(meetings_dir.join(format!("screen_{ts}_mic.wav")))
        } else {
            None
        };
        let video_path = if mode_clean == "video" {
            Some(meetings_dir.join(format!("screen_{ts}_vid.mkv")))
        } else {
            None
        };
        let final_path = meetings_dir.join(format!(
            "screen_{ts}.{}",
            if mode_clean == "video" { "mp4" } else { "mp3" }
        ));

        let stop_flag = Arc::new(AtomicBool::new(false));
        let auto_stop_reason = Arc::new(Mutex::new(None));
        manager.audio_level.store(0, Ordering::Relaxed);
        manager.mic_audio_level.store(0, Ordering::Relaxed);

        let audio_thread = if include_system_audio || include_mic {
            let wav_clone = wav_path.clone();
            let flag_clone = Arc::clone(&stop_flag);
            let level_clone = Arc::clone(&manager.audio_level);
            let reason_clone = Arc::clone(&auto_stop_reason);
            let primary_src = if include_system_audio {
                WasapiSource::SystemLoopback
            } else {
                WasapiSource::DefaultMic
            };
            Some(thread::spawn(move || {
                run_wasapi_capture_loop(
                    primary_src,
                    wav_clone,
                    flag_clone,
                    Some(level_clone),
                    auto_stop_mins,
                    silence_stop_mins,
                    Some(reason_clone),
                );
            }))
        } else {
            None
        };

        let mic_thread = mic_wav_path.as_ref().map(|p| {
            let p_clone = p.clone();
            let flag = Arc::clone(&stop_flag);
            let mic_level = Arc::clone(&manager.mic_audio_level);
            thread::spawn(move || {
                run_wasapi_capture_loop(
                    WasapiSource::DefaultMic,
                    p_clone,
                    flag,
                    Some(mic_level),
                    auto_stop_mins,
                    0,
                    None,
                );
            })
        });

        let video_child = video_path.as_ref().and_then(|vp| {
            // yuv420p yeu cau chieu rong va chieu cao chan
            let even_w = width.max(2) & !1;
            let even_h = height.max(2) & !1;
            let size_arg = format!("{even_w}x{even_h}");
            new_ffmpeg_command()
                .args([
                    "-y",
                    "-f",
                    "gdigrab",
                    "-framerate",
                    "12",
                    "-offset_x",
                    &x.to_string(),
                    "-offset_y",
                    &y.to_string(),
                    "-video_size",
                    &size_arg,
                    "-i",
                    "desktop",
                    "-c:v",
                    "libx264",
                    "-preset",
                    "ultrafast",
                    "-crf",
                    "28",
                    "-pix_fmt",
                    "yuv420p",
                ])
                .arg(vp)
                .stdin(Stdio::piped())
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .spawn()
                .ok()
        });

        *guard = Some(ActiveAppCapture {
            stop_flag,
            started_at: Instant::now(),
            source_kind: "screen".to_string(),
            title: screen_name.trim().to_string(),
            mode: mode_clean.to_string(),
            wav_path,
            mic_wav_path,
            video_path,
            final_path,
            auto_stop_reason,
            audio_thread,
            mic_thread,
            video_child,
        });
        drop(guard);
        Ok(manager.status())
    }
}

// Filter Windows.Graphics.Capture qua ffmpeg de quay cua so tang toc GPU (Edge/Chrome/TikTok/Discord/Zoom) khong bi den
pub fn build_window_video_filter(hwnd: u64) -> String {
    format!(
        "gfxcapture=hwnd={hwnd}:max_framerate=15:width=-2:height=-2:display_border=0,hwdownload,format=bgra,format=yuv420p"
    )
}

#[cfg(windows)]
fn ffmpeg_supports_gfxcapture() -> bool {
    static SUPPORTED: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *SUPPORTED.get_or_init(|| {
        new_ffmpeg_command()
            .args(["-hide_banner", "-filters"])
            .output()
            .map(|out| String::from_utf8_lossy(&out.stdout).contains("gfxcapture"))
            .unwrap_or(false)
    })
}

#[cfg(windows)]
fn resolve_window_hwnd(pid: u32) -> u64 {
    use std::os::windows::process::CommandExt;
    let script = format!(
        "$p = Get-Process -Id {pid} -ErrorAction SilentlyContinue; if ($p) {{ [uint64]$p.MainWindowHandle.ToInt64() }} else {{ 0 }}"
    );
    Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", &script])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .ok()
        .and_then(|out| {
            String::from_utf8_lossy(&out.stdout)
                .trim()
                .parse::<u64>()
                .ok()
        })
        .unwrap_or(0)
}

#[allow(clippy::too_many_arguments)]
pub fn start_app_recording(
    manager: &MeetingManager,
    meetings_dir: &Path,
    pid: u32,
    hwnd: u64,
    window_title: &str,
    mode: &str,
    include_mic: bool,
    auto_stop_mins: u32,
    silence_stop_mins: u32,
) -> DomainResult<MeetingRecordingStatusDto> {
    #[cfg(not(windows))]
    {
        let _ = (
            manager,
            meetings_dir,
            pid,
            hwnd,
            window_title,
            mode,
            include_mic,
            auto_stop_mins,
            silence_stop_mins,
        );
        return Err(DomainError::validation(
            "MEETING_PLATFORM_UNSUPPORTED",
            "Ghi am theo ung dung WASAPI chi ho tro tren Windows 10/11.",
        ));
    }
    #[cfg(windows)]
    {
        fs::create_dir_all(meetings_dir).map_err(|err| {
            DomainError::unexpected(
                "MEETING_DIR_CREATE",
                format!("Khong tao duoc thu muc meetings: {err}"),
            )
        })?;
        let mut guard = manager.active_capture.lock().map_err(|_| {
            DomainError::unexpected("MEETING_LOCK", "Khong khoa duoc trang thai ghi am.")
        })?;
        if guard.is_some() {
            return Err(DomainError::validation(
                "MEETING_ALREADY_RECORDING",
                "Dang co mot phien ghi am chay. Hay dung phien hien tai truoc.",
            ));
        }

        if let Ok(mut r) = manager.last_auto_stop_reason.lock() {
            *r = None;
        }
        let ts = now_unix_secs();
        let mode_clean = if mode == "video" { "video" } else { "audio" };
        let wav_path = meetings_dir.join(format!("app_{ts}.wav"));
        let mic_wav_path = if include_mic {
            Some(meetings_dir.join(format!("app_{ts}_mic.wav")))
        } else {
            None
        };
        let video_path = if mode_clean == "video" {
            Some(meetings_dir.join(format!("app_{ts}_vid.mkv")))
        } else {
            None
        };
        let final_path = meetings_dir.join(format!(
            "app_{ts}.{}",
            if mode_clean == "video" { "mp4" } else { "mp3" }
        ));

        let stop_flag = Arc::new(AtomicBool::new(false));
        let auto_stop_reason = Arc::new(Mutex::new(None));
        let wav_clone = wav_path.clone();
        let flag_clone = Arc::clone(&stop_flag);
        let level_clone = Arc::clone(&manager.audio_level);
        let reason_clone = Arc::clone(&auto_stop_reason);
        let root_pid = resolve_root_process_pid(pid);
        manager.audio_level.store(0, Ordering::Relaxed);
        manager.mic_audio_level.store(0, Ordering::Relaxed);

        let audio_thread = thread::spawn(move || {
            run_wasapi_capture_loop(
                WasapiSource::AppLoopback(root_pid),
                wav_clone,
                flag_clone,
                Some(level_clone),
                auto_stop_mins,
                silence_stop_mins,
                Some(reason_clone),
            );
        });

        let mic_thread = mic_wav_path.as_ref().map(|p| {
            let p_clone = p.clone();
            let flag = Arc::clone(&stop_flag);
            let mic_level = Arc::clone(&manager.mic_audio_level);
            thread::spawn(move || {
                run_wasapi_capture_loop(
                    WasapiSource::DefaultMic,
                    p_clone,
                    flag,
                    Some(mic_level),
                    auto_stop_mins,
                    0,
                    None,
                );
            })
        });

        let video_child = video_path.as_ref().and_then(|vp| {
            let target_hwnd = if hwnd > 0 {
                hwnd
            } else {
                resolve_window_hwnd(pid)
            };
            let mut cmd = new_ffmpeg_command();
            if target_hwnd > 0 && ffmpeg_supports_gfxcapture() {
                let filter = build_window_video_filter(target_hwnd);
                cmd.args([
                    "-y",
                    "-f",
                    "lavfi",
                    "-i",
                    &filter,
                    "-c:v",
                    "libx264",
                    "-preset",
                    "ultrafast",
                    "-crf",
                    "26",
                ]);
            } else {
                // Du phong gdigrab neu ffmpeg cu khong co filter gfxcapture
                let target = format!("title={}", window_title.trim());
                cmd.args([
                    "-y",
                    "-f",
                    "gdigrab",
                    "-framerate",
                    "12",
                    "-i",
                    &target,
                    "-vf",
                    "scale=trunc(iw/2)*2:trunc(ih/2)*2",
                    "-c:v",
                    "libx264",
                    "-preset",
                    "ultrafast",
                    "-crf",
                    "26",
                    "-pix_fmt",
                    "yuv420p",
                ]);
            }
            cmd.arg(vp)
                .stdin(Stdio::piped())
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .spawn()
                .ok()
        });

        *guard = Some(ActiveAppCapture {
            stop_flag,
            started_at: Instant::now(),
            source_kind: "app".to_string(),
            title: window_title.trim().to_string(),
            mode: mode_clean.to_string(),
            wav_path,
            mic_wav_path,
            video_path,
            final_path,
            auto_stop_reason,
            audio_thread: Some(audio_thread),
            mic_thread,
            video_child,
        });
        drop(guard);
        Ok(manager.status())
    }
}

pub fn stop_app_recording(manager: &MeetingManager) -> DomainResult<MeetingStopResultDto> {
    let cap_opt = manager
        .active_capture
        .lock()
        .map_err(|_| DomainError::unexpected("MEETING_LOCK", "Khong khoa duoc trang thai ghi am."))?
        .take();
    let Some(mut cap) = cap_opt else {
        return Err(DomainError::validation(
            "MEETING_NOT_RECORDING",
            "Khong co phien ghi am ung dung nao dang chay.",
        ));
    };

    cap.stop_flag.store(true, Ordering::Relaxed);
    if let Some(mut child) = cap.video_child.take() {
        if let Some(mut stdin) = child.stdin.take() {
            let _ = stdin.write_all(b"q\n");
            let _ = stdin.flush();
        }
        let deadline = Instant::now() + Duration::from_secs(4);
        loop {
            if matches!(child.try_wait(), Ok(Some(_))) {
                break;
            }
            if Instant::now() >= deadline {
                let _ = child.kill();
                let _ = child.wait();
                break;
            }
            thread::sleep(Duration::from_millis(80));
        }
    }
    if let Some(handle) = cap.audio_thread.take() {
        let _ = handle.join();
    }
    if let Some(handle) = cap.mic_thread.take() {
        let _ = handle.join();
    }
    manager.audio_level.store(0, Ordering::Relaxed);
    manager.mic_audio_level.store(0, Ordering::Relaxed);

    let duration_secs = cap.started_at.elapsed().as_secs();
    let reason = cap.auto_stop_reason.lock().ok().and_then(|r| r.clone());
    if let Ok(mut g) = manager.last_auto_stop_reason.lock() {
        *g = reason.clone();
    }

    // Mix mic neu co, sau do nen MP3 hoac ghep Video MP4
    let merged_audio_path = if let Some(ref mic_wav) = cap.mic_wav_path {
        if mic_wav.exists() && cap.wav_path.exists() {
            let mixed = cap.wav_path.with_file_name(format!(
                "{}_mixed.wav",
                cap.wav_path
                    .file_stem()
                    .and_then(|s| s.to_str())
                    .unwrap_or("app")
            ));
            let ok = new_ffmpeg_command()
                .args(["-y", "-i"])
                .arg(&cap.wav_path)
                .args(["-i"])
                .arg(mic_wav)
                .args([
                    "-filter_complex",
                    "amix=inputs=2:duration=longest:dropout_transition=0:normalize=0",
                ])
                .arg(&mixed)
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .status()
                .map(|s| s.success())
                .unwrap_or(false);
            if ok && mixed.exists() {
                let _ = fs::remove_file(&cap.wav_path);
                let _ = fs::remove_file(mic_wav);
                mixed
            } else {
                let _ = fs::remove_file(mic_wav);
                cap.wav_path.clone()
            }
        } else {
            cap.wav_path.clone()
        }
    } else {
        cap.wav_path.clone()
    };

    let output_path = if cap.mode == "video" {
        if let Some(ref vp) = cap.video_path {
            if vp.exists() && merged_audio_path.exists() {
                let ok = new_ffmpeg_command()
                    .args(["-y", "-i"])
                    .arg(vp)
                    .args(["-i"])
                    .arg(&merged_audio_path)
                    .args([
                        "-c:v",
                        "copy",
                        "-c:a",
                        "aac",
                        "-b:a",
                        "64k",
                        "-movflags",
                        "+faststart",
                        "-shortest",
                    ])
                    .arg(&cap.final_path)
                    .stdout(Stdio::null())
                    .stderr(Stdio::null())
                    .status()
                    .map(|s| s.success())
                    .unwrap_or(false);
                if ok && cap.final_path.exists() {
                    let _ = fs::remove_file(vp);
                    let _ = fs::remove_file(&merged_audio_path);
                    cap.final_path.clone()
                } else {
                    merged_audio_path
                }
            } else if vp.exists() {
                // Remux MKV tam sang MP4 faststart cho truong hop quay video khong am thanh
                let ok = new_ffmpeg_command()
                    .args(["-y", "-i"])
                    .arg(vp)
                    .args(["-c:v", "copy", "-movflags", "+faststart"])
                    .arg(&cap.final_path)
                    .stdout(Stdio::null())
                    .stderr(Stdio::null())
                    .status()
                    .map(|s| s.success())
                    .unwrap_or(false);
                if ok && cap.final_path.exists() {
                    let _ = fs::remove_file(vp);
                    cap.final_path.clone()
                } else {
                    vp.clone()
                }
            } else {
                merged_audio_path
            }
        } else {
            merged_audio_path
        }
    } else {
        let ok = new_ffmpeg_command()
            .args(["-y", "-i"])
            .arg(&merged_audio_path)
            .args(["-vn", "-ac", "1", "-ar", "16000", "-b:a", "48k"])
            .arg(&cap.final_path)
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .map(|s| s.success())
            .unwrap_or(false);
        if ok && cap.final_path.exists() {
            let _ = fs::remove_file(&merged_audio_path);
            cap.final_path.clone()
        } else {
            merged_audio_path
        }
    };

    let size_bytes = fs::metadata(&output_path).map(|m| m.len()).unwrap_or(0);
    let path_str = output_path.to_string_lossy().to_string();
    manager.set_last_saved(path_str.clone());
    manager.elapsed_secs.store(duration_secs, Ordering::Relaxed);

    Ok(MeetingStopResultDto {
        file_path: path_str,
        duration_secs,
        size_bytes,
        mode: cap.mode,
        source_kind: cap.source_kind,
        title: cap.title,
        auto_stop_reason: reason,
    })
}

fn mix_tab_media_with_mic(raw_media: &Path, mic_wav: &Path, mode: &str, out_media: &Path) -> bool {
    let mut cmd = new_ffmpeg_command();
    cmd.args(["-y", "-i"])
        .arg(raw_media)
        .args(["-i"])
        .arg(mic_wav)
        .args([
            "-filter_complex",
            "[0:a][1:a]amix=inputs=2:duration=first:dropout_transition=0:normalize=0[aout]",
        ]);
    if mode == "video" {
        cmd.args([
            "-map", "0:v?", "-map", "[aout]", "-c:v", "copy", "-c:a", "libopus", "-b:a", "96k",
        ]);
    } else {
        cmd.args(["-vn", "-map", "[aout]", "-c:a", "libopus", "-b:a", "64k"]);
    }
    let ok = cmd
        .arg(out_media)
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map(|s| s.success())
        .unwrap_or(false);
    ok && fs::metadata(out_media)
        .map(|m| m.len() > 0)
        .unwrap_or(false)
}

fn percent_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let (Some(h1), Some(h2)) = (hex_val(bytes[i + 1]), hex_val(bytes[i + 2])) {
                out.push((h1 << 4) | h2);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).to_string()
}

fn hex_val(b: u8) -> Option<u8> {
    match b {
        b'0'..=b'9' => Some(b - b'0'),
        b'a'..=b'f' => Some(b - b'a' + 10),
        b'A'..=b'F' => Some(b - b'A' + 10),
        _ => None,
    }
}

fn send_http_response(
    stream: &mut TcpStream,
    status: &str,
    content_type: &str,
    origin: Option<&str>,
    body: &str,
) {
    let cors = match origin.filter(|o| {
        let lower = o.trim().to_lowercase();
        !lower.is_empty()
            && (is_allowed_extension_origin(Some(o)) || lower == "http://127.0.0.1:47821")
    }) {
        Some(o) => format!("Access-Control-Allow-Origin: {o}\r\n"),
        None => String::new(),
    };
    let resp = format!(
        "HTTP/1.1 {status}\r\nContent-Type: {content_type}\r\nContent-Length: {}\r\n{cors}Access-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type, X-PlanFlow-Token, X-PlanFlow-Client, X-Meeting-Title, X-Meeting-Mode, X-Meeting-Duration, X-Meeting-Ext\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    let _ = stream.write_all(resp.as_bytes());
    let _ = stream.flush();
}

fn handle_bridge_client(
    mut stream: TcpStream,
    app_handle: &tauri::AppHandle,
    meetings_dir: &Path,
    manager: &MeetingManager,
) {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(30)));
    let mut reader = match stream.try_clone() {
        Ok(s) => BufReader::new(s),
        Err(_) => return,
    };

    let mut req_line = String::new();
    if reader.read_line(&mut req_line).unwrap_or(0) == 0 {
        return;
    }
    let mut parts = req_line.split_whitespace();
    let method = parts.next().unwrap_or("");
    let path = parts.next().unwrap_or("");

    let mut origin: Option<String> = None;
    let mut client_header: Option<String> = None;
    let mut range_header: Option<String> = None;
    let mut content_length: u64 = 0;
    let mut meeting_title = "Cuoc hop 1-Tab".to_string();
    let mut meeting_mode = "audio".to_string();
    let mut meeting_duration: u64 = 0;
    let mut meeting_ext = "webm".to_string();

    loop {
        let mut line = String::new();
        if reader.read_line(&mut line).unwrap_or(0) == 0 {
            break;
        }
        let trimmed = line.trim_end_matches(&['\r', '\n'][..]);
        if trimmed.is_empty() {
            break;
        }
        if let Some((k, v)) = trimmed.split_once(':') {
            let key = k.trim().to_lowercase();
            let val = v.trim();
            match key.as_str() {
                "origin" => origin = Some(val.to_string()),
                "x-planflow-client" => client_header = Some(val.to_string()),
                "range" => range_header = Some(val.to_string()),
                "content-length" => content_length = val.parse().unwrap_or(0),
                "x-meeting-title" => meeting_title = percent_decode(val),
                "x-meeting-mode" => {
                    meeting_mode = if val == "video" { "video" } else { "audio" }.to_string()
                }
                "x-meeting-duration" => meeting_duration = val.parse().unwrap_or(0),
                "x-meeting-ext" => meeting_ext = sanitize_media_ext(val),
                _ => {}
            }
        }
    }

    if method == "GET" && path.starts_with("/api/meeting/media/") {
        let token_ok = query_param(path, "token") == Some(manager.bridge_token());
        if !token_ok {
            send_http_response(
                &mut stream,
                "403 Forbidden",
                "text/plain",
                None,
                "forbidden",
            );
            return;
        }
        let path_only = path.split_once('?').map(|(p, _)| p).unwrap_or(path);
        let file_name = path_only.strip_prefix("/api/meeting/media/").unwrap_or("");
        serve_media_file(stream, meetings_dir, file_name, range_header.as_deref());
        return;
    }

    let origin_ref = origin.as_deref();
    if method == "OPTIONS" {
        if is_allowed_extension_origin(origin_ref)
            || origin_ref.map(|o| o.trim().to_lowercase())
                == Some("http://127.0.0.1:47821".to_string())
        {
            send_http_response(&mut stream, "204 No Content", "text/plain", origin_ref, "");
        } else {
            send_http_response(
                &mut stream,
                "403 Forbidden",
                "application/json",
                None,
                r#"{"ok":false}"#,
            );
        }
        return;
    }

    if !is_allowed_bridge_request(method, origin_ref, client_header.as_deref()) {
        send_http_response(
            &mut stream,
            "403 Forbidden",
            "application/json",
            None,
            r#"{"ok":false,"error":"origin_or_token_not_allowed"}"#,
        );
        return;
    }

    match (method, path) {
        ("GET", "/api/meeting/command") => {
            let cmd = if manager.take_tab_stop() {
                r#"{"ok":true,"command":"stop"}"#
            } else {
                r#"{"ok":true,"command":"none"}"#
            };
            send_http_response(&mut stream, "200 OK", "application/json", origin_ref, cmd);
        }
        ("GET", "/api/meeting/health") => {
            manager.set_extension_ping();
            let body = serde_json::json!({
                "ok": true,
                "app": "planflow",
                "include_mic": manager.include_mic(),
            })
            .to_string();
            send_http_response(&mut stream, "200 OK", "application/json", origin_ref, &body);
        }
        ("POST", "/api/meeting/state") => {
            let capped = content_length.min(16_384) as usize;
            let mut body = vec![0u8; capped];
            if capped > 0 && reader.read_exact(&mut body).is_err() {
                send_http_response(
                    &mut stream,
                    "400 Bad Request",
                    "application/json",
                    origin_ref,
                    r#"{"ok":false}"#,
                );
                return;
            }
            if let Ok(val) = serde_json::from_slice::<serde_json::Value>(&body) {
                let active = val
                    .get("active")
                    .and_then(serde_json::Value::as_bool)
                    .unwrap_or(false);
                let title = val
                    .get("tab_title")
                    .and_then(serde_json::Value::as_str)
                    .unwrap_or("")
                    .to_string();
                let elapsed = val
                    .get("elapsed_secs")
                    .and_then(serde_json::Value::as_u64)
                    .unwrap_or(0);
                let audio_level = val
                    .get("audio_level")
                    .and_then(serde_json::Value::as_u64)
                    .map(|v| u8::try_from(v.min(100)).unwrap_or(100))
                    .unwrap_or(0);
                let include_mic_opt = val.get("include_mic").and_then(serde_json::Value::as_bool);
                if active {
                    let effective_mic = include_mic_opt.unwrap_or_else(|| manager.include_mic());
                    if let Some(m) = include_mic_opt {
                        manager.set_include_mic(m);
                    }
                    if effective_mic {
                        manager.start_tab_mic_capture(meetings_dir);
                    }
                } else if let Some(leftover) = manager.finish_tab_mic_capture() {
                    let _ = fs::remove_file(leftover);
                }
                manager.update_extension_state(active, title, elapsed, audio_level);
            }
            send_http_response(
                &mut stream,
                "200 OK",
                "application/json",
                origin_ref,
                r#"{"ok":true}"#,
            );
        }
        ("POST", "/api/meeting/upload") => {
            if content_length == 0 || content_length > MAX_EXTENSION_UPLOAD_BYTES {
                send_http_response(
                    &mut stream,
                    "413 Payload Too Large",
                    "application/json",
                    origin_ref,
                    r#"{"ok":false,"error":"invalid_size"}"#,
                );
                return;
            }
            if fs::create_dir_all(meetings_dir).is_err() {
                send_http_response(
                    &mut stream,
                    "500 Internal Server Error",
                    "application/json",
                    origin_ref,
                    r#"{"ok":false,"error":"dir_error"}"#,
                );
                return;
            }
            let ts = now_unix_secs();
            let raw_path = meetings_dir.join(format!("tab_{ts}.{meeting_ext}"));
            let mut file = match File::create(&raw_path) {
                Ok(f) => f,
                Err(_) => {
                    send_http_response(
                        &mut stream,
                        "500 Internal Server Error",
                        "application/json",
                        origin_ref,
                        r#"{"ok":false,"error":"create_error"}"#,
                    );
                    return;
                }
            };
            let copied = std::io::copy(&mut reader.take(content_length), &mut file).unwrap_or(0);
            let _ = file.flush();
            drop(file);
            if copied == 0 {
                let _ = fs::remove_file(&raw_path);
                if let Some(leftover) = manager.finish_tab_mic_capture() {
                    let _ = fs::remove_file(leftover);
                }
                send_http_response(
                    &mut stream,
                    "400 Bad Request",
                    "application/json",
                    origin_ref,
                    r#"{"ok":false,"error":"empty_upload"}"#,
                );
                return;
            }
            // Neu da bat Thu kem Mic, dung luong Mic WASAPI va tron vao ban ghi 1-Tab
            let final_path = if let Some(mic_wav) = manager.finish_tab_mic_capture() {
                let mixed_path = meetings_dir.join(format!("tab_{ts}_mix.{meeting_ext}"));
                if mix_tab_media_with_mic(&raw_path, &mic_wav, &meeting_mode, &mixed_path) {
                    let _ = fs::remove_file(&raw_path);
                    let _ = fs::remove_file(&mic_wav);
                    mixed_path
                } else {
                    let _ = fs::remove_file(&mic_wav);
                    raw_path
                }
            } else {
                raw_path
            };
            let path_str = final_path.to_string_lossy().to_string();
            manager.update_extension_state(false, String::new(), 0, 0);
            manager.set_last_saved(path_str.clone());
            let _ = app_handle.emit(
                "planflow:meeting-tab-uploaded",
                TabUploadedEvent {
                    file_path: path_str.clone(),
                    title: meeting_title,
                    mode: meeting_mode,
                    duration_secs: meeting_duration,
                },
            );
            let resp_body = serde_json::json!({ "ok": true, "file_path": path_str }).to_string();
            send_http_response(
                &mut stream,
                "200 OK",
                "application/json",
                origin_ref,
                &resp_body,
            );
        }
        _ => send_http_response(
            &mut stream,
            "404 Not Found",
            "application/json",
            origin_ref,
            r#"{"ok":false}"#,
        ),
    }
}

pub fn spawn_extension_bridge(
    app_handle: tauri::AppHandle,
    meetings_dir: PathBuf,
    manager: Arc<MeetingManager>,
) {
    thread::spawn(move || {
        let Ok(listener) = TcpListener::bind(EXTENSION_BRIDGE_ADDR) else {
            eprintln!("Meeting extension bridge skipped: port 47821 busy");
            return;
        };
        for incoming in listener.incoming().flatten() {
            let app_clone = app_handle.clone();
            let dir_clone = meetings_dir.clone();
            let mgr_clone = Arc::clone(&manager);
            thread::spawn(move || {
                handle_bridge_client(incoming, &app_clone, &dir_clone, &mgr_clone);
            });
        }
    });
}

fn probe_duration_secs(path: &Path) -> u64 {
    let mut cmd = Command::new("ffprobe");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    let out = cmd
        .args([
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
        ])
        .arg(path)
        .output();
    match out {
        Ok(o) => String::from_utf8_lossy(&o.stdout)
            .trim()
            .parse::<f64>()
            .map(|d| d.max(0.0).round() as u64)
            .unwrap_or(0),
        Err(_) => 0,
    }
}

pub fn list_meeting_records_with_settings(
    settings: &dyn planflow_settings_backup_application::SettingsModuleApi,
) -> DomainResult<Vec<MeetingRecordDto>> {
    let raw = settings.get_workspace_blob(MEETINGS_BLOB_KEY)?;
    let Some(json) = raw else {
        return Ok(Vec::new());
    };
    let parsed = serde_json::from_str::<Vec<MeetingRecordDto>>(&json).unwrap_or_default();
    Ok(parsed)
}

pub fn list_meeting_records(state: &AppState) -> DomainResult<Vec<MeetingRecordDto>> {
    list_meeting_records_with_settings(state.settings.as_ref())
}

fn save_meeting_records_with_settings(
    settings: &dyn planflow_settings_backup_application::SettingsModuleApi,
    records: &[MeetingRecordDto],
) -> DomainResult<()> {
    let json = serde_json::to_string(records).map_err(|err| {
        DomainError::unexpected(
            "MEETING_SERIALIZE",
            format!("Khong luu duoc danh sach hop: {err}"),
        )
    })?;
    settings.set_workspace_blob(MEETINGS_BLOB_KEY, &json)
}

pub fn delete_meeting_record(state: &AppState, id: &str) -> DomainResult<()> {
    let mut records = list_meeting_records(state)?;
    records.retain(|r| r.id != id);
    save_meeting_records_with_settings(state.settings.as_ref(), &records)
}

struct MeetingAnalysisOutput {
    detected_industry: String,
    note_summary: String,
    key_decisions: Vec<String>,
    action_items: Vec<MeetingActionItemDto>,
    detailed_topics: Vec<MeetingTopicDetailDto>,
    transcript: Vec<MeetingTranscriptSegmentDto>,
    provider_used: String,
    title_suggestion: String,
}

// Dung chung cho tao moi va boc bang lai (reprocess) de khong lap code FFmpeg + Gemini
#[allow(clippy::too_many_arguments)]
fn transcribe_and_build_minutes(
    media_path: &Path,
    ai_review: &dyn planflow_ai_review_application::AiReviewModuleApi,
    safe_title: &str,
    duration_secs: u64,
    source_label: &str,
    industry_context: &str,
    custom_instructions: &str,
) -> DomainResult<MeetingAnalysisOutput> {
    let chunk_dir = std::env::temp_dir().join(format!(
        "planflow_meeting_chunks_{}_{}",
        now_unix_secs(),
        uuid::Uuid::new_v4().simple()
    ));
    fs::create_dir_all(&chunk_dir).map_err(|err| {
        DomainError::unexpected(
            "MEETING_CHUNK_DIR",
            format!("Khong tao duoc thu muc tam: {err}"),
        )
    })?;
    let chunk_pattern = chunk_dir.join("chunk_%03d.mp3");
    let ffmpeg_status = new_ffmpeg_command()
        .args(["-y", "-i"])
        .arg(media_path)
        .args([
            "-vn",
            "-ac",
            "1",
            "-ar",
            "16000",
            "-b:a",
            "48k",
            "-f",
            "segment",
            "-segment_time",
            &CHUNK_SECONDS.to_string(),
        ])
        .arg(&chunk_pattern)
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status();

    let mut chunk_files: Vec<PathBuf> = Vec::new();
    if ffmpeg_status.map(|s| s.success()).unwrap_or(false) {
        if let Ok(entries) = fs::read_dir(&chunk_dir) {
            for entry in entries.flatten() {
                let p = entry.path();
                if p.extension().and_then(|e| e.to_str()) == Some("mp3") {
                    chunk_files.push(p);
                }
            }
        }
        chunk_files.sort();
    }

    let industry_opt = {
        let t = industry_context.trim();
        if t.is_empty() {
            None
        } else {
            Some(t)
        }
    };
    let custom_opt = {
        let t = custom_instructions.trim();
        if t.is_empty() {
            None
        } else {
            Some(t)
        }
    };

    let mut all_segments: Vec<MeetingTranscriptSegmentDto> = Vec::new();
    let mut detected_industry = String::new();
    let mut provider_used = "offline:heuristic".to_string();

    if chunk_files.is_empty() {
        let raw_bytes = fs::read(media_path).unwrap_or_default();
        if !raw_bytes.is_empty() && raw_bytes.len() <= 18 * 1024 * 1024 {
            let b64 = BASE64_STANDARD.encode(raw_bytes);
            let mime = match media_path
                .extension()
                .and_then(|e| e.to_str())
                .unwrap_or("mp3")
            {
                "wav" => "audio/wav",
                "m4a" => "audio/mp4",
                "webm" => "audio/webm",
                "ogg" => "audio/ogg",
                _ => "audio/mp3",
            };
            let res =
                ai_review.transcribe_meeting_chunk(0, 0, mime, &b64, industry_opt, custom_opt);
            let _ = fs::remove_dir_all(&chunk_dir);
            let chunk_res = res?;
            detected_industry = chunk_res.detected_industry;
            provider_used = chunk_res.provider_used;
            all_segments = chunk_res.segments;
        } else {
            let _ = fs::remove_dir_all(&chunk_dir);
        }
    } else {
        for (idx, chunk_path) in chunk_files.iter().enumerate() {
            let bytes = match fs::read(chunk_path) {
                Ok(b) if !b.is_empty() => b,
                _ => continue,
            };
            let b64 = BASE64_STANDARD.encode(bytes);
            let offset_secs = u64::try_from(idx)
                .unwrap_or(0)
                .saturating_mul(CHUNK_SECONDS);
            let chunk_res = match ai_review.transcribe_meeting_chunk(
                u32::try_from(idx).unwrap_or(0),
                offset_secs,
                "audio/mp3",
                &b64,
                industry_opt,
                custom_opt,
            ) {
                Ok(r) => r,
                Err(err) => {
                    let _ = fs::remove_dir_all(&chunk_dir);
                    return Err(err);
                }
            };
            if detected_industry.is_empty() && !chunk_res.detected_industry.trim().is_empty() {
                detected_industry = chunk_res.detected_industry;
            }
            provider_used = chunk_res.provider_used;
            all_segments.extend(chunk_res.segments);
        }
        let _ = fs::remove_dir_all(&chunk_dir);
    }

    // Neu Gemini AI da chay that nhung ban ghi im lang (khong nghe loi noi), giu nguyen provider_used va thong bao trung thuc
    if all_segments.is_empty() && !provider_used.starts_with("offline") {
        let final_ind = industry_opt.map(ToOwned::to_owned).unwrap_or_else(|| {
            let d = detected_industry.trim();
            if d.is_empty() {
                "Không có lời nói".to_string()
            } else {
                d.to_string()
            }
        });
        return Ok(MeetingAnalysisOutput {
            detected_industry: final_ind,
            note_summary: "Gemini AI đã kiểm tra bản ghi nhưng không nghe thấy lời nói rõ (tệp âm thanh im lặng hoặc quá nhỏ). Hãy kiểm tra cửa sổ/tab cuộc họp đang phát tiếng hoặc bật Mic rồi thử ghi lại.".to_string(),
            key_decisions: Vec::new(),
            action_items: Vec::new(),
            detailed_topics: Vec::new(),
            transcript: Vec::new(),
            provider_used,
            title_suggestion: safe_title.to_string(),
        });
    }

    let minutes = ai_review.synthesize_meeting_minutes(
        safe_title,
        &detected_industry,
        duration_secs,
        source_label,
        &all_segments,
        industry_opt,
        custom_opt,
    )?;

    Ok(MeetingAnalysisOutput {
        detected_industry: minutes.detected_industry,
        note_summary: minutes.note_summary,
        key_decisions: minutes.key_decisions,
        action_items: minutes.action_items,
        detailed_topics: minutes.detailed_topics,
        transcript: all_segments,
        provider_used: if !minutes.provider_used.is_empty() {
            minutes.provider_used
        } else {
            provider_used
        },
        title_suggestion: if minutes.title.trim().is_empty() {
            safe_title.to_string()
        } else {
            sanitize_meeting_title(&minutes.title)
        },
    })
}

pub fn process_meeting_recording(
    meetings_dir: &Path,
    ai_review: &dyn planflow_ai_review_application::AiReviewModuleApi,
    settings: &dyn planflow_settings_backup_application::SettingsModuleApi,
    req: MeetingProcessRequest,
) -> DomainResult<MeetingRecordDto> {
    fs::create_dir_all(meetings_dir).map_err(|err| {
        DomainError::unexpected(
            "MEETING_DIR_CREATE",
            format!("Khong tao duoc thu muc meetings: {err}"),
        )
    })?;

    let media_path = if let Some(ref p) = req.file_path {
        let candidate = PathBuf::from(p.trim());
        if !candidate.exists() {
            return Err(DomainError::not_found(
                "MEETING_MEDIA_MISSING",
                "Khong tim thay tep ghi am/video de boc bang.",
            ));
        }
        candidate
    } else if let Some(ref b64) = req.base64_data {
        let bytes = BASE64_STANDARD.decode(b64.trim()).map_err(|err| {
            DomainError::validation(
                "MEETING_BASE64_INVALID",
                format!("Tep tai len loi dinh dang: {err}"),
            )
        })?;
        if bytes.is_empty() || u64::try_from(bytes.len()).unwrap_or(u64::MAX) > MAX_IMPORT_BYTES {
            return Err(DomainError::validation(
                "MEETING_FILE_SIZE",
                "Tep ghi am/video trong hoac vuot gioi han 200 MB.",
            ));
        }
        let ext = req
            .file_name
            .as_deref()
            .and_then(|n| Path::new(n).extension().and_then(|e| e.to_str()))
            .map(sanitize_media_ext)
            .unwrap_or_else(|| "mp3".to_string());
        let saved = meetings_dir.join(format!("import_{}.{}", now_unix_secs(), ext));
        fs::write(&saved, bytes).map_err(|err| {
            DomainError::unexpected(
                "MEETING_SAVE_IMPORT",
                format!("Khong luu duoc tep nhap: {err}"),
            )
        })?;
        saved
    } else {
        return Err(DomainError::validation(
            "MEETING_NO_INPUT",
            "Can cung cap tep ghi am hoac video de xu ly.",
        ));
    };

    let duration_secs = req
        .duration_secs
        .filter(|d| *d > 0)
        .unwrap_or_else(|| probe_duration_secs(&media_path));

    let candidate_key = req
        .file_path
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned);
    if let Some(ref key) = candidate_key {
        let existing = list_meeting_records_with_settings(settings)?;
        if let Some(found) = existing
            .into_iter()
            .find(|r| r.media_path.as_deref() == Some(key.as_str()))
        {
            return Ok(found);
        }
    }

    let safe_title = sanitize_meeting_title(&req.title);
    let analysis = transcribe_and_build_minutes(
        &media_path,
        ai_review,
        &safe_title,
        duration_secs,
        &req.source_label,
        &req.industry_context,
        &req.custom_instructions,
    )?;

    let record = MeetingRecordDto {
        id: uuid::Uuid::new_v4().to_string(),
        title: analysis.title_suggestion,
        created_at_iso: backup::today_vn_iso(),
        duration_secs,
        mode: if req.mode == "video" {
            "video".to_string()
        } else {
            "audio".to_string()
        },
        source_kind: req.source_kind,
        source_label: req.source_label,
        media_path: Some(media_path.to_string_lossy().to_string()),
        detected_industry: analysis.detected_industry,
        industry_input: req.industry_context.trim().to_string(),
        custom_instructions: req.custom_instructions.trim().to_string(),
        note_summary: analysis.note_summary,
        key_decisions: analysis.key_decisions,
        action_items: analysis.action_items,
        detailed_topics: analysis.detailed_topics,
        transcript: analysis.transcript,
        provider_used: analysis.provider_used,
    };

    let mut records = list_meeting_records_with_settings(settings)?;
    records.insert(0, record.clone());
    records.truncate(MAX_MEETING_RECORDS);
    save_meeting_records_with_settings(settings, &records)?;

    Ok(record)
}

pub fn reprocess_meeting_record(
    meetings_dir: &Path,
    ai_review: &dyn planflow_ai_review_application::AiReviewModuleApi,
    settings: &dyn planflow_settings_backup_application::SettingsModuleApi,
    id: &str,
    industry_context: &str,
    custom_instructions: &str,
) -> DomainResult<MeetingRecordDto> {
    let mut records = list_meeting_records_with_settings(settings)?;
    let Some(pos) = records.iter().position(|r| r.id == id) else {
        return Err(DomainError::not_found(
            "MEETING_NOT_FOUND",
            "Không tìm thấy biên bản cuộc họp để bóc băng lại.",
        ));
    };
    let existing = records[pos].clone();
    let Some(ref raw_path) = existing.media_path else {
        return Err(DomainError::not_found(
            "MEETING_MEDIA_MISSING",
            "Biên bản này không còn tệp âm thanh/video gốc để bóc băng lại.",
        ));
    };
    let media_path = PathBuf::from(raw_path.trim());
    if !media_path.exists() {
        return Err(DomainError::not_found(
            "MEETING_MEDIA_MISSING",
            "Không tìm thấy tệp âm thanh/video gốc trên máy.",
        ));
    }
    let _ = meetings_dir;
    let duration_secs = if existing.duration_secs > 0 {
        existing.duration_secs
    } else {
        probe_duration_secs(&media_path)
    };
    let safe_title = sanitize_meeting_title(&existing.title);
    let analysis = transcribe_and_build_minutes(
        &media_path,
        ai_review,
        &safe_title,
        duration_secs,
        &existing.source_label,
        industry_context,
        custom_instructions,
    )?;

    let updated = MeetingRecordDto {
        duration_secs,
        detected_industry: analysis.detected_industry,
        industry_input: industry_context.trim().to_string(),
        custom_instructions: custom_instructions.trim().to_string(),
        note_summary: analysis.note_summary,
        key_decisions: analysis.key_decisions,
        action_items: analysis.action_items,
        detailed_topics: analysis.detailed_topics,
        transcript: analysis.transcript,
        provider_used: analysis.provider_used,
        ..existing
    };
    records[pos] = updated.clone();
    save_meeting_records_with_settings(settings, &records)?;
    Ok(updated)
}

fn ooxml_cell(
    text: &str,
    bold: bool,
    fill_hex: Option<&str>,
    color_hex: &str,
    width_dxa: u32,
) -> String {
    let shd = fill_hex
        .map(|h| format!(r#"<w:shd w:val="clear" w:color="auto" w:fill="{h}"/>"#))
        .unwrap_or_default();
    let b = if bold { "<w:b/>" } else { "" };
    format!(
        r#"<w:tc><w:tcPr><w:tcW w:w="{width_dxa}" w:type="dxa"/>{shd}</w:tcPr><w:p><w:pPr><w:spacing w:before="60" w:after="60"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>{b}<w:color w:val="{color_hex}"/><w:sz w:val="20"/></w:rPr><w:t xml:space="preserve">{}</w:t></w:r></w:p></w:tc>"#,
        converter::escape_xml(text)
    )
}

fn ooxml_table_borders() -> &'static str {
    r#"<w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="DCD4C6"/><w:left w:val="single" w:sz="4" w:space="0" w:color="DCD4C6"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="DCD4C6"/><w:right w:val="single" w:sz="4" w:space="0" w:color="DCD4C6"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="DCD4C6"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="DCD4C6"/></w:tblBorders>"#
}

fn ooxml_heading(text: &str) -> String {
    format!(
        r#"<w:p><w:pPr><w:spacing w:before="200" w:after="80"/><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="4" w:color="DCD4C6"/></w:pBdr></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:b/><w:color w:val="C96442"/><w:sz w:val="25"/></w:rPr><w:t xml:space="preserve">{}</w:t></w:r></w:p>"#,
        converter::escape_xml(text)
    )
}

fn ooxml_paragraph(text: &str, size_half_pt: u32, color_hex: &str, bold: bool) -> String {
    let b = if bold { "<w:b/>" } else { "" };
    format!(
        r#"<w:p><w:pPr><w:spacing w:after="80"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>{b}<w:color w:val="{color_hex}"/><w:sz w:val="{size_half_pt}"/></w:rPr><w:t xml:space="preserve">{}</w:t></w:r></w:p>"#,
        converter::escape_xml(text)
    )
}

// Xuat bien ban hop chi tiet ra tep Word .docx chuan OOXML thuan Rust (bang thong tin, chu de, phan cong va phu luc moc gio)
pub fn build_meeting_docx_bytes(record: &MeetingRecordDto) -> DomainResult<Vec<u8>> {
    let content_types = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>"#;
    let root_rels = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>"#;
    let doc_rels = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>"#;

    let mut body = String::new();
    body.push_str(&ooxml_paragraph(
        "BIÊN BẢN CUỘC HỌP CHI TIẾT",
        34,
        "185ABD",
        true,
    ));
    body.push_str(&ooxml_paragraph(&record.title, 28, "2D2A24", true));
    body.push_str(&ooxml_paragraph(
        &format!(
            "Tạo tự động bởi PlanFlow • Nhà cung cấp AI: {}",
            record.provider_used
        ),
        18,
        "6E675B",
        false,
    ));

    // Bang thong tin cuoc hop
    let dur_text = format_timestamp_secs(record.duration_secs);
    let mode_text = if record.mode == "video" {
        "Video + Âm thanh (.mp4)"
    } else {
        "Chỉ ghi âm (.mp3)"
    };
    let ind_text = if record.industry_input.trim().is_empty() {
        format!("{} (AI tự động phân loại)", record.detected_industry)
    } else {
        format!("{} (người dùng chỉ định)", record.industry_input)
    };
    body.push_str(&format!(
        "<w:tbl><w:tblPr><w:tblW w:w=\"9000\" w:type=\"dxa\"/>{}</w:tblPr>",
        ooxml_table_borders()
    ));
    for (label, val) in [
        ("Tên cuộc họp", record.title.as_str()),
        ("Ngày tạo", record.created_at_iso.as_str()),
        ("Thời lượng", dur_text.as_str()),
        ("Nguồn ghi & Cách ly", record.source_label.as_str()),
        ("Chế độ ghi", mode_text),
        ("Ngành / Ngữ cảnh AI", ind_text.as_str()),
    ] {
        body.push_str("<w:tr>");
        body.push_str(&ooxml_cell(label, true, Some("F4EFE6"), "2D2A24", 2600));
        body.push_str(&ooxml_cell(val, false, None, "2D2A24", 6400));
        body.push_str("</w:tr>");
    }
    body.push_str("</w:tbl>");

    body.push_str(&ooxml_heading("1. Tóm tắt tổng quan"));
    body.push_str(&ooxml_paragraph(&record.note_summary, 22, "2D2A24", false));

    body.push_str(&ooxml_heading("2. Diễn biến chi tiết theo từng chủ đề"));
    if record.detailed_topics.is_empty() {
        body.push_str(&ooxml_paragraph(
            "Không có mục chi tiết riêng.",
            21,
            "6E675B",
            false,
        ));
    } else {
        for topic in &record.detailed_topics {
            let head = if topic.time_range.trim().is_empty() {
                topic.heading.clone()
            } else {
                format!("{} ({})", topic.heading, topic.time_range)
            };
            body.push_str(&ooxml_paragraph(&head, 22, "185ABD", true));
            for line in topic.details.lines() {
                if !line.trim().is_empty() {
                    body.push_str(&ooxml_paragraph(line.trim(), 21, "2D2A24", false));
                }
            }
        }
    }

    body.push_str(&ooxml_heading("3. Các quyết định & ý chính đã chốt"));
    if record.key_decisions.is_empty() {
        body.push_str(&ooxml_paragraph(
            "Chưa ghi nhận quyết định riêng.",
            21,
            "6E675B",
            false,
        ));
    } else {
        for dec in &record.key_decisions {
            body.push_str(&ooxml_paragraph(&format!("• {dec}"), 21, "2D2A24", false));
        }
    }

    body.push_str(&ooxml_heading("4. Bảng phân công công việc"));
    if record.action_items.is_empty() {
        body.push_str(&ooxml_paragraph(
            "Không có đầu việc cần phân công.",
            21,
            "6E675B",
            false,
        ));
    } else {
        body.push_str(&format!(
            "<w:tbl><w:tblPr><w:tblW w:w=\"9000\" w:type=\"dxa\"/>{}</w:tblPr>",
            ooxml_table_borders()
        ));
        body.push_str("<w:tr>");
        body.push_str(&ooxml_cell("STT", true, Some("EBE6DC"), "2D2A24", 700));
        body.push_str(&ooxml_cell(
            "Đầu việc cụ thể",
            true,
            Some("EBE6DC"),
            "2D2A24",
            4400,
        ));
        body.push_str(&ooxml_cell(
            "Phụ trách",
            true,
            Some("EBE6DC"),
            "2D2A24",
            1600,
        ));
        body.push_str(&ooxml_cell("Hạn", true, Some("EBE6DC"), "2D2A24", 1400));
        body.push_str(&ooxml_cell("Mức", true, Some("EBE6DC"), "2D2A24", 900));
        body.push_str("</w:tr>");
        for (idx, item) in record.action_items.iter().enumerate() {
            body.push_str("<w:tr>");
            body.push_str(&ooxml_cell(
                &(idx + 1).to_string(),
                false,
                None,
                "2D2A24",
                700,
            ));
            body.push_str(&ooxml_cell(&item.title, false, None, "2D2A24", 4400));
            body.push_str(&ooxml_cell(&item.owner, false, None, "2D2A24", 1600));
            body.push_str(&ooxml_cell(&item.due_date, false, None, "2D2A24", 1400));
            body.push_str(&ooxml_cell(&item.priority, true, None, "C96442", 900));
            body.push_str("</w:tr>");
        }
        body.push_str("</w:tbl>");
    }

    body.push_str(&ooxml_heading(
        "5. Phụ lục: Bản bóc băng đầy đủ có mốc thời gian",
    ));
    if record.transcript.is_empty() {
        body.push_str(&ooxml_paragraph(
            "Không có lời thoại bóc băng.",
            20,
            "6E675B",
            false,
        ));
    } else {
        for seg in &record.transcript {
            body.push_str(&format!(
                r#"<w:p><w:pPr><w:spacing w:after="60"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:b/><w:color w:val="185ABD"/><w:sz w:val="19"/></w:rPr><w:t xml:space="preserve">[{}] </w:t></w:r><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:b/><w:color w:val="2D2A24"/><w:sz w:val="20"/></w:rPr><w:t xml:space="preserve">{}: </w:t></w:r><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:color w:val="2D2A24"/><w:sz w:val="20"/></w:rPr><w:t xml:space="preserve">{}</w:t></w:r></w:p>"#,
                converter::escape_xml(&seg.timestamp),
                converter::escape_xml(&seg.speaker),
                converter::escape_xml(&seg.text)
            ));
        }
    }

    let document_xml = format!(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    {body}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1200" w:right="1200" w:bottom="1200" w:left="1200"/>
    </w:sectPr>
  </w:body>
</w:document>"#
    );

    let mut buf = Cursor::new(Vec::new());
    {
        let mut zip = ZipWriter::new(&mut buf);
        let opts =
            SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);
        for (name, content) in [
            ("[Content_Types].xml", content_types),
            ("_rels/.rels", root_rels),
            ("word/_rels/document.xml.rels", doc_rels),
            ("word/document.xml", document_xml.as_str()),
        ] {
            zip.start_file(name, opts).map_err(|err| {
                DomainError::unexpected("MEETING_DOCX_ENTRY", format!("Tao entry .docx loi: {err}"))
            })?;
            zip.write_all(content.as_bytes()).map_err(|err| {
                DomainError::unexpected(
                    "MEETING_DOCX_WRITE",
                    format!("Ghi noi dung .docx loi: {err}"),
                )
            })?;
        }
        zip.finish().map_err(|err| {
            DomainError::unexpected("MEETING_DOCX_FINISH", format!("Hoan tat .docx loi: {err}"))
        })?;
    }
    Ok(buf.into_inner())
}

pub fn export_meeting_to_docx(record: &MeetingRecordDto) -> DomainResult<ConvertFileResultDto> {
    let started = Instant::now();
    let dir = converter::default_output_dir();
    let stem = format!("Bien-ban-hop-{}", record.title);
    let out_path = converter::unique_output_path(&dir, &stem, "docx");
    let bytes = build_meeting_docx_bytes(record)?;
    fs::write(&out_path, &bytes).map_err(|err| {
        DomainError::unexpected("MEETING_DOCX_SAVE", format!("Khong luu duoc .docx: {err}"))
    })?;
    Ok(ConvertFileResultDto {
        output_name: out_path
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| "bien-ban-hop.docx".to_string()),
        output_path: out_path.to_string_lossy().to_string(),
        size_bytes: u64::try_from(bytes.len()).unwrap_or(0),
        engine_used: "Rust docx-native (Meeting)".to_string(),
        duration_ms: u64::try_from(started.elapsed().as_millis()).unwrap_or(0),
    })
}

pub fn resolve_extension_dir() -> Option<PathBuf> {
    let mut candidates = Vec::new();
    if let Ok(cwd) = std::env::current_dir() {
        candidates.push(cwd.join("extensions").join("planflow-tab-recorder"));
        if let Some(parent) = cwd.parent() {
            candidates.push(parent.join("extensions").join("planflow-tab-recorder"));
        }
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            candidates.push(dir.join("extensions").join("planflow-tab-recorder"));
        }
        // Duyet nguoc toi da 4 cap tu target/release/planflow.exe de tim thu muc extensions o goc repo
        for ancestor in exe.ancestors().skip(1).take(4) {
            candidates.push(ancestor.join("extensions").join("planflow-tab-recorder"));
        }
    }
    candidates.into_iter().find(|p| p.exists())
}

pub fn get_extension_info() -> ExtensionInfoDto {
    match resolve_extension_dir() {
        Some(path) => ExtensionInfoDto {
            folder_path: Some(path.to_string_lossy().to_string()),
            exists: true,
        },
        None => ExtensionInfoDto {
            folder_path: None,
            exists: false,
        },
    }
}

pub fn open_extension_folder() -> DomainResult<String> {
    let dir = resolve_extension_dir().ok_or_else(|| {
        DomainError::not_found(
            "MEETING_EXT_DIR_MISSING",
            "Khong tim thay thu muc extensions/planflow-tab-recorder.",
        )
    })?;
    let path_str = dir.to_string_lossy().to_string();
    converter::open_path_in_explorer(&path_str)?;
    Ok(path_str)
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used)]
mod tests {
    use super::*;

    #[test]
    fn find_root_pid_in_table_walks_up_same_process_name_tree() {
        let procs = vec![
            (100, 1, "explorer.exe".to_string()),
            (200, 100, "msedge.exe".to_string()),
            (300, 200, "msedge.exe".to_string()),
            (400, 300, "MSEdge.exe".to_string()),
            (500, 100, "Zoom.exe".to_string()),
        ];
        assert_eq!(find_root_pid_in_table(400, &procs), 200);
        assert_eq!(find_root_pid_in_table(200, &procs), 200);
        assert_eq!(find_root_pid_in_table(500, &procs), 500);
        assert_eq!(find_root_pid_in_table(999, &procs), 999);
    }

    #[test]
    fn extension_audio_level_propagates_to_status_only_while_recording() {
        let mgr = MeetingManager::new();
        mgr.update_extension_state(true, "Google Meet".to_string(), 12, 68);
        let st_rec = mgr.status();
        assert!(st_rec.extension_connected);
        assert!(st_rec.extension_recording);
        assert_eq!(st_rec.audio_level, 68);

        mgr.update_extension_state(false, String::new(), 0, 55);
        let st_idle = mgr.status();
        assert!(st_idle.extension_connected);
        assert!(!st_idle.extension_recording);
        assert_eq!(st_idle.audio_level, 0);
    }

    #[test]
    fn build_window_video_filter_formats_gfxcapture_with_even_dimensions() {
        let f = build_window_video_filter(460110);
        assert_eq!(
            f,
            "gfxcapture=hwnd=460110:max_framerate=15:width=-2:height=-2:display_border=0,hwdownload,format=bgra,format=yuv420p"
        );
    }

    #[test]
    fn sort_screens_primary_first_orders_primary_then_index() {
        let mut list = vec![
            CapturableScreenDto {
                index: 1,
                name: "Màn hình 1".to_string(),
                primary: false,
                x: -1920,
                y: 0,
                width: 1920,
                height: 1080,
                thumbnail_data_url: None,
            },
            CapturableScreenDto {
                index: 2,
                name: "Màn hình 2".to_string(),
                primary: true,
                x: 0,
                y: 0,
                width: 1920,
                height: 1080,
                thumbnail_data_url: None,
            },
        ];
        sort_screens_primary_first(&mut list);
        assert_eq!(list[0].index, 2);
        assert!(list[0].primary);
        assert_eq!(list[1].index, 1);
    }

    #[test]
    fn include_mic_preference_persists_in_manager_and_uses_max_level() {
        let mgr = MeetingManager::new();
        assert!(!mgr.include_mic());
        mgr.set_include_mic(true);
        assert!(mgr.include_mic());

        mgr.update_extension_state(true, "Google Meet".to_string(), 5, 22);
        mgr.mic_audio_level.store(71, Ordering::Relaxed);
        assert_eq!(mgr.status().audio_level, 71);
    }

    #[test]
    fn is_allowed_bridge_request_enforces_token_and_origin() {
        assert!(is_allowed_bridge_request(
            "GET",
            Some("chrome-extension://xyz"),
            None
        ));
        assert!(is_allowed_bridge_request(
            "POST",
            Some("extension://xyz"),
            None
        ));
        assert!(is_allowed_bridge_request("GET", None, None));
        assert!(is_allowed_bridge_request(
            "POST",
            None,
            Some(EXTENSION_CLIENT_ID)
        ));
        assert!(!is_allowed_bridge_request("POST", None, None));
        assert!(!is_allowed_bridge_request("POST", None, Some("wrong")));
        assert!(!is_allowed_bridge_request(
            "GET",
            Some("http://127.0.0.1:47821"),
            Some(EXTENSION_CLIENT_ID)
        ));
        assert!(!is_allowed_bridge_request(
            "GET",
            Some("https://evil.example"),
            Some(EXTENSION_CLIENT_ID)
        ));
        assert!(!is_allowed_bridge_request(
            "GET",
            Some("null"),
            Some(EXTENSION_CLIENT_ID)
        ));
    }

    #[test]
    fn sanitize_meeting_title_cleans_chromium_stream_ids() {
        assert_eq!(
            sanitize_meeting_title("web-contents-media-stream://96F9317623402188179"),
            "Cuộc họp 1-Tab"
        );
        assert_eq!(sanitize_meeting_title("   "), "Cuộc họp 1-Tab");
        assert_eq!(
            sanitize_meeting_title("Họp đồ án Thầy Tuấn"),
            "Họp đồ án Thầy Tuấn"
        );
    }

    #[test]
    fn build_media_stream_url_rejects_paths_outside_meetings_dir() {
        let dir = std::env::temp_dir().join(format!(
            "planflow_media_test_{}",
            uuid::Uuid::new_v4().simple()
        ));
        let _ = fs::create_dir_all(&dir);
        let inside = dir.join("tab_1.webm");
        let _ = fs::write(&inside, b"abc");
        let outside = std::env::temp_dir().join("outside_secret.txt");
        let _ = fs::write(&outside, b"secret");
        let mgr = MeetingManager::new();

        let ok_url = build_media_stream_url(&dir, &mgr, &inside.to_string_lossy());
        assert!(ok_url
            .as_deref()
            .is_some_and(|u| u.contains("/api/meeting/media/tab_1.webm?token=")));
        assert!(build_media_stream_url(&dir, &mgr, &outside.to_string_lossy()).is_none());

        let _ = fs::remove_dir_all(&dir);
        let _ = fs::remove_file(&outside);
    }

    #[test]
    fn is_allowed_extension_origin_blocks_web_and_allows_extension() {
        assert!(is_allowed_extension_origin(None));
        assert!(is_allowed_extension_origin(Some("")));
        assert!(is_allowed_extension_origin(Some(
            "chrome-extension://abcdef"
        )));
        assert!(is_allowed_extension_origin(Some("extension://abcdef")));
        assert!(!is_allowed_extension_origin(Some("https://evil.example")));
        assert!(!is_allowed_extension_origin(Some("http://127.0.0.1:8080")));
    }

    #[test]
    fn classify_window_app_kind_recognizes_meet_zoom_discord_teams() {
        assert_eq!(
            classify_window_app_kind("msedge", "Meet - Họp đồ án"),
            "meet"
        );
        assert_eq!(classify_window_app_kind("Zoom", "Zoom Workplace"), "zoom");
        assert_eq!(
            classify_window_app_kind("Discord", "#general - Discord"),
            "discord"
        );
        assert_eq!(
            classify_window_app_kind("ms-teams", "Daily standup"),
            "teams"
        );
        assert_eq!(classify_window_app_kind("Zalo", "Zalo"), "zalo");
    }

    #[test]
    fn export_meeting_docx_builds_valid_ooxml_with_vietnamese_tables_and_transcript() {
        let rec = MeetingRecordDto {
            id: "m1".to_string(),
            title: "Họp đồ án tốt nghiệp".to_string(),
            created_at_iso: "2027-01-01".to_string(),
            duration_secs: 2538,
            mode: "audio".to_string(),
            source_kind: "tab".to_string(),
            source_label: "Google Meet (1 Tab cách ly)".to_string(),
            media_path: None,
            detected_industry: "CNTT / Đồ án".to_string(),
            industry_input: String::new(),
            custom_instructions: String::new(),
            note_summary: "Đã thống nhất kiến trúc tách âm 1 tab.".to_string(),
            key_decisions: vec!["Dùng Extension tabCapture cho Meet".to_string()],
            action_items: vec![MeetingActionItemDto {
                title: "Cập nhật Chương 3".to_string(),
                owner: "Bạn".to_string(),
                due_date: "2027-01-03".to_string(),
                priority: "P1".to_string(),
            }],
            detailed_topics: vec![MeetingTopicDetailDto {
                time_range: "00:00 - 11:35".to_string(),
                heading: "Cơ chế tách âm".to_string(),
                details: "Dùng mô hình lai cho Chrome/Edge và Zoom.".to_string(),
            }],
            transcript: vec![MeetingTranscriptSegmentDto {
                timestamp: "04:12".to_string(),
                speaker: "Thầy Tuấn".to_string(),
                text: "Ổn rồi em nhớ đo hiệu năng.".to_string(),
            }],
            provider_used: "gemini:gemini-2.5-flash".to_string(),
        };
        let bytes = build_meeting_docx_bytes(&rec).unwrap();
        let text = converter::extract_docx_text_from_bytes(&bytes).unwrap();
        assert!(text.contains("Họp đồ án tốt nghiệp"));
        assert!(text.contains("Cập nhật Chương 3"));
        assert!(text.contains("Thầy Tuấn"));
        assert!(text.contains("04:12"));
    }
}
