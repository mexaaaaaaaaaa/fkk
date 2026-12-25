// Post-audit completion tests: autorole proxy contract, SESSION_SECRET
// startup/fail-closed validation, PKCE verifier/challenge binding +
// state replay, and shared (KV) vs per-instance rate limiting.
// Discord, the bot API and the KV store are stubbed at global.fetch;
// no network, no real secrets.
"use strict";

process.env.SESSION_SECRET = "test-session-secret-at-least-32-chars-long!!";
process.env.DISCORD_CLIENT_ID = "123456789012345678";
process.env.DISCORD_CLIENT_SECRET = "test-client-secret";
process.env.BOT_API_URL = "http://bot.test";
delete process.env.KV_REST_API_URL;
delete process.env.KV_REST_API_TOKEN;
delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.UPSTASH_REDIS_REST_TOKEN;

const test = require("node:test");
const assert = require("node:assert");
const crypto = require("crypto");
const { spawnSync } = require("child_process");
const path = require("path");

const lib = require("../api/_lib");
const consoleProxy = require("../api/console-proxy");
const loginHandler = require("../api/auth/login");
const callbackHandler = require("../api/auth/callback");
const meHandler = require("../api/auth/me");

const GUILD_A = "200000000000000001";
const GUILD_B = "200000000000000002";
const ROLE_1 = "600000000000000001";
const ROLE_2 = "600000000000000002";
let counter = 0;
function freshUid() {
  counter += 1;
  return "1100000000000" + String(counter).padStart(4, "0");
}
function freshIp() {
  counter += 1;
  return "10.9." + Math.floor(counter / 250) + "." + (counter % 250);
}

// ------------------------------------------------------------- fetch stub
let botCalls = [];
let kvCalls = [];
let guildsByToken = new Map();
let botResponder = null;
let kvResponder = null;
const kvStore = new Map();

function jsonResponse(status, data) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
    headers: { get: () => null }
  };
}
global.fetch = async (url, options) => {
  const u = String(url);
  const opts = options || {};
  if (u.includes("discord.com/api/v10/users/@me/guilds")) {
    const token = String((opts.headers || {}).Authorization || "").replace("Bearer ", "");
    const guilds = guildsByToken.get(token);
    if (!guilds) return jsonResponse(401, { message: "401: Unauthorized" });
    return jsonResponse(200, guilds);
  }
  if (u.includes("discord.com/api/v10/oauth2/token")) {
    const body = new URLSearchParams(String(opts.body));
    return jsonResponse(200, {
      access_token: "fresh-access-token", refresh_token: "fresh-refresh-token",
      expires_in: 604800, token_type: "Bearer",
      _verifier: body.get("code_verifier")
    });
  }
  if (u.includes("discord.com/api/v10/users/@me")) {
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
  if (u.startsWith("https://kv.test")) {
    const commands = JSON.parse(opts.body);
    kvCalls.push({ url: u, commands, auth: (opts.headers || {}).Authorization });
    if (kvResponder) return kvResponder(commands);
    // Minimal fixed-window Redis: INCR / PEXPIRE NX / PTTL pipeline.
    const key = commands[0][1];
    const count = (kvStore.get(key) || 0) + 1;
    kvStore.set(key, count);
    return jsonResponse(200, [
      { result: count }, { result: 1 }, { result: 59000 }
    ]);
  }
  throw new Error("unexpected fetch in test: " + u);
};
function resetStubs() {
  botCalls = [];
  kvCalls = [];
  guildsByToken = new Map();
  botResponder = null;
  kvResponder = null;
  kvStore.clear();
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
  o.headers = Object.assign({ cookie: sessionCookie(uid, guildIds) },
    o.headers || {});
  if (o.method === "POST") {
    o.headers["content-type"] = o.headers["content-type"] || "application/json";
    o.headers.origin = o.headers.origin || "https://dash.example.com";
  }
  return mockReq(o);
}
function autorolePost(uid, guildIds, guildId, body) {
  return authedReq(uid, guildIds, {
    method: "POST",
    url: "/api/console-proxy?path=" +
      encodeURIComponent("/api/config/autorole") + "&guild_id=" + guildId,
    body
  });
}

// --------------------------------------------------------------- autorole
test("autorole: full set, empty clear, and add/remove reach the bot intact", async () => {
  resetStubs();
  const uid = freshUid();
  botResponder = (p, body) => jsonResponse(200, {
    guild_id: body.guild_id,
    autorole_role_ids: body.role_ids || [body.role_id],
    role_ids: body.role_ids || [body.role_id]
  });
  let res = mockRes();
  await consoleProxy(autorolePost(uid, [GUILD_A], GUILD_A,
    { role_ids: [ROLE_1, ROLE_2, ROLE_1] }), res);
  assert.strictEqual(res.statusCode, 200);
  assert.deepStrictEqual(botCalls[0].body.role_ids, [ROLE_1, ROLE_2],
    "duplicates removed before the bot");
  assert.strictEqual(botCalls[0].body.guild_id, GUILD_A);
  assert.strictEqual(botCalls[0].body._actor_id, uid);
  assert.deepStrictEqual(res.json().autorole_role_ids, [ROLE_1, ROLE_2]);

  res = mockRes();
  await consoleProxy(autorolePost(uid, [GUILD_A], GUILD_A,
    { role_ids: [] }), res);
  assert.strictEqual(res.statusCode, 200, "empty set = explicit clear");
  assert.deepStrictEqual(botCalls[1].body.role_ids, []);

  res = mockRes();
  await consoleProxy(autorolePost(uid, [GUILD_A], GUILD_A,
    { action: "add", role_id: ROLE_1 }), res);
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(botCalls[2].body.action, "add");
  assert.strictEqual(botCalls[2].body.role_id, ROLE_1);
});

test("autorole: ambiguous or invalid forms are 400 and never reach the bot", async () => {
  resetStubs();
  const uid = freshUid();
  const bad = [
    { role_id: ROLE_1 },                                   // bare role_id would clear in the bot
    {},                                                    // neither form
    { role_ids: [ROLE_1], action: "add", role_id: ROLE_1 },// both forms
    { role_ids: [ROLE_1], role_id: ROLE_1 },
    { action: "add" },                                     // action without role
    { action: "replace", role_id: ROLE_1 },
    { role_ids: "not-an-array" },
    { role_ids: ["not-an-id"] },
    { role_ids: Array.from({ length: 26 },
      (_, i) => "6000000000000000" + String(i).padStart(2, "0")) }
  ];
  for (const body of bad) {
    const res = mockRes();
    await consoleProxy(autorolePost(uid, [GUILD_A], GUILD_A, body), res);
    assert.strictEqual(res.statusCode, 400, JSON.stringify(body).slice(0, 70));
  }
  assert.strictEqual(botCalls.length, 0);
});

test("autorole: cross-guild write is 403; bot rejection is surfaced, not faked", async () => {
  resetStubs();
  const uid = freshUid();
  let res = mockRes();
  await consoleProxy(autorolePost(uid, [GUILD_A], GUILD_B,
    { role_ids: [ROLE_1] }), res);
  assert.strictEqual(res.statusCode, 403);
  assert.strictEqual(botCalls.length, 0);

  botResponder = () => jsonResponse(400,
    { error: "role is not safe to auto-grant" });
  res = mockRes();
  await consoleProxy(autorolePost(uid, [GUILD_A], GUILD_A,
    { role_ids: [ROLE_1] }), res);
  assert.strictEqual(res.statusCode, 400);
  assert.match(res.json().error, /not safe to auto-grant/);
  assert.ok(res.json().error_id);

  botResponder = () => jsonResponse(200, { error: "not actually saved" });
  res = mockRes();
  await consoleProxy(autorolePost(uid, [GUILD_A], GUILD_A,
    { role_ids: [ROLE_1] }), res);
  assert.strictEqual(res.statusCode, 502, "2xx+error is never a success");
});

// ---------------------------------------------------------- SESSION_SECRET
test("SESSION_SECRET: weak/missing fails closed with a clear config error", async () => {
  resetStubs();
  const strong = process.env.SESSION_SECRET;
  const uid = freshUid();
  const cookie = sessionCookie(uid, [GUILD_A]); // sealed while strong
  for (const weak of ["", "short", "x".repeat(31)]) {
    process.env.SESSION_SECRET = weak;
    try {
      assert.strictEqual(lib.sessionSecretOk(), false);
      assert.match(lib.sessionSecretProblem(), /SESSION_SECRET/);
      assert.throws(() => lib.seal({ uid: "1" }), /SESSION_SECRET/);
      // Login: 500 config error, no redirect, no cookie issued.
      let res = mockRes();
      await loginHandler(mockReq({ url: "/api/auth/login", ip: freshIp() }), res);
      assert.strictEqual(res.statusCode, 500);
      assert.ok(res.json().error_id);
      assert.strictEqual(res.headers.location, undefined);
      assert.strictEqual(res.headers["set-cookie"], undefined);
      // Authed endpoint: 500 config error, not a misleading 401.
      res = mockRes();
      await meHandler(mockReq({
        url: "/api/auth/me", headers: { cookie }
      }), res);
      assert.strictEqual(res.statusCode, 500);
      assert.match(res.json().error, /not configured correctly/);
    } finally {
      process.env.SESSION_SECRET = strong;
    }
  }
  assert.strictEqual(lib.sessionSecretOk(), true);
  assert.strictEqual(lib.sessionSecretProblem(), null);
  assert.strictEqual(lib.MIN_SESSION_SECRET_LENGTH, 32);
});

test("SESSION_SECRET: production startup logs a clear error, never the value", () => {
  const libPath = path.join(__dirname, "..", "api", "_lib.js");
  const run = (env) => {
    const child = spawnSync(process.execPath,
      ["-e", "require(" + JSON.stringify(libPath) + ");" +
        "console.log('loaded')"],
      { env: Object.assign({}, process.env, env), encoding: "utf8" });
    return { stdout: child.stdout || "", stderr: child.stderr || "" };
  };
  const weak = "weak-secret-value-123";
  const bad = run({ VERCEL_ENV: "production", SESSION_SECRET: weak });
  assert.match(bad.stderr, /SESSION_SECRET is shorter than 32/);
  assert.match(bad.stderr, /will reject requests until fixed/);
  assert.ok(!bad.stderr.includes(weak), "secret value never logged");
  const missing = run({ VERCEL_ENV: "production", SESSION_SECRET: "" });
  assert.match(missing.stderr, /SESSION_SECRET is not set/);
  const good = run({ VERCEL_ENV: "production",
    SESSION_SECRET: "a-strong-production-secret-with-32-plus-chars" });
  assert.ok(!/SESSION_SECRET/.test(good.stderr),
    "no config error with a strong secret");
});

// ------------------------------------------------------------------- PKCE
test("PKCE: challenge is S256 of the sealed verifier; state cannot replay", async () => {
  resetStubs();
  let res = mockRes();
  await loginHandler(mockReq({ url: "/api/auth/login", ip: freshIp() }), res);
  assert.strictEqual(res.statusCode, 302);
  const loc = new URL(res.headers.location);
  const oauthCookie = [].concat(res.headers["set-cookie"])[0].split(";")[0];
  const sealed = decodeURIComponent(oauthCookie.split("=").slice(1).join("="));
  const oauth = lib.unseal(sealed);
  assert.ok(oauth && oauth.code_verifier, "verifier sealed in oauth cookie");
  assert.ok(oauth.code_verifier.length >= 43, "verifier meets RFC 7636 length");
  const expected = crypto.createHash("sha256")
    .update(oauth.code_verifier).digest("base64url");
  assert.strictEqual(loc.searchParams.get("code_challenge"), expected);
  assert.strictEqual(loc.searchParams.get("code_challenge_method"), "S256");
  assert.strictEqual(loc.searchParams.get("state"), oauth.state);
  assert.ok(!loc.search.includes(oauth.code_verifier),
    "verifier itself never leaves the server");

  const cbUrl = "/api/auth/callback?code=real-code&state=" + oauth.state;
  res = mockRes();
  await callbackHandler(mockReq({
    url: cbUrl, headers: { cookie: oauthCookie }, ip: freshIp()
  }), res);
  assert.strictEqual(res.statusCode, 302);
  assert.match(res.headers.location, /#servers$/);
  // Replay of the exact same callback + cookie is rejected.
  res = mockRes();
  await callbackHandler(mockReq({
    url: cbUrl, headers: { cookie: oauthCookie }, ip: freshIp()
  }), res);
  assert.strictEqual(res.statusCode, 302);
  assert.match(res.headers.location, /login_failed/);
});

// ------------------------------------------------------- verify nonce
// Bot contract (bot HARDENING.md): the dashboard forwards the one-time
// nonce from /#verify?guild=&nonce= in BOTH bot bodies —
// POST /api/verify/complete {guild_id, user_id, nonce} and
// POST /api/members/store {guild_id, user_id, nonce, ...}.
async function loginThenCallback(loginUrl) {
  let res = mockRes();
  await loginHandler(mockReq({ url: loginUrl, ip: freshIp() }), res);
  assert.strictEqual(res.statusCode, 302, "login redirects to Discord");
  const loc = new URL(res.headers.location);
  const oauthCookie = [].concat(res.headers["set-cookie"])[0].split(";")[0];
  const sealed = decodeURIComponent(oauthCookie.split("=").slice(1).join("="));
  const oauth = lib.unseal(sealed);
  res = mockRes();
  await callbackHandler(mockReq({
    url: "/api/auth/callback?code=real-code&state=" + oauth.state,
    headers: { cookie: oauthCookie }, ip: freshIp()
  }), res);
  return { res, loc, oauth, oauthCookie };
}

test("verify nonce: forwarded in both verify-complete and member-store bodies", async () => {
  resetStubs();
  const nonce = crypto.randomBytes(32).toString("base64url");
  const { res, loc, oauth } = await loginThenCallback(
    "/api/auth/login?guild=" + GUILD_A + "&nonce=" + nonce);
  assert.strictEqual(res.statusCode, 302);
  assert.match(res.headers.location, /#verify-done$/);
  // Sealed server-side only: never in the Discord redirect.
  assert.strictEqual(oauth.verify_nonce, nonce);
  assert.ok(!loc.search.includes(nonce),
    "nonce never leaves for Discord");
  assert.deepStrictEqual(botCalls.map((c) => c.path),
    ["/api/verify/complete", "/api/members/store"]);
  assert.deepStrictEqual(botCalls[0].body, {
    guild_id: GUILD_A, user_id: "400000000000000001", nonce
  });
  assert.strictEqual(botCalls[1].body.guild_id, GUILD_A);
  assert.strictEqual(botCalls[1].body.user_id, "400000000000000001");
  assert.strictEqual(botCalls[1].body.nonce, nonce,
    "same nonce forwarded to member store");
  assert.ok(botCalls[1].body.access_token, "store still carries tokens");
});

test("verify nonce: absent nonce omits the field (bot compat mode)", async () => {
  resetStubs();
  const { res, oauth } = await loginThenCallback(
    "/api/auth/login?guild=" + GUILD_A);
  assert.match(res.headers.location, /#verify-done$/);
  assert.strictEqual(oauth.verify_nonce, null);
  assert.deepStrictEqual(botCalls.map((c) => c.path),
    ["/api/verify/complete", "/api/members/store"]);
  for (const call of botCalls) {
    assert.ok(!("nonce" in call.body),
      call.path + " sends no nonce key when the link had none");
  }
  // Plain login (no guild) makes no bot calls at all.
  resetStubs();
  const plain = await loginThenCallback("/api/auth/login");
  assert.match(plain.res.headers.location, /#servers$/);
  assert.strictEqual(botCalls.length, 0);
});

test("verify nonce: malformed or guild-less nonce is 400, nothing sealed", async () => {
  resetStubs();
  const bad = [
    "/api/auth/login?guild=" + GUILD_A + "&nonce=short",
    "/api/auth/login?guild=" + GUILD_A + "&nonce=" + "a".repeat(201),
    "/api/auth/login?guild=" + GUILD_A +
      "&nonce=" + encodeURIComponent("bad nonce with spaces!!"),
    "/api/auth/login?guild=" + GUILD_A + "&nonce=",
    "/api/auth/login?nonce=" + crypto.randomBytes(32).toString("base64url")
  ];
  for (const url of bad) {
    const res = mockRes();
    await loginHandler(mockReq({ url, ip: freshIp() }), res);
    assert.strictEqual(res.statusCode, 400, url.slice(0, 80));
    assert.strictEqual(res.headers.location, undefined);
    assert.strictEqual(res.headers["set-cookie"], undefined,
      "no oauth cookie for a rejected verify link");
  }
  assert.strictEqual(botCalls.length, 0);
  // Shape helper matches the bot's token_urlsafe(32) + 200-char cap.
  assert.strictEqual(
    lib.isVerifyNonce(crypto.randomBytes(32).toString("base64url")), true);
  assert.strictEqual(lib.isVerifyNonce("a".repeat(200)), true);
  assert.strictEqual(lib.isVerifyNonce("a".repeat(201)), false);
  assert.strictEqual(lib.isVerifyNonce(""), false);
  assert.strictEqual(lib.isVerifyNonce(null), false);
  assert.strictEqual(lib.isVerifyNonce(42), false);
});

// ------------------------------------------------------------- rate limit
test("rate limit: per-instance memory fallback is the honest default", async () => {
  resetStubs();
  assert.strictEqual(lib.rateLimitBackend(), "per-instance-memory");
  const req = mockReq({ ip: freshIp() });
  assert.strictEqual(await lib.rateLimitOk(req, "t-mem", 2, 60000), true);
  assert.strictEqual(await lib.rateLimitOk(req, "t-mem", 2, 60000), true);
  assert.strictEqual(await lib.rateLimitOk(req, "t-mem", 2, 60000), false);
  assert.ok(req._rateRetryAfter >= 1);
  assert.strictEqual(kvCalls.length, 0, "no KV traffic without KV env");
});

test("rate limit: KV env switches to a shared store with hashed keys", async () => {
  resetStubs();
  process.env.KV_REST_API_URL = "https://kv.test";
  process.env.KV_REST_API_TOKEN = "kv-test-token";
  try {
    assert.strictEqual(lib.rateLimitBackend(), "shared-kv");
    const ip = freshIp();
    const req = mockReq({ ip });
    assert.strictEqual(await lib.rateLimitOk(req, "t-kv", 2, 60000), true);
    assert.strictEqual(await lib.rateLimitOk(req, "t-kv", 2, 60000), true);
    assert.strictEqual(await lib.rateLimitOk(req, "t-kv", 2, 60000), false);
    assert.ok(req._rateRetryAfter >= 1);
    assert.strictEqual(kvCalls.length, 3);
    assert.strictEqual(kvCalls[0].url, "https://kv.test/pipeline");
    assert.strictEqual(kvCalls[0].auth, "Bearer kv-test-token");
    const key = kvCalls[0].commands[0][1];
    assert.match(key, /^pn:rl:[0-9a-f]{32}$/);
    assert.ok(!key.includes(ip), "raw IP is not stored in the shared key");
    assert.deepStrictEqual(kvCalls[0].commands.map((c) => c[0]),
      ["INCR", "PEXPIRE", "PTTL"]);
    // Upstash env names work too.
    delete process.env.KV_REST_API_URL;
    delete process.env.KV_REST_API_TOKEN;
    process.env.UPSTASH_REDIS_REST_URL = "https://kv.test";
    process.env.UPSTASH_REDIS_REST_TOKEN = "kv-test-token";
    assert.strictEqual(lib.rateLimitBackend(), "shared-kv");
  } finally {
    delete process.env.KV_REST_API_URL;
    delete process.env.KV_REST_API_TOKEN;
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
  }
  assert.strictEqual(lib.rateLimitBackend(), "per-instance-memory");
});

test("rate limit: KV outage degrades to per-instance, never unlimited", async () => {
  resetStubs();
  process.env.KV_REST_API_URL = "https://kv.test";
  process.env.KV_REST_API_TOKEN = "kv-test-token";
  kvResponder = () => jsonResponse(500, { error: "down" });
  try {
    const req = mockReq({ ip: freshIp() });
    assert.strictEqual(await lib.rateLimitOk(req, "t-kv-down", 1, 60000), true);
    assert.strictEqual(await lib.rateLimitOk(req, "t-kv-down", 1, 60000), false,
      "fallback still enforces a limit");
  } finally {
    delete process.env.KV_REST_API_URL;
    delete process.env.KV_REST_API_TOKEN;
  }
});

test("rate limit: bot backend shares quota without KV, hashed keys only", async () => {
  resetStubs();
  process.env.RATE_LIMIT_BACKEND = "bot";
  process.env.DASHBOARD_TOKEN = "test-dashboard-token";
  let seen = 0;
  const bodies = [];
  botResponder = (path, body) => {
    if (path !== "/api/ratelimit/check") return null;
    bodies.push(body);
    seen += 1;
    return jsonResponse(200, seen <= 2
      ? { allowed: true, retry_after: 0 }
      : { allowed: false, retry_after: 7 });
  };
  try {
    assert.strictEqual(lib.rateLimitBackend(), "shared-bot");
    const ip = freshIp();
    const req = mockReq({ ip });
    assert.strictEqual(await lib.rateLimitOk(req, "t-bot", 2, 60000), true);
    assert.strictEqual(await lib.rateLimitOk(req, "t-bot", 2, 60000), true);
    assert.strictEqual(await lib.rateLimitOk(req, "t-bot", 2, 60000), false);
    assert.strictEqual(req._rateRetryAfter, 7);
    assert.strictEqual(bodies.length, 3);
    assert.match(bodies[0].key, /^[0-9a-f]{32}$/);
    assert.ok(!JSON.stringify(bodies).includes(ip),
      "raw IP never crosses to the bot store");
    assert.strictEqual(bodies[0].limit, 2);
    assert.strictEqual(bodies[0].window_ms, 60000);
    // Bot store down: degrade to per-instance, never unlimited.
    botResponder = () => jsonResponse(503, { error: "down" });
    const req2 = mockReq({ ip: freshIp() });
    assert.strictEqual(await lib.rateLimitOk(req2, "t-bot-down", 1, 60000), true);
    assert.strictEqual(await lib.rateLimitOk(req2, "t-bot-down", 1, 60000), false);
  } finally {
    botResponder = null;
    delete process.env.RATE_LIMIT_BACKEND;
    delete process.env.DASHBOARD_TOKEN;
  }
  assert.strictEqual(lib.rateLimitBackend(), "per-instance-memory");
});

// ---------------------------------------------------------- guild switching
test("guild switching: each guild's data is fetched with its own guild_id", async () => {
  resetStubs();
  const uid = freshUid();
  botResponder = (p, body, opts) => {
    const q = new URL("http://bot.test" + p +
      (opts && opts._query ? opts._query : ""));
    return jsonResponse(200, { ok: true, path: p });
  };
  for (const gid of [GUILD_A, GUILD_B, GUILD_A]) {
    const res = mockRes();
    await consoleProxy(authedReq(uid, [GUILD_A, GUILD_B], {
      url: "/api/console-proxy?path=" + encodeURIComponent("/api/roles") +
        "&guild_id=" + gid
    }), res);
    assert.strictEqual(res.statusCode, 200);
  }
  assert.deepStrictEqual(
    botCalls.map((c) => new URLSearchParams(c.query).get("guild_id")),
    [GUILD_A, GUILD_B, GUILD_A]);
  assert.ok(botCalls.every((c) =>
    new URLSearchParams(c.query).get("_actor_id") === uid));
});
