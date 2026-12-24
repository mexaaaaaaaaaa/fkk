// Petalnodes Bot Dashboard
// Public landing page about the bot (live stats when available, static features/
// commands) plus a token-protected admin app with one module per sidebar item.
// Every number shown in the admin app comes from the bot API; nothing is
// invented, and every button is wired to a real action.
(function () {
  "use strict";

  var DEFAULT_API_URL = "/botapi";
  var LS_URL = "petalApiUrl";
  var LS_TOKEN = "petalApiToken";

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
      ".pn-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px}",
      ".pn-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}",
      ".pn-field{display:flex;flex-direction:column;gap:6px;margin-bottom:12px}",
      ".pn-field label{font-weight:600;font-size:14px}",
      ".pn-input{width:100%;padding:10px 12px;border:1px solid var(--line,#EBDCC8);border-radius:10px;background:var(--card,#fff);color:inherit;font:inherit;box-sizing:border-box}",
      ".pn-muted{opacity:.75;font-size:14px}",
      ".pn-table-wrap{overflow-x:auto}",
      ".pn-nav-item{display:block;width:100%;text-align:left;background:none;border:0;color:inherit;font:inherit;padding:9px 12px;border-radius:10px;cursor:pointer}",
      ".pn-nav-item:hover{background:rgba(232,93,138,.12)}",
      ".pn-nav-item.active{background:rgba(232,93,138,.18);font-weight:700}",
      ".pn-toast{background:var(--card,#fff);color:inherit;border:1px solid var(--line,#EBDCC8);border-left:4px solid #2E9E5B;border-radius:12px;padding:12px 16px;margin-top:10px;box-shadow:0 8px 24px rgba(0,0,0,.12);max-width:360px}",
      ".pn-toast.error{border-left-color:#C0392B}",
      ".pn-embed-preview{border-left:4px solid #E85D8A;background:rgba(0,0,0,.04);border-radius:8px;padding:14px 16px;white-space:pre-wrap;word-break:break-word}",
      ".pn-embed-preview img{max-width:100%;border-radius:8px;margin-top:10px}",
      ".pn-toggle-row{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 0}",
      ".pn-section-title{margin:22px 0 12px}",
      ".pn-palette-item{display:block;width:100%;text-align:left;background:none;border:0;color:inherit;font:inherit;padding:10px 12px;border-radius:8px;cursor:pointer}",
      ".pn-palette-item.active,.pn-palette-item:hover{background:rgba(232,93,138,.15)}"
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
    return '<span class="badge"' + (ok === true ? ' style="background:#DFF3E6;color:#1E7A46"' :
      ok === false ? ' style="background:#FBE3E0;color:#B03A2E"' : "") + ">" + esc(text) + "</span>";
  }
  function switchHTML(attrs, checked, label) {
    return '<label class="switch" aria-label="' + esc(label || "Toggle") +
      '"><input type="checkbox" ' + attrs + (checked ? " checked" : "") +
      '><span class="slider"></span></label>';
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
        return "<td>" + esc(cellText(v)) + "</td>";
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
    overview: null,
    currentModule: "overview",
    paletteIndex: 0,
    user: null,          // Discord user from /api/auth/me (public dashboard)
    guilds: null,        // manageable servers from /api/guilds
    currentGuild: null,  // server open in the setup form
    guildConfig: null
  };

  // Bot invite link. Static page, so the bot application client id is
  // written here directly; update it if the bot application ever changes.
  var BOT_INVITE_URL = "https://discord.com/oauth2/authorize?client_id=1566821386130030642&permissions=8&scope=bot%20applications.commands";

  function apiBase() {
    var input = $("apiUrl");
    var v = (input && input.value.trim()) || localStorage.getItem(LS_URL) || DEFAULT_API_URL;
    return v.replace(/\/+$/, "");
  }
  function apiToken() {
    var input = $("dashToken");
    return (input && input.value.trim()) || localStorage.getItem(LS_TOKEN) || "";
  }
  function apiError(status, data) {
    if (status === 401 || status === 403) return "Invalid dashboard token. Please check the token and try again.";
    if (data && data.error) return String(data.error);
    if (data && data.message) return String(data.message);
    return "Request failed (HTTP " + status + ").";
  }
  function apiGet(path) {
    return fetch(apiBase() + path, {
      headers: { "X-Dashboard-Token": apiToken() }
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) throw new Error(apiError(res.status, data));
        return data;
      });
    }, function () { throw new Error("Could not reach the bot API. Check the API URL and that the bot is running."); });
  }
  function apiPost(path, body) {
    return fetch(apiBase() + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Dashboard-Token": apiToken() },
      body: JSON.stringify(body || {})
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) throw new Error(apiError(res.status, data));
        return data;
      });
    }, function () { throw new Error("Could not reach the bot API. Check the API URL and that the bot is running."); });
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
    if (state.config && !force) return Promise.resolve(state.config);
    return apiGet("/api/config").then(function (cfg) { state.config = cfg; return cfg; });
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
    ["Music", "!play !skip !queue !nowplaying !volume !loop !shuffle !leave"],
    ["Owner", "!wipeall !testwelcome !backupdb !serverrestore !np"]
  ];

  function renderPublicStatic() {
    var feats = $("featuresGrid");
    if (feats) feats.innerHTML = STATIC_FEATURES.map(function (f) {
      return '<div class="card"><h3>' + esc(f[0]) + '</h3><p class="pn-muted">' + esc(f[1]) + "</p></div>";
    }).join("");
    var cmds = $("commandsPreview");
    if (cmds) cmds.innerHTML = STATIC_COMMANDS.map(function (c) {
      return '<div class="card"><h3>' + esc(c[0]) + '</h3><p class="pn-muted">' + esc(c[1]) + "</p></div>";
    }).join("");
  }

  function loadPublicStats() {
    var wrap = $("publicStats");
    if (!wrap) return;
    wrap.innerHTML = skeletonHTML(4);
    // No token header on purpose: /api/stats is the public endpoint.
    fetch(apiBase() + "/api/stats").then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    }).then(function (d) {
      var g = isObj(d.guild) ? d.guild : {};
      var pick = function () {
        for (var i = 0; i < arguments.length; i++) {
          if (arguments[i] !== null && arguments[i] !== undefined) return arguments[i];
        }
        return null;
      };
      var cards = "";
      var add = function (label, v) { if (v !== null) cards += statCard(label, fmtNum(v)); };
      add("Members", pick(d.members, g.members));
      add("Channels", pick(d.channels, g.channels));
      add("Roles", pick(d.roles, g.roles));
      add("Commands", pick(d.commands, d.commands_total));
      add("Open tickets", pick(d.open_tickets));
      add("Boost level", pick(d.boost_level, g.boost_level));
      if (!cards) throw new Error("empty");
      var guildName = typeof d.guild === "string" ? d.guild : g.name;
      wrap.innerHTML =
        '<p style="margin-bottom:12px">' +
        (d.online ? badge("Bot online", true) : badge("Bot starting up", false)) +
        (guildName ? ' <span class="pn-muted">' + esc(guildName) + "</span>" : "") +
        '</p><div class="stat-grid">' + cards + "</div>";
    }).catch(function () {
      wrap.innerHTML = emptyHTML("Live statistics unavailable");
    });
  }

  // ------------------------------------------------------------ view routing
  function showView(name) {
    show($("publicView"), name === "public");
    show($("dashView"), name === "dash");
    show($("loginView"), name === "login");
    show($("appView"), name === "app");
    window.scrollTo(0, 0);
  }
  function isControlRoute() { return /^#control([/?]|$)/.test(window.location.hash); }
  function clearHash() {
    if (window.location.hash) history.replaceState(null, "", window.location.pathname + window.location.search);
  }
  // Parses "#servers", "#verify?guild=123", "#verify/123", "#verify-done".
  function parseHash() {
    var hash = window.location.hash.replace(/^#/, "");
    var q = hash.indexOf("?");
    var path = q >= 0 ? hash.slice(0, q) : hash;
    var params = new URLSearchParams(q >= 0 ? hash.slice(q + 1) : "");
    var parts = path.split("/");
    return { route: parts[0], arg: parts[1] || params.get("guild") || "", params: params };
  }
  function routeFromHash() {
    if (isControlRoute()) {
      if (state.connected) { showView("app"); return; }
      showView("login");
      var saved = localStorage.getItem(LS_TOKEN);
      if (saved && !state.autoTried) { state.autoTried = true; connect(); }
      return;
    }
    var parsed = parseHash();
    if (parsed.route === "servers") {
      showView("dash");
      renderServersView(parsed.params.get("error"));
    } else if (parsed.route === "verify") {
      showView("dash");
      renderVerifyView(parsed.arg);
    } else if (parsed.route === "verify-done") {
      showView("dash");
      renderVerifyDoneView();
    } else {
      showView("public");
      // In-page anchors (#features, #commands, #top, #systems): scroll to
      // the section instead of snapping back to the top.
      if (["features", "commands", "systems", "top"].indexOf(parsed.route) !== -1) {
        var target = $(parsed.route);
        if (target) target.scrollIntoView();
      }
    }
  }
  function loginError(message) {
    var el = $("loginError");
    if (!el) { if (message) toast(message, true); return; }
    el.textContent = message || "";
    show(el, !!message);
  }

  function apiBaseOk(v) {
    if (/^\/(?!\/)/.test(v)) return true;               // same-origin path, e.g. /botapi
    if (/^https:\/\//.test(v)) return true;
    return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(v);
  }
  function connect() {
    var baseInput = $("apiUrl"), tokenInput = $("dashToken");
    if (!apiBase()) { loginError("Please enter the bot API URL."); return; }
    if (!apiBaseOk(apiBase())) {
      loginError("Use /botapi, an https:// API address, or http://localhost. The dashboard token is not sent to plain-http addresses.");
      return;
    }
    if (!apiToken()) { loginError("Please enter your dashboard token."); return; }
    loginError("");
    var btn = $("connectBtn");
    if (btn) { btn.disabled = true; btn.textContent = "Connecting..."; }
    apiGet("/api/config").then(function (cfg) {
      state.config = cfg;
      state.connected = true;
      localStorage.setItem(LS_URL, apiBase());
      localStorage.setItem(LS_TOKEN, apiToken());
      var sn = $("serverName");
      if (sn) sn.textContent = cfg.guild || "Petalnodes";
      if (!isControlRoute()) history.replaceState(null, "", "#control");
      showView("app");
      buildNav();
      navigate("overview");
      if (cfg.write_enabled === false) {
        toast("Connected, but saving is disabled: DASHBOARD_TOKEN is not set in the bot .env file.", true);
      } else {
        toast("Connected to " + (cfg.guild || "the bot") + ".");
      }
    }).catch(function (err) {
      state.connected = false;
      loginError(err.message);
    }).then(function () {
      if (btn) { btn.disabled = false; btn.textContent = "Connect"; }
    });
    void baseInput; void tokenInput;
  }

  function logout() {
    localStorage.removeItem(LS_TOKEN);
    state.connected = false;
    state.config = null;
    state.overview = null;
    var t = $("dashToken");
    if (t) t.value = "";
    loginError("");
    state.autoTried = false;
    clearHash();
    showView("public");
    loadPublicStats();
    toast("Logged out.");
  }


  // ------------------------------------------------- public bot dashboard
  // Discord OAuth login, server selector and per-server setup. All calls go
  // to the Vercel serverless functions under /api; the browser never sees a
  // Discord token or the dashboard token.
  function dashFetch(path, options) {
    var opts = options || {};
    opts.headers = Object.assign({ "Content-Type": "application/json" }, opts.headers || {});
    if (opts.body && typeof opts.body !== "string") opts.body = JSON.stringify(opts.body);
    return fetch(path, opts).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) {
          var err = new Error((data && data.error) || ("Request failed (HTTP " + res.status + ")."));
          err.status = res.status;
          throw err;
        }
        return data;
      });
    }, function () { throw new Error("Network error. Please check your connection and try again."); });
  }

  function updateUserNav() {
    var user = state.user;
    [["navUser", "navUserAvatar", "navUserName", "navLogin", "navServers"],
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
    dashFetch("/api/auth/logout", { method: "POST" }).catch(function () {}).then(function () {
      state.user = null;
      state.guilds = null;
      state.currentGuild = null;
      updateUserNav();
      clearHash();
      showView("public");
      toast("Logged out.");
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
    }).then(function (guilds) {
      if (!guilds) return;
      if (!Array.isArray(guilds)) throw new Error("Could not load your servers.");
      state.guilds = guilds;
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
        '<div class="server-grid">' + guilds.map(function (g) {
          var members = g.member_count !== null && g.member_count !== undefined
            ? fmtNum(g.member_count) + " members" : "Members unknown";
          return '<article class="card server-card">' + guildIconHTML(g, 56) +
            '<h3>' + esc(g.name) + "</h3>" +
            '<p class="pn-muted">' + esc(members) + "</p>" +
            (g.bot_present
              ? '<p>' + badge("Bot added", true) + "</p>" +
                '<button type="button" class="btn btn-primary btn-block" data-setup-guild="' + esc(g.id) + '">Set up bot</button>'
              : '<p>' + badge("Bot not added", false) + "</p>" +
                '<a class="btn btn-ghost btn-block" target="_blank" rel="noopener" href="' + BOT_INVITE_URL +
                "&guild_id=" + esc(g.id) + '&disable_guild_select=true">Add bot to this server</a>') +
            "</article>";
        }).join("") + "</div>";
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
    ["commands", "Commands channel"], ["tickets", "Tickets channel"],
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

  function drawGuildSetupForm(guild, cfg) {
    var content = $("dashContent");
    var channelsAvailable = Array.isArray(cfg.channels_available) ? cfg.channels_available
      : (Array.isArray(cfg.channels_list) ? cfg.channels_list : []);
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
      '<p><button type="button" class="btn btn-ghost btn-sm" id="setupBack">Back to servers</button></p>' +
      '<div class="dash-head dash-head--row">' + guildIconHTML(guild, 56) +
      "<div><h1>" + esc(guild.name) + '</h1><p class="pn-muted">Bot setup for this server</p></div></div>' +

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
      '<textarea class="pn-input" id="setupWelcome" rows="4" placeholder="Welcome to the server!">' +
      esc(cfg.welcome_message || cfg.welcome_text || "") + "</textarea>" +
      '<p class="pn-muted">Sent when a new member joins. Leave empty to keep the current message.</p></div></div>' +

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

    $("setupBack").addEventListener("click", function () { renderServersView(); });

    $("setupAutoDetect").addEventListener("click", function () {
      var btn = $("setupAutoDetect");
      btn.disabled = true;
      btn.textContent = "Detecting...";
      dashFetch("/api/guild-setup", {
        method: "POST",
        body: { guild_id: guild.id, action: "auto_detect" }
      }).then(function (data) {
        toast((data && data.message) || "Channels auto-detected.");
        renderGuildSetup(guild);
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
      dashFetch("/api/guild-config", {
        method: "POST",
        body: {
          guild_id: guild.id,
          nickname: $("setupNickname").value.trim(),
          avatar_url: $("setupAvatar").value.trim(),
          welcome_message: $("setupWelcome").value,
          channels: channels,
          features: featureState
        }
      }).then(function (data) {
        toast((data && data.message) || "Settings saved for " + guild.name + ".");
      }).catch(function (err) {
        toast(err.message, true);
      }).then(function () {
        btn.disabled = false;
        btn.textContent = "Save settings";
      });
    });
  }

  function renderVerifyView(guildId) {
    var content = $("dashContent");
    if (!content) return;
    var valid = /^\d{5,25}$/.test(guildId || "");
    content.innerHTML =
      '<div class="card dash-card-center"><h1>Verify with Discord</h1>' +
      '<p class="pn-muted">Connect your Discord account to verify yourself in this server. ' +
      "Discord will ask you to approve access, and the approval screen shows exactly what is shared: " +
      "your Discord profile, your server list, and permission for the bot to add you to servers " +
      "(this is how verification and member restore work). Nothing is hidden, and you can remove " +
      "this access any time in Discord under Settings, then Authorized Apps.</p>" +
      (valid
        ? '<p style="margin-top:18px"><a class="btn btn-primary btn-lg" href="/api/auth/login?guild=' +
          esc(guildId) + '">Verify with Discord</a></p>'
        : '<p class="login-error" role="alert">This verification link is missing its server. ' +
          "Please use the verify button inside the Discord server again.</p>") +
      "</div>";
  }

  function renderVerifyDoneView() {
    var content = $("dashContent");
    if (!content) return;
    checkSession();
    content.innerHTML =
      '<div class="card dash-card-center"><h1>Verification complete</h1>' +
      '<p class="pn-muted">Your Discord account is connected and verified. ' +
      "You can close this tab and return to the server. " +
      "If the server ever needs to restore its members, the bot can add you back automatically.</p>" +
      '<p style="margin-top:18px"><a class="btn btn-primary btn-lg" href="#servers">Go to my servers</a></p></div>';
  }

  // ---------------------------------------------------------------- modules
  var MODULES = [
    ["overview", "Overview"], ["bot", "Bot"], ["commands", "Commands"],
    ["features", "Features"], ["tickets", "Tickets"], ["welcome", "Welcome"],
    ["embeds", "Embeds"], ["moderation", "Moderation"], ["security", "Security"],
    ["automod", "Automod"], ["roles", "Roles"], ["leveling", "Leveling"],
    ["giveaways", "Giveaways"], ["suggestions", "Suggestions"], ["logs", "Logs"],
    ["analytics", "Analytics"], ["economy", "Economy"], ["automations", "Automations"],
    ["backups", "Backups"], ["ai", "AI"], ["settings", "Settings"]
  ];

  function buildNav() {
    var nav = $("sideNav");
    if (!nav) return;
    nav.innerHTML = MODULES.map(function (m) {
      return '<button type="button" class="pn-nav-item" data-module="' + esc(m[0]) + '">' +
        esc(m[1]) + "</button>";
    }).join("");
    nav.querySelectorAll("[data-module]").forEach(function (btn) {
      btn.addEventListener("click", function () { navigate(btn.getAttribute("data-module")); });
    });
  }

  function navigate(moduleId) {
    var found = MODULES.filter(function (m) { return m[0] === moduleId; })[0];
    if (!found) moduleId = "overview", found = MODULES[0];
    state.currentModule = moduleId;
    var title = $("pageTitle");
    if (title) title.textContent = found[1];
    var nav = $("sideNav");
    if (nav) nav.querySelectorAll("[data-module]").forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-module") === moduleId);
    });
    var sidebar = $("sidebar");
    if (sidebar) sidebar.classList.remove("open");
    var content = $("pageContent");
    if (!content) return;
    content.innerHTML = skeletonHTML(4);
    var render = RENDERERS[moduleId] || renderOverview;
    Promise.resolve().then(function () { return render(content); }).catch(function (err) {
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
  function stillOn(moduleId) { return state.currentModule === moduleId; }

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

  function renderOverview(content) {
    return apiGet("/api/overview").then(function (d) {
      if (!stillOn("overview")) return;
      state.overview = d;
      var html = overviewCards(d);
      var feats = pickArray(d, ["features"]);
      if (feats.length) {
        html += '<h3 class="pn-section-title">Features</h3><div class="pn-grid">' + feats.map(function (f) {
          return '<div class="card"><div class="pn-row" style="justify-content:space-between"><strong>' +
            esc(f.name || f.key) + "</strong>" + badge(f.enabled ? "On" : "Off", !!f.enabled) +
            '</div><p class="pn-muted">' + esc(f.description || "") + "</p></div>";
        }).join("") + "</div>";
      }
      var cases = pickArray(d, ["recent_cases"]);
      html += '<h3 class="pn-section-title">Recent moderation cases</h3>' +
        (cases.length ? tableHTML(cases) : emptyHTML("No recent moderation cases."));
      var tickets = pickArray(d, ["recent_tickets"]);
      html += '<h3 class="pn-section-title">Recent tickets</h3>' +
        (tickets.length ? tableHTML(tickets) : emptyHTML("No recent tickets."));
      content.innerHTML = html;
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
      content.innerHTML =
        '<div class="pn-row" style="margin-bottom:14px">' +
        '<input class="pn-input" id="cmdSearch" type="search" placeholder="Search commands..." style="flex:2 1 220px;width:auto">' +
        '<select class="pn-input" id="cmdCategory" style="flex:1 1 180px;width:auto">' +
        '<option value="">All categories</option>' +
        categories.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + "</option>"; }).join("") +
        "</select></div>" +
        '<p class="pn-muted" id="cmdCount" style="margin-bottom:10px"></p><div id="cmdTable"></div>';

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
    // Transcripts load through the same /botapi proxy with the admin
    // token header (apiGet). A transcripts failure must not hide the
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
      content.innerHTML = cards + ticketsHTML + transcriptsSection(both[1]);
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
        ["ban", "kick", "timeout", "warn", "unban", "untimeout"].map(function (a) {
          return '<option value="' + a + '">' + a + "</option>";
        }).join("") + "</select></div>" +
        '<div class="pn-field"><label for="modUser">User ID</label>' +
        '<input class="pn-input" id="modUser" inputmode="numeric" placeholder="Discord user ID"></div>' +
        '<div class="pn-field"><label for="modReason">Reason</label>' +
        '<input class="pn-input" id="modReason" placeholder="Reason (optional)"></div>' +
        '<div class="pn-field"><label for="modDuration">Duration (minutes, timeout/tempban)</label>' +
        '<input class="pn-input" id="modDuration" type="number" min="0" placeholder="e.g. 60"></div></div>' +
        '<button type="button" class="btn btn-danger" id="modSubmit">Apply action</button></div>' +
        '<h3 class="pn-section-title">Cases</h3>' +
        (cases.length ? tableHTML(cases) : emptyHTML("No moderation cases found."));
      $("modSubmit").addEventListener("click", function () {
        var action = $("modAction").value;
        var userId = $("modUser").value.trim();
        if (!userId) { toast("Enter a user ID first.", true); return; }
        if (!window.confirm("Apply " + action + " to user " + userId + "?")) return;
        var duration = $("modDuration").value === "" ? null : Number($("modDuration").value);
        postToast("/api/moderation/action", {
          action: action, user_id: userId,
          reason: $("modReason").value.trim(), duration: duration
        }, "Action applied: " + action + ".")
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

  function renderSecurity(content) {
    return getConfig(true).then(function (cfg) {
      if (!stillOn("security")) return;
      var an = isObj(cfg.antinuke) ? cfg.antinuke : {};
      content.innerHTML = '<div class="pn-grid">' +
        '<div class="card"><div class="pn-toggle-row"><strong>Anti-nuke</strong>' +
        switchHTML('id="secAntinuke"', !!an.enabled, "Anti-nuke") + "</div>" +
        '<p class="pn-muted">Stops mass channel/role deletions and mass bans.</p>' +
        '<div class="pn-field" style="margin-top:10px"><label for="secLimit">Action limit</label>' +
        '<input class="pn-input" id="secLimit" type="number" min="2" max="20" value="' +
        esc(an.limit === undefined ? 3 : an.limit) + '"></div>' +
        '<button type="button" class="btn btn-primary" id="secAntinukeSave">Save anti-nuke</button></div>' +
        toggleCard("Captcha verification", "New members must complete captcha verification.", "secCaptcha", cfg.captcha) +
        toggleCard("Raid mode", "Locks the server down during a raid.", "secRaidmode", cfg.raidmode) +
        "</div>";
      function saveAntinuke() {
        var limit = Number($("secLimit").value) || 3;
        return postToast("/api/config/antinuke",
          { enabled: $("secAntinuke").checked, limit: limit }, "Anti-nuke settings saved.")
          .then(function () {
            if (state.config) state.config.antinuke = { enabled: $("secAntinuke").checked, limit: limit };
          });
      }
      $("secAntinukeSave").addEventListener("click", function () { saveAntinuke().catch(function () {}); });
      $("secAntinuke").addEventListener("change", function () {
        saveAntinuke().catch(function () { $("secAntinuke").checked = !$("secAntinuke").checked; });
      });
      $("secCaptcha").addEventListener("change", function () {
        var on = $("secCaptcha").checked;
        postToast("/api/config/captcha", { enabled: on }, "Captcha " + (on ? "enabled." : "disabled."))
          .then(function () { if (state.config) state.config.captcha = on; })
          .catch(function () { $("secCaptcha").checked = !on; });
      });
      $("secRaidmode").addEventListener("change", function () {
        var on = $("secRaidmode").checked;
        if (on && !window.confirm("Enable raid mode? This locks the server down.")) {
          $("secRaidmode").checked = false; return;
        }
        postToast("/api/config/raidmode", { enabled: on }, "Raid mode " + (on ? "enabled." : "disabled."))
          .then(function () { if (state.config) state.config.raidmode = on; })
          .catch(function () { $("secRaidmode").checked = !on; });
      });
    });
  }

  function renderAutomod(content) {
    return getConfig(true).then(function (cfg) {
      if (!stillOn("automod")) return;
      var am = isObj(cfg.automod) ? cfg.automod : {};
      content.innerHTML = '<div class="pn-grid">' +
        toggleCard("Automod", "Master switch for automatic moderation.", "amEnabled", am.enabled) +
        toggleCard("Anti-link", "Block links posted by members.", "amAntilink", am.antilink) +
        toggleCard("Anti-invite", "Block Discord invite links.", "amAntiinvite", am.antiinvite) +
        "</div>" +
        '<div class="card" style="margin-top:14px"><div class="pn-field">' +
        '<label for="amBadwords">Bad words (one per line)</label>' +
        '<textarea class="pn-input" id="amBadwords" rows="6" placeholder="One bad word per line">' +
        esc((Array.isArray(am.badwords) ? am.badwords : []).join("\n")) + "</textarea></div>" +
        '<button type="button" class="btn btn-primary" id="amSave">Save automod settings</button></div>';
      $("amSave").addEventListener("click", function () {
        var body = {
          enabled: $("amEnabled").checked,
          antilink: $("amAntilink").checked,
          antiinvite: $("amAntiinvite").checked,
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

      '<h3 class="pn-section-title">Member Backup</h3>' +
      '<div class="card">' +
      '<p class="pn-muted">Members who verified through the dashboard are stored by the bot. ' +
      "If a server is ever lost, restore adds those verified members to a target server " +
      "the bot is already in. This section is owner-only and uses your dashboard token.</p>" +
      '<div class="stat-grid" style="margin:14px 0" id="memberBackupStats">' +
      statCard("Stored verified members", "Loading...") + "</div>" +
      '<div class="pn-field"><label for="memberRestoreGuild">Target server</label>' +
      '<select class="pn-input" id="memberRestoreGuild"><option value="">Loading servers...</option></select></div>' +
      '<p><button type="button" class="btn btn-primary" id="memberRestoreBtn">Restore members</button></p>' +
      '<div id="memberRestoreResult" style="margin-top:12px"></div></div>';
    $("backupSetup").addEventListener("click", function () {
      if (!window.confirm("Run setup all? Every panel will be refreshed.")) return;
      postToast("/api/setup", {}, "Setup complete. Panels refreshed.").catch(function () {});
    });

    // Owner-only member backup, via the serverless /api/members endpoint.
    // The token header is the same dashboard token used for this admin login.
    function membersFetch(path, options) {
      var opts = options || {};
      opts.headers = Object.assign(
        { "Content-Type": "application/json", "X-Dashboard-Token": apiToken() },
        opts.headers || {});
      if (opts.body && typeof opts.body !== "string") opts.body = JSON.stringify(opts.body);
      return fetch(path, opts).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (!res.ok) throw new Error((data && data.error) || ("Request failed (HTTP " + res.status + ")."));
          return data;
        });
      });
    }
    membersFetch("/api/members?action=count").then(function (data) {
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
    membersFetch("/api/members?action=guilds").then(function (data) {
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

  var RENDERERS = {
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
    roles: genericModule("roles", "/api/roles", ["roles"], "No roles returned by the bot.", true),
    leveling: genericModule("leveling", "/api/leveling", ["leaderboard", "top", "users", "levels"], "No leveling data yet.", true),
    giveaways: genericModule("giveaways", "/api/giveaways", ["giveaways", "active"], "No giveaways found.", false),
    suggestions: genericModule("suggestions", "/api/suggestions", ["suggestions"], "No suggestions yet.", true),
    logs: genericModule("logs", "/api/logs", ["logs", "entries", "events"], "No log entries yet.", true),
    analytics: genericModule("analytics", "/api/analytics", ["daily", "series", "history", "top_commands", "commands"], "No analytics data yet.", false),
    economy: genericModule("economy", "/api/economy", ["leaderboard", "top", "users", "balances"], "No economy data yet.", true),
    automations: genericModule("automations", "/api/automations", ["automations", "items", "faq"], "No automations configured yet.", true),
    backups: renderBackups,
    ai: renderAI,
    settings: renderSettings
  };

  // --------------------------------------------------------- command palette
  function paletteMatches() {
    var input = $("paletteInput");
    var q = input ? input.value.trim().toLowerCase() : "";
    return MODULES.filter(function (m) {
      return !q || m[1].toLowerCase().indexOf(q) !== -1 || m[0].indexOf(q) !== -1;
    });
  }
  function drawPalette() {
    var list = $("paletteList");
    if (!list) return;
    var matches = paletteMatches();
    if (state.paletteIndex >= matches.length) state.paletteIndex = Math.max(0, matches.length - 1);
    list.innerHTML = matches.length ? matches.map(function (m, i) {
      return '<button type="button" class="pn-palette-item' + (i === state.paletteIndex ? " active" : "") +
        '" data-palette-module="' + esc(m[0]) + '">' + esc(m[1]) + "</button>";
    }).join("") : emptyHTML("No module matches your search.");
    list.querySelectorAll("[data-palette-module]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        closePalette();
        if (!state.connected) { window.location.hash = "control"; return; }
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

    var savedUrl = localStorage.getItem(LS_URL);
    var apiUrl = $("apiUrl");
    if (apiUrl && savedUrl) apiUrl.value = savedUrl;
    if (apiUrl && !apiUrl.value) apiUrl.value = DEFAULT_API_URL;
    var savedToken = localStorage.getItem(LS_TOKEN);
    var dashToken = $("dashToken");
    if (dashToken && savedToken) dashToken.value = savedToken;

    renderPublicStatic();
    loadPublicStats();
    checkSession();
    routeFromHash();
    var navLogout = $("navLogout");
    if (navLogout) navLogout.addEventListener("click", discordLogout);
    var dashLogout = $("dashLogout");
    if (dashLogout) dashLogout.addEventListener("click", discordLogout);
    window.addEventListener("hashchange", routeFromHash);
    closePalette();

    var loginBack = $("loginBack");
    if (loginBack) loginBack.addEventListener("click", function () { clearHash(); showView("public"); });
    var connectBtn = $("connectBtn");
    if (connectBtn) connectBtn.addEventListener("click", connect);
    if (dashToken) dashToken.addEventListener("keydown", function (e) {
      if (e.key === "Enter") connect();
    });
    if (apiUrl) apiUrl.addEventListener("keydown", function (e) {
      if (e.key === "Enter") connect();
    });
    var logoutBtn = $("logoutBtn");
    if (logoutBtn) logoutBtn.addEventListener("click", logout);

    var menuBtn = $("menuBtn");
    if (menuBtn) menuBtn.addEventListener("click", function () {
      var sidebar = $("sidebar");
      if (sidebar) sidebar.classList.toggle("open");
    });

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
          if (!state.connected) { window.location.hash = "control"; return; }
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
      } else if (e.key === "Escape" && paletteOpen()) {
        closePalette();
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
