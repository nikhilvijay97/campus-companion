/* ==========================================================================
   Campus Companion — core client runtime
   Thin wrapper around the existing DRF API (/api/...). Uses the Django
   session cookie set by accounts.views.LoginView, plus the CSRF token for
   unsafe methods, exactly like a normal same-origin Django app.
   ========================================================================== */

const CC = (() => {
  function getCookie(name) {
    const value = `; ${document.cookie}`;
    const parts = value.split(`; ${name}=`);
    if (parts.length === 2) return decodeURIComponent(parts.pop().split(";").shift());
    return null;
  }

  const CSRF_TOKEN = () => getCookie("csrftoken");

  /**
   * apiFetch('/api/products', { method: 'POST', body: {...} | FormData })
   * - JSON body auto-serialized (unless FormData is passed).
   * - Adds X-CSRFToken + credentials for same-origin session auth.
   * - Throws {status, data} on non-2xx so callers can show field errors.
   */
  async function apiFetch(path, opts = {}) {
    const url = path.startsWith("/api") ? path : `/api${path.startsWith("/") ? "" : "/"}${path}`;
    const headers = opts.headers ? { ...opts.headers } : {};
    let body = opts.body;

    const method = (opts.method || "GET").toUpperCase();
    if (method !== "GET" && method !== "HEAD") {
      headers["X-CSRFToken"] = CSRF_TOKEN();
    }
    if (body && !(body instanceof FormData)) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(body);
    }

    let res;
    try {
      res = await fetch(url, { method, headers, body, credentials: "same-origin" });
    } catch (netErr) {
      throw { status: 0, data: { detail: "Network error. Check your connection." } };
    }

    if (res.status === 204) return null;

    let data = null;
    const ct = res.headers.get("content-type") || "";
    if (ct.includes("application/json")) {
      data = await res.json().catch(() => null);
    } else {
      data = await res.text().catch(() => null);
    }

    if (!res.ok) {
      if (res.status === 401) {
        window.location.href = "/login/?next=" + encodeURIComponent(window.location.pathname);
      }
      throw { status: res.status, data };
    }
    return data;
  }

  // ------------------------------------------------------------- Toasts --
  function ensureToastStack() {
    let stack = document.querySelector(".toast-stack");
    if (!stack) {
      stack = document.createElement("div");
      stack.className = "toast-stack";
      document.body.appendChild(stack);
    }
    return stack;
  }

  const TOAST_ICONS = { success: "✓", error: "✕", info: "ℹ", warning: "⚠" };

  function toast(message, type = "info", timeout = 4200) {
    const stack = ensureToastStack();
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.innerHTML = `<span>${TOAST_ICONS[type] || "ℹ"}</span><span class="msg">${escapeHtml(message)}</span><span class="x">&times;</span>`;
    el.querySelector(".x").addEventListener("click", () => el.remove());
    stack.appendChild(el);
    if (timeout) setTimeout(() => el.remove(), timeout);
  }

  // ------------------------------------------------------------- Errors --
  /** Flattens DRF error payloads ({field: [..]} or {detail: ""}) into one readable line. */
  function firstError(data) {
    if (!data) return "Something went wrong. Please try again.";
    if (typeof data === "string") return data;
    if (data.detail) return Array.isArray(data.detail) ? data.detail[0] : data.detail;
    if (data.message) return data.message;
    const key = Object.keys(data)[0];
    if (!key) return "Something went wrong. Please try again.";
    const val = data[key];
    const msg = Array.isArray(val) ? val[0] : val;
    return key === "non_field_errors" ? msg : `${humanize(key)}: ${msg}`;
  }

  function applyFieldErrors(formEl, data) {
    if (!formEl || !data || typeof data !== "object") return;
    formEl.querySelectorAll(".error-text").forEach((e) => { e.textContent = ""; e.classList.remove("show"); });
    formEl.querySelectorAll(".input-error").forEach((e) => e.classList.remove("input-error"));
    Object.keys(data).forEach((field) => {
      const input = formEl.querySelector(`[name="${field}"]`);
      const box = formEl.querySelector(`[data-error-for="${field}"]`);
      const msg = Array.isArray(data[field]) ? data[field][0] : data[field];
      if (input) input.classList.add("input-error");
      if (box) { box.textContent = msg; box.classList.add("show"); }
    });
  }

  function humanize(key) {
    return key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  }

  function escapeHtml(str) {
    const d = document.createElement("div");
    d.textContent = String(str);
    return d.innerHTML;
  }

  function timeAgo(dateStr) {
    const d = new Date(dateStr);
    const secs = Math.floor((Date.now() - d.getTime()) / 1000);
    if (secs < 60) return "just now";
    const mins = Math.floor(secs / 60);
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    if (days < 30) return `${days}d ago`;
    return d.toLocaleDateString();
  }

  function money(v) {
    const n = Number(v);
    return "₹" + (isNaN(n) ? "0" : n.toLocaleString("en-IN", { maximumFractionDigits: 2 }));
  }

  function qs(params) {
    const p = new URLSearchParams();
    Object.entries(params || {}).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") p.append(k, v);
    });
    const s = p.toString();
    return s ? `?${s}` : "";
  }

  function debounce(fn, wait = 350) {
    let t;
    return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), wait); };
  }

  function el(html) {
    const t = document.createElement("template");
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }

  function skeletonCards(n = 6) {
    return `<div class="grid-cards">${Array(n).fill('<div class="skeleton skel-card"></div>').join("")}</div>`;
  }

  function emptyState(icon, title, sub, actionHtml = "") {
    return `<div class="empty-state fade-in"><div class="ic">${icon}</div><h3>${escapeHtml(title)}</h3><p>${escapeHtml(sub)}</p>${actionHtml}</div>`;
  }

  return {
    apiFetch, toast, firstError, applyFieldErrors, humanize, escapeHtml,
    timeAgo, money, qs, debounce, el, skeletonCards, emptyState, getCookie,
  };
})();

/* ------------------------------------------------------------ Global chrome */
document.addEventListener("DOMContentLoaded", () => {
  // Mobile sidebar toggle
  const toggle = document.querySelector(".nav-toggle");
  const sidebar = document.querySelector(".sidebar");
  const backdrop = document.querySelector(".sidebar-backdrop");
  if (toggle && sidebar && backdrop) {
    toggle.addEventListener("click", () => { sidebar.classList.add("open"); backdrop.classList.add("show"); });
    backdrop.addEventListener("click", () => { sidebar.classList.remove("open"); backdrop.classList.remove("show"); });
  }

  // Logout — the dedicated /logout/ page performs the actual API call.
  document.querySelectorAll("[data-logout]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      window.location.href = "/logout/";
    });
  });

  // Notification bell badge (polling)
  const bellBadge = document.querySelector("#notif-badge");
  if (bellBadge) {
    const refresh = async () => {
      try {
        const data = await CC.apiFetch("/notifications");
        if (data.unread_count > 0) {
          bellBadge.textContent = data.unread_count > 9 ? "9+" : data.unread_count;
          bellBadge.classList.remove("hidden");
        } else {
          bellBadge.classList.add("hidden");
        }
      } catch (e) { /* silent */ }
    };
    refresh();
    setInterval(refresh, 20000);
  }

  // Global search box -> /search/?q=
  const gsearch = document.querySelector("#global-search");
  if (gsearch) {
    gsearch.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && gsearch.value.trim()) {
        window.location.href = "/search/?q=" + encodeURIComponent(gsearch.value.trim());
      }
    });
  }
});
