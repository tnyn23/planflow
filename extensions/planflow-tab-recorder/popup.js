// Dieu khien giao dien popup extension ghi tach am 1 tab cho PlanFlow
const HEALTH_URL = "http://127.0.0.1:47821/api/meeting/health";

let mode = "audio";
let includeMic = false;
let activeTab = null;
let recording = false;
let timer = null;
let levelPollTimer = null;
let elapsed = 0;
let silentTicks = 0;
let blockedTab = false;

const connPill = document.getElementById("connPill");
const connText = document.getElementById("connText");
const tabTitleEl = document.getElementById("tabTitle");
const titleInput = document.getElementById("titleInput");
const clockEl = document.getElementById("clock");
const meterWrap = document.getElementById("meterWrap");
const meterFill = document.getElementById("meterFill");
const meterText = document.getElementById("meterText");
const msgEl = document.getElementById("msg");
const toggleBtn = document.getElementById("toggleBtn");
const modeAudioBtn = document.getElementById("modeAudio");
const modeVideoBtn = document.getElementById("modeVideo");
const micSwitchBtn = document.getElementById("micSwitch");

function setIncludeMic(next) {
  includeMic = Boolean(next);
  micSwitchBtn.setAttribute("aria-checked", includeMic ? "true" : "false");
}

function isRestrictedTabUrl(rawUrl) {
  if (!rawUrl) return false;
  const u = String(rawUrl).toLowerCase();
  return (
    u.startsWith("chrome://") ||
    u.startsWith("edge://") ||
    u.startsWith("about:") ||
    u.startsWith("chrome-extension://") ||
    u.startsWith("extension://") ||
    u.startsWith("https://chromewebstore.google.com") ||
    u.startsWith("https://microsoftedge.microsoft.com")
  );
}

function updateMeter(level) {
  const safe = Math.max(0, Math.min(100, Math.round(Number(level) || 0)));
  meterFill.style.width = `${safe}%`;
  if (safe >= 2) {
    silentTicks = 0;
    meterFill.style.backgroundColor = "#2f9e66";
    meterText.className = "meter-text ok";
    meterText.textContent = `Đang nhận âm thanh thật (${safe}%)`;
  } else {
    silentTicks += 1;
    meterFill.style.backgroundColor = "#c96442";
    if (silentTicks >= 6) {
      meterText.className = "meter-text warn";
      meterText.textContent = "Chưa thấy tiếng từ tab này — kiểm tra tab có đang phát tiếng không";
    } else {
      meterText.className = "meter-text";
      meterText.textContent = "Đang chờ tín hiệu âm thanh...";
    }
  }
}

function stopLevelPoll() {
  if (levelPollTimer) {
    clearInterval(levelPollTimer);
    levelPollTimer = null;
  }
  silentTicks = 0;
}

function startLevelPoll() {
  stopLevelPoll();
  const tick = async () => {
    try {
      const st = await chrome.runtime.sendMessage({ type: "GET_STATUS" });
      if (!st?.recording) return;
      updateMeter(st.audio_level ?? st.audioLevel ?? 0);
    } catch {
      // Bo qua loi polling tam thoi
    }
  };
  void tick();
  levelPollTimer = setInterval(() => {
    void tick();
  }, 600);
}

function fmtClock(sec) {
  const h = String(Math.floor(sec / 3600)).padStart(2, "0");
  const m = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

function setMode(next) {
  mode = next;
  modeAudioBtn.classList.toggle("active", mode === "audio");
  modeVideoBtn.classList.toggle("active", mode === "video");
}

function syncUi(isConnected) {
  connText.textContent = isConnected ? "Đã nối" : "Chưa mở app";
  connPill.className = "pill " + (isConnected ? "ok" : "off");
  toggleBtn.disabled = (!isConnected || blockedTab) && !recording;
  toggleBtn.classList.toggle("stop", recording);
  toggleBtn.innerHTML = recording
    ? '<span class="stop-sq"></span><span>Dừng &amp; Gửi về PlanFlow</span>'
    : '<span class="rec-dot"></span><span>Ghi riêng tab này</span>';
  titleInput.style.display = recording ? "none" : "block";
  clockEl.style.display = recording ? "block" : "none";
  meterWrap.style.display = recording ? "block" : "none";
  micSwitchBtn.disabled = recording;
  clockEl.textContent = fmtClock(elapsed);
}

function startClock() {
  stopClock();
  timer = setInterval(() => {
    elapsed += 1;
    clockEl.textContent = fmtClock(elapsed);
  }, 1000);
}

function stopClock() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

async function init() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  activeTab = tabs[0] || null;
  tabTitleEl.textContent = activeTab?.title || "Không đọc được tab";
  blockedTab = isRestrictedTabUrl(activeTab?.url);

  let connected = false;
  try {
    const r = await fetch(HEALTH_URL, {
      headers: { "X-PlanFlow-Client": "planflow-1tab-ext" },
    });
    connected = r.ok;
    if (r.ok) {
      const data = await r.json().catch(() => null);
      if (typeof data?.include_mic === "boolean") {
        setIncludeMic(data.include_mic);
      }
    }
  } catch {
    connected = false;
  }

  const st = await chrome.runtime.sendMessage({ type: "GET_STATUS" });
  recording = Boolean(st?.recording);
  elapsed = Number(st?.elapsed_secs || 0);
  if (st?.mode) setMode(st.mode);
  if (recording && typeof st?.includeMic === "boolean") {
    setIncludeMic(st.includeMic);
  }
  if (recording) {
    tabTitleEl.textContent = st.tabTitle || tabTitleEl.textContent;
    msgEl.textContent = "Đang ghi riêng tab này — chuyển tab khác thoải mái.";
    startClock();
    startLevelPoll();
  } else if (blockedTab) {
    msgEl.textContent =
      "Trang cài đặt/hệ thống không thể ghi âm. Hãy chuyển sang tab cuộc họp (Google Meet, Teams, YouTube...) rồi bấm lại biểu tượng này.";
  } else {
    msgEl.textContent = connected
      ? "Chỉ thu riêng tab này — nhạc ở tab khác không bị lọt."
      : "Mở PlanFlow Desktop rồi bấm lại icon này.";
  }
  syncUi(connected);
}

modeAudioBtn.addEventListener("click", () => !recording && setMode("audio"));
modeVideoBtn.addEventListener("click", () => !recording && setMode("video"));
micSwitchBtn.addEventListener("click", () => !recording && setIncludeMic(!includeMic));

toggleBtn.addEventListener("click", async () => {
  toggleBtn.disabled = true;
  if (!recording) {
    if (!activeTab?.id) {
      msgEl.textContent = "Không tìm thấy tab hợp lệ.";
      toggleBtn.disabled = false;
      return;
    }
    const customTitle = (titleInput.value || "").trim();
    const res = await chrome.runtime.sendMessage({
      type: "START_TAB_RECORD",
      tabId: activeTab.id,
      tabTitle: customTitle || activeTab.title || "Cuộc họp 1-Tab",
      mode,
      includeMic,
    });
    if (res?.ok) {
      recording = true;
      elapsed = 0;
      startClock();
      startLevelPoll();
      msgEl.textContent = "Đang ghi riêng tab này — bấm Dừng khi họp xong.";
    } else {
      msgEl.textContent = res?.error || "Không bắt đầu được ghi âm tab.";
    }
    syncUi(true);
  } else {
    msgEl.textContent = "Đang gửi bản ghi về PlanFlow...";
    const res = await chrome.runtime.sendMessage({ type: "STOP_TAB_RECORD" });
    recording = false;
    stopClock();
    stopLevelPoll();
    elapsed = 0;
    msgEl.textContent = res?.ok
      ? "Đã gửi về PlanFlow! Mở mục Họp & Bóc băng để xem."
      : res?.error || "Gửi bản ghi thất bại.";
    syncUi(true);
  }
});

void init();
