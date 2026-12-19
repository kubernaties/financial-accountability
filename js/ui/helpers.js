/**
 * Shared UI helpers — date labels, DOM-safe ids, cash-verify badge HTML.
 * Keep presentational only; no store mutations here.
 */
import { escapeHtml } from "../store.js";
import { fmtMoney } from "../engine.js";

const esc = escapeHtml;

/** "2026-12-12" → "Saturday" */
export function weekdayName(dateStr) {
  if (!dateStr) return "";
  const d = new Date(String(dateStr).slice(0, 10) + "T12:00:00");
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { weekday: "long" });
}

/** "Saturday, 2026-12-12" */
export function formatDateWithDay(dateStr) {
  if (!dateStr) return "";
  const day = weekdayName(dateStr);
  return day ? `${day}, ${dateStr}` : String(dateStr);
}

/**
 * Age of an open loan / advance from its date (YYYY-MM-DD).
 * Thresholds: 0–2 ok, 3–6 watch (amber), 7–14 aged (red), 15+ critical (hot red).
 */
export function loanAgeInfo(dateStr, today = null) {
  const raw = String(dateStr || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return { days: 0, level: "ok", label: "", pillClass: "", rowClass: "" };
  }
  const start = new Date(raw + "T12:00:00");
  const end = today ? new Date(String(today).slice(0, 10) + "T12:00:00") : new Date();
  end.setHours(12, 0, 0, 0);
  let days = Math.floor((end.getTime() - start.getTime()) / 86400000);
  if (!Number.isFinite(days) || days < 0) days = 0;

  if (days >= 15) {
    return {
      days,
      level: "critical",
      label: `${days} days — settle soon`,
      pillClass: "rose age-critical",
      rowClass: "age-critical"
    };
  }
  if (days >= 7) {
    return {
      days,
      level: "aged",
      label: `${days} days open`,
      pillClass: "rose age-aged",
      rowClass: "age-aged"
    };
  }
  if (days >= 3) {
    return {
      days,
      level: "watch",
      label: `${days} days`,
      pillClass: "amber age-watch",
      rowClass: "age-watch"
    };
  }
  return {
    days,
    level: "ok",
    label: days === 0 ? "Today" : `${days}d`,
    pillClass: "",
    rowClass: ""
  };
}

/** Safe fragment for element ids from pool keys like "hold:xyz" */
export function safeDomId(value) {
  return String(value ?? "").replace(/[^a-zA-Z0-9_-]/g, "_");
}

/** Badge HTML for cash verification status object from engine.cashVerifyStatus */
export function verifyBadgeHtml(v) {
  if (!v) return `<span class="cv-badge neutral">Not verified yet</span>`;
  if (v.status === "matched") return `<span class="cv-badge ok">${esc(v.label)}</span>`;
  if (v.status === "short") return `<span class="cv-badge danger">${esc(v.label)}</span>`;
  if (v.status === "surplus") return `<span class="cv-badge info">${esc(v.label)}</span>`;
  return `<span class="cv-badge neutral">Not verified yet</span>`;
}

/** One cash-verify card (Main / Fine / Team / Personal). */
export function buildCashVerifyCardHtml({ pool, title, colorClass, colorHex, status, priority = false, checkedAt = null }) {
  const safeId = safeDomId(pool);
  const physVal = status?.physical != null ? String(status.physical) : "";
  const checked = checkedAt ? new Date(checkedAt).toLocaleString() : "Never";
  return `
    <article class="cash-verify-card ${esc(colorClass)}${priority ? " cv-priority" : ""}" data-pool="${esc(pool)}">
      <div class="cv-header" style="border-color:${esc(colorHex)}">
        <span class="cv-title">${esc(title)}${priority ? ' <span class="cv-prio-tag">FOCUS</span>' : ""}</span>
        ${verifyBadgeHtml(status)}
      </div>
      <div class="cv-body">
        <div class="cv-expected">
          <span class="cv-label">System Expected (Hand Cash)</span>
          <strong class="cv-amount">${fmtMoney(status?.expected ?? 0)}</strong>
        </div>
        <div class="cv-input-row">
          <label class="cv-label" for="cv-phys-${esc(safeId)}">Actual Physical Cash on Hand (৳)</label>
          <div class="cv-input-group">
            <input type="number" step="0.01" id="cv-phys-${esc(safeId)}" class="cv-phys-input" data-pool="${esc(pool)}" value="${esc(physVal)}" placeholder="Count & type total ৳" inputmode="decimal">
            <button type="button" class="btn sm primary cv-verify-btn" data-pool="${esc(pool)}">Verify Cash</button>
          </div>
        </div>
        <div class="cv-meta">Last checked: ${esc(checked)}</div>
        ${status?.stale ? `<div class="cv-meta" style="color:#fcd34d">Entries moved ${fmtMoney(status.movedSince)} since this count — the result above is still true for that moment; recount for a fresh check.</div>` : ""}
      </div>
    </article>
  `;
}

/** Clamp amount to 2 decimal money precision. */
export function money(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}
