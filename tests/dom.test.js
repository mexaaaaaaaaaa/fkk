// DOM tests (jsdom): all 31 console modules render against a mocked
// dashboard API, Security Center shows real section data and honest
// unavailable states, the autorole control saves for real and surfaces
// errors, guild switching + deep-link persistence work, and the
// mobile layout rules are present in the CSS.
//
// jsdom is a test-only tool, not a dashboard dependency: when it is
// not installed these tests skip instead of failing. Run with:
//   NODE_PATH=<dir-with-jsdom>/node_modules node --test tests/dom.test.js
"use strict";

const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

let JSDOM = null;
try { ({ JSDOM } = require("jsdom")); } catch (e) { /* skip below */ }

const ROOT = path.join(__dirname, "..");
const INDEX = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const APP = ["app.js","app2.js","app3.js","app4.js","app5.js"].map(f=>fs.readFileSync(path.join(ROOT,f),"utf8")).join("\n");
const CSS = fs.readFileSync(path.join(ROOT, "style.css"), "utf8");

const GA = "200000000000000001";
const GB = "200000000000000002";
const R1 = "600000000000000001";
const R2 = "600000000000000002";
const CH1 = "700000000000000001";
const CH2 = "700000000000000002";

function payload(p, gid, opts) {
  const gname = gid === GB ? "Guild B" : "Guild A";
  switch (p) {
    case "/api/overview": return { online: true, bot_name: "Petalnodes",
      guild: { name: gname, members: 123, channels: 10, roles: 5, boost_level: 1 },
      uptime_seconds: 3600, latency_ms: 42, open_tickets: 1, total_tickets: 9,
      open_mod_cases: 0, commands_total: 209, commands_executed: 500,
      features: [{ name: "Automod", key: "automod", enabled: true, description: "x" }],
      recent_cases: [], recent_tickets: [] };
    case "/api/config": return { guild: gname, guild_id: gid, members: 123,
      welcome_text: "hi", welcome_message: "hi",
      antinuke: { enabled: true, limit: 3, restore_enabled: true,
        owner_id: "300000000000000001", extra_owners: [] },
      automod: { enabled: true, antilink: true, antiinvite: false, caps: false,
        mentions: false, scam: true, badwords: ["bad"], punishments: {} },
      captcha: true, raidmode: false, autorole_role_ids: [R1],
      channels: [{ id: CH1, name: "general" }, { id: CH2, name: "logs" }],
      plans: [], write_enabled: true };
    case "/api/commands": return { commands: [
      { name: "ban", category: "Moderation", enabled: true, description: "Ban" },
      { name: "ping", category: "Utility", enabled: false, description: "Ping" }] };
    case "/api/features": return { features: [
      { key: "automod", name: "Automod", enabled: true,
        description: "Automatic moderation filters" },
      { key: "leveling", name: "Leveling", enabled: false,
        description: "XP and ranks" }] };
    case "/api/tickets": return { tickets: [], open: 0, closed: 2, total: 2 };
    case "/api/transcripts": return { transcripts: [] };
    case "/api/moderation": return { cases: [], total: 0 };
    case "/api/logs": return { logs: [{ id: 1, action: "ban", created_at: "2026-12-24" }] };
    case "/api/analytics": return { members: 123, commands_executed: 500,
      messages_total: 999, tickets_total: 9, voice_seconds_total: 7200,
      economy_total: 1500, cases_total: 4, suggestions_total: 2,
      giveaways_total: 3,
      series: { members: [{ date: "2026-12-24", value: 120 }],
        commands: [{ date: "2026-12-24", value: 5 }] },
      top_commands: [{ name: "ping", count: 5 }],
      top_chatters: [{ user_id: "111111111111111111", username: "jag",
        display_name: "Jagmohan", avatar_url: "https://cdn.discordapp.com/avatars/111111111111111111/abc.png",
        count: 300 }] };
    case "/api/economy": return { top: [
        { user_id: "111111111111111111", username: "jag",
          display_name: "Jagmohan", avatar_url: "https://cdn.discordapp.com/avatars/111111111111111111/abc.png",
          balance: 1000 },
        { user_id: "222222222222222222", username: "gorr",
          display_name: "Gorr", avatar_url: null, balance: 500 }],
      total_coins: 1500, accounts: 2 };
    case "/api/profile": return { user_id: "111111111111111111",
      username: "jag", display_name: "Jagmohan",
      avatar_url: "https://cdn.discordapp.com/avatars/111111111111111111/abc.png", level: 1, xp: 250, rank: 1,
      balance: 1000, messages: 300, voice_seconds: 7200, invites: 4,
      reputation: 9, achievements: ["First steps"], bio: null,
      warnings: null };
    case "/api/giveaways": return { active: 1, giveaways: [
      { id: 2, prize: "Nitro", winners: 1, host_id: "999999999999999999",
        host_name: "Jagmohan", host_avatar_url: "https://cdn.discordapp.com/avatars/111111111111111111/abc.png",
        entrants: null,
        ends_at: Date.now() / 1000 + 7200, ended: 0, winner_ids: "" },
      { id: 1, prize: "Old prize", host_id: "999999999999999999",
        host_name: "Jagmohan", entrants: null,
        winners: [{ user_id: "111111111111111111", username: "jag",
          display_name: "Jagmohan", avatar_url: "https://cdn.discordapp.com/avatars/111111111111111111/abc.png" }],
        ends_at: Date.now() / 1000 - 7200, ended: 1,
        winner_ids: "111111111111111111" }] };
    case "/api/security/incidents": return {
      incidents: [{ id: 7, status: opts.incidentStatus || "open",
        type: "antibetray", detail: "channel_delete -> alert_only",
        actor_id: "300000000000000001",
        target_id: "500000000000000001",
        created_at: "2026-12-24T10:00:00Z" }],
      counts: { open: 1, acknowledged: 0, contained: 0, closed: 2,
        total: 3 },
      api_security: { counts: { failed_auth: 3, rate_limit: 1 },
        recent: [{ at: "2026-12-24T10:05:00Z", type: "failed_auth",
          status: 401, detail: "bad token" }] },
      total: 1 };
    case "/api/suggestions": return { suggestions: [] };
    case "/api/roles": {
      const data = { guild_id: gid, roles: [
        { id: gid, name: "@everyone", color: "#000000", members: 123, position: 0 },
        { id: R1, name: "Member", color: "#cf7d9b", members: 100, position: 2 },
        { id: R2, name: "VIP", color: "#ffffff", members: 5, position: 3 }],
        level_roles: [], reaction_roles: 0 };
      if (opts.autoroleReported !== false) data.autorole_role_ids = [R1];
      return data;
    }
    case "/api/leveling": return { guild_id: gid, enabled: true, cooldown: 60,
      level_channel_id: CH1, level_channel_name: "general",
      channels: [{ id: CH1, name: "general" }],
      top: [{ user_id: "111111111111111111", username: "jag",
              display_name: "Jagmohan", avatar_url: "https://cdn.discordapp.com/avatars/111111111111111111/abc.png",
              xp: 250, level: 1 },
            { user_id: "222222222222222222", username: "gorr",
              display_name: "Gorr", avatar_url: null, xp: 100, level: 1 }],
      level_roles: [] };
    case "/api/automations": return { automations: [] };
    case "/api/plans": return { plans: [] };
    case "/api/music/state": return { configured: true, connected: true,
      voice_channel_name: "chill vc", paused: false, volume: 50,
      loop: "off", default_volume: 60, backend: "auralis",
      chill: { enabled: true, channel_name: "chill vc", mode: "user" },
      now_playing: { title: "Lo-fi Beats", author: "Petal",
        length_ms: 180000, position_ms: 60000,
        requester: { user_id: "111111111111111111", username: "jag",
          display_name: "Jagmohan", avatar_url: "https://cdn.discordapp.com/avatars/111111111111111111/abc.png" } },
      queue: [{ title: "Next Song", author: "Petal", length_ms: 120000,
        requester_name: "Gorr" }] };
    case "/api/serverpage": return { description: "", page_url: "", draft: {} };
    case "/api/console/panic": return { config: { enabled: true },
      live: { panic_on: false, history: [] } };
    case "/api/console/antibetray": return { config: { enabled: true,
      threshold: 5, window_seconds: 60, action: "alert_only",
      trusted_user_ids: [] }, live: {} };
    case "/api/console/imageblock": return { config: { enabled: true,
      action: "delete", blocked_hashes: ["a"], blocked_names: [],
      blocked_urls: [] },
      live: { recent_blocked: [{ user_name: "u", matched: "hash",
        action: "delete", created_at: "2026-12-24" }] } };
    case "/api/console/warden": return { config: { enabled: true },
      live: { grants: [], audit: [] } };
    case "/api/console/containers": return { config: {},
      live: { containers: [] }, containers: [] };
    case "/api/console/voicehubs": return { config: { enabled: false,
      lobby_channel_id: null }, live: { hubs: [] }, channels: [] };
    case "/api/console/serverlog": return { config: { enabled: true,
      channel_id: CH2, events: {} }, live: {} };
    case "/api/console/backups": return { config: { enabled: false,
      schedule: "manual", retention: 7 }, live: { backups: [] }, backups: [] };
    default: return {};
  }
}

function makeDom(opts) {
  const options = opts || {};
  const calls = [];
  const failPaths = new Set(options.failPaths || []);
  const dom = new JSDOM(INDEX, {
    url: "https://dash.example.com/" + (options.hash || "#servers"),
    runScripts: "dangerously",
    pretendToBeVisual: true,
    beforeParse(window) {
      window.scrollTo = () => {};
      window.matchMedia = (q) => ({ matches: false, media: q,
        addEventListener() {}, removeEventListener() {} });
      window.IntersectionObserver = class {
        observe() {} unobserve() {} disconnect() {}
      };
      window.confirm = () => true;
      if (options.storage) {
        try {
          window.localStorage.setItem("pn_console",
            JSON.stringify(options.storage));
        } catch (e) { /* asserted via behaviour below */ }
      }
      window.fetch = async (url, fetchOpts) => {
        const u = new URL(String(url), "https://dash.example.com");
        const method = (fetchOpts && fetchOpts.method) || "GET";
        const body = fetchOpts && fetchOpts.body
          ? JSON.parse(fetchOpts.body) : null;
        calls.push({ pathname: u.pathname, search: u.search, method, body });
        let data = {}, status = 200;
        if (u.pathname === "/api/auth/me") {
          data = { id: "400000000000000001", username: "tester", avatar_url: null };
        } else if (u.pathname === "/api/guilds") {
          data = { bot_available: true, guilds: [
            { id: GA, name: "Guild A", icon: null, bot_present: true, member_count: 123 },
            { id: GB, name: "Guild B", icon: null, bot_present: true, member_count: 45 }] };
        } else if (u.pathname === "/api/public") {
          data = u.searchParams.get("path") === "stats"
            ? { online: true, members: 168, guilds: 2, commands: 209 }
            : { commands: [] };
        } else if (u.pathname === "/api/guild-config") {
          data = { nickname: "", welcome_text: "hi", channels: {},
            channels_available: [{ id: CH1, name: "general", type: "text" }],
            features: { automod: true } };
        } else if (u.pathname === "/api/security-ops") {
          const gid2 = u.searchParams.get("guild_id");
          data = { guild_id: gid2, generated_at: "2026-12-25T00:00:00Z",
            sources: { logs: true, overview: true, backups: true,
              panic: true, antibetray: true, warden: true,
              imageblock: true, music: true },
            recorded_incidents: [{ id: 7, action: "antibetray",
              category: "antibetray", actor_id: "300000000000000001",
              target_id: "500000000000000001",
              detail: "channel_delete -> alert_only",
              at: "2026-12-24T10:00:00Z" }],
            permission_changes: [{ id: 8, action: "extraowner-add",
              category: "permission_change",
              actor_id: "300000000000000001",
              target_id: "500000000000000002", detail: "dashboard",
              at: "2026-12-24T11:00:00Z" }],
            recent_events: [], event_counts: { antibetray: 1 },
            incident_tracking: { supported: true,
              note: "Tracked incidents are loaded from the bot " +
                "incident store." },
            gateway: { online: true, latency_ms: 42, uptime_seconds: 3600,
              open_mod_cases: 0, open_tickets: 1 },
            modules: [{ key: "automod", name: "Automod", enabled: true },
              { key: "leveling", name: "Leveling", enabled: false }],
            backup: { snapshot_exists: true, snapshot_size_bytes: 123,
              last_snapshot_at: "2026-12-24T09:00:00Z",
              server_backup_exists: false,
              database_exists: true, database_size_bytes: 456,
              database_modified_at: "2026-12-24T12:00:00Z",
              schedule: "manual", enforcement: "mixed" },
            protection: {},
            queue: { playing: false, length: 0 },
            queue_note: "Music queue is the only queue the bot reports.",
            bot_auth_events: { reported: true,
              note: "Bot API security counts are shown with the " +
                "tracked incidents above." },
            dashboard_events: { scope: "dashboard-instance",
              since: "2026-12-25T00:00:00Z", retained: 2,
              counts: { failed_auth: 1, permission_denied: 1,
                rate_limit: 0 } },
            rate_limit_backend: "per-instance-memory" };
        } else if (u.pathname === "/api/console-proxy") {
          const p = u.searchParams.get("path");
          const gid = u.searchParams.get("guild_id");
          if (failPaths.has(p)) {
            status = 502;
            data = { error: "Could not reach the bot API.", error_id: "abc123" };
          } else if (method === "POST") {
            if (options.postResponder) {
              const r = options.postResponder(p, body, gid);
              status = r.status; data = r.data;
            } else if (p === "/api/security/incidents/transition") {
              if (options.failTransition) {
                status = 409;
                data = { error: "Incident must be acknowledged first." };
              } else {
                options.incidentStatus = body.status;
                data = { ok: true, message: "Incident " + body.status + "." };
              }
            } else if (p === "/api/config/autorole") {
              data = { guild_id: gid, autorole_role_ids: body.role_ids,
                role_ids: body.role_ids };
            } else {
              data = { ok: true, message: "done" };
            }
          } else {
            data = payload(p, gid, options);
          }
        }
        return { ok: status < 300, status, json: async () => data };
      };
    }
  });
  dom.window.eval(APP);
  return { dom, window: dom.window, document: dom.window.document,
    calls, failPaths };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, label) {
  for (let i = 0; i < 100; i++) {
    if (fn()) return;
    await sleep(25);
  }
  throw new Error("timed out waiting for: " + label);
}
async function openGuild(ctx, gid) {
  await waitFor(() => ctx.document.querySelector(
    '[data-open-guild="' + gid + '"]'), "server list");
  ctx.document.querySelector('[data-open-guild="' + gid + '"]').click();
  await waitFor(() => ctx.document.querySelectorAll("[data-module]").length === 31,
    "console nav");
}
async function gotoModule(ctx, id) {
  ctx.document.querySelector('[data-module="' + id + '"]').click();
  await sleep(80);
  return ctx.document.getElementById("pageContent");
}

const domTest = JSDOM ? test : test.skip;

domTest("all 31 console modules render real content, no error state", async () => {
  const ctx = makeDom();
  try {
    await openGuild(ctx, GA);
    const modules = [...ctx.document.querySelectorAll("[data-module]")]
      .map((b) => b.getAttribute("data-module"));
    assert.strictEqual(modules.length, 31);
    assert.strictEqual(new Set(modules).size, 31, "module ids unique");
    for (const id of modules) {
      const content = await gotoModule(ctx, id);
      const text = content.textContent.replace(/\s+/g, " ").trim();
      assert.ok(text.length > 10, id + " rendered content");
      assert.ok(!/Something went wrong/.test(text), id + " no error state");
      assert.ok(!content.querySelector(".skeleton"), id + " not stuck loading");
    }
    // Deep link + persistence reflect the last module and guild.
    assert.strictEqual(ctx.window.location.hash,
      "#control/analytics?guild=" + GA);
    assert.deepStrictEqual(
      JSON.parse(ctx.window.localStorage.getItem("pn_console")),
      { guild_id: GA, module: "analytics" });
  } finally { ctx.window.close(); }
});

domTest("Security Center shows real section data and no score", async () => {
  const ctx = makeDom();
  try {
    await openGuild(ctx, GA);
    const content = await gotoModule(ctx, "security");
    const text = content.textContent.replace(/\s+/g, " ");
    assert.match(text, /Security Center/);
    assert.match(text, /no security score/i);
    assert.ok(!/\d+%\s*(secure|protected)/i.test(text), "no fake score");
    assert.match(text, /Action limit: 3/);          // from /api/config
    assert.match(text, /Attack reversal: On/);
    assert.match(text, /Filters on: Anti-link, Scam/);
    assert.match(text, /Captcha verification: On/);
    assert.match(text, /Panic off/);                // console/panic live
    assert.match(text, /Threshold: 5 actions \/ 60s/); // antibetray config
    assert.match(text, /Recent blocked reported by bot: 1/); // imageblock live
    assert.ok(!/Unavailable/.test(text), "all sections answered");
    assert.match(text, /Security Operations Center/);
    assert.match(text, /Tracked incidents/);
    assert.match(text, /antibetray/);
    assert.match(text, /extraowner-add/);
    assert.ok(!/does not store incident acknowledgement/.test(text));
    assert.match(text, /Bot API security events/);
    assert.match(text, /Failed auth 3|Failed auth/);
    assert.match(text, /42 ms/);
    // Acknowledge goes through the real transition route with no
    // client-asserted identity, then the list re-reads fresh state.
    const ackBtn = content.querySelector(
      '[data-incident-transition="7"]');
    assert.ok(ackBtn, "acknowledge button for open incident");
    assert.strictEqual(ackBtn.textContent, "Acknowledge");
    ackBtn.click();
    await waitFor(() => {
      const b = content.querySelector('[data-incident-transition="7"]');
      return b && b.textContent === "Mark contained";
    }, "incident acknowledged, contain button shown");
    const transitionCall = ctx.calls.find((c) =>
      c.method === "POST" &&
      new URLSearchParams(c.search).get("path") ===
        "/api/security/incidents/transition");
    assert.ok(transitionCall, "transition POST sent");
    assert.deepStrictEqual(transitionCall.body,
      { incident_id: 7, status: "acknowledged" });
    assert.ok(ctx.calls.some((c) => c.pathname === "/api/security-ops"),
      "SOC fetched from its endpoint");
    const paths = ctx.calls
      .filter((c) => c.pathname === "/api/console-proxy")
      .map((c) => new URLSearchParams(c.search).get("path"));
    for (const p of ["/api/config", "/api/console/panic",
      "/api/console/antibetray", "/api/console/warden",
      "/api/console/imageblock"]) {
      assert.ok(paths.includes(p), "fetched real " + p);
    }
  } finally { ctx.window.close(); }
});

domTest("Security Center: failed sections say Unavailable, never guessed", async () => {
  const ctx = makeDom({ failPaths: ["/api/console/panic", "/api/console/warden"] });
  try {
    await openGuild(ctx, GA);
    const content = await gotoModule(ctx, "security");
    const text = content.textContent.replace(/\s+/g, " ");
    assert.match(text, /Unavailable/);
    assert.match(text, /no status is shown rather than guessed/);
    assert.match(text, /Action limit: 3/, "config-backed cards still real");
    assert.ok(!/Panic off|Panic active/.test(text),
      "no invented panic state");
  } finally { ctx.window.close(); }
});

domTest("autorole: preselected, real save, confirmed state, dirty tracking", async () => {
  const ctx = makeDom();
  try {
    await openGuild(ctx, GA);
    const content = await gotoModule(ctx, "roles");
    const box = (id) => content.querySelector('[data-autorole-id="' + id + '"]');
    assert.ok(box(R1).checked, "current auto-role preselected from bot data");
    assert.ok(!box(R2).checked);
    assert.ok(box(GA).disabled, "@everyone cannot be picked");
    const save = ctx.document.getElementById("autoroleSave");
    assert.ok(save.disabled, "save disabled until something changes");
    box(R2).click();
    assert.ok(!save.disabled, "save enabled after a change");
    save.click();
    await waitFor(() => /Saved/.test(
      ctx.document.getElementById("autoroleStatus").textContent), "saved status");
    const post = ctx.calls.find((c) => c.method === "POST" &&
      new URLSearchParams(c.search).get("path") === "/api/config/autorole");
    assert.ok(post, "autorole POST sent");
    assert.deepStrictEqual(post.body, { role_ids: [R1, R2] });
    assert.strictEqual(new URLSearchParams(post.search).get("guild_id"), GA);
    assert.match(ctx.document.getElementById("autoroleStatus").textContent,
      /2 auto-roles/);
    assert.ok(save.disabled, "save disabled again after confirmed save");
  } finally { ctx.window.close(); }
});

domTest("autorole: bot rejection is an error state, never a fake save", async () => {
  const ctx = makeDom({
    postResponder: () => ({ status: 400,
      data: { error: "role is not safe to auto-grant", error_id: "e1" } })
  });
  try {
    await openGuild(ctx, GA);
    const content = await gotoModule(ctx, "roles");
    content.querySelector('[data-autorole-id="' + R2 + '"]').click();
    ctx.document.getElementById("autoroleSave").click();
    await waitFor(() => /Not saved/.test(
      ctx.document.getElementById("autoroleStatus").textContent), "error status");
    const status = ctx.document.getElementById("autoroleStatus");
    assert.match(status.textContent, /not safe to auto-grant/);
    assert.match(status.className, /error/);
    assert.ok(!/Auto-roles saved/.test(ctx.document.body.textContent),
      "no success toast");
    assert.ok(content.querySelector('[data-autorole-id="' + R2 + '"]').checked,
      "selection kept so the user can fix it");
    assert.ok(!ctx.document.getElementById("autoroleSave").disabled,
      "save re-enabled for retry");
  } finally { ctx.window.close(); }
});

domTest("autorole: unreported current set disables saving honestly", async () => {
  const ctx = makeDom({ autoroleReported: false });
  try {
    await openGuild(ctx, GA);
    const content = await gotoModule(ctx, "roles");
    assert.strictEqual(ctx.document.getElementById("autoroleSave"), null);
    assert.match(content.textContent, /did not report the current auto-role set/);
    assert.ok(content.querySelector('[data-autorole-id="' + R1 + '"]').disabled);
  } finally { ctx.window.close(); }
});

domTest("guild switching re-fetches and renders the other guild only", async () => {
  const ctx = makeDom();
  try {
    await openGuild(ctx, GA);
    let content = await gotoModule(ctx, "overview");
    assert.match(content.textContent, /Guild A/);
    ctx.window.location.hash = "#servers";
    await waitFor(() => ctx.document.querySelector(
      '[data-open-guild="' + GB + '"]'), "server list again");
    ctx.document.querySelector('[data-open-guild="' + GB + '"]').click();
    await waitFor(() => /Guild B/.test(
      ctx.document.getElementById("pageContent").textContent), "guild B overview");
    content = ctx.document.getElementById("pageContent");
    assert.ok(!/Guild A/.test(content.textContent), "no stale guild A data");
    assert.strictEqual(ctx.window.location.hash,
      "#control/overview?guild=" + GB);
    assert.deepStrictEqual(
      JSON.parse(ctx.window.localStorage.getItem("pn_console")),
      { guild_id: GB, module: "overview" });
    const overviewCalls = ctx.calls.filter((c) =>
      new URLSearchParams(c.search).get("path") === "/api/overview");
    const overviewGuilds = overviewCalls.map((c) =>
      new URLSearchParams(c.search).get("guild_id"));
    assert.strictEqual(overviewGuilds[0], GA);
    assert.strictEqual(overviewGuilds[overviewGuilds.length - 1], GB);
  } finally { ctx.window.close(); }
});

domTest("deep link restores guild + module after a refresh", async () => {
  const ctx = makeDom({ hash: "#control/roles?guild=" + GB });
  try {
    await waitFor(() => ctx.document.getElementById("autoroleSave"),
      "roles module restored");
    assert.strictEqual(ctx.document.getElementById("pageTitle").textContent,
      "Roles");
    const rolesCall = ctx.calls.find((c) =>
      new URLSearchParams(c.search).get("path") === "/api/roles");
    assert.strictEqual(new URLSearchParams(rolesCall.search).get("guild_id"), GB);
  } finally { ctx.window.close(); }
});

domTest("API failure shows an error with retry; retry recovers", async () => {
  const ctx = makeDom({ failPaths: ["/api/overview"] });
  try {
    await openGuild(ctx, GA);
    await waitFor(() => ctx.document.querySelector("[data-retry]"),
      "error state with retry");
    assert.match(ctx.document.getElementById("pageContent").textContent,
      /Could not reach the bot API/);
    ctx.failPaths.delete("/api/overview");
    ctx.document.querySelector("[data-retry]").click();
    await waitFor(() => /Guild A/.test(
      ctx.document.getElementById("pageContent").textContent), "recovered");
  } finally { ctx.window.close(); }
});

test("mobile layout: viewport, breakpoints, no horizontal overflow traps", () => {
  assert.match(INDEX, /<meta name="viewport" content="width=device-width, initial-scale=1\.0, viewport-fit=cover">/);
  assert.ok(!/100vw/.test(CSS), "no 100vw widths (scrollbar overflow)");
  assert.match(CSS, /body\{[^}]*overflow-x:hidden/);
  assert.match(CSS, /\.pn-table-wrap\{overflow-x:auto/);
  assert.match(CSS, /@media \(max-width:860px\)/);
  assert.match(CSS, /@media\(max-width:640px\)\{\.seg-tabs\{width:100%\}/);
  assert.match(CSS, /\.save-bar\{bottom:calc\(88px \+ env\(safe-area-inset-bottom\)\)\}/,
    "save bar clears the mobile bottom nav");
  assert.match(CSS, /\.autorole-grid\{display:grid;grid-template-columns:repeat\(auto-fit,minmax\(min\(240px,100%\),1fr\)\)/,
    "autorole picker collapses to one column on narrow screens");
  assert.match(CSS, /--accent:#cf7d9b/, "baby pink accent");
  assert.ok(!/#00ff|#0ff\b|#39ff14|#ff00ff/i.test(CSS), "no neon colours");
});

domTest("verify link: nonce carried into login href, scrubbed from hash", async () => {
  const nonce = "AbC-123_xYz".repeat(4); // 44 urlsafe chars, bot-shaped
  const ctx = makeDom({ hash: "#verify?guild=" + GA + "&nonce=" + nonce });
  try {
    await waitFor(() => ctx.document.querySelector(
      '#dashContent a[href^="/api/auth/login"]'), "verify login link");
    const link = ctx.document.querySelector(
      '#dashContent a[href^="/api/auth/login"]');
    assert.strictEqual(link.getAttribute("href"),
      "/api/auth/login?guild=" + GA + "&nonce=" + nonce);
    assert.strictEqual(ctx.window.location.hash, "#verify?guild=" + GA,
      "one-time nonce scrubbed from address bar/history");
  } finally { ctx.window.close(); }

  // Older link without a nonce still offers plain guild login.
  const plain = makeDom({ hash: "#verify?guild=" + GA });
  try {
    await waitFor(() => plain.document.querySelector(
      '#dashContent a[href^="/api/auth/login"]'), "plain verify login link");
    assert.strictEqual(plain.document.querySelector(
      '#dashContent a[href^="/api/auth/login"]').getAttribute("href"),
      "/api/auth/login?guild=" + GA);
  } finally { plain.window.close(); }

  // Present-but-malformed nonce: honest error, no login button.
  const bad = makeDom({ hash: "#verify?guild=" + GA + "&nonce=short" });
  try {
    await waitFor(() => /verification link is incomplete/.test(
      bad.document.getElementById("dashContent").textContent),
      "incomplete-link error");
    assert.strictEqual(bad.document.querySelector(
      '#dashContent a[href^="/api/auth/login"]'), null);
    assert.ok(!bad.window.location.hash.includes("short"),
      "malformed nonce scrubbed too");
  } finally { bad.window.close(); }
});

domTest("cards: rank/profile/music/giveaway/stats render real API data", async () => {
  const ctx = makeDom();
  try {
    await openGuild(ctx, GA);
    // Overview live cards pull each section from the bot API.
    let content = await gotoModule(ctx, "overview");
    await waitFor(() => /Live cards/.test(content.textContent) &&
      /Lo-fi Beats/.test(content.textContent), "overview live cards");
    await waitFor(() => /Top member profile/.test(content.textContent) &&
      /Reputation/.test(content.textContent), "overview full profile");
    let text = content.textContent.replace(/\s+/g, " ");
    assert.match(text, /Jagmohan/);            // enriched top rank/richest
    assert.match(text, /@jag/);
    assert.match(text, /Rank #1/);
    assert.match(text, /Nitro/);               // active giveaway
    assert.match(text, /Requested by\s*Jagmohan/); // music requester
    assert.match(text, /Server activity/);     // stats card
    assert.ok(content.querySelector(
      '#liveCards img.pn-avatar[src^="https://cdn.discordapp.com/"]'),
      "enriched avatar rendered");
    assert.ok(content.querySelectorAll("#liveCards .pn-info-card").length >= 5,
      "five live cards on overview");
    assert.ok(!/\bnull\b/.test(text), "null profile fields omitted");

    content = await gotoModule(ctx, "leveling");
    await waitFor(() => /Top ranked profile/.test(content.textContent) &&
      /First steps/.test(content.textContent), "leveling full profile");
    text = content.textContent.replace(/\s+/g, " ");
    assert.match(text, /Rank cards/);
    assert.match(text, /Jagmohan/);
    assert.match(text, /150 \/ 300 XP to Level 2/); // bot XP curve
    assert.ok(!/usernames and avatars are not in the API/.test(text));
    assert.ok(content.querySelector(".pn-progress"), "XP progress bar");

    content = await gotoModule(ctx, "economy");
    await waitFor(() => /Richest member profile/.test(content.textContent) &&
      /Invites/.test(content.textContent), "economy full profile");
    text = content.textContent.replace(/\s+/g, " ");
    assert.match(text, /Profile cards/);
    assert.match(text, /1,500/);               // total coins
    assert.match(text, /66\.7%/);              // share of coins
    assert.match(text, /Reputation 9|Reputation/);
    assert.ok(!/not in the API yet/.test(text));

    content = await gotoModule(ctx, "giveaways");
    text = content.textContent.replace(/\s+/g, " ");
    assert.match(text, /Nitro/);
    assert.match(text, /Ends in/);
    assert.match(text, /Old prize/);
    assert.match(text, /Host\s*Jagmohan/);       // enriched host_name
    assert.match(text, /Winner names\s*Jagmohan/); // enriched winners
    assert.match(text, /Entrants\s*—/);          // entrants null, honest

    content = await gotoModule(ctx, "music");
    text = content.textContent.replace(/\s+/g, " ");
    assert.match(text, /Lo-fi Beats/);
    assert.match(text, /Requested by Jagmohan/);
    assert.match(text, /chill vc/);
    assert.match(text, /Next Song/);
    assert.match(text, /Requested by Gorr/);

    content = await gotoModule(ctx, "analytics");
    text = content.textContent.replace(/\s+/g, " ");
    assert.match(text, /Voice time tracked/);
    assert.match(text, /Coins in economy/);
    assert.match(text, /!ping/);
    assert.match(text, /Jagmohan/);            // enriched top chatter
  } finally { ctx.window.close(); }
});

domTest("cards: failed live-card section says Unavailable, never guessed", async () => {
  const ctx = makeDom({ failPaths: ["/api/giveaways", "/api/music/state"] });
  try {
    await openGuild(ctx, GA);
    const content = await gotoModule(ctx, "overview");
    await waitFor(() => /Unavailable/.test(content.textContent),
      "unavailable live card");
    const text = content.textContent.replace(/\s+/g, " ");
    assert.match(text, /nothing is shown rather than guessed/);
    assert.match(text, /Jagmohan/, "healthy sections still real");
    assert.ok(!/Nitro/.test(text), "no invented giveaway");
  } finally { ctx.window.close(); }
});


domTest("SOC transition failure shows real error, status unchanged", async () => {
  const ctx = makeDom({ failTransition: true });
  try {
    await openGuild(ctx, GA);
    const content = await gotoModule(ctx, "security");
    const btn = content.querySelector('[data-incident-transition="7"]');
    assert.ok(btn, "acknowledge button present");
    btn.click();
    await waitFor(() => /Not updated: Incident must be acknowledged first\./
      .test(content.textContent), "real 409 error shown inline");
    const after = content.querySelector('[data-incident-transition="7"]');
    assert.strictEqual(after.textContent, "Acknowledge",
      "no fake success: still open, button restored");
    assert.strictEqual(after.disabled, false);
  } finally { ctx.window.close(); }
});
