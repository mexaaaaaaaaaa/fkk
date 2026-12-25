// Petalnodes Bot Dashboard
// Public landing page about the bot (live stats when available, static features/
// commands) plus a Discord-login console: log in, choose your server,
// and every module opens for that server. No token is ever asked in UI.
// Every number shown in the admin app comes from the bot API; nothing is
// invented, and every button is wired to a real action.
(function () {
  "use strict";

  // Public stats/commands only, via the server-side allowlist proxy.
  function publicApiUrl(name) { return "/api/public?path=" + name; }

  // ---------------------------------------------------------------- helpers
  function $(id) { return document.getElementById(id); }
  function esc(v) {
    return String(v === null || v === undefined ? "" : v)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function fmtNum(v) {
    if (v === null || v === undefined || v === "") return "—";
    var n = Number(v);
    return isNaN(n) ? "—" : n.toLocaleString("en-IN");
  }
  function fmtUptime(sec) {
    var s = Number(sec);
    if (!isFinite(s) || s < 0) return "—";
    var d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600),
        m = Math.floor((s % 3600) / 60);
    if (d > 0) return d + "d " + h + "h " + m + "m";
    if (h > 0) return h + "h " + m + "m";
    return m + "m " + Math.floor(s % 60) + "s";
  }
  function fmtDate(v) {
    if (v === null || v === undefined || v === "") return "—";
    var d = typeof v === "number" ? new Date(v < 1e12 ? v * 1000 : v) : new Date(v);
    return isNaN(d.getTime()) ? String(v) : d.toLocaleString("en-IN");
  }
  function pickArray(data, keys) {
    if (Array.isArray(data)) return data;
    if (!isObj(data)) return [];
    for (var i = 0; i < keys.length; i++) {
      if (Array.isArray(data[keys[i]])) return data[keys[i]];
    }
    var found = [];
    Object.keys(data).forEach(function (k) {
      if (!found.length && Array.isArray(data[k]) && data[k].length && isObj(data[k][0])) found = data[k];
    });
    return found;
  }
  function cellText(v) {
    if (v === null || v === undefined || v === "") return "—";
    if (typeof v === "boolean") return v ? "Yes" : "No";
    if (Array.isArray(v)) return v.map(cellText).join(", ") || "—";
    if (isObj(v)) return v.name || v.username || v.title || v.id || JSON.stringify(v);
    return String(v);
  }
  function show(el, on) {
    if (!el) return;
    el.hidden = !on;
    el.style.display = on ? "" : "none";
  }

  // Small self-contained styles for dashboard-only pieces (form layout,
  // toasts, nav items, embed preview). Page-level look comes from style.css.
  function injectStyles() {
    if ($("pn-dash-styles")) return;
    var s = document.createElement("style");
    s.id = "pn-dash-styles";
    s.textContent = [
      ".pn-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr));gap:14px}",
      ".pn-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}",
      ".pn-field{display:flex;flex-direction:column;gap:6px;margin-bottom:12px}",
      ".pn-field label{font-weight:600;font-size:14px}",
      ".pn-input{width:100%;padding:10px 12px;border:1px solid var(--border-strong,#E3D3DB);border-radius:12px;background:var(--surface,#fff);min-height:46px;color:inherit;font:inherit;box-sizing:border-box}",
      ".pn-muted{opacity:.75;font-size:14px}",
      ".pn-table-wrap{overflow-x:auto}",
      ".pn-nav-item{display:block;width:100%;text-align:left;background:none;border:0;color:inherit;font:inherit;padding:9px 12px;border-radius:10px;cursor:pointer}",
      ".pn-nav-item:hover{background:rgba(244,166,193,.20)}",
      ".pn-nav-item.active{background:var(--surface,#1d1d1f);color:var(--accent,#cf7d9b);font-weight:650}",
      ".pn-toast{background:var(--surface-2,#262628);color:var(--ink,#f4f0f1);border:1px solid var(--line-strong,#3c3c42);border-left:4px solid var(--accent,#cf7d9b);border-radius:12px;padding:12px 16px;margin-top:10px;box-shadow:0 12px 30px -10px rgba(0,0,0,.65);max-width:360px}",
      ".pn-toast.error{border-left-color:var(--bad,#e58274);color:var(--bad,#e58274)}",
      ".pn-embed-preview{border-left:4px solid var(--accent,#cf7d9b);background:#1e1f22;border-radius:8px;padding:14px 16px;white-space:pre-wrap;word-break:break-word}",
      ".pn-embed-preview img{max-width:100%;border-radius:8px;margin-top:10px}",
      ".pn-toggle-row{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 0}",
      ".pn-section-title{margin:22px 0 12px}",
      ".pn-palette-item{display:block;width:100%;text-align:left;background:none;border:0;color:inherit;font:inherit;padding:10px 12px;border-radius:8px;cursor:pointer}",
      ".pn-palette-item.active,.pn-palette-item:hover{background:rgba(232,93,138,.15)}",
      ".music-np{display:flex;gap:14px;align-items:center;flex-wrap:wrap}",
      ".music-art{width:76px;height:76px;border-radius:14px;object-fit:cover;background:var(--soft-pink,#FBE7EF);display:flex;align-items:center;justify-content:center;color:var(--pink-ink,#B44A74);flex:0 0 auto}",
      ".music-art svg{width:34px;height:34px}",
      ".music-progress{height:8px;border-radius:99px;background:rgba(232,93,138,.16);overflow:hidden;margin-top:10px}",
      ".music-progress>span{display:block;height:100%;background:var(--accent,#cf7d9b);border-radius:99px}",
      ".music-queue-row{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--line,#EBDCC8)}",
      ".music-queue-main{min-width:0;flex:1}",
      ".music-queue-title{font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
      "input[type=range].music-volume{accent-color:var(--accent,#cf7d9b);flex:1 1 160px;min-width:140px}",
      ".pn-card{background:var(--card,#fff);border:1px solid var(--line,#EBDCC8);border-radius:16px;padding:18px;margin-bottom:14px}",
      ".pn-card textarea,.pn-card input{width:100%;padding:10px 12px;border:1px solid var(--border-strong,#E3D3DB);border-radius:12px;background:var(--surface,#fff);min-height:46px;color:inherit;font:inherit;box-sizing:border-box;margin:6px 0 12px}",
      ".pn-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-top:12px}",
      ".pn-stat{border:1px solid var(--line,#EBDCC8);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:4px}"
    ].join("\n");
    document.head.appendChild(s);
  }

  function toast(message, isError) {
    var wrap = $("toastWrap");
    if (!wrap || wrap.offsetParent === null && $("appView") && $("appView").hidden) {
      wrap = $("toastWrapGlobal");
      if (!wrap) {
        wrap = document.createElement("div");
        wrap.id = "toastWrapGlobal";
        wrap.className = "toast-wrap";
        wrap.setAttribute("aria-live", "polite");
        document.body.appendChild(wrap);
      }
    }
    var t = document.createElement("div");
    t.className = "pn-toast" + (isError ? " error" : "");
    t.setAttribute("role", isError ? "alert" : "status");
    t.textContent = message;
    wrap.appendChild(t);
    setTimeout(function () { t.remove(); }, 4500);
  }

  function skeletonHTML(rows) {
    var out = '<div class="stat-grid">';
    for (var i = 0; i < (rows || 4); i++) out += '<div class="skeleton" style="min-height:90px"></div>';
    return out + "</div>";
  }
  function emptyHTML(message, retryModule) {
    return '<div class="empty"><p>' + esc(message) + "</p>" +
      (retryModule ? '<p style="margin-top:10px"><button type="button" class="btn btn-ghost" data-retry="' +
        esc(retryModule) + '">Retry</button></p>' : "") + "</div>";
  }
  function statCard(label, value) {
    return '<div class="stat-card"><span class="pn-muted">' + esc(label) +
      '</span><div style="font-size:26px;font-weight:700">' + esc(value) + "</div></div>";
  }
  function badge(text, ok) {
    return '<span class="badge"' + (ok === true ? ' style="background:#1e2e26;color:#7fcda3"' :
      ok === false ? ' style="background:#332220;color:#e89a8f"' : "") + ">" + esc(text) + "</span>";
  }
  function switchHTML(attrs, checked, label) {
    return '<label class="switch" aria-label="' + esc(label || "Toggle") +
      '"><input type="checkbox" ' + attrs + (checked ? " checked" : "") +
      '><span class="slider"></span></label>';
  }
  var ICON_PATHS = {
    profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/>',
    overview: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
    bot: '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 8V4M8 4h8"/><circle cx="9" cy="14" r="1.2"/><circle cx="15" cy="14" r="1.2"/>',
    commands: '<path d="M5 6l5 5-5 5M12 17h7"/>',
    features: '<path d="M4 8h10M18 8h2M4 16h4M12 16h8"/><circle cx="16" cy="8" r="2.2"/><circle cx="10" cy="16" r="2.2"/>',
    tickets: '<path d="M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2.5 2.5 0 0 0 0 5v1a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-1a2.5 2.5 0 0 0 0-5V8Z"/><path d="M13 6v2M13 11v2M13 16v2"/>',
    welcome: '<path d="M4 11a8 8 0 0 1 16 0"/><path d="M4 11v3a2 2 0 0 0 2 2h1v-7H6a2 2 0 0 0-2 2ZM20 11v3a2 2 0 0 1-2 2h-1v-7h1a2 2 0 0 1 2 2Z"/><path d="M17 16v1a3 3 0 0 1-3 3h-2"/>',
    embeds: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M8 5v14"/>',
    moderation: '<path d="m14 5 5 5L8.5 20.5a2.1 2.1 0 0 1-3-3L14 5Z"/><path d="m12 7 5 5"/>',
    security: '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3Z"/><path d="m9 12 2 2 4-4"/>',
    automod: '<circle cx="12" cy="12" r="9"/><path d="M5.5 5.5l13 13"/>',
    roles: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><path d="M16 5.5a3.5 3.5 0 0 1 0 6M18.5 14.8c1.7.8 2.5 2.4 2.5 5.2"/>',
    leveling: '<path d="M12 4l2.3 4.7 5.2.8-3.8 3.6.9 5.2L12 15.9l-4.6 2.4.9-5.2L4.5 9.5l5.2-.8L12 4Z"/>',
    giveaways: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8h14v-8M12 8v12M12 8s-4 0-4-2.5S12 3 12 8ZM12 8s4 0 4-2.5S12 3 12 8Z"/>',
    suggestions: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 1 3.5 10.9c-.7.5-1 1.2-1 2.1h-5c0-.9-.3-1.6-1-2.1A6 6 0 0 1 12 3Z"/>',
    logs: '<path d="M6 3h9l4 4v14H6V3Z"/><path d="M15 3v4h4M9 12h6M9 16h6"/>',
    analytics: '<path d="M4 20V10M10 20V4M16 20v-8M21 20H3"/>',
    economy: '<circle cx="12" cy="12" r="9"/><path d="M12 7v10M15 9.5c-.6-1-1.7-1.5-3-1.5-1.7 0-3 .9-3 2.2 0 3 6 1.6 6 4 0 1.3-1.3 2.3-3 2.3-1.4 0-2.6-.6-3.2-1.7"/>',
    automations: '<path d="M13 2 4.5 13.5H11L9.5 22 19 10h-6.5L13 2Z"/>',
    backups: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z"/><path d="M4 19a2 2 0 0 1 2-2h13"/><path d="M12 7v6M9.5 10.5 12 13l2.5-2.5"/>',
    ai: '<path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/><circle cx="12" cy="12" r="3"/>',
    settings: '<circle cx="12" cy="12" r="3.2"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z"/>',
    panic: '<path d="M12 3 2.5 20h19L12 3Z"/><path d="M12 10v4M12 17.2v.3"/>',
    antibetray: '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3Z"/><path d="M9.5 9.5l5 5M14.5 9.5l-5 5"/>',
    imageblock: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m5 19 5-5 3 3 3-3 3 3"/><path d="M4 4l16 16"/>',
    warden: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>',
    containers: '<path d="M12 3 3 7.5v9L12 21l9-4.5v-9L12 3Z"/><path d="M3 7.5 12 12l9-4.5M12 12v9"/>',
    voicehubs: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    music: '<path d="M9 18V6l10-2v11"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="15" r="2.5"/>',
    serverpage: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/>',
    serverlog: '<path d="M4 6h16M4 12h16M4 18h10"/><circle cx="19" cy="18" r="1.4"/>',
    check: '<path d="m4.5 12.5 5 5 10-11"/>',
    plug: '<path d="M9 7V3M15 7V3M7 7h10v4a5 5 0 0 1-10 0V7ZM12 16v5"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    hash: '<path d="M9 4 7 20M17 4l-2 16M4 9h17M3 15h17"/>',
    key: '<circle cx="8" cy="15" r="4.5"/><path d="m11.2 11.8 8.3-8.3M16 7l3 3M13.5 9.5l2.5 2.5"/>',
    link: '<path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    server: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><circle cx="7" cy="7.5" r="1"/><circle cx="7" cy="16.5" r="1"/>'
  };
  function icon(name, cls) {
    return '<svg class="' + (cls || "") + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      (ICON_PATHS[name] || ICON_PATHS.overview) + "</svg>";
  }
  function copyText(text, doneMsg) {
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); toast(doneMsg || "Copied."); }
      catch (e) { toast("Copy failed — select the text manually.", true); }
      ta.remove();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(doneMsg || "Copied."); }, fallback);
    } else fallback();
  }

  // Generic table from row objects. cols: [{key,label,format?}] or inferred.
  function tableHTML(rows, cols) {
    if (!rows.length) return "";
    if (!cols) {
      var seen = {};
      cols = [];
      rows.forEach(function (r) {
        if (isObj(r)) Object.keys(r).forEach(function (k) {
          if (!seen[k] && cols.length < 8) { seen[k] = 1; cols.push({ key: k, label: k.replace(/_/g, " ") }); }
        });
      });
      if (!cols.length) cols = [{ key: "_v", label: "Value" }];
    }
    var head = cols.map(function (c) { return "<th>" + esc(c.label) + "</th>"; }).join("");
    var body = rows.map(function (r) {
      var row = isObj(r) ? r : { _v: r };
      return "<tr>" + cols.map(function (c) {
        var v = row[c.key];
        if (c.format) return "<td>" + c.format(v, row) + "</td>";
        if (/(_at|_time|timestamp|date|ends|created|last_)/i.test(c.key) && v) return "<td>" + esc(fmtDate(v)) + "</td>";
        var text = cellText(v);
        return '<td title="' + esc(text) + '">' + esc(text) + "</td>";
      }).join("") + "</tr>";
    }).join("");
    return '<div class="pn-table-wrap"><table><thead><tr>' + head +
      "</tr></thead><tbody>" + body + "</tbody></table></div>";
  }
  function numericCards(data, skip) {
    if (!isObj(data)) return "";
    var cards = "";
    Object.keys(data).forEach(function (k) {
      if (skip && skip.indexOf(k) !== -1) return;
      var v = data[k];
      if (typeof v === "number") cards += statCard(k.replace(/_/g, " "), fmtNum(v));
      else if (typeof v === "boolean") cards += statCard(k.replace(/_/g, " "), v ? "On" : "Off");
    });
    return cards ? '<div class="stat-grid">' + cards + "</div>" : "";
  }

  // ------------------------------------------------------------------- state
  var state = {
    connected: false,
    config: null,
    configGuildId: "",
    configInflight: null,
    navSeq: 0,
    renderGuildId: "",
    pendingModule: "",
    overview: null,
    currentModule: "overview",
    paletteIndex: 0,
    user: null,          // Discord user from /api/auth/me (public dashboard)
    guilds: null,        // manageable servers from /api/guilds
    currentGuild: null,  // server open in the setup form
    guildConfig: null,
    stats: null,         // last /api/stats payload (public)
    statsOk: false,
    latencyHistory: [],  // real latency samples from /api/stats polls
    publicCommands: null // cached command list for #commands-page
  };

  // Bot invite link. Static page, so the bot application client id is
  // written here directly; update it if the bot application ever changes.
  var BOT_INVITE_URL = "https://discord.com/oauth2/authorize?client_id=1566821386130030642&permissions=8&scope=bot%20applications.commands";

  function selectedGuildId() {
    return state.currentGuild ? String(state.currentGuild.id) : "";
  }
  function errorRef(data) {
    return data && data.error_id ? " (Ref: " + data.error_id + ")" : "";
  }
  function apiError(status, data) {
    if (status === 401) return "Please log in with Discord first." + errorRef(data);
    if (status === 403) return ((data && data.error) || "You do not have permission in this server.") + errorRef(data);
    if (data && data.error) return String(data.error) + errorRef(data);
    if (data && data.message) return String(data.message) + errorRef(data);
    return "Request failed (HTTP " + status + ")." + errorRef(data);
  }
  function consoleProxyUrl(path, params) {
    var url = "/api/console-proxy?path=" + encodeURIComponent(path) +
      "&guild_id=" + encodeURIComponent(selectedGuildId());
    if (params) {
      Object.keys(params).forEach(function (k) {
        if (params[k] !== undefined && params[k] !== null &&
            params[k] !== "") {
          url += "&" + encodeURIComponent(k) + "=" +
            encodeURIComponent(params[k]);
        }
      });
    }
    return url;
  }
  function staleError() {
    var err = new Error("Stale response ignored.");
    err.stale = true;
    return err;
  }
  var apiInflight = {};
  // Short-TTL read cache: hopping between modules re-asks for the same
  // overview/features/sections; 15s of reuse cuts bot + Discord calls
  // without showing meaningfully stale state. Live/actionable reads
  // (music, tickets, transcripts, moderation) are never cached, and
  // every successful POST clears the whole cache so a save is always
  // followed by fresh data.
  var apiCache = {};
  var API_CACHE_TTL_MS = 15000;
  var API_NO_CACHE = { "/api/music/state": 1, "/api/tickets": 1,
    "/api/transcripts": 1, "/api/moderation": 1,
    "/api/security/incidents": 1 };
  function apiGet(path, params) {
    // Capture guild + render sequence: if the user switches server or
    // module while this is in flight, the response belongs to the old
    // context and must never render into the new one. Identical GETs in
    // the same render share one in-flight request instead of duplicating
    // bot/Discord calls.
    var guildId = selectedGuildId();
    var seq = state.navSeq;
    var cacheKey = guildId + "|" + consoleProxyUrl(path, params);
    var cached = apiCache[cacheKey];
    if (cached && Date.now() < cached.exp) {
      return Promise.resolve(cached.data);
    }
    var key = guildId + "|" + seq + "|" + cacheKey;
    if (apiInflight[key]) return apiInflight[key];
    var promise = fetch(consoleProxyUrl(path, params)).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (selectedGuildId() !== guildId || state.navSeq !== seq) throw staleError();
        if (!res.ok) {
          var err = new Error(apiError(res.status, data));
          err.status = res.status;
          throw err;
        }
        if (!API_NO_CACHE[path]) {
          apiCache[cacheKey] = { exp: Date.now() + API_CACHE_TTL_MS, data: data };
        }
        return data;
      });
    }, function () { throw new Error("Could not reach the dashboard server. Please try again."); });
    apiInflight[key] = promise;
    promise.catch(function () {}).then(function () {
      if (apiInflight[key] === promise) delete apiInflight[key];
    });
    return promise;
  }
  function apiPost(path, body) {
    return fetch(consoleProxyUrl(path), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {})
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) {
          var err = new Error(apiError(res.status, data));
          err.status = res.status;
          throw err;
        }
        apiCache = {};
        state.config = null;
        state.configGuildId = "";
        return data;
      });
    }, function () { throw new Error("Could not reach the dashboard server. Please try again."); });
  }
  function postToast(path, body, successMsg) {
    return apiPost(path, body).then(function (data) {
      toast((data && data.message) || successMsg || "Saved.");
      return data;
    }).catch(function (err) {
      toast(err.message, true);
      throw err;
    });
  }
  function getConfig(force) {
    var guildId = selectedGuildId();
    if (force) {
      Object.keys(apiCache).forEach(function (k) {
        if (k.indexOf(guildId + "|") === 0 &&
            k.indexOf("path=%2Fapi%2Fconfig") !== -1) delete apiCache[k];
      });
    }
    if (!force && state.config && state.configGuildId === guildId) {
      return Promise.resolve(state.config);
    }
    if (!force && state.configInflight &&
        state.configInflight.guildId === guildId) {
      return state.configInflight.promise;
    }
    var promise = apiGet("/api/config").then(function (cfg) {
      if (selectedGuildId() === guildId) {
        state.config = cfg;
        state.configGuildId = guildId;
      }
      return cfg;
    });
    state.configInflight = { guildId: guildId, promise: promise };
    promise.catch(function () {}).then(function () {
      if (state.configInflight && state.configInflight.promise === promise) {
        state.configInflight = null;
      }
    });
    return promise;
  }
  function channelOptions(cfg, selected) {
    var channels = (cfg && cfg.channels) || [];
    if (!channels.length) return '<option value="">No channels available</option>';
    return channels.map(function (c) {
      return '<option value="' + esc(c.id) + '"' + (String(c.id) === String(selected) ? " selected" : "") +
        ">#" + esc(c.name) + "</option>";
    }).join("");
  }

  // ------------------------------------------------------------- public page
  var STATIC_FEATURES = [
    ["Moderation", "Ban, kick, timeout, warnings, a case system, staff notes, appeals, mass roles, purge, channel locks and slowmode."],
    ["Automod", "Bad-word filtering, anti-link and anti-invite protection, caps and mention-spam detection, and scam protection."],
    ["Anti-Nuke Security", "Detection of mass channel and role deletions and mass bans, a trusted whitelist, raid mode, panic lock and anti-alt checks."],
    ["Verification", "Button or captcha verification with restrictions for unverified members and automatic role assignment."],
    ["Welcome", "Welcome images and direct messages, goodbye messages, boost notifications and join/leave logging."],
    ["Tickets", "Support, billing, sales and report tickets with claiming, transfers, ratings and HTML transcripts."],
    ["Leveling and Economy", "Message XP, ranks, level roles, coins, daily and weekly rewards, work, a shop and inventories."],
    ["Giveaways and Events", "Giveaways with rerolls, suggestion voting, polls, birthdays, a counting game and a starboard."],
    ["NP — No-Prefix System", "Trusted users run commands without the ! prefix. The owner always has NP; grant timed or lifetime access with !np add."],
    ["Custom Commands", "Create your own trigger commands with !cc, schedule announcements and follow social feeds."],
    ["Backup and Recovery", "Server structure backup and restore, plus database backups."],
    ["Live Statistics", "Real community statistics on this page whenever the bot is online."]
  ];
  var STATIC_COMMANDS = [
    ["Announcements and Panels", "!announce !update !panel !setup all !embed !say !np"],
    ["Moderation", "!ban !kick !timeout !warn !warnings !purge !lock !unlock !slowmode !nick !massrole !case !staffnote !notes !appeal !tempban !softban"],
    ["Security", "!antinuke !raidmode !panic !automod !filter !captcha !altconfig !scamfilter"],
    ["Welcome and Roles", "!autorole !rr !rolespanel !temprole !welcomedm !tempvoice"],
    ["Tickets and Support", "!ticketadd !ticketclaim !ticketclose !transcript !faq !ask"],
    ["Leveling and Economy", "!rank !leveltop !balance !daily !weekly !work !pay !shop !inventory !baltop"],
    ["Giveaways and Fun", "!gstart !gend !greroll !poll !confess !suggest !counting !starboard !birthday"],
    ["Utility", "!userinfo !serverinfo !avatar !ping !remind !analytics !social !scheduleannounce !cc !serverbackup !help"],
    ["Music", "!join !play !skip !queue !nowplaying !volume !loop !shuffle !leave"],
    ["Owner", "!wipeall !testwelcome !backupdb !serverrestore !np"]
  ];

  var FEATURE_ICONS = ["moderation", "automod", "security", "check", "welcome", "tickets",
    "leveling", "giveaways", "commands", "automations", "backups", "analytics"];
  var FEATURE_DETAILS = [
    ["Ban, kick, timeout and warn with a full case history", "Staff notes and appeals built in", "Purge, channel locks, slowmode and mass roles"],
    ["Bad-word, link and invite filtering", "Caps and mention-spam detection", "Scam-link protection that updates with the bot"],
    ["Mass channel/role/ban detection with instant response", "Trusted whitelist so staff are never flagged", "Raid mode, panic lock and anti-alt checks"],
    ["Button or captcha verification", "Unverified members stay restricted", "Verified members are backed up for restore"],
    ["Welcome images and DMs", "Goodbye and boost messages", "Join/leave logging to your log channel"],
    ["Support, billing, sales and report panels", "Claiming, transfers and ratings", "Full HTML transcripts you can share by link"],
    ["Message XP, ranks and level roles", "Coins with daily/weekly rewards and work", "Shop, inventories and leaderboards"],
    ["Giveaways with rerolls", "Polls, suggestions and birthdays", "Counting game and starboard"],
    ["Trusted users skip the ! prefix entirely", "Timed or lifetime grants with !np add", "The owner always has NP"],
    ["Your own trigger commands with !cc", "Scheduled announcements", "Social feed posting"],
    ["Server structure backup and restore", "Database backups from Discord", "Verified-member restore to a new server"],
    ["Real numbers from the bot, never invented", "Latency, uptime and command activity", "Honest unavailable state when the bot is offline"]
  ];
  function renderPublicStatic() {
    var feats = $("featuresGrid");
    if (feats) {
      feats.innerHTML = STATIC_FEATURES.map(function (f, i) {
        return '<button type="button" class="module-card" data-feature-card="' + i + '">' +
          '<span class="feature-icon">' + icon(FEATURE_ICONS[i] || "overview") + "</span>" +
          "<h4>" + esc(f[0]) + "</h4><p>" + esc(f[1]) + "</p>" +
          '<span class="module-more">View details ' + icon("arrow") + "</span></button>";
      }).join("");
      feats.querySelectorAll("[data-feature-card]").forEach(function (card) {
        card.addEventListener("click", function () {
          var i = Number(card.getAttribute("data-feature-card"));
          var f = STATIC_FEATURES[i];
          openDialog(f[0],
            "<p>" + esc(f[1]) + "</p><ul>" +
            (FEATURE_DETAILS[i] || []).map(function (d) { return "<li>" + esc(d) + "</li>"; }).join("") +
            "</ul>",
            [{ label: "Add to Discord", primary: true, href: BOT_INVITE_URL },
             { label: "Browse commands", href: "#commands-page" }]);
        });
      });
    }
    var cmds = $("commandsPreview");
    if (cmds) cmds.innerHTML = STATIC_COMMANDS.map(function (c) {
      return '<article class="cmd-card"><h4>' + esc(c[0]) + "</h4><p>" +
        c[1].split(" ").map(function (w) { return "<code>" + esc(w) + "</code>"; }).join(" ") +
        "</p></article>";
    }).join("");
  }

  function statsPick(d) {
    var g = isObj(d.guild) ? d.guild : {};
    function pick() {
      for (var i = 0; i < arguments.length; i++) {
        if (arguments[i] !== null && arguments[i] !== undefined) return arguments[i];
      }
      return null;
    }
    return {
      online: !!d.online,
      guildName: typeof d.guild === "string" ? d.guild : (g.name || ""),
      members: pick(d.members, g.members, g.member_count),
      channels: pick(d.channels, g.channels),
      roles: pick(d.roles, g.roles),
      commands: pick(d.commands, d.commands_total),
      executed: pick(d.commands_executed, d.executed),
      openTickets: pick(d.open_tickets),
      boost: pick(d.boost_level, g.boost_level),
      latency: pick(d.latency_ms, d.latency, g.latency_ms),
      uptime: pick(d.uptime_seconds, d.uptime),
      recent: pickArray(d, ["recent_commands", "recent", "top_commands"])
    };
  }
  function drawSparkline(canvas, values, color) {
    if (!canvas || !canvas.getContext) return;
    var dpr = window.devicePixelRatio || 1;
    var w = canvas.clientWidth || 260, h = canvas.clientHeight || 44;
    canvas.width = w * dpr; canvas.height = h * dpr;
    var ctx = canvas.getContext("2d");
    if (!ctx) return; // canvas unsupported: skip the sparkline, keep the page
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);
    if (!values.length) {
      ctx.strokeStyle = "#3c3c42"; ctx.setLineDash([4, 5]); ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(2, h / 2); ctx.lineTo(w - 2, h / 2); ctx.stroke();
      return;
    }
    var pts = values.length === 1 ? [values[0], values[0]] : values;
    var min = Math.min.apply(null, pts), max = Math.max.apply(null, pts);
    if (max - min < 8) { max += 4; min = Math.max(0, min - 4); }
    var pad = 5;
    function X(i) { return pad + (w - pad * 2) * i / (pts.length - 1); }
    function Y(v) { return h - pad - (h - pad * 2) * (v - min) / (max - min); }
    var t0 = null;
    function frame(ts) {
      if (!t0) t0 = ts;
      var t = Math.min(1, (ts - t0) / 650);
      ctx.clearRect(0, 0, w, h);
      var upto = Math.max(2, Math.ceil(pts.length * t));
      ctx.beginPath();
      for (var i = 0; i < upto; i++) { if (i === 0) ctx.moveTo(X(i), Y(pts[i])); else ctx.lineTo(X(i), Y(pts[i])); }
      ctx.strokeStyle = color || "#cf7d9b"; ctx.lineWidth = 2.2; ctx.lineJoin = "round"; ctx.lineCap = "round";
      ctx.stroke();
      ctx.lineTo(X(upto - 1), h); ctx.lineTo(X(0), h); ctx.closePath();
      ctx.fillStyle = "rgba(185,79,116,.10)"; ctx.fill();
      ctx.beginPath();
      ctx.arc(X(upto - 1), Y(pts[upto - 1]), 3.4, 0, Math.PI * 2);
      ctx.fillStyle = "#fff"; ctx.fill();
      if (t < 1 && canvas.isConnected) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
  function renderLiveConsole(st) {
    var pillText = $("heroStatusText"), pill = $("heroStatusPill");
    var dot = pill ? pill.querySelector(".status-dot") : null;
    var lat = $("consoleLatency"), up = $("consoleUptime"),
        guildEl = $("consoleGuild"), ticker = $("cmdTicker");
    var chips = $("lcChips");
    if (!st) {
      if (chips) chips.innerHTML = '<span class="lc-chip">Live status unavailable</span>';
      if (pillText) pillText.textContent = "Live status unavailable";
      if (dot) dot.className = "status-dot status-dot--off";
      if (lat) lat.textContent = "—";
      if (up) up.textContent = "—";
      if (guildEl) guildEl.textContent = "Bot API not reachable";
      if (ticker) ticker.innerHTML = '<span class="lc-muted">Live data unavailable — the bot API could not be reached. Nothing is shown here until it responds.</span>';
      drawSparkline($("latencySpark"), []);
      return;
    }
    if (chips) {
      var chipList = [st.online ? "Bot online" : "Bot starting up"];
      if (st.members !== null) chipList.push(fmtNum(st.members) + " members");
      if (st.openTickets !== null) {
        chipList.push(fmtNum(st.openTickets) + " open ticket" +
          (Number(st.openTickets) === 1 ? "" : "s"));
      }
      if (st.commands !== null) chipList.push(fmtNum(st.commands) + " commands");
      chips.innerHTML = chipList.map(function (c) {
        return '<span class="lc-chip">' + esc(c) + "</span>";
      }).join("");
    }
    if (pillText) pillText.textContent = st.online
      ? "Bot online" + (st.guildName ? " · " + st.guildName : "") : "Bot starting up";
    if (dot) dot.className = "status-dot " + (st.online ? "status-dot--on" : "status-dot--wait");
    if (lat) lat.textContent = st.latency !== null ? Math.round(Number(st.latency)) + " ms" : "—";
    if (up) up.textContent = st.uptime !== null ? fmtUptime(st.uptime) : "—";
    if (guildEl) guildEl.textContent = st.guildName || "";
    drawSparkline($("latencySpark"), state.latencyHistory.slice(-24));
    if (ticker) {
      var lines = [];
      st.recent.slice(0, 4).forEach(function (r) {
        if (isObj(r)) {
          var name = r.name || r.command || r.cmd || "";
          if (!name) return;
          var meta = r.executions !== undefined ? fmtNum(r.executions) + " runs"
            : (r.user || r.username || r.channel || "");
          lines.push({ cmd: "!" + String(name).replace(/^!/, ""), meta: String(meta) });
        } else if (typeof r === "string") lines.push({ cmd: r, meta: "" });
      });
      if (!lines.length) {
        if (st.commands !== null) lines.push({ cmd: fmtNum(st.commands) + " commands", meta: "ready in Discord" });
        if (st.executed !== null) lines.push({ cmd: fmtNum(st.executed) + " executed", meta: "since counting began" });
        if (st.members !== null) lines.push({ cmd: fmtNum(st.members) + " members", meta: st.guildName || "in server" });
        if (st.openTickets !== null) lines.push({ cmd: fmtNum(st.openTickets) + " open tickets", meta: "support queue" });
      }
      ticker.innerHTML = lines.length
        ? lines.map(function (l, i) {
            return '<div class="lc-ticker-line" style="animation-delay:' + (i * 90) + 'ms"><code>' +
              esc(l.cmd) + "</code><span>" + esc(l.meta) + "</span></div>";
          }).join("")
        : '<span class="lc-muted">Bot is online, but it has not reported command activity yet.</span>';
    }
  }
  function loadPublicStats() {
    var wrap = $("publicStats");
    // Public endpoint: stats only, proxied server-side.
    return fetch(publicApiUrl("stats")).then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    }).then(function (d) {
      var st = statsPick(d || {});
      state.stats = st; state.statsOk = true;
      if (st.latency !== null && isFinite(Number(st.latency))) {
        state.latencyHistory.push(Number(st.latency));
        if (state.latencyHistory.length > 40) state.latencyHistory.shift();
      }
      renderLiveConsole(st);
      if (!wrap) return;
      var cards = "";
      var add = function (label, v) { if (v !== null) cards += statCard(label, fmtNum(v)); };
      add("Members", st.members); add("Channels", st.channels); add("Roles", st.roles);
      add("Commands", st.commands); add("Open tickets", st.openTickets); add("Boost level", st.boost);
      wrap.innerHTML = cards
        ? '<div class="stat-grid">' + cards + "</div>"
        : emptyHTML("Live statistics unavailable");
    }).catch(function () {
      state.stats = null; state.statsOk = false;
      renderLiveConsole(null);
      if (wrap) wrap.innerHTML = emptyHTML("Live statistics unavailable — the bot may be offline or restarting.");
    });
  }
  function startClock() {
    var el = $("consoleClock");
    if (!el) return;
    function tick() {
      var d = new Date();
      el.textContent = d.toLocaleTimeString("en-IN", { hour12: false });
    }
    tick();
    setInterval(tick, 1000);
  }

  // ------------------------------------------------------- dialog & sheets
  function openDialog(title, bodyHTML, buttons) {
    var dlg = $("pnDialog");
    if (!dlg) return;
    $("pnDialogTitle").textContent = title;
    $("pnDialogBody").innerHTML = bodyHTML || "";
    var foot = $("pnDialogFoot");
    foot.innerHTML = "";
    (buttons || [{ label: "Close" }]).forEach(function (b) {
      var el;
      if (b.href) {
        el = document.createElement("a");
        el.href = b.href;
        if (/^https?:/.test(b.href)) { el.target = "_blank"; el.rel = "noopener"; }
      } else el = document.createElement("button"), el.type = "button";
      el.className = "btn " + (b.primary ? "btn-primary" : b.danger ? "btn-danger" : "btn-ghost");
      el.textContent = b.label;
      el.addEventListener("click", function () {
        if (b.onClick) b.onClick();
        if (!b.keepOpen) closeDialog();
      });
      foot.appendChild(el);
    });
    show(dlg, true);
    document.body.style.overflow = "hidden";
    var close = $("pnDialogClose");
    if (close) close.focus();
  }
  function closeDialog() {
    var dlg = $("pnDialog");
    if (dlg) show(dlg, false);
    document.body.style.overflow = "";
  }
  function confirmDialog(title, message, confirmLabel, onConfirm, danger) {
    openDialog(title, "<p>" + esc(message) + "</p>", [
      { label: "Cancel" },
      { label: confirmLabel, primary: !danger, danger: !!danger, onClick: onConfirm }
    ]);
  }
  function openSheet(id) {
    var sh = $(id);
    if (!sh) return;
    show(sh, true);
    document.body.style.overflow = "hidden";
  }
  function closeSheet(id) {
    var sh = $(id);
    if (sh) show(sh, false);
    document.body.style.overflow = "";
  }
  function closeAllSheets() { closeSheet("menuSheet"); closeSheet("modulesSheet"); }

  // ------------------------------------------------------------ view routing
  function showView(name) {
    show($("publicView"), name === "public");
    show($("dashView"), name === "dash");
    show($("loginView"), name === "login");
    show($("appView"), name === "app");
    window.scrollTo(0, 0);
  }
  function isControlRoute() { return /^#control([/?]|$)/.test(window.location.hash); }
  // Console deep link: #control/<module>?guild=<id>. Only the guild id
  // and module name are stored (hash + localStorage) — never a token.
  function parseControlHash() {
    var m = /^#control(?:\/([a-z]+))?(?:\?guild=(\d{5,25}))?$/.exec(window.location.hash);
    return m ? { module: m[1] || "", guildId: m[2] || "" } : { module: "", guildId: "" };
  }
  function savedConsole() {
    try {
      var raw = localStorage.getItem("pn_console");
      var data = raw ? JSON.parse(raw) : null;
      if (data && /^\d{5,25}$/.test(String(data.guild_id || ""))) {
        return { guildId: String(data.guild_id),
                 module: /^[a-z]+$/.test(data.module || "") ? data.module : "" };
      }
    } catch (e) {}
    return { guildId: "", module: "" };
  }
  function rememberConsole(moduleId) {
    var guildId = selectedGuildId();
    if (!guildId) return;
    try {
      localStorage.setItem("pn_console",
        JSON.stringify({ guild_id: guildId, module: moduleId || "" }));
    } catch (e) {}
    var hash = "#control" + (moduleId ? "/" + moduleId : "") + "?guild=" + guildId;
    if (window.location.hash !== hash) {
      history.replaceState(null, "", hash);
    }
  }
  function clearHash() {
    if (window.location.hash) history.replaceState(null, "", window.location.pathname + window.location.search);
  }
  // Parses "#servers", "#verify?guild=123&nonce=...", "#verify/123",
  // "#verify-done".
  function parseHash() {
    var hash = window.location.hash.replace(/^#/, "");
    var q = hash.indexOf("?");
    var path = q >= 0 ? hash.slice(0, q) : hash;
    var params = new URLSearchParams(q >= 0 ? hash.slice(q + 1) : "");
    var parts = path.split("/");
    return { route: parts[0], arg: parts[1] || params.get("guild") || "", params: params };
  }
  var PUBLIC_PAGES = ["commands-page", "tools", "status", "docs"];
  function updateNavActive(route) {
    document.querySelectorAll("[data-nav-route]").forEach(function (a) {
      a.classList.toggle("active", a.getAttribute("data-nav-route") === route ||
        (route === "" && a.getAttribute("data-nav-route") === "top"));
    });
  }
  function showHome() {
    show($("top"), true);
    show($("publicPage"), false);
  }
  function routeFromHash() {
    closeAllSheets();
    if (isControlRoute()) {
      var target = parseControlHash();
      if (!target.guildId || !target.module) {
        var saved = savedConsole();
        if (!target.guildId) target.guildId = saved.guildId;
        if (!target.module) target.module = saved.module;
      }
      if (state.connected && state.currentGuild &&
          (!target.guildId || String(state.currentGuild.id) === target.guildId)) {
        showView("app");
        if (target.module && target.module !== state.currentModule) {
          navigate(target.module);
        }
        return;
      }
      // Refresh / deep link: restore guild + module after the server
      // list loads (renderServersView picks this up).
      state.pendingRestore = target;
      showView("dash");
      renderServersView();
      return;
    }
    var parsed = parseHash();
    if (parsed.route === "servers") {
      showView("dash");
      renderServersView(parsed.params.get("error"));
    } else if (parsed.route === "verify") {
      showView("dash");
      // Bot verify links carry a one-time nonce bound to the member.
      // Capture it for the login link, then scrub it from the address
      // bar/history so it does not linger in screenshots or shared
      // URLs; it is single-use and short-lived, and a fresh one comes
      // from pressing Verify in Discord again.
      var verifyNonce = parsed.params.get("nonce");
      if (verifyNonce !== null) {
        try {
          history.replaceState(null, "", "#verify" +
            (parsed.arg ? "?guild=" + encodeURIComponent(parsed.arg) : ""));
        } catch (e) {}
      }
      renderVerifyView(parsed.arg, verifyNonce);
    } else if (parsed.route === "verify-done") {
      showView("dash");
      renderVerifyDoneView(parsed.params.get("error"));
    } else if (PUBLIC_PAGES.indexOf(parsed.route) !== -1) {
      showView("public");
      renderPublicPage(parsed.route);
    } else {
      showView("public");
      showHome();
      // In-page anchors (#features, #commands, #top, #systems): scroll to
      // the section instead of snapping back to the top.
      if (["features", "commands", "systems", "top", "how", "access"].indexOf(parsed.route) !== -1) {
        var target = $(parsed.route);
        if (target) target.scrollIntoView();
      }
    }
    updateNavActive(parsed.route);
  }
  function openConsole(guild, moduleId) {
    state.currentGuild = guild;
    state.config = null;
    state.configGuildId = "";
    state.configInflight = null;
    state.guildConfig = null;
    state.overview = null;
    state.navSeq += 1;
    var sn = $("serverName");
    if (sn) sn.textContent = guild.name || "";
    var swn = $("serverSwitcherName");
    if (swn) swn.textContent = guild.name || "Petalnodes";
    var swi = $("serverSwitcherIcon");
    if (swi) {
      if (guild.icon) {
        swi.innerHTML = '<img src="https://cdn.discordapp.com/icons/' + esc(guild.id) +
          "/" + esc(guild.icon) + '.png?size=128" alt="">';
      } else {
        swi.textContent = (guild.name || "P").trim().charAt(0).toUpperCase() || "P";
      }
    }
    state.connected = true;
    showView("app");
    buildNav();
    navigate(moduleId || state.pendingModule || "overview");
    state.pendingModule = "";
    toast("Dashboard opened for " + (guild.name || "your server") + ".");
  }

  function logout() { discordLogout(); }

  // ------------------------------------------------- public bot dashboard
  // Discord OAuth login, server selector and per-server setup. All calls go
  // to the Vercel serverless functions under /api; the browser never sees a
  // Discord token or the dashboard token.
  var dashInflight = {};
  function dashFetch(path, options) {
    var opts = options || {};
    var dedupeKey = (!opts.method || opts.method === "GET") ? path : null;
    if (dedupeKey && dashInflight[dedupeKey]) return dashInflight[dedupeKey];
    var promise = dashFetchOnce(path, opts);
    if (dedupeKey) {
      dashInflight[dedupeKey] = promise;
      promise.catch(function () {}).then(function () {
        if (dashInflight[dedupeKey] === promise) delete dashInflight[dedupeKey];
      });
    }
    return promise;
  }
  function dashFetchOnce(path, options) {
    var opts = options || {};
    opts.headers = Object.assign({ "Content-Type": "application/json" }, opts.headers || {});
    if (opts.body && typeof opts.body !== "string") opts.body = JSON.stringify(opts.body);
    var guildId = selectedGuildId();
    var seq = state.navSeq;
    return fetch(path, opts).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (guildId && (selectedGuildId() !== guildId || state.navSeq !== seq) &&
            path.indexOf("/api/guild-config") === 0 && (!opts.method || opts.method === "GET")) {
          throw staleError();
        }
        if (!res.ok) {
          var err = new Error(((data && data.error) || ("Request failed (HTTP " + res.status + ").")) + errorRef(data));
          err.status = res.status;
          throw err;
        }
        return data;
      });
    }, function () { throw new Error("Network error. Please check your connection and try again."); });
  }

  function updateUserNav() {
    var user = state.user;
    [["navUser", "navUserAvatar", "navUserName", "navLogin", null],
     ["dashUser", "dashUserAvatar", "dashUserName", "dashLogin", null]].forEach(function (ids) {
      var wrap = $(ids[0]);
      if (wrap) show(wrap, !!user);
      if (user) {
        var img = $(ids[1]), name = $(ids[2]);
        if (name) name.textContent = user.username || "";
        if (img) {
          if (user.avatar_url && /^https:\/\/cdn\.discordapp\.com\//.test(user.avatar_url)) {
            img.src = user.avatar_url; img.style.display = "";
          }
          else img.style.display = "none";
        }
      }
      var login = $(ids[3]);
      if (login) show(login, !user);
      if (ids[4]) show($(ids[4]), !!user);
    });
  }

  function checkSession() {
    return dashFetch("/api/auth/me").then(function (user) {
      state.user = user;
    }).catch(function () {
      state.user = null;
    }).then(updateUserNav);
  }

  function discordLogout() {
    var logoutResult = null;
    dashFetch("/api/auth/logout", { method: "POST" }).then(function (data) {
      logoutResult = data;
    }).catch(function () {}).then(function () {
      state.user = null;
      state.guilds = null;
      state.currentGuild = null;
      state.connected = false;
      state.config = null;
      state.configGuildId = "";
      state.guildConfig = null;
      state.navSeq += 1;
      try { localStorage.removeItem("pn_console"); } catch (e) {}
      updateUserNav();
      clearHash();
      showView("public");
      if (logoutResult && logoutResult.revoked) toast("Logged out.");
      else if (logoutResult) {
        toast("Logged out here. Discord token revocation could not be confirmed.", true);
      } else {
        toast("Logout could not be confirmed by the server. Please try again.", true);
      }
    });
  }

  function guildIconHTML(guild, size) {
    if (guild.icon) {
      return '<img class="server-icon" width="' + size + '" height="' + size + '" alt="" src="https://cdn.discordapp.com/icons/' +
        esc(guild.id) + "/" + esc(guild.icon) + '.png?size=128">';
    }
    var initial = (guild.name || "?").trim().charAt(0).toUpperCase() || "?";
    return '<span class="server-icon server-icon--fallback" style="width:' + size + "px;height:" + size +
      'px" aria-hidden="true">' + esc(initial) + "</span>";
  }

  function renderServersView(errorCode) {
    var content = $("dashContent");
    if (!content) return;
    if (errorCode === "login_failed") {
      toast("Discord login did not complete. Please try again.", true);
    }
    content.innerHTML =
      '<div class="dash-head"><h1>Your servers</h1>' +
      '<p class="pn-muted">Choose a server you manage to set up the Petalnodes bot.</p></div>' +
      skeletonHTML(4);
    checkSession().then(function () {
      if (!state.user) {
        content.innerHTML =
          '<div class="card dash-card-center"><h2>Login with Discord</h2>' +
          '<p class="pn-muted">Log in to see the servers you manage and set up the bot. ' +
          "We only read your profile and server list; Discord shows exactly what you approve.</p>" +
          '<p style="margin-top:16px"><a class="btn btn-primary btn-lg" href="/api/auth/login">Login with Discord</a></p></div>';
        return null;
      }
      return dashFetch("/api/guilds");
    }).then(function (result) {
      if (!result) return;
      var guilds = Array.isArray(result) ? result : result.guilds;
      var botAvailable = Array.isArray(result) || result.bot_available !== false;
      if (!Array.isArray(guilds)) throw new Error("Could not load your servers.");
      state.guilds = guilds;
      if (state.pendingRestore && state.pendingRestore.guildId) {
        var restore = state.pendingRestore;
        state.pendingRestore = null;
        var match = guilds.filter(function (g) {
          return String(g.id) === restore.guildId && g.bot_present;
        })[0];
        if (match) { openConsole(match, restore.module || "overview"); return; }
        toast("That server is not available in your dashboard list. Pick a server below.", true);
      }
      if (!guilds.length) {
        content.innerHTML =
          '<div class="dash-head"><h1>Your servers</h1></div>' +
          emptyHTML("No servers found where you have Administrator or Manage Server permission.") +
          '<p style="margin-top:16px"><a class="btn btn-primary" href="' + BOT_INVITE_URL +
          '" target="_blank" rel="noopener">Add the bot to a server</a></p>';
        return;
      }
      content.innerHTML =
        '<div class="dash-head"><h1>Your servers</h1>' +
        '<p class="pn-muted">Logged in as <strong>' + esc(state.user.username) + "</strong>. " +
        "Servers with the bot already added can be set up right away.</p></div>" +
        (botAvailable ? "" :
          '<div class="card" style="margin-bottom:14px"><strong>Bot status unavailable.</strong> ' +
          '<span class="pn-muted">The bot API did not answer, so "Bot not added" below may be ' +
          "wrong. Refresh in a moment before re-inviting the bot.</span></div>") +
        '<div class="server-grid">' + guilds.map(function (g) {
          var members = g.member_count !== null && g.member_count !== undefined
            ? fmtNum(g.member_count) + " members" : "Members unknown";
          return '<article class="card server-card">' + guildIconHTML(g, 56) +
            '<h3>' + esc(g.name) + "</h3>" +
            '<p class="pn-muted">' + esc(members) + "</p>" +
            (g.bot_present
              ? '<p>' + badge("Bot added", true) + "</p>" +
                '<button type="button" class="btn btn-primary btn-block" data-open-guild="' + esc(g.id) + '">Open dashboard</button>'
              : '<p>' + badge("Bot not added", false) + "</p>" +
                '<a class="btn btn-ghost btn-block" target="_blank" rel="noopener" href="' + BOT_INVITE_URL +
                "&guild_id=" + esc(g.id) + '&disable_guild_select=true">Add bot to this server</a>') +
            "</article>";
        }).join("") + "</div>";
      content.querySelectorAll("[data-open-guild]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var guild = state.guilds.filter(function (g) {
            return String(g.id) === btn.getAttribute("data-open-guild");
          })[0];
          if (guild) openConsole(guild);
        });
      });
      content.querySelectorAll("[data-setup-guild]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var guild = state.guilds.filter(function (g) {
            return String(g.id) === btn.getAttribute("data-setup-guild");
          })[0];
          if (guild) renderGuildSetup(guild);
        });
      });
    }).catch(function (err) {
      content.innerHTML =
        '<div class="dash-head"><h1>Your servers</h1></div>' +
        emptyHTML(err.message || "Could not load your servers.");
      toast(err.message, true);
    });
  }

  var CHANNEL_SLOTS = [
    ["welcome", "Welcome channel"], ["rules", "Rules channel"],
    ["announcements", "Announcements channel"], ["chat", "Chat channel"],
    ["commands", "Commands channel"], ["create-ticket", "Ticket panel channel"],
    ["logs", "Logs channel"]
  ];
  var DEFAULT_FEATURES = [
    ["welcome", "Welcome messages"], ["automod", "Automod"],
    ["antinuke", "Anti-nuke security"], ["leveling", "Leveling and XP"],
    ["economy", "Economy"], ["tickets", "Tickets"],
    ["giveaways", "Giveaways"], ["music", "Music"]
  ];

  function renderGuildSetup(guild) {
    state.currentGuild = guild;
    var content = $("dashContent");
    content.innerHTML =
      '<p><button type="button" class="btn btn-ghost btn-sm" id="setupBack">Back to servers</button></p>' +
      '<div class="dash-head dash-head--row">' + guildIconHTML(guild, 56) +
      "<div><h1>" + esc(guild.name) + '</h1><p class="pn-muted">Bot setup for this server</p></div></div>' +
      skeletonHTML(4);
    $("setupBack").addEventListener("click", function () { renderServersView(); });

    dashFetch("/api/guild-config?guild_id=" + encodeURIComponent(guild.id)).then(function (cfg) {
      state.guildConfig = cfg || {};
      drawGuildSetupForm(guild, state.guildConfig);
    }).catch(function (err) {
      content.innerHTML =
        '<p><button type="button" class="btn btn-ghost btn-sm" id="setupBack">Back to servers</button></p>' +
        '<div class="dash-head"><h1>' + esc(guild.name) + "</h1></div>" +
        emptyHTML(err.message || "Could not load this server's settings.");
      $("setupBack").addEventListener("click", function () { renderServersView(); });
      toast(err.message, true);
    });
  }

  function drawGuildSetupForm(guild, cfg, contentEl, inConsole) {
    var content = contentEl || $("dashContent");
    var channelsAvailable = (Array.isArray(cfg.channels_available) ? cfg.channels_available
      : (Array.isArray(cfg.channels_list) ? cfg.channels_list : []))
      .filter(function (c) {
        return !/voice|category|stage|forum/i.test(String(c.type || ""));
      });
    var chosen = isObj(cfg.channels) ? cfg.channels : {};
    var features = isObj(cfg.features) ? cfg.features : {};
    var featureKeys = Object.keys(features).length
      ? Object.keys(features).map(function (k) {
          var known = DEFAULT_FEATURES.filter(function (f) { return f[0] === k; })[0];
          return [k, known ? known[1] : k.replace(/_/g, " ")];
        })
      : DEFAULT_FEATURES;

    function channelSelect(slot) {
      var selected = chosen[slot] || cfg[slot + "_channel_id"] || cfg[slot + "_channel"] || "";
      var opts = '<option value="">Not set</option>' + channelsAvailable.map(function (c) {
        return '<option value="' + esc(c.id) + '"' +
          (String(c.id) === String(selected) ? " selected" : "") + ">#" + esc(c.name) + "</option>";
      }).join("");
      return '<select class="pn-input" id="setupChannel-' + slot + '">' + opts + "</select>";
    }

    content.innerHTML =
      (inConsole ? "" : '<p><button type="button" class="btn btn-ghost btn-sm" id="setupBack">Back to servers</button></p>') +
      '<div class="dash-head dash-head--row">' + guildIconHTML(guild, 56) +
      "<div><h1>" + esc(guild.name) + '</h1><p class="pn-muted">Server profile and bot setup for this server</p></div></div>' +

      '<div class="card" style="margin-bottom:14px"><h3>Bot identity</h3>' +
      '<div class="pn-grid">' +
      '<div class="pn-field"><label for="setupNickname">Bot nickname</label>' +
      '<input class="pn-input" id="setupNickname" maxlength="32" placeholder="Petalnodes" value="' +
      esc(cfg.nickname || cfg.bot_nickname || "") + '"></div>' +
      '<div class="pn-field"><label for="setupAvatar">Bot avatar URL</label>' +
      '<input class="pn-input" id="setupAvatar" type="url" placeholder="https://example.com/avatar.png" value="' +
      esc(cfg.avatar_url || cfg.bot_avatar_url || "") + '"></div>' +
      "</div>" +
      '<div class="pn-field"><label for="setupWelcome">Welcome message</label>' +
      '<textarea class="pn-input" id="setupWelcome" rows="4" maxlength="2000" placeholder="Welcome to the server!">' +
      esc(cfg.welcome_text || cfg.welcome_message || "") + "</textarea>" +
      '<p class="pn-muted">Sent when a new member joins. Clearing this box clears the message.</p></div></div>' +

      '<div class="card" style="margin-bottom:14px"><h3>Channels</h3>' +
      '<p class="pn-muted">Pick which channel each system uses, or let the bot detect them by name.</p>' +
      '<div class="pn-grid">' + CHANNEL_SLOTS.map(function (slot) {
        return '<div class="pn-field"><label for="setupChannel-' + slot[0] + '">' + slot[1] + "</label>" +
          channelSelect(slot[0]) + "</div>";
      }).join("") + "</div>" +
      '<p style="margin-top:8px"><button type="button" class="btn btn-ghost" id="setupAutoDetect">Auto-detect channels</button></p></div>' +

      '<div class="card" style="margin-bottom:14px"><h3>Features</h3>' +
      featureKeys.map(function (f) {
        var on = features[f[0]] !== false;
        return '<div class="pn-toggle-row"><span>' + esc(f[1]) + "</span>" +
          switchHTML('data-setup-feature="' + esc(f[0]) + '"', on, f[1]) + "</div>";
      }).join("") + "</div>" +

      '<p class="form-actions"><button type="button" class="btn btn-primary btn-lg" id="setupSave">Save settings</button></p>';

    if ($("setupBack")) $("setupBack").addEventListener("click", function () { renderServersView(); });

    $("setupAutoDetect").addEventListener("click", function () {
      var btn = $("setupAutoDetect");
      btn.disabled = true;
      btn.textContent = "Detecting...";
      dashFetch("/api/guild-setup", {
        method: "POST",
        body: { guild_id: guild.id, action: "auto_detect" }
      }).then(function (data) {
        toast((data && data.message) || "Channels auto-detected.");
        if (inConsole) renderServerProfile(content); else renderGuildSetup(guild);
      }).catch(function (err) {
        toast(err.message, true);
        btn.disabled = false;
        btn.textContent = "Auto-detect channels";
      });
    });

    $("setupSave").addEventListener("click", function () {
      var btn = $("setupSave");
      var channels = {};
      CHANNEL_SLOTS.forEach(function (slot) {
        channels[slot[0]] = $("setupChannel-" + slot[0]).value || null;
      });
      var featureState = {};
      content.querySelectorAll("[data-setup-feature]").forEach(function (input) {
        featureState[input.getAttribute("data-setup-feature")] = input.checked;
      });
      btn.disabled = true;
      btn.textContent = "Saving...";
      var antinukeChanged = "antinuke" in featureState &&
        !!featureState.antinuke !== (features.antinuke !== false);
      var antinukeValue = featureState.antinuke;
      delete featureState.antinuke;
      var body = {
        guild_id: guild.id,
        nickname: $("setupNickname").value.trim(),
        welcome_text: $("setupWelcome").value,
        channels: channels,
        features: featureState
      };
      // Only send the avatar when it actually changed: re-sending the
      // current URL re-downloads it, and an empty box must not wipe the
      // existing per-guild avatar on every save.
      var avatarValue = $("setupAvatar").value.trim();
      if (avatarValue !== String(cfg.avatar_url || cfg.bot_avatar_url || "")) {
        body.avatar_url = avatarValue;
      }
      dashFetch("/api/guild-config", { method: "POST", body: body })
        .then(function (data) {
          var errs = data && isObj(data.errors) ? Object.keys(data.errors) : [];
          if (errs.length) {
            toast("Some settings did not save: " + errs.map(function (k) {
              return k + " (" + data.errors[k] + ")";
            }).join("; "), true);
          } else {
            toast((data && data.message) || "Settings saved for " + guild.name + ".");
          }
          if (!antinukeChanged) return null;
          // Owner-only toggle goes in its own call, after the main save,
          // so a plain admin never gets a 403 with half the form applied.
          return dashFetch("/api/guild-config", {
            method: "POST",
            body: { guild_id: guild.id, features: { antinuke: antinukeValue } }
          }).then(function () {
            features.antinuke = antinukeValue;
            toast("Anti-nuke " + (antinukeValue ? "enabled." : "disabled."));
          }).catch(function (err) {
            toast("Settings saved, but the anti-nuke toggle did not change: " +
              err.message + " Only the server owner or an extra owner can change it.", true);
          });
        }).catch(function (err) {
          toast(err.message, true);
        }).then(function () {
          btn.disabled = false;
          btn.textContent = "Save settings";
        });
    });
  }

  function renderVerifyView(guildId, nonce) {
    var content = $("dashContent");
    if (!content) return;
    var valid = /^\d{5,25}$/.test(guildId || "");
    // nonce === null: older link without one, login proceeds without
    // it (bot compat mode). Present but malformed: the link was
    // truncated/tampered — say so now instead of failing after OAuth.
    var nonceOk = nonce === null || nonce === undefined ||
      /^[A-Za-z0-9_-]{16,200}$/.test(nonce);
    var loginHref = "/api/auth/login?guild=" + esc(guildId) +
      (nonceOk && nonce ? "&nonce=" + encodeURIComponent(nonce) : "");
    content.innerHTML =
      '<div class="card dash-card-center"><h1>Verify with Discord</h1>' +
      '<p class="pn-muted">Connect your Discord account to verify yourself in this server. ' +
      "Discord will ask you to approve access, and the approval screen shows exactly what is shared: " +
      "your Discord profile, your server list, and permission for the bot to add you to servers " +
      "(this is how verification and member restore work). Nothing is hidden, and you can remove " +
      "this access any time in Discord under Settings, then Authorized Apps.</p>" +
      (valid && nonceOk
        ? '<p style="margin-top:18px"><a class="btn btn-primary btn-lg" href="' +
          loginHref + '">Verify with Discord</a></p>'
        : '<p class="login-error" role="alert">This verification link is ' +
          (valid ? "incomplete" : "missing its server") +
          ". Please use the verify button inside the Discord server again.</p>") +
      "</div>";
  }

  function renderVerifyDoneView(errorCode) {
    var content = $("dashContent");
    if (!content) return;
    checkSession();
    var title, body;
    if (errorCode === "verify_failed") {
      title = "Verification did not complete";
      body = "Discord login worked, but the bot could not confirm your " +
        "verification in that server. Please use the verify button inside " +
        "the Discord server and try again. If it keeps failing, tell the " +
        "server staff — the bot may be offline.";
    } else if (errorCode === "store_failed") {
      title = "Verified, with one warning";
      body = "You are verified in the server. One part did not save: the " +
        "member-backup record, so automatic restore may not include you. " +
        "Verifying again later usually fixes it.";
    } else {
      title = "Verification complete";
      body = "Your Discord account is connected and verified. " +
        "You can close this tab and return to the server. " +
        "If the server ever needs to restore its members, the bot can add you back automatically.";
    }
    content.innerHTML =
      '<div class="card dash-card-center"><h1>' + esc(title) + "</h1>" +
      '<p class="pn-muted">' + esc(body) + "</p>" +
      '<p style="margin-top:18px"><a class="btn btn-primary btn-lg" href="#servers">Go to my servers</a></p></div>';
  }


  // --------------------------------------------------------- public pages
  function renderPublicPage(route) {
    var page = $("publicPage");
    if (!page) return;
    show($("top"), false);
    show(page, true);
    window.scrollTo(0, 0);
    if (route === "commands-page") renderCommandsPage(page);
    else if (route === "tools") renderToolsPage(page);
    else if (route === "status") renderStatusPage(page);
    else if (route === "docs") renderDocsPage(page);
  }
  function pageHero(eyebrow, title, sub) {
    return '<div class="page-hero"><p class="eyebrow">' + esc(eyebrow) + "</p><h1>" +
      esc(title) + "</h1><p>" + esc(sub) + "</p></div>";
  }

  var COMMAND_DESCRIPTIONS = {
    announce: "Post an announcement panel", update: "Post an update message", panel: "Refresh a plan panel",
    embed: "Build and send an embed", say: "Make the bot say a message", np: "Manage no-prefix access",
    ban: "Ban a member", kick: "Kick a member", timeout: "Timeout a member", warn: "Warn a member",
    warnings: "View a member's warnings", purge: "Bulk-delete messages", lock: "Lock a channel",
    unlock: "Unlock a channel", slowmode: "Set channel slowmode", nick: "Change a nickname",
    massrole: "Give or remove a role in bulk", case: "View a moderation case",
    staffnote: "Add a staff note", notes: "View staff notes", appeal: "Appeal a punishment",
    tempban: "Ban for a set duration", softban: "Ban and unban to clear messages",
    antinuke: "Anti-nuke protection settings", raidmode: "Toggle raid mode", panic: "Panic lock the server",
    extraowner: "Manage extra owners (owner-only modules)", warden: "Warden delegated moderation grants",
    container: "Channel/category templates", imageblock: "Blocked image hash/name/URL list",
    automod: "Automod settings", filter: "Manage filtered words", captcha: "Captcha verification settings",
    altconfig: "Anti-alt account settings", scamfilter: "Scam-link protection",
    autorole: "Auto-role on join", rr: "Reaction roles", rolespanel: "Post the roles panel",
    temprole: "Give a role for a set time", welcomedm: "Welcome DM settings", tempvoice: "Temporary voice channels",
    ticketadd: "Add a member to a ticket", ticketclaim: "Claim a ticket", ticketclose: "Close a ticket",
    transcript: "Get a ticket transcript", faq: "Show FAQ answers", ask: "Ask the FAQ bot",
    rank: "View your rank card", leveltop: "Level leaderboard", balance: "Check your coins",
    daily: "Claim daily coins", weekly: "Claim weekly coins", work: "Work for coins",
    pay: "Pay another member", shop: "Open the shop", inventory: "View your inventory",
    baltop: "Richest members leaderboard", gstart: "Start a giveaway", gend: "End a giveaway",
    greroll: "Reroll a giveaway winner", poll: "Create a poll", confess: "Anonymous confession",
    suggest: "Make a suggestion", counting: "Counting game settings", starboard: "Starboard settings",
    birthday: "Birthday system", userinfo: "Info about a user", serverinfo: "Info about the server",
    avatar: "View an avatar", ping: "Check bot latency", remind: "Set a reminder",
    analytics: "Server analytics", social: "Social feed settings", scheduleannounce: "Schedule an announcement",
    cc: "Custom commands", serverbackup: "Back up server structure", help: "Command help",
    play: "Play a song", skip: "Skip the song", queue: "View the music queue",
    nowplaying: "Current song", volume: "Set music volume", loop: "Loop the queue",
    shuffle: "Shuffle the queue", leave: "Leave voice", wipeall: "Owner wipe command",
    testwelcome: "Test the welcome message", backupdb: "Back up the database",
    serverrestore: "Restore server structure", setup: "Run full server setup"
  };
  function staticCommandList() {
    var out = [];
    STATIC_COMMANDS.forEach(function (cat) {
      cat[1].split(" ").forEach(function (w) {
        var name = w.replace(/^!/, "");
        if (name === "all") return;
        out.push({ name: name, category: cat[0], aliases: [],
          description: COMMAND_DESCRIPTIONS[name] || "",
          usage: "!" + name });
      });
    });
    return out;
  }
  function renderCommandsPage(page) {
    page.innerHTML = pageHero("Commands", "Every command, one search away",
      "Tap a command to see aliases and usage. In Discord, type !help for the live list.") +
      '<div class="search-bar">' + icon("commands") +
      '<input id="pubCmdSearch" type="search" placeholder="Search commands, e.g. ban, ticket, rank" aria-label="Search commands"></div>' +
      '<div class="pill-row" id="pubCmdPills"></div><div id="pubCmdList">' + skeletonHTML(4) + "</div>" +
      '<p class="pn-muted" id="pubCmdNote" style="text-align:center;margin-top:18px"></p>';

    function draw(all, sourceNote) {
      var cats = [];
      all.forEach(function (c) { if (cats.indexOf(c.category) === -1) cats.push(c.category); });
      var activeCat = "";
      var pills = $("pubCmdPills");
      function drawPills() {
        pills.innerHTML = '<button type="button" class="cat-pill' + (!activeCat ? " active" : "") +
          '" data-cat="">All <small>' + all.length + "</small></button>" +
          cats.map(function (c) {
            var n = all.filter(function (x) { return x.category === c; }).length;
            return '<button type="button" class="cat-pill' + (activeCat === c ? " active" : "") +
              '" data-cat="' + esc(c) + '">' + esc(c) + " <small>" + n + "</small></button>";
          }).join("");
        pills.querySelectorAll("[data-cat]").forEach(function (b) {
          b.addEventListener("click", function () { activeCat = b.getAttribute("data-cat"); drawPills(); drawList(); });
        });
      }
      function drawList() {
        var q = ($("pubCmdSearch").value || "").trim().toLowerCase().replace(/^!/, "");
        var rows = all.filter(function (c) {
          if (activeCat && c.category !== activeCat) return false;
          if (!q) return true;
          return [c.name, c.description, c.category, (c.aliases || []).join(" ")]
            .join(" ").toLowerCase().indexOf(q) !== -1;
        });
        var list = $("pubCmdList");
        if (!rows.length) {
          list.innerHTML = '<div class="empty-state-box"><h3>No commands match</h3>' +
            "<p>Try a shorter search, or clear the category filter.</p></div>";
          return;
        }
        list.innerHTML = '<div class="accordion">' + rows.map(function (c) {
          var aliases = (c.aliases || []).filter(Boolean);
          return '<div class="acc-row"><button type="button" class="acc-head" aria-expanded="false">' +
            "<code>!" + esc(c.name) + '</code><span class="acc-desc">' + esc(c.description || c.category) +
            "</span>" + icon("chevron", "acc-chev") + "</button>" +
            '<div class="acc-body"><div><div class="acc-inner">' +
            (c.description ? "<p style=\"margin:0\">" + esc(c.description) + "</p>" : "") +
            '<div class="acc-meta"><span>Usage</span><code>' + esc(c.usage || ("!" + c.name)) + "</code>" +
            (aliases.length ? "<span>Aliases</span>" + aliases.map(function (a) {
              return "<code>!" + esc(String(a).replace(/^!/, "")) + "</code>"; }).join("") : "") +
            '<span class="badge badge-pink">' + esc(c.category) + "</span></div>" +
            "</div></div></div></div>";
        }).join("") + "</div>";
        list.querySelectorAll(".acc-head").forEach(function (head) {
          head.addEventListener("click", function () {
            var row = head.parentElement;
            var open = row.classList.toggle("open");
            head.setAttribute("aria-expanded", open ? "true" : "false");
          });
        });
      }
      drawPills(); drawList();
      $("pubCmdSearch").addEventListener("input", drawList);
      $("pubCmdNote").textContent = sourceNote;
    }

    if (state.publicCommands) { draw(state.publicCommands.list, state.publicCommands.note); return; }
    // Live list via the public allowlist proxy (the bot endpoint itself
    // is token-gated; the proxy holds the token server-side). If it
    // cannot be loaded, fall back to the known static list and say so.
    fetch(publicApiUrl("commands")).then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    }).then(function (d) {
      var rows = pickArray(d, ["commands"]).filter(function (c) { return c && c.name; })
        .map(function (c) {
          return { name: String(c.name).replace(/^!/, ""), category: c.category || "General",
            aliases: Array.isArray(c.aliases) ? c.aliases : [],
            description: c.description || COMMAND_DESCRIPTIONS[String(c.name).replace(/^!/, "")] || "",
            usage: c.usage || ("!" + c.name) };
        });
      if (!rows.length) throw new Error("empty");
      state.publicCommands = { list: rows, note: "Live list loaded from the bot." };
      if ($("pubCmdList")) draw(rows, state.publicCommands.note);
    }).catch(function () {
      var rows = staticCommandList();
      state.publicCommands = { list: rows,
        note: "Showing the known command list — the live list could not be loaded from the bot right now. Type !help in Discord for the full list." };
      if ($("pubCmdList")) draw(rows, state.publicCommands.note);
    });
  }

  var DISCORD_PERMISSIONS = [
    ["Create Instant Invite", 0], ["Kick Members", 1], ["Ban Members", 2], ["Administrator", 3],
    ["Manage Channels", 4], ["Manage Guild", 5], ["Add Reactions", 6], ["View Audit Log", 7],
    ["Priority Speaker", 8], ["Stream", 9], ["View Channel", 10], ["Send Messages", 11],
    ["Send TTS Messages", 12], ["Manage Messages", 13], ["Embed Links", 14], ["Attach Files", 15],
    ["Read Message History", 16], ["Mention Everyone", 17], ["Use External Emojis", 18],
    ["View Guild Insights", 19], ["Connect", 20], ["Speak", 21], ["Mute Members", 22],
    ["Deafen Members", 23], ["Move Members", 24], ["Use VAD", 25], ["Change Nickname", 26],
    ["Manage Nicknames", 27], ["Manage Roles", 28], ["Manage Webhooks", 29],
    ["Manage Emojis and Stickers", 30], ["Use Application Commands", 31], ["Request to Speak", 32],
    ["Manage Events", 33], ["Manage Threads", 34], ["Create Public Threads", 35],
    ["Create Private Threads", 36], ["Use External Stickers", 37], ["Send Messages in Threads", 38],
    ["Use Embedded Activities", 39], ["Moderate Members", 40]
  ];
  function renderToolsPage(page) {
    page.innerHTML = pageHero("Tools", "Discord tools, right in your browser",
      "Pure client-side utilities — nothing you type here leaves this page.") +
      '<div class="tools-grid">' +

      '<div class="card tool-card"><h3>' + icon("hash") + "Snowflake decoder</h3>" +
      '<p class="pn-muted">Paste any Discord ID to see when it was created.</p>' +
      '<div class="pn-field"><label for="toolSnowflake">Discord ID</label>' +
      '<input class="pn-input" id="toolSnowflake" inputmode="numeric" placeholder="e.g. 1566821386130030642"></div>' +
      '<div class="tool-result" id="snowflakeResult">Waiting for an ID…</div></div>' +

      '<div class="card tool-card"><h3>' + icon("key") + "Permission calculator</h3>" +
      '<p class="pn-muted">Tick permissions to get the integer and a bot invite link.</p>' +
      '<div class="perm-grid" id="permGrid">' + DISCORD_PERMISSIONS.map(function (perm, i) {
        return '<label class="perm-item"><input type="checkbox" data-perm="' + i + '"> ' + esc(perm[0]) + "</label>";
      }).join("") + "</div>" +
      '<div class="tool-result" id="permResult" style="margin-top:12px">0</div>' +
      '<div class="copy-row"><button type="button" class="btn btn-ghost" id="permCopyInt">Copy integer</button>' +
      '<button type="button" class="btn btn-ghost" id="permCopyInvite">Copy invite link</button>' +
      '<button type="button" class="btn btn-ghost" id="permAdmin">Administrator</button>' +
      '<button type="button" class="btn btn-ghost" id="permClear">Clear</button></div></div>' +

      '<div class="card tool-card"><h3>' + icon("clock") + "Timestamp generator</h3>" +
      '<p class="pn-muted">Pick a date and time to get Discord timestamp codes that render in every timezone.</p>' +
      '<div class="pn-field"><label for="toolWhen">Date &amp; time (your timezone)</label>' +
      '<input class="pn-input" id="toolWhen" type="datetime-local"></div>' +
      '<div class="tool-result" id="tsResult">Pick a date above…</div>' +
      '<div class="copy-row" id="tsCopyRow"></div></div>' +

      '<div class="card tool-card"><h3>' + icon("roles") + "User lookup</h3>" +
      '<p class="pn-muted">Decode a user ID and get mention + avatar lookup links.</p>' +
      '<div class="pn-field"><label for="toolUser">User ID</label>' +
      '<input class="pn-input" id="toolUser" inputmode="numeric" placeholder="Discord user ID"></div>' +
      '<div class="tool-result" id="userResult">Waiting for a user ID…</div></div>' +

      '<div class="card tool-card"><h3>' + icon("link") + "Invite inspector</h3>" +
      '<p class="pn-muted">Paste an invite link or code to inspect its shape before joining.</p>' +
      '<div class="pn-field"><label for="toolInvite">Invite link or code</label>' +
      '<input class="pn-input" id="toolInvite" placeholder="discord.gg/…"></div>' +
      '<div class="tool-result" id="inviteResult">Waiting for an invite…</div></div>' +

      '<div class="card tool-card"><h3>' + icon("server") + "Server lookup</h3>" +
      '<p class="pn-muted">Decode a server (guild) ID and check when it was created.</p>' +
      '<div class="pn-field"><label for="toolServer">Server ID</label>' +
      '<input class="pn-input" id="toolServer" inputmode="numeric" placeholder="Discord server ID"></div>' +
      '<div class="tool-result" id="serverResult">Waiting for a server ID…</div></div>' +
      "</div>";

    // Snowflake: timestamp = (id >> 22) + Discord epoch.
    var sf = $("toolSnowflake");
    sf.addEventListener("input", function () {
      var v = sf.value.trim();
      var out = $("snowflakeResult");
      if (!/^\d{5,25}$/.test(v)) { out.textContent = v ? "That does not look like a Discord ID (digits only)." : "Waiting for an ID…"; return; }
      try {
        var ms = Number((BigInt(v) >> 22n) + 1420070400000n);
        var d = new Date(ms);
        out.textContent = "Created: " + d.toLocaleString("en-IN") + "\nUnix: " + Math.floor(ms / 1000) +
          "\nRelative: <t:" + Math.floor(ms / 1000) + ":R>";
      } catch (e) { out.textContent = "Could not decode that ID."; }
    });

    // Permissions (BigInt — flags go past 32 bits).
    var permValue = 0n;
    function drawPerms() {
      permValue = 0n;
      page.querySelectorAll("[data-perm]").forEach(function (box) {
        if (box.checked) permValue |= (1n << BigInt(DISCORD_PERMISSIONS[Number(box.getAttribute("data-perm"))][1]));
      });
      $("permResult").textContent = permValue.toString();
    }
    page.querySelectorAll("[data-perm]").forEach(function (box) { box.addEventListener("change", drawPerms); });
    $("permCopyInt").addEventListener("click", function () { copyText(permValue.toString(), "Permission integer copied."); });
    $("permCopyInvite").addEventListener("click", function () {
      copyText("https://discord.com/oauth2/authorize?client_id=1566821386130030642&permissions=" +
        permValue.toString() + "&scope=bot%20applications.commands", "Invite link copied.");
    });
    $("permAdmin").addEventListener("click", function () {
      page.querySelectorAll("[data-perm]").forEach(function (box) {
        box.checked = DISCORD_PERMISSIONS[Number(box.getAttribute("data-perm"))][0] === "Administrator";
      });
      drawPerms();
    });
    $("permClear").addEventListener("click", function () {
      page.querySelectorAll("[data-perm]").forEach(function (box) { box.checked = false; });
      drawPerms();
    });

    // Timestamps.
    var when = $("toolWhen");
    var now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    when.value = now.toISOString().slice(0, 16);
    function drawTs() {
      var d = new Date(when.value);
      var out = $("tsResult"), row = $("tsCopyRow");
      if (isNaN(d.getTime())) { out.textContent = "Pick a valid date above…"; row.innerHTML = ""; return; }
      var sec = Math.floor(d.getTime() / 1000);
      var formats = [["t", "Short time"], ["T", "Long time"], ["d", "Short date"], ["D", "Long date"],
                     ["f", "Date + time"], ["F", "Full date + time"], ["R", "Relative"]];
      out.textContent = formats.map(function (f) { return "<t:" + sec + ":" + f[0] + ">  (" + f[1] + ")"; }).join("\n");
      row.innerHTML = formats.map(function (f) {
        return '<button type="button" class="btn btn-ghost btn-sm" data-ts-copy="' + f[0] + '">Copy :' + f[0] + "</button>";
      }).join("");
      row.querySelectorAll("[data-ts-copy]").forEach(function (b) {
        b.addEventListener("click", function () {
          copyText("<t:" + sec + ":" + b.getAttribute("data-ts-copy") + ">", "Timestamp copied.");
        });
      });
    }
    when.addEventListener("input", drawTs);
    drawTs();
    function decodeId(v){ if(!/^\d{5,25}$/.test(v)) return null;
      return new Date(Number((BigInt(v)>>22n)+1420070400000n)); }
    $("toolUser").addEventListener("input", function(){
      var v=$("toolUser").value.trim(), d=decodeId(v), out=$("userResult");
      out.textContent = !v ? "Waiting for a user ID…" : !d ? "That does not look like a Discord user ID."
        : "Account created: "+d.toLocaleString("en-IN")+"\nMention: <@"+v+">\nNote: username/avatar need the bot or Discord API — use !userinfo "+v+" in your server.";
    });
    $("toolServer").addEventListener("input", function(){
      var v=$("toolServer").value.trim(), d=decodeId(v), out=$("serverResult");
      out.textContent = !v ? "Waiting for a server ID…" : !d ? "That does not look like a Discord server ID."
        : "Server created: "+d.toLocaleString("en-IN")+"\nNote: name/members need the bot in that server — use !serverinfo there.";
    });
    $("toolInvite").addEventListener("input", function(){
      var v=$("toolInvite").value.trim(), out=$("inviteResult");
      var m=v.match(/(?:discord\.gg\/|discord(?:app)?\.com\/invite\/)?([A-Za-z0-9-]{2,32})\/?$/);
      out.textContent = !v ? "Waiting for an invite…" : !m ? "That does not look like a Discord invite."
        : "Invite code: "+m[1]+"\nLink: https://discord.gg/"+m[1]+"\nNote: server name/expiry need Discord's invite API — open the link to verify before joining.";
    });
  }

  function renderStatusPage(page) {
    page.innerHTML = pageHero("Status", "Bot status",
      "Live numbers straight from the bot API. If it cannot be reached, this page says so — no invented uptime.") +
      '<div id="statusBody">' + skeletonHTML(4) + "</div>";
    loadPublicStats().then(function () {
      var body = $("statusBody");
      if (!body) return;
      var st = state.stats;
      if (!state.statsOk || !st) {
        body.innerHTML = '<div class="empty-state-box"><h3>Status unavailable</h3>' +
          "<p>The bot API did not respond. The bot may be offline or restarting — " +
          "check again in a minute, or ask in the support Discord.</p>" +
          '<p style="margin-top:16px"><button type="button" class="btn btn-primary" id="statusRetry">Check again</button> ' +
          '<a class="btn btn-ghost" href="https://discord.gg/GS3wuc4HGk" target="_blank" rel="noopener">Support Discord</a></p></div>';
        $("statusRetry").addEventListener("click", function () { renderStatusPage(page); });
        return;
      }
      var cards = "";
      var add = function (label, v) { if (v !== null) cards += statCard(label, typeof v === "number" ? fmtNum(v) : v); };
      add("Status", st.online ? "Online" : "Starting");
      add("Latency", st.latency !== null ? Math.round(Number(st.latency)) + " ms" : null);
      add("Uptime", st.uptime !== null ? fmtUptime(st.uptime) : null);
      add("Members", st.members); add("Channels", st.channels); add("Roles", st.roles);
      add("Commands", st.commands); add("Commands executed", st.executed);
      add("Open tickets", st.openTickets); add("Boost level", st.boost);
      body.innerHTML =
        '<p style="text-align:center;margin-bottom:18px">' +
        (st.online ? badge("Bot online", true) : badge("Bot starting up", false)) +
        (st.guildName ? ' <span class="pn-muted">' + esc(st.guildName) + "</span>" : "") + "</p>" +
        '<div class="stat-grid">' + cards + "</div>" +
        '<div class="pn-grid" style="margin-top:16px">' +
        '<div class="card chart-card"><h3>Gateway latency</h3>' +
        '<p class="pn-muted">Samples collected while this page is open (checked every 30 seconds).</p>' +
        '<canvas id="statusLatencyChart" aria-label="Latency chart"></canvas></div>' +
        '<div class="card chart-card"><h3>Server size</h3>' +
        '<p class="pn-muted">Current members, channels and roles reported by the bot.</p>' +
        '<canvas id="statusSizeChart" aria-label="Server size chart"></canvas></div></div>' +
        '<p style="text-align:center;margin-top:20px"><button type="button" class="btn btn-ghost" id="statusRetry">Refresh now</button></p>';
      drawSparkline($("statusLatencyChart"), state.latencyHistory.slice(-24), "#cf7d9b");
      drawBarChart($("statusSizeChart"),
        [["Members", st.members], ["Channels", st.channels], ["Roles", st.roles],
         ["Commands", st.commands], ["Open tickets", st.openTickets]]
          .filter(function (x) { return x[1] !== null; }));
      $("statusRetry").addEventListener("click", function () { renderStatusPage(page); });
    });
  }
  function drawBarChart(canvas, pairs) {
    if (!canvas || !canvas.getContext || !pairs.length) return;
    var dpr = window.devicePixelRatio || 1;
    var w = canvas.clientWidth || 420, h = 180;
    canvas.width = w * dpr; canvas.height = h * dpr;
    var ctx = canvas.getContext("2d");
    if (!ctx) return; // canvas unsupported: skip the chart, keep the page
    ctx.scale(dpr, dpr);
    var max = Math.max.apply(null, pairs.map(function (x) { return Number(x[1]) || 0; })) || 1;
    var bw = Math.min(64, (w - 30) / pairs.length - 18);
    var gap = (w - bw * pairs.length) / (pairs.length + 1);
    var t0 = null;
    function frame(ts) {
      if (!t0) t0 = ts;
      var t = Math.min(1, (ts - t0) / 700);
      var ease = 1 - Math.pow(1 - t, 3);
      ctx.clearRect(0, 0, w, h);
      pairs.forEach(function (pair, i) {
        var v = Number(pair[1]) || 0;
        var bh = Math.max(4, (h - 52) * (v / max)) * ease;
        var x = gap + i * (bw + gap), y = h - 30 - bh;
        ctx.fillStyle = i % 2 ? "#8a5a6d" : "#cf7d9b";
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x, y, bw, bh, 7); else ctx.rect(x, y, bw, bh);
        ctx.fill();
        ctx.fillStyle = "#f4f0f1"; ctx.font = "800 13px Nunito, sans-serif"; ctx.textAlign = "center";
        ctx.fillText(fmtNum(v), x + bw / 2, y - 7);
        ctx.fillStyle = "#a89ea4"; ctx.font = "700 11.5px Nunito, sans-serif";
        ctx.fillText(pair[0], x + bw / 2, h - 10);
      });
      if (t < 1 && canvas.isConnected) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function renderDocsPage(page) {
    var sections = [
      ["getting-started", "Getting started",
        "<p>Add the bot to your server, then log in with Discord and open <strong>My Servers</strong>. " +
        "Pick a server you manage — channels are auto-detected by name, and you can adjust every slot before saving.</p>" +
        "<p>In Discord, type <code>!help</code> for the full command list, or browse the <a href=\"#commands-page\">commands page</a>.</p>"],
      ["commands-np", "Commands & no-prefix (NP)",
        "<p>Commands use the <code>!</code> prefix by default, like <code>!ban</code> or <code>!rank</code>.</p>" +
        "<p>Trusted users can be given <strong>NP</strong> access so they can run commands with no prefix at all — " +
        "just <code>ping</code> or <code>say hello</code>. The owner always has NP; grant it for a set time or for life with <code>!np add</code>.</p>"],
      ["security", "Security: anti-nuke, automod, panic",
        "<p>Anti-nuke watches for mass channel, role and ban actions and responds before damage spreads. " +
        "Keep the trusted whitelist small — whitelisted users are never flagged.</p>" +
        "<p>Automod filters bad words, links, invites, caps and mention spam. Raid mode and the panic lock " +
        "are your emergency brakes: they restrict the server fast, and you lift them when things are calm.</p>"],
      ["tickets", "Tickets & transcripts",
        "<p>Support, billing, sales and report tickets with claiming, transfers and ratings. " +
        "When a ticket closes, a full HTML transcript is saved and can be shared by link — " +
        "anyone with the link can view it, so share it only with people who should see that ticket.</p>"],
      ["verification", "Verification & member backup",
        "<p>Members verify once through Discord OAuth. The approval screen shows exactly what is shared: " +
        "their profile, server list, and permission for the bot to add them to servers. That last part is how " +
        "member restore works — if a server is ever lost, verified members can be added back automatically. " +
        "Access can be removed any time in Discord under Settings, then Authorized Apps.</p>"],
      ["access", "Access model",
        "<p><strong>Members</strong> verify in-server and use commands — no dashboard account.</p>" +
        "<p><strong>Server admins</strong> (Administrator or Manage Server) log in with Discord to configure their server.</p>" +
        "<p><strong>The server owner and extra owners</strong> additionally control owner-only modules like anti-nuke, panic mode and Warden. Every feature is free for every server.</p>"],
      ["terms", "Terms of use",
        "<p>Petalnodes is provided as-is for community management. Do not use the bot to harass members, " +
        "spam other servers, or break Discord's Terms of Service. The owner may remove the bot from a server " +
        "that abuses it. Features may change as the bot improves.</p>"],
      ["privacy", "Privacy & data",
        "<p>The bot stores what it needs to run: server settings, moderation cases, tickets and transcripts, " +
        "levels and economy balances, and verified-member records for restore. Dashboard login uses Discord OAuth; " +
        "the browser never sees a Discord token. To have your data removed, contact the owner in the support Discord.</p>"]
    ];
    page.innerHTML = pageHero("Docs", "Documentation",
      "How the bot works, who can do what, and what data it keeps.") +
      '<div class="docs-grid"><nav class="docs-nav" aria-label="Documentation sections">' +
      sections.map(function (sec) {
        return '<a href="#docs" data-doc-target="' + sec[0] + '">' + esc(sec[1]) + "</a>";
      }).join("") + '</nav><div class="docs-body">' +
      sections.map(function (sec) {
        return '<section id="doc-' + sec[0] + '"><h2>' + esc(sec[1]) + "</h2>" + sec[2] + "</section>";
      }).join("") + "</div></div>";
    page.querySelectorAll("[data-doc-target]").forEach(function (a) {
      a.addEventListener("click", function (e) {
        e.preventDefault();
        var target = $("doc-" + a.getAttribute("data-doc-target"));
        if (target) target.scrollIntoView({ behavior: "smooth" });
      });
    });
  }

  // ---------------------------------------------------------------- modules
  // Grouped console navigation. Every existing module keeps its id and
  // renderer; the new console sections join the group they belong to.
  var MODULE_GROUPS = [
    ["Server", [["overview", "Overview"], ["commands", "Commands"], ["profile", "Server Profile"],
                ["bot", "Bot"], ["features", "Features"], ["settings", "Settings"], ["serverpage", "Server Page", "New"]]],
    ["Protection", [["security", "Security Center"], ["antibetray", "Anti-Betray", "New"], ["panic", "Panic Mode", "New"],
                    ["warden", "Warden", "New"], ["backups", "Backups"]]],
    ["Content", [["automod", "Automod"], ["imageblock", "Image Block", "New"],
                 ["welcome", "Welcome"], ["embeds", "Embeds"], ["automations", "Automations"], ["ai", "AI"]]],
    ["Members", [["roles", "Roles"], ["tickets", "Tickets"], ["moderation", "Moderation"],
                 ["leveling", "Leveling"], ["economy", "Economy"], ["giveaways", "Giveaways"], ["suggestions", "Suggestions"]]],
    ["Voice", [["voicehubs", "Voice Hubs", "New"], ["music", "Music", "New"]]],
    ["Messages", [["containers", "Containers", "New"]]],
    ["Records", [["serverlog", "Server Log", "New"], ["logs", "Logs"], ["analytics", "Analytics"]]]
  ];
  var MODULES = [];
  MODULE_GROUPS.forEach(function (g) { g[1].forEach(function (m) { MODULES.push(m); }); });
  function moduleGroupOf(id) {
    for (var i = 0; i < MODULE_GROUPS.length; i++) {
      if (MODULE_GROUPS[i][1].some(function (m) { return m[0] === id; })) return MODULE_GROUPS[i][0];
    }
    return "";
  }

  function buildNav() {
    var nav = $("sideNav");
    if (nav) {
      nav.innerHTML = MODULE_GROUPS.map(function (g) {
        return '<p class="side-group-label">' + esc(g[0]) + "</p>" + g[1].map(function (m) {
          return '<button type="button" class="pn-nav-item" data-module="' + esc(m[0]) + '">' +
            icon(m[0]) + "<span>" + esc(m[1]) + "</span>" +
            (m[2] ? '<span class="nav-badge">' + esc(m[2]) + "</span>" : "") + "</button>";
        }).join("");
      }).join("");
      nav.querySelectorAll("[data-module]").forEach(function (btn) {
        btn.addEventListener("click", function () { navigate(btn.getAttribute("data-module")); });
      });
    }
    var sheetBody = $("modulesSheetBody");
    if (sheetBody) {
      sheetBody.innerHTML = MODULE_GROUPS.map(function (g) {
        return '<p class="sheet-group">' + esc(g[0]) + "</p>" + g[1].map(function (m) {
          return '<button type="button" class="sheet-link" data-sheet-module="' + esc(m[0]) + '">' +
            "<span>" + esc(m[1]) + "</span>" + (m[2] ? "<small>" + esc(m[2]) + "</small>" : "") + "</button>";
        }).join("");
      }).join("");
      sheetBody.querySelectorAll("[data-sheet-module]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          closeSheet("modulesSheet");
          navigate(btn.getAttribute("data-sheet-module"));
        });
      });
    }
  }

  function navigate(moduleId) {
    var found = MODULES.filter(function (m) { return m[0] === moduleId; })[0];
    if (!found) moduleId = "overview", found = MODULES[0];
    state.currentModule = moduleId;
    state.navSeq += 1;
    state.renderGuildId = selectedGuildId();
    if (state.connected && state.currentGuild) rememberConsole(moduleId);
    var title = $("pageTitle");
    if (title) title.textContent = found[1];
    var nav = $("sideNav");
    if (nav) nav.querySelectorAll("[data-module]").forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-module") === moduleId);
    });
    var sidebar = $("sidebar");
    if (sidebar) sidebar.classList.remove("open");
    closeSheet("modulesSheet");
    document.querySelectorAll("[data-console-nav]").forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-console-nav") === moduleId);
    });
    document.querySelectorAll("[data-sheet-module]").forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-sheet-module") === moduleId);
    });
    var content = $("pageContent");
    if (!content) return;
    content.innerHTML = skeletonHTML(4);
    var render = RENDERERS[moduleId] || renderOverview;
    Promise.resolve().then(function () { return render(content); }).catch(function (err) {
      if (err && err.stale) return;
      if (state.currentModule !== moduleId) return;
      content.innerHTML = emptyHTML(err.message || "Something went wrong while loading this module.", moduleId);
      bindRetry(content);
    });
  }
  function bindRetry(root) {
    root.querySelectorAll("[data-retry]").forEach(function (btn) {
      btn.addEventListener("click", function () { navigate(btn.getAttribute("data-retry")); });
    });
  }
  function stillOn(moduleId) {
    return state.currentModule === moduleId &&
      state.renderGuildId === selectedGuildId();
  }

  // ------------------------------------------------------- module renderers
  function overviewCards(d) {
    var g = isObj(d.guild) ? d.guild : {};
    var cards = "";
    cards += statCard("Status", d.online ? "Online" : "Offline");
    if (d.bot_name) cards += statCard("Bot", d.bot_name);
    if (g.name) cards += statCard("Server", g.name);
    if (g.members !== undefined) cards += statCard("Members", fmtNum(g.members));
    if (g.channels !== undefined) cards += statCard("Channels", fmtNum(g.channels));
    if (g.roles !== undefined) cards += statCard("Roles", fmtNum(g.roles));
    if (g.boost_level !== undefined) cards += statCard("Boost level", fmtNum(g.boost_level));
    if (d.uptime_seconds !== undefined) cards += statCard("Uptime", fmtUptime(d.uptime_seconds));
    if (d.latency_ms !== undefined && d.latency_ms !== null) cards += statCard("Latency", fmtNum(Math.round(d.latency_ms)) + " ms");
    if (d.open_tickets !== undefined) cards += statCard("Open tickets", fmtNum(d.open_tickets));
    if (d.total_tickets !== undefined) cards += statCard("Total tickets", fmtNum(d.total_tickets));
    if (d.open_mod_cases !== undefined) cards += statCard("Open mod cases", fmtNum(d.open_mod_cases));
    if (d.commands_total !== undefined) cards += statCard("Commands", fmtNum(d.commands_total));
    if (d.commands_executed !== undefined) cards += statCard("Commands executed", fmtNum(d.commands_executed));
    return '<div class="stat-grid">' + cards + "</div>";
  }

  // ------------------------------------------------------------ info cards
  // Rank / profile / music / giveaway / stats cards, mirroring the bot's
  // Discord cards. Only fields the bot API really returns are shown;
  // a missing field renders "—" or an honest unavailable note, never a
  // guessed name, avatar or number.
  // Only Discord CDN avatars render as images; anything else falls
  // back to an initial-letter disc, never an arbitrary remote URL.
  function safeAvatarUrl(url) {
    return typeof url === "string" &&
      /^https:\/\/(cdn\.discordapp\.com|media\.discordapp\.net)\//.test(url)
      ? url : null;
  }
  function avatarHTML(url, name) {
    var safe = safeAvatarUrl(url);
    if (safe) {
      return '<img class="pn-avatar" src="' + esc(safe) + '" alt="" ' +
        'loading="lazy" referrerpolicy="no-referrer">';
    }
    var initial = String(name || "?").trim().charAt(0).toUpperCase() || "?";
    return '<span class="pn-avatar pn-avatar-fallback" aria-hidden="true">' +
      esc(initial) + "</span>";
  }
  function infoCardHTML(kind, title, sub, rows, progress, launchModule,
      avatar) {
    var head = '<p class="pn-info-kind">' + esc(kind) + "</p>" +
      '<p class="pn-info-title">' + esc(title) + "</p>" +
      (sub ? '<p class="pn-info-sub">' + esc(sub) + "</p>" : "");
    if (avatar) {
      head = '<div class="pn-info-head">' +
        avatarHTML(avatar.url, avatar.name || title) +
        "<div>" + head + "</div></div>";
    }
    var inner = head +
      (rows && rows.length
        ? '<div class="pn-info-rows">' + rows.map(function (r) {
            return "<div><span>" + esc(r[0]) + "</span><strong>" +
              esc(r[1]) + "</strong></div>";
          }).join("") + "</div>"
        : "") +
      (progress
        ? '<div class="pn-progress" role="progressbar" aria-valuemin="0" ' +
          'aria-valuemax="100" aria-valuenow="' + Math.round(progress.frac * 100) +
          '"><span style="width:' + (progress.frac * 100).toFixed(1) +
          '%"></span></div><p class="pn-progress-label">' +
          esc(progress.label) + "</p>"
        : "");
    if (launchModule) {
      return '<button type="button" class="pn-info-card" data-launch="' +
        esc(launchModule) + '">' + inner + "</button>";
    }
    return '<div class="pn-info-card">' + inner + "</div>";
  }
  // Leveling/economy/analytics top rows are enriched with
  // username/display_name/avatar_url; when a row has no name the
  // honest label is the real user id, never a guessed name.
  function userLabel(row) {
    if (!isObj(row)) return "Unknown user";
    var name = row.display_name || row.username || row.name;
    if (name) return String(name);
    return row.user_id !== undefined && row.user_id !== null && row.user_id !== ""
      ? "User " + row.user_id : "Unknown user";
  }
  function hasUserName(row) {
    return isObj(row) && !!(row.display_name || row.username || row.name);
  }
  function userAvatar(row) {
    if (!isObj(row)) return null;
    return { url: row.avatar_url || row.avatar || null,
      name: userLabel(row) };
  }
  function userSub(row, base) {
    var parts = [];
    if (isObj(row) && row.username && row.display_name &&
        row.username !== row.display_name) {
      parts.push("@" + row.username);
    }
    if (base) parts.push(base);
    return parts.join(" · ");
  }
  // True rank position: everyone with more XP is ahead. Computed over
  // the returned top list, which contains all higher-XP members.
  function rankPosition(top, row) {
    var xp = Number(row && row.xp);
    if (!isFinite(xp)) return null;
    var ahead = 0;
    top.forEach(function (r) { if (Number(r.xp) > xp) ahead += 1; });
    return ahead + 1;
  }
  // Same XP curve the bot uses for its Discord rank card
  // (xp_for_level(level) = 100 * level^2 in bot.py).
  function xpProgress(row) {
    var xp = Number(row && row.xp), level = Number(row && row.level);
    if (!isFinite(xp) || !isFinite(level) || level < 0) return null;
    var cur = 100 * level * level, nxt = 100 * (level + 1) * (level + 1);
    var done = Math.max(0, Math.min(xp - cur, nxt - cur));
    return { frac: nxt > cur ? done / (nxt - cur) : 0,
      label: fmtNum(done) + " / " + fmtNum(nxt - cur) +
        " XP to Level " + (level + 1) };
  }
  function rankCardHTML(top, row, launchModule) {
    var pos = rankPosition(top, row);
    return infoCardHTML("Rank", userLabel(row),
      userSub(row, pos ? "Rank #" + pos + " in this server"
        : "Ranked in this server"),
      [["Level", row.level === undefined || row.level === null
          ? "—" : fmtNum(row.level)],
       ["XP", fmtNum(row.xp)],
       ["Rank", pos ? "#" + pos : "—"]],
      xpProgress(row), launchModule, userAvatar(row));
  }
  function profileCardHTML(top, row, totalCoins, launchModule) {
    var balance = Number(row && row.balance);
    var pos = null;
    if (isFinite(balance)) {
      var ahead = 0;
      top.forEach(function (r) { if (Number(r.balance) > balance) ahead += 1; });
      pos = ahead + 1;
    }
    var share = isFinite(balance) && Number(totalCoins) > 0
      ? (balance / Number(totalCoins) * 100).toFixed(1) + "%" : "—";
    return infoCardHTML("Profile", userLabel(row),
      userSub(row, pos ? "Balance rank #" + pos + " in this server"
        : "Economy profile in this server"),
      [["Coins", fmtNum(row.balance)],
       ["Rank", pos ? "#" + pos : "—"],
       ["Share of coins", share]],
      null, launchModule, userAvatar(row));
  }
  function giveawayEnded(g) {
    if (g.ended === true || Number(g.ended) === 1) return true;
    var ends = Number(g.ends_at);
    return isFinite(ends) && ends > 0 && ends * 1000 <= Date.now();
  }
  function giveawayCardHTML(g, launchModule) {
    var ended = giveawayEnded(g);
    var ends = Number(g.ends_at);
    var when = isFinite(ends) && ends > 0
      ? (ended ? "Ended " + fmtDate(ends)
         : "Ends in " + fmtUptime(ends - Date.now() / 1000) +
           " · " + fmtDate(ends))
      : "End time not reported";
    // Winners arrive enriched (objects/names) or as winner_ids;
    // entrants is null when the bot does not store it — shown as
    // "—", never invented.
    var winnerLabels = [];
    if (Array.isArray(g.winners)) {
      winnerLabels = g.winners.map(function (w) {
        return isObj(w) ? userLabel(w) : String(w);
      }).filter(Boolean);
    } else if (Array.isArray(g.winner_names) && g.winner_names.length) {
      winnerLabels = g.winner_names.map(String);
    } else {
      var winnerIds = Array.isArray(g.winner_ids) ? g.winner_ids
        : String(g.winner_ids || "").split(/[\s,]+/).filter(Boolean);
      winnerLabels = winnerIds.map(function (id) { return "User " + id; });
    }
    var winnerCount = Array.isArray(g.winners) ? g.winners.length
      : (g.winners === undefined || g.winners === null
          ? null : g.winners);
    var entrants = Array.isArray(g.entrants) ? g.entrants.length
      : (g.entrants === undefined || g.entrants === null
          ? null : g.entrants);
    return infoCardHTML("Giveaway", g.prize || "Giveaway",
      (ended ? "Ended" : "Active") + " · " + when,
      [["Winners", winnerCount === null ? "—" : fmtNum(winnerCount)],
       ["Host", g.host_name || (g.host_id ? "User " + g.host_id : "—")],
       ["Entrants", entrants === null ? "—" : fmtNum(entrants)],
       ["Winner names", winnerLabels.length
          ? winnerLabels.join(", ") : "—"]],
      null, launchModule,
      g.host_name || g.host_avatar_url
        ? { url: g.host_avatar_url || null, name: g.host_name || "Host" }
        : null);
  }
  // Full profile from GET /api/profile. The bot returns null for
  // fields it has not stored; those are omitted entirely rather than
  // rendered as "null" or filled in. Known fields get proper labels
  // and formatting, any other stored scalar/array field is shown
  // humanized so nothing the bot reported is hidden.
  var PROFILE_FIELDS = [
    ["level", "Level"], ["xp", "XP"], ["rank", "Rank"],
    ["xp_rank", "XP rank"], ["balance", "Coins"], ["coins", "Coins"],
    ["messages", "Messages"], ["message_count", "Messages"],
    ["voice_seconds", "Voice time"], ["invites", "Invites"],
    ["invite_count", "Invites"], ["reputation", "Reputation"],
    ["rep", "Reputation"], ["warnings", "Warnings"],
    ["achievements", "Achievements"], ["daily_streak", "Daily streak"],
    ["joined_at", "Joined server"], ["created_at", "Account created"],
    ["account_created_at", "Account created"],
    ["last_active", "Last active"], ["bio", "Bio"]
  ];
  function profileValue(key, v) {
    if (v === null || v === undefined || v === "") return null;
    if (Array.isArray(v)) {
      if (!v.length) return null;
      return v.map(function (x) {
        return isObj(x) ? (x.name || x.title || userLabel(x)) : String(x);
      }).join(", ");
    }
    if (typeof v === "boolean") return v ? "Yes" : "No";
    if (key === "voice_seconds" && isFinite(Number(v))) {
      return fmtUptime(Number(v));
    }
    if (/_at$/.test(key) && typeof v === "string") return fmtDate(v);
    if (typeof v === "number") return fmtNum(v);
    if (typeof v === "string") return v;
    return null;
  }
  function profileFullCardHTML(p, label) {
    p = isObj(p) ? p : {};
    var seen = { user_id: 1, id: 1, username: 1, display_name: 1,
      name: 1, avatar_url: 1, avatar: 1, guild_id: 1 };
    var rows = [];
    PROFILE_FIELDS.forEach(function (pair) {
      if (seen[pair[0]]) return;
      var val = profileValue(pair[0], p[pair[0]]);
      if (val !== null) { rows.push([pair[1], val]); seen[pair[0]] = 1; }
    });
    Object.keys(p).forEach(function (key) {
      if (seen[key]) return;
      var val = profileValue(key, p[key]);
      if (val === null) return;
      var human = key.replace(/_/g, " ").replace(/^./, function (c) {
        return c.toUpperCase();
      });
      rows.push([human, val]);
    });
    var subParts = [];
    if (p.username && p.display_name && p.username !== p.display_name) {
      subParts.push("@" + p.username);
    }
    var uid = p.user_id !== undefined && p.user_id !== null
      ? p.user_id : p.id;
    if (uid !== undefined && uid !== null && uid !== "") {
      subParts.push("User " + uid);
    }
    return '<div class="pn-info-card pn-profile-full">' +
      '<div class="pn-info-head">' +
      avatarHTML(p.avatar_url || p.avatar, userLabel(p)) +
      '<div><p class="pn-info-kind">' + esc(label || "Full profile") +
      '</p><p class="pn-info-title">' + esc(userLabel(p)) + "</p>" +
      (subParts.length ? '<p class="pn-info-sub">' +
        esc(subParts.join(" · ")) + "</p>" : "") + "</div></div>" +
      (rows.length
        ? '<div class="pn-info-rows pn-profile-rows">' + rows.map(
            function (r) {
              return "<div><span>" + esc(r[0]) + "</span><strong>" +
                esc(r[1]) + "</strong></div>";
            }).join("") + "</div>"
        : '<p class="pn-info-note">The bot has no stored profile ' +
          "fields for this member yet.</p>") +
      '<p class="pn-info-note">Live from the bot profile API. ' +
      "Fields the bot has not stored are not shown.</p></div>";
  }
  function loadFullProfile(hostId, userId, moduleId, label) {
    var host = $(hostId);
    if (!host) return;
    if (!/^\d{5,25}$/.test(String(userId || ""))) { host.innerHTML = ""; return; }
    var guildId = selectedGuildId();
    host.innerHTML = '<h3 class="pn-section-title">' + esc(label) +
      "</h3>" + skeletonHTML(1);
    apiGet("/api/profile", { user_id: String(userId) })
      .then(function (p) {
        var el = $(hostId);
        if (!el || !stillOn(moduleId) ||
            selectedGuildId() !== guildId) return;
        el.innerHTML = '<h3 class="pn-section-title">' + esc(label) +
          "</h3>" + profileFullCardHTML(
            isObj(p) && isObj(p.profile) ? p.profile : p, label);
      })
      .catch(function (err) {
        if (err && err.stale) return;
        var el = $(hostId);
        if (!el || !stillOn(moduleId) ||
            selectedGuildId() !== guildId) return;
        el.innerHTML = '<h3 class="pn-section-title">' + esc(label) +
          "</h3>" + emptyHTML(
            "Full profile could not be loaded. " +
            ((err && err.message) || ""), moduleId);
        bindRetry(el);
      });
  }
  function unavailableCardHTML(kind, launchModule) {
    return infoCardHTML(kind, "Unavailable",
      "The bot API did not answer this section, so nothing is shown " +
      "rather than guessed.", [], null, launchModule);
  }

  function requesterLabel(track) {
    if (!isObj(track)) return null;
    var r = track.requester;
    if (isObj(r) && (r.display_name || r.username || r.name)) {
      return userLabel(r);
    }
    if (track.requester_name) return String(track.requester_name);
    if (track.requested_by_name) return String(track.requested_by_name);
    var rid = track.requester_id || track.requested_by_id ||
      (isObj(r) ? r.user_id : null) ||
      (typeof r === "string" || typeof r === "number" ? r : null);
    return rid ? "User " + rid : null;
  }

  // Overview "Live cards": one real card per area, fetched in parallel
  // after the overview itself renders so a slow section never blocks
  // the page. A failed section says Unavailable; an empty one says so.
  function loadLiveCards(content) {
    function grab(path) {
      return apiGet(path).then(function (d) { return isObj(d) ? d : {}; },
        function () { return null; });
    }
    return Promise.all([
      grab("/api/leveling"), grab("/api/economy"), grab("/api/music/state"),
      grab("/api/giveaways"), grab("/api/analytics")
    ]).then(function (res) {
      var host = $("liveCards");
      if (!host || !stillOn("overview")) return;
      var leveling = res[0], economy = res[1], music = res[2],
          giveaways = res[3], analytics = res[4];
      var cards = "";
      if (!leveling) cards += unavailableCardHTML("Rank", "leveling");
      else {
        var top = pickArray(leveling, ["top"]);
        cards += top.length ? rankCardHTML(top, top[0], "leveling")
          : infoCardHTML("Rank", "No leveling data yet",
              "Nobody has earned XP in this server yet.", [], null, "leveling");
      }
      if (!economy) cards += unavailableCardHTML("Profile", "economy");
      else {
        var etop = pickArray(economy, ["top"]);
        cards += etop.length
          ? profileCardHTML(etop, etop[0], economy.total_coins, "economy")
          : infoCardHTML("Profile", "No economy data yet",
              "No coin balances recorded in this server yet.", [], null, "economy");
      }
      if (!music) cards += unavailableCardHTML("Music", "music");
      else if (music.configured === false) {
        cards += infoCardHTML("Music", "Not configured",
          music.message || "Music backend is not configured on the bot.",
          [], null, "music");
      } else {
        var np = isObj(music.now_playing) ? music.now_playing : null;
        var queue = Array.isArray(music.queue) ? music.queue : [];
        cards += infoCardHTML("Music",
          np ? (np.title || "Unknown track") : "Nothing playing",
          np ? (np.author || "Unknown artist") +
              (music.paused ? " · Paused" : "")
            : "Join a voice channel and play a song.",
          [["Queue", fmtNum(queue.length)],
           ["Volume", music.volume === undefined || music.volume === null
              ? "—" : fmtNum(music.volume)],
           ["Requested by", requesterLabel(np) || "—"],
           ["Voice", music.voice_channel_name ||
              (isObj(music.voice_channel) ? music.voice_channel.name : null) ||
              "Not in voice"]],
          null, "music");
      }
      if (!giveaways) cards += unavailableCardHTML("Giveaway", "giveaways");
      else {
        var list = pickArray(giveaways, ["giveaways"]);
        var active = list.filter(function (g) { return !giveawayEnded(g); });
        cards += active.length ? giveawayCardHTML(active[0], "giveaways")
          : infoCardHTML("Giveaway", "No active giveaway",
              giveaways.active !== undefined
                ? "Active giveaways reported by the bot: " +
                  fmtNum(giveaways.active) + "."
                : "Start one in Discord with !gstart.",
              [], null, "giveaways");
      }
      if (!analytics) cards += unavailableCardHTML("Stats", "analytics");
      else {
        cards += infoCardHTML("Stats", "Server activity",
          "Recorded by the bot for this server.",
          [["Members", fmtNum(analytics.members)],
           ["Messages", fmtNum(analytics.messages_total)],
           ["Commands", fmtNum(analytics.commands_executed)]],
          null, "analytics");
      }
      host.innerHTML = '<h3 class="pn-section-title">Live cards</h3>' +
        '<div class="pn-info-grid">' + cards + "</div>" +
        '<p class="pn-info-note">Live from the bot API just now. ' +
        "Tap a card to open its module.</p>" +
        '<div id="overviewProfile"></div>';
      var profileRow = null;
      if (economy) {
        var etop2 = pickArray(economy, ["top"]);
        if (etop2.length) profileRow = etop2[0];
      }
      if (!profileRow && leveling) {
        var ltop = pickArray(leveling, ["top"]);
        if (ltop.length) profileRow = ltop[0];
      }
      if (profileRow) {
        loadFullProfile("overviewProfile", profileRow.user_id,
          "overview", "Top member profile");
      }
      host.querySelectorAll("[data-launch]").forEach(function (b) {
        b.addEventListener("click", function () {
          navigate(b.getAttribute("data-launch"));
        });
      });
    });
  }

  function renderOverview(content) {
    return apiGet("/api/overview").then(function (d) {
      if (!stillOn("overview")) return;
      state.overview = d;
      var html = overviewCards(d) +
        '<div id="liveCards"><h3 class="pn-section-title">Live cards</h3>' +
        skeletonHTML(3) + "</div>";
      var feats = pickArray(d, ["features"]);
      if (feats.length) {
        html += '<h3 class="pn-section-title">Features</h3><div class="pn-grid">' + feats.map(function (f) {
          return '<div class="card"><div class="pn-row" style="justify-content:space-between"><strong>' +
            esc(f.name || f.key) + "</strong>" + badge(f.enabled ? "On" : "Off", !!f.enabled) +
            '</div><p class="pn-muted">' + esc(f.description || "") + "</p></div>";
        }).join("") + "</div>";
      }
      html += '<h3 class="pn-section-title">Open a module</h3><div class="launcher-grid">' +
        MODULES.filter(function(m){return m[0]!=="overview";}).map(function(m){
          return '<button type="button" class="launcher-card" data-launch="'+esc(m[0])+'">'+icon(m[0])+
            '<span><strong>'+esc(m[1])+'</strong><small>'+esc(moduleGroupOf(m[0]))+'</small></span></button>';
        }).join("") + "</div>";
      var cases = pickArray(d, ["recent_cases"]);
      html += '<h3 class="pn-section-title">Recent moderation cases</h3>' +
        (cases.length ? tableHTML(cases) : emptyHTML("No recent moderation cases."));
      var tickets = pickArray(d, ["recent_tickets"]);
      html += '<h3 class="pn-section-title">Recent tickets</h3>' +
        (tickets.length ? tableHTML(tickets) : emptyHTML("No recent tickets."));
      content.innerHTML = html;
      content.querySelectorAll("[data-launch]").forEach(function(b){
        b.addEventListener("click",function(){ navigate(b.getAttribute("data-launch")); });
      });
      loadLiveCards(content);
    });
  }

  function renderBot(content) {
    return apiGet("/api/overview").then(function (d) {
      if (!stillOn("bot")) return;
      state.overview = d;
      var g = isObj(d.guild) ? d.guild : {};
      var icon = g.icon && /^https?:\/\//.test(g.icon)
        ? '<img src="' + esc(g.icon) + '" alt="" style="width:64px;height:64px;border-radius:16px">' : "";
      content.innerHTML =
        '<div class="card"><div class="pn-row">' + icon + "<div><h3>" + esc(d.bot_name || "Bot") +
        "</h3><p>" + badge(d.online ? "Online" : "Offline", !!d.online) +
        (g.name ? ' <span class="pn-muted">in ' + esc(g.name) + "</span>" : "") + "</p></div></div>" +
        '<p style="margin-top:14px"><button type="button" class="btn btn-ghost" id="botRefresh">Refresh status</button></p></div>' +
        '<div style="margin-top:14px">' + overviewCards(d) + "</div>";
      var btn = $("botRefresh");
      if (btn) btn.addEventListener("click", function () { navigate("bot"); });
    });
  }

  function renderCommands(content) {
    return apiGet("/api/commands").then(function (d) {
      if (!stillOn("commands")) return;
      var all = pickArray(d, ["commands"]);
      var categories = [];
      all.forEach(function (c) {
        if (c.category && categories.indexOf(c.category) === -1) categories.push(c.category);
      });
      categories.sort();
      content.innerHTML = segTabsHTML("cmdTabs",
        [["toggles","Toggles"],["bulk","Bulk"],["rules","Channel rules"],["ignored","Ignored"]],"toggles") +
        '<div id="cmdPanelToggles">' +
        '<div class="pn-row" style="margin-bottom:14px">' +
        '<input class="pn-input" id="cmdSearch" type="search" placeholder="Search commands..." style="flex:2 1 220px;width:auto">' +
        '<select class="pn-input" id="cmdCategory" style="flex:1 1 180px;width:auto">' +
        '<option value="">All categories</option>' +
        categories.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + "</option>"; }).join("") +
        "</select></div>" +
        '<p class="pn-muted" id="cmdCount" style="margin-bottom:10px"></p><div id="cmdTable"></div></div>' +
        '<div id="cmdPanelBulk" hidden><div class="card"><h3>Bulk enable / disable</h3>' +
        '<p class="pn-muted">Apply to every command in a category using the same toggle the bot already uses.</p>' +
        '<div class="pn-row"><select class="pn-input" id="bulkCat" style="flex:1 1 200px;width:auto">' +
        categories.map(function(c){return '<option value="'+esc(c)+'">'+esc(c)+"</option>";}).join("") + "</select>" +
        '<button type="button" class="btn btn-primary" id="bulkOn">Enable category</button>' +
        '<button type="button" class="btn btn-ghost" id="bulkOff">Disable category</button></div></div></div>' +
        '<div id="cmdPanelRules" hidden><div class="card"><h3>Channel rules</h3>' +
        '<p class="pn-muted">Per-channel command rules are config-only right now — the bot backend does not enforce them yet, so nothing here pretends to save. Use Toggles to disable a command everywhere.</p></div></div>' +
        '<div id="cmdPanelIgnored" hidden><div class="card"><h3>Ignored channels &amp; roles</h3>' +
        '<p class="pn-muted">Ignored lists are config-only right now — not enforced by the bot backend yet. This tab stays honest until the backend wires it.</p></div></div>';
      bindSegTabs(content,"cmdTabs",function(tab){
        ["Toggles","Bulk","Rules","Ignored"].forEach(function(n){
          var el=$("cmdPanel"+n); if(el) el.hidden = n.toLowerCase()!==tab;
        });
      });
      function bulkSet(enabled){
        var cat=$("bulkCat").value;
        var rows=all.filter(function(c){return c.category===cat;});
        var onBtn=$("bulkOn"), offBtn=$("bulkOff");
        onBtn.disabled=true; offBtn.disabled=true;
        var done=0, failed=0;
        // Sequential, one at a time: parallel posts each re-check Discord
        // admin rights and trip rate limits, leaving partial state.
        var chain=Promise.resolve();
        rows.forEach(function(c){
          chain=chain.then(function(){
            return apiPost("/api/commands/toggle",{name:c.name,enabled:enabled})
              .then(function(){ c.enabled=enabled; done+=1; })
              .catch(function(){ failed+=1; });
          });
        });
        chain.then(function(){
          onBtn.disabled=false; offBtn.disabled=false;
          draw();
          if (failed) {
            toast(cat+": "+done+" command(s) "+(enabled?"enabled":"disabled")+
              ", "+failed+" failed. The list shows the real state.", true);
          } else {
            toast(cat+" commands "+(enabled?"enabled.":"disabled."));
          }
        });
      }
      $("bulkOn").addEventListener("click",function(){bulkSet(true);});
      $("bulkOff").addEventListener("click",function(){bulkSet(false);});

      function draw() {
        var q = ($("cmdSearch").value || "").toLowerCase();
        var cat = $("cmdCategory").value;
        var rows = all.filter(function (c) {
          if (cat && c.category !== cat) return false;
          if (!q) return true;
          return [c.name, c.description, c.category, (Array.isArray(c.aliases) ? c.aliases : []).join(" ")]
            .join(" ").toLowerCase().indexOf(q) !== -1;
        });
        $("cmdCount").textContent = rows.length + " of " + all.length + " commands" +
          (d.total !== undefined ? " (" + fmtNum(d.total) + " total)" : "");
        $("cmdTable").innerHTML = rows.length ? tableHTML(rows, [
          { key: "name", label: "Command", format: function (v) { return "<code>!" + esc(v) + "</code>"; } },
          { key: "aliases", label: "Aliases" },
          { key: "category", label: "Category" },
          { key: "description", label: "Description" },
          { key: "usage", label: "Usage" },
          { key: "executions", label: "Executions", format: function (v) { return esc(fmtNum(v)); } },
          { key: "last_execution", label: "Last used", format: function (v) { return esc(fmtDate(v)); } },
          { key: "enabled", label: "Enabled", format: function (v, row) {
              return switchHTML('data-cmd-toggle="' + esc(row.name) + '"', v !== false, "Enable " + row.name);
            } }
        ]) : emptyHTML("No commands match your search.");
        $("cmdTable").querySelectorAll("[data-cmd-toggle]").forEach(function (input) {
          input.addEventListener("change", function () {
            var name = input.getAttribute("data-cmd-toggle");
            var enabled = input.checked;
            input.disabled = true;
            postToast("/api/commands/toggle", { name: name, enabled: enabled },
              "Command !" + name + (enabled ? " enabled." : " disabled."))
              .then(function () {
                all.forEach(function (c) { if (c.name === name) c.enabled = enabled; });
              })
              .catch(function () { input.checked = !enabled; })
              .then(function () { input.disabled = false; });
          });
        });
      }
      $("cmdSearch").addEventListener("input", draw);
      $("cmdCategory").addEventListener("change", draw);
      draw();
    });
  }

  function renderFeatures(content) {
    return apiGet("/api/features").then(function (d) {
      if (!stillOn("features")) return;
      var feats = pickArray(d, ["features"]);
      if (!feats.length) { content.innerHTML = emptyHTML("No features returned by the bot.", "features"); bindRetry(content); return; }
      content.innerHTML = '<div class="pn-grid">' + feats.map(function (f) {
        return '<div class="card"><div class="pn-toggle-row"><strong>' + esc(f.name || f.key) + "</strong>" +
          switchHTML('data-feature-toggle="' + esc(f.key) + '"', !!f.enabled, "Enable " + (f.name || f.key)) +
          '</div><p class="pn-muted">' + esc(f.description || "") + "</p>" +
          '<p style="margin-top:8px">' + badge(f.enabled ? "On" : "Off", !!f.enabled) + "</p></div>";
      }).join("") + "</div>";
      content.querySelectorAll("[data-feature-toggle]").forEach(function (input) {
        input.addEventListener("change", function () {
          var key = input.getAttribute("data-feature-toggle");
          var enabled = input.checked;
          input.disabled = true;
          postToast("/api/features", { key: key, enabled: enabled },
            "Feature " + key + (enabled ? " enabled." : " disabled."))
            .then(function () {
              var card = input.closest(".card");
              var badgeEl = card ? card.querySelector(".badge") : null;
              if (badgeEl) {
                badgeEl.outerHTML = badge(enabled ? "On" : "Off", enabled);
              }
            })
            .catch(function () { input.checked = !enabled; })
            .then(function () { input.disabled = false; });
        });
      });
    });
  }

  // ------------------------------------------------------- ticket transcripts
  // Same token shape the /transcript/<token> page accepts.
  var TRANSCRIPT_TOKEN_RE = /^[A-Za-z0-9_-]{16,128}$/;

  function pickField(row, keys) {
    if (!isObj(row)) return "";
    for (var i = 0; i < keys.length; i++) {
      var v = row[keys[i]];
      if (v !== null && v !== undefined && v !== "") return v;
    }
    return "";
  }

  function transcriptToken(row) {
    var token = pickField(row, ["token", "transcript_token"]);
    if (typeof token === "string" && TRANSCRIPT_TOKEN_RE.test(token)) return token;
    // Fallback: pull the token out of a ready-made transcript URL.
    var url = pickField(row, ["url", "transcript_url", "link", "path"]);
    if (typeof url === "string") {
      var m = url.match(/\/transcript\/([A-Za-z0-9_-]{16,128})(?:[/?#]|$)/);
      if (m) return m[1];
    }
    return "";
  }

  function transcriptsSection(result) {
    var head = '<h3 class="pn-section-title">Ticket transcripts</h3>' +
      '<p class="pn-muted" style="margin-bottom:12px">Closed-ticket transcripts hosted on this ' +
      "dashboard. Anyone with a transcript link can view it without logging in, so share links " +
      "only with people who should see that ticket.</p>";
    if (!result.ok) {
      return head + emptyHTML("Could not load transcripts. " + result.error, "tickets");
    }
    var rows = pickArray(result.data, ["transcripts", "items", "all"])
      .filter(function (r) { return isObj(r); });
    if (!rows.length) {
      return head + emptyHTML("No transcripts yet. When a ticket is closed, its transcript will appear here.");
    }
    // Newest first when the dates are readable; otherwise keep bot order.
    var dated = rows.map(function (r, i) {
      var raw = pickField(r, ["created_at", "closed_at", "date", "timestamp", "created", "time"]);
      var t = typeof raw === "number" ? (raw < 1e12 ? raw * 1000 : raw) : Date.parse(raw);
      return { row: r, i: i, t: isNaN(t) ? null : t };
    });
    if (dated.every(function (x) { return x.t !== null; })) {
      dated.sort(function (a, b) { return (b.t - a.t) || (a.i - b.i); });
      rows = dated.map(function (x) { return x.row; });
    }
    var total = rows.length;
    var shown = rows.slice(0, 100);
    var html = head + tableHTML(shown, [
      { key: "_channel", label: "Channel", format: function (v, row) {
          return esc(cellText(pickField(row,
            ["channel_name", "channel", "ticket_channel", "name", "channel_id"]) || "—"));
        } },
      { key: "_guild", label: "Server", format: function (v, row) {
          return esc(cellText(pickField(row,
            ["guild_name", "guild", "server_name", "server", "guild_id"]) || "—"));
        } },
      { key: "_date", label: "Date", format: function (v, row) {
          return esc(fmtDate(pickField(row,
            ["created_at", "closed_at", "date", "timestamp", "created", "time"])));
        } },
      { key: "_view", label: "Transcript", format: function (v, row) {
          var token = transcriptToken(row);
          if (!token) return "—";
          return '<a class="btn btn-ghost" href="/transcript/' + esc(encodeURIComponent(token)) +
            '" target="_blank" rel="noopener noreferrer">View</a>';
        } }
    ]);
    if (total > shown.length) {
      html += '<p class="pn-muted" style="margin-top:10px">Showing the latest ' +
        shown.length + " of " + fmtNum(total) + " transcripts.</p>";
    }
    return html;
  }

  function renderTickets(content) {
    // Transcripts load through the console proxy (apiGet). A failure must not hide the
    // tickets list, so it is captured and shown in its own section.
    var transcriptsReq = apiGet("/api/transcripts").then(
      function (d) { return { ok: true, data: d }; },
      function (err) { return { ok: false, error: err.message || "Request failed." }; });
    return Promise.all([apiGet("/api/tickets"), transcriptsReq]).then(function (both) {
      if (!stillOn("tickets")) return;
      var d = both[0];
      var rows = pickArray(d, ["tickets", "open", "all"]);
      var cards = numericCards(d, []);
      var ticketsHTML;
      if (!rows.length) {
        ticketsHTML = emptyHTML("No tickets found.", "tickets");
      } else {
        var cols = [];
        var seen = {};
        rows.forEach(function (r) {
          if (isObj(r)) Object.keys(r).forEach(function (k) {
            if (!seen[k] && k !== "channel_id" && cols.length < 6) {
              seen[k] = 1; cols.push({ key: k, label: k.replace(/_/g, " ") });
            }
          });
        });
        cols.push({ key: "_actions", label: "Actions", format: function (v, row) {
          var id = row.channel_id || row.id || row.channel;
          if (!id) return "—";
          return '<span class="pn-row"><button type="button" class="btn btn-ghost" data-ticket-action="claim" data-ticket-id="' +
            esc(id) + '">Claim</button><button type="button" class="btn btn-danger" data-ticket-action="close" data-ticket-id="' +
            esc(id) + '">Close</button></span>';
        } });
        ticketsHTML = tableHTML(rows, cols);
      }
      content.innerHTML = segTabsHTML("ticketTabs",[["panels","Panels"],["tickets","Tickets"]],"tickets") +
        '<div id="ticketPanelPanels" hidden><div class="card"><h3>Ticket panel</h3>' +
        '<p class="pn-muted">The real ticket panel (with the open-ticket button) is posted by server setup into your ticket panel channel. Refreshing panels re-posts it in place and also refreshes the other plan panels.</p>' +
        '<div class="pn-row"><button type="button" class="btn btn-primary" id="ticketRealPanel">Post / refresh real ticket panel</button></div>' +
        '<h3 style="margin-top:22px">Info embed</h3>' +
        '<p class="pn-muted">Post a plain information embed to a channel. This is <strong>not</strong> a ticket panel — it has no open-ticket button.</p>' +
        '<div class="pn-row"><button type="button" class="btn btn-ghost" id="ticketNewPanel">New info embed</button>' +
        '<button type="button" class="btn btn-ghost" id="ticketAiPanel">Draft wording</button></div>' +
        '<div id="ticketPanelDraft" style="margin-top:14px"></div></div></div>' +
        '<div id="ticketPanelTickets">' + cards + ticketsHTML + transcriptsSection(both[1]) + "</div>";
      bindSegTabs(content,"ticketTabs",function(tab){
        $("ticketPanelPanels").hidden = tab!=="panels";
        $("ticketPanelTickets").hidden = tab!=="tickets";
      });
      function panelForm(prefill){
        prefill = prefill || {};
        openDialog("New info embed",
          '<p class="pn-muted">A plain embed with a title and description. No ticket button is created.</p>' +
          '<div class="pn-field"><label>Title</label><input class="pn-input" id="tpTitle" value="'+esc(prefill.title||"Support")+'"></div>' +
          '<div class="pn-field"><label>Description</label><textarea class="pn-input" id="tpDesc" rows="3">'+esc(prefill.description||"Open a ticket and staff will help you.")+"</textarea></div>" +
          '<div class="pn-field"><label>Channel ID</label><input class="pn-input" id="tpChannel" inputmode="numeric" placeholder="Channel where the embed posts"></div>',
          [{label:"Cancel"},{label:"Post info embed",primary:true,keepOpen:true,onClick:function(){
            var channelId=$("tpChannel").value.trim();
            if (!/^\d{5,25}$/.test(channelId)) { toast("Enter a valid channel ID.", true); return; }
            if (!$("tpTitle").value.trim() && !$("tpDesc").value.trim()) {
              toast("Add a title or a description first.", true); return;
            }
            var body={title:$("tpTitle").value.trim(),description:$("tpDesc").value.trim(),
              channel_id:channelId};
            postToast("/api/panel",body,"Info embed posted. It has no ticket button — use the real ticket panel above for that.")
              .then(closeDialog).catch(function(){});
          }}]);
      }
      $("ticketRealPanel").addEventListener("click",function(){
        if (!window.confirm("Refresh server panels? The real ticket panel and plan panels will be re-posted in place.")) return;
        postToast("/api/setup",{},"Panels refreshed — the real ticket panel is posted in your ticket panel channel.").catch(function(){});
      });
      $("ticketNewPanel").addEventListener("click",function(){panelForm();});
      $("ticketAiPanel").addEventListener("click",function(){
        openDialog("Draft wording",
          '<p class="pn-muted">Describe the embed you want. This drafts the wording locally for you to review — nothing is sent anywhere until you post it.</p>' +
          '<div class="pn-field"><label>What is this embed for?</label><input class="pn-input" id="tpAiPrompt" placeholder="e.g. billing help for hosting customers"></div>',
          [{label:"Cancel"},{label:"Draft embed",primary:true,onClick:function(){
            var topic=($("tpAiPrompt").value.trim()||"support");
            panelForm({title:topic.charAt(0).toUpperCase()+topic.slice(1),
              description:"Need help with "+topic+"? Open a ticket and staff will be with you shortly. Please share as much detail as you can."});
          }}]);
      });
      bindRetry(content);
      content.querySelectorAll("[data-ticket-action]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var action = btn.getAttribute("data-ticket-action");
          var id = btn.getAttribute("data-ticket-id");
          if (action === "close" && !window.confirm("Close this ticket?")) return;
          btn.disabled = true;
          postToast("/api/tickets/action", { channel_id: id, action: action },
            action === "close" ? "Ticket closed." : "Ticket claimed.")
            .then(function () { if (stillOn("tickets")) navigate("tickets"); })
            .catch(function () { btn.disabled = false; });
        });
      });
    });
  }

  function renderWelcome(content) {
    return getConfig(true).then(function (cfg) {
      if (!stillOn("welcome")) return;
      content.innerHTML =
        '<div class="pn-grid"><div class="card">' +
        '<div class="pn-field"><label for="welcomeText">Welcome message</label>' +
        '<textarea class="pn-input" id="welcomeText" rows="6" placeholder="Welcome panel text">' +
        esc(cfg.welcome_text || "") + "</textarea></div>" +
        '<div class="pn-row"><button type="button" class="btn btn-primary" id="welcomeSave">Save welcome message</button>' +
        '<button type="button" class="btn btn-ghost" id="welcomeTest">Send test welcome</button></div></div>' +
        '<div class="card"><h3>Preview</h3><div class="pn-embed-preview" id="welcomePreview"></div></div></div>';
      var text = $("welcomeText"), preview = $("welcomePreview");
      function draw() { preview.textContent = text.value || "Your welcome message will appear here."; }
      text.addEventListener("input", draw);
      draw();
      $("welcomeSave").addEventListener("click", function () {
        postToast("/api/config/welcome", { text: text.value }, "Welcome message saved.")
          .then(function () { if (state.config) state.config.welcome_text = text.value; })
          .catch(function () {});
      });
      $("welcomeTest").addEventListener("click", function () {
        postToast("/api/welcome/test", {}, "Test welcome sent.").catch(function () {});
      });
    });
  }

  function renderEmbeds(content) {
    return getConfig().then(function (cfg) {
      if (!stillOn("embeds")) return;
      content.innerHTML =
        '<div class="pn-grid"><div class="card">' +
        '<div class="pn-field"><label for="embedChannel">Channel</label>' +
        '<select class="pn-input" id="embedChannel">' + channelOptions(cfg) + "</select></div>" +
        '<div class="pn-field"><label for="embedTitle">Title</label>' +
        '<input class="pn-input" id="embedTitle" placeholder="Embed title"></div>' +
        '<div class="pn-field"><label for="embedDesc">Description</label>' +
        '<textarea class="pn-input" id="embedDesc" rows="5" placeholder="Embed description"></textarea></div>' +
        '<div class="pn-field"><label for="embedColor">Color</label>' +
        '<input class="pn-input" id="embedColor" type="color" value="#E85D8A"></div>' +
        '<div class="pn-field"><label for="embedFooter">Footer</label>' +
        '<input class="pn-input" id="embedFooter" placeholder="Footer text (optional)"></div>' +
        '<div class="pn-field"><label for="embedImage">Image URL</label>' +
        '<input class="pn-input" id="embedImage" type="url" placeholder="https://... (optional)"></div>' +
        '<div class="pn-field"><label for="embedThumb">Thumbnail URL</label>' +
        '<input class="pn-input" id="embedThumb" type="url" placeholder="https://... (optional)"></div>' +
        '<div id="embedFields"></div>' +
        '<div class="pn-row"><button type="button" class="btn btn-ghost" id="embedAddField">Add field</button>' +
        '<button type="button" class="btn btn-primary" id="embedSend">Send embed</button></div></div>' +
        '<div class="card"><h3>Live preview</h3><div class="pn-embed-preview" id="embedPreview"></div></div></div>';

      var ids = ["embedTitle", "embedDesc", "embedColor", "embedFooter", "embedImage", "embedThumb"];
      function fieldRows() {
        return Array.prototype.map.call(content.querySelectorAll(".pn-embed-field"), function (row) {
          return {
            name: row.querySelector(".pn-field-name").value.trim(),
            value: row.querySelector(".pn-field-value").value.trim()
          };
        }).filter(function (f) { return f.name || f.value; });
      }
      function draw() {
        var p = $("embedPreview");
        p.style.borderLeftColor = $("embedColor").value;
        var html = "";
        if ($("embedTitle").value) html += "<strong>" + esc($("embedTitle").value) + "</strong>\n";
        if ($("embedDesc").value) html += esc($("embedDesc").value) + "\n";
        fieldRows().forEach(function (f) {
          html += "\n<strong>" + esc(f.name) + "</strong>\n" + esc(f.value) + "\n";
        });
        if (/^https?:\/\//.test($("embedThumb").value)) html += '<img src="' + esc($("embedThumb").value) + '" alt="" style="width:80px">';
        if (/^https?:\/\//.test($("embedImage").value)) html += '<img src="' + esc($("embedImage").value) + '" alt="">';
        if ($("embedFooter").value) html += '\n<span class="pn-muted">' + esc($("embedFooter").value) + "</span>";
        p.innerHTML = html || '<span class="pn-muted">Your embed preview will appear here.</span>';
      }
      ids.forEach(function (id) { $(id).addEventListener("input", draw); });
      $("embedAddField").addEventListener("click", function () {
        var row = document.createElement("div");
        row.className = "pn-embed-field";
        row.innerHTML =
          '<div class="pn-field"><label>Field name</label><input class="pn-input pn-field-name"></div>' +
          '<div class="pn-field"><label>Field value</label><input class="pn-input pn-field-value"></div>' +
          '<p style="margin-bottom:12px"><button type="button" class="btn btn-ghost pn-field-remove">Remove field</button></p>';
        row.querySelectorAll("input").forEach(function (i) { i.addEventListener("input", draw); });
        row.querySelector(".pn-field-remove").addEventListener("click", function () { row.remove(); draw(); });
        $("embedFields").appendChild(row);
      });
      draw();
      $("embedSend").addEventListener("click", function () {
        var channelId = $("embedChannel").value;
        if (!channelId) { toast("Select a channel first.", true); return; }
        if (!$("embedTitle").value.trim() && !$("embedDesc").value.trim()) {
          toast("Add a title or a description before sending.", true); return;
        }
        postToast("/api/embed/send", {
          channel_id: channelId,
          title: $("embedTitle").value.trim(),
          description: $("embedDesc").value.trim(),
          color: $("embedColor").value,
          footer: $("embedFooter").value.trim(),
          image: $("embedImage").value.trim(),
          thumbnail: $("embedThumb").value.trim(),
          fields: fieldRows()
        }, "Embed sent.").catch(function () {});
      });
    });
  }

  function renderModeration(content) {
    return apiGet("/api/moderation").then(function (d) {
      if (!stillOn("moderation")) return;
      var cases = pickArray(d, ["cases", "recent_cases", "moderation"]);
      content.innerHTML =
        numericCards(d, []) +
        '<div class="card" style="margin-bottom:14px"><h3>Take action</h3>' +
        '<div class="pn-grid">' +
        '<div class="pn-field"><label for="modAction">Action</label><select class="pn-input" id="modAction">' +
        ["ban", "kick", "timeout", "unban"].map(function (a) {
          return '<option value="' + a + '">' + a + "</option>";
        }).join("") + "</select></div>" +
        '<div class="pn-field"><label for="modUser">User ID</label>' +
        '<input class="pn-input" id="modUser" inputmode="numeric" placeholder="Discord user ID"></div>' +
        '<div class="pn-field"><label for="modReason">Reason</label>' +
        '<input class="pn-input" id="modReason" placeholder="Reason (optional)"></div>' +
        '<div class="pn-field"><label for="modDuration">Duration (minutes, timeout only)</label>' +
        '<input class="pn-input" id="modDuration" type="number" min="1" max="40320" placeholder="e.g. 60"></div></div>' +
        '<p class="pn-muted">Warn and remove-timeout are not available from the dashboard — use <code>!warn</code> in Discord. The server owner cannot be moderated here.</p>' +
        '<button type="button" class="btn btn-danger" id="modSubmit">Apply action</button></div>' +
        '<h3 class="pn-section-title">Cases</h3>' +
        (cases.length ? tableHTML(cases) : emptyHTML("No moderation cases found."));
      $("modSubmit").addEventListener("click", function () {
        var action = $("modAction").value;
        var userId = $("modUser").value.trim();
        if (!/^\d{5,25}$/.test(userId)) { toast("Enter a valid Discord user ID.", true); return; }
        var duration = null;
        if (action === "timeout") {
          duration = Number($("modDuration").value);
          if (!$("modDuration").value || !isFinite(duration) ||
              duration < 1 || duration > 40320) {
            toast("Timeout needs a duration between 1 and 40320 minutes.", true);
            return;
          }
          duration = Math.round(duration);
        }
        if (!window.confirm("Apply " + action + " to user " + userId + "?")) return;
        var body = { action: action, user_id: userId,
          reason: $("modReason").value.trim() || "Dashboard action" };
        if (duration !== null) body.duration = duration;
        postToast("/api/moderation/action", body,
          "Action applied: " + action + ".")
          .then(function () { if (stillOn("moderation")) navigate("moderation"); })
          .catch(function () {});
      });
    });
  }

  function toggleCard(title, desc, id, checked) {
    return '<div class="card"><div class="pn-toggle-row"><strong>' + esc(title) + "</strong>" +
      switchHTML('id="' + esc(id) + '"', !!checked, title) +
      '</div><p class="pn-muted">' + esc(desc) + "</p></div>";
  }

  // Security Center: live protection status read from the bot API —
  // anti-nuke/automod/captcha/raid from /api/config, panic/anti-betray/
  // warden/image-block from their console sections. There is deliberately
  // NO security score: each card shows the real setting the bot reported,
  // or an honest "Unavailable" when that section did not answer.
  function renderSecurity(content) {
    function loadSection(name) {
      return apiGet(consolePath(name)).then(function (data) {
        return { data: isObj(data) ? data : {} };
      }, function (err) {
        if (err && err.stale) throw err;
        return { error: (err && err.message) || "Unavailable" };
      });
    }
    return Promise.all([
      getConfig(true),
      loadSection("panic"), loadSection("antibetray"),
      loadSection("warden"), loadSection("imageblock")
    ]).then(function (results) {
      if (!stillOn("security")) return;
      var cfg = results[0] || {};
      var panicRes = results[1], betrayRes = results[2],
          wardenRes = results[3], imageRes = results[4];
      var an = isObj(cfg.antinuke) ? cfg.antinuke : {};
      var extras = Array.isArray(an.extra_owners) ? an.extra_owners : [];
      var extraRows = extras.length ? extras.map(function (x) {
        return '<div class="pn-row"><span style="flex:1 1 auto">' +
          esc(x.name || "Unknown member") + ' <span class="pn-muted">(' + esc(x.id) + ")</span></span>" +
          '<button type="button" class="btn btn-danger btn-sm" data-extra-remove="' +
          esc(x.id) + '">Remove</button></div>';
      }).join("") : '<p class="pn-muted">No extra owners yet.</p>';

      function onOff(v, onText, offText) {
        if (v === true) return badge(onText || "On", true);
        if (v === false) return badge(offText || "Off", false);
        return badge("Not reported");
      }
      function secCard(title, moduleId, badgeHTML, bodyHTML) {
        return '<div class="card"><div class="pn-toggle-row"><strong>' +
          esc(title) + "</strong>" + (badgeHTML || "") + "</div>" + bodyHTML +
          '<p style="margin-top:10px"><button type="button" class="btn btn-ghost btn-sm" ' +
          'data-sec-open="' + esc(moduleId) + '">Open ' + esc(title) +
          "</button></p></div>";
      }
      function unavailableCard(title, moduleId, err) {
        return secCard(title, moduleId, badge("Unavailable"),
          '<p class="pn-muted">The bot API did not return this section, so ' +
          "no status is shown rather than guessed.</p>" +
          '<p class="pn-muted">' + esc(err) + "</p>");
      }
      function fact(label, value) {
        return '<p class="pn-muted" style="margin:4px 0">' + esc(label) +
          ": <strong>" + esc(value) + "</strong></p>";
      }

      var am = isObj(cfg.automod) ? cfg.automod : {};
      var amFilters = [["antilink", "Anti-link"], ["antiinvite", "Anti-invite"],
        ["caps", "Caps"], ["mentions", "Mention spam"], ["scam", "Scam"]]
        .filter(function (f) { return am[f[0]] === true; })
        .map(function (f) { return f[1]; });
      var cards = "";
      cards += secCard("Anti-nuke", "security", onOff(an.enabled),
        fact("Action limit", an.limit === undefined ? "Not reported" : an.limit) +
        fact("Attack reversal", an.restore_enabled === true ? "On"
          : an.restore_enabled === false ? "Off" : "Not reported") +
        fact("Extra owners", extras.length));
      cards += secCard("Automod", "automod", onOff(am.enabled),
        fact("Filters on", amFilters.length ? amFilters.join(", ") : "None reported") +
        fact("Bad words listed",
          Array.isArray(am.badwords) ? am.badwords.length : "Not reported"));
      cards += secCard("Captcha & raid mode", "security",
        onOff(cfg.raidmode, "Raid mode on", "Raid mode off"),
        fact("Captcha verification",
          cfg.captcha === true ? "On" : cfg.captcha === false ? "Off" : "Not reported") +
        fact("Raid mode",
          cfg.raidmode === true ? "On" : cfg.raidmode === false ? "Off" : "Not reported"));

      if (panicRes.error) cards += unavailableCard("Panic Mode", "panic", panicRes.error);
      else {
        var pCfg = sectionConfig(panicRes.data, "panic");
        var pLive = isObj(panicRes.data.live) ? panicRes.data.live : {};
        var pHist = Array.isArray(pLive.history) ? pLive.history : [];
        var pLast = pHist.length ? pHist[pHist.length - 1] : null;
        cards += secCard("Panic Mode", "panic",
          pLive.panic_on === true ? badge("Panic active", false)
            : pLive.panic_on === false ? badge("Panic off", true)
            : badge("State not reported"),
          fact("Module", pCfg.enabled === true ? "Enabled"
            : pCfg.enabled === false ? "Disabled" : "Not reported") +
          fact("Recorded panic actions", pHist.length) +
          (pLast ? fact("Last action",
            (pLast.action || "—") + " · " + fmtDate(pLast.at)) : ""));
      }
      if (betrayRes.error) cards += unavailableCard("Anti-Betray", "antibetray", betrayRes.error);
      else {
        var bCfg = sectionConfig(betrayRes.data, "antibetray");
        cards += secCard("Anti-Betray", "antibetray", onOff(bCfg.enabled),
          fact("Response", bCfg.action || "Not reported") +
          fact("Threshold", bCfg.threshold === undefined ? "Not reported"
            : bCfg.threshold + " actions / " +
              (bCfg.window_seconds === undefined ? "?" : bCfg.window_seconds) + "s") +
          fact("Trusted users", Array.isArray(bCfg.trusted_user_ids)
            ? bCfg.trusted_user_ids.length : "Not reported") +
          (betrayRes.data.enforcement_note
            ? '<p class="pn-muted">' + esc(betrayRes.data.enforcement_note) + "</p>" : ""));
      }
      if (wardenRes.error) cards += unavailableCard("Warden", "warden", wardenRes.error);
      else {
        var wCfg = sectionConfig(wardenRes.data, "warden");
        var wLive = isObj(wardenRes.data.live) ? wardenRes.data.live : {};
        var wGrants = Array.isArray(wLive.grants) ? wLive.grants : [];
        var wAudit = Array.isArray(wLive.audit) ? wLive.audit : [];
        cards += secCard("Warden", "warden", onOff(wCfg.enabled),
          fact("Active grants", wGrants.length) +
          fact("Audit entries reported", wAudit.length) +
          (wAudit.length ? fact("Last audit action",
            (wAudit[0].capability || "—") + " · " +
            fmtDate(wAudit[0].created_at)) : ""));
      }
      if (imageRes.error) cards += unavailableCard("Image Block", "imageblock", imageRes.error);
      else {
        var iCfg = sectionConfig(imageRes.data, "imageblock");
        var iLive = isObj(imageRes.data.live) ? imageRes.data.live : {};
        var hits = Array.isArray(iLive.recent_blocked) ? iLive.recent_blocked : [];
        var hitRows = hits.slice(0, 3).map(function (h) {
          return '<p class="pn-muted" style="margin:4px 0">' +
            esc(h.user_name || h.user_id || "Unknown") + " · " +
            esc(h.matched || "match") + " · " + esc(h.action || "—") +
            " · " + esc(fmtDate(h.created_at)) + "</p>";
        }).join("");
        cards += secCard("Image Block", "imageblock", onOff(iCfg.enabled),
          fact("Action on match", iCfg.action || "Not reported") +
          fact("Blocked hashes / names / URLs",
            [iCfg.blocked_hashes, iCfg.blocked_names, iCfg.blocked_urls]
              .map(function (v) { return Array.isArray(v) ? v.length : "?"; })
              .join(" / ")) +
          fact("Recent blocked reported by bot", hits.length) + hitRows);
      }

      var summaryHTML =
        moduleHeadHTML("Security Center",
          "Live protection status for this server, read from the bot just " +
          "now. There is no security score — every card shows the real " +
          "setting, or says unavailable.",
          badge("Updated " + new Date().toLocaleTimeString("en-IN",
            { hour: "numeric", minute: "2-digit" }))) +
        '<div class="pn-grid">' + cards + "</div>" +
        '<div id="socSection"><h3 class="pn-section-title">' +
        "Security Operations Center</h3>" + skeletonHTML(2) + "</div>" +
        '<h3 class="pn-section-title">Anti-nuke settings</h3>';
      content.innerHTML = summaryHTML + '<div class="pn-grid">' +
        '<div class="card"><div class="pn-toggle-row"><strong>Anti-nuke</strong>' +
        switchHTML('id="secAntinuke"', !!an.enabled, "Anti-nuke") + "</div>" +
        '<p class="pn-muted">Stops mass channel/role deletions and mass bans. ' +
        "Owner-only module: only the server owner and extra owners can change it.</p>" +
        '<div class="pn-field" style="margin-top:10px"><label for="secLimit">Action limit</label>' +
        '<input class="pn-input" id="secLimit" type="number" min="2" max="20" value="' +
        esc(an.limit === undefined ? 3 : an.limit) + '"></div>' +
        '<div class="pn-toggle-row"><span><strong>Attack reversal</strong><br>' +
        '<span class="pn-muted">Restore deleted channels/roles with permissions, ' +
        "lift attacker bans, quarantine the actor.</span></span>" +
        switchHTML('id="secRestore"', an.restore_enabled === true, "Attack reversal") + "</div>" +
        '<button type="button" class="btn btn-primary" id="secAntinukeSave">Save anti-nuke</button></div>' +
        '<div class="card"><h3>Extra owners</h3>' +
        '<p class="pn-muted">Server owner: ' + esc(an.owner_id || "—") + ". " +
        "Extra owners can change anti-nuke, panic and Warden settings. " +
        "Only the server owner can add or remove them.</p>" +
        extraRows +
        '<div class="pn-row" style="margin-top:10px">' +
        '<input class="pn-input" id="secExtraId" inputmode="numeric" ' +
        'placeholder="User ID to make extra owner" style="flex:1 1 200px;width:auto">' +
        '<button type="button" class="btn btn-primary" id="secExtraAdd">Add extra owner</button></div></div>' +
        toggleCard("Captcha verification", "New members must complete captcha verification.", "secCaptcha", cfg.captcha) +
        toggleCard("Raid mode", "Locks the server down during a raid.", "secRaidmode", cfg.raidmode) +
        "</div>";
      content.querySelectorAll("[data-sec-open]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          navigate(btn.getAttribute("data-sec-open"));
        });
      });
      function saveAntinuke() {
        var limit = Number($("secLimit").value) || 3;
        var body = { enabled: $("secAntinuke").checked, limit: limit,
                     restore_enabled: $("secRestore").checked };
        return postToast("/api/config/antinuke", body, "Anti-nuke settings saved.")
          .then(function () {
            if (state.config && isObj(state.config.antinuke)) {
              Object.assign(state.config.antinuke, body);
            }
            if (stillOn("security")) navigate("security");
          });
      }
      $("secAntinukeSave").addEventListener("click", function () { saveAntinuke().catch(function () {}); });
      $("secExtraAdd").addEventListener("click", function () {
        var id = $("secExtraId").value.trim();
        if (!/^\d{5,25}$/.test(id)) { toast("Enter a valid Discord user ID.", true); return; }
        confirmDialog("Make extra owner?",
          "User " + id + " will be able to change anti-nuke, panic and Warden settings.",
          "Add extra owner", function () {
            postToast("/api/config/extraowners", { action: "add", user_id: id },
              "Extra owner added.")
              .then(function () { if (stillOn("security")) navigate("security"); })
              .catch(function () {});
          });
      });
      content.querySelectorAll("[data-extra-remove]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var id = btn.getAttribute("data-extra-remove");
          confirmDialog("Remove extra owner?",
            "User " + id + " will lose owner-only module access.",
            "Remove", function () {
              postToast("/api/config/extraowners", { action: "remove", user_id: id },
                "Extra owner removed.")
                .then(function () { if (stillOn("security")) navigate("security"); })
                .catch(function () {});
            }, true);
        });
      });
      $("secCaptcha").addEventListener("change", function () {
        var on = $("secCaptcha").checked;
        postToast("/api/config/captcha", { enabled: on }, "Captcha " + (on ? "enabled." : "disabled."))
          .then(function () {
            if (state.config) state.config.captcha = on;
            if (stillOn("security")) navigate("security");
          })
          .catch(function () { $("secCaptcha").checked = !on; });
      });
      $("secRaidmode").addEventListener("change", function () {
        var on = $("secRaidmode").checked;
        if (on && !window.confirm("Enable raid mode? This locks the server down.")) {
          $("secRaidmode").checked = false; return;
        }
        postToast("/api/config/raidmode", { enabled: on }, "Raid mode " + (on ? "enabled." : "disabled."))
          .then(function () {
            if (state.config) state.config.raidmode = on;
            if (stillOn("security")) navigate("security");
          })
          .catch(function () { $("secRaidmode").checked = !on; });
      });
      loadSecurityOps();
    });
  }

  // Security Operations Center: tracked incidents + bot API security
  // counts read fresh from the bot incident store via the console
  // proxy, plus permission changes, health and module states
  // aggregated server-side (/api/security-ops). Every number below
  // came from the bot or from this dashboard instance's own
  // security-event ring; a source that did not answer says so, and
  // an empty list is shown as empty — never filled with sample
  // events. There is no score.
  var socCache = {};   // guildId -> { exp, data }
  var socInflight = {};
  function fetchSecurityOps(guildId) {
    var hit = socCache[guildId];
    if (hit && Date.now() < hit.exp) return Promise.resolve(hit.data);
    if (socInflight[guildId]) return socInflight[guildId];
    var promise = fetch("/api/security-ops?guild_id=" +
        encodeURIComponent(guildId))
      .then(function (res) {
        return res.json().catch(function () { return {}; })
          .then(function (data) {
            if (!res.ok) throw new Error(apiError(res.status, data));
            socCache[guildId] = { exp: Date.now() + 15000, data: data };
            return data;
          });
      }, function () {
        throw new Error("Could not reach the dashboard server.");
      });
    socInflight[guildId] = promise;
    promise.catch(function () {}).then(function () {
      if (socInflight[guildId] === promise) delete socInflight[guildId];
    });
    return promise;
  }
  function socEventRows(events) {
    return events.map(function (e) {
      return { when: fmtDate(e.at), event: e.action,
        actor: e.actor_id || "—", target: e.target_id || "—",
        detail: e.detail || "—" };
    });
  }
  // Tracked incidents from the bot incident store, read fresh
  // through the console proxy (never cached) so the status and the
  // next-step button always reflect the bot's real state. Lifecycle
  // is strict: open -> acknowledged -> contained -> closed.
  var INCIDENT_NEXT = { open: ["acknowledged", "Acknowledge"],
    acknowledged: ["contained", "Mark contained"],
    contained: ["closed", "Close incident"] };
  function incidentIdOf(e) {
    return e.incident_id !== undefined && e.incident_id !== null
      ? e.incident_id : e.id;
  }
  function countCards(counts, labels) {
    if (!isObj(counts)) return "";
    var cards = "";
    Object.keys(counts).forEach(function (key) {
      var v = counts[key];
      if (typeof v !== "number" || !isFinite(v)) return;
      var label = (labels && labels[key]) || key.replace(/_/g, " ")
        .replace(/^./, function (c) { return c.toUpperCase(); });
      cards += statCard(label, fmtNum(v));
    });
    return cards
      ? '<div class="stat-grid" style="margin-bottom:14px">' + cards +
        "</div>" : "";
  }
  function incidentSectionHTML(result, page) {
    var html = "<h4>Tracked incidents</h4>";
    if (!result || result.error) {
      return html + emptyHTML("Tracked incidents could not be loaded. " +
        ((result && result.error) || "") +
        " No incident state is shown rather than guessed.", "security");
    }
    var d = isObj(result.data) ? result.data : {};
    var incidents = Array.isArray(d.incidents) ? d.incidents : [];
    html += countCards(d.counts, { open: "Open",
      acknowledged: "Acknowledged", contained: "Contained",
      closed: "Closed", total: "Total incidents" });
    var apiSec = isObj(d.api_security) ? d.api_security : null;
    html += "<h4>Bot API security events</h4>";
    if (!apiSec) {
      html += '<p class="pn-muted">The bot did not report API ' +
        "security counts with this response.</p>";
    } else {
      html += countCards(apiSec.counts, null) ||
        '<p class="pn-muted">No bot API security counts reported.</p>';
      var recent = Array.isArray(apiSec.recent) ? apiSec.recent : [];
      if (recent.length) {
        html += tableHTML(recent.slice(0, 10).map(function (e) {
          e = isObj(e) ? e : {};
          return { when: fmtDate(e.at || e.created_at || e.time),
            event: e.type || e.event || e.action || "—",
            status: e.status === undefined || e.status === null
              ? "—" : e.status,
            detail: e.detail || e.message || e.reason || "—" };
        }));
      }
    }
    html += "<h4>Incidents</h4>";
    if (!incidents.length) {
      html += emptyHTML("No tracked incidents recorded by the bot " +
        "for this server.");
    } else {
      html += incidents.map(function (e) {
        e = isObj(e) ? e : {};
        var id = incidentIdOf(e);
        var status = String(e.status || "unknown").toLowerCase();
        var next = INCIDENT_NEXT[status];
        var title = e.title || e.type || e.category || e.action ||
          "Incident";
        var detail = e.detail || e.reason || e.description || "";
        var meta = [];
        if (id !== undefined && id !== null) meta.push("Incident #" + id);
        var actor = e.actor_name || (e.actor_id ? "User " + e.actor_id : null);
        var target = e.target_name ||
          (e.target_id ? "User " + e.target_id : null);
        if (actor) meta.push("Actor: " + actor);
        if (target) meta.push("Target: " + target);
        var when = e.created_at || e.at;
        if (when) meta.push(fmtDate(when));
        if (e.updated_at) meta.push("Updated " + fmtDate(e.updated_at));
        return '<div class="card soc-incident"><div class="pn-row" ' +
          'style="justify-content:space-between;align-items:flex-start">' +
          "<div><strong>" + esc(title) + "</strong> " +
          badge(status, status === "closed") +
          (detail ? '<p class="pn-muted" style="margin:6px 0 0">' +
            esc(detail) + "</p>" : "") +
          (meta.length ? '<p class="pn-muted" style="margin:6px 0 0">' +
            esc(meta.join(" · ")) + "</p>" : "") + "</div>" +
          (next && id !== undefined && id !== null
            ? '<button type="button" class="btn btn-primary btn-sm" ' +
              'data-incident-transition="' + esc(id) +
              '" data-next-status="' + esc(next[0]) + '">' +
              esc(next[1]) + "</button>"
            : "") +
          '</div><p class="soc-incident-error" role="alert"></p></div>';
      }).join("");
    }
    var total = typeof d.total === "number" ? d.total
      : (isObj(d.counts) && typeof d.counts.total === "number"
          ? d.counts.total : null);
    if (total !== null && total > incidents.length) {
      html += '<p class="pn-muted">Showing ' + incidents.length +
        " of " + fmtNum(total) + " tracked incidents (page " + page +
        ").</p>";
    }
    if (page > 1 || (total !== null && page * 20 < total)) {
      html += '<div class="pn-row" style="margin-top:10px">' +
        (page > 1
          ? '<button type="button" class="btn btn-ghost btn-sm" ' +
            'data-soc-page="' + (page - 1) + '">Previous</button>' : "") +
        (total !== null && page * 20 < total
          ? '<button type="button" class="btn btn-ghost btn-sm" ' +
            'data-soc-page="' + (page + 1) + '">Next</button>' : "") +
        "</div>";
    }
    return html;
  }
  function loadSecurityOps(page) {
    page = page && page > 0 ? page : 1;
    var guildId = selectedGuildId();
    var incidentsPromise = apiGet("/api/security/incidents",
        { page: page, per_page: 20 })
      .then(function (data) { return { data: data }; },
        function (err) {
          if (err && err.stale) throw err;
          return { error: (err && err.message) ||
            "The bot incident store did not answer." };
        });
    Promise.all([fetchSecurityOps(guildId), incidentsPromise])
      .then(function (res) {
      var d = res[0], incidentResult = res[1];
      var host = $("socSection");
      if (!host || !stillOn("security") ||
          selectedGuildId() !== guildId) return;
      d = isObj(d) ? d : {};
      var sources = isObj(d.sources) ? d.sources : {};
      function srcNote(name) {
        return sources[name] === false
          ? '<p class="pn-muted">Source unavailable: the bot did not ' +
            "answer this section, so nothing is shown rather than guessed.</p>"
          : "";
      }
      function yn(v, yes, no) {
        return v === true ? yes : v === false ? no : "Not reported";
      }
      var gw = isObj(d.gateway) ? d.gateway : null;
      var bk = isObj(d.backup) ? d.backup : null;
      var queue = isObj(d.queue) ? d.queue : null;
      var health = '<div class="stat-grid" style="margin-bottom:14px">' +
        statCard("Gateway", gw ? yn(gw.online, "Online", "Offline")
          : "Unavailable") +
        statCard("Latency", gw && gw.latency_ms !== null &&
          gw.latency_ms !== undefined ? gw.latency_ms + " ms" : "—") +
        statCard("Bot uptime", gw && gw.uptime_seconds !== null &&
          gw.uptime_seconds !== undefined ? fmtUptime(gw.uptime_seconds) : "—") +
        statCard("Music queue", queue
          ? (queue.length === null || queue.length === undefined
              ? "—" : queue.length + (queue.playing ? " · playing" : ""))
          : "Unavailable") +
        statCard("Database", bk ? yn(bk.database_exists, "Present", "Missing")
          : "Unavailable") +
        statCard("Backup snapshot", bk
          ? yn(bk.snapshot_exists, "Stored", "None yet") : "Unavailable") +
        statCard("Open mod cases", gw && gw.open_mod_cases !== null &&
          gw.open_mod_cases !== undefined ? gw.open_mod_cases : "—") +
        statCard("Open tickets", gw && gw.open_tickets !== null &&
          gw.open_tickets !== undefined ? gw.open_tickets : "—") +
        "</div>" + srcNote("overview") + srcNote("backups") +
        (d.queue_note ? '<p class="pn-muted">' + esc(d.queue_note) + "</p>" : "") +
        (bk && bk.last_snapshot_at
          ? '<p class="pn-muted">Last snapshot: ' +
            esc(fmtDate(bk.last_snapshot_at)) + "</p>" : "") +
        (bk && bk.database_modified_at
          ? '<p class="pn-muted">Database last modified: ' +
            esc(fmtDate(bk.database_modified_at)) + "</p>" : "");

      var incidentHTML = incidentSectionHTML(incidentResult, page);

      var permChanges = Array.isArray(d.permission_changes)
        ? d.permission_changes : null;
      var permHTML = "<h4>Permission changes (extra owners, Warden)</h4>" +
        (permChanges === null ? srcNote("logs")
          : permChanges.length
            ? tableHTML(socEventRows(permChanges))
            : emptyHTML("No permission changes recorded by the bot."));

      var dash = isObj(d.dashboard_events) ? d.dashboard_events : {};
      var counts = isObj(dash.counts) ? dash.counts : {};
      var dashHTML = "<h4>Dashboard auth &amp; rate-limit events</h4>" +
        '<p class="pn-muted">Counts from this dashboard server instance ' +
        "since " + esc(fmtDate(dash.since)) +
        " (per-instance, resets on restart; rate-limit store: " +
        esc(d.rate_limit_backend || "not reported") + "). " +
        (isObj(d.bot_auth_events) && d.bot_auth_events.note
          ? esc(d.bot_auth_events.note) : "") + "</p>" +
        '<div class="stat-grid" style="margin-bottom:14px">' +
        statCard("Failed auth", counts.failed_auth || 0) +
        statCard("Permission denied", counts.permission_denied || 0) +
        statCard("Rate limited", counts.rate_limit || 0) +
        "</div>" +
        (Array.isArray(dash.recent) && dash.recent.length
          ? tableHTML(dash.recent.map(function (e) {
              return { when: fmtDate(e.at), type: e.type,
                status: e.status, message: e.message,
                ref: e.error_id || "—" };
            }))
          : '<p class="pn-muted">Recent event detail is shown to the ' +
            "bot owner only.</p>");

      var modules = Array.isArray(d.modules) ? d.modules : null;
      var moduleHTML = "<h4>Module health (bot-reported feature states)</h4>" +
        (modules === null ? srcNote("overview")
          : modules.length
            ? '<div class="pn-grid">' + modules.map(function (m) {
                return '<div class="card"><div class="pn-toggle-row">' +
                  "<strong>" + esc(m.name || m.key || "Module") + "</strong>" +
                  badge(m.enabled === true ? "On"
                    : m.enabled === false ? "Off" : "Not reported",
                    m.enabled === true) + "</div></div>";
              }).join("") + "</div>"
            : emptyHTML("The bot did not report any module states."));

      host.innerHTML = '<h3 class="pn-section-title">' +
        "Security Operations Center</h3>" +
        '<p class="pn-muted" style="margin-bottom:12px">Real recorded ' +
        "events and health for this server, read just now" +
        (d.generated_at ? " (" + esc(fmtDate(d.generated_at)) + ")" : "") +
        ". No score, no sample events.</p>" +
        health + incidentHTML + permHTML + dashHTML + moduleHTML;

      // Raw incident ids (number or string) by their rendered key, so
      // the transition sends the id exactly as the bot issued it.
      var rawIds = {};
      if (incidentResult && isObj(incidentResult.data) &&
          Array.isArray(incidentResult.data.incidents)) {
        incidentResult.data.incidents.forEach(function (e) {
          if (isObj(e)) rawIds[String(incidentIdOf(e))] = incidentIdOf(e);
        });
      }
      host.querySelectorAll("[data-incident-transition]").forEach(
        function (btn) {
          btn.addEventListener("click", function () {
            var key = btn.getAttribute("data-incident-transition");
            var nextStatus = btn.getAttribute("data-next-status");
            var label = btn.textContent;
            var card = btn.closest(".soc-incident");
            var errEl = card
              ? card.querySelector(".soc-incident-error") : null;
            if (errEl) errEl.textContent = "";
            btn.disabled = true;
            btn.textContent = "Working…";
            // No actor_id/guild_id from the browser: the proxy
            // injects both from the session + selected guild. No
            // optimistic update — the status only changes when the
            // bot confirms and the list is re-read fresh.
            apiPost("/api/security/incidents/transition", {
              incident_id: rawIds[key] !== undefined ? rawIds[key] : key,
              status: nextStatus
            }).then(function (data) {
              toast((data && data.message) ||
                "Incident marked " + nextStatus + ".");
              delete socCache[guildId];
              if (stillOn("security") &&
                  selectedGuildId() === guildId) {
                loadSecurityOps(page);
              }
            }).catch(function (err) {
              btn.disabled = false;
              btn.textContent = label;
              var msg = "Not updated: " +
                ((err && err.message) ||
                  "the bot rejected the transition.");
              if (errEl) errEl.textContent = msg;
              toast(msg, true);
            });
          });
        });
      host.querySelectorAll("[data-soc-page]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          loadSecurityOps(Number(btn.getAttribute("data-soc-page")) || 1);
        });
      });
    }).catch(function (err) {
      if (err && err.stale) return;
      var host = $("socSection");
      if (!host || !stillOn("security") ||
          selectedGuildId() !== guildId) return;
      host.innerHTML = '<h3 class="pn-section-title">' +
        "Security Operations Center</h3>" +
        emptyHTML("Security operations data could not be loaded. " +
          ((err && err.message) || ""), "security");
      bindRetry(host);
    });
  }

  function renderAutomod(content) {
    return getConfig(true).then(function (cfg) {
      if (!stillOn("automod")) return;
      var am = isObj(cfg.automod) ? cfg.automod : {};
      var punishments = isObj(am.punishments) ? am.punishments : {};
      var order = Array.isArray(am.punishment_order) && am.punishment_order.length
        ? am.punishment_order : ["invite", "badword", "link", "mention_spam", "caps"];
      var punishmentOptions = ["delete", "warn", "timeout", "kick", "ban"];
      var labels = { invite: "Discord invite", badword: "Bad word", link: "Link",
                     mention_spam: "Mention spam", caps: "Caps spam" };
      var punishmentRows = order.map(function (name, i) {
        return '<div class="pn-row"><span style="flex:1 1 auto"><strong>' + (i + 1) +
          ". " + esc(labels[name] || name) + '</strong></span>' +
          '<select class="pn-input" id="amPunish-' + esc(name) + '" style="width:auto">' +
          punishmentOptions.map(function (pun) {
            return '<option value="' + pun + '"' +
              ((punishments[name] || "delete") === pun ? " selected" : "") + ">" +
              pun.charAt(0).toUpperCase() + pun.slice(1) + "</option>";
          }).join("") + "</select></div>";
      }).join("");
      content.innerHTML = '<div class="pn-grid">' +
        toggleCard("Automod", "Master switch for automatic moderation.", "amEnabled", am.enabled) +
        toggleCard("Anti-link", "Block links posted by members.", "amAntilink", am.antilink) +
        toggleCard("Anti-invite", "Block Discord invite links.", "amAntiinvite", am.antiinvite) +
        toggleCard("Caps filter", "Shouting in all caps gets removed.", "amCaps", am.caps) +
        toggleCard("Mention spam", "Mass mentions are blocked.", "amMentions", am.mentions) +
        toggleCard("Scam protection", "Known scam links and fake giveaways are blocked.", "amScam", am.scam) +
        "</div>" +
        '<div class="card" style="margin-top:14px"><h3>Punishment order</h3>' +
        '<p class="pn-muted">Filters compose: when several filters hit one message, ' +
        "only ONE punishment is applied — the most severe one " +
        "(ban &gt; kick &gt; timeout &gt; warn &gt; delete). " +
        "Ties break by the filter priority below. Image Block and the scam " +
        "filter run before automod, in that order.</p>" +
        punishmentRows + "</div>" +
        '<div class="card" style="margin-top:14px"><div class="pn-field">' +
        '<label for="amBadwords">Bad words (one per line)</label>' +
        '<textarea class="pn-input" id="amBadwords" rows="6" placeholder="One bad word per line">' +
        esc((Array.isArray(am.badwords) ? am.badwords : []).join("\n")) + "</textarea></div>" +
        '<button type="button" class="btn btn-primary" id="amSave">Save automod settings</button></div>';
      $("amSave").addEventListener("click", function () {
        var punishmentsBody = {};
        order.forEach(function (name) {
          var el = $("amPunish-" + name);
          if (el) punishmentsBody[name] = el.value;
        });
        var body = {
          enabled: $("amEnabled").checked,
          antilink: $("amAntilink").checked,
          antiinvite: $("amAntiinvite").checked,
          caps: $("amCaps").checked, mentions: $("amMentions").checked,
          scam: $("amScam").checked,
          punishments: punishmentsBody,
          badwords: $("amBadwords").value.split("\n").map(function (w) { return w.trim(); }).filter(Boolean)
        };
        postToast("/api/config/automod", body, "Automod settings saved.")
          .then(function () { if (state.config) state.config.automod = body; })
          .catch(function () {});
      });
    });
  }

  // Generic real-data module: stat cards for numeric fields, a table for the
  // main list, and tables for any extra lists the API returns.
  function genericModule(moduleId, path, listKeys, emptyMessage, searchable) {
    return function (content) {
      return apiGet(path).then(function (d) {
        if (!stillOn(moduleId)) return;
        var rows = pickArray(d, listKeys);
        var html = numericCards(d, []);
        if (searchable && rows.length) {
          html += '<div style="margin:12px 0"><input class="pn-input" id="genSearch" type="search" placeholder="Search..."></div>';
        }
        html += '<div id="genTable">' +
          (rows.length ? tableHTML(rows) : emptyHTML(emptyMessage, moduleId)) + "</div>";
        if (isObj(d)) {
          Object.keys(d).forEach(function (k) {
            if (listKeys.indexOf(k) !== -1 || !Array.isArray(d[k]) || !d[k].length) return;
            if (d[k] === rows) return;
            html += '<h3 class="pn-section-title">' + esc(k.replace(/_/g, " ")) + "</h3>" + tableHTML(d[k]);
          });
          var textCards = "";
          Object.keys(d).forEach(function (k) {
            if (typeof d[k] === "string" && d[k]) {
              textCards += '<div class="card"><strong>' + esc(k.replace(/_/g, " ")) +
                '</strong><p class="pn-muted">' + esc(d[k]) + "</p></div>";
            }
          });
          if (textCards) html += '<div class="pn-grid" style="margin-top:14px">' + textCards + "</div>";
        }
        content.innerHTML = html;
        bindRetry(content);
        var search = $("genSearch");
        if (search) search.addEventListener("input", function () {
          var q = search.value.toLowerCase();
          var filtered = rows.filter(function (r) {
            return JSON.stringify(r).toLowerCase().indexOf(q) !== -1;
          });
          $("genTable").innerHTML = filtered.length
            ? tableHTML(filtered) : emptyHTML("Nothing matches your search.");
        });
      });
    };
  }

  function renderBackups(content) {
    content.innerHTML =
      '<div class="pn-grid">' +
      '<div class="card"><h3>Server backup</h3>' +
      '<p class="pn-muted">Server structure backups are created inside Discord with the ' +
      "<code>!serverbackup</code> command, and restored with <code>!serverrestore</code>. " +
      "Database backups use <code>!backupdb</code>. These stay in Discord so only the server " +
      "owner can run them.</p></div>" +
      '<div class="card"><h3>Refresh panels</h3>' +
      '<p class="pn-muted">Re-run setup to refresh every plan panel and plan message in place. ' +
      "Existing messages are edited, never deleted.</p>" +
      '<p style="margin-top:12px"><button type="button" class="btn btn-primary" id="backupSetup">Run setup all</button></p></div>' +
      "</div>" +

      (state.user && state.user.is_owner ? '<h3 class="pn-section-title">Member Backup</h3>' : "") +
      '<div class="card">' +
      '<p class="pn-muted">Members who verified through the dashboard are stored by the bot. ' +
      "If a server is ever lost, restore adds those verified members to a target server " +
      "the bot is already in. This section is visible to the bot owner only.</p>" +
      '<div class="stat-grid" style="margin:14px 0" id="memberBackupStats">' +
      statCard("Stored verified members", "Loading...") + "</div>" +
      '<div class="pn-field"><label for="memberRestoreGuild">Target server</label>' +
      '<select class="pn-input" id="memberRestoreGuild"><option value="">Loading servers...</option></select></div>' +
      '<p><button type="button" class="btn btn-primary" id="memberRestoreBtn">Restore members</button></p>' +
      '<div id="memberRestoreResult" style="margin-top:12px"></div></div>';
    var isBotOwner = !!(state.user && state.user.is_owner);
    if (!isBotOwner) {
      var mb = $("memberRestoreBtn");
      if (mb && mb.closest(".card")) mb.closest(".card").style.display = "none";
    }
    $("backupSetup").addEventListener("click", function () {
      if (!window.confirm("Run setup all? Every panel will be refreshed.")) return;
      postToast("/api/setup", {}, "Setup complete. Panels refreshed.").catch(function () {});
    });

    // Owner-only member backup via /api/members; the server checks the
    // Discord session is the bot owner. No token in the browser.
    function membersFetch(path, options) {
      var opts = options || {};
      opts.headers = Object.assign({ "Content-Type": "application/json" }, opts.headers || {});
      if (opts.body && typeof opts.body !== "string") opts.body = JSON.stringify(opts.body);
      return fetch(path, opts).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (!res.ok) throw new Error(((data && data.error) || ("Request failed (HTTP " + res.status + ").")) + errorRef(data));
          return data;
        });
      });
    }
    if (isBotOwner) membersFetch("/api/members?action=count").then(function (data) {
      var el = $("memberBackupStats");
      if (!el) return;
      var count = data.count !== undefined ? data.count
        : (data.stored !== undefined ? data.stored : data.total);
      el.innerHTML = statCard("Stored verified members", fmtNum(count));
    }).catch(function (err) {
      var el = $("memberBackupStats");
      if (el) el.innerHTML = statCard("Stored verified members", "Unavailable");
      toast(err.message, true);
    });
    if (isBotOwner) membersFetch("/api/members?action=guilds").then(function (data) {
      var select = $("memberRestoreGuild");
      if (!select) return;
      var rows = pickArray(data, ["guilds"]);
      select.innerHTML = rows.length
        ? rows.map(function (g) {
            return '<option value="' + esc(g.id) + '">' + esc(g.name || g.id) +
              (g.member_count !== undefined ? " (" + esc(fmtNum(g.member_count)) + " members)" : "") + "</option>";
          }).join("")
        : '<option value="">No servers returned by the bot</option>';
    }).catch(function (err) {
      var select = $("memberRestoreGuild");
      if (select) select.innerHTML = '<option value="">Could not load servers</option>';
      toast(err.message, true);
    });
    $("memberRestoreBtn").addEventListener("click", function () {
      var guildId = $("memberRestoreGuild").value;
      if (!guildId) { toast("Choose a target server first.", true); return; }
      if (!window.confirm("Restore stored verified members into the selected server?")) return;
      var btn = $("memberRestoreBtn");
      btn.disabled = true;
      btn.textContent = "Restoring...";
      membersFetch("/api/members", {
        method: "POST",
        body: { action: "restore", guild_id: guildId }
      }).then(function (data) {
        var result = $("memberRestoreResult");
        var lines = [];
        if (data.message) lines.push(esc(data.message));
        ["restored", "added", "skipped", "failed", "total"].forEach(function (k) {
          if (data[k] !== undefined) lines.push(k + ": " + esc(fmtNum(data[k])));
        });
        if (result) {
          result.innerHTML = '<div class="pn-embed-preview">' +
            (lines.length ? lines.join("<br>") : "Restore request completed.") + "</div>";
        }
        toast(data.message || "Member restore completed.");
      }).catch(function (err) {
        toast(err.message, true);
      }).then(function () {
        btn.disabled = false;
        btn.textContent = "Restore members";
      });
    });
    // Console backups payload: { config, live: { server_backup,
    // console_snapshot_exists, console_snapshot_size_bytes, database } }.
    var section = document.createElement("div");
    section.innerHTML = '<h3 class="pn-section-title">Stored backups</h3>' + skeletonHTML(2);
    content.appendChild(section);
    apiGet(consolePath("backups")).then(function (data) {
      if (!stillOn("backups") || !section.isConnected) return;
      data = isObj(data) ? data : {};
      var cfg = sectionConfig(data, "backups");
      var live = isObj(data.live) ? data.live : {};
      var sb = isObj(live.server_backup) ? live.server_backup : {};
      var db = isObj(live.database) ? live.database : {};
      var last = isObj(cfg.last_backup) ? cfg.last_backup : null;
      var cards = '<div class="stat-grid" style="margin-bottom:14px">' +
        statCard("Console snapshot", live.console_snapshot_exists
          ? fmtNum(live.console_snapshot_size_bytes) + " bytes" : "None yet") +
        statCard("Last snapshot", last && last.at ? fmtDate(last.at) : "—") +
        statCard("Legacy server backup", sb.exists
          ? (sb.guild_name || "Stored") +
            (sb.matches_this_guild ? " (this server)" : " (another server)")
          : "None") +
        statCard("Bot database", db.exists
          ? fmtNum(db.size_bytes) + " bytes" : "Not reported") +
        "</div>";
      section.innerHTML = '<h3 class="pn-section-title">Stored backups</h3>' +
        (data.enforcement_note
          ? '<p class="pn-muted" style="margin-bottom:12px">' + esc(data.enforcement_note) + "</p>" : "") +
        cards +
        '<div class="card" style="margin-bottom:14px"><h3>Create snapshot</h3>' +
        '<p class="pn-muted">Stores this server\'s role and channel structure on the bot. Messages are not included.</p>' +
        '<p style="margin-top:12px"><button type="button" class="btn btn-primary" id="backupCreate">Create backup snapshot</button></p></div>' +
        '<div class="card"><h3>Backup settings</h3><div id="backupForm">' +
        settingsFormHTML([
          { key: "enabled", label: "Backups enabled", type: "toggle" },
          { key: "schedule", label: "Schedule", type: "select",
            options: [["manual", "Manual"], ["daily", "Daily"], ["weekly", "Weekly"]],
            help: "Stored config only — no scheduler runs this yet." },
          { key: "retention", label: "Retention (days)", type: "number", placeholder: "7" },
          { key: "include_roles", label: "Include roles", type: "toggle" },
          { key: "include_channels", label: "Include channels", type: "toggle" }
        ], cfg) + "</div></div>";
      attachSaveBar(section, function (values) {
        var retention = Number(values.retention);
        if (!isFinite(retention) || retention < 1 || retention > 90) {
          toast("Retention must be between 1 and 90 days.", true);
          return Promise.reject(new Error("invalid retention"));
        }
        values.retention = Math.round(retention);
        return postToast(consolePath("backups"), values, "Backup settings saved.");
      });
      $("backupCreate").addEventListener("click", function () {
        var btn = $("backupCreate");
        btn.disabled = true;
        postToast(consolePath("backups"), { action: "create" },
          "Backup snapshot created.")
          .then(function () { if (stillOn("backups")) navigate("backups"); })
          .catch(function () { btn.disabled = false; });
      });
    }).catch(function (err) {
      if (err && err.stale) return;
      if (!stillOn("backups") || !section.isConnected) return;
      section.innerHTML = '<h3 class="pn-section-title">Stored backups</h3>' +
        emptyHTML("Could not load stored backups. " + (err.message || "") +
          " Server backups still work from Discord with !serverbackup.", "backups");
      bindRetry(section);
    });
    return Promise.resolve();
  }

  function renderAI(content) {
    return apiGet("/api/automations").then(function (d) {
      if (!stillOn("ai")) return;
      var rows = pickArray(d, ["automations", "faq", "faqs", "items"]);
      var faq = rows.filter(function (r) {
        return /faq|question|ask|answer/i.test(JSON.stringify(r));
      });
      var shown = faq.length ? faq : rows;
      content.innerHTML =
        '<div class="card" style="margin-bottom:14px"><h3>AI / FAQ replies</h3>' +
        '<p class="pn-muted">These are the automatic FAQ replies the bot currently knows, ' +
        "loaded live from its automations. Members can ask with <code>!ask</code> and " +
        "<code>!faq</code> in Discord. To change an answer, update the matching automation " +
        "in Discord; this page always shows what the bot actually has.</p></div>" +
        (shown.length ? tableHTML(shown) : emptyHTML("No FAQ automations found on the bot yet.", "ai"));
      bindRetry(content);
    });
  }

  function renderSettings(content) {
    return Promise.all([
      getConfig(true),
      apiGet("/api/plans").catch(function () { return null; })
    ]).then(function (results) {
      var cfg = results[0];
      if (!stillOn("settings")) return;
      var fetched = pickArray(results[1], ["plans"]);
      var plans = (fetched.length && fetched[0].channel_key) ? fetched : (cfg.plans || []);
      content.innerHTML =
        '<h3 class="pn-section-title" style="margin-top:0">Plans editor</h3>' +
        (plans.length ? '<div class="pn-grid">' + plans.map(function (plan, i) {
          return '<div class="card" data-plan-index="' + i + '"><strong>' + esc(plan.channel_key) + "</strong>" +
            '<div class="pn-field" style="margin-top:10px"><label>Title</label>' +
            '<input class="pn-input pn-plan-title" value="' + esc(plan.title || "") + '"></div>' +
            '<div class="pn-field"><label>Description</label>' +
            '<textarea class="pn-input pn-plan-desc" rows="5">' + esc(plan.description || "") + "</textarea></div>" +
            '<div class="pn-field"><label>Price</label>' +
            '<input class="pn-input pn-plan-price" value="' + esc(plan.price || "") + '"></div>' +
            '<button type="button" class="btn btn-primary" data-plan-save="' + i + '">Save plan</button></div>';
        }).join("") + "</div>" : emptyHTML("No plans returned by the bot.", "settings")) +

        '<h3 class="pn-section-title">Announcement</h3><div class="card">' +
        '<div class="pn-field"><label for="annChannel">Channel</label>' +
        '<select class="pn-input" id="annChannel">' +
        '<option value="announcements">announcements</option>' +
        '<option value="updates">updates</option></select></div>' +
        '<div class="pn-field"><label for="annTitle">Title</label>' +
        '<input class="pn-input" id="annTitle" placeholder="Announcement title"></div>' +
        '<div class="pn-field"><label for="annMessage">Message</label>' +
        '<textarea class="pn-input" id="annMessage" rows="4" placeholder="Announcement message"></textarea></div>' +
        '<button type="button" class="btn btn-primary" id="annSend">Send announcement</button></div>' +

        '<h3 class="pn-section-title">Panel editor</h3><div class="card">' +
        '<div class="pn-field"><label for="panelChannel">Channel</label>' +
        '<select class="pn-input" id="panelChannel">' + channelOptions(cfg) + "</select></div>" +
        '<div class="pn-field"><label for="panelTitle">Panel title</label>' +
        '<input class="pn-input" id="panelTitle" placeholder="Panel title"></div>' +
        '<div class="pn-field"><label for="panelDesc">Panel description</label>' +
        '<textarea class="pn-input" id="panelDesc" rows="4" placeholder="Panel description"></textarea></div>' +
        '<button type="button" class="btn btn-primary" id="panelSave">Save panel</button></div>' +

        '<h3 class="pn-section-title">Setup</h3><div class="card">' +
        '<p class="pn-muted">Refresh every panel and plan. Existing messages are edited in place, never deleted.</p>' +
        '<p style="margin-top:12px"><button type="button" class="btn btn-primary" id="settingsSetup">Setup all</button></p></div>';

      bindRetry(content);
      content.querySelectorAll("[data-plan-save]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var card = btn.closest("[data-plan-index]");
          var plan = plans[Number(btn.getAttribute("data-plan-save"))];
          postToast("/api/plans", {
            key: plan.channel_key,
            title: card.querySelector(".pn-plan-title").value,
            description: card.querySelector(".pn-plan-desc").value,
            price: card.querySelector(".pn-plan-price").value
          }, "Plan " + plan.channel_key + " saved and its panel refreshed.").catch(function () {});
        });
      });
      $("annSend").addEventListener("click", function () {
        if (!$("annTitle").value.trim() && !$("annMessage").value.trim()) {
          toast("Add a title or a message before sending.", true); return;
        }
        postToast("/api/announce", {
          channel: $("annChannel").value,
          title: $("annTitle").value.trim(),
          message: $("annMessage").value.trim()
        }, "Announcement sent.").catch(function () {});
      });
      $("panelSave").addEventListener("click", function () {
        if (!$("panelChannel").value) { toast("Select a channel first.", true); return; }
        postToast("/api/panel", {
          channel_id: $("panelChannel").value,
          title: $("panelTitle").value.trim(),
          description: $("panelDesc").value.trim()
        }, "Panel saved.").catch(function () {});
      });
      $("settingsSetup").addEventListener("click", function () {
        if (!window.confirm("Run setup all? Every panel will be refreshed.")) return;
        postToast("/api/setup", {}, "Setup complete. Panels refreshed.").catch(function () {});
      });
    });
  }


  // ------------------------------------------- new console sections
  // Backend contract (bot.py):
  //   GET  /api/console/{section}  -> current settings/state JSON
  //   POST /api/console/{section}  -> save settings / run an action
  // Sections: panic, antibetray, imageblock, warden, containers,
  // voicehubs, serverlog, backups. Same console proxy
  // as every other console call (apiGet/apiPost). Until the backend answers,
  // each module shows an honest "Not connected yet" state — never a fake
  // success and never a dead button.
  function consolePath(section) { return "/api/console/" + section; }
  function notConnectedHTML(section, title, err, moduleId) {
    return '<div class="module-head"><div><h3>' + esc(title) + "</h3></div></div>" +
      '<div class="not-connected"><span class="nc-icon">' + icon("plug") + "</span>" +
      "<h3>Not connected yet</h3>" +
      "<p>The bot backend for this module (<code>GET " + esc(consolePath(section)) + "</code>) " +
      "did not respond, so there is nothing real to show or save yet. " +
      "Once the bot serves this section, settings will load here automatically.</p>" +
      (err ? '<p class="pn-muted">' + esc(err) + "</p>" : "") +
      '<p style="margin-top:18px"><button type="button" class="btn btn-primary" data-retry="' +
      esc(moduleId) + '">Retry connection</button></p></div>';
  }
  function moduleHeadHTML(title, desc, extra) {
    return '<div class="module-head"><div><h3>' + esc(title) + "</h3><p>" + esc(desc) +
      "</p></div>" + (extra || "") + "</div>";
  }
  // Loads a console section; draw(content, data, save) renders it.
  // save(body, successMsg) POSTs back to the same section and toasts the
  // backend's own message. Failures surface as errors, never fake success.
  function segTabsHTML(id, tabs, active) {
    return '<div class="seg-tabs" id="' + esc(id) + '" role="tablist">' + tabs.map(function (t) {
      return '<button type="button" role="tab" data-seg-tab="' + esc(t[0]) + '"' +
        (t[0] === active ? ' class="active" aria-selected="true"' : ' aria-selected="false"') + ">" + esc(t[1]) + "</button>";
    }).join("") + "</div>";
  }
  function bindSegTabs(root, id, onPick) {
    var wrap = root.querySelector("#" + id); if (!wrap) return;
    wrap.querySelectorAll("[data-seg-tab]").forEach(function (b) {
      b.addEventListener("click", function () {
        wrap.querySelectorAll("[data-seg-tab]").forEach(function (x) { x.classList.remove("active"); x.setAttribute("aria-selected","false"); });
        b.classList.add("active"); b.setAttribute("aria-selected","true");
        onPick(b.getAttribute("data-seg-tab"));
      });
    });
  }
  function consoleModule(moduleId, section, title, desc, draw) {
    return function (content) {
      return apiGet(consolePath(section)).then(function (data) {
        if (!stillOn(moduleId)) return;
        data = isObj(data) ? data : {};
        function save(body, successMsg) {
          return postToast(consolePath(section), body, successMsg || (title + " saved."));
        }
        draw(content, data, save);
      }).catch(function (err) {
        if (err && err.stale) return;
        if (!stillOn(moduleId)) return;
        if (err && (err.status === 401 || err.status === 403)) {
          content.innerHTML = moduleHeadHTML(title, desc) +
            emptyHTML(err.message, moduleId);
        } else {
          content.innerHTML = notConnectedHTML(section, title, err.message, moduleId);
        }
        bindRetry(content);
      });
    };
  }
  function sectionConfig(data, section) {
    if (isObj(data.config)) return data.config;
    if (isObj(data.settings)) return data.settings;
    if (section && isObj(data[section])) return data[section];
    return data;
  }
  // Schema-driven settings form with an unsaved-changes save bar.
  // fields: [{key,label,type:toggle|text|number|textarea|select|segmented,
  //           options:[[value,label]], help, placeholder}]
  function settingsFormHTML(fields, cfg) {
    return fields.map(function (f) {
      var v = cfg[f.key];
      if (f.type === "toggle") {
        return '<div class="pn-toggle-row"><span><strong>' + esc(f.label) + "</strong>" +
          (f.help ? '<br><span class="pn-muted">' + esc(f.help) + "</span>" : "") + "</span>" +
          switchHTML('data-cfg-field="' + esc(f.key) + '" data-cfg-type="toggle"', !!v, f.label) + "</div>";
      }
      if (f.type === "segmented") {
        var segOptions = f.options || [];
        var segValue = segOptions.some(function (o) { return String(o[0]) === String(v); })
          ? String(v) : (segOptions.length ? String(segOptions[0][0]) : "");
        return '<div class="pn-field"><label>' + esc(f.label) + '</label>' +
          '<div class="segmented" data-cfg-field="' + esc(f.key) + '" data-cfg-type="segmented" role="group" aria-label="' + esc(f.label) + '">' +
          segOptions.map(function (o) {
            return '<button type="button" data-seg-value="' + esc(o[0]) + '"' +
              (segValue === String(o[0]) ? ' class="active"' : "") + ">" + esc(o[1]) + "</button>";
          }).join("") + "</div>" +
          (f.help ? '<p class="pn-muted">' + esc(f.help) + "</p>" : "") + "</div>";
      }
      if (f.type === "select") {
        var selOptions = f.options || [];
        var selValue = selOptions.some(function (o) { return String(o[0]) === String(v); })
          ? String(v) : (selOptions.length ? String(selOptions[0][0]) : "");
        return '<div class="pn-field"><label for="cfg-' + esc(f.key) + '">' + esc(f.label) + "</label>" +
          '<select class="pn-input" id="cfg-' + esc(f.key) + '" data-cfg-field="' + esc(f.key) + '" data-cfg-type="select">' +
          selOptions.map(function (o) {
            return '<option value="' + esc(o[0]) + '"' + (selValue === String(o[0]) ? " selected" : "") +
              ">" + esc(o[1]) + "</option>";
          }).join("") + "</select>" +
          (f.help ? '<p class="pn-muted">' + esc(f.help) + "</p>" : "") + "</div>";
      }
      if (f.type === "textarea") {
        return '<div class="pn-field"><label for="cfg-' + esc(f.key) + '">' + esc(f.label) + "</label>" +
          '<textarea class="pn-input" id="cfg-' + esc(f.key) + '" rows="3" data-cfg-field="' + esc(f.key) +
          '" data-cfg-type="textarea" placeholder="' + esc(f.placeholder || "") + '">' +
          esc(v === null || v === undefined ? "" : v) + "</textarea>" +
          (f.help ? '<p class="pn-muted">' + esc(f.help) + "</p>" : "") + "</div>";
      }
      return '<div class="pn-field"><label for="cfg-' + esc(f.key) + '">' + esc(f.label) + "</label>" +
        '<input class="pn-input" id="cfg-' + esc(f.key) + '" type="' + (f.type === "number" ? "number" : "text") +
        '" data-cfg-field="' + esc(f.key) + '" data-cfg-type="' + esc(f.type || "text") +
        '" placeholder="' + esc(f.placeholder || "") + '" value="' +
        esc(v === null || v === undefined ? "" : v) + '">' +
        (f.help ? '<p class="pn-muted">' + esc(f.help) + "</p>" : "") + "</div>";
    }).join("");
  }
  function collectSettings(root) {
    var out = {};
    root.querySelectorAll("[data-cfg-field]").forEach(function (el) {
      var key = el.getAttribute("data-cfg-field"), type = el.getAttribute("data-cfg-type");
      if (type === "toggle") out[key] = !!el.checked;
      else if (type === "segmented") {
        var active = el.querySelector("button.active");
        out[key] = active ? active.getAttribute("data-seg-value") : "";
      } else if (type === "number") {
        out[key] = el.value === "" ? null : Number(el.value);
      } else out[key] = el.value.trim ? el.value.trim() : el.value;
    });
    return out;
  }
  // Wires dirty-tracking + sticky save bar for a settings form inside root.
  // onSave(values) must return a promise; the bar hides only on success.
  function attachSaveBar(root, onSave) {
    var bar = document.createElement("div");
    bar.className = "save-bar";
    bar.hidden = true;
    bar.innerHTML = "<span>You have unsaved changes</span>" +
      '<button type="button" class="btn btn-ghost" data-save-discard>Discard</button>' +
      '<button type="button" class="btn btn-primary" data-save-apply>Save changes</button>';
    root.appendChild(bar);
    var initial = JSON.stringify(collectSettings(root));
    function refresh() {
      bar.hidden = JSON.stringify(collectSettings(root)) === initial;
    }
    root.addEventListener("input", refresh);
    root.addEventListener("change", refresh);
    root.querySelectorAll("[data-cfg-type='segmented']").forEach(function (seg) {
      seg.querySelectorAll("button").forEach(function (btn) {
        btn.addEventListener("click", function () {
          seg.querySelectorAll("button").forEach(function (b) { b.classList.remove("active"); });
          btn.classList.add("active");
          refresh();
        });
      });
    });
    bar.querySelector("[data-save-discard]").addEventListener("click", function () {
      // Re-render from the backend so discarded values are the real ones.
      navigate(state.currentModule);
    });
    bar.querySelector("[data-save-apply]").addEventListener("click", function () {
      var btn = bar.querySelector("[data-save-apply]");
      btn.disabled = true; btn.textContent = "Saving...";
      Promise.resolve(onSave(collectSettings(root))).then(function () {
        initial = JSON.stringify(collectSettings(root));
        refresh();
      }).catch(function () { /* error already toasted; bar stays */ })
        .then(function () { btn.disabled = false; btn.textContent = "Save changes"; });
    });
    return { refresh: refresh };
  }
  function listSectionHTML(title, rows, emptyMsg) {
    return '<h3 class="pn-section-title">' + esc(title) + "</h3>" +
      (rows && rows.length ? tableHTML(rows) : emptyHTML(emptyMsg));
  }

  var renderPanic = consoleModule("panic", "panic", "Panic Mode",
    "One switch that locks the server down when something goes wrong.",
    function (content, data, save) {
      var cfg = sectionConfig(data, "panic");
      var live = isObj(data.live) ? data.live : {};
      var active = live.panic_on === true;
      var stateKnown = live.panic_on === true || live.panic_on === false;
      var channels = Array.isArray(live.lockdown_channels) ? live.lockdown_channels : [];
      var history = Array.isArray(live.history) ? live.history.slice().reverse() : [];
      content.innerHTML =
        moduleHeadHTML("Panic Mode",
          "Owner-only lockdown (server owner + extra owners). Locks chat, " +
          "commands, media, suggestions and counting, and raises verification " +
          "to Highest. Previous permissions are restored on release.",
          stateKnown ? badge(active ? "Panic active" : "Panic off", !active)
                     : badge("State not reported here")) +
        '<div class="card" style="margin-bottom:14px"><h3>' +
        (active ? "Server is locked down"
          : stateKnown ? "Server is running normally"
          : "Lockdown state is not reported for this server") + "</h3>" +
        '<p class="pn-muted">' + (live.is_home_guild
          ? (active ? "Panic mode is active. Lift it when the server is safe again."
                    : "Activating panic mode locks the channels below immediately.")
          : "Real lockdown runs on the home (Petalnodes) server; here only a " +
            "request flag is stored and the bot reports it as not applied.") + "</p>" +
        (channels.length
          ? '<p class="pn-muted">Lockdown channels: ' + channels.map(function (c) {
              return "#" + esc(c.name) + (c.locked ? " (locked)" : "");
            }).join(", ") + "</p>"
          : "") +
        '<p style="margin-top:14px"><button type="button" class="btn ' +
        (active ? "btn-primary" : "btn-danger") +
        ' btn-lg" id="panicToggle">' +
        (active ? "Lift panic mode" : "Activate panic mode") + "</button></p></div>" +
        '<div class="card"><h3>Settings</h3><div id="panicForm">' +
        settingsFormHTML([
          { key: "enabled", label: "Panic module enabled", type: "toggle",
            help: "When off, dashboard lockdown requests are stored but not applied." }
        ], cfg) + "</div></div>" +
        listSectionHTML("History", history.map(function (h) {
          return { action: h.action, applied: h.applied ? "yes" : "no",
                   reason: h.reason || "", at: h.at };
        }), "No panic actions yet.");
      attachSaveBar(content, function (values) { return save(values, "Panic settings saved."); });
      $("panicToggle").addEventListener("click", function () {
        var action = active ? "release" : "lockdown";
        confirmDialog(active ? "Lift panic mode?" : "Activate panic mode?",
          active ? "Chat permissions and verification return to normal."
                 : "This locks chat channels down immediately.",
          active ? "Lift panic" : "Activate panic",
          function () {
            save(Object.assign({ action: action }, collectSettings(content)),
              active ? "Panic mode lifted." : "Panic mode activated.")
              .then(function () { if (stillOn("panic")) navigate("panic"); })
              .catch(function () {});
          }, !active);
      });
    });

  var renderAntibetray = consoleModule("antibetray", "antibetray", "Anti-Betray",
    "Watches trusted staff and bots for destructive actions — betrayal is caught like a raid.",
    function (content, data, save) {
      var cfg = sectionConfig(data, "antibetray");
      var trustedIds = (Array.isArray(cfg.trusted_user_ids) ? cfg.trusted_user_ids : [])
        .map(String);
      var trustedRows = trustedIds.length ? trustedIds.map(function (id) {
        return '<div class="pn-row"><span style="flex:1 1 auto">User ' + esc(id) +
          '</span><button type="button" class="btn btn-danger btn-sm" data-ab-untrust="' +
          esc(id) + '">Remove</button></div>';
      }).join("") : '<p class="pn-muted">No trusted users yet.</p>';
      content.innerHTML =
        moduleHeadHTML("Anti-Betray", "Watches trusted staff and bots for destructive actions — betrayal is caught like a raid.") +
        (data.enforcement_note
          ? '<p class="pn-muted" style="margin-bottom:12px">' + esc(data.enforcement_note) + "</p>" : "") +
        '<div class="card" style="margin-bottom:14px"><h3>Protection</h3><div id="abForm">' +
        settingsFormHTML([
          { key: "enabled", label: "Anti-Betray enabled", type: "toggle" },
          { key: "threshold", label: "Destructive actions before response", type: "number", placeholder: "3" },
          { key: "window_seconds", label: "Time window (seconds)", type: "number", placeholder: "60" },
          { key: "action", label: "Response", type: "segmented",
            options: [["alert_only", "Alert only"], ["warn", "Warn"],
                      ["remove_roles", "Remove roles"], ["kick", "Kick"], ["ban", "Ban"]] },
          { key: "alert_channel_id", label: "Alert channel ID", type: "text", placeholder: "Channel ID for betrayal alerts (optional)" }
        ], cfg) + "</div></div>" +
        '<div class="card"><h3>Trusted whitelist</h3>' +
        '<p class="pn-muted">Whitelisted users are never flagged. Keep this list as small as possible.</p>' +
        trustedRows +
        '<div class="pn-row" style="margin-top:14px"><input class="pn-input" id="abTrustId" inputmode="numeric" placeholder="User ID to trust" style="flex:1 1 220px;width:auto">' +
        '<button type="button" class="btn btn-primary" id="abTrustAdd">Add trusted</button></div></div>';
      attachSaveBar(content, function (values) {
        var threshold = Number(values.threshold);
        var windowSeconds = Number(values.window_seconds);
        if (!isFinite(threshold) || threshold < 1 || threshold > 100) {
          toast("Threshold must be between 1 and 100.", true);
          return Promise.reject(new Error("invalid threshold"));
        }
        if (!isFinite(windowSeconds) || windowSeconds < 5 || windowSeconds > 86400) {
          toast("Time window must be between 5 and 86400 seconds.", true);
          return Promise.reject(new Error("invalid window"));
        }
        values.threshold = Math.round(threshold);
        values.window_seconds = Math.round(windowSeconds);
        if (values.alert_channel_id && !/^\d{5,25}$/.test(values.alert_channel_id)) {
          toast("Alert channel must be a valid channel ID, or empty.", true);
          return Promise.reject(new Error("invalid channel"));
        }
        values.alert_channel_id = values.alert_channel_id || null;
        return save(values, "Anti-Betray settings saved.");
      });
      $("abTrustAdd").addEventListener("click", function () {
        var id = $("abTrustId").value.trim();
        if (!/^\d{5,25}$/.test(id)) { toast("Enter a valid Discord user ID.", true); return; }
        if (trustedIds.indexOf(id) !== -1) { toast("That user is already trusted.", true); return; }
        confirmDialog("Trust this user?", "User " + id + " will be exempt from Anti-Betray checks.",
          "Add trusted", function () {
            save({ trusted_user_ids: trustedIds.concat([id]) }, "Trusted user added.")
              .then(function () { if (stillOn("antibetray")) navigate("antibetray"); })
              .catch(function () {});
          });
      });
      content.querySelectorAll("[data-ab-untrust]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var id = btn.getAttribute("data-ab-untrust");
          confirmDialog("Remove trusted user?",
            "User " + id + " will be watched by Anti-Betray again.",
            "Remove", function () {
              save({ trusted_user_ids: trustedIds.filter(function (x) { return x !== id; }) },
                "Trusted user removed.")
                .then(function () { if (stillOn("antibetray")) navigate("antibetray"); })
                .catch(function () {});
            }, true);
        });
      });
    });

  var renderImageblock = consoleModule("imageblock", "imageblock", "Image Block",
    "Blocks listed image hashes, file names and URLs before members see them.",
    function (content, data, save) {
      var cfg = sectionConfig(data, "imageblock");
      var live = isObj(data.live) ? data.live : {};
      var blocked = Array.isArray(live.recent_blocked) ? live.recent_blocked : [];
      function lines(values) {
        return (Array.isArray(values) ? values : []).join("\n");
      }
      content.innerHTML =
        moduleHeadHTML("Image Block",
          "Every posted attachment is checked against the blocked hash, " +
          "file-name and URL lists. Matches are acted on and logged. " +
          "Staff, the owner and extra owners are exempt.") +
        '<div class="card"><h3>Scanning</h3><div id="ibForm">' +
        settingsFormHTML([
          { key: "enabled", label: "Image Block enabled", type: "toggle" },
          { key: "action", label: "When blocked", type: "segmented",
            options: [["delete", "Delete"], ["alert_only", "Alert only"],
                      ["warn", "Delete + warn"], ["timeout", "Delete + timeout"],
                      ["kick", "Delete + kick"], ["ban", "Delete + ban"]] },
          { key: "alert_channel_id", label: "Alert channel ID", type: "text",
            placeholder: "Optional — defaults to the automod log" }
        ], cfg) +
        '<div class="pn-field"><label for="ibHashes">Blocked image hashes (sha256, one per line)</label>' +
        '<textarea class="pn-input" id="ibHashes" data-cfg-field="blocked_hashes" data-cfg-type="textarea" rows="4" placeholder="64-char hex hash, or an 8+ char prefix">' +
        esc(lines(cfg.blocked_hashes)) + "</textarea></div>" +
        '<div class="pn-field"><label for="ibNames">Blocked file names (one per line)</label>' +
        '<textarea class="pn-input" id="ibNames" data-cfg-field="blocked_names" data-cfg-type="textarea" rows="4" placeholder="scam-giveaway.png">' +
        esc(lines(cfg.blocked_names)) + "</textarea></div>" +
        '<div class="pn-field"><label for="ibUrls">Blocked image URLs / domains (one per line)</label>' +
        '<textarea class="pn-input" id="ibUrls" data-cfg-field="blocked_urls" data-cfg-type="textarea" rows="3" placeholder="evil.example/scam.png">' +
        esc(lines(cfg.blocked_urls)) + "</textarea></div>" +
        '<div class="pn-field"><label for="ibAllow">Allowlisted channel IDs (one per line)</label>' +
        '<textarea class="pn-input" id="ibAllow" data-cfg-field="allowlisted_channel_ids" data-cfg-type="textarea" rows="2" placeholder="Images there are not scanned">' +
        esc(lines(cfg.allowlisted_channel_ids)) + "</textarea></div>" +
        "</div></div>" +
        listSectionHTML("Recently blocked", blocked.map(function (b) {
          return { user: b.user_name || b.user_id, channel: b.channel,
                   file: b.filename || "", matched: b.matched,
                   action: b.action, at: b.created_at };
        }), "No blocked images yet.");
      attachSaveBar(content, function (values) {
        function splitLines(id) {
          return $(id).value.split("\n").map(function (v) { return v.trim(); })
            .filter(Boolean);
        }
        values.blocked_hashes = splitLines("ibHashes");
        values.blocked_names = splitLines("ibNames");
        values.blocked_urls = splitLines("ibUrls");
        values.allowlisted_channel_ids = splitLines("ibAllow");
        if (!values.alert_channel_id) values.alert_channel_id = null;
        return save(values, "Image Block settings saved.");
      });
    });

  var renderWarden = consoleModule("warden", "warden", "Warden",
    "Delegate one moderation capability to a member — no Discord permission needed.",
    function (content, data, save) {
      var cfg = sectionConfig(data, "warden");
      var live = isObj(data.live) ? data.live : {};
      var grants = Array.isArray(live.grants) ? live.grants : [];
      var audit = Array.isArray(live.audit) ? live.audit : [];
      var capabilities = Array.isArray(live.capabilities) && live.capabilities.length
        ? live.capabilities : ["ban", "kick", "timeout", "mute", "warn"];
      var grantRows = grants.length ? grants.map(function (g) {
        return '<div class="pn-row"><span style="flex:1 1 auto"><strong>' +
          esc(g.user_name || g.user_id) + "</strong> — " + esc(g.capability) +
          ' <span class="pn-muted">(' + esc(g.used_last_hour || 0) + "/" +
          esc(g.rate_per_hour) + " used this hour" +
          (g.in_guild ? "" : ", not in server") + ")</span></span>" +
          '<button type="button" class="btn btn-danger btn-sm" data-warden-revoke="' +
          esc(g.id) + '">Revoke</button></div>';
      }).join("") : '<p class="pn-muted">No Warden grants yet.</p>';
      content.innerHTML =
        moduleHeadHTML("Warden",
          "Owner-only module (server owner + extra owners). A grant lets one " +
          "member use exactly one moderation capability — ban, kick, timeout, " +
          "mute or warn — without the Discord permission, rate-capped per " +
          "hour. Every use is audit-logged below.",
          badge(cfg.enabled ? "Warden on" : "Warden off", !!cfg.enabled)) +
        '<div class="card" style="margin-bottom:14px"><div id="wardenForm">' +
        settingsFormHTML([
          { key: "enabled", label: "Warden enabled", type: "toggle",
            help: "Turning this off suspends every grant without deleting it." }
        ], cfg) + "</div></div>" +
        '<div class="card" style="margin-bottom:14px"><h3>Grants</h3>' +
        grantRows +
        '<div class="pn-row" style="margin-top:12px;flex-wrap:wrap">' +
        '<input class="pn-input" id="wardenUserId" inputmode="numeric" ' +
        'placeholder="Member user ID" style="flex:1 1 180px;width:auto">' +
        '<select class="pn-input" id="wardenCapability" style="width:auto">' +
        capabilities.map(function (cap) {
          return '<option value="' + esc(cap) + '">' + esc(cap) + "</option>";
        }).join("") + "</select>" +
        '<input class="pn-input" id="wardenRate" type="number" min="1" max="100" ' +
        'value="5" title="Max uses per hour" style="width:90px">' +
        '<button type="button" class="btn btn-primary" id="wardenGrant">Grant</button>' +
        "</div>" +
        '<p class="pn-muted">Rate cap is per hour. Warden members cannot act on ' +
        "the owner, extra owners, or staff-permission holders.</p></div>" +
        listSectionHTML("Audit trail", audit.map(function (a) {
          return { actor: a.actor_id, target: a.target_id,
                   capability: a.capability, result: a.result,
                   reason: a.reason || "", at: a.created_at };
        }), "No Warden actions yet.");
      attachSaveBar(content, function (values) { return save(values, "Warden settings saved."); });
      $("wardenGrant").addEventListener("click", function () {
        var id = $("wardenUserId").value.trim();
        if (!/^\d{5,25}$/.test(id)) { toast("Enter a valid Discord user ID.", true); return; }
        var capability = $("wardenCapability").value;
        var rate = Math.max(1, Math.min(100, Number($("wardenRate").value) || 5));
        confirmDialog("Grant Warden " + capability + "?",
          "User " + id + " will be able to " + capability + " members without " +
          "the Discord permission, up to " + rate + " times per hour.",
          "Grant", function () {
            save({ action: "grant", user_id: id, capability: capability,
                   rate_per_hour: rate }, "Warden grant given.")
              .then(function () { if (stillOn("warden")) navigate("warden"); })
              .catch(function () {});
          });
      });
      content.querySelectorAll("[data-warden-revoke]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var grantId = btn.getAttribute("data-warden-revoke");
          confirmDialog("Revoke this Warden grant?",
            "The member loses this capability immediately.",
            "Revoke", function () {
              save({ action: "revoke", grant_id: grantId }, "Warden grant revoked.")
                .then(function () { if (stillOn("warden")) navigate("warden"); })
                .catch(function () {});
            }, true);
        });
      });
    });

  var renderVoicehubs = consoleModule("voicehubs", "voicehubs", "Voice Hubs",
    "Join-to-create voice channels that clean themselves up.",
    function (content, data, save) {
      var cfg = sectionConfig(data, "voicehubs");
      var live = isObj(data.live) ? data.live : {};
      var tempChannels = Array.isArray(live.temp_channels) ? live.temp_channels : [];
      var voiceChannels = Array.isArray(live.voice_channels) ? live.voice_channels : [];
      var categories = Array.isArray(live.categories) ? live.categories : [];
      var formCfg = Object.assign({}, cfg);
      if (!formCfg.lobby_channel_id && live.lobby && live.lobby.id) {
        formCfg.lobby_channel_id = live.lobby.id;
      }
      function channelField(key, label, rows, emptyLabel, help) {
        if (rows.length) {
          return { key: key, label: label, type: "select", help: help,
            options: [["", emptyLabel]].concat(rows.map(function (c) {
              return [String(c.id), c.name];
            })) };
        }
        return { key: key, label: label + " (ID)", type: "text", help: help,
          placeholder: "Discord channel ID" };
      }
      content.innerHTML =
        moduleHeadHTML("Voice Hubs", "Join-to-create voice channels that clean themselves up.") +
        (data.enforcement_note
          ? '<p class="pn-muted" style="margin-bottom:12px">' + esc(data.enforcement_note) + "</p>" : "") +
        segTabsHTML("vhTabs",[["hubs","Hub"],["live","Live"]],"hubs") +
        '<div id="vhPanelHubs"><div class="card"><h3>Join-to-create hub</h3><div id="vhForm">' +
        settingsFormHTML([
          { key: "enabled", label: "Voice Hubs enabled", type: "toggle",
            help: "Turning this off stops new temp channels being created." },
          channelField("lobby_channel_id", "Lobby voice channel", voiceChannels,
            "No lobby set",
            "Members join this voice channel to get their own temp channel. Saving a lobby switches the hub on."),
          channelField("category_id", "Category for temp channels", categories,
            "Same category as lobby", ""),
          { key: "name_template", label: "Channel name template", type: "text", placeholder: "{user}'s VC" },
          { key: "default_user_limit", label: "Default user limit (0 = unlimited)", type: "number", placeholder: "0" }
        ], formCfg) + "</div></div></div>" +
        '<div id="vhPanelLive" hidden>' +
        listSectionHTML("Live temp channels", tempChannels.map(function (c) {
          return { channel: c.name, owner: c.owner_name || c.owner_id || "—",
                   members: c.member_count, limit: c.user_limit || "∞",
                   created: c.created_at };
        }), "No active temp voice channels right now.") + "</div>";
      bindSegTabs(content,"vhTabs",function(tab){
        ["Hubs","Live"].forEach(function(n){
          var el=$("vhPanel"+n); if(el) el.hidden=n.toLowerCase()!==tab;
        });
      });
      attachSaveBar(content, function (values) {
        var limit = Number(values.default_user_limit);
        if (!isFinite(limit) || limit < 0 || limit > 99) {
          toast("Default user limit must be between 0 and 99.", true);
          return Promise.reject(new Error("invalid limit"));
        }
        values.default_user_limit = Math.round(limit);
        ["lobby_channel_id", "category_id"].forEach(function (key) {
          if (values[key] && !/^\d{5,25}$/.test(String(values[key]))) {
            values[key] = null;
          } else {
            values[key] = values[key] ? String(values[key]) : null;
          }
        });
        if (!values.name_template) values.name_template = "{user}'s VC";
        return save(values, "Voice Hub settings saved.");
      });
    });

  var renderServerlog = consoleModule("serverlog", "serverlog", "Server Log",
    "Every important server event, written to one channel and listed here.",
    function (content, data, save) {
      var cfg = sectionConfig(data, "serverlog");
      var events = isObj(cfg.events) ? cfg.events : {};
      var live = isObj(data.live) ? data.live : {};
      var logChannels = isObj(live.log_channels) ? live.log_channels : {};
      var channelRows = Object.keys(logChannels).map(function (key) {
        var ch = logChannels[key];
        return { log: key, channel: ch ? "#" + ch.name : "Not set" };
      });
      // Event keys exactly as the bot stores them.
      var eventCats = [
        ["member_join", "Member joined"], ["member_leave", "Member left"],
        ["message_delete", "Message deleted"], ["message_edit", "Message edited"],
        ["ban", "Member banned"], ["kick", "Member kicked"],
        ["timeout", "Member timed out"], ["role_change", "Roles changed"],
        ["channel_change", "Channels changed"], ["voice_state", "Voice activity"]
      ];
      var flat = Object.assign({}, cfg);
      eventCats.forEach(function (e) { flat["event_" + e[0]] = events[e[0]]; });
      content.innerHTML =
        moduleHeadHTML("Server Log", "Every important server event, written to one channel and listed here.") +
        (data.enforcement_note
          ? '<p class="pn-muted" style="margin-bottom:12px">' + esc(data.enforcement_note) + "</p>" : "") +
        '<div class="card"><h3>Logging</h3><div id="slForm">' +
        settingsFormHTML([
          { key: "enabled", label: "Server Log enabled", type: "toggle" },
          { key: "channel_id", label: "Log channel ID", type: "text", placeholder: "Channel ID where logs are posted (optional)" }
        ], flat) + '</div></div><h3 class="pn-section-title">Event categories</h3><div class="log-cat-grid">' +
        eventCats.map(function(e){
          return '<div class="card"><div class="pn-toggle-row"><strong>'+esc(e[1])+"</strong>" +
            switchHTML('data-cfg-field="event_'+esc(e[0])+'" data-cfg-type="toggle"', !!flat["event_"+e[0]], e[1]) +
            "</div></div>";
        }).join("") + "</div>" +
        listSectionHTML("Current log channels", channelRows,
          "The bot did not report any log channels for this server.");
      attachSaveBar(content, function (values) {
        var ev = {};
        Object.keys(values).forEach(function (k) {
          if (k.indexOf("event_") === 0) { ev[k.replace(/^event_/, "")] = values[k]; delete values[k]; }
        });
        values.events = ev;
        if (values.channel_id && !/^\d{5,25}$/.test(values.channel_id)) {
          toast("Log channel must be a valid channel ID, or empty.", true);
          return Promise.reject(new Error("invalid channel"));
        }
        values.channel_id = values.channel_id || null;
        return save(values, "Server Log settings saved.");
      });
    });

  // Containers: Discord Components V2 style message builder. The builder
  // and preview are client-side; save/send go through the console section.
  // If the backend is not up yet the builder still previews and copies,
  // with Save/Send clearly disabled — no fake success.
  function renderContainers(content) {
    return apiGet(consolePath("containers")).then(function (data) {
      if (!stillOn("containers")) return;
      drawContainers(content, isObj(data) ? data : {}, true);
    }).catch(function (err) {
      if (err && err.stale) return;
      if (!stillOn("containers")) return;
      drawContainers(content, {}, false, err.message);
    });
  }
  function drawContainers(content, data, connected, errMsg) {
    var live = isObj(data.live) ? data.live : {};
    var saved = Array.isArray(live.saved) ? live.saved
      : pickArray(data, ["containers", "saved"]);
    var templates = Array.isArray(live.templates) ? live.templates : [];
    var blocks = [{ type: "heading", text: "Welcome to Petalnodes" },
                  { type: "text", text: "Pick a plan below, or open a ticket and we will help you choose." },
                  { type: "button", label: "Open a ticket", style: "pink" }];
    var accent = (sectionConfig(data, "containers").accent_color) || "#E85D8A";
    content.innerHTML =
      moduleHeadHTML("Containers",
        "Channel templates that really create a category + channels, plus " +
        "rich message containers you can save and post.",
        connected ? badge("Connected", true) : badge("Not connected yet", false)) +
      (connected ? "" :
        '<div class="card" style="margin-bottom:14px;border-style:dashed"><strong>Not connected yet.</strong> ' +
        '<span class="pn-muted">The bot backend (<code>GET ' + esc(consolePath("containers")) + "</code>) did not respond" +
        (errMsg ? " (" + esc(errMsg) + ")" : "") +
        ". You can still build, preview and copy the JSON — Save and Send unlock when the backend is live.</span> " +
        '<button type="button" class="btn btn-ghost btn-sm" data-retry="containers">Retry</button></div>') +
      '<div class="card" style="margin-bottom:14px"><h3>Channel templates</h3>' +
      '<p class="pn-muted">Applying a template creates its category and channels ' +
      "for real (existing channels are skipped). One channel per line: " +
      "<code>text:general</code>, <code>voice:lounge</code>, " +
      "<code>text:staff:private</code>.</p>" +
      (templates.length ? templates.map(function (t) {
        var chans = Array.isArray(t.channels) ? t.channels : [];
        return '<div class="pn-row"><span style="flex:1 1 auto"><strong>' +
          esc(t.name) + '</strong> <span class="pn-muted">' +
          esc(chans.map(function (c) { return c.type + ":" + c.name; }).join(", ")) +
          '</span></span>' +
          '<button type="button" class="btn btn-primary btn-sm" data-template-apply="' +
          esc(t.name) + '"' + (connected ? "" : " disabled") + ">Apply</button>" +
          '<button type="button" class="btn btn-danger btn-sm" data-template-delete="' +
          esc(t.name) + '"' + (connected ? "" : " disabled") + ">Delete</button></div>";
      }).join("") : '<p class="pn-muted">No channel templates yet.</p>') +
      '<div class="pn-field" style="margin-top:12px"><label for="tplName">Template name</label>' +
      '<input class="pn-input" id="tplName" placeholder="e.g. support"></div>' +
      '<div class="pn-field"><label for="tplSpec">Channels (one per line)</label>' +
      '<textarea class="pn-input" id="tplSpec" rows="4" ' +
      'placeholder="text:general\nvoice:lounge\ntext:staff:private"></textarea></div>' +
      '<button type="button" class="btn btn-primary" id="tplSave"' +
      (connected ? "" : ' disabled title="Backend not connected yet"') +
      ">Save template</button></div>" +
      '<div class="builder-grid"><div class="card"><h3>Message blocks</h3>' +
      '<div class="pn-field"><label for="contName">Container name</label>' +
      '<input class="pn-input" id="contName" placeholder="e.g. Welcome panel"></div>' +
      '<div class="pn-field"><label for="contAccent">Accent colour</label>' +
      '<input class="pn-input" id="contAccent" type="color" value="' + esc(/^#[0-9a-f]{6}$/i.test(accent) ? accent : "#E85D8A") + '" style="height:48px;padding:6px"></div>' +
      '<div id="contBlocks"></div>' +
      '<div class="pn-row" style="margin-top:6px">' +
      ["heading", "text", "field", "image", "separator", "button"].map(function (t) {
        return '<button type="button" class="btn btn-ghost btn-sm" data-add-block="' + t + '">+ ' +
          t.charAt(0).toUpperCase() + t.slice(1) + "</button>";
      }).join("") + "</div>" +
      '<div class="pn-field" style="margin-top:16px"><label for="contChannel">Send to channel ID</label>' +
      '<input class="pn-input" id="contChannel" placeholder="Channel ID"></div>' +
      '<div class="pn-row"><button type="button" class="btn btn-primary" id="contSave"' +
      (connected ? "" : ' disabled title="Backend not connected yet"') + ">Save container</button>" +
      '<button type="button" class="btn btn-ghost" id="contSend"' +
      (connected ? "" : ' disabled title="Backend not connected yet"') + ">Send to channel</button>" +
      '<button type="button" class="btn btn-ghost" id="contCopy">Copy JSON</button></div></div>' +
      '<div><h3 class="pn-section-title" style="margin-top:0">Live preview</h3>' +
      '<div class="discord-preview" id="contPreview"></div>' +
      '<p class="pn-muted" style="margin-top:8px">Preview note: button blocks are sent as plain [label] text in the embed — Discord does not get a real clickable button from this builder.</p>' +
      (saved.length ? listSectionHTML("Saved message containers", saved.map(function (x) {
        return { name: x.name || "Untitled",
                 blocks: Array.isArray(x.blocks) ? x.blocks.length : 0,
                 saved_at: x.saved_at || "" };
      }), "") : "") +
      "</div></div>";
    bindRetry(content);

    function blockEditor(block, i) {
      var head = '<div class="block-row-head"><strong>' + esc(block.type) + "</strong>" +
        '<button type="button" class="btn btn-ghost btn-sm" data-block-up="' + i + '" aria-label="Move up">Up</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-block-down="' + i + '" aria-label="Move down">Down</button>' +
        '<button type="button" class="btn btn-danger btn-sm" data-block-del="' + i + '">Remove</button></div>';
      var body = "";
      if (block.type === "heading" || block.type === "text") {
        body = '<textarea class="pn-input" rows="2" data-block-text="' + i + '" placeholder="Text">' + esc(block.text || "") + "</textarea>";
      } else if (block.type === "field") {
        body = '<input class="pn-input" data-block-name="' + i + '" placeholder="Field name" value="' + esc(block.name || "") + '" style="margin-bottom:8px">' +
          '<textarea class="pn-input" rows="2" data-block-text="' + i + '" placeholder="Field value">' + esc(block.text || "") + "</textarea>";
      } else if (block.type === "image") {
        body = '<input class="pn-input" data-block-url="' + i + '" placeholder="https:// image URL" value="' + esc(block.url || "") + '">';
      } else if (block.type === "button") {
        body = '<input class="pn-input" data-block-label="' + i + '" placeholder="Button label" value="' + esc(block.label || "") + '" style="margin-bottom:8px">' +
          '<div class="segmented" data-block-style="' + i + '">' +
          [["pink", "Pink"], ["gray", "Gray"]].map(function (o) {
            return '<button type="button" data-seg-value="' + o[0] + '"' +
              ((block.style || "gray") === o[0] ? ' class="active"' : "") + ">" + o[1] + "</button>";
          }).join("") + "</div>";
      } else body = '<p class="pn-muted" style="margin:0">A divider line in the message.</p>';
      return '<div class="block-row">' + head + body + "</div>";
    }
    function drawBlocks() {
      var wrap = $("contBlocks");
      wrap.innerHTML = blocks.length ? blocks.map(blockEditor).join("")
        : emptyHTML("No blocks yet — add a heading or text block to start.");
      wrap.querySelectorAll("[data-block-text]").forEach(function (el) {
        el.addEventListener("input", function () { blocks[Number(el.getAttribute("data-block-text"))].text = el.value; drawPreview(); });
      });
      wrap.querySelectorAll("[data-block-name]").forEach(function (el) {
        el.addEventListener("input", function () { blocks[Number(el.getAttribute("data-block-name"))].name = el.value; drawPreview(); });
      });
      wrap.querySelectorAll("[data-block-url]").forEach(function (el) {
        el.addEventListener("input", function () { blocks[Number(el.getAttribute("data-block-url"))].url = el.value; drawPreview(); });
      });
      wrap.querySelectorAll("[data-block-label]").forEach(function (el) {
        el.addEventListener("input", function () { blocks[Number(el.getAttribute("data-block-label"))].label = el.value; drawPreview(); });
      });
      wrap.querySelectorAll("[data-block-style]").forEach(function (seg) {
        seg.querySelectorAll("button").forEach(function (btn) {
          btn.addEventListener("click", function () {
            blocks[Number(seg.getAttribute("data-block-style"))].style = btn.getAttribute("data-seg-value");
            drawBlocks(); drawPreview();
          });
        });
      });
      wrap.querySelectorAll("[data-block-del]").forEach(function (btn) {
        btn.addEventListener("click", function () { blocks.splice(Number(btn.getAttribute("data-block-del")), 1); drawBlocks(); drawPreview(); });
      });
      wrap.querySelectorAll("[data-block-up]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var i = Number(btn.getAttribute("data-block-up"));
          if (i > 0) { var t = blocks[i - 1]; blocks[i - 1] = blocks[i]; blocks[i] = t; drawBlocks(); drawPreview(); }
        });
      });
      wrap.querySelectorAll("[data-block-down]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var i = Number(btn.getAttribute("data-block-down"));
          if (i < blocks.length - 1) { var t = blocks[i + 1]; blocks[i + 1] = blocks[i]; blocks[i] = t; drawBlocks(); drawPreview(); }
        });
      });
    }
    function containerJSON() {
      return { name: $("contName").value.trim() || "Untitled container",
               accent_color: $("contAccent").value, blocks: blocks };
    }
    function drawPreview() {
      var inner = blocks.map(function (b) {
        if (b.type === "heading") return "<h4>" + esc(b.text || "Heading") + "</h4>";
        if (b.type === "text") return "<p>" + esc(b.text || "") + "</p>";
        if (b.type === "field") return '<div class="discord-field"><strong>' + esc(b.name || "Field") +
          "</strong>" + esc(b.text || "") + "</div>";
        if (b.type === "image") return /^https:\/\//.test(b.url || "")
          ? '<img src="' + esc(b.url) + '" alt="">' : '<p style="color:#949BA4">[image]</p>';
        if (b.type === "separator") return '<hr class="discord-sep">';
        if (b.type === "button") return '<span class="discord-btn' + (b.style === "pink" ? " discord-btn--pink" : "") +
          '">' + esc(b.label || "Button") + "</span>";
        return "";
      }).join("");
      $("contPreview").innerHTML = '<div class="discord-msg"><span class="discord-avatar">P</span><div style="flex:1;min-width:0">' +
        '<span class="discord-name">Petalnodes</span><span class="discord-bot-tag">BOT</span>' +
        '<span class="discord-time">Today at ' + new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) + "</span>" +
        '<div class="discord-container" style="border-left-color:' + esc($("contAccent").value) + '">' +
        (inner || '<p style="color:#949BA4">Your message preview appears here.</p>') + "</div></div></div>";
    }
    content.querySelectorAll("[data-add-block]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var t = btn.getAttribute("data-add-block");
        blocks.push(t === "button" ? { type: t, label: "Button", style: "gray" }
          : t === "image" ? { type: t, url: "" }
          : t === "field" ? { type: t, name: "", text: "" }
          : { type: t, text: "" });
        drawBlocks(); drawPreview();
      });
    });
    $("contAccent").addEventListener("input", drawPreview);
    $("contCopy").addEventListener("click", function () {
      copyText(JSON.stringify(containerJSON(), null, 2), "Container JSON copied.");
    });
    if (connected) {
      $("tplSave").addEventListener("click", function () {
        var name = $("tplName").value.trim();
        var spec = $("tplSpec").value.trim();
        if (!name || !spec) { toast("Give the template a name and channels.", true); return; }
        postToast(consolePath("containers"),
          { action: "save_template", name: name, spec: spec },
          "Template saved.")
          .then(function () { if (stillOn("containers")) navigate("containers"); })
          .catch(function () {});
      });
      content.querySelectorAll("[data-template-apply]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var name = btn.getAttribute("data-template-apply");
          confirmDialog("Apply container template?",
            "This creates the category and channels for '" + name + "' now.",
            "Apply", function () {
              postToast(consolePath("containers"),
                { action: "apply_template", name: name }, "Template applied.")
                .then(function () { if (stillOn("containers")) navigate("containers"); })
                .catch(function () {});
            });
        });
      });
      content.querySelectorAll("[data-template-delete]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var name = btn.getAttribute("data-template-delete");
          confirmDialog("Delete container template?",
            "Template '" + name + "' will be deleted. Existing channels stay.",
            "Delete", function () {
              postToast(consolePath("containers"),
                { action: "delete_template", name: name }, "Template deleted.")
                .then(function () { if (stillOn("containers")) navigate("containers"); })
                .catch(function () {});
            }, true);
        });
      });
      $("contSave").addEventListener("click", function () {
        postToast(consolePath("containers"), { action: "save", container: containerJSON() },
          "Container saved.")
          .then(function () { if (stillOn("containers")) navigate("containers"); })
          .catch(function () {});
      });
      $("contSend").addEventListener("click", function () {
        var channelId = $("contChannel").value.trim();
        if (!/^\d{5,25}$/.test(channelId)) { toast("Enter a valid channel ID to send to.", true); return; }
        confirmDialog("Send this container?", "It will be posted by the bot in channel " + channelId + ".",
          "Send", function () {
            postToast(consolePath("containers"),
              { action: "send", channel_id: channelId, container: containerJSON() },
              "Container sent.").catch(function () {});
          });
      });
    }
    drawBlocks(); drawPreview();
  }

  // Music player: real state/controls via the console proxy
  // (GET /api/music/state, POST /api/music/control). Play needs the
  // logged-in admin to be in a voice channel — the bot joins theirs.
  function fmtMs(ms) {
    var total = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    var h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60),
        s = total % 60;
    return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" +
      String(s).padStart(2, "0");
  }
  function renderMusic(content) {
    return apiGet("/api/music/state").then(function (data) {
      if (!stillOn("music")) return;
      drawMusic(content, isObj(data) ? data : {});
    }).catch(function (err) {
      if (err && err.stale) return;
      if (!stillOn("music")) return;
      content.innerHTML = moduleHeadHTML("Music",
        "Play and control music in your voice channels.") +
        emptyHTML(err.message || "Could not load the music player.", "music");
      bindRetry(content);
    });
  }
  function chillCardHTML(data) {
    var chill = isObj(data.chill) ? data.chill : {};
    var on = !!chill.enabled;
    var where = chill.channel_name
      ? "in <strong>" + esc(chill.channel_name) + "</strong>"
      : "— create a voice channel named <strong>chill vc</strong> first";
    var status = !on ? "Off"
      : chill.mode === "chill" ? "Playing lofi now"
      : chill.mode === "user" ? "Paused while a user session plays"
      : "Starting";
    return '<div class="card" style="margin-bottom:14px">' +
      '<div class="pn-row" style="justify-content:space-between">' +
      '<h3 style="margin:0">24/7 chill lofi</h3>' + badge(status, on) + "</div>" +
      '<p class="pn-muted">The bot stays ' + where + " and plays soft lofi " +
      "around the clock, even when nobody is listening. When someone plays " +
      "music in another voice channel the lofi pauses and resumes there " +
      "afterwards — one bot can only be in one voice channel per server.</p>" +
      '<button type="button" class="btn ' + (on ? "btn-ghost" : "btn-primary") +
      '" id="musicChillToggle">' + (on ? "Turn chill lofi off" : "Turn chill lofi on") +
      "</button></div>";
  }
  // Music stats cards from the same /api/music/state payload — queue,
  // volume, loop and voice channel exactly as the bot reports them.
  function musicStatsHTML(data) {
    var queue = Array.isArray(data.queue) ? data.queue : [];
    var channelName = data.voice_channel_name ||
      (isObj(data.voice_channel) ? data.voice_channel.name : null);
    var chill = isObj(data.chill) ? data.chill : null;
    var cards = statCard("Voice channel",
        data.connected && channelName ? channelName : "Not in voice") +
      statCard("Queue", fmtNum(queue.length)) +
      statCard("Volume", data.volume === undefined || data.volume === null
        ? "—" : fmtNum(data.volume)) +
      statCard("Loop", data.loop || "off") +
      statCard("Playback", data.now_playing
        ? (data.paused ? "Paused" : "Playing") : "Idle");
    if (chill) {
      cards += statCard("24/7 chill lofi", chill.enabled ? "On" : "Off");
    }
    if (data.backend) cards += statCard("Backend", data.backend);
    return '<div class="stat-grid" style="margin-bottom:14px">' +
      cards + "</div>";
  }
  function drawMusic(content, data) {
    var head = moduleHeadHTML("Music",
      "Play and control music in your voice channels. Soft volume " +
      (data.default_volume || 60) + " by default (100 = normal).",
      '<button type="button" class="btn btn-ghost" id="musicRefresh">Refresh</button>');
    if (data.configured === false) {
      var missing = Array.isArray(data.missing_env) ? data.missing_env : [];
      content.innerHTML = head + musicStatsHTML(data) +
        '<div class="not-connected"><span class="nc-icon">' + icon("music") + "</span>" +
        "<h3>Music is not configured yet</h3>" +
        "<p>" + esc(data.message ||
          "Set AURALIS_API_BASE_URL and AURALIS_TOKEN in the bot .env, then restart the bot.") + "</p>" +
        (missing.length
          ? '<p class="pn-muted">Still missing: ' + missing.map(function (name) {
              return "<code>" + esc(name) + "</code>";
            }).join(" ") + "</p>"
          : "") +
        '<p style="margin-top:18px"><button type="button" class="btn btn-primary" data-retry="music">Retry connection</button></p></div>';
      bindRetry(content);
      var refreshBtn = $("musicRefresh");
      if (refreshBtn) refreshBtn.addEventListener("click", function () { renderMusic(content); });
      return;
    }
    var np = isObj(data.now_playing) ? data.now_playing : null;
    var queue = Array.isArray(data.queue) ? data.queue : [];
    var volume = typeof data.volume === "number" ? data.volume : null;
    var sliderValue = volume === null ? (data.default_volume || 60)
      : Math.max(0, Math.min(100, volume));
    var loop = ["off", "track", "queue"].indexOf(data.loop) !== -1 ? data.loop : "off";
    var channelName = data.voice_channel_name ||
      (isObj(data.voice_channel) ? data.voice_channel.name : null);
    var npHTML;
    if (np) {
      var pct = np.length_ms > 0
        ? Math.max(0, Math.min(100, (np.position_ms || 0) / np.length_ms * 100)) : 0;
      var art = np.artwork_url && /^https?:\/\//.test(np.artwork_url)
        ? '<img class="music-art" src="' + esc(np.artwork_url) + '" alt="">'
        : '<span class="music-art">' + icon("music") + "</span>";
      var title = np.uri && /^https?:\/\//.test(np.uri)
        ? '<a href="' + esc(np.uri) + '" target="_blank" rel="noopener">' + esc(np.title || "Unknown") + "</a>"
        : esc(np.title || "Unknown");
      npHTML = '<div class="music-np">' + art +
        '<div style="flex:1 1 220px;min-width:0"><h3 style="margin:0 0 4px">' + title + "</h3>" +
        '<p class="pn-muted" style="margin:0">' + esc(np.author || "Unknown artist") +
        (requesterLabel(np)
          ? " · Requested by " + esc(requesterLabel(np)) : "") +
        (data.paused ? " " + badge("Paused", false) : "") + "</p>" +
        '<div class="music-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' +
        Math.round(pct) + '"><span style="width:' + pct + '%"></span></div>' +
        '<p class="pn-muted" style="margin:6px 0 0">' + fmtMs(np.position_ms) +
        " / " + fmtMs(np.length_ms) + "</p></div></div>";
    } else {
      npHTML = emptyHTML("Nothing is playing right now. Join a voice channel in Discord, then search below.");
    }
    function controlBtn(action, label, disabled, primary) {
      return '<button type="button" class="btn ' + (primary ? "btn-primary" : "btn-ghost") +
        '" data-music-action="' + action + '"' + (disabled ? " disabled" : "") + ">" + label + "</button>";
    }
    content.innerHTML = head + musicStatsHTML(data) +
      '<div class="card" style="margin-bottom:14px"><div class="pn-row" style="justify-content:space-between">' +
      "<h3 style=\"margin:0\">Now playing</h3>" +
      badge(data.connected && channelName ? "In voice: " + channelName : "Not in voice",
            !!(data.connected && channelName)) + "</div>" +
      '<div style="margin-top:14px">' + npHTML + "</div>" +
      '<div class="pn-row" style="margin-top:16px">' +
      controlBtn(data.paused ? "resume" : "pause", data.paused ? "Resume" : "Pause", !np, true) +
      controlBtn("skip", "Skip", !np) +
      controlBtn("stop", "Stop", !np) +
      controlBtn("shuffle", "Shuffle", !queue.length) +
      controlBtn("clear", "Clear queue", !queue.length) +
      controlBtn("leave", "Leave voice", !data.connected) +
      "</div>" +
      '<div class="pn-row" style="margin-top:16px"><label for="musicVolume"><strong>Volume</strong></label>' +
      '<input type="range" class="music-volume" id="musicVolume" min="0" max="100" step="1" value="' +
      sliderValue + '" aria-label="Volume">' +
      '<span class="pn-muted" id="musicVolumeValue">' +
      (volume === null ? sliderValue + " (default on join)" : volume) + "</span>" +
      '<label for="musicLoop"><strong>Loop</strong></label>' +
      '<select class="pn-input" id="musicLoop" style="width:auto;flex:0 1 160px">' +
      [["off", "Off"], ["track", "This track"], ["queue", "Whole queue"]].map(function (o) {
        return '<option value="' + o[0] + '"' + (loop === o[0] ? " selected" : "") + ">" + o[1] + "</option>";
      }).join("") + "</select></div></div>" +
      chillCardHTML(data) +
      '<div class="card" style="margin-bottom:14px"><h3>Play a song</h3>' +
      '<p class="pn-muted">Join a voice channel in Discord first — the bot joins your channel and queues the song.</p>' +
      '<div class="pn-row"><input class="pn-input" id="musicQuery" type="search" ' +
      'placeholder="Song name or YouTube / SoundCloud / Spotify link" style="flex:2 1 240px;width:auto">' +
      '<button type="button" class="btn btn-primary" id="musicPlay">Play</button></div></div>' +
      '<div class="card"><h3>Queue' + (queue.length ? " (" + queue.length + ")" : "") + "</h3>" +
      (queue.length ? queue.map(function (t, i) {
        return '<div class="music-queue-row"><div class="music-queue-main">' +
          '<div class="music-queue-title">' + (i + 1) + ". " + esc(t.title || "Unknown") + "</div>" +
          '<div class="pn-muted">' + esc(t.author || "Unknown artist") + " · " + fmtMs(t.length_ms) +
          (requesterLabel(t)
            ? " · Requested by " + esc(requesterLabel(t)) : "") +
          "</div></div>" +
          '<button type="button" class="btn btn-ghost btn-sm" data-music-remove="' + i +
          '" aria-label="Remove ' + esc(t.title || "track") + ' from queue">Remove</button></div>';
      }).join("") : emptyHTML("The queue is empty.")) + "</div>";

    function control(body, successMsg) {
      return postToast("/api/music/control", body, successMsg).then(function (res) {
        if (!stillOn("music")) return;
        if (res && isObj(res.state)) drawMusic(content, res.state);
        else renderMusic(content);
      }).catch(function () { /* error already toasted */ });
    }
    $("musicRefresh").addEventListener("click", function () { renderMusic(content); });
    var chillToggle = $("musicChillToggle");
    if (chillToggle) chillToggle.addEventListener("click", function () {
      var on = isObj(data.chill) && data.chill.enabled;
      control({ action: on ? "chill_off" : "chill_on" },
        on ? "Chill lofi off." : "Chill lofi on.");
    });
    function play() {
      var query = $("musicQuery").value.trim();
      if (!query) { toast("Type a song name or link first.", true); return; }
      // No actor_id: the server sets _actor_id from the Discord
      // session; the browser must never assert identity.
      control({ action: "play", query: query }, "Added to queue.");
    }
    $("musicPlay").addEventListener("click", play);
    $("musicQuery").addEventListener("keydown", function (e) {
      if (e.key === "Enter") play();
    });
    content.querySelectorAll("[data-music-action]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        control({ action: btn.getAttribute("data-music-action") }, "Done.");
      });
    });
    content.querySelectorAll("[data-music-remove]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        control({ action: "remove", index: Number(btn.getAttribute("data-music-remove")) },
          "Removed from queue.");
      });
    });
    var volumeInput = $("musicVolume");
    volumeInput.addEventListener("input", function () {
      $("musicVolumeValue").textContent = volumeInput.value;
    });
    volumeInput.addEventListener("change", function () {
      var value = Math.max(0, Math.min(100, Math.round(Number(volumeInput.value) || 0)));
      volumeInput.value = value;
      control({ action: "volume", value: value }, "Volume " + value + ".");
    });
    $("musicLoop").addEventListener("change", function () {
      control({ action: "loop", mode: $("musicLoop").value }, "Loop updated.");
    });
  }

  function renderServerProfile(content) {
    var guild = state.currentGuild;
    if (!guild) { content.innerHTML = emptyHTML("Choose a server first."); return Promise.resolve(); }
    return dashFetch("/api/guild-config?guild_id=" + encodeURIComponent(guild.id)).then(function (cfg) {
      if (!stillOn("profile")) return;
      state.guildConfig = cfg || {};
      drawGuildSetupForm(guild, state.guildConfig, content, true);
    });
  }

  // Server Web Page: real guild page state from the bot API. Description
  // and the saved page link are editable here; category/traits/about/
  // social/publish are owner-only in Discord, so those fields save as a
  // clearly labelled draft for copy-paste — never shown as applied.
  function renderServerPage(content) {
    return apiGet("/api/serverpage").then(function (data) {
      if (!stillOn("serverpage")) return;
      drawServerPage(content, isObj(data) ? data : {});
    }).catch(function (err) {
      if (err && err.stale) return;
      if (!stillOn("serverpage")) return;
      content.innerHTML = moduleHeadHTML("Server Page",
        "Your server's public Discord web page.") +
        emptyHTML(err.message || "Could not load the server page.", "serverpage");
      bindRetry(content);
    });
  }
  function drawServerPage(content, data) {
    var draft = isObj(data.draft) ? data.draft : {};
    function flag(label, on) {
      return '<div class="pn-stat"><span>' + esc(label) + "</span><strong>" +
        (on ? "Yes" : "No") + "</strong></div>";
    }
    var banner = data.banner_url
      ? '<img src="' + esc(data.banner_url) + '" alt="" style="width:100%;border-radius:14px;margin-bottom:14px">'
      : "";
    var pageLink = data.page_url
      ? '<p>Web page: <a href="' + esc(data.page_url) + '" target="_blank" rel="noopener">' +
        esc(data.page_url) + "</a></p>"
      : '<p class="pn-muted">No published page link saved yet. Publish in Discord ' +
        "Server Settings, then paste the link below.</p>";
    content.innerHTML = moduleHeadHTML("Server Page",
      "Your server's public Discord web page. Description edits apply on " +
      "Discord directly; category, traits, about, social links and " +
      "publishing are owner-only in Discord settings.") +
      banner +
      '<div class="pn-card"><h4>' + esc(data.name || "Server") + "</h4>" +
      '<p class="pn-muted">' + esc(String(data.member_count || 0)) +
      " members · Boost level " + esc(String(data.premium_tier || 0)) + "</p>" +
      pageLink +
      '<div class="pn-stats">' +
      flag("Community", data.is_community) +
      flag("Discoverable", data.is_discoverable) +
      flag("Banner unlocked", data.has_banner_feature) +
      "</div></div>" +
      '<div class="pn-card"><h4>Description (applies on Discord)</h4>' +
      '<textarea id="spDescription" maxlength="300" rows="3" ' +
      'placeholder="Short server description (max 300 characters)">' +
      esc(data.description || "") + "</textarea>" +
      '<p style="margin-top:12px"><button type="button" class="btn btn-primary" ' +
      'id="spSaveDescription">Save description</button></p>' +
      '<label for="spPageUrl"><strong>Published page link</strong></label>' +
      '<input id="spPageUrl" type="url" placeholder="https://discord.com/servers/..." value="' +
      esc(data.page_url || "") + '">' +
      '<p style="margin-top:12px"><button type="button" class="btn btn-ghost" ' +
      'id="spSaveUrl">Save link</button></p>' +
      '<p class="pn-muted">Banner, icon and cover image: attach an image in ' +
      "Discord with <code>!serverpage banner</code> / <code>icon</code> / " +
      "<code>cover</code>.</p></div>" +
      '<div class="pn-card"><h4>Owner-only fields (draft)</h4>' +
      '<p class="pn-muted">Discord does not let bots set these. Prepare the ' +
      "text here, then paste it in Server Settings → Server Web Page.</p>" +
      '<label for="spCategory"><strong>Category</strong></label>' +
      '<input id="spCategory" type="text" value="' + esc(draft.category || "") + '">' +
      '<label for="spTraits"><strong>Traits / tags</strong></label>' +
      '<input id="spTraits" type="text" placeholder="gaming, hosting, friendly" value="' +
      esc(draft.traits || "") + '">' +
      '<label for="spAbout"><strong>About your community</strong></label>' +
      '<textarea id="spAbout" rows="4" maxlength="2400">' +
      esc(draft.about || "") + "</textarea>" +
      '<label for="spReasons"><strong>Reasons to join</strong></label>' +
      '<textarea id="spReasons" rows="3" maxlength="1000">' +
      esc(draft.reasons_to_join || "") + "</textarea>" +
      '<label for="spSocial"><strong>Social links</strong></label>' +
      '<textarea id="spSocial" rows="2" placeholder="One link per line">' +
      esc(draft.social_links || "") + "</textarea>" +
      '<p style="margin-top:12px"><button type="button" class="btn btn-primary" ' +
      'id="spSaveDraft">Save draft</button></p></div>' +
      '<div class="pn-card"><h4>Owner steps in Discord</h4><ol>' +
      "<li>Server Settings → Enable Community (if not already on).</li>" +
      "<li>Server Settings → Server Web Page (beta, when Discord rolls it out).</li>" +
      "<li>Pick category + subcategories, add traits.</li>" +
      "<li>Paste About, Reasons to join and social links from the draft above.</li>" +
      "<li>Set the cover image, then Publish.</li>" +
      "<li>Paste the published link above so it shows here and in the bot.</li>" +
      "</ol></div>";
    function reload() { renderServerPage(content); }
    $("spSaveDescription").addEventListener("click", function () {
      postToast("/api/serverpage", { action: "description",
        description: $("spDescription").value }, "Description updated.")
        .then(reload).catch(function () {});
    });
    $("spSaveUrl").addEventListener("click", function () {
      postToast("/api/serverpage", { action: "seturl",
        page_url: $("spPageUrl").value }, "Page link saved.")
        .then(reload).catch(function () {});
    });
    $("spSaveDraft").addEventListener("click", function () {
      postToast("/api/serverpage", { action: "draft",
        category: $("spCategory").value, traits: $("spTraits").value,
        about: $("spAbout").value, reasons_to_join: $("spReasons").value,
        social_links: $("spSocial").value }, "Draft saved.")
        .then(reload).catch(function () {});
    });
  }

  function renderRoles(content) {
    return apiGet("/api/roles").then(function (d) {
      if (!stillOn("roles")) return;
      d = isObj(d) ? d : {};
      var rows = pickArray(d, ["roles"]);
      // Current auto-role set as reported by the bot. Absent field =
      // not reported: show an honest unavailable state and do not let
      // a blind save replace a set we cannot see.
      var reported = Array.isArray(d.autorole_role_ids);
      var current = reported
        ? d.autorole_role_ids.map(function (x) { return String(x); }) : [];
      var guildId = String(d.guild_id || selectedGuildId() || "");
      function roleOptions() {
        return rows.map(function(r){
          var id=r.id||r.role_id||"", name=r.name||id;
          return '<option value="'+esc(id)+'">'+esc(name)+"</option>";
        }).join("");
      }
      function autoroleOptions() {
        return rows.map(function (r) {
          var id = String(r.id || r.role_id || "");
          var name = r.name || id;
          var isEveryone = id === guildId || name === "@everyone";
          var checked = current.indexOf(id) !== -1;
          var meta = isEveryone ? "everyone"
            : (r.members !== undefined ? fmtNum(r.members) + " members" : "");
          return '<label class="autorole-option">' +
            '<input type="checkbox" data-autorole-id="' + esc(id) + '"' +
            (checked ? " checked" : "") +
            (isEveryone || !reported ? " disabled" : "") + ">" +
            '<span class="autorole-name">' + esc(name) + "</span>" +
            (meta ? '<span class="autorole-meta">' + esc(meta) + "</span>" : "") +
            "</label>";
        }).join("");
      }
      var joinPanel;
      if (!rows.length) {
        joinPanel = '<div class="card"><h3>Auto-role on join</h3>' +
          emptyHTML("No roles returned by the bot, so auto-roles cannot be changed here.") +
          "</div>";
      } else if (!reported) {
        joinPanel = '<div class="card"><h3>Auto-role on join</h3>' +
          '<p class="pn-muted">The bot did not report the current auto-role set, ' +
          "so saving is disabled rather than risk replacing a set this page cannot see. " +
          'You can still use <code>!autorole add @role</code> in Discord.</p>' +
          '<div class="autorole-grid">' + autoroleOptions() + "</div></div>";
      } else {
        joinPanel = '<div class="card"><h3>Auto-role on join</h3>' +
          '<p class="pn-muted">Tick the roles every new member gets automatically ' +
          "(up to 25). Roles the bot cannot safely grant — for example ones with " +
          "administrator-level permissions — are rejected by the bot and nothing " +
          "is saved. The same set is managed in Discord with " +
          "<code>!autorole add @role</code>.</p>" +
          '<div class="autorole-grid" id="autoroleGrid">' + autoroleOptions() + "</div>" +
          '<div class="pn-row">' +
          '<button type="button" class="btn btn-primary" id="autoroleSave" disabled>Save auto-roles</button>' +
          '<span class="pn-muted" id="autoroleCount"></span></div>' +
          '<p class="autorole-status" id="autoroleStatus" role="status" aria-live="polite"></p></div>';
      }
      content.innerHTML = moduleHeadHTML("Roles","Automatic roles — on join, in voice, and by keyword.") +
        segTabsHTML("roleTabs",[["join","On join"],["voice","In voice"],["keyword","By keyword"],["all","All roles"]],"join") +
        '<div id="rolePanelJoin">' + joinPanel + "</div>" +
        '<div id="rolePanelVoice" hidden><div class="card"><h3>Role while in voice</h3>' +
        '<p class="pn-muted">No dashboard control for voice roles yet — this panel is reference only.</p>' +
        '<select class="pn-input" disabled>'+roleOptions()+'</select></div></div>' +
        '<div id="rolePanelKeyword" hidden><div class="card"><h3>Role by keyword</h3>' +
        '<p class="pn-muted">No dashboard control for keyword roles yet — this panel is reference only.</p>' +
        '<div class="pn-row"><input class="pn-input" placeholder="Keyword" disabled style="flex:1 1 180px;width:auto">' +
        '<select class="pn-input" disabled style="flex:1 1 180px;width:auto">'+roleOptions()+'</select></div></div></div>' +
        '<div id="rolePanelAll" hidden>' + (rows.length ? tableHTML(rows) : emptyHTML("No roles returned by the bot.")) + "</div>";
      bindSegTabs(content,"roleTabs",function(tab){
        ["Join","Voice","Keyword","All"].forEach(function(n){
          var el=$("rolePanel"+n); if(el) el.hidden=n.toLowerCase()!==tab;
        });
      });

      var saveBtn = $("autoroleSave");
      if (!saveBtn) return;
      var statusEl = $("autoroleStatus");
      var countEl = $("autoroleCount");
      var boxes = Array.prototype.slice.call(
        content.querySelectorAll("[data-autorole-id]"));
      function selectedIds() {
        return boxes.filter(function (b) { return b.checked; })
          .map(function (b) { return b.getAttribute("data-autorole-id"); });
      }
      function sameSet(a, b) {
        if (a.length !== b.length) return false;
        return a.every(function (x) { return b.indexOf(x) !== -1; });
      }
      function refreshState() {
        var sel = selectedIds();
        countEl.textContent = sel.length + " of 25 selected";
        saveBtn.disabled = sameSet(sel, current) || sel.length > 25;
        if (sel.length > 25) {
          statusEl.className = "autorole-status error";
          statusEl.textContent = "Pick at most 25 auto-roles.";
        }
      }
      boxes.forEach(function (b) {
        b.addEventListener("change", function () {
          statusEl.className = "autorole-status";
          statusEl.textContent = "";
          refreshState();
        });
      });
      refreshState();
      saveBtn.addEventListener("click", function () {
        var sel = selectedIds();
        var saveGuildId = selectedGuildId();
        saveBtn.disabled = true;
        saveBtn.textContent = "Saving…";
        boxes.forEach(function (b) { b.disabled = true; });
        statusEl.className = "autorole-status";
        statusEl.textContent = "Saving auto-roles…";
        apiPost("/api/config/autorole", { role_ids: sel }).then(function (data) {
          // Success is only what the bot confirmed back, never assumed.
          var confirmed = data && Array.isArray(data.autorole_role_ids)
            ? data.autorole_role_ids.map(function (x) { return String(x); })
            : (data && Array.isArray(data.role_ids)
              ? data.role_ids.map(function (x) { return String(x); }) : null);
          if (!confirmed) {
            throw new Error("The bot did not confirm the saved auto-roles. " +
              "Nothing is shown as saved — reload to see the real set.");
          }
          current = confirmed;
          if (!stillOn("roles") || selectedGuildId() !== saveGuildId) return;
          boxes.forEach(function (b) {
            var id = b.getAttribute("data-autorole-id");
            b.checked = current.indexOf(id) !== -1;
            b.disabled = id === guildId;
          });
          saveBtn.textContent = "Save auto-roles";
          statusEl.className = "autorole-status ok";
          statusEl.textContent = current.length
            ? "Saved. New members now get " + current.length +
              (current.length === 1 ? " auto-role." : " auto-roles.")
            : "Saved. No auto-roles on join now.";
          toast("Auto-roles saved.");
          refreshState();
        }).catch(function (err) {
          if (!stillOn("roles") || selectedGuildId() !== saveGuildId) return;
          boxes.forEach(function (b) {
            b.disabled = b.getAttribute("data-autorole-id") === guildId;
          });
          saveBtn.textContent = "Save auto-roles";
          statusEl.className = "autorole-status error";
          statusEl.textContent = "Not saved: " +
            ((err && err.message) || "the bot API rejected the change.");
          toast(statusEl.textContent, true);
          refreshState();
        });
      });
    });
  }

  // ---------------------------------------------------------- leveling
  function renderLeveling(content) {
    return apiGet("/api/leveling").then(function (d) {
      if (!stillOn("leveling")) return;
      d = isObj(d) ? d : {};
      var channels = Array.isArray(d.channels) ? d.channels : [];
      var opts = '<option value="">Not set — announcements paused</option>' +
        channels.map(function (c) {
          return '<option value="' + esc(c.id) + '"' +
            (String(c.id) === String(d.level_channel_id || "") ? " selected" : "") +
            ">#" + esc(c.name) + "</option>";
        }).join("");
      var top = pickArray(d, ["top"]);
      content.innerHTML = moduleHeadHTML("Leveling",
          "XP, ranks and level roles. Level-up messages go only to the level channel — never into chat.") +
        '<div class="stat-grid" style="margin-bottom:14px">' +
        statCard("Leveling", d.enabled ? "On" : "Off") +
        statCard("XP cooldown", fmtNum(d.cooldown || 60) + "s") +
        statCard("Level channel", d.level_channel_name ? "#" + d.level_channel_name : "Not set") +
        "</div>" +
        '<div class="card"><h3>Level-up channel</h3>' +
        '<p class="pn-muted">Choose where level-up announcements are posted. ' +
        "Chat channels stay clean; if no channel is set, announcements are skipped.</p>" +
        '<div class="pn-row"><select class="pn-input" id="levelChannelSelect" style="flex:1 1 220px;width:auto">' +
        opts + '</select>' +
        '<button type="button" class="btn btn-primary" id="levelChannelSave">Save channel</button></div></div>' +
        '<h3 class="pn-section-title">Rank cards</h3>' +
        (top.length
          ? '<div class="pn-info-grid">' + top.map(function (row) {
              return rankCardHTML(top, row);
            }).join("") + "</div>" +
            (top.some(hasUserName) ? ""
              : '<p class="pn-info-note">No usernames were reported ' +
                "for these ranks, so cards show the real user ID " +
                "instead of a guessed name.</p>") +
            '<div id="levelingProfile"></div>' 
          : emptyHTML("No leveling data yet — nobody has earned XP " +
              "in this server.")) +
        '<h3 class="pn-section-title">Level roles</h3>' +
        (Array.isArray(d.level_roles) && d.level_roles.length
          ? tableHTML(d.level_roles)
          : emptyHTML("No level roles reported by the bot."));
      if (top.length) {
        loadFullProfile("levelingProfile", top[0].user_id, "leveling",
          "Top ranked profile");
      }
      $("levelChannelSave").addEventListener("click", function () {
        postToast("/api/config/leveling",
          { channel_id: $("levelChannelSelect").value },
          "Level channel saved.").then(function () { renderLeveling(content); })
          .catch(function () {});
      });
    });
  }

  // ---------------------------------------------------------- economy
  // Profile cards from GET /api/economy (enriched top balances) plus
  // the richest member's full profile from GET /api/profile. Fields
  // the bot has not stored come back null and are omitted.
  function renderEconomy(content) {
    return apiGet("/api/economy").then(function (d) {
      if (!stillOn("economy")) return;
      d = isObj(d) ? d : {};
      var top = pickArray(d, ["top"]);
      var stats = "";
      if (d.total_coins !== undefined) {
        stats += statCard("Total coins", fmtNum(d.total_coins));
      }
      if (d.accounts !== undefined) {
        stats += statCard("Accounts", fmtNum(d.accounts));
      }
      if (top.length) {
        stats += statCard("Richest balance", fmtNum(top[0].balance));
      }
      content.innerHTML = moduleHeadHTML("Economy",
          "Coins, balances and the richest members, live from the bot.") +
        (stats ? '<div class="stat-grid" style="margin-bottom:14px">' +
          stats + "</div>" : "") +
        '<h3 class="pn-section-title">Profile cards</h3>' +
        (top.length
          ? '<div class="pn-info-grid">' + top.map(function (row) {
              return profileCardHTML(top, row, d.total_coins);
            }).join("") + "</div>"
          : emptyHTML("No economy data yet — no coin balances " +
              "recorded in this server.")) +
        '<div id="economyProfile"></div>';
      if (top.length) {
        loadFullProfile("economyProfile", top[0].user_id, "economy",
          "Richest member profile");
      }
    });
  }

  // ---------------------------------------------------------- giveaways
  // Giveaway cards from GET /api/giveaways (latest 50 rows + active
  // count), host/winners enriched. Entrants is null when the bot
  // does not store it and renders as "—".
  function renderGiveaways(content) {
    return apiGet("/api/giveaways").then(function (d) {
      if (!stillOn("giveaways")) return;
      d = isObj(d) ? d : {};
      var list = pickArray(d, ["giveaways"]);
      var active = list.filter(function (g) { return !giveawayEnded(g); });
      var ended = list.filter(giveawayEnded);
      var stats = "";
      if (d.active !== undefined) {
        stats += statCard("Active giveaways", fmtNum(d.active));
      }
      stats += statCard("Shown here", fmtNum(list.length));
      content.innerHTML = moduleHeadHTML("Giveaways",
          "Active and recent giveaways, live from the bot. Start one " +
          "in Discord with !gstart.") +
        '<div class="stat-grid" style="margin-bottom:14px">' + stats +
        "</div>" +
        (list.length
          ? (active.length
              ? '<h3 class="pn-section-title">Active</h3>' +
                '<div class="pn-info-grid">' + active.map(function (g) {
                  return giveawayCardHTML(g);
                }).join("") + "</div>"
              : emptyHTML("No active giveaway right now.")) +
            (ended.length
              ? '<h3 class="pn-section-title">Ended</h3>' +
                '<div class="pn-info-grid">' + ended.map(function (g) {
                  return giveawayCardHTML(g);
                }).join("") + "</div>"
              : "")
          : emptyHTML("No giveaways found for this server yet.")) +
        '<p class="pn-info-note">Entrants shows "—" when the bot ' +
        "has not stored an entrant count for that giveaway.</p>";
    });
  }

  // ---------------------------------------------------------- analytics
  function barChartHTML(title, series, note) {
    var pts = (Array.isArray(series) ? series : []).filter(function (p) { return p && p.date; });
    var vals = pts.map(function (p) { return typeof p.value === "number" ? p.value : null; });
    var known = vals.filter(function (v) { return v !== null; });
    if (!known.length) {
      return '<div class="card"><h3>' + esc(title) + '</h3>' +
        '<p class="pn-muted">No recorded data yet — this chart fills in as the bot records real activity.</p></div>';
    }
    var max = Math.max.apply(null, known.concat([1]));
    var W = 560, H = 150, pad = 8, bw = (W - pad * 2) / pts.length;
    var bars = pts.map(function (p, i) {
      if (typeof p.value !== "number") return "";
      var h = Math.max(2, (p.value / max) * (H - 34));
      var x = pad + i * bw + 2, y = H - 22 - h;
      return '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' +
        Math.max(2, bw - 4).toFixed(1) + '" height="' + h.toFixed(1) +
        '" rx="3" fill="var(--accent)" opacity="0.85"><title>' +
        esc(p.date) + ": " + esc(fmtNum(p.value)) + "</title></rect>";
    }).join("");
    var labels = pts.map(function (p, i) {
      if (i % 2 && i !== pts.length - 1) return "";
      return '<text x="' + (pad + i * bw + bw / 2).toFixed(1) + '" y="' + (H - 6) +
        '" text-anchor="middle" font-size="9" fill="var(--muted)">' +
        esc(String(p.date).slice(5)) + "</text>";
    }).join("");
    return '<div class="card pn-chart-card"><h3>' + esc(title) + "</h3>" +
      (note ? '<p class="pn-muted">' + esc(note) + "</p>" : "") +
      '<svg class="pn-chart" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' +
      esc(title) + ' chart"><line x1="' + pad + '" y1="' + (H - 22) + '" x2="' + (W - pad) +
      '" y2="' + (H - 22) + '" stroke="var(--line)" stroke-width="1"/>' + bars + labels + "</svg>" +
      '<p class="pn-muted" style="font-size:.8rem">Peak: ' + esc(fmtNum(max)) +
      " · last 14 days · real recorded data only</p></div>";
  }

  function renderAnalytics(content) {
    return apiGet("/api/analytics").then(function (d) {
      if (!stillOn("analytics")) return;
      d = isObj(d) ? d : {};
      var series = isObj(d.series) ? d.series : {};
      var html = moduleHeadHTML("Analytics",
        "Real activity recorded by the bot — members, commands, messages, joins and tickets.");
      // Stats cards: every total the analytics API really returns.
      var stats = statCard("Members", fmtNum(d.members)) +
        statCard("Commands executed", fmtNum(d.commands_executed)) +
        statCard("Messages tracked", fmtNum(d.messages_total)) +
        statCard("Tickets", fmtNum(d.tickets_total));
      if (d.voice_seconds_total !== undefined) {
        stats += statCard("Voice time tracked",
          fmtUptime(d.voice_seconds_total));
      }
      if (d.economy_total !== undefined) {
        stats += statCard("Coins in economy", fmtNum(d.economy_total));
      }
      if (d.cases_total !== undefined) {
        stats += statCard("Mod cases", fmtNum(d.cases_total));
      }
      if (d.suggestions_total !== undefined) {
        stats += statCard("Suggestions", fmtNum(d.suggestions_total));
      }
      if (d.giveaways_total !== undefined) {
        stats += statCard("Giveaways run", fmtNum(d.giveaways_total));
      }
      html += '<div class="stat-grid" style="margin-bottom:14px">' +
        stats + "</div>";
      html += '<div class="pn-chart-grid">' +
        barChartHTML("Members", series.members, "Daily member count snapshot.") +
        barChartHTML("Commands per day", series.commands) +
        barChartHTML("Messages per day", series.messages) +
        barChartHTML("Joins per day", series.joins) +
        barChartHTML("Tickets per day", series.tickets) +
        "</div>";
      var top = pickArray(d, ["top_commands"]);
      html += '<h3 class="pn-section-title">Top commands</h3>' +
        (top.length
          ? '<div class="pn-info-grid">' + top.map(function (c, i) {
              return infoCardHTML("Stats", "!" + (c.name || "command"),
                "Command #" + (i + 1) + " by use in this server",
                [["Uses", fmtNum(c.count !== undefined ? c.count : c.uses)]]);
            }).join("") + "</div>"
          : emptyHTML("No command usage recorded yet."));
      var chatters = pickArray(d, ["top_chatters"]);
      html += '<h3 class="pn-section-title">Top chatters</h3>' +
        (chatters.length
          ? '<div class="pn-info-grid">' + chatters.map(function (c, i) {
              return infoCardHTML("Stats", userLabel(c),
                userSub(c, "Chatter #" + (i + 1) + " in this server"),
                [["Messages",
                  fmtNum(c.count !== undefined ? c.count : c.messages)]],
                null, null, userAvatar(c));
            }).join("") + "</div>" +
            (chatters.some(hasUserName) ? ""
              : '<p class="pn-info-note">No usernames were reported ' +
                "for these chatters, so cards show the real user ID.</p>")
          : emptyHTML("No message activity recorded yet."));
      content.innerHTML = html;
    });
  }

  var RENDERERS = {
    profile: renderServerProfile,
    overview: renderOverview,
    bot: renderBot,
    commands: renderCommands,
    features: renderFeatures,
    tickets: renderTickets,
    welcome: renderWelcome,
    embeds: renderEmbeds,
    moderation: renderModeration,
    security: renderSecurity,
    automod: renderAutomod,
    roles: renderRoles,
    leveling: renderLeveling,
    giveaways: renderGiveaways,
    suggestions: genericModule("suggestions", "/api/suggestions", ["suggestions"], "No suggestions yet.", true),
    logs: genericModule("logs", "/api/logs", ["logs", "entries", "events"], "No log entries yet.", true),
    analytics: renderAnalytics,
    economy: renderEconomy,
    automations: genericModule("automations", "/api/automations", ["automations", "items", "faq"], "No automations configured yet.", true),
    backups: renderBackups,
    ai: renderAI,
    settings: renderSettings,
    panic: renderPanic,
    antibetray: renderAntibetray,
    imageblock: renderImageblock,
    warden: renderWarden,
    containers: renderContainers,
    voicehubs: renderVoicehubs,
    music: renderMusic,
    serverpage: renderServerPage,
    serverlog: renderServerlog
  };

  // --------------------------------------------------------- command palette
  function paletteMatches() {
    var input = $("paletteInput");
    var q = input ? input.value.trim().toLowerCase() : "";
    return MODULES.filter(function (m) {
      return !q || m[1].toLowerCase().indexOf(q) !== -1 || m[0].indexOf(q) !== -1 ||
        moduleGroupOf(m[0]).toLowerCase().indexOf(q) !== -1;
    });
  }
  function drawPalette() {
    var list = $("paletteList");
    if (!list) return;
    var matches = paletteMatches();
    if (state.paletteIndex >= matches.length) state.paletteIndex = Math.max(0, matches.length - 1);
    var html = "", lastGroup = "";
    matches.forEach(function (m, i) {
      var group = moduleGroupOf(m[0]);
      if (group !== lastGroup) {
        html += '<li class="palette-group-label">' + esc(group) + "</li>";
        lastGroup = group;
      }
      html += '<li><button type="button" class="pn-palette-item' + (i === state.paletteIndex ? " active" : "") +
        '" data-palette-module="' + esc(m[0]) + '">' + icon(m[0]) + "<span>" + esc(m[1]) + "</span></button></li>";
    });
    list.innerHTML = matches.length ? html : emptyHTML("No module matches your search.");
    list.querySelectorAll("[data-palette-module]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        closePalette();
        if (!state.connected) {
          state.pendingModule = btn.getAttribute("data-palette-module");
          window.location.hash = "servers";
          return;
        }
        showView("app");
        navigate(btn.getAttribute("data-palette-module"));
      });
    });
  }
  function openPalette() {
    var palette = $("palette");
    if (!palette) return;
    state.paletteIndex = 0;
    show(palette, true);
    palette.classList.add("open");
    var input = $("paletteInput");
    if (input) { input.value = ""; input.focus(); }
    drawPalette();
  }
  function closePalette() {
    var palette = $("palette");
    if (!palette) return;
    show(palette, false);
    palette.classList.remove("open");
  }
  function paletteOpen() {
    var palette = $("palette");
    return !!palette && !palette.hidden && palette.style.display !== "none";
  }

  // -------------------------------------------------------------------- init
  function init() {
    injectStyles();

    try { localStorage.removeItem("petalDashToken"); localStorage.removeItem("petalApiUrl"); } catch (e) {}
    renderPublicStatic();
    loadPublicStats();
    startClock();
    // Refresh live stats every 30s while the public page is visible, so the
    // console panel, ticker and latency sparkline stay real.
    setInterval(function () {
      var pub = $("publicView");
      if (pub && !pub.hidden && !document.hidden) loadPublicStats();
    }, 30000);
    checkSession();
    routeFromHash();
    var navLogout = $("navLogout");
    if (navLogout) navLogout.addEventListener("click", discordLogout);
    var dashLogout = $("dashLogout");
    if (dashLogout) dashLogout.addEventListener("click", discordLogout);
    window.addEventListener("hashchange", routeFromHash);
    closePalette();

    var logoutBtn = $("logoutBtn");
    if (logoutBtn) logoutBtn.addEventListener("click", discordLogout);

    var menuBtn = $("menuBtn");
    if (menuBtn) menuBtn.addEventListener("click", function () {
      var sidebar = $("sidebar");
      if (sidebar) sidebar.classList.toggle("open");
    });

    // Public shell: menu sheet + mobile bottom nav.
    ["menuBtnPublic", "mobileMenuBtn"].forEach(function (id) {
      var btn = $(id);
      if (btn) btn.addEventListener("click", function () { openSheet("menuSheet"); });
    });
    var menuClose = $("menuSheetClose");
    if (menuClose) menuClose.addEventListener("click", function () { closeSheet("menuSheet"); });
    document.querySelectorAll("#menuSheet a").forEach(function (a) {
      a.addEventListener("click", function () { closeSheet("menuSheet"); });
    });

    // Console shell: modules sheet, bottom bar, server switcher.
    var modulesBtn = $("consoleModulesBtn");
    if (modulesBtn) modulesBtn.addEventListener("click", function () {
      if (!document.querySelector("[data-sheet-module]")) buildNav();
      openSheet("modulesSheet");
    });
    var modulesClose = $("modulesSheetClose");
    if (modulesClose) modulesClose.addEventListener("click", function () { closeSheet("modulesSheet"); });
    var consoleSearch = $("consoleSearchBtn");
    if (consoleSearch) consoleSearch.addEventListener("click", openPalette);
    document.querySelectorAll("[data-console-nav]").forEach(function (btn) {
      btn.addEventListener("click", function () { navigate(btn.getAttribute("data-console-nav")); });
    });
    var switcher = $("serverSwitcher");
    if (switcher) switcher.addEventListener("click", function () { window.location.hash = "servers"; });

    // Shared dialog.
    var dlg = $("pnDialog");
    if (dlg) dlg.addEventListener("click", function (e) { if (e.target === dlg) closeDialog(); });
    var dlgClose = $("pnDialogClose");
    if (dlgClose) dlgClose.addEventListener("click", closeDialog);

    var backToTop = $("backToTop");
    if (backToTop) {
      show(backToTop, false);
      window.addEventListener("scroll", function () {
        show(backToTop, window.scrollY > 400);
      }, { passive: true });
      backToTop.addEventListener("click", function () {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }

    var globalSearch = $("globalSearch");
    if (globalSearch) {
      globalSearch.addEventListener("input", function () {
        var q = globalSearch.value.trim().toLowerCase();
        var nav = $("sideNav");
        if (!nav) return;
        nav.querySelectorAll("[data-module]").forEach(function (btn) {
          var match = !q || btn.textContent.toLowerCase().indexOf(q) !== -1;
          btn.style.display = match ? "" : "none";
        });
        nav.querySelectorAll(".side-group-label").forEach(function (label) {
          var el = label.nextElementSibling, any = false;
          while (el && !el.classList.contains("side-group-label")) {
            if (el.style.display !== "none") any = true;
            el = el.nextElementSibling;
          }
          label.style.display = any ? "" : "none";
        });
      });
      globalSearch.addEventListener("keydown", function (e) {
        if (e.key !== "Enter") return;
        var q = globalSearch.value.trim().toLowerCase();
        var match = MODULES.filter(function (m) {
          return m[1].toLowerCase().indexOf(q) !== -1 || m[0].indexOf(q) !== -1;
        })[0];
        if (match) {
          globalSearch.value = "";
          globalSearch.dispatchEvent(new Event("input"));
          navigate(match[0]);
        } else {
          toast("No module matches \"" + globalSearch.value + "\".", true);
        }
      });
    }

    var palette = $("palette");
    if (palette) palette.addEventListener("click", function (e) {
      if (e.target === palette) closePalette();
    });
    var paletteInput = $("paletteInput");
    if (paletteInput) {
      paletteInput.addEventListener("input", function () {
        state.paletteIndex = 0;
        drawPalette();
      });
      paletteInput.addEventListener("keydown", function (e) {
        var matches = paletteMatches();
        if (e.key === "ArrowDown") {
          e.preventDefault();
          state.paletteIndex = Math.min(state.paletteIndex + 1, matches.length - 1);
          drawPalette();
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          state.paletteIndex = Math.max(state.paletteIndex - 1, 0);
          drawPalette();
        } else if (e.key === "Enter") {
          e.preventDefault();
          var target = matches[state.paletteIndex] || matches[0];
          if (!target) return;
          closePalette();
          if (!state.connected) {
            state.pendingModule = target[0];
            window.location.hash = "servers";
            return;
          }
          showView("app");
          navigate(target[0]);
        } else if (e.key === "Escape") {
          closePalette();
        }
      });
    }

    document.addEventListener("keydown", function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (paletteOpen()) closePalette(); else openPalette();
      } else if (e.key === "Escape") {
        if (paletteOpen()) closePalette();
        closeDialog();
        closeAllSheets();
        var sidebarEl = $("sidebar");
        if (sidebarEl) sidebarEl.classList.remove("open");
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

/* ===== Quiet motion: reveal, progress, gentle parallax, explorer ===== */
(function () {
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function ready(fn) { if (document.readyState !== "loading") fn(); else document.addEventListener("DOMContentLoaded", fn); }
  var EXPLORER = {
    security: ["Security", "Anti-nuke, raid mode and automod that act before damage spreads.", [
      ["!antinuke", "Configure mass-action protection"], ["!raidmode", "Lock the server during a raid"],
      ["!panic", "Emergency lockdown"], ["!automod", "Bad words, links and spam filters"],
      ["!captcha", "Verification challenge"], ["!scamfilter", "Scam-link protection"]]],
    moderation: ["Moderation", "Every action logged with a case history your staff can trust.", [
      ["!ban", "Ban with reason and case"], ["!kick", "Remove a member"],
      ["!timeout", "Mute for a set duration"], ["!warn", "Warning with history"],
      ["!purge", "Bulk-delete messages"], ["!slowmode", "Limit message rate"]]],
    tickets: ["Tickets & Support", "Panels, claiming and transcripts without a separate bot.", [
      ["!ticketclaim", "Claim an open ticket"], ["!ticketclose", "Close with transcript"],
      ["!transcript", "Shareable HTML transcript"], ["!ticketadd", "Add a member to a ticket"],
      ["!faq", "Instant answers"], ["!ask", "Ask the support system"]]],
    music: ["Music", "A clean queue, soft by default, from Discord or the dashboard.", [
      ["!play", "Play or queue a track"], ["!skip", "Next track"],
      ["!queue", "See what is coming"], ["!nowplaying", "Current track"],
      ["!volume", "Set volume"], ["!loop", "Loop track or queue"]]],
    community: ["Community", "Leveling, economy and events that keep members around.", [
      ["!rank", "Level and XP card"], ["!balance", "Coins and wallet"],
      ["!daily", "Daily reward"], ["!gstart", "Start a giveaway"],
      ["!poll", "Quick poll"], ["!suggest", "Suggestion board"]]]
  };
  ready(function () {
    /* Command explorer tabs */
    var panel = document.getElementById("explorerPanel");
    var tabs = document.querySelectorAll(".explorer-tab");
    function drawExplorer(key) {
      var d = EXPLORER[key]; if (!d || !panel) return;
      panel.innerHTML = "<h3>" + d[0] + "</h3><p>" + d[1] + "</p>" +
        '<div class="explorer-cmds">' + d[2].map(function (c) {
          return '<div class="explorer-cmd"><code>' + c[0] + "</code><span>" + c[1] + "</span></div>";
        }).join("") + "</div>";
      tabs.forEach(function (t) {
        var on = t.getAttribute("data-explorer") === key;
        t.classList.toggle("active", on);
        t.setAttribute("aria-selected", on ? "true" : "false");
      });
    }
    tabs.forEach(function (t) {
      t.addEventListener("click", function () { drawExplorer(t.getAttribute("data-explorer")); });
    });
    drawExplorer("security");

    /* Scroll reveal — fade and a short rise, staggered lightly */
    var els = document.querySelectorAll(
      ".section-head,.module-card,.feature-card,.cmd-card,.step-card,.access-card," +
      ".show-panel,.explorer,.compare-wrap,.free-panel,.faq-item,.final-cta,.server-card,.tool-card");
    if (reduce || !("IntersectionObserver" in window)) {
      els.forEach(function (el) { el.classList.add("in"); });
    } else {
      els.forEach(function (el, i) {
        el.classList.add("reveal");
        el.style.transitionDelay = (i % 4) * 60 + "ms";
      });
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
        });
      }, { threshold: 0.1, rootMargin: "0px 0px -40px 0px" });
      els.forEach(function (el) { io.observe(el); });
    }

    /* Scroll progress + gentle hero parallax (max 12px) */
    var bar = document.getElementById("scrollProgress");
    var consoleCard = document.getElementById("liveConsole");
    var ticking = false;
    function onScroll() {
      if (ticking) return; ticking = true;
      requestAnimationFrame(function () {
        ticking = false;
        var doc = document.documentElement;
        var max = doc.scrollHeight - innerHeight;
        if (bar) bar.style.width = (max > 0 ? Math.min(100, scrollY / max * 100) : 0) + "%";
        if (consoleCard && !reduce && scrollY < innerHeight) {
          consoleCard.style.transform = "translateY(" + Math.min(12, scrollY * 0.03) + "px)";
        }
      });
    }
    addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  });
})();
