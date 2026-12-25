// Negative/security tests for the dashboard API. Run: node --test tests/
// Discord and the bot API are stubbed at global.fetch; no network, no
// real secrets. Each test uses a fresh user id / IP so per-instance
// rate-limit buckets and caches never bleed between tests.
"use strict";

process.env.SESSION_SECRET = "test-session-secret-at-least-32-chars-long!!";
process.env.DISCORD_CLIENT_ID = "123456789012345678";
process.env.DISCORD_CLIENT_SECRET = "test-client-secret";
process.env.BOT_API_URL = "http://bot.test";
const OWNER_UID = "300000000000000001";
process.env.BOT_OWNER_ID = OWNER_UID;

const test = require("node:test");
const assert = require("node:assert");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const lib = require("../api/_lib");
const consoleProxy = require("../api/console-proxy");
const guildConfig = require("../api/guild-config");
const guildsHandler = require("../api/guilds");
const membersHandler = require("../api/members");
const publicHandler = require("../api/public");
const loginHandler = require("../api/auth/login");
const callbackHandler = require("../api/auth/callback");
const logoutHandler = require("../api/auth/logout");
const meHandler = require("../api/auth/me");

const GUILD_A = "200000000000000001";
const GUILD_B = "200000000000000002";
let counter = 0;
function freshUid() {
  counter += 1;
  return "1000000000000" + String(counter).padStart(4, "0");
}
function freshIp() {
  counter += 1;
  return "10.0." + Math.floor(counter / 250) + "." + (counter % 250);
}

// ------------------------------------------------------------- fetch stub
let botCalls = [];
let discordCalls = [];
let guildsByToken = new Map();
let botResponder = null;
let refreshResponder = null;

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
    const token = String((opts.headers || {}).Authorization || "").replace("Bearer ", "");
    discordCalls.push({ path: "guilds", token });
    const guilds = guildsByToken.get(token);
    if (!guilds) return jsonResponse(401, { message: "401: Unauthorized" });
    return jsonResponse(200, guilds);
  }
  if (u.includes("discord.com/api/v10/oauth2/token/revoke")) {
    discordCalls.push({ path: "revoke", body: String(opts.body) });
    return jsonResponse(200, {});
  }
  if (u.includes("discord.com/api/v10/oauth2/token")) {
    const body = new URLSearchParams(String(opts.body));
    discordCalls.push({ path: "token", grant: body.get("grant_type"),
      verifier: body.get("code_verifier") });
    if (body.get("grant_type") === "refresh_token" && refreshResponder) {
      return refreshResponder(body);
    }
    return jsonResponse(200, {
      access_token: "fresh-access-token", refresh_token: "fresh-refresh-token",
      expires_in: 604800, token_type: "Bearer", scope: "identify guilds"
    });
  }
  if (u.includes("discord.com/api/v10/users/@me")) {
    discordCalls.push({ path: "me" });
    return jsonResponse(200, {
      id: "400000000000000001", username: "tester",
      global_name: "Tester", avatar: null
    });
  }
  if (u.startsWith("http://bot.test")) {
    const parsed = new URL(u);
    const body = opts.body ? JSON.parse(opts.body) : null;
    botCalls.push({ path: parsed.pathname, query: parsed.search, body,
      method: opts.method || "GET" });
    if (botResponder) return botResponder(parsed.pathname, body, opts);
    return jsonResponse(200, { ok: true, message: "done" });
  }
  throw new Error("unexpected fetch in test: " + u);
};
function resetStubs() {
  botCalls = [];
  discordCalls = [];
  guildsByToken = new Map();
  botResponder = null;
  refreshResponder = null;
}

// ------------------------------------------------------------- req/res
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
// A logged-in session whose Discord token is admin of `guildIds` only.
function sessionCookie(uid, guildIds, extra) {
  const at = "at-" + uid + "-" + Math.random().toString(36).slice(2);
  guildsByToken.set(at, (guildIds || []).map(adminGuild));
  const now = Date.now();
  const sealed = lib.seal(Object.assign({
    uid, username: "tester", avatar: null, at, rt: "rt-" + uid,
    iat: now, exp: now + lib.SESSION_MAX_AGE * 1000,
    at_exp: now + 3600 * 1000,
    jti: crypto.randomBytes(16).toString("hex")
  }, extra || {}));
  return "__Host-pn_session=" + encodeURIComponent(sealed);
}
function authedReq(uid, guildIds, opts) {
  const o = opts || {};
  o.headers = Object.assign({ cookie: sessionCookie(uid, guildIds, o.sessionExtra) },
    o.headers || {});
  if (o.method === "POST") {
    o.headers["content-type"] = o.headers["content-type"] || "application/json";
    o.headers.origin = o.headers.origin || "https://dash.example.com";
  }
  return mockReq(o);
}

// ------------------------------------------------------------------ seal
test("seal v2 round-trips, tampering and weak secrets fail closed", () => {
  const sealed = lib.seal({ uid: "1", hello: "world" });
  assert.ok(sealed.startsWith("v2."));
  assert.deepStrictEqual(lib.unseal(sealed), { uid: "1", hello: "world" });
  const tampered = sealed.slice(0, -2) + (sealed.endsWith("aa") ? "bb" : "aa");
  assert.strictEqual(lib.unseal(tampered), null);
  // Legacy v1 token (pre-upgrade format) still unseals.
  const secret = process.env.SESSION_SECRET;
  const key = crypto.createHash("sha256").update(secret).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(JSON.stringify({ uid: "9" }), "utf8"), cipher.final()]);
  const body = Buffer.concat([iv, cipher.getAuthTag(), enc]).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  assert.deepStrictEqual(lib.unseal(body + "." + sig), { uid: "9" });
  // Weak secret: refuse to seal or unseal.
  process.env.SESSION_SECRET = "short";
  try {
    assert.throws(() => lib.seal({ uid: "1" }));
    assert.strictEqual(lib.unseal(sealed), null);
    assert.strictEqual(lib.sessionSecretOk(), false);
  } finally {
    process.env.SESSION_SECRET = secret;
  }
});

// ------------------------------------------------------------ unauthorized
test("unauthorized: every authed endpoint 401s with an error_id, bot untouched", async () => {
  resetStubs();
  const cases = [
    [consoleProxy, { url: "/api/console-proxy?path=/api/overview&guild_id=" + GUILD_A }],
    [guildConfig, { url: "/api/guild-config?guild_id=" + GUILD_A }],
    [guildsHandler, { url: "/api/guilds" }],
    [membersHandler, { url: "/api/members?action=count" }],
    [meHandler, { url: "/api/auth/me" }]
  ];
  for (const [handler, opts] of cases) {
    const res = mockRes();
    await handler(mockReq(opts), res);
    assert.strictEqual(res.statusCode, 401, opts.url);
    assert.ok(res.json().error_id, "error_id present for " + opts.url);
  }
  assert.strictEqual(botCalls.length, 0);
});

// ------------------------------------------------------------------- IDOR
test("cross-guild IDOR: admin of A cannot read or write guild B", async () => {
  resetStubs();
  const uid = freshUid();
  // Read B
  let res = mockRes();
  await consoleProxy(authedReq(uid, [GUILD_A], {
    url: "/api/console-proxy?path=/api/tickets&guild_id=" + GUILD_B
  }), res);
  assert.strictEqual(res.statusCode, 403);
  // Write B, with body trying to smuggle guild A + a forged actor
  res = mockRes();
  await consoleProxy(authedReq(uid, [GUILD_A], {
    method: "POST",
    url: "/api/console-proxy?path=/api/moderation/action&guild_id=" + GUILD_B,
    body: { action: "ban", user_id: "500000000000000001",
      guild_id: GUILD_A, _actor_id: OWNER_UID }
  }), res);
  assert.strictEqual(res.statusCode, 403);
  // guild-config for B
  res = mockRes();
  await guildConfig(authedReq(uid, [GUILD_A], {
    url: "/api/guild-config?guild_id=" + GUILD_B
  }), res);
  assert.strictEqual(res.statusCode, 403);
  assert.strictEqual(botCalls.length, 0, "bot must never be called");
});

test("body guild_id/_actor_id are replaced from query + session", async () => {
  resetStubs();
  const uid = freshUid();
  const res = mockRes();
  await consoleProxy(authedReq(uid, [GUILD_A], {
    method: "POST",
    url: "/api/console-proxy?path=/api/moderation/action&guild_id=" + GUILD_A,
    body: { action: "ban", user_id: "500000000000000001", reason: "spam",
      guild_id: GUILD_B, _actor_id: OWNER_UID, actor_id: OWNER_UID }
  }), res);
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(botCalls.length, 1);
  assert.strictEqual(botCalls[0].body.guild_id, GUILD_A);
  assert.strictEqual(botCalls[0].body._actor_id, uid);
  assert.strictEqual(botCalls[0].body.actor_id, undefined);
});

// ------------------------------------------------------------------- CSRF
test("CSRF: cross-site Origin, Sec-Fetch-Site and non-JSON POSTs are blocked", async () => {
  resetStubs();
  const uid = freshUid();
  const url = "/api/console-proxy?path=/api/config/captcha&guild_id=" + GUILD_A;
  let res = mockRes();
  await consoleProxy(authedReq(uid, [GUILD_A], {
    method: "POST", url, body: { enabled: true },
    headers: { origin: "https://evil.example.com" }
  }), res);
  assert.strictEqual(res.statusCode, 403);
  res = mockRes();
  const req2 = authedReq(uid, [GUILD_A], {
    method: "POST", url, body: { enabled: true },
    headers: { "sec-fetch-site": "cross-site" }
  });
  delete req2.headers.origin;
  await consoleProxy(req2, res);
  assert.strictEqual(res.statusCode, 403);
  res = mockRes();
  await consoleProxy(authedReq(uid, [GUILD_A], {
    method: "POST", url, body: { enabled: true },
    headers: { "content-type": "text/plain" }
  }), res);
  assert.strictEqual(res.statusCode, 403);
  assert.strictEqual(botCalls.length, 0);
});

// --------------------------------------------------------- invalid input
test("invalid input: enums, snowflakes, lengths and types are rejected server-side", async () => {
  resetStubs();
  const uid = freshUid();
  const bad = [
    ["/api/moderation/action", { action: "warn", user_id: "500000000000000001" }],
    ["/api/moderation/action", { action: "timeout", user_id: "500000000000000001" }],
    ["/api/moderation/action", { action: "ban", user_id: "not-an-id" }],
    ["/api/config/automod", { enabled: true, badwords: "one-string-not-array" }],
    ["/api/config/automod", { punishments: { caps: "explode" } }],
    ["/api/config/extraowners", { action: "add", user_id: "abc" }],
    ["/api/config/antinuke", { enabled: true, limit: 9999 }],
    ["/api/embed/send", { channel_id: GUILD_A, title: "x", image: "http://evil.example/x.png" }],
    ["/api/embed/send", { channel_id: GUILD_A, title: "x".repeat(300) }],
    ["/api/announce", { channel: "announcements", title: "", message: "" }],
    ["/api/console/antibetray", { enabled: true, action: "strip_roles" }],
    ["/api/console/warden", { action: "grant", user_id: "500000000000000001", capability: "admin" }],
    ["/api/music/control", { action: "play", query: "" }],
    ["/api/config/welcome", { text: "x".repeat(2001) }],
    ["/api/tickets/action", { channel_id: GUILD_A, action: "delete" }]
  ];
  for (const [pathName, body] of bad) {
    const res = mockRes();
    await consoleProxy(authedReq(uid, [GUILD_A], {
      method: "POST",
      url: "/api/console-proxy?path=" + encodeURIComponent(pathName) +
        "&guild_id=" + GUILD_A,
      body
    }), res);
    assert.strictEqual(res.statusCode, 400, pathName + " " + JSON.stringify(body).slice(0, 60));
  }
  assert.strictEqual(botCalls.length, 0);
  // Unknown keys reject the whole request (strict schema); identity
  // keys alone are discarded + replaced (covered by the IDOR test).
  const res = mockRes();
  await consoleProxy(authedReq(uid, [GUILD_A], {
    method: "POST",
    url: "/api/console-proxy?path=/api/features&guild_id=" + GUILD_A,
    body: { key: "automod", enabled: true, evil: "payload", guild_id: GUILD_B }
  }), res);
  assert.strictEqual(res.statusCode, 400);
  assert.strictEqual(botCalls.length, 0, "unknown key never reaches the bot");
  // Non-allowlisted path and bad guild id
  const res2 = mockRes();
  await consoleProxy(authedReq(uid, [GUILD_A], {
    url: "/api/console-proxy?path=/api/members/restore&guild_id=" + GUILD_A
  }), res2);
  assert.strictEqual(res2.statusCode, 400);
});

// --------------------------------------------------------------- members
test("members: non-owner 403, bot owner passes with actor forwarded", async () => {
  resetStubs();
  let res = mockRes();
  await membersHandler(authedReq(freshUid(), [GUILD_A], {
    url: "/api/members?action=count"
  }), res);
  assert.strictEqual(res.statusCode, 403);
  res = mockRes();
  await membersHandler(authedReq(OWNER_UID, [GUILD_A], {
    method: "POST", url: "/api/members",
    body: { action: "restore", guild_id: GUILD_A }
  }), res);
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(botCalls[0].body._actor_id, OWNER_UID);
});

// ---------------------------------------------------------------- public
test("public proxy: allowlist only, cached, cache headers set", async () => {
  resetStubs();
  const ip = freshIp();
  let res = mockRes();
  await publicHandler(mockReq({ url: "/api/public?path=transcripts", ip }), res);
  assert.strictEqual(res.statusCode, 400);
  botResponder = () => jsonResponse(200, { members: 42 });
  res = mockRes();
  await publicHandler(mockReq({ url: "/api/public?path=stats", ip }), res);
  assert.strictEqual(res.statusCode, 200);
  assert.match(res.headers["cache-control"], /s-maxage=15/);
  const callsAfterFirst = botCalls.length;
  res = mockRes();
  await publicHandler(mockReq({ url: "/api/public?path=stats", ip }), res);
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(botCalls.length, callsAfterFirst, "second stats call served from cache");
});

// --------------------------------------------------------- error handling
test("error management: bot 500 becomes generic 502 + error_id, no leakage", async () => {
  resetStubs();
  const uid = freshUid();
  const secretish = "x".repeat(64);
  botResponder = () => jsonResponse(500, {
    error: "Traceback ... token=" + secretish
  });
  let res = mockRes();
  await consoleProxy(authedReq(uid, [GUILD_A], {
    url: "/api/console-proxy?path=/api/overview&guild_id=" + GUILD_A
  }), res);
  assert.strictEqual(res.statusCode, 502);
  assert.ok(res.json().error_id);
  assert.ok(!res.body.includes(secretish));
  assert.ok(!/traceback/i.test(res.body));
  // Bot 4xx user-facing message still reaches the user, with error_id.
  botResponder = () => jsonResponse(403, {
    error: "Only the server owner can change anti-nuke."
  });
  res = mockRes();
  await consoleProxy(authedReq(uid, [GUILD_A], {
    method: "POST",
    url: "/api/console-proxy?path=/api/config/antinuke&guild_id=" + GUILD_A,
    body: { enabled: true, limit: 3 }
  }), res);
  assert.strictEqual(res.statusCode, 403);
  assert.match(res.json().error, /server owner/);
  assert.ok(res.json().error_id);
  // 2xx with an error field is not a success.
  botResponder = () => jsonResponse(200, { error: "not actually saved" });
  res = mockRes();
  await consoleProxy(authedReq(uid, [GUILD_A], {
    url: "/api/console-proxy?path=/api/overview&guild_id=" + GUILD_A
  }), res);
  assert.strictEqual(res.statusCode, 502);
});

// ----------------------------------------------------------------- OAuth
test("login: state + PKCE, __Host cookie flags, scope split, bad guild 400", async () => {
  resetStubs();
  let res = mockRes();
  await loginHandler(mockReq({ url: "/api/auth/login", ip: freshIp() }), res);
  assert.strictEqual(res.statusCode, 302);
  const loc = new URL(res.headers.location);
  assert.ok(loc.searchParams.get("state").length >= 32);
  assert.ok(loc.searchParams.get("code_challenge"));
  assert.strictEqual(loc.searchParams.get("code_challenge_method"), "S256");
  assert.strictEqual(loc.searchParams.get("scope"), "identify guilds");
  const cookie = [].concat(res.headers["set-cookie"]).join(";");
  assert.match(cookie, /__Host-pn_oauth=/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /SameSite=Lax/);
  // Verification flow asks for guilds.join; plain login does not.
  res = mockRes();
  await loginHandler(mockReq({
    url: "/api/auth/login?guild=" + GUILD_A, ip: freshIp()
  }), res);
  assert.match(new URL(res.headers.location).searchParams.get("scope"), /guilds\.join/);
  res = mockRes();
  await loginHandler(mockReq({
    url: "/api/auth/login?guild=not-a-guild", ip: freshIp()
  }), res);
  assert.strictEqual(res.statusCode, 400);
});

test("callback: state mismatch rejected + cookie cleared; happy path sets session", async () => {
  resetStubs();
  // Start a login to get a real oauth cookie + state.
  let res = mockRes();
  await loginHandler(mockReq({ url: "/api/auth/login", ip: freshIp() }), res);
  const setCookie = [].concat(res.headers["set-cookie"])[0];
  const oauthCookie = setCookie.split(";")[0];
  const state = new URL(res.headers.location).searchParams.get("state");
  // Forged state
  res = mockRes();
  await callbackHandler(mockReq({
    url: "/api/auth/callback?code=abc&state=forged-state",
    headers: { cookie: oauthCookie }, ip: freshIp()
  }), res);
  assert.strictEqual(res.statusCode, 302);
  assert.match(res.headers.location, /login_failed/);
  assert.match([].concat(res.headers["set-cookie"]).join(";"), /Max-Age=0/);
  assert.strictEqual(discordCalls.filter((c) => c.path === "token").length, 0);
  // Real state
  res = mockRes();
  await callbackHandler(mockReq({
    url: "/api/auth/callback?code=real-code&state=" + state,
    headers: { cookie: oauthCookie }, ip: freshIp()
  }), res);
  assert.strictEqual(res.statusCode, 302);
  assert.match(res.headers.location, /#servers$/);
  const sessionSet = [].concat(res.headers["set-cookie"])
    .find((c) => c.includes("pn_session=") && !c.includes("Max-Age=0"));
  assert.ok(sessionSet, "session cookie set");
  assert.match(sessionSet, /__Host-pn_session=/);
  assert.match(sessionSet, /HttpOnly/);
  assert.match(sessionSet, /Secure/);
  assert.match(sessionSet, /SameSite=Lax/);
  const tokenCall = discordCalls.find((c) => c.path === "token");
  assert.ok(tokenCall.verifier, "PKCE verifier sent to token endpoint");
  // The issued session works on /api/auth/me.
  const meRes = mockRes();
  await meHandler(mockReq({
    url: "/api/auth/me",
    headers: { cookie: sessionSet.split(";")[0] }
  }), meRes);
  assert.strictEqual(meRes.statusCode, 200);
  assert.strictEqual(meRes.json().id, "400000000000000001");
});

// ------------------------------------------------- logout / expiry / refresh
test("logout revokes Discord tokens and the old cookie stops working", async () => {
  resetStubs();
  const uid = freshUid();
  const cookie = sessionCookie(uid, [GUILD_A]);
  let res = mockRes();
  await logoutHandler(mockReq({ method: "GET", url: "/api/auth/logout",
    headers: { cookie } }), res);
  assert.strictEqual(res.statusCode, 405, "GET logout blocked");
  res = mockRes();
  await logoutHandler(mockReq({
    method: "POST", url: "/api/auth/logout",
    headers: { cookie, origin: "https://dash.example.com",
      "content-type": "application/json" }
  }), res);
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(res.json().revoked, true);
  assert.strictEqual(discordCalls.filter((c) => c.path === "revoke").length, 2);
  assert.match([].concat(res.headers["set-cookie"]).join(";"), /Max-Age=0/);
  // Replaying the copied cookie now fails.
  res = mockRes();
  await meHandler(mockReq({ url: "/api/auth/me", headers: { cookie } }), res);
  assert.strictEqual(res.statusCode, 401);
});

test("expired and over-long sessions are rejected", async () => {
  resetStubs();
  const now = Date.now();
  let res = mockRes();
  await meHandler(mockReq({
    url: "/api/auth/me",
    headers: { cookie: sessionCookie(freshUid(), [], { exp: now - 1000 }) }
  }), res);
  assert.strictEqual(res.statusCode, 401);
  res = mockRes();
  await meHandler(mockReq({
    url: "/api/auth/me",
    headers: { cookie: sessionCookie(freshUid(), [], {
      iat: now, exp: now + 30 * 24 * 3600 * 1000 }) }
  }), res);
  assert.strictEqual(res.statusCode, 401);
});

test("near-expiry Discord token is refreshed and the cookie rotated", async () => {
  resetStubs();
  const uid = freshUid();
  const oldCookie = sessionCookie(uid, [GUILD_A],
    { at_exp: Date.now() - 1000 });
  refreshResponder = () => jsonResponse(200, {
    access_token: "rotated-access", refresh_token: "rotated-refresh",
    expires_in: 604800
  });
  guildsByToken.set("rotated-access", [adminGuild(GUILD_A)]);
  let res = mockRes();
  await meHandler(mockReq({ url: "/api/auth/me",
    headers: { cookie: oldCookie } }), res);
  assert.strictEqual(res.statusCode, 200);
  const rotated = [].concat(res.headers["set-cookie"] || [])
    .find((c) => c.includes("pn_session=") && !c.includes("Max-Age=0"));
  assert.ok(rotated, "rotated session cookie issued");
  // Old cookie is dead, new cookie works.
  res = mockRes();
  await meHandler(mockReq({ url: "/api/auth/me",
    headers: { cookie: oldCookie } }), res);
  assert.strictEqual(res.statusCode, 401);
  res = mockRes();
  await meHandler(mockReq({ url: "/api/auth/me",
    headers: { cookie: rotated.split(";")[0] } }), res);
  assert.strictEqual(res.statusCode, 200);
});

// ------------------------------------------------------------- rate limit
test("rate limit: /api/auth/me eventually 429s with Retry-After + error_id", async () => {
  resetStubs();
  const uid = freshUid();
  const cookie = sessionCookie(uid, [GUILD_A]);
  let last = null;
  for (let i = 0; i < 125; i++) {
    last = mockRes();
    await meHandler(mockReq({ url: "/api/auth/me", headers: { cookie } }), last);
    if (last.statusCode === 429) break;
  }
  assert.strictEqual(last.statusCode, 429);
  assert.ok(last.headers["retry-after"]);
  assert.ok(last.json().error_id);
});

// ---------------------------------------------------------------- guilds
test("guilds: bot outage is reported as bot_available=false, not 'bot absent'", async () => {
  resetStubs();
  const uid = freshUid();
  botResponder = () => jsonResponse(500, { error: "down" });
  let res = mockRes();
  await guildsHandler(authedReq(uid, [GUILD_A], { url: "/api/guilds" }), res);
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(res.json().bot_available, false);
  assert.strictEqual(res.json().guilds.length, 1);
  botResponder = () => jsonResponse(200, {
    guilds: [{ id: GUILD_A, member_count: 99 }]
  });
  res = mockRes();
  await guildsHandler(authedReq(freshUid(), [GUILD_A], { url: "/api/guilds" }), res);
  assert.strictEqual(res.json().bot_available, true);
  assert.strictEqual(res.json().guilds[0].bot_present, true);
  assert.strictEqual(res.json().guilds[0].member_count, 99);
});

// --------------------------------------------------------- Security Center
test("Security Center shows real sections, unavailable state, and no score", () => {
  const app = ["app.js","app2.js","app3.js","app4.js","app5.js"].map(f=>fs.readFileSync(path.join(__dirname,"..",f),"utf8")).join("\n");
  assert.match(app, /Security Center/);
  assert.match(app, /Security Operations Center/);
  assert.ok(app.includes("/api/security-ops"), "SOC endpoint wired");
  assert.match(app, /no security score/i);
  assert.match(app, /no status is shown rather than guessed/);
  for (const section of ["panic", "antibetray", "warden", "imageblock"]) {
    assert.ok(app.includes('loadSection("' + section + '")'),
      "loads real " + section + " section");
  }
  assert.ok(!/securityScore|security_score|%\s*secure/i.test(app),
    "no fake security score anywhere");
  // The summary HTML must be rendered by renderSecurity itself, not
  // leaked into another module.
  assert.ok(app.indexOf("content.innerHTML = summaryHTML") >
    app.indexOf("function renderSecurity"),
    "summary rendered inside Security Center");
});
