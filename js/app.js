/**
 * Application Bootstrapper
 * Service Worker, GitHub Sync, UI shell, offline awareness, global safety net.
 */
import { state, saveLocal, mergeRemoteState } from "./store.js";
import { renderApp } from "./ui/dashboard.js";
import { showToast } from "./ui/modal-core.js";
import * as Sync from "./services/github-sync.js";
import { initChristmasGame } from "./christmas-game.js";

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./service-worker.js").catch(() => {});
}

Sync.init({
  get: () => state,
  saveLocal,
  mergeRemote: mergeRemoteState,
  rerender: renderApp,
  toast: showToast,
  onStatus: () => renderApp()
});

window.addEventListener("fas-render", renderApp);

/** Offline / online banner */
function ensureNetBanner() {
  let bar = document.getElementById("net-banner");
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "net-banner";
    bar.setAttribute("role", "status");
    document.body.prepend(bar);
  }
  const offline = !navigator.onLine;
  bar.className = offline ? "net-banner offline" : "net-banner online";
  bar.textContent = offline
    ? "⚠ Offline — changes save on this device only. Sync when back online."
    : "";
  bar.style.display = offline ? "block" : "none";
}
window.addEventListener("online", () => {
  ensureNetBanner();
  showToast("Back online", "success");
  renderApp();
});
window.addEventListener("offline", () => {
  ensureNetBanner();
  showToast("You are offline — work continues locally", "info");
});
ensureNetBanner();

/** Global error safety — never silent-fail the UI */
window.addEventListener("error", ev => {
  console.error(ev.error || ev.message);
  showToast("Something went wrong — your data is safe in local storage", "error");
});
window.addEventListener("unhandledrejection", ev => {
  console.error(ev.reason);
  showToast("Background task failed — data on this device is intact", "error");
});

/** Keyboard: Ctrl/Cmd+K focuses quick amount; Ctrl/Cmd+S forces local save */
document.addEventListener("keydown", e => {
  const mod = e.ctrlKey || e.metaKey;
  if (!mod) return;
  if (e.key === "k" || e.key === "K") {
    const amt = document.getElementById("ie-amt");
    if (amt) {
      e.preventDefault();
      amt.focus();
      amt.select?.();
    }
  }
  if (e.key === "s" || e.key === "S") {
    e.preventDefault();
    saveLocal();
    showToast("Saved locally", "success");
  }
});

renderApp();
Sync.autoStart();
initChristmasGame();
