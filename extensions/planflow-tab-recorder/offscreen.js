// Offscreen document giu MediaRecorder va giu am thanh tab van phat ra loa binh thuong
const UPLOAD_URL = "http://127.0.0.1:47821/api/meeting/upload";

let recorder = null;
let stream = null;
let audioCtx = null;
let levelTimer = null;
let chunks = [];
let meta = { tabTitle: "Cuoc hop 1-Tab", mode: "audio", startedAt: 0 };

function cleanupTracks() {
  if (levelTimer) {
    clearInterval(levelTimer);
    levelTimer = null;
  }
  if (stream) {
    stream.getTracks().forEach((t) => t.stop());
    stream = null;
  }
  if (audioCtx) {
    void audioCtx.close().catch(() => {});
    audioCtx = null;
  }
  chrome.runtime.sendMessage({ type: "OFFSCREEN_AUDIO_LEVEL", level: 0 }).catch(() => {});
}

async function startCapture({ streamId, tabTitle, mode }) {
  chunks = [];
  meta = { tabTitle, mode, startedAt: Date.now() };
  const constraints = {
    audio: {
      mandatory: {
        chromeMediaSource: "tab",
        chromeMediaSourceId: streamId,
      },
    },
    video:
      mode === "video"
        ? {
            mandatory: {
              chromeMediaSource: "tab",
              chromeMediaSourceId: streamId,
              maxFrameRate: 10,
            },
          }
        : false,
  };

  stream = await navigator.mediaDevices.getUserMedia(constraints);

  // Noi lai am thanh tab ra loa de nguoi dung van nghe cuoc hop binh thuong
  audioCtx = new AudioContext();
  if (audioCtx.state === "suspended") {
    await audioCtx.resume().catch(() => {});
  }
  const src = audioCtx.createMediaStreamSource(stream);
  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 1024;
  src.connect(analyser);
  src.connect(audioCtx.destination);

  // Do muc am thanh that bang AnalyserNode de gui ve popup va PlanFlow Desktop
  const timeBuf = new Uint8Array(analyser.fftSize);
  levelTimer = setInterval(() => {
    analyser.getByteTimeDomainData(timeBuf);
    let sumSq = 0;
    for (let i = 0; i < timeBuf.length; i += 1) {
      const v = (timeBuf[i] - 128) / 128;
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / timeBuf.length);
    const level = Math.min(100, Math.round(rms * 340));
    chrome.runtime.sendMessage({ type: "OFFSCREEN_AUDIO_LEVEL", level }).catch(() => {});
  }, 400);

  const mimeType =
    mode === "video"
      ? MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
        ? "video/webm;codecs=vp8,opus"
        : "video/webm"
      : MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";

  recorder = new MediaRecorder(stream, { mimeType });
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };
  recorder.start(1000);
}

async function stopAndUpload() {
  if (!recorder) {
    cleanupTracks();
    return { ok: false, error: "Khong co ban ghi nao dang chay." };
  }
  const activeRecorder = recorder;
  recorder = null;

  const blob = await new Promise((resolve) => {
    activeRecorder.onstop = () => resolve(new Blob(chunks, { type: activeRecorder.mimeType || "audio/webm" }));
    try {
      activeRecorder.stop();
    } catch {
      resolve(new Blob(chunks, { type: "audio/webm" }));
    }
  });

  cleanupTracks();
  chunks = [];

  if (!blob.size) {
    return { ok: false, error: "Ban ghi trong." };
  }
  const durationSecs = Math.max(1, Math.floor((Date.now() - meta.startedAt) / 1000));
  const resp = await fetch(UPLOAD_URL, {
    method: "POST",
    headers: {
      "Content-Type": blob.type || "application/octet-stream",
      "X-PlanFlow-Client": "planflow-1tab-ext",
      "X-Meeting-Title": encodeURIComponent(meta.tabTitle || "Cuoc hop 1-Tab"),
      "X-Meeting-Mode": meta.mode,
      "X-Meeting-Duration": String(durationSecs),
      "X-Meeting-Ext": "webm",
    },
    body: blob,
  });
  const data = await resp.json().catch(() => ({ ok: resp.ok }));
  if (!resp.ok || !data.ok) {
    return { ok: false, error: "Gui ban ghi ve PlanFlow that bai." };
  }
  return { ok: true, file_path: data.file_path, duration_secs: durationSecs };
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "OFFSCREEN_START") {
    startCapture(msg)
      .then(() => sendResponse({ ok: true }))
      .catch((err) => {
        cleanupTracks();
        sendResponse({ ok: false, error: String(err?.message || err) });
      });
    return true;
  }
  if (msg?.type === "OFFSCREEN_STOP") {
    stopAndUpload()
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
    return true;
  }
  return false;
});
