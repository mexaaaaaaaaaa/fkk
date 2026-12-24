// Shared helpers for the Petalnodes public dashboard serverless functions.
// No npm dependencies: only Node built-ins (crypto) and global fetch.
// Secrets come from environment variables only and are never sent to the
// browser. The Discord access token lives inside an encrypted, HMAC-signed,
// httpOnly session cookie, so frontend JavaScript can never read it.
"use strict";

const crypto = require("crypto");

const SESSION_COOKIE = "pn_session";
const OAUTH_COOKIE = "pn_oauth";
const SESSION_MAX_AGE = 7 * 24 * 60 * 60; // 7 days, seconds
const OAUTH_MAX_AGE = 10 * 60; // 10 minutes, seconds
const DISCORD_API = "https://discord.com/api/v10";

function botApiUrl() {
  return (process.env.BOT_API_URL || "http://us1.rackyard.cloud:1189").replace(/\/+$/, "");
}

// ------------------------------------------------------------------ request
function isLocalHost(host) {
  return /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host || "");
}
function requestOrigin(req) {
  let host = String(req.headers["x-forwarded-host"] || req.headers.host || "localhost").split(",")[0].trim();
  // Reject malformed Host values so they cannot poison the OAuth
  // redirect_uri or cookie flags.
  if (!/^[A-Za-z0-9.-]+(:\d+)?$/.test(host)) host = "localhost";
  let proto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
  if (proto !== "http" && proto !== "https") proto = isLocalHost(host) ? "http" : "https";
  if (!isLocalHost(host)) proto = "https";
  return { host, proto, origin: proto + "://" + host };
}

function parseCookies(req) {
  const out = {};
  const header = req.headers.cookie || "";
  header.split(";").forEach((part) => {
    const idx = part.indexOf("=");
    if (idx > 0) {
      const key = part.slice(0, idx).trim();
      try { out[key] = decodeURIComponent(part.slice(idx + 1).trim()); }
      catch (e) { out[key] = part.slice(idx + 1).trim(); }
    }
  });
  return out;
}

function cookieString(req, name, value, maxAge) {
  const { proto } = requestOrigin(req);
  const parts = [
    name + "=" + encodeURIComponent(value),
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=" + maxAge
  ];
  if (!isLocalHost(requestOrigin(req).host)) parts.push("Secure");
  return parts.join("; ");
}

function setCookie(res, cookie) {
  const prev = res.getHeader("Set-Cookie");
  if (!prev) res.setHeader("Set-Cookie", cookie);
  else res.setHeader("Set-Cookie", [].concat(prev, cookie));
}

const MAX_BODY_BYTES = 512 * 1024;
// Resolves to a plain object, {} for an empty body, or null when the body
// is malformed, not a JSON object, or too large. Callers must 400 on null
// instead of proxying an empty/garbage payload to the bot.
function readJsonBody(req) {
  if (req.body && typeof req.body === "object") {
    if (Array.isArray(req.body)) return Promise.resolve(null);
    try {
      if (JSON.stringify(req.body).length > MAX_BODY_BYTES) return Promise.resolve(null);
    } catch (e) { return Promise.resolve(null); }
    return Promise.resolve(req.body);
  }
  if (typeof req.body === "string" && req.body) {
    if (req.body.length > MAX_BODY_BYTES) return Promise.resolve(null);
    try {
      const parsed = JSON.parse(req.body);
      return Promise.resolve(parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null);
    } catch (e) { return Promise.resolve(null); }
  }
  return new Promise((resolve) => {
    let data = "";
    let done = false;
    const finish = (v) => { if (!done) { done = true; resolve(v); } };
    req.on("data", (chunk) => {
      data += chunk;
      if (data.length > MAX_BODY_BYTES) { finish(null); req.destroy(); }
    });
    req.on("end", () => {
      if (!data) return finish({});
      try {
        const parsed = JSON.parse(data);
        finish(parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null);
      } catch (e) { finish(null); }
    });
    req.on("error", () => finish(null));
  });
}

function sendJson(res, status, obj) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(obj));
}

function redirect(res, location) {
  res.statusCode = 302;
  res.setHeader("Location", location);
  res.setHeader("Cache-Control", "no-store");
  res.end();
}

// ------------------------------------------------- encrypted + signed token
// Format: base64url(iv | authTag | ciphertext) + "." + base64url(hmac)
// Encryption: AES-256-GCM with key = SHA-256(SESSION_SECRET).
// Signature:  HMAC-SHA256(SESSION_SECRET) over the encrypted part.
function sessionSecret() {
  return process.env.SESSION_SECRET || "";
}

function seal(payload) {
  const secret = sessionSecret();
  if (!secret) throw new Error("SESSION_SECRET is not configured");
  const key = crypto.createHash("sha256").update(secret).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(JSON.stringify(payload), "utf8"), cipher.final()]);
  const body = Buffer.concat([iv, cipher.getAuthTag(), enc]).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  return body + "." + sig;
}

function unseal(token) {
  const secret = sessionSecret();
  if (!secret || !token || typeof token !== "string") return null;
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const raw = Buffer.from(body, "base64url");
    const key = crypto.createHash("sha256").update(secret).digest();
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    const plain = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]);
    return JSON.parse(plain.toString("utf8"));
  } catch (e) {
    return null;
  }
}

// ------------------------------------------------------------------ session
// Session payload: { uid, username, avatar, at, rt, exp }
// at/rt are the Discord access/refresh tokens. They stay server-side only.
function getSession(req) {
  const cookies = parseCookies(req);
  const data = unseal(cookies[SESSION_COOKIE]);
  if (!data || !isSnowflake(String(data.uid || "")) || !data.at) return null;
  if (!data.exp || Date.now() > data.exp) return null;
  return data;
}

function setSessionCookie(req, res, session) {
  setCookie(res, cookieString(req, SESSION_COOKIE, seal(session), SESSION_MAX_AGE));
}

function clearSessionCookie(req, res) {
  setCookie(res, cookieString(req, SESSION_COOKIE, "", 0));
}

// ------------------------------------------------------------------ Discord
async function fetchWithTimeout(url, options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    return await fetch(url, Object.assign({}, options, { signal: controller.signal }));
  } finally {
    clearTimeout(timer);
  }
}

async function discordFetch(path, accessToken) {
  const res = await fetchWithTimeout(DISCORD_API + path, {
    headers: { Authorization: "Bearer " + accessToken }
  });
  const data = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, data };
}

// Guilds where the user has ADMINISTRATOR (0x8) or MANAGE_GUILD (0x20).
async function fetchAdminGuilds(accessToken) {
  const { ok, status, data } = await discordFetch("/users/@me/guilds", accessToken);
  if (!ok || !Array.isArray(data)) {
    const err = new Error("Could not load your Discord servers.");
    err.status = status === 401 ? 401 : 502;
    throw err;
  }
  return data.filter((g) => {
    let perms;
    try { perms = BigInt(g.permissions || "0"); } catch (e) { return false; }
    return (perms & 0x8n) !== 0n || (perms & 0x20n) !== 0n;
  });
}

async function assertGuildAdmin(session, guildId) {
  const guilds = await fetchAdminGuilds(session.at);
  return guilds.some((g) => String(g.id) === String(guildId));
}

// ------------------------------------------------------------------ bot API
async function botFetch(path, options) {
  const opts = options || {};
  const headers = { "Content-Type": "application/json" };
  if (process.env.DASHBOARD_TOKEN) headers["X-Dashboard-Token"] = process.env.DASHBOARD_TOKEN;
  const res = await fetchWithTimeout(botApiUrl() + path, {
    method: opts.method || "GET",
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
  });
  const data = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, data };
}

// Pass a successful bot API response through, but never forward raw bot
// error bodies: they may contain internal detail or stack traces.
function proxyBotResponse(res, botRes) {
  if (botRes.status >= 500) {
    console.error("bot API error status", botRes.status);
    return sendJson(res, 502, { error: "The bot API returned an error. Please try again shortly." });
  }
  if (!botRes.ok) {
    const raw = botRes.data && (botRes.data.error || botRes.data.message);
    const msg = typeof raw === "string" && raw.length <= 300
      ? raw : "The bot API rejected the request.";
    return sendJson(res, botRes.status, { error: msg });
  }
  let data = botRes.data;
  if (data && typeof data === "object" && !Array.isArray(data)) {
    data = Object.assign({}, data);
    delete data.stack;
    delete data.traceback;
  }
  sendJson(res, botRes.status, data || { error: "Bot API returned an empty response." });
}

function isSnowflake(v) {
  return typeof v === "string" && /^\d{5,25}$/.test(v);
}

module.exports = {
  SESSION_COOKIE,
  OAUTH_COOKIE,
  SESSION_MAX_AGE,
  OAUTH_MAX_AGE,
  DISCORD_API,
  botApiUrl,
  requestOrigin,
  parseCookies,
  cookieString,
  setCookie,
  readJsonBody,
  sendJson,
  redirect,
  seal,
  unseal,
  getSession,
  setSessionCookie,
  clearSessionCookie,
  discordFetch,
  fetchAdminGuilds,
  assertGuildAdmin,
  botFetch,
  fetchWithTimeout,
  proxyBotResponse,
  isSnowflake
};
