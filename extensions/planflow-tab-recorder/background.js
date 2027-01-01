// Service worker dieu phoi tabCapture va offscreen document cho PlanFlow Desktop
const BRIDGE_BASE = "http://127.0.0.1:47821/api/meeting";

let state = {
  recording: false,
  tabId: null,
  tabTitle: "",
  mode: "audio",
  includeMic: false,
  startedAt: 0,
  audioLevel: 0,
};

let pingTimer = null;

async function pingHealth() {
  try {
    await fetch(`${BRIDGE_BASE}/health`, {
      headers: { "X-PlanFlow-Client": "planflow-1tab-ext" },
    });
  } catch {
    // PlanFlow co the chua mo
  }
}

function setupHealthAlarm() {
  if (chrome.alarms) {
    chrome.alarms.create("planflow-health", { periodInMinutes: 0.5 });
  }
}

chrome.runtime.onInstalled.addListener(() => {
  setupHealthAlarm();
  void pingHealth();
});

chrome.runtime.onStartup.addListener(() => {
  setupHealthAlarm();
  void pingHealth();
});

if (chrome.alarms) {
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === "planflow-health") {
      void pingHealth();
    }
  });
}

async function ensureOffscreen() {
  const contexts = await chrome.runtime.getContexts({
    contextTypes: ["OFFSCREEN_DOCUMENT"],
    documentUrls: [chrome.runtime.getURL("offscreen.html")],
  });
  if (contexts.length > 0) return;
  await chrome.offscreen.createDocument({
    url: "offscreen.html",
    reasons: ["USER_MEDIA"],
    justification: "Record isolated audio or video from the selected meeting tab for PlanFlow.",
  });
}

async function postState() {
  const elapsed_secs = state.recording ? Math.floor((Date.now() - state.startedAt) / 1000) : 0;
  try {
    await fetch(`${BRIDGE_BASE}/state`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-PlanFlow-Client": "planflow-1tab-ext",
      },
      body: JSON.stringify({
        active: state.recording,
        tab_title: state.tabTitle,
        mode: state.mode,
        include_mic: state.includeMic,
        elapsed_secs,
        audio_level: state.recording ? state.audioLevel : 0,
      }),
    });
    if (state.recording) {
      const cmdResp = await fetch(`${BRIDGE_BASE}/command`, {
        headers: { "X-PlanFlow-Client": "planflow-1tab-ext" },
      });
      if (cmdResp.ok) {
        const cmdData = await cmdResp.json().catch(() => null);
        if (cmdData?.command === "stop") {
          state = { recording: false, tabId: null, tabTitle: "", mode: "audio", includeMic: false, startedAt: 0, audioLevel: 0 };
          stopPing();
          await chrome.runtime.sendMessage({ type: "OFFSCREEN_STOP" }).catch(() => {});
        }
      }
    }
  } catch {
    // PlanFlow co the chua mo
  }
}

function startPing() {
  stopPing();
  void postState();
  pingTimer = setInterval(() => {
    void postState();
  }, 2000);
}

function stopPing() {
  if (pingTimer) {
    clearInterval(pingTimer);
    pingTimer = null;
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "OFFSCREEN_AUDIO_LEVEL") {
    const raw = Number(msg.level);
    state.audioLevel = Number.isFinite(raw) ? Math.max(0, Math.min(100, Math.round(raw))) : 0;
    return false;
  }

  if (msg?.type === "GET_STATUS") {
    sendResponse({
      ...state,
      elapsed_secs: state.recording ? Math.floor((Date.now() - state.startedAt) / 1000) : 0,
      audio_level: state.recording ? state.audioLevel : 0,
    });
    return true;
  }

  if (msg?.type === "START_TAB_RECORD") {
    (async () => {
      try {
        if (state.recording) {
          sendResponse({ ok: false, error: "Dang ghi mot tab khac." });
          return;
        }
        const { tabId, tabTitle, mode, includeMic } = msg;
        const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId });
        await ensureOffscreen();
        const res = await chrome.runtime.sendMessage({
          type: "OFFSCREEN_START",
          streamId,
          tabTitle: tabTitle || "Cuoc hop 1-Tab",
          mode: mode === "video" ? "video" : "audio",
        });
        if (!res?.ok) {
          sendResponse({ ok: false, error: res?.error || "Khong bat dau duoc ghi am tab." });
          return;
        }
        state = {
          recording: true,
          tabId,
          tabTitle: tabTitle || "Cuoc hop 1-Tab",
          mode: mode === "video" ? "video" : "audio",
          includeMic: Boolean(includeMic),
          startedAt: Date.now(),
          audioLevel: 0,
        };
        startPing();
        sendResponse({ ok: true, state });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  if (msg?.type === "STOP_TAB_RECORD") {
    (async () => {
      try {
        const res = await chrome.runtime.sendMessage({ type: "OFFSCREEN_STOP" });
        state = { recording: false, tabId: null, tabTitle: "", mode: "audio", includeMic: false, startedAt: 0, audioLevel: 0 };
        stopPing();
        await postState();
        sendResponse(res || { ok: true });
      } catch (err) {
        state = { recording: false, tabId: null, tabTitle: "", mode: "audio", includeMic: false, startedAt: 0, audioLevel: 0 };
        stopPing();
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }
  return false;
});
