// Shared helpers for the Petalnodes public dashboard serverless functions.
// No npm dependencies: only Node built-ins (crypto) and global fetch.
// Secrets come from environment variables only and are never sent to the
// browser. The Discord access token lives inside an encrypted, HMAC-signed,
// httpOnly session cookie, so frontend JavaScript can never read it.
"use strict";

const crypto = require("crypto");

const SESSION_COOKIE = "pn_session";
const OAUTH_COOKIE = "pn_oauth";
const SESSION_MAX_AGE = 7 * 24 * 60 * 60; // 7 days, seconds (absolute cap)
const OAUTH_MAX_AGE = 10 * 60; // 10 minutes, seconds
const DISCORD_API = "https://discord.com/api/v10";
// A weak SESSION_SECRET is offline-brute-forceable from one captured
// cookie, so refuse to seal/unseal with anything shorter than 32 chars.
// Deploy note: SESSION_SECRET must be >=32 random characters or login
// fails closed with a configuration error (by design).
const MIN_SESSION_SECRET_LENGTH = 32;

// Startup validation. A serverless function's module load is its
// startup, so check here once and log a clear, secret-free error.
// Production (VERCEL_ENV/NODE_ENV=production) with a missing or weak
// secret is a hard configuration failure: every session-backed
// endpoint then rejects with a 500 configuration error (see
// requireSession) instead of a misleading 401, and seal() throws.
// The secret value itself is never logged.
function isProduction() {
  return process.env.VERCEL_ENV === "production" ||
    process.env.NODE_ENV === "production";
}
function sessionSecretProblem() {
  const secret = process.env.SESSION_SECRET || "";
  if (!secret) return "SESSION_SECRET is not set";
  if (secret.length < MIN_SESSION_SECRET_LENGTH) {
    return "SESSION_SECRET is shorter than " +
      MIN_SESSION_SECRET_LENGTH + " characters";
  }
  return null;
}
(function validateSessionSecretAtStartup() {
  const problem = sessionSecretProblem();
  if (problem) {
    console.error("[config] " + problem + ". Set SESSION_SECRET to at " +
      "least " + MIN_SESSION_SECRET_LENGTH + " random characters in " +
      "the deployment environment" +
      (isProduction()
        ? "; session-backed endpoints will reject requests until fixed."
        : "."));
  }
})();

function botApiUrl() {
  // NOTE (external dependency): the bot API origin is plain HTTP today.
  // The dashboard token and member tokens cross it in clear text until
  // the bot is put behind HTTPS or a private tunnel. That fix lives on
  // the bot/hosting side; set BOT_API_URL to the https:// origin once
  // it exists and this code needs no change.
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

// Cookies are __Host- prefixed (Secure + Path=/ + no Domain, so a
// subdomain cannot plant/shadow them) except in explicit local dev mode.
// Secure is set even on localhost (a trustworthy origin) so a spoofed
// Host header can never downgrade the cookie to plain HTTP.
function devInsecureCookies(req) {
  return process.env.PN_DEV_INSECURE_COOKIES === "1" &&
    isLocalHost(requestOrigin(req).host);
}
function cookieName(req, base) {
  return devInsecureCookies(req) ? base : "__Host-" + base;
}
function getCookie(req, base) {
  const cookies = parseCookies(req);
  // Prefer the __Host- cookie; accept the legacy plain name so sessions
  // issued before this change survive one deploy.
  if (cookies["__Host-" + base]) return cookies["__Host-" + base];
  return cookies[base] || "";
}
function cookieString(req, name, value, maxAge) {
  const parts = [
    name + "=" + encodeURIComponent(value),
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=" + maxAge
  ];
  if (!devInsecureCookies(req)) parts.push("Secure");
  return parts.join("; ");
}

function setCookie(res, cookie) {
  const prev = res.getHeader("Set-Cookie");
  if (!prev) res.setHeader("Set-Cookie", cookie);
  else res.setHeader("Set-Cookie", [].concat(prev, cookie));
}
function clearCookieBothNames(req, res, base) {
  setCookie(res, cookieString(req, "__Host-" + base, "", 0));
  setCookie(res, cookieString(req, base, "", 0));
}

const MAX_BODY_BYTES = 512 * 1024;
const MAX_URL_LENGTH = 4096;
// Declared Content-Length, or null when absent/unparseable. A declared
// length over the cap is rejected before a single byte is read, so an
// oversized upload cannot make the function buffer it first.
function declaredBodyBytes(req) {
  const raw = req.headers && req.headers["content-length"];
  if (raw === undefined) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : -1;
}
// Size guard for every handler, including ones that never read a body
// (logout, GETs): an absurd URL or a declared body over the cap is
// refused up front. Returns true when the request may proceed.
function guardRequestSize(req, res, maxBodyBytes) {
  if (String(req.url || "").length > MAX_URL_LENGTH) {
    sendError(res, 414, "Request URL is too long.");
    return false;
  }
  const declared = declaredBodyBytes(req);
  if (declared === -1 || declared > (maxBodyBytes || MAX_BODY_BYTES)) {
    sendError(res, 413, "Request body is too large.");
    return false;
  }
  return true;
}
// Strict query schema: only the listed parameters, each at most once.
// Anything else (smuggled guild_id, duplicated path, tracking junk on a
// sensitive endpoint) is a 400, never silently ignored.
function onlyQueryParams(url, allowed) {
  const seen = new Set();
  for (const key of url.searchParams.keys()) {
    if (!allowed.includes(key) || seen.has(key)) return false;
    seen.add(key);
  }
  return true;
}
// Resolves to a plain object, {} for an empty body, or null when the body
// is malformed, not a JSON object, or too large (counted in bytes, not
// UTF-16 code units). Callers must 400 on null instead of proxying an
// empty/garbage payload to the bot.
function readJsonBody(req) {
  const declared = declaredBodyBytes(req);
  if (declared === -1 || declared > MAX_BODY_BYTES) return Promise.resolve(null);
  if (req.body && typeof req.body === "object") {
    if (Array.isArray(req.body)) return Promise.resolve(null);
    try {
      if (Buffer.byteLength(JSON.stringify(req.body), "utf8") > MAX_BODY_BYTES) {
        return Promise.resolve(null);
      }
    } catch (e) { return Promise.resolve(null); }
    return Promise.resolve(req.body);
  }
  if (typeof req.body === "string" && req.body) {
    if (Buffer.byteLength(req.body, "utf8") > MAX_BODY_BYTES) return Promise.resolve(null);
    try {
      const parsed = JSON.parse(req.body);
      return Promise.resolve(parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null);
    } catch (e) { return Promise.resolve(null); }
  }
  return new Promise((resolve) => {
    const chunks = [];
    let total = 0;
    let done = false;
    const finish = (v) => { if (!done) { done = true; resolve(v); } };
    req.on("data", (chunk) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
      total += buf.length;
      if (total > MAX_BODY_BYTES) { finish(null); req.destroy(); return; }
      chunks.push(buf);
    });
    req.on("end", () => {
      if (!total) return finish({});
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        finish(parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null);
      } catch (e) { finish(null); }
    });
    req.on("error", () => finish(null));
  });
}

// State-changing JSON endpoints require a JSON content type. A cross-site
// HTML form cannot send application/json without a CORS preflight, so
// this is defence-in-depth behind the Origin check.
function jsonContentTypeOk(req) {
  const ct = String(req.headers["content-type"] || "").toLowerCase();
  return ct.startsWith("application/json");
}

// Defence-in-depth headers on every API response, set here in code so
// they hold even if the platform header config (vercel.json) is ever
// dropped or does not apply to a function route. JSON/redirect
// responses need no subresources at all, hence default-src 'none'.
function applySecurityHeaders(res) {
  res.setHeader("Content-Security-Policy",
    "default-src 'none'; base-uri 'none'; form-action 'none'; " +
    "frame-ancestors 'none'");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("X-Permitted-Cross-Domain-Policies", "none");
  res.setHeader("Strict-Transport-Security",
    "max-age=31536000; includeSubDomains");
}

function sendJson(res, status, obj, cacheControl) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", cacheControl || "no-store");
  applySecurityHeaders(res);
  res.end(JSON.stringify(obj));
}

// ------------------------------------------------------------ error handling
// Every error response carries a short error_id the user can quote; the
// detail (status, upstream message) is logged server-side under the same
// id. The client only ever sees a generic, safe message — never a stack,
// an upstream body, or anything token-shaped.
function errorId() {
  return crypto.randomBytes(6).toString("hex");
}
function redactForLog(value) {
  return String(value === null || value === undefined ? "" : value)
    .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
    .replace(/[A-Za-z0-9_-]{32,}/g, "[redacted]")
    .slice(0, 500);
}
function sendError(res, status, message, detail) {
  const id = errorId();
  if (status >= 500 || detail) {
    console.error("[" + id + "] HTTP " + status + " " +
      redactForLog(detail || message));
  }
  // Real security telemetry for the Security Operations Center: auth
  // failures, permission denials and rate-limit hits on THIS dashboard
  // instance. Only the generic client message + status + error_id are
  // kept — no user ids, IPs, guild ids or detail strings.
  if (status === 401 || status === 403 || status === 429) {
    recordSecurityEvent(
      status === 401 ? "failed_auth"
        : status === 429 ? "rate_limit" : "permission_denied",
      status, message, id);
  }
  return sendJson(res, status, { error: message, error_id: id });
}

// Per-instance ring buffer of dashboard security events (see sendError).
// Honest scope: it lives in this serverless instance's memory, resets
// on cold start, and other instances keep their own. The SOC labels it
// exactly that way; it is never presented as a global audit log.
const SECURITY_EVENT_CAP = 200;
const securityEvents = [];
const securityEventsSince = new Date().toISOString();
function recordSecurityEvent(type, status, message, id) {
  securityEvents.push({
    type, status,
    message: String(message || "").slice(0, 160),
    error_id: id || null,
    at: new Date().toISOString()
  });
  if (securityEvents.length > SECURITY_EVENT_CAP) {
    securityEvents.splice(0, securityEvents.length - SECURITY_EVENT_CAP);
  }
}
function securityEventSnapshot(includeRecent) {
  const counts = { failed_auth: 0, permission_denied: 0, rate_limit: 0 };
  for (const e of securityEvents) {
    if (counts[e.type] !== undefined) counts[e.type] += 1;
  }
  const out = {
    scope: "dashboard-instance",
    since: securityEventsSince,
    retained: securityEvents.length,
    counts
  };
  if (includeRecent) out.recent = securityEvents.slice(-30).reverse();
  return out;
}

function redirect(res, location) {
  res.statusCode = 302;
  res.setHeader("Location", location);
  res.setHeader("Cache-Control", "no-store");
  applySecurityHeaders(res);
  res.end();
}

// ------------------------------------------------------------------ CSRF
// State-changing requests rely on the session cookie, so verify the
// request really came from this site: an Origin header, when present,
// must match our own origin, and Sec-Fetch-Site must not say cross-site
// or same-site (a sibling subdomain). Requests with neither header
// (non-browser clients) are left to the session + JSON content-type
// checks. SameSite=Lax already blocks classic cross-site POSTs.
function csrfOk(req) {
  const own = requestOrigin(req).origin;
  const origin = req.headers.origin;
  if (origin && origin !== own) return false;
  // Contradictory signals are treated as hostile: a same-origin Origin
  // with a cross-site Sec-Fetch-Site (or vice versa) never comes from
  // a real browser on this site.
  const site = String(req.headers["sec-fetch-site"] || "").toLowerCase();
  if (site && site !== "same-origin" && site !== "none") return false;
  if (!origin) {
    // No Origin (older browser / non-browser client): a Referer, when
    // present, must still be this site.
    const referer = String(req.headers.referer || req.headers.referrer || "");
    if (referer) {
      try {
        if (new URL(referer).origin !== own) return false;
      } catch (e) { return false; }
    }
  }
  return true;
}

// ------------------------------------------------------------ rate limit
// Fixed-window limit keyed by caller id when known, else by client IP.
//
// Shared store (preferred): when KV_REST_API_URL + KV_REST_API_TOKEN
// (Vercel KV) or UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN
// (Upstash Redis) are set, counters live in that Redis over its REST
// API, so every serverless instance shares one quota. No npm
// dependency: one pipeline request (INCR + PEXPIRE NX + PTTL).
//
// Shared store (KV alternative): with RATE_LIMIT_BACKEND=bot the bot
// process itself is the shared store — POST /api/ratelimit/check on the
// bot API keeps token buckets in its SQLite api_rate_limits table, so
// every serverless instance shares one quota without a Marketplace
// Redis. Only a SHA-256 digest of bucket+caller crosses the wire,
// never a raw IP or user id. Explicit opt-in env = kill switch:
// unset it and the dashboard is back on per-instance limits.
//
// Limitation, honestly: with neither KV nor the bot backend enabled
// there is no shared store, so the fallback is a per-instance
// in-memory map — each warm serverless instance keeps its own
// counters, so the effective limit is roughly (limit x instance
// count). That is a brake against abuse, not a hard quota. The same
// fallback applies if the shared store is unreachable, so an outage
// degrades the limit instead of taking the dashboard down; the
// outage is logged once per instance.
const rateBuckets = new Map();
let kvFallbackLogged = false;
let botRlFallbackLogged = false;
function clientIp(req) {
  // x-real-ip is set by the platform edge; x-forwarded-for is the fallback.
  const real = String(req.headers["x-real-ip"] || "").split(",")[0].trim();
  if (real) return real;
  const fwd = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return fwd || (req.socket && req.socket.remoteAddress) || "unknown";
}
function kvConfig() {
  const url = process.env.KV_REST_API_URL ||
    process.env.UPSTASH_REDIS_REST_URL || "";
  const token = process.env.KV_REST_API_TOKEN ||
    process.env.UPSTASH_REDIS_REST_TOKEN || "";
  if (!url || !token) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  } catch (e) { return null; }
  return { url: url.replace(/\/+$/, ""), token };
}
function botRlConfig() {
  if (String(process.env.RATE_LIMIT_BACKEND || "").trim() !== "bot") {
    return null;
  }
  const token = process.env.DASHBOARD_TOKEN || "";
  if (!token) return null;
  return { url: botApiUrl(), token };
}
function rateLimitBackend() {
  if (kvConfig()) return "shared-kv";
  if (botRlConfig()) return "shared-bot";
  return "per-instance-memory";
}
function rateLimitMemoryOk(req, key, limit, windowMs) {
  const now = Date.now();
  let entry = rateBuckets.get(key);
  if (!entry || now >= entry.resetAt) {
    entry = { count: 0, resetAt: now + windowMs };
    rateBuckets.set(key, entry);
    if (rateBuckets.size > 5000) {
      for (const [k, v] of rateBuckets) if (now >= v.resetAt) rateBuckets.delete(k);
    }
  }
  entry.count += 1;
  if (entry.count > limit) {
    req._rateRetryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    return false;
  }
  return true;
}
async function rateLimitKvOk(req, kv, key, limit, windowMs) {
  // Hash the caller part so raw user ids / IPs are not stored as keys.
  const digest = crypto.createHash("sha256").update(key).digest("hex").slice(0, 32);
  const redisKey = "pn:rl:" + digest;
  const res = await fetchWithTimeout(kv.url + "/pipeline", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + kv.token,
      "Content-Type": "application/json"
    },
    body: JSON.stringify([
      ["INCR", redisKey],
      ["PEXPIRE", redisKey, String(windowMs), "NX"],
      ["PTTL", redisKey]
    ])
  }, 2000);
  if (!res.ok) throw new Error("KV rate-limit store returned HTTP " + res.status);
  const data = await res.json().catch(() => null);
  const count = data && data[0] && Number(data[0].result);
  const ttlMs = data && data[2] && Number(data[2].result);
  if (!isFinite(count)) throw new Error("KV rate-limit store returned no count");
  if (count > limit) {
    req._rateRetryAfter = Math.max(1,
      Math.ceil((isFinite(ttlMs) && ttlMs > 0 ? ttlMs : windowMs) / 1000));
    return false;
  }
  return true;
}
async function rateLimitBotOk(req, cfg, key, limit, windowMs) {
  const digest = crypto.createHash("sha256").update(key).digest("hex")
    .slice(0, 32);
  const res = await fetchWithTimeout(cfg.url + "/api/ratelimit/check", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Dashboard-Token": cfg.token
    },
    body: JSON.stringify({ key: digest, limit, window_ms: windowMs })
  }, 1200);
  if (!res.ok) {
    throw new Error("bot rate-limit store returned HTTP " + res.status);
  }
  const data = await res.json().catch(() => null);
  if (!data || typeof data.allowed !== "boolean") {
    throw new Error("bot rate-limit store returned no verdict");
  }
  if (!data.allowed) {
    const retry = Number(data.retry_after);
    req._rateRetryAfter = Math.max(1,
      isFinite(retry) && retry > 0 ? Math.ceil(retry)
        : Math.ceil(windowMs / 1000));
    return false;
  }
  return true;
}
async function rateLimitOk(req, bucket, limit, windowMs, callerId) {
  const key = bucket + ":" + (callerId || clientIp(req));
  const kv = kvConfig();
  if (kv) {
    try {
      return await rateLimitKvOk(req, kv, key, limit, windowMs);
    } catch (err) {
      if (!kvFallbackLogged) {
        kvFallbackLogged = true;
        console.error("[rate-limit] shared KV store unavailable, " +
          "falling back: " + redactForLog(err.message));
      }
    }
  }
  const botCfg = botRlConfig();
  if (botCfg) {
    try {
      return await rateLimitBotOk(req, botCfg, key, limit, windowMs);
    } catch (err) {
      if (!botRlFallbackLogged) {
        botRlFallbackLogged = true;
        console.error("[rate-limit] bot rate-limit store unavailable, " +
          "falling back to per-instance limits: " +
          redactForLog(err.message));
      }
    }
  }
  return rateLimitMemoryOk(req, key, limit, windowMs);
}
function tooMany(res, req) {
  if (req && req._rateRetryAfter) {
    res.setHeader("Retry-After", String(req._rateRetryAfter));
  }
  return sendError(res, 429, "Too many requests. Please wait a moment and try again.");
}

// ------------------------------------------------- encrypted + signed token
// v2 format: "v2." + base64url(iv | authTag | ciphertext) + "." + base64url(hmac)
// Encryption and MAC keys are derived separately via HKDF from
// SESSION_SECRET. Legacy v1 tokens (SHA-256 key, same secret for HMAC)
// are still accepted on read so live sessions survive the upgrade; every
// new seal is v2.
function sessionSecret() {
  return process.env.SESSION_SECRET || "";
}
function sessionSecretOk() {
  return sessionSecretProblem() === null;
}
function derivedKeys(secret) {
  const salt = Buffer.from("petalnodes-session-v2", "utf8");
  return {
    enc: Buffer.from(crypto.hkdfSync("sha256", secret, salt,
      Buffer.from("encryption", "utf8"), 32)),
    mac: Buffer.from(crypto.hkdfSync("sha256", secret, salt,
      Buffer.from("mac", "utf8"), 32))
  };
}

function seal(payload) {
  const secret = sessionSecret();
  if (!sessionSecretOk()) {
    throw new Error(sessionSecretProblem() +
      " (needs >= " + MIN_SESSION_SECRET_LENGTH + " characters)");
  }
  const keys = derivedKeys(secret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", keys.enc, iv);
  const enc = Buffer.concat([cipher.update(JSON.stringify(payload), "utf8"), cipher.final()]);
  const body = Buffer.concat([iv, cipher.getAuthTag(), enc]).toString("base64url");
  const sig = crypto.createHmac("sha256", keys.mac).update(body).digest("base64url");
  return "v2." + body + "." + sig;
}

function unseal(token) {
  const secret = sessionSecret();
  if (!sessionSecretOk() || !token || typeof token !== "string") return null;
  let version = 1;
  let rest = token;
  if (rest.startsWith("v2.")) { version = 2; rest = rest.slice(3); }
  const dot = rest.lastIndexOf(".");
  if (dot <= 0) return null;
  const body = rest.slice(0, dot);
  const sig = rest.slice(dot + 1);
  const keys = version === 2 ? derivedKeys(secret) : null;
  const macKey = version === 2 ? keys.mac : secret;
  const expected = crypto.createHmac("sha256", macKey).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const raw = Buffer.from(body, "base64url");
    const encKey = version === 2
      ? keys.enc
      : crypto.createHash("sha256").update(secret).digest();
    const decipher = crypto.createDecipheriv("aes-256-gcm", encKey, raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    const plain = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]);
    return JSON.parse(plain.toString("utf8"));
  } catch (e) {
    return null;
  }
}

// ------------------------------------------------------------------ session
// Session payload: { uid, username, avatar, at, rt, iat, exp, at_exp, jti }
// at/rt are the Discord access/refresh tokens. They stay server-side only.
// exp is the absolute 7-day cap from login; at_exp is when the Discord
// access token itself expires (refreshed + cookie rotated before then).
const revokedJtis = new Map(); // jti -> exp (per-instance brake; see logout)
function getSession(req) {
  const data = unseal(getCookie(req, SESSION_COOKIE));
  if (!data || !isSnowflake(String(data.uid || "")) || !data.at) return null;
  if (!data.exp || Date.now() > data.exp) return null;
  if (data.iat) {
    // No session may outlive the absolute cap, even if a future bug
    // seals a longer exp; a far-future iat is not one of ours.
    if (data.exp - data.iat > SESSION_MAX_AGE * 1000 + 60 * 1000) return null;
    if (data.iat > Date.now() + 5 * 60 * 1000) return null;
  }
  if (data.jti && revokedJtis.has(String(data.jti))) return null;
  return data;
}

function setSessionCookie(req, res, session) {
  setCookie(res, cookieString(req, cookieName(req, SESSION_COOKIE),
    seal(session), SESSION_MAX_AGE));
}

function clearSessionCookie(req, res) {
  clearCookieBothNames(req, res, SESSION_COOKIE);
}
function clearOAuthCookie(req, res) {
  clearCookieBothNames(req, res, OAUTH_COOKIE);
}

// Rotate the Discord tokens before the access token expires: refresh
// grant, new cookie with a fresh jti, old jti denylisted on this
// instance. The absolute exp from login never moves. A hard failure
// (invalid_grant) means the session is really dead -> null. A transient
// Discord failure keeps the current session; the next request retries.
const refreshInflight = new Map();
async function refreshSessionIfNeeded(req, res, session) {
  if (!session.at_exp || !session.rt) return session; // legacy cookie
  if (Date.now() < session.at_exp - 5 * 60 * 1000) return session;
  const clientId = process.env.DISCORD_CLIENT_ID;
  const clientSecret = process.env.DISCORD_CLIENT_SECRET;
  if (!clientId || !clientSecret) return session;
  const key = String(session.jti || session.uid);
  if (!refreshInflight.has(key)) {
    refreshInflight.set(key, (async () => {
      const tokenRes = await fetchWithTimeout(DISCORD_API + "/oauth2/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          grant_type: "refresh_token",
          refresh_token: session.rt
        })
      }, 10000);
      const data = await tokenRes.json().catch(() => null);
      return { status: tokenRes.status, ok: tokenRes.ok, data };
    })().catch((err) => ({ status: 0, ok: false, data: null, err })));
  }
  let result;
  try { result = await refreshInflight.get(key); }
  finally { refreshInflight.delete(key); }
  if (result.ok && result.data && result.data.access_token) {
    const rotated = Object.assign({}, session, {
      at: result.data.access_token,
      rt: result.data.refresh_token || session.rt,
      at_exp: Date.now() +
        Math.min(Math.max(Number(result.data.expires_in) || 3600, 60), 30 * 24 * 3600) * 1000,
      jti: crypto.randomBytes(16).toString("hex")
    });
    if (session.jti) revokedJtis.set(String(session.jti), session.exp);
    try { setSessionCookie(req, res, rotated); } catch (e) { return session; }
    return rotated;
  }
  if (result.status === 400 || result.status === 401) {
    if (session.jti) revokedJtis.set(String(session.jti), session.exp);
    clearSessionCookie(req, res);
    return null;
  }
  console.error("Discord token refresh deferred, status", result.status);
  return session;
}

// Auth gate for API handlers: session present (and refreshed/rotated if
// due), else a 401 has already been sent and null is returned.
async function requireSession(req, res) {
  // Fail closed with a clear configuration error when the secret is
  // missing/weak — in production this is a deployment mistake, not a
  // user login problem, so it must not look like a 401.
  if (!sessionSecretOk()) {
    sendError(res, 500,
      "The dashboard is not configured correctly. Please contact the owner.",
      sessionSecretProblem());
    return null;
  }
  const session = getSession(req);
  if (!session) {
    sendError(res, 401, "Please log in with Discord first.");
    return null;
  }
  const live = await refreshSessionIfNeeded(req, res, session);
  if (!live) {
    sendError(res, 401, "Your Discord session has ended. Please log in again.");
    return null;
  }
  return live;
}

// Logout invalidation: denylist this session id on this instance AND
// revoke the Discord access+refresh tokens, so a copied cookie is
// useless everywhere (its token fails Discord guild checks). Returns
// true only when Discord confirmed revocation of every token held.
async function revokeSession(session) {
  if (!session) return false;
  if (session.jti) {
    revokedJtis.set(String(session.jti), session.exp || Date.now() + SESSION_MAX_AGE * 1000);
    if (revokedJtis.size > 5000) {
      const now = Date.now();
      for (const [k, v] of revokedJtis) if (now > v) revokedJtis.delete(k);
    }
  }
  const clientId = process.env.DISCORD_CLIENT_ID;
  const clientSecret = process.env.DISCORD_CLIENT_SECRET;
  if (!clientId || !clientSecret) return false;
  const tokens = [
    [session.at, "access_token"],
    [session.rt, "refresh_token"]
  ].filter((t) => t[0]);
  let allOk = tokens.length > 0;
  for (const [token, hint] of tokens) {
    try {
      const r = await fetchWithTimeout(DISCORD_API + "/oauth2/token/revoke", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          token,
          token_type_hint: hint
        })
      }, 8000);
      if (!r.ok) allOk = false;
    } catch (e) {
      allOk = false;
    }
  }
  return allOk;
}

// ------------------------------------------------------------------ Discord
async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs || 15000);
  try {
    return await fetch(url, Object.assign({}, options, { signal: controller.signal }));
  } finally {
    clearTimeout(timer);
  }
}

// Discord snowflakes exceed Number.MAX_SAFE_INTEGER; the bot returns
// some ids as JSON numbers (SQLite integers). A plain JSON.parse would
// silently round them (…001 -> …000) and the dashboard would display
// a wrong user/guild id. Parse with a source reviver (Node >=21) that
// keeps unsafe integers as exact decimal strings; on older runtimes
// without context.source this degrades to plain JSON.parse.
function parseJsonPreservingIds(text) {
  return JSON.parse(text, (key, value, context) => {
    if (typeof value === "number" && !Number.isSafeInteger(value) &&
        context && typeof context.source === "string" &&
        /^-?\d+$/.test(context.source)) {
      return context.source;
    }
    return value;
  });
}
async function readJsonResponse(res) {
  try {
    if (typeof res.text === "function") {
      const text = await res.text();
      if (!text) return null;
      return parseJsonPreservingIds(text);
    }
    return await res.json();
  } catch (e) {
    return null;
  }
}

// Retry with backoff for idempotent GETs only: a network drop or a
// transient 502/503/504 retries once after a short jittered wait.
// Writes are never retried here (not idempotent; a silent replay could
// double-apply). 429 is surfaced, not retried, so we never add load
// to an upstream that just asked us to slow down.
function backoffWait(attempt) {
  return new Promise((resolve) =>
    setTimeout(resolve, 250 * Math.pow(2, attempt) + Math.random() * 150));
}
async function discordFetch(path, accessToken) {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetchWithTimeout(DISCORD_API + path, {
        headers: { Authorization: "Bearer " + accessToken }
      });
      if ((res.status === 502 || res.status === 503 ||
           res.status === 504) && attempt === 0) {
        await backoffWait(attempt);
        continue;
      }
      const data = await readJsonResponse(res);
      return { ok: res.ok, status: res.status, data };
    } catch (err) {
      if (attempt > 0) throw err;
      await backoffWait(attempt);
    }
  }
}

// Guilds where the user has ADMINISTRATOR (0x8) or MANAGE_GUILD (0x20).
// Every proxied console call re-checks admin rights, so cache the guild
// list briefly (keyed by a hash of the access token, never the token
// itself) and dedupe in-flight calls — otherwise bulk actions burn
// Discord's rate limit and surface as 429/502s.
const ADMIN_GUILDS_TTL_MS = 60 * 1000;
const adminGuildsCache = new Map(); // tokenHash -> { exp, guilds }
const adminGuildsInflight = new Map(); // tokenHash -> Promise
async function fetchAdminGuilds(accessToken) {
  const key = crypto.createHash("sha256").update(String(accessToken)).digest("hex");
  const hit = adminGuildsCache.get(key);
  if (hit && Date.now() < hit.exp) return hit.guilds;
  if (adminGuildsInflight.has(key)) return adminGuildsInflight.get(key);
  const promise = (async () => {
    const { ok, status, data } = await discordFetch("/users/@me/guilds", accessToken);
    if (!ok || !Array.isArray(data)) {
      const err = new Error(status === 429
        ? "Discord is rate-limiting server checks. Please wait a moment and try again."
        : "Could not load your Discord servers.");
      err.status = status === 401 ? 401 : (status === 429 ? 429 : 502);
      throw err;
    }
    const guilds = data.filter((g) => {
      let perms;
      try { perms = BigInt(g.permissions || "0"); } catch (e) { return false; }
      return (perms & 0x8n) !== 0n || (perms & 0x20n) !== 0n;
    });
    adminGuildsCache.set(key, { exp: Date.now() + ADMIN_GUILDS_TTL_MS, guilds });
    if (adminGuildsCache.size > 2000) {
      const now = Date.now();
      for (const [k, v] of adminGuildsCache) if (now >= v.exp) adminGuildsCache.delete(k);
    }
    return guilds;
  })();
  adminGuildsInflight.set(key, promise);
  try { return await promise; }
  finally { adminGuildsInflight.delete(key); }
}

async function assertGuildAdmin(session, guildId) {
  const guilds = await fetchAdminGuilds(session.at);
  return guilds.some((g) => String(g.id) === String(guildId));
}

// ------------------------------------------------------------------ bot API
// Backpressure: cap concurrent calls into the single bot process.
// Past the cap we fail fast with 503 (callers already turn that into
// "try again shortly" / stale-cache) instead of queueing unbounded
// work behind a struggling bot and timing out in a pile.
const MAX_BOT_INFLIGHT = 24;
let botInflight = 0;
async function botFetch(path, options) {
  const opts = options || {};
  const method = opts.method || "GET";
  if (botInflight >= MAX_BOT_INFLIGHT) {
    const err = new Error("Bot API is busy. Please try again shortly.");
    err.status = 503;
    throw err;
  }
  botInflight += 1;
  try {
    const headers = { "Content-Type": "application/json" };
    if (process.env.DASHBOARD_TOKEN) headers["X-Dashboard-Token"] = process.env.DASHBOARD_TOKEN;
    const bodyText = opts.body !== undefined ? JSON.stringify(opts.body) : "";
    Object.assign(headers, signBotRequest(method, path, bodyText));
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await fetchWithTimeout(botApiUrl() + path, {
          method,
          headers,
          body: opts.body !== undefined ? bodyText : undefined
        });
        if (method === "GET" && attempt === 0 &&
            (res.status === 502 || res.status === 503 ||
             res.status === 504)) {
          await backoffWait(attempt);
          continue;
        }
        const data = await readJsonResponse(res);
        return { ok: res.ok, status: res.status, data };
      } catch (err) {
        if (method !== "GET" || attempt > 0) throw err;
        await backoffWait(attempt);
      }
    }
  } finally {
    botInflight -= 1;
  }
}
function botInflightCount() { return botInflight; }

// Feature flags: safe booleans from env (FEATURE_<NAME>=0 kills one).
function featureFlags() {
  const on = (name) => !/^(0|false|off|no)$/i.test(
    String(process.env["FEATURE_" + name] || "").trim());
  return {
    undo: on("UNDO"),
    theme_toggle: on("THEME_TOGGLE"),
    error_reporting: on("ERROR_REPORTING"),
    lazy_aesthetic: on("LAZY_AESTHETIC")
  };
}

// Webhook-style request signing for dashboard -> bot writes.
// When DASHBOARD_SIGNING_SECRET is set on BOTH sides, every bot
// request carries X-Petalnodes-Timestamp + X-Petalnodes-Signature
// (hex HMAC-SHA256 over "ts.METHOD.path.body"); the bot rejects
// stale (>5 min) or mismatched signatures. Unset = previous
// token-only behaviour, so rollout cannot break a live dashboard.
function signBotRequest(method, path, bodyText) {
  const secret = process.env.DASHBOARD_SIGNING_SECRET || "";
  if (!secret) return {};
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = crypto.createHmac("sha256", secret)
    .update(ts + "." + method + "." + path + "." + (bodyText || ""))
    .digest("hex");
  return { "X-Petalnodes-Timestamp": ts,
           "X-Petalnodes-Signature": sig };
}

const SENSITIVE_KEYS = new Set([
  "stack", "traceback", "password", "secret", "client_secret",
  "access_token", "refresh_token", "dashboard_token",
  "bot_token", "authorization", "cookie", "session", "api_key",
  "apikey", "private_key", "nonce", "verify_nonce", "code_verifier"
]);
function isSensitiveKey(key) {
  const k = String(key).toLowerCase();
  // Transcript link tokens are the admin-facing product (guild-filtered
  // list, link is the credential by design) — not a bot secret.
  if (k === "token" || k === "transcript_token") return false;
  return SENSITIVE_KEYS.has(k) ||
    k.endsWith("_token") || k.endsWith("_secret") ||
    k.endsWith("_password") || k.endsWith("_api_key");
}
function stripSensitive(value, depth) {
  if (!value || typeof value !== "object") return value;
  // Past the depth cap the subtree is dropped, never passed through
  // unstripped (a deeply nested token must not ride along).
  if (depth > 8) return null;
  if (Array.isArray(value)) return value.map((v) => stripSensitive(v, depth + 1));
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (isSensitiveKey(k)) continue;
    out[k] = stripSensitive(v, depth + 1);
  }
  return out;
}
// Bot 4xx messages are user-facing validation ("owner only", "bad
// channel") and worth showing — but only if they look like one: short,
// single-line, no stack/secret vocabulary. Anything else is replaced.
function safeBotMessage(raw) {
  if (typeof raw !== "string") return null;
  const msg = raw.trim();
  if (!msg || msg.length > 200 || /[\r\n<>]/.test(msg)) return null;
  if (/traceback|stack|token|secret|password|exception|\.py\b/i.test(msg)) return null;
  return msg;
}

// Pass a successful bot API response through, but never forward raw bot
// error bodies: they may contain internal detail or stack traces.
function proxyBotResponse(res, botRes, opts) {
  const options = opts || {};
  if (botRes.status >= 500) {
    const detail = botRes.data && (botRes.data.error || botRes.data.message);
    return sendError(res, 502,
      "The bot API returned an error. Please try again shortly.",
      "bot API status " + botRes.status + ": " + (detail || "no body"));
  }
  if (!botRes.ok) {
    const raw = botRes.data && (botRes.data.error || botRes.data.message);
    const msg = safeBotMessage(raw) || "The bot API rejected the request.";
    return sendError(res, botRes.status, msg,
      "bot API status " + botRes.status + ": " + (raw || "no body"));
  }
  let data = botRes.data;
  // A 2xx with no JSON body, or with an error field, is NOT a success:
  // never let the UI toast "saved" for it.
  if (!data || typeof data !== "object") {
    return sendError(res, 502,
      "The bot API returned an unreadable response. Nothing was confirmed saved.",
      "bot API returned a non-JSON success body");
  }
  if (!Array.isArray(data) && typeof data.error === "string" && data.error) {
    const msg = safeBotMessage(data.error) || "The bot API rejected the request.";
    return sendError(res, 502, msg, "bot 2xx with error field: " + data.error);
  }
  data = stripSensitive(data, 0);
  sendJson(res, botRes.status, data, options.cacheControl);
}

function isSnowflake(v) {
  return typeof v === "string" && /^\d{5,25}$/.test(v);
}

// Bot-issued one-time verification nonce (secrets.token_urlsafe(32) =
// 43 urlsafe chars; the bot rejects anything over 200). Shape check
// only — the bot is the authority on validity/expiry/replay.
function isVerifyNonce(v) {
  return typeof v === "string" && /^[A-Za-z0-9_-]{16,200}$/.test(v);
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
  getCookie,
  cookieName,
  cookieString,
  setCookie,
  readJsonBody,
  guardRequestSize,
  onlyQueryParams,
  MAX_BODY_BYTES,
  jsonContentTypeOk,
  sendJson,
  sendError,
  errorId,
  applySecurityHeaders,
  recordSecurityEvent,
  securityEventSnapshot,
  stripSensitive,
  parseJsonPreservingIds,
  redirect,
  csrfOk,
  rateLimitOk,
  rateLimitBackend,
  tooMany,
  seal,
  unseal,
  sessionSecretOk,
  sessionSecretProblem,
  isProduction,
  MIN_SESSION_SECRET_LENGTH,
  getSession,
  requireSession,
  refreshSessionIfNeeded,
  revokeSession,
  setSessionCookie,
  clearSessionCookie,
  clearOAuthCookie,
  discordFetch,
  fetchAdminGuilds,
  assertGuildAdmin,
  botFetch,
  featureFlags,
  signBotRequest,
  botInflightCount,
  MAX_BOT_INFLIGHT,
  fetchWithTimeout,
  proxyBotResponse,
  isSnowflake,
  isVerifyNonce
};
