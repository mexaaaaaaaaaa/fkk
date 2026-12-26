/* Petalnodes Part 2 layer: theme (dark default / light), undo toast,
   inline form errors, client error tracking, feature flags, and
   lazy code-split loading of the aesthetic layers (app6-app9).
   No emoji. Nothing here removes an existing feature: every piece
   degrades to the previous behaviour if it fails or is flag-off. */
(function () {
  "use strict";
  var VERSION = "20261226part3";
  var flags = { undo: true, theme_toggle: true, error_reporting: true,
                lazy_aesthetic: true };
  window.PN_FLAGS = flags;

  /* ---- feature flags (server env, safe booleans only) ---- */
  fetch("/api/flags", { credentials: "same-origin" })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) {
      if (d && d.flags) {
        Object.keys(flags).forEach(function (k) {
          if (typeof d.flags[k] === "boolean") flags[k] = d.flags[k];
        });
      }
      applyTheme(currentTheme());
    })
    .catch(function () { /* defaults stay on */ });

  /* ---- dark / light theme (dark is the house default) ---- */
  function currentTheme() {
    try {
      var saved = localStorage.getItem("pn_theme");
      if (saved === "light" || saved === "dark") return saved;
    } catch (e) {}
    return "dark";
  }
  function applyTheme(theme) {
    if (!flags.theme_toggle) theme = "dark";
    document.documentElement.setAttribute("data-theme", theme);
    var btn = document.getElementById("themeToggle");
    if (btn) {
      btn.textContent = theme === "dark" ? "Light" : "Dark";
      btn.setAttribute("aria-label",
        theme === "dark" ? "Switch to light theme" : "Switch to dark theme");
      btn.hidden = !flags.theme_toggle;
    }
  }
  applyTheme(currentTheme());
  document.addEventListener("DOMContentLoaded", function () {
    applyTheme(currentTheme());
    var btn = document.getElementById("themeToggle");
    if (btn) btn.addEventListener("click", function () {
      var next = currentTheme() === "dark" ? "light" : "dark";
      try { localStorage.setItem("pn_theme", next); } catch (e) {}
      applyTheme(next);
    });
  });

  /* ---- undo toast: reversible actions get a real Undo button ---- */
  window.PNUndo = function (message, undoFn) {
    if (!flags.undo || typeof undoFn !== "function") return false;
    var wrap = document.getElementById("toastWrap") ||
      document.getElementById("toastWrapGlobal");
    if (!wrap) {
      wrap = document.createElement("div");
      wrap.id = "toastWrapGlobal";
      wrap.className = "toast-wrap";
      document.body.appendChild(wrap);
    }
    var t = document.createElement("div");
    t.className = "pn-toast pn-toast-undo";
    t.setAttribute("role", "status");
    var span = document.createElement("span");
    span.textContent = message;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "pn-undo-btn";
    btn.textContent = "Undo";
    var done = false;
    var timer = setTimeout(function () { t.remove(); }, 8000);
    btn.addEventListener("click", function () {
      if (done) return;
      done = true;
      clearTimeout(timer);
      btn.disabled = true;
      btn.textContent = "Undoing...";
      Promise.resolve()
        .then(undoFn)
        .then(function () { t.remove(); })
        .catch(function () {
          btn.disabled = false;
          btn.textContent = "Undo failed - retry";
          done = false;
        });
    });
    t.appendChild(span);
    t.appendChild(btn);
    wrap.appendChild(t);
    return true;
  };

  /* ---- inline form errors (next to the field, not only a toast) ---- */
  window.PNFormError = function (field, message) {
    if (!field) return false;
    clearFieldError(field);
    field.setAttribute("aria-invalid", "true");
    field.classList.add("pn-input-error");
    var err = document.createElement("p");
    err.className = "field-error";
    err.setAttribute("role", "alert");
    err.id = (field.id || "field") + "-error";
    err.textContent = message;
    field.setAttribute("aria-describedby", err.id);
    if (field.parentNode) field.parentNode.appendChild(err);
    field.addEventListener("input", function onInput() {
      clearFieldError(field);
      field.removeEventListener("input", onInput);
    });
    try { field.focus(); } catch (e) {}
    return true;
  };
  function clearFieldError(field) {
    field.removeAttribute("aria-invalid");
    field.removeAttribute("aria-describedby");
    field.classList.remove("pn-input-error");
    var old = field.parentNode &&
      field.parentNode.querySelector(".field-error");
    if (old) old.remove();
  }
  window.PNClearFormError = clearFieldError;

  /* ---- client error tracking (allowlisted fields, capped, deduped) ---- */
  var sent = 0;
  var seen = {};
  function reportError(kind, message) {
    if (!flags.error_reporting || sent >= 5) return;
    var key = kind + ":" + String(message || "").slice(0, 120);
    if (seen[key]) return;
    seen[key] = true;
    sent += 1;
    var payload = JSON.stringify({
      kind: kind,
      message: String(message || "unknown").slice(0, 300),
      page: location.pathname + location.hash.slice(0, 60),
      version: VERSION
    });
    try {
      if (navigator.sendBeacon) {
        navigator.sendBeacon("/api/error-report",
          new Blob([payload], { type: "application/json" }));
      } else {
        fetch("/api/error-report", { method: "POST", body: payload,
          headers: { "Content-Type": "application/json" },
          keepalive: true }).catch(function () {});
      }
    } catch (e) {}
  }
  window.addEventListener("error", function (e) {
    reportError("error", e && e.message);
  });
  window.addEventListener("unhandledrejection", function (e) {
    reportError("unhandledrejection",
      e && e.reason && (e.reason.message || e.reason));
  });

  /* ---- code split: aesthetic layers load after first paint, in
     order, only where they belong (public pages). Console routes
     never pay for them. ---- */
  var LAZY = ["app6.js", "app7.js", "app8.js", "app9.js"];
  function loadLazy(i) {
    if (i >= LAZY.length) return;
    var s = document.createElement("script");
    s.src = LAZY[i] + "?v=" + VERSION;
    s.defer = true;
    s.onload = function () { loadLazy(i + 1); };
    s.onerror = function () { loadLazy(i + 1); };
    document.body.appendChild(s);
  }
  function scheduleLazy() {
    if (!flags.lazy_aesthetic) { loadLazy(0); return; }
    if (/^#(control|servers|verify)/.test(location.hash)) return;
    var idle = window.requestIdleCallback ||
      function (fn) { return setTimeout(fn, 600); };
    idle(function () { loadLazy(0); }, { timeout: 1500 });
  }
  if (document.readyState === "complete") scheduleLazy();
  else window.addEventListener("load", scheduleLazy);
})();
