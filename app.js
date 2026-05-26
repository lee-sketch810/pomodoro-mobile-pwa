const STORAGE_KEY = "pomodoro-mobile-pwa-v1";
const circumference = 2 * Math.PI * 96;

const defaults = {
  mode: "focus",
  durations: { focus: 25, short: 5, long: 15 },
  remaining: 25 * 60,
  running: false,
  cycle: 0,
  sound: false,
  tickSound: true,
  vibrate: true,
  history: []
};

const modes = {
  focus: { label: "집중", accent: "#ff6b8a" },
  short: { label: "짧은 휴식", accent: "#6de2b8" },
  long: { label: "긴 휴식", accent: "#6db7ff" }
};

let state = loadState();
let timerId = null;
let audioContext = null;
let wakeLock = null;

const el = {
  soundToggle: document.querySelector("#soundToggle"),
  soundIcon: document.querySelector("#soundIcon"),
  tabs: [...document.querySelectorAll(".mode-tab")],
  ringProgress: document.querySelector("#ringProgress"),
  modeLabel: document.querySelector("#modeLabel"),
  timeText: document.querySelector("#timeText"),
  durationText: document.querySelector("#durationText"),
  minusBtn: document.querySelector("#minusBtn"),
  plusBtn: document.querySelector("#plusBtn"),
  startBtn: document.querySelector("#startBtn"),
  resetBtn: document.querySelector("#resetBtn"),
  skipBtn: document.querySelector("#skipBtn"),
  todayMinutes: document.querySelector("#todayMinutes"),
  cycleText: document.querySelector("#cycleText"),
  tickToggle: document.querySelector("#tickToggle"),
  vibrateToggle: document.querySelector("#vibrateToggle")
};

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return {
      ...defaults,
      ...saved,
      durations: { ...defaults.durations, ...(saved?.durations ?? {}) },
      history: Array.isArray(saved?.history) ? saved.history : []
    };
  } catch {
    return { ...defaults, durations: { ...defaults.durations }, history: [] };
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, running: false }));
}

function currentTotalSeconds() {
  return state.durations[state.mode] * 60;
}

function formatTime(seconds) {
  const safe = Math.max(0, seconds);
  const min = Math.floor(safe / 60);
  const sec = safe % 60;
  return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function render() {
  const mode = modes[state.mode];
  document.documentElement.style.setProperty("--accent", mode.accent);
  el.modeLabel.textContent = mode.label;
  el.timeText.textContent = formatTime(state.remaining);
  el.durationText.textContent = `${state.durations[state.mode]}분`;
  el.startBtn.textContent = state.running ? "일시정지" : "시작";
  el.soundToggle.classList.toggle("on", state.sound);
  el.soundToggle.setAttribute("aria-label", state.sound ? "소리 끄기" : "소리 켜기");
  el.soundIcon.textContent = state.sound ? "Sound On" : "Sound";
  el.tickToggle.checked = state.tickSound;
  el.vibrateToggle.checked = state.vibrate;

  for (const tab of el.tabs) {
    tab.classList.toggle("active", tab.dataset.mode === state.mode);
  }

  const total = currentTotalSeconds();
  const progress = total > 0 ? state.remaining / total : 0;
  el.ringProgress.style.strokeDasharray = `${circumference}`;
  el.ringProgress.style.strokeDashoffset = `${circumference * (1 - progress)}`;

  const todayMinutes = state.history
    .filter((item) => item.date === todayKey() && item.mode === "focus")
    .reduce((sum, item) => sum + item.minutes, 0);
  el.todayMinutes.textContent = todayMinutes >= 60
    ? `${Math.floor(todayMinutes / 60)}시간 ${todayMinutes % 60}분`
    : `${todayMinutes}분`;
  el.cycleText.textContent = `${state.cycle % 4} / 4`;
}

function ensureAudio() {
  if (!audioContext) {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioContext.state === "suspended") {
    audioContext.resume();
  }
}

function beep(freq, duration = 0.08, delay = 0, volume = 0.12) {
  if (!state.sound || !audioContext) return;
  const start = audioContext.currentTime + delay;
  const osc = audioContext.createOscillator();
  const gain = audioContext.createGain();
  osc.frequency.value = freq;
  osc.type = "sine";
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(audioContext.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function tickSound() {
  if (state.tickSound) beep(1200, 0.055, 0, 0.09);
  vibrate([22]);
}

function doneSound(isFocus) {
  const notes = isFocus ? [880, 1175, 1568, 1319] : [1047, 784, 659];
  notes.forEach((note, index) => beep(note, index === notes.length - 1 ? 0.18 : 0.1, index * 0.13, 0.13));
  vibrate(isFocus ? [120, 60, 180] : [150]);
}

function vibrate(pattern) {
  if (state.vibrate && "vibrate" in navigator) {
    navigator.vibrate(pattern);
  }
}

async function requestWakeLock() {
  if (!("wakeLock" in navigator)) return;
  try {
    wakeLock = await navigator.wakeLock.request("screen");
  } catch {
    wakeLock = null;
  }
}

async function releaseWakeLock() {
  try {
    await wakeLock?.release();
  } catch {
    // Nothing to do; browsers can revoke locks automatically.
  }
  wakeLock = null;
}

function startTimer() {
  ensureAudio();
  state.running = true;
  requestWakeLock();
  timerId = window.setInterval(tick, 1000);
  render();
}

function pauseTimer() {
  state.running = false;
  window.clearInterval(timerId);
  timerId = null;
  releaseWakeLock();
  saveState();
  render();
}

function tick() {
  if (!state.running) return;
  if (state.remaining > 0) {
    state.remaining -= 1;
    if (state.remaining > 0 && state.remaining <= 10) tickSound();
    render();
    saveState();
    if (state.remaining === 0) completeMode();
    return;
  }
  completeMode();
}

function advanceMode({ record = true, sound = true } = {}) {
  const finishedMode = state.mode;
  const finishedMinutes = state.durations[finishedMode];
  if (record && finishedMode === "focus") {
    state.history.push({
      date: todayKey(),
      at: new Date().toISOString(),
      mode: finishedMode,
      minutes: finishedMinutes
    });
  }
  if (finishedMode === "focus") {
    state.cycle = (state.cycle + 1) % 4;
    state.mode = state.cycle === 0 ? "long" : "short";
  } else {
    state.mode = "focus";
  }
  if (sound) doneSound(finishedMode === "focus");
  state.remaining = currentTotalSeconds();
  pauseTimer();
  saveState();
  render();
}

function completeMode() {
  advanceMode({ record: true, sound: true });
}

function setMode(mode) {
  if (!modes[mode]) return;
  pauseTimer();
  state.mode = mode;
  state.remaining = currentTotalSeconds();
  saveState();
  render();
}

function adjustDuration(delta) {
  const next = Math.max(1, Math.min(180, state.durations[state.mode] + delta));
  state.durations[state.mode] = next;
  if (!state.running) state.remaining = next * 60;
  saveState();
  render();
}

function resetTimer() {
  pauseTimer();
  state.remaining = currentTotalSeconds();
  saveState();
  render();
}

function skipTimer() {
  pauseTimer();
  advanceMode({ record: false, sound: false });
}

el.soundToggle.addEventListener("click", () => {
  state.sound = !state.sound;
  if (state.sound) {
    ensureAudio();
    beep(880, 0.08);
  }
  saveState();
  render();
});

el.tabs.forEach((tab) => tab.addEventListener("click", () => setMode(tab.dataset.mode)));
el.minusBtn.addEventListener("click", () => adjustDuration(-1));
el.plusBtn.addEventListener("click", () => adjustDuration(1));
el.startBtn.addEventListener("click", () => state.running ? pauseTimer() : startTimer());
el.resetBtn.addEventListener("click", resetTimer);
el.skipBtn.addEventListener("click", skipTimer);
el.tickToggle.addEventListener("change", () => {
  state.tickSound = el.tickToggle.checked;
  saveState();
});
el.vibrateToggle.addEventListener("change", () => {
  state.vibrate = el.vibrateToggle.checked;
  saveState();
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && state.running) requestWakeLock();
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js");
  });
}

if (state.running) state.running = false;
if (!state.remaining || state.remaining > currentTotalSeconds()) {
  state.remaining = currentTotalSeconds();
}
render();
