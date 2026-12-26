// Petalnodes Bot Dashboard — part 5 of 5 (loaded in order, shared scope).
"use strict";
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
              : '<p class="pn-info-note">Names could not be ' +
                "loaded for these ranks right now.</p>") +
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
    return Promise.all([apiGet("/api/giveaways"), getConfig()]).then(function (res) {
      if (!stillOn("giveaways")) return;
      var d = isObj(res[0]) ? res[0] : {};
      var cfg = isObj(res[1]) ? res[1] : {};
      var list = pickArray(d, ["giveaways"]);
      var active = list.filter(function (g) { return !giveawayEnded(g); });
      var ended = list.filter(giveawayEnded);
      var channels = (Array.isArray(d.channels) && d.channels.length)
        ? d.channels : (Array.isArray(cfg.channels) ? cfg.channels : []);
      var sendable = channels.filter(function (c) { return c.can_send !== false; });
      var defaultCh = sendable.filter(function (c) {
        return /giveaway/i.test(c.name || "");
      })[0] || sendable[0];
      var opts = channelOptions(channels, defaultCh && defaultCh.id);
      var stats = statCard("Live giveaways", fmtNum(d.active !== undefined ? d.active : active.length)) +
        statCard("Shown here", fmtNum(list.length)) +
        statCard("Channels you can post in", fmtNum(sendable.length));
      function actionBtns(g) {
        if (!g.id) return "";
        return giveawayEnded(g)
          ? '<p style="margin:8px 0 0"><button type="button" class="btn btn-ghost" data-gw-action="reroll" data-gw-id="' + esc(g.id) + '">Reroll winner</button></p>'
          : '<p style="margin:8px 0 0"><button type="button" class="btn btn-danger" data-gw-action="end" data-gw-id="' + esc(g.id) + '">End now</button></p>';
      }
      content.innerHTML = moduleHeadHTML("Giveaways",
          "Live giveaways from the bot. Create one here — choose any channel, set the prize, winners, time and embed, and it posts straight to Discord.") +
        '<div class="stat-grid" style="margin-bottom:14px">' + stats + "</div>" +
        '<div class="pn-grid"><div class="card"><h3>Create giveaway</h3>' +
        '<div class="pn-field"><label for="gwChannelSearch">Search channels</label>' +
        '<input class="pn-input" id="gwChannelSearch" placeholder="Type a channel or category name"></div>' +
        '<div class="pn-field"><label for="gwChannel">Channel</label>' +
        '<select class="pn-input" id="gwChannel">' + (opts || '<option value="">No channel the bot can post in</option>') + "</select></div>" +
        '<div class="pn-field"><label for="gwPrize">Prize</label>' +
        '<input class="pn-input" id="gwPrize" placeholder="e.g. Free 5GB Minecraft server"></div>' +
        '<div class="pn-grid">' +
        '<div class="pn-field"><label for="gwWinners">Winners</label>' +
        '<input class="pn-input" id="gwWinners" type="number" min="1" max="20" value="1"></div>' +
        '<div class="pn-field"><label for="gwDuration">Duration</label>' +
        '<input class="pn-input" id="gwDuration" type="number" min="1" value="1"></div>' +
        '<div class="pn-field"><label for="gwUnit">Unit</label>' +
        '<select class="pn-input" id="gwUnit"><option value="60">Minutes</option>' +
        '<option value="3600" selected>Hours</option><option value="86400">Days</option></select></div></div>' +
        '<div class="pn-field"><label for="gwTitle">Embed title (optional)</label>' +
        '<input class="pn-input" id="gwTitle" placeholder="Giveaway!"></div>' +
        '<div class="pn-field"><label for="gwDesc">Extra description (optional)</label>' +
        '<textarea class="pn-input" id="gwDesc" rows="3" placeholder="Rules, how to claim, anything else"></textarea></div>' +
        '<div class="pn-grid">' +
        '<div class="pn-field"><label for="gwColor">Embed color</label>' +
        '<input class="pn-input" id="gwColor" type="color" value="#E85D8A"></div>' +
        '<div class="pn-field"><label for="gwFooter">Footer (optional)</label>' +
        '<input class="pn-input" id="gwFooter" placeholder="Footer text"></div></div>' +
        '<div class="pn-field"><label for="gwImage">Image URL (optional)</label>' +
        '<input class="pn-input" id="gwImage" type="url" placeholder="https://..."></div>' +
        '<label style="display:flex;align-items:center;gap:.5rem;margin:.6rem 0;cursor:pointer"><input type="checkbox" id="gwPing"> Ping @everyone</label>' +
        '<div class="pn-row" style="margin-top:12px">' +
        '<button type="button" class="btn btn-primary" id="gwCreate">Post giveaway</button>' +
        '<button type="button" class="btn btn-ghost" id="gwRefresh">Refresh live list</button></div>' +
        '<p class="pn-muted">Members enter by reacting with the pink gift emoji. Winners are picked automatically when the time ends.</p>' +
        '<p class="pn-muted" id="gwResult" role="status">' +
        (window.__pnGwLastUrl ? 'Giveaway live. <a href="' + esc(window.__pnGwLastUrl) +
          '" target="_blank" rel="noopener">Open it in Discord</a>' : "") + "</p></div>" +
        '<div class="card"><h3>Live preview</h3><div class="pn-embed-preview" id="gwPreview"></div></div></div>' +
        '<h3 class="pn-section-title">Live now</h3>' +
        (active.length
          ? '<div class="pn-info-grid">' + active.map(function (g) {
              return "<div>" + giveawayCardHTML(g) + actionBtns(g) + "</div>";
            }).join("") + "</div>"
          : emptyHTML("No live giveaway right now — create one above.")) +
        (ended.length
          ? '<h3 class="pn-section-title">Ended</h3><div class="pn-info-grid">' +
            ended.map(function (g) {
              return "<div>" + giveawayCardHTML(g) + actionBtns(g) + "</div>";
            }).join("") + "</div>"
          : "");
      function draw() {
        var p = $("gwPreview");
        p.style.borderLeftColor = $("gwColor").value;
        var html = "<strong>" + esc($("gwTitle").value.trim() || "Giveaway!") + "</strong>\n" +
          "<strong>Prize:</strong> " + esc($("gwPrize").value.trim() || "Your prize") + "\n" +
          "<strong>Winners:</strong> " + esc($("gwWinners").value || "1") + "\n" +
          "<strong>Ends:</strong> in " + esc($("gwDuration").value || "1") + " " +
          esc($("gwUnit").selectedOptions[0].textContent.toLowerCase());
        if ($("gwDesc").value.trim()) html += "\n\n" + esc($("gwDesc").value.trim());
        html += "\n\nReact with the gift below to enter!";
        if (/^https:\/\//.test($("gwImage").value.trim()))
          html += '<img src="' + esc($("gwImage").value.trim()) + '" alt="">';
        if ($("gwFooter").value.trim())
          html += '\n<span class="pn-muted">' + esc($("gwFooter").value.trim()) + "</span>";
        p.innerHTML = html;
      }
      ["gwPrize", "gwWinners", "gwDuration", "gwUnit", "gwTitle", "gwDesc",
       "gwColor", "gwFooter", "gwImage"].forEach(function (id) {
        $(id).addEventListener("input", draw);
        $(id).addEventListener("change", draw);
      });
      draw();
      wireChannelSearch("gwChannelSearch", "gwChannel");
      $("gwRefresh").addEventListener("click", function () {
        Object.keys(apiCache).forEach(function (k) {
          if (k.indexOf("giveaways") !== -1) delete apiCache[k];
        });
        renderGiveaways(content);
      });
      $("gwCreate").addEventListener("click", function () {
        var channelId = $("gwChannel").value;
        var prize = $("gwPrize").value.trim();
        var winners = Math.round(Number($("gwWinners").value));
        var seconds = Math.round(Number($("gwDuration").value) * Number($("gwUnit").value));
        if (!channelId) { toast("Select a channel first.", true); return; }
        if (!prize) { toast("Add a prize first.", true); return; }
        if (!(winners >= 1 && winners <= 20)) { toast("Winners must be 1–20.", true); return; }
        if (!(seconds >= 10 && seconds <= 2592000)) { toast("Duration must be 10 seconds to 30 days.", true); return; }
        var body = { action: "create", channel_id: channelId, prize: prize,
          winners: winners, duration_seconds: seconds,
          title: $("gwTitle").value.trim(), description: $("gwDesc").value.trim(),
          color: $("gwColor").value, footer: $("gwFooter").value.trim(),
          image: $("gwImage").value.trim(), ping_everyone: $("gwPing").checked };
        if (!body.image) delete body.image;
        $("gwCreate").disabled = true;
        postToast("/api/giveaways/action", body, "Giveaway posted.")
          .then(function (data) {
            if (data && data.message_url) window.__pnGwLastUrl = data.message_url;
            if (data && data.message_url && $("gwResult")) {
              $("gwResult").innerHTML = 'Giveaway live. <a href="' + esc(data.message_url) +
                '" target="_blank" rel="noopener">Open it in Discord</a>';
            }
            Object.keys(apiCache).forEach(function (k) {
              if (k.indexOf("giveaways") !== -1) delete apiCache[k];
            });
            renderGiveaways(content);
          })
          .catch(function () { $("gwCreate").disabled = false; });
      });
      content.querySelectorAll("[data-gw-action]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var action = btn.getAttribute("data-gw-action");
          if (!window.confirm(action === "end"
              ? "End this giveaway now and pick winners?"
              : "Reroll a new winner for this giveaway?")) return;
          btn.disabled = true;
          postToast("/api/giveaways/action",
            { action: action, giveaway_id: Number(btn.getAttribute("data-gw-id")) },
            action === "end" ? "Giveaway ended." : "Winner rerolled.")
            .then(function () {
              Object.keys(apiCache).forEach(function (k) {
                if (k.indexOf("giveaways") !== -1) delete apiCache[k];
              });
              renderGiveaways(content);
            })
            .catch(function () { btn.disabled = false; });
        });
      });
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
              : '<p class="pn-info-note">Names could not be ' +
                "loaded for these chatters right now.</p>")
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
        } else if (e.key === "Home") {
          e.preventDefault();
          state.paletteIndex = 0;
          drawPalette();
        } else if (e.key === "End") {
          e.preventDefault();
          state.paletteIndex = Math.max(0, matches.length - 1);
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

    // Keyboard: keep Tab inside an open dialog / palette / sheet so
    // focus never falls behind the overlay (aria-modal contract).
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Tab") return;
      var open = null;
      ["pnDialog", "palette", "menuSheet", "modulesSheet"].forEach(function (id) {
        var el = $(id);
        if (!open && el && !el.hidden && el.style.display !== "none") open = el;
      });
      if (!open) return;
      var focusable = Array.prototype.filter.call(
        open.querySelectorAll("a[href],button:not([disabled]),input,select,textarea,[tabindex]"),
        function (el) { return el.offsetParent !== null || el === document.activeElement; });
      if (!focusable.length) return;
      var first = focusable[0], last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault(); last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault(); first.focus();
      } else if (focusable.indexOf(document.activeElement) === -1) {
        e.preventDefault(); first.focus();
      }
    });

    // Error boundary: an unexpected script error or unhandled promise
    // rejection must surface as a calm, honest message with a way back,
    // never a silently dead page. Deduped so one failure toasts once.
    var lastBoundaryAt = 0;
    function errorBoundary() {
      var now = Date.now();
      if (now - lastBoundaryAt < 10000) return;
      lastBoundaryAt = now;
      toast("Something went wrong on this page. " +
        "Your saved settings are safe — reload if it keeps happening.", true);
      var content = $("pageContent");
      var app = $("appView");
      if (content && app && !app.hidden &&
          !content.querySelector(".pn-error-boundary") &&
          content.querySelector(".skeleton")) {
        content.innerHTML = '<div class="pn-error-boundary" role="alert">' +
          "<p>This module could not finish loading.</p>" +
          '<p style="margin-top:10px"><button type="button" ' +
          'class="btn btn-ghost" data-retry="' + esc(state.currentModule) +
          '">Retry</button></p></div>';
        bindRetry(content);
      }
    }
    window.addEventListener("error", function (e) {
      // Resource load errors (an avatar image) are not page failures.
      if (e && e.target && e.target !== window) return;
      errorBoundary();
    });
    window.addEventListener("unhandledrejection", function (e) {
      if (e && e.reason && e.reason.stale) return;
      errorBoundary();
    });

    // Scroll position restore for public pages: remember where the
    // reader was per route (session only, no personal data) and put
    // them back there on return/reload instead of always snapping top.
    // In-page anchors and console/verify routes keep their own rules.
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    var scrollSaveTick = false;
    window.addEventListener("scroll", function () {
      if (scrollSaveTick) return;
      scrollSaveTick = true;
      requestAnimationFrame(function () {
        scrollSaveTick = false;
        try {
          sessionStorage.setItem("pn_scroll:" + window.location.hash,
            String(Math.round(window.scrollY)));
        } catch (e) {}
      });
    }, { passive: true });
    function restoreScroll() {
      var hash = window.location.hash;
      if (/^#(control|verify|servers)/.test(hash)) return;
      if (["#features", "#commands", "#systems", "#access"]
          .indexOf(hash) !== -1) return;
      var saved = null;
      try { saved = sessionStorage.getItem("pn_scroll:" + hash); } catch (e) {}
      var y = Number(saved);
      if (saved !== null && isFinite(y) && y > 0) {
        try { window.scrollTo(0, y); } catch (e) {}
      }
    }
    window.addEventListener("hashchange", function () {
      setTimeout(restoreScroll, 60);
    });
    setTimeout(restoreScroll, 60);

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
