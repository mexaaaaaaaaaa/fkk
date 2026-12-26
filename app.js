// Petalnodes Bot Dashboard — part 1 of 5 (loaded in order, shared scope).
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

  // User-id fields render as the person's real name (+ avatar and
  // @username), never the raw Discord ID. The bot API enriches rows
  // with <prefix>_name/<prefix>_username/<prefix>_avatar_url (or the
  // username/display_name/avatar_url trio for user_id); when a name is
  // truly unavailable the cell says "Unknown user", not a snowflake.
  var USER_ID_FIELDS = {
    user_id: ["User", ["display_name", "username", "name"],
      "username", "avatar_url"],
    moderator_id: ["Moderator", ["moderator_name", "moderator_username"],
      "moderator_username", "moderator_avatar_url"],
    claimed_by: ["Claimed by", ["claimed_by_name", "claimed_by_username"],
      "claimed_by_username", "claimed_by_avatar_url"],
    closed_by: ["Closed by", ["closed_by_name", "closed_by_username"],
      "closed_by_username", "closed_by_avatar_url"],
    member_id: ["Member", ["member_name", "member_username"],
      "member_username", "member_avatar_url"],
    inviter_id: ["Invited by", ["inviter_name", "inviter_username"],
      "inviter_username", "inviter_avatar_url"],
    actor_id: ["Actor", ["actor_name", "actor_username"],
      "actor_username", "actor_avatar_url"],
    target_id: ["Target", ["target_name", "target_username"],
      "target_username", "target_avatar_url"],
    owner_id: ["Owner", ["owner_name", "owner_username"],
      "owner_username", "owner_avatar_url"],
    host_id: ["Host", ["host_name", "host_username"],
      "host_username", "host_avatar_url"],
    ticket_owner_id: ["Ticket owner",
      ["ticket_owner_name", "ticket_owner_username"],
      "ticket_owner_username", "ticket_owner_avatar_url"]
  };
  var TABLE_LABELS = { channel_id: "Channel", role_id: "Role",
    created_at: "Created", claimed_at: "Claimed", closed_at: "Closed",
    joined_at: "Joined", left_at: "Left", ends_at: "Ends" };
  function userCellHTML(row, key) {
    var spec = USER_ID_FIELDS[key];
    if (!spec) return null;
    var id = row[key];
    if (id === null || id === undefined || id === "") return "—";
    var name = null;
    for (var i = 0; i < spec[1].length; i++) {
      if (row[spec[1][i]]) { name = String(row[spec[1][i]]); break; }
    }
    if (!name) return "Unknown user";
    var username = row[spec[2]] ? String(row[spec[2]]) : null;
    var avatar = typeof avatarHTML === "function"
      ? avatarHTML(row[spec[3]], name) : "";
    var sub = username && username !== name
      ? ' <span class="pn-muted">@' + esc(username) + "</span>" : "";
    return '<span class="pn-user-cell">' + avatar + "<span>" +
      esc(name) + sub + "</span></span>";
  }
  function isEnrichmentKey(k, rows) {
    if (k === "guild_id" || k === "username" || k === "display_name" ||
        k === "avatar_url" || k === "avatar" || k === "in_guild" ||
        /_username$/.test(k) || /_avatar_url$/.test(k)) return true;
    // <prefix>_name is shown through its id column, not as its own.
    var m = k.match(/^(.+)_name$/);
    if (m) {
      var idKeys = [m[1] + "_id", m[1] + "_by", m[1]];
      return rows.some(function (r) {
        return isObj(r) && idKeys.some(function (ik) {
          return ik in r && USER_ID_FIELDS[ik];
        });
      });
    }
    return false;
  }
  // Generic table from row objects. cols: [{key,label,format?}] or inferred.
  // Long lists are render-capped: building thousands of rows at once
  // freezes low-end phones, so only the first MAX_TABLE_ROWS render and
  // the note says exactly how many exist (search/filter narrows first).
  var MAX_TABLE_ROWS = 200;
  function tableHTML(rows, cols) {
    if (!rows.length) return "";
    var totalRows = rows.length;
    if (totalRows > MAX_TABLE_ROWS) rows = rows.slice(0, MAX_TABLE_ROWS);
    if (!cols) {
      var seen = {};
      cols = [];
      rows.forEach(function (r) {
        if (isObj(r)) Object.keys(r).forEach(function (k) {
          if (seen[k] || cols.length >= 8 || isEnrichmentKey(k, rows)) return;
          seen[k] = 1;
          cols.push({ key: k, label: (USER_ID_FIELDS[k] &&
            USER_ID_FIELDS[k][0]) || TABLE_LABELS[k] ||
            k.replace(/_/g, " ") });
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
        var userCell = userCellHTML(row, c.key);
        if (userCell !== null) return "<td>" + userCell + "</td>";
        if (c.key === "channel_id" && row.channel_name) {
          return "<td>" + esc(row.channel_name) + "</td>";
        }
        if (c.key === "role_id" && row.role_name) {
          return "<td>" + esc(row.role_name) + "</td>";
        }
        if (/(_at|_time|timestamp|date|ends|created|last_)/i.test(c.key) && v) return "<td>" + esc(fmtDate(v)) + "</td>";
        var text = cellText(v);
        return '<td title="' + esc(text) + '">' + esc(text) + "</td>";
      }).join("") + "</tr>";
    }).join("");
    return '<div class="pn-table-wrap"><table><thead><tr>' + head +
      "</tr></thead><tbody>" + body + "</tbody></table></div>" +
      (totalRows > MAX_TABLE_ROWS
        ? '<p class="pn-table-note">Showing first ' + MAX_TABLE_ROWS +
          " of " + fmtNum(totalRows) +
          " rows. Use search or filters to narrow the list.</p>"
        : "");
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
    // Retry with exponential backoff + jitter, GET only (idempotent):
    // network drops and transient 502/503/504 retry up to twice; a 429
    // retries once after the server's Retry-After (capped). A response
    // for a module/server the user already left is never retried.
    function attempt(n) {
      var controller = typeof AbortController !== "undefined"
        ? new AbortController() : null;
      var timer = controller
        ? setTimeout(function () { controller.abort(); }, 20000) : null;
      return fetch(consoleProxyUrl(path, params),
        controller ? { signal: controller.signal } : undefined)
      .then(function (res) {
        if (timer) clearTimeout(timer);
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (selectedGuildId() !== guildId || state.navSeq !== seq) throw staleError();
          if (!res.ok) {
            var err = new Error(apiError(res.status, data));
            err.status = res.status;
            err.retryAfter = Number(res.headers &&
              res.headers.get && res.headers.get("Retry-After")) || 0;
            throw err;
          }
          if (!API_NO_CACHE[path]) {
            apiCache[cacheKey] = { exp: Date.now() + API_CACHE_TTL_MS, data: data };
          }
          return data;
        });
      }, function () {
        if (timer) clearTimeout(timer);
        throw new Error("Could not reach the dashboard server. Please try again.");
      }).catch(function (err) {
        if (err && err.stale) throw err;
        if (selectedGuildId() !== guildId || state.navSeq !== seq) throw staleError();
        var status = err && err.status;
        var retryable = !status || status === 502 || status === 503 ||
          status === 504 || (status === 429 && n === 0);
        if (!retryable || n >= 2) throw err;
        var wait = status === 429
          ? Math.min(Math.max(err.retryAfter || 1, 1), 5) * 1000
          : 400 * Math.pow(2, n) + Math.random() * 250;
        return new Promise(function (resolve) {
          setTimeout(resolve, wait);
        }).then(function () { return attempt(n + 1); });
      });
    }
    var promise = attempt(0);
    apiInflight[key] = promise;
    promise.catch(function () {}).then(function () {
      if (apiInflight[key] === promise) delete apiInflight[key];
    });
    return promise;
  }
  var apiPostInflight = {};
  var lastClickedButton = null;
  var lastClickedAt = 0;
  if (typeof document !== "undefined") {
    document.addEventListener("click", function (e) {
      var btn = e.target && e.target.closest
        ? e.target.closest("button") : null;
      if (btn) { lastClickedButton = btn; lastClickedAt = Date.now(); }
    }, true);
  }
  function markButtonBusy() {
    var btn = lastClickedButton;
    if (!btn || Date.now() - lastClickedAt > 1500 ||
        !document.contains(btn) || btn.disabled) return null;
    btn.dataset.pnBusy = String((Number(btn.dataset.pnBusy) || 0) + 1);
    btn.disabled = true;
    btn.setAttribute("aria-busy", "true");
    lastClickedAt = Date.now();
    return btn;
  }
  function clearButtonBusy(btn) {
    if (!btn) return;
    var left = (Number(btn.dataset.pnBusy) || 1) - 1;
    if (left > 0) { btn.dataset.pnBusy = String(left); return; }
    delete btn.dataset.pnBusy;
    btn.disabled = false;
    btn.removeAttribute("aria-busy");
  }
  function apiPost(path, body) {
    // Duplicate prevention: an identical POST already in flight (double
    // tap, Enter + click) shares that request instead of saving twice.
    // POSTs are never auto-retried: they are not idempotent.
    var dedupeKey = selectedGuildId() + "|" + path + "|" +
      JSON.stringify(body || {});
    if (apiPostInflight[dedupeKey]) return apiPostInflight[dedupeKey];
    var busyBtn = markButtonBusy();
    var promise = fetch(consoleProxyUrl(path), {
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
    apiPostInflight[dedupeKey] = promise;
    promise.catch(function () {}).then(function () {
      if (apiPostInflight[dedupeKey] === promise) {
        delete apiPostInflight[dedupeKey];
      }
      clearButtonBusy(busyBtn);
    });
    return promise;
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
    var channels = Array.isArray(cfg) ? cfg : ((cfg && cfg.channels) || []);
    if (!channels.length) return '<option value="">No channels available</option>';
    var groups = {}, order = [];
    channels.forEach(function (c) {
      var cat = c.category || "Channels";
      if (!groups[cat]) { groups[cat] = []; order.push(cat); }
      groups[cat].push(c);
    });
    return order.map(function (cat) {
      return '<optgroup label="' + esc(cat) + '">' + groups[cat].map(function (c) {
        var blocked = c.can_send === false;
        return '<option value="' + esc(c.id) + '"' +
          (String(c.id) === String(selected) ? " selected" : "") +
          (blocked ? " disabled" : "") + ">#" + esc(c.name) +
          (blocked ? " (bot cannot post here)" : "") + "</option>";
      }).join("") + "</optgroup>";
    }).join("");
  }
  // Search box filters a channel <select> by channel/category name.
  function wireChannelSearch(inputId, selectId) {
    var input = $(inputId), select = $(selectId);
    if (!input || !select) return;
    input.addEventListener("input", function () {
      var q = input.value.trim().toLowerCase();
      Array.prototype.forEach.call(select.querySelectorAll("optgroup"), function (g) {
        var any = false;
        Array.prototype.forEach.call(g.querySelectorAll("option"), function (o) {
          var show = !q || o.textContent.toLowerCase().indexOf(q) !== -1 ||
            g.label.toLowerCase().indexOf(q) !== -1;
          o.hidden = !show; if (show) any = true;
        });
        g.hidden = !any;
      });
    });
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
  var dialogReturnFocus = null;
  function openDialog(title, bodyHTML, buttons) {
    var dlg = $("pnDialog");
    if (!dlg) return;
    dialogReturnFocus = document.activeElement;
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
    var wasOpen = dlg && !dlg.hidden;
    if (dlg) show(dlg, false);
    document.body.style.overflow = "";
    if (wasOpen && dialogReturnFocus &&
        document.contains(dialogReturnFocus) &&
        dialogReturnFocus.focus) dialogReturnFocus.focus();
    dialogReturnFocus = null;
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


