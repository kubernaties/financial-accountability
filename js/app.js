/**
 * Application Bootstrapper
 * Initializes the Service Worker, GitHub Cloud Sync hooks, UI shell renderer, and festive mini-game.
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

renderApp();
Sync.autoStart();
initChristmasGame();
