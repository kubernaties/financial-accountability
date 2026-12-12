/**
 * Core Modal Backdrop & Toast Notification Primitives
 * Manages opening/closing modal dialogs, Escape-key dismissal, and transient toast banners.
 */
import { escapeHtml } from "../store.js";

export const esc = escapeHtml;
const root = () => document.getElementById("modal-root");

/** Closes any active modal dialog. */
export function closeModal() {
  const el = root();
  if (el) el.innerHTML = "";
}

/** Displays a transient toast notification in the bottom-right stack. */
export function showToast(msg, type = "info") {
  const stack = document.getElementById("toast-root");
  if (!stack) return;
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = msg;
  stack.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

/** Renders HTML content inside a centered modal backdrop and binds backdrop click dismissal. */
export function openModal(html) {
  root().innerHTML = `<div class="modal-backdrop" id="mb-close"><div class="modal-card" role="dialog" aria-modal="true">${html}</div></div>`;
  const card = root().querySelector(".modal-card");
  const focusTarget = card?.querySelector("[autofocus], input, select, textarea, button");
  setTimeout(() => focusTarget?.focus(), 0);
  document.getElementById("mb-close").addEventListener("click", e => {
    if (e.target.id === "mb-close") closeModal();
  });
}

// Allow Escape key to dismiss active modals
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && document.getElementById("mb-close")) closeModal();
});
