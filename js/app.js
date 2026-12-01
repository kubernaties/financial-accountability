/**
 * Application Bootstrapper
 * Initializes the Service Worker, GitHub Cloud Sync hooks, UI renderer, and festive mini-game.
 */
import { state, saveLocal, mergeRemoteState } from "./store.js";
import { renderApp } from "./ui/dashboard.js";
import { showToast } from "./ui/modal-core.js";
import * as Sync from "./services/github-sync.js";
import { initChristmasGame } from "./christmas-game.js";

// Register offline Service Worker if supported by the browser
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./service-worker.js").catch(() => {});
}

// Configure bidirectional GitHub sync callbacks
Sync.init({
  get: () => state,
  saveLocal,
  mergeRemote: mergeRemoteState,
  rerender: renderApp,
  toast: showToast,
  onStatus: () => renderApp()
});

// Global re-render event listener for decoupled modal actions
window.addEventListener("fas-render", renderApp);

// Initial render, background sync startup, and festive overlay initialization
renderApp();
Sync.autoStart();
initChristmasGame();
