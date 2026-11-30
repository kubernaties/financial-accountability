import { state, saveLocal, mergeRemoteState } from "./store.js";
import { renderApp } from "./ui-dashboard.js";
import { showToast } from "./ui-modals.js";
import * as Sync from "./services/github-sync.js";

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

/** Light Christmas / New Year festive effect (November–January) */
function maybeStartChristmasEffect() {
  const m = new Date().getMonth(); // 0=Jan … 11=Dec
  if (m !== 10 && m !== 11 && m !== 0) return; // Nov, Dec, Jan only
  document.documentElement.classList.add("xmas-on");
  if (!document.querySelector(".xmas-garland")) {
    const g = document.createElement("div");
    g.className = "xmas-garland";
    g.setAttribute("aria-hidden", "true");
    document.body.prepend(g);
  }
  const flakes = 18;
  for (let i = 0; i < flakes; i++) {
    const s = document.createElement("span");
    s.className = "xmas-flake";
    s.textContent = ["❄", "❅", "❆", "•"][i % 4];
    s.style.left = `${Math.random() * 100}vw`;
    s.style.animationDuration = `${8 + Math.random() * 12}s`;
    s.style.animationDelay = `${Math.random() * 8}s`;
    s.style.fontSize = `${10 + Math.random() * 12}px`;
    document.body.appendChild(s);
  }
}

window.addEventListener("fas-render", renderApp);
renderApp();
Sync.autoStart();
maybeStartChristmasEffect();
