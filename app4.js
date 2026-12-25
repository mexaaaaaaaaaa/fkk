// Petalnodes Bot Dashboard — part 4 of 5 (loaded in order, shared scope).
"use strict";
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
      var trustedLive = isObj(data.live) && Array.isArray(data.live.trusted_users)
        ? data.live.trusted_users : [];
      var trustedNames = {};
      trustedLive.forEach(function (u) {
        if (u && u.id) trustedNames[String(u.id)] = u;
      });
      var trustedRows = trustedIds.length ? trustedIds.map(function (id) {
        var u = trustedNames[id] || {};
        var label = u.name || u.username || "Unknown user";
        return '<div class="pn-row"><span style="flex:1 1 auto">' +
          esc(label) +
          (u.username && u.name && u.username !== u.name
            ? ' <span class="pn-muted">@' + esc(u.username) + "</span>" : "") +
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
          return { user: b.user_name || b.username || "Unknown user",
                   channel: b.channel,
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
          esc(g.user_name || g.username || "Unknown user") +
          "</strong> — " + esc(g.capability) +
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
          return { actor: a.actor_name || a.actor_username ||
                     (a.actor_id ? "Unknown user" : "—"),
                   target: a.target_name || a.target_username ||
                     (a.target_id ? "Unknown user" : "—"),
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
          return { channel: c.name,
                   owner: c.owner_name || c.owner_username ||
                     (c.owner_id ? "Unknown user" : "—"),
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
      "text here, then paste it in Server Settings, then Server Web Page.</p>" +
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
      "<li>Server Settings, then Enable Community (if not already on).</li>" +
      "<li>Server Settings, then Server Web Page (beta, when Discord rolls it out).</li>" +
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

