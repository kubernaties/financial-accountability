/**
 * Continuous Christmas Snowfall & Interactive Seasonal Mini-Game Overlay
 * Renders multi-layered ambient Christmas snow (drifting flakes & soft snow orbs)
 * plus clickable falling festive items with combo multipliers, particle bursts,
 * WebAudio chimes, and persistent high-score tracking in localStorage.
 */
const XMAS_PREF_KEY = "fas-xmas-mode-v1";
const XMAS_SCORE_KEY = "fas-xmas-score-v1";

let active = true;
let soundOn = true;
let spawnTimer = null;
let combo = 0;
let comboTimer = null;
let audioCtx = null;

/** Loads festive mode and sound preferences from localStorage. */
function getSavedPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(XMAS_PREF_KEY) || "null");
    if (raw && typeof raw === "object") {
      active = raw.active !== false;
      soundOn = raw.soundOn !== false;
    }
  } catch {}
}

/** Persists festive mode preferences to localStorage. */
function savePrefs() {
  try {
    localStorage.setItem(XMAS_PREF_KEY, JSON.stringify({ active, soundOn }));
  } catch {}
}

/** Returns current score, high score, caught count, and active state. */
export function getXmasStats() {
  try {
    const raw = JSON.parse(localStorage.getItem(XMAS_SCORE_KEY) || "null");
    return {
      score: Number(raw?.score) || 0,
      best: Number(raw?.best) || 0,
      caught: Number(raw?.caught) || 0,
      active,
      soundOn
    };
  } catch {
    return { score: 0, best: 0, caught: 0, active, soundOn };
  }
}

function saveScore(stats) {
  try {
    localStorage.setItem(XMAS_SCORE_KEY, JSON.stringify({
      score: stats.score,
      best: stats.best,
      caught: stats.caught
    }));
  } catch {}
}

/** Synthesizes a soft WebAudio chime scaled by points earned. */
function playChime(points) {
  if (!soundOn) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === "suspended") audioCtx.resume();

    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const baseFreq = points >= 50 ? 880 : points >= 25 ? 659.25 : 523.25;

    osc.type = "triangle";
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.35, now + 0.14);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.23);
  } catch {}
}

const ITEMS = [
  { icon: "❄", points: 10, cls: "flake", label: "+10" },
  { icon: "❅", points: 10, cls: "flake", label: "+10" },
  { icon: "🎄", points: 25, cls: "tree", label: "+25" },
  { icon: "🔔", points: 25, cls: "bell", label: "+25" },
  { icon: "🎁", points: 50, cls: "gift", label: "+50 GIFT!" },
  { icon: "⭐", points: 40, cls: "star", label: "+40 STAR!" }
];

const SNOW_GLYPHS = ["❄", "❅", "❆", "•"];

/** Builds persistent ambient Christmas snow particles across the viewport. */
function buildAmbientSnow(layer) {
  if (!layer || layer.querySelector(".xmas-snow")) return;
  const count = 48;
  for (let i = 0; i < count; i++) {
    const flake = document.createElement("span");
    const isOrb = i % 3 === 0;
    flake.className = isOrb ? "xmas-snow dot" : "xmas-snow";
    flake.setAttribute("aria-hidden", "true");

    const leftVw = Math.random() * 100;
    const dur = 7 + Math.random() * 11;
    const delay = -(Math.random() * dur);
    const sway = (Math.random() > 0.5 ? 1 : -1) * (18 + Math.random() * 44);
    const opacity = (0.35 + Math.random() * 0.55).toFixed(2);

    flake.style.left = `${leftVw}vw`;
    flake.style.animationDuration = `${dur}s`;
    flake.style.animationDelay = `${delay}s`;
    flake.style.setProperty("--sway", `${sway}px`);
    flake.style.setProperty("--snow-opacity", opacity);

    if (isOrb) {
      const px = 3 + Math.random() * 5;
      flake.style.width = `${px}px`;
      flake.style.height = `${px}px`;
    } else {
      flake.textContent = SNOW_GLYPHS[i % (SNOW_GLYPHS.length - 1)];
      flake.style.fontSize = `${9 + Math.random() * 11}px`;
    }

    layer.appendChild(flake);
  }
}

/** Renders floating score text and radial sparkles when a target is caught. */
function burstParticles(x, y, text, color = "#fbbf24") {
  const layer = document.getElementById("xmas-layer");
  if (!layer) return;

  const pop = document.createElement("div");
  pop.className = "xmas-pop";
  pop.textContent = text;
  pop.style.left = `${x}px`;
  pop.style.top = `${y}px`;
  pop.style.color = color;
  layer.appendChild(pop);
  setTimeout(() => pop.remove(), 850);

  const sparks = ["✨", "❄", "•", "✦"];
  for (let i = 0; i < 7; i++) {
    const p = document.createElement("span");
    p.className = "xmas-spark";
    p.textContent = sparks[i % sparks.length];
    const angle = (Math.PI * 2 * i) / 7;
    const dist = 28 + Math.random() * 28;
    p.style.left = `${x}px`;
    p.style.top = `${y}px`;
    p.style.setProperty("--dx", `${Math.cos(angle) * dist}px`);
    p.style.setProperty("--dy", `${Math.sin(angle) * dist}px`);
    layer.appendChild(p);
    setTimeout(() => p.remove(), 650);
  }
}

/** Updates the topbar score badge and active toggle button state. */
function updateHudBadge() {
  const stats = getXmasStats();
  const el = document.getElementById("xmas-score-val");
  if (el) el.textContent = stats.score.toLocaleString();
  const btn = document.getElementById("btn-xmas-toggle");
  if (btn) btn.classList.toggle("active", active);
}

/** Spawns a single falling catchable festive target. */
function spawnItem(frenzy = false) {
  if (!active) return;
  const layer = document.getElementById("xmas-layer");
  if (!layer) return;
  if (layer.querySelectorAll(".xmas-target").length > (frenzy ? 42 : 22)) return;

  const roll = Math.random();
  const item = roll < 0.56 ? ITEMS[0]
    : roll < 0.72 ? ITEMS[1]
    : roll < 0.82 ? ITEMS[2]
    : roll < 0.90 ? ITEMS[3]
    : roll < 0.96 ? ITEMS[5]
    : ITEMS[4];

  const el = document.createElement("button");
  el.type = "button";
  el.className = `xmas-target ${item.cls}`;
  el.textContent = item.icon;
  el.title = `Click to catch! (${item.label})`;

  const leftVw = 3 + Math.random() * 93;
  const dur = frenzy ? (4.5 + Math.random() * 4.5) : (8 + Math.random() * 9);
  const size = item.points >= 40 ? 24 : item.points >= 25 ? 21 : (15 + Math.random() * 7);

  el.style.left = `${leftVw}vw`;
  el.style.fontSize = `${size}px`;
  el.style.animationDuration = `${dur}s`;

  const catchHandler = e => {
    e.preventDefault();
    e.stopPropagation();
    if (el.dataset.caught) return;
    el.dataset.caught = "1";

    combo += 1;
    clearTimeout(comboTimer);
    comboTimer = setTimeout(() => { combo = 0; }, 2200);

    const mult = combo >= 8 ? 3 : combo >= 4 ? 2 : 1;
    const gained = item.points * mult;
    const stats = getXmasStats();
    stats.score += gained;
    stats.caught += 1;
    if (stats.score > stats.best) stats.best = stats.score;
    saveScore(stats);
    updateHudBadge();
    playChime(gained);

    const rect = el.getBoundingClientRect();
    const cx = e.clientX || (rect.left + rect.width / 2);
    const cy = e.clientY || (rect.top + rect.height / 2);
    const badge = mult > 1 ? `+${gained} (${mult}x COMBO!)` : item.label;
    const color = item.points >= 50 ? "#f87171" : item.points >= 25 ? "#34d399" : "#93c5fd";
    burstParticles(cx, cy, badge, color);
    el.remove();
  };

  el.addEventListener("pointerdown", catchHandler);
  el.addEventListener("animationend", () => el.remove());
  layer.appendChild(el);
}

/** Triggers a celebratory burst of 16 festive targets (e.g., on cycle close). */
export function triggerXmasShower() {
  if (!active) {
    active = true;
    savePrefs();
    applyXmasDOM();
  }
  for (let i = 0; i < 16; i++) {
    setTimeout(() => spawnItem(true), i * 110);
  }
}

/** Toggles festive snowfall & mini-game mode on/off. */
export function toggleXmasMode() {
  active = !active;
  savePrefs();
  applyXmasDOM();
  updateHudBadge();
}

/** Resets current session score while preserving all-time best score. */
export function resetXmasScore() {
  saveScore({ score: 0, best: getXmasStats().best, caught: 0 });
  combo = 0;
  updateHudBadge();
}

function applyXmasDOM() {
  document.documentElement.classList.toggle("xmas-on", active);
  const layer = document.getElementById("xmas-layer");
  if (!active) {
    if (layer) layer.innerHTML = "";
    const g = document.querySelector(".xmas-garland");
    if (g) g.remove();
    clearInterval(spawnTimer);
    spawnTimer = null;
    return;
  }

  if (!document.querySelector(".xmas-garland")) {
    const g = document.createElement("div");
    g.className = "xmas-garland";
    g.setAttribute("aria-hidden", "true");
    document.body.prepend(g);
  }

  buildAmbientSnow(layer);

  if (!spawnTimer) {
    for (let i = 0; i < 7; i++) setTimeout(() => spawnItem(false), i * 320);
    spawnTimer = setInterval(() => spawnItem(false), 1150);
  }
}

/** Initializes the Christmas snow & seasonal mini-game on page boot. */
export function initChristmasGame() {
  getSavedPrefs();
  applyXmasDOM();
}
