// Petalnodes Bot Dashboard — part 3 of 5 (loaded in order, shared scope).
"use strict";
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
      { key: "_owner", label: "Ticket owner", format: function (v, row) {
          return esc(row.ticket_owner_name || row.ticket_owner_username ||
            (row.ticket_owner_id ? "Unknown user" : "—"));
        } },
      { key: "_channel", label: "Channel", format: function (v, row) {
          return esc(cellText(pickField(row,
            ["channel_name", "channel", "ticket_channel", "name", "channel_id"]) || "—"));
        } },
      { key: "_guild", label: "Server", format: function (v, row) {
          return esc(cellText(pickField(row,
            ["guild_name", "guild", "server_name", "server"]) || "—"));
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
            if (!seen[k] && k !== "channel_id" && cols.length < 7 &&
                !isEnrichmentKey(k, rows)) {
              seen[k] = 1;
              cols.push({ key: k, label: (USER_ID_FIELDS[k] &&
                USER_ID_FIELDS[k][0]) || TABLE_LABELS[k] ||
                k.replace(/_/g, " ") });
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
            if (!/^\d{5,25}$/.test(channelId)) { if (window.PNFormError) PNFormError($("tpChannel"), "Enter a valid channel ID."); toast("Enter a valid channel ID.", true); return; }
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
        '<div class="pn-grid"><div class="card"><h3>Post to any channel</h3>' +
        '<p class="pn-muted">Choose any channel in this server and post a message, embed, announcement or poll straight from the dashboard.</p>' +
        '<div class="pn-field"><label for="embedChannelSearch">Search channels</label>' +
        '<input class="pn-input" id="embedChannelSearch" placeholder="Type a channel or category name"></div>' +
        '<div class="pn-field"><label for="embedChannel">Channel</label>' +
        '<select class="pn-input" id="embedChannel">' + channelOptions(cfg) + "</select></div>" +
        '<div class="pn-field"><label for="postType">Post type</label>' +
        '<select class="pn-input" id="postType">' +
        '<option value="embed" selected>Embed</option>' +
        '<option value="message">Plain message</option>' +
        '<option value="announcement">Announcement</option>' +
        '<option value="poll">Poll</option></select></div>' +
        '<div class="pn-field"><label for="postContent">Message above the embed (optional)</label>' +
        '<input class="pn-input" id="postContent" placeholder="Optional text sent with the post"></div>' +
        '<div class="pn-field"><label for="pollOptions">Poll options — one per line (poll only, blank = Yes/No)</label>' +
        '<textarea class="pn-input" id="pollOptions" rows="3" placeholder="Option 1&#10;Option 2"></textarea></div>' +
        '<div class="pn-field"><label for="postPing">Ping</label>' +
        '<select class="pn-input" id="postPing"><option value="none" selected>No ping</option>' +
        '<option value="everyone">Ping @everyone</option><option value="here">Ping @here</option></select></div>' +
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
        '<div id="embedButtons"></div>' +
        '<div class="pn-row"><button type="button" class="btn btn-ghost" id="embedAddField">Add field</button>' +
        '<button type="button" class="btn btn-ghost" id="embedAddButton">Add link button</button>' +
        '<button type="button" class="btn btn-ghost" id="postGiveawayShortcut">Create giveaway instead</button>' +
        '<button type="button" class="btn btn-primary" id="embedSend">Post to channel</button></div>' +
        '<p class="pn-muted" id="postResult" role="status"></p></div>' +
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
      function buttonRows() {
        return Array.prototype.map.call(content.querySelectorAll(".pn-embed-button"), function (row) {
          return { label: row.querySelector(".pn-button-label").value.trim(),
                   url: row.querySelector(".pn-button-url").value.trim() };
        }).filter(function (b) { return b.label || b.url; });
      }
      function draw() {
        var p = $("embedPreview");
        p.style.borderLeftColor = $("embedColor").value;
        var html = "";
        var type = $("postType").value;
        if ($("postPing").value !== "none")
          html += "<strong>@" + esc($("postPing").value) + "</strong>\n";
        if ($("postContent").value.trim())
          html += esc($("postContent").value.trim()) + "\n\n";
        if (type === "message") {
          p.innerHTML = html + esc($("embedDesc").value.trim() || $("embedTitle").value.trim()) ||
            '<span class="pn-muted">Your message preview will appear here.</span>';
          return;
        }
        if (type === "poll") {
          var opts = $("pollOptions").value.split("\n").map(function (o) { return o.trim(); }).filter(Boolean);
          html += "<strong>Poll — " + esc($("embedTitle").value.trim() || $("embedDesc").value.trim() || "Your question") + "</strong>\n" +
            (opts.length ? opts.map(function (o, i) { return (i + 1) + ". " + esc(o); }).join("\n")
                         : "Yes · No (pink approve / reject reactions)");
          p.innerHTML = html; return;
        }
        if ($("embedTitle").value) html += "<strong>" + esc($("embedTitle").value) + "</strong>\n";
        if ($("embedDesc").value) html += esc($("embedDesc").value) + "\n";
        fieldRows().forEach(function (f) {
          html += "\n<strong>" + esc(f.name) + "</strong>\n" + esc(f.value) + "\n";
        });
        if (/^https?:\/\//.test($("embedThumb").value)) html += '<img src="' + esc($("embedThumb").value) + '" alt="" style="width:80px">';
        if (/^https?:\/\//.test($("embedImage").value)) html += '<img src="' + esc($("embedImage").value) + '" alt="">';
        if ($("embedFooter").value) html += '\n<span class="pn-muted">' + esc($("embedFooter").value) + "</span>";
        buttonRows().forEach(function (b) {
          html += '\n<span class="btn btn-ghost" style="display:inline-block;margin-top:6px">' + esc(b.label || "Button") + "</span>";
        });
        p.innerHTML = html || '<span class="pn-muted">Your embed preview will appear here.</span>';
      }
      ids.forEach(function (id) { $(id).addEventListener("input", draw); });
      ["postType", "postContent", "pollOptions", "postPing"].forEach(function (id) {
        $(id).addEventListener("input", draw); $(id).addEventListener("change", draw);
      });
      wireChannelSearch("embedChannelSearch", "embedChannel");
      $("postGiveawayShortcut").addEventListener("click", function () { navigate("giveaways"); });
      $("embedAddButton").addEventListener("click", function () {
        if (content.querySelectorAll(".pn-embed-button").length >= 5) {
          toast("Maximum 5 link buttons.", true); return;
        }
        var row = document.createElement("div");
        row.className = "pn-embed-button";
        row.innerHTML =
          '<div class="pn-field"><label>Button label</label><input class="pn-input pn-button-label" maxlength="80"></div>' +
          '<div class="pn-field"><label>Button URL (https)</label><input class="pn-input pn-button-url" type="url" placeholder="https://..."></div>' +
          '<p style="margin-bottom:12px"><button type="button" class="btn btn-ghost pn-button-remove">Remove button</button></p>';
        row.querySelectorAll("input").forEach(function (i) { i.addEventListener("input", draw); });
        row.querySelector(".pn-button-remove").addEventListener("click", function () { row.remove(); draw(); });
        $("embedButtons").appendChild(row);
      });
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
        var type = $("postType").value;
        if (!channelId) { toast("Select a channel first.", true); return; }
        if (!$("embedTitle").value.trim() && !$("embedDesc").value.trim() &&
            !$("postContent").value.trim()) {
          toast("Add a title, description or message before posting.", true); return;
        }
        var body = {
          channel_id: channelId, type: type,
          content: $("postContent").value.trim(),
          title: $("embedTitle").value.trim(),
          description: $("embedDesc").value.trim(),
          color: $("embedColor").value,
          footer: $("embedFooter").value.trim(),
          image: $("embedImage").value.trim(),
          thumbnail: $("embedThumb").value.trim(),
          fields: fieldRows(),
          options: $("pollOptions").value.split("\n").map(function (o) {
            return o.trim();
          }).filter(Boolean).slice(0, 9),
          ping: $("postPing").value,
          ping_everyone: $("postPing").value === "everyone",
          buttons: buttonRows()
        };
        for (var bi = 0; bi < body.buttons.length; bi++) {
          if (!body.buttons[bi].label || !/^https:\/\//.test(body.buttons[bi].url)) {
            toast("Each button needs a label and an https URL.", true); return;
          }
        }
        if (!body.image) delete body.image;
        if (!body.thumbnail) delete body.thumbnail;
        $("embedSend").disabled = true;
        postToast("/api/channel/post", body, "Posted to channel.")
          .then(function (data) {
            $("embedSend").disabled = false;
            if (data && data.message_url) {
              $("postResult").innerHTML = 'Posted. <a href="' + esc(data.message_url) +
                '" target="_blank" rel="noopener">Open the message in Discord</a>';
            }
          })
          .catch(function () { $("embedSend").disabled = false; });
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
        if (!/^\d{5,25}$/.test(userId)) { if (window.PNFormError) PNFormError($("modUser"), "Enter a valid Discord user ID."); toast("Enter a valid Discord user ID.", true); return; }
        var duration = null;
        if (action === "timeout") {
          duration = Number($("modDuration").value);
          if (!$("modDuration").value || !isFinite(duration) ||
              duration < 1 || duration > 40320) {
            if (window.PNFormError) PNFormError($("modDuration"), "Timeout needs a duration between 1 and 40320 minutes.");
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
          esc(x.name || x.username || "Unknown member") +
          (x.username && x.name && x.username !== x.name
            ? ' <span class="pn-muted">@' + esc(x.username) + "</span>"
            : "") + "</span>" +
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
            esc(h.user_name || h.username || "Unknown user") + " · " +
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
        '<p class="pn-muted">Server owner: ' +
        esc(an.owner_name || an.owner_username ||
          (an.owner_id ? "Unknown user" : "—")) + ". " +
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
        actor: e.actor_name || (e.actor_id ? "Unknown user" : "—"),
        target: e.target_name || (e.target_id ? "Unknown user" : "—"),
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
        var actor = e.actor_name || e.actor_username ||
          (e.actor_id ? "Unknown user" : null);
        var target = e.target_name || e.target_username ||
          (e.target_id ? "Unknown user" : null);
        if (e.closed_by_name) meta.push("Closed by: " + e.closed_by_name);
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


