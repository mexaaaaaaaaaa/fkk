// Petalnodes Bot Dashboard — part 2 of 5 (loaded in order, shared scope).
"use strict";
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
      var on = btn.getAttribute("data-module") === moduleId;
      btn.classList.toggle("active", on);
      if (on) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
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
      btn.addEventListener("click", function () {
        if (btn.disabled) return;
        btn.disabled = true;
        btn.setAttribute("aria-busy", "true");
        btn.textContent = "Retrying...";
        navigate(btn.getAttribute("data-retry"));
      });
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
  // username/display_name/avatar_url by the bot; when a name is truly
  // unavailable the label is "Unknown user" — never a raw Discord ID
  // and never a guessed name.
  function userLabel(row) {
    if (!isObj(row)) return "Unknown user";
    var name = row.display_name || row.username || row.name;
    return name ? String(name) : "Unknown user";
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
      winnerLabels = winnerIds.map(function () { return "Unknown user"; });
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
       ["Host", g.host_name || g.host_username ||
          (g.host_id ? "Unknown user" : "—")],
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
      name: 1, avatar_url: 1, avatar: 1, guild_id: 1, in_guild: 1 };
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
      (isObj(r) ? (r.user_id || r.id) : null) ||
      (typeof r === "string" || typeof r === "number" ? r : null);
    return rid ? "Unknown user" : null;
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
              if (window.PNUndo) window.PNUndo(
                "Feature " + key + (enabled ? " enabled." : " disabled."),
                function () {
                  return apiPost("/api/features",
                    { key: key, enabled: !enabled }).then(function () {
                      input.checked = !enabled;
                      var b = card ? card.querySelector(".badge") : null;
                      if (b) b.outerHTML = badge(!enabled ? "On" : "Off", !enabled);
                    });
                });
            })
            .catch(function () { input.checked = !enabled; })
            .then(function () { input.disabled = false; });
        });
      });
    });
  }

