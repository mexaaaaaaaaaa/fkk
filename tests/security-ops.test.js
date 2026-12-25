// Maximum-defense tests: API security headers, strict query/body
// schemas, request-size limits, CSRF signal checks, sensitive-key
// stripping, and the Security Operations Center endpoint (real bot
// data classification, honest empty/unavailable states, IDOR, owner-
// only dashboard-event detail, cache/dedupe). Discord + bot stubbed.
"use strict";

process.env.SESSION_SECRET = "test-session-secret-at-least-32-chars-long!!";
process.env.DISCORD_CLIENT_ID = "123456789012345678";
process.env.DISCORD_CLIENT_SECRET = "test-client-secret";
process.env.BOT_API_URL = "http://bot.test";
const OWNER_UID = "300000000000000001";
process.env.BOT_OWNER_ID = OWNER_UID;
delete process.env.KV_REST_API_URL;
delete process.env.KV_REST_API_TOKEN;
delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.UPSTASH_REDIS_REST_TOKEN;

const test = require("node:test");
const assert = require("node:assert");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const lib = require("../api/_lib");
const consoleProxy = require("../api/console-proxy");
const guildConfig = require("../api/guild-config");
const guildSetup = require("../api/guild-setup");
const membersHandler = require("../api/members");
const publicHandler = require("../api/public");
const securityOps = require("../api/security-ops");
const logoutHandler = require("../api/auth/logout");

const GUILD_A = "200000000000000001";
const GUILD_B = "200000000000000002";
let counter = 1000;
function freshUid() {
  counter += 1;
  return "1000000000000" + String(counter).padStart(4, "0");
}
function freshIp() {
  counter += 1;
  return "10.9." + Math.floor(counter / 250) + "." + (counter % 250);
}

let botCalls = [];
let guildsByToken = new Map();
let botResponder = null;
function jsonResponse(status, data) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
    headers: { get: () => null },
    body: null,
    arrayBuffer: async () => Buffer.from(JSON.stringify(data || {}))
  };
}
global.fetch = async (url, options) => {
  const u = String(url);
  const opts = options || {};
  if (u.includes("discord.com/api/v10/users/@me/guilds")) {
    const token = String((opts.headers || {}).Authorization || "")
      .replace("Bearer ", "");
    const guilds = guildsByToken.get(token);
    if (!guilds) return jsonResponse(401, { message: "401: Unauthorized" });
    return jsonResponse(200, guilds);
  }
  if (u.includes("discord.com/api/v10/oauth2/token/revoke")) {
    return jsonResponse(200, {});
  }
  if (u.startsWith("http://bot.test")) {
    const parsed = new URL(u);
    const body = opts.body ? JSON.parse(opts.body) : null;
    botCalls.push({ path: parsed.pathname, query: parsed.search, body,
      method: opts.method || "GET" });
    if (botResponder) return botResponder(parsed.pathname, body, parsed);
    return jsonResponse(200, { ok: true, message: "done" });
  }
  throw new Error("unexpected fetch in test: " + u);
};
function resetStubs() {
  botCalls = [];
  guildsByToken = new Map();
  botResponder = null;
}
function mockRes() {
  const headers = {};
  return {
    statusCode: 0, body: "", headers,
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    getHeader(k) { return headers[k.toLowerCase()]; },
    end(chunk) { this.body = chunk ? String(chunk) : ""; },
    json() { return JSON.parse(this.body || "{}"); }
  };
}
function mockReq(opts) {
  const o = opts || {};
  return {
    method: o.method || "GET",
    url: o.url || "/",
    headers: Object.assign({ host: "dash.example.com" }, o.headers || {}),
    body: o.body,
    socket: { remoteAddress: o.ip || freshIp() }
  };
}
function adminGuild(id) {
  return { id, name: "Guild " + id.slice(-1), icon: null,
    permissions: "8", owner: false };
}
function sessionCookie(uid, guildIds) {
  const at = "at-" + uid + "-" + Math.random().toString(36).slice(2);
  guildsByToken.set(at, (guildIds || []).map(adminGuild));
  const now = Date.now();
  const sealed = lib.seal({
    uid, username: "tester", avatar: null, at, rt: "rt-" + uid,
    iat: now, exp: now + lib.SESSION_MAX_AGE * 1000,
    at_exp: now + 3600 * 1000,
    jti: crypto.randomBytes(16).toString("hex")
  });
  return "__Host-pn_session=" + encodeURIComponent(sealed);
}
function authedReq(uid, guildIds, opts) {
  const o = opts || {};
  o.headers = Object.assign(
    { cookie: sessionCookie(uid, guildIds) }, o.headers || {});
  if (o.method === "POST") {
    o.headers["content-type"] = o.headers["content-type"] || "application/json";
    o.headers.origin = o.headers.origin || "https://dash.example.com";
  }
  return mockReq(o);
}

// ---------------------------------------------------------- headers
test("security headers on JSON success, error and redirect responses", async () => {
  resetStubs();
  const res = mockRes();
  await securityOps(mockReq({
    url: "/api/security-ops?guild_id=" + GUILD_A
  }), res);
  assert.strictEqual(res.statusCode, 401);
  assert.ok(res.json().error_id);
  for (const [k, v] of [
    ["content-security-policy", /default-src 'none'/],
    ["content-security-policy", /frame-ancestors 'none'/],
    ["x-content-type-options", /nosniff/],
    ["x-frame-options", /DENY/],
    ["referrer-policy", /no-referrer/],
    ["cross-origin-resource-policy", /same-origin/],
    ["strict-transport-security", /max-age=31536000/],
    ["cache-control", /no-store/]
  ]) {
    assert.match(String(res.headers[k] || ""), v, k);
  }
  const redir = mockRes();
  lib.redirect(redir, "/#servers");
  assert.match(String(redir.headers["content-security-policy"] || ""),
    /default-src 'none'/);
  // Static header config carries the same protections for the page.
  const vercel = JSON.parse(fs.readFileSync(
    path.join(__dirname, "..", "vercel.json"), "utf8"));
  const all = vercel.headers.find((r) => r.source === "/(.*)");
  const byKey = Object.fromEntries(all.headers.map((h) => [h.key, h.value]));
  assert.match(byKey["Content-Security-Policy"], /object-src 'none'/);
  assert.match(byKey["Content-Security-Policy"], /frame-ancestors 'none'/);
  assert.strictEqual(byKey["Cross-Origin-Opener-Policy"], "same-origin");
});

// ----------------------------------------------------- strict schemas
test("strict query schema: unknown and duplicated params are 400", async () => {
  resetStubs();
  const uid = freshUid();
  const cases = [
    [consoleProxy, "/api/console-proxy?path=/api/overview&guild_id=" +
      GUILD_A + "&guild_id=" + GUILD_B],
    [consoleProxy, "/api/console-proxy?path=/api/overview&guild_id=" +
      GUILD_A + "&admin=1"],
    [guildConfig, "/api/guild-config?guild_id=" + GUILD_A + "&x=1"],
    [membersHandler, "/api/members?action=count&guild_id=" + GUILD_A],
    [securityOps, "/api/security-ops?guild_id=" + GUILD_A + "&path=/api/logs"],
    [publicHandler, "/api/public?path=stats&guild_id=" + GUILD_A]
  ];
  for (const [handler, url] of cases) {
    const res = mockRes();
    await handler(authedReq(uid, [GUILD_A], { url }), res);
    assert.strictEqual(res.statusCode, 400, url);
    assert.ok(res.json().error_id, url);
  }
  assert.strictEqual(botCalls.length, 0, "bot never called");
});

test("strict body schema: unknown keys 400 on every write endpoint", async () => {
  resetStubs();
  const uid = freshUid();
  const cases = [
    [guildConfig, "/api/guild-config",
      { guild_id: GUILD_A, nickname: "x", evil: 1 }],
    [guildSetup, "/api/guild-setup",
      { guild_id: GUILD_A, action: "auto_detect", evil: 1 }],
    [membersHandler, "/api/members",
      { action: "restore", guild_id: GUILD_A, evil: 1 }, OWNER_UID],
    [consoleProxy,
      "/api/console-proxy?path=/api/console/panic&guild_id=" + GUILD_A,
      { enabled: true, lockdown_message: "hi" }]
  ];
  for (const [handler, url, body, asUid] of cases) {
    const res = mockRes();
    await handler(authedReq(asUid || uid, [GUILD_A],
      { method: "POST", url, body }), res);
    assert.strictEqual(res.statusCode, 400, url);
  }
  assert.strictEqual(botCalls.length, 0);
  // guild-config query/body guild mismatch is ambiguous -> 400.
  const res = mockRes();
  await guildConfig(authedReq(uid, [GUILD_A, GUILD_B], {
    method: "POST",
    url: "/api/guild-config?guild_id=" + GUILD_A,
    body: { guild_id: GUILD_B, nickname: "x" }
  }), res);
  assert.strictEqual(res.statusCode, 400);
  assert.strictEqual(botCalls.length, 0);
});

// ------------------------------------------------------- size limits
test("request size: declared oversize 413, long URL 414, byte-accurate body cap", async () => {
  resetStubs();
  const uid = freshUid();
  let res = mockRes();
  await consoleProxy(authedReq(uid, [GUILD_A], {
    method: "POST",
    url: "/api/console-proxy?path=/api/config/captcha&guild_id=" + GUILD_A,
    body: { enabled: true },
    headers: { "content-length": String(600 * 1024) }
  }), res);
  assert.strictEqual(res.statusCode, 413);
  res = mockRes();
  await logoutHandler(mockReq({
    method: "POST", url: "/api/auth/logout",
    headers: { origin: "https://dash.example.com",
      "content-type": "application/json",
      "content-length": String(64 * 1024) }
  }), res);
  assert.strictEqual(res.statusCode, 413, "logout takes no large body");
  res = mockRes();
  await publicHandler(mockReq({
    url: "/api/public?path=stats&pad=" + "x".repeat(5000)
  }), res);
  assert.strictEqual(res.statusCode, 414);
  // Multibyte body: char count under the cap, byte count over it.
  const big = { text: "é".repeat(300 * 1024) };
  assert.strictEqual(await lib.readJsonBody(
    { headers: {}, body: JSON.stringify(big) }), null);
  assert.strictEqual(botCalls.length, 0);
});

// --------------------------------------------------------------- CSRF
test("CSRF: contradictory Origin/Sec-Fetch and foreign Referer blocked", async () => {
  resetStubs();
  const uid = freshUid();
  const url = "/api/console-proxy?path=/api/config/captcha&guild_id=" + GUILD_A;
  let res = mockRes();
  await consoleProxy(authedReq(uid, [GUILD_A], {
    method: "POST", url, body: { enabled: true },
    headers: { "sec-fetch-site": "cross-site" } // Origin says same-site
  }), res);
  assert.strictEqual(res.statusCode, 403);
  res = mockRes();
  const req = authedReq(uid, [GUILD_A], {
    method: "POST", url, body: { enabled: true },
    headers: { referer: "https://evil.example.com/page" }
  });
  delete req.headers.origin;
  await consoleProxy(req, res);
  assert.strictEqual(res.statusCode, 403);
  assert.strictEqual(botCalls.length, 0);
});

// ---------------------------------------------------- sensitive strip
test("stripSensitive: token-ish keys and deep nesting never pass through", () => {
  const out = lib.stripSensitive({
    ok: 1,
    access_token: "x", nested: { bot_token: "y", keep: 2 },
    deep: { a: { b: { c: { d: { e: { f: { g: { h: { i: { secret: "z" } } } } } } } } } },
    transcript_token: "link-token-kept-for-admins",
    token: "transcript-link-token"
  }, 0);
  const text = JSON.stringify(out);
  assert.ok(!text.includes('"x"') && !text.includes('"y"') &&
    !text.includes('"z"'), "secrets stripped at any depth");
  assert.strictEqual(out.nested.keep, 2);
  assert.strictEqual(out.transcript_token, "link-token-kept-for-admins");
  const parsed = lib.parseJsonPreservingIds(
    '{"user_id":300000000000000001,"latency_ms":37,"ratio":1.5}');
  assert.strictEqual(parsed.user_id, "300000000000000001");
  assert.strictEqual(parsed.latency_ms, 37);
  assert.strictEqual(parsed.ratio, 1.5);
});

// ------------------------------------------------------------ SOC data
function socBotResponder(overrides) {
  const o = overrides || {};
  return (pathname) => {
    if (o.fail && o.fail.includes(pathname)) {
      return jsonResponse(500, { error: "boom" });
    }
    switch (pathname) {
      case "/api/logs": return jsonResponse(200, {
        guild_id: GUILD_A,
        history: o.history !== undefined ? o.history : [
          { id: 11, user_id: "500000000000000001",
            moderator_id: "300000000000000001", action: "antibetray",
            reason: "channel_delete -> remove_roles",
            created_at: "2026-12-24 10:00:00" },
          { id: 10, user_id: "500000000000000002",
            moderator_id: "300000000000000001", action: "extraowner-add",
            reason: "dashboard", created_at: "2026-12-24 09:00:00" },
          { id: 9, user_id: 0, moderator_id: 0, action: "raidmode",
            reason: "auto-on (join rate)",
            created_at: "2026-12-24 08:00:00" },
          { id: 8, user_id: "500000000000000003",
            moderator_id: "300000000000000001", action: "ban",
            reason: "spam", created_at: "2026-12-24 07:00:00" },
          { id: 7, user_id: "500000000000000004",
            moderator_id: "300000000000000001", action: "warden-grant",
            reason: "ban 5/h", created_at: "2026-12-24 06:00:00" }
        ],
        cases: [], joins: [], tickets: []
      });
      case "/api/overview": return jsonResponse(200, {
        online: true, latency_ms: 37, uptime_seconds: 7200,
        open_mod_cases: 2, open_tickets: 1,
        features: [{ key: "automod", name: "Automod", enabled: true },
          { key: "leveling", name: "Leveling", enabled: false }]
      });
      case "/api/console/backups": return jsonResponse(200, {
        config: { schedule: "manual",
          last_backup: { at: "2026-12-24T05:00:00Z" } },
        live: { console_snapshot_exists: true,
          console_snapshot_size_bytes: 2048,
          server_backup: { exists: false, matches_this_guild: false },
          database: { exists: true, size_bytes: 9999,
            modified_at: "2026-12-24T11:00:00Z" } },
        enforcement: "mixed"
      });
      case "/api/console/panic": return jsonResponse(200, {
        config: { enabled: true },
        live: { panic_on: false, raidmode_enabled: true,
          antiraid_lockdown: false, verification_level: "high",
          missing_permissions: [] },
        enforcement: "real"
      });
      case "/api/console/antibetray": return jsonResponse(200, {
        config: { enabled: true, action: "alert_only", threshold: 3,
          window_seconds: 60 },
        live: {}, enforcement: "real"
      });
      case "/api/console/warden": return jsonResponse(200, {
        config: { enabled: true },
        live: { grants: [{ user_id: "1" }], audit: [{}, {}] },
        enforcement: "real"
      });
      case "/api/console/imageblock": return jsonResponse(200, {
        config: { enabled: false, action: "delete" },
        live: { recent_blocked: [{}] }, enforcement: "real"
      });
      case "/api/music/state": return jsonResponse(200, {
        playing: true, queue: [{}, {}, {}]
      });
      default: return jsonResponse(200, { ok: true });
    }
  };
}

test("SOC: real bot records classified, health/backup/queue/module states", async () => {
  resetStubs();
  botResponder = socBotResponder();
  const uid = freshUid();
  const res = mockRes();
  await securityOps(authedReq(uid, [GUILD_A], {
    url: "/api/security-ops?guild_id=" + GUILD_A
  }), res);
  assert.strictEqual(res.statusCode, 200);
  const d = res.json();
  assert.strictEqual(d.guild_id, GUILD_A);
  assert.deepStrictEqual(
    d.recorded_incidents.map((e) => e.action), ["antibetray", "raidmode"]);
  assert.deepStrictEqual(
    d.permission_changes.map((e) => e.action),
    ["extraowner-add", "warden-grant"]);
  assert.strictEqual(d.event_counts.moderation, 1);
  assert.strictEqual(d.recorded_incidents[0].actor_id, "300000000000000001");
  assert.strictEqual(d.recorded_incidents[1].actor_id, null, "0 actor is not a user");
  assert.strictEqual(d.gateway.latency_ms, 37);
  assert.strictEqual(d.gateway.online, true);
  assert.strictEqual(d.backup.snapshot_exists, true);
  assert.strictEqual(d.backup.database_exists, true);
  assert.strictEqual(d.queue.length, 3);
  assert.strictEqual(d.protection.panic.raidmode_enabled, true);
  assert.strictEqual(d.protection.warden.active_grants, 1);
  assert.deepStrictEqual(d.modules.map((m) => m.enabled), [true, false]);
  // Tracked incidents + bot API security counts live in the bot
  // incident store, read fresh via the console proxy.
  assert.strictEqual(d.incident_tracking.supported, true);
  assert.match(d.incident_tracking.note, /bot incident/);
  assert.strictEqual(d.bot_auth_events.reported, true);
  assert.ok(!/score/i.test(JSON.stringify(d)), "no fake score");
  // Every bot call was guild-scoped with the session actor.
  assert.ok(botCalls.length >= 8);
  for (const c of botCalls) {
    assert.ok(c.query.includes("guild_id=" + GUILD_A), c.path);
    assert.ok(c.query.includes("_actor_id=" + uid), c.path);
  }
  // Guild admin sees dashboard-event counts, not recent detail.
  assert.ok(d.dashboard_events.counts);
  assert.strictEqual(d.dashboard_events.recent, undefined);
});

test("SOC: bot owner sees recent dashboard events; counts are real", async () => {
  resetStubs();
  botResponder = socBotResponder();
  // Generate a real failed-auth event on this instance first.
  const anon = mockRes();
  await securityOps(mockReq({
    url: "/api/security-ops?guild_id=" + GUILD_A
  }), anon);
  assert.strictEqual(anon.statusCode, 401);
  const res = mockRes();
  await securityOps(authedReq(OWNER_UID, [GUILD_A], {
    url: "/api/security-ops?guild_id=" + GUILD_A
  }), res);
  assert.strictEqual(res.statusCode, 200);
  const d = res.json();
  assert.ok(d.dashboard_events.counts.failed_auth >= 1);
  assert.ok(Array.isArray(d.dashboard_events.recent));
  assert.ok(d.dashboard_events.recent.some(
    (e) => e.type === "failed_auth" && e.error_id));
  assert.strictEqual(d.dashboard_events.scope, "dashboard-instance");
});

test("SOC: IDOR and method checks, bot untouched on denial", async () => {
  resetStubs();
  botResponder = socBotResponder();
  const uid = freshUid();
  let res = mockRes();
  await securityOps(authedReq(uid, [GUILD_A], {
    url: "/api/security-ops?guild_id=" + GUILD_B
  }), res);
  assert.strictEqual(res.statusCode, 403);
  res = mockRes();
  await securityOps(authedReq(uid, [GUILD_A], {
    method: "POST", url: "/api/security-ops?guild_id=" + GUILD_A,
    body: {}
  }), res);
  assert.strictEqual(res.statusCode, 405);
  res = mockRes();
  await securityOps(authedReq(uid, [GUILD_A], {
    url: "/api/security-ops?guild_id=not-an-id"
  }), res);
  assert.strictEqual(res.statusCode, 400);
  assert.strictEqual(botCalls.length, 0);
});

test("SOC: empty history is empty, failed source is unavailable (not guessed)", async () => {
  resetStubs();
  // Fresh guild id so the 10s cache cannot serve the previous payload.
  const guild = "200000000000000099";
  botResponder = socBotResponder({ history: [], fail: ["/api/overview"] });
  const uid = freshUid();
  const res = mockRes();
  await securityOps(authedReq(uid, [guild], {
    url: "/api/security-ops?guild_id=" + guild
  }), res);
  assert.strictEqual(res.statusCode, 200);
  const d = res.json();
  assert.deepStrictEqual(d.recorded_incidents, []);
  assert.deepStrictEqual(d.permission_changes, []);
  assert.strictEqual(d.sources.overview, false);
  assert.strictEqual(d.gateway, null);
  assert.strictEqual(d.modules, null);
  assert.strictEqual(d.sources.logs, true);
});

test("SOC: repeat load within TTL is cached, one bot fan-out", async () => {
  resetStubs();
  const guild = "200000000000000098";
  botResponder = socBotResponder();
  const uid = freshUid();
  for (let i = 0; i < 2; i++) {
    const res = mockRes();
    await securityOps(authedReq(uid, [guild], {
      url: "/api/security-ops?guild_id=" + guild
    }), res);
    assert.strictEqual(res.statusCode, 200);
  }
  const logsCalls = botCalls.filter((c) => c.path === "/api/logs").length;
  assert.strictEqual(logsCalls, 1, "second load served from cache");
});

// ------------------------------------------------------------ frontend
test("frontend: SOC honest states, cache, no identity assertion, cache bump", () => {
  const app = ["app.js","app2.js","app3.js","app4.js","app5.js"].map(f=>fs.readFileSync(path.join(__dirname,"..",f),"utf8")).join("\n");
  const index = fs.readFileSync(
    path.join(__dirname, "..", "index.html"), "utf8");
  assert.match(app, /Security Operations Center/);
  assert.match(app, /No tracked incidents recorded by the bot/);
  assert.match(app, /Tracked incidents could not be loaded/);
  assert.match(app, /Bot API security events/);
  assert.match(app, /Acknowledge/);
  assert.match(app, /Mark contained/);
  assert.match(app, /Close incident/);
  assert.match(app, /\/api\/security\/incidents\/transition/);
  assert.match(app, /\/api\/profile/);
  assert.ok(!/does not store incident acknowledgement/.test(app),
    "no stale unsupported-incident claim");
  assert.match(app, /Source unavailable/);
  assert.ok(!/body\.actor_id/.test(app),
    "browser never asserts actor identity");
  assert.match(app, /API_CACHE_TTL_MS/);
  assert.match(index, /app\.js\?v=20261225aesthetic3/);
  assert.match(index, /style\.css\?v=20261225aesthetic3/);
  assert.match(index, /app6\.js\?v=20261225aesthetic3/);
  assert.match(index, /doodleCrewFooter/);
  const css = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");
  assert.ok(!/#00ff|#0ff\b|#39ff14|#ff00ff/i.test(css), "no neon");
});


// ------------------------------------------------- incident/profile wiring
test("proxy: incidents + profile GETs forward validated params + actor", async () => {
  resetStubs();
  const uid = freshUid();
  let res = mockRes();
  await consoleProxy(authedReq(uid, [GUILD_A], {
    url: "/api/console-proxy?path=" +
      encodeURIComponent("/api/security/incidents") +
      "&guild_id=" + GUILD_A + "&status=open&page=2&per_page=20"
  }), res);
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(botCalls.length, 1);
  assert.strictEqual(botCalls[0].path, "/api/security/incidents");
  assert.ok(botCalls[0].query.includes("guild_id=" + GUILD_A));
  assert.ok(botCalls[0].query.includes("_actor_id=" + uid));
  assert.ok(botCalls[0].query.includes("status=open"));
  assert.ok(botCalls[0].query.includes("page=2"));
  assert.ok(botCalls[0].query.includes("per_page=20"));

  res = mockRes();
  await consoleProxy(authedReq(uid, [GUILD_A], {
    url: "/api/console-proxy?path=" + encodeURIComponent("/api/profile") +
      "&guild_id=" + GUILD_A + "&user_id=111111111111111111"
  }), res);
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(botCalls[1].path, "/api/profile");
  assert.ok(botCalls[1].query.includes("user_id=111111111111111111"));
  assert.ok(botCalls[1].query.includes("_actor_id=" + uid));
});

test("proxy: bad incident/profile params are 400, bot untouched", async () => {
  resetStubs();
  const uid = freshUid();
  const urls = [
    "/api/console-proxy?path=/api/security/incidents&guild_id=" + GUILD_A +
      "&status=banana",
    "/api/console-proxy?path=/api/security/incidents&guild_id=" + GUILD_A +
      "&page=0",
    "/api/console-proxy?path=/api/security/incidents&guild_id=" + GUILD_A +
      "&per_page=1000",
    "/api/console-proxy?path=/api/security/incidents&guild_id=" + GUILD_A +
      "&incident_id=" + encodeURIComponent("../etc"),
    "/api/console-proxy?path=/api/security/incidents&guild_id=" + GUILD_A +
      "&admin=1",
    "/api/console-proxy?path=/api/security/incidents&guild_id=" + GUILD_A +
      "&_actor_id=999999999999999999",
    "/api/console-proxy?path=/api/profile&guild_id=" + GUILD_A,
    "/api/console-proxy?path=/api/profile&guild_id=" + GUILD_A +
      "&user_id=not-an-id",
    "/api/console-proxy?path=/api/overview&guild_id=" + GUILD_A +
      "&user_id=111111111111111111"
  ];
  for (const url of urls) {
    const res = mockRes();
    await consoleProxy(authedReq(uid, [GUILD_A], { url }), res);
    assert.strictEqual(res.statusCode, 400, url);
  }
  assert.strictEqual(botCalls.length, 0, "bot never called");
});

test("proxy: incident transition injects actor, discards client identity", async () => {
  resetStubs();
  const uid = freshUid();
  const res = mockRes();
  await consoleProxy(authedReq(uid, [GUILD_A], {
    method: "POST",
    url: "/api/console-proxy?path=" +
      encodeURIComponent("/api/security/incidents/transition") +
      "&guild_id=" + GUILD_A,
    body: { incident_id: 7, status: "acknowledged",
      guild_id: GUILD_B, _actor_id: "999999999999999999",
      actor_id: "999999999999999999" }
  }), res);
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(botCalls.length, 1);
  assert.strictEqual(botCalls[0].path, "/api/security/incidents/transition");
  assert.deepStrictEqual(botCalls[0].body, {
    incident_id: 7, status: "acknowledged",
    guild_id: GUILD_A, _actor_id: uid
  });
});

test("proxy: transition rejects backward/unknown, surfaces bot 409", async () => {
  resetStubs();
  const uid = freshUid();
  const url = "/api/console-proxy?path=" +
    encodeURIComponent("/api/security/incidents/transition") +
    "&guild_id=" + GUILD_A;
  for (const body of [
    { incident_id: 7, status: "open" },
    { incident_id: 7, status: "banana" },
    { status: "closed" },
    { incident_id: 7, status: "closed", evil: 1 }
  ]) {
    const res = mockRes();
    await consoleProxy(authedReq(uid, [GUILD_A],
      { method: "POST", url, body }), res);
    assert.strictEqual(res.statusCode, 400, JSON.stringify(body));
  }
  assert.strictEqual(botCalls.length, 0, "bot untouched on invalid");
  // Bot conflict (skipped step) reaches the client as the real error.
  botResponder = () => jsonResponse(409,
    { error: "Incident must be acknowledged before it can be contained." });
  const res = mockRes();
  await consoleProxy(authedReq(uid, [GUILD_A], {
    method: "POST", url,
    body: { incident_id: 7, status: "contained" }
  }), res);
  assert.strictEqual(res.statusCode, 409);
  assert.match(res.json().error, /must be acknowledged/);
});
