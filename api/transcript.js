// Public ticket transcript hosting.
//
// GET /transcript/<token>            (vercel.json rewrite)
// GET /api/transcript?token=<token>  (direct)
// GET /api/transcript/<token>        (path token, if routed here)
//
// The link itself is the credential: anyone who has the token can view
// that one transcript, no login needed. This function validates the
// token format, fetches the ready-made HTML from the bot API
// (GET <BOT_API_URL>/transcript/<token>) and returns it unchanged.
// Unknown or malformed tokens get a clean 404 page; bot API failures
// get a clean 502 page. No dashboard token is involved here.
"use strict";

const lib = require("./_lib");

// URL-safe tokens only (base64url / hex style), 16-128 characters.
const TOKEN_RE = /^[A-Za-z0-9_-]{16,128}$/;
const MAX_BYTES = 10 * 1024 * 1024; // transcripts are HTML text; cap abuse
const FETCH_TIMEOUT_MS = 15000;

function setProtectiveHeaders(res) {
  res.setHeader("Cache-Control", "private, no-store");
  // Token links must not be indexed, and the token must not leak to
  // external sites through the Referer header when a link inside the
  // transcript is clicked.
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  res.setHeader("Strict-Transport-Security",
    "max-age=31536000; includeSubDomains");
  // Transcript HTML is bot-generated from user messages and served on the
  // dashboard origin. Sandbox it so any script inside a transcript cannot
  // run with dashboard-origin privileges (styles/images still render).
  res.setHeader("Content-Security-Policy", "sandbox");
}

function errorPage(req, res, status, title, message) {
  if (status >= 429) {
    const id = lib.errorId();
    console.error("[" + id + "] transcript HTTP " + status + " " + title);
    message += " (Reference: " + id + ")";
  }
  const html = [
    "<!DOCTYPE html>",
    '<html lang="en"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="robots" content="noindex, nofollow">',
    "<title>" + title + " — Petalnodes</title>",
    "<style>",
    "body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;",
    "font-family:system-ui,-apple-system,'Segoe UI',sans-serif;color:#f4f0f1;",
    "background:#0f0f10;padding:24px;box-sizing:border-box}",
    ".card{background:#1d1d1f;border:1px solid #2b2b30;border-radius:18px;",
    "padding:40px 36px;max-width:440px;text-align:center}",
    ".mark{font-size:34px;line-height:1;margin-bottom:14px}",
    "h1{font-size:24px;margin:0 0 10px}",
    "p{margin:0;color:#a89ea4;line-height:1.6}",
    "</style></head><body>",
    '<main class="card">',
    "<h1>" + title + "</h1><p>" + message + "</p></main>",
    "</body></html>"
  ].join("\n");
  res.statusCode = status;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  setProtectiveHeaders(res);
  res.end(req.method === "HEAD" ? undefined : html);
}

function notFound(req, res) {
  errorPage(req, res, 404, "Transcript not found",
    "This transcript link is invalid or the transcript no longer exists. " +
    "Please check the link, or ask the server staff for a new one.");
}

function extractToken(req) {
  let url;
  try {
    url = new URL(req.url || "/", lib.requestOrigin(req).origin);
  } catch (e) {
    return "";
  }
  const fromQuery = url.searchParams.get("token");
  if (fromQuery) return fromQuery.trim();
  // Path token: /transcript/<token> or /api/transcript/<token>.
  const parts = url.pathname.split("/").filter(Boolean);
  const idx = parts.indexOf("transcript");
  if (idx !== -1 && parts[idx + 1]) {
    try { return decodeURIComponent(parts[idx + 1]).trim(); }
    catch (e) { return parts[idx + 1]; }
  }
  return "";
}

module.exports = async (req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    return errorPage(req, res, 405, "Method not allowed",
      "Transcripts can only be opened with a normal browser link.");
  }

  if (String(req.url || "").length > 4096) {
    return errorPage(req, res, 414, "Link too long",
      "This transcript link is not valid. Please ask the server staff for a new one.");
  }
  if (!await lib.rateLimitOk(req, "transcript", 60, 60 * 1000)) {
    if (req._rateRetryAfter) res.setHeader("Retry-After", String(req._rateRetryAfter));
    lib.recordSecurityEvent("rate_limit", 429, "Transcript rate limit", null);
    return errorPage(req, res, 429, "Too many requests",
      "Please wait a moment and open the transcript link again.");
  }
  const token = extractToken(req);
  if (!TOKEN_RE.test(token)) return notFound(req, res);

  let upstream;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    upstream = await fetch(lib.botApiUrl() + "/transcript/" + encodeURIComponent(token), {
      method: "GET",
      headers: { Accept: "text/html" },
      signal: controller.signal
    });
  } catch (err) {
    console.error("transcript fetch failed", err.message);
    return errorPage(req, res, 502, "Transcript unavailable",
      "The transcript could not be loaded right now. Please try again in a little while.");
  } finally {
    clearTimeout(timer);
  }

  if (upstream.status === 404) return notFound(req, res);
  if (!upstream.ok) {
    console.error("transcript upstream status", upstream.status);
    return errorPage(req, res, 502, "Transcript unavailable",
      "The transcript could not be loaded right now. Please try again in a little while.");
  }

  // Stream with a hard cap instead of buffering an unbounded body first.
  let body;
  try {
    const declared = Number(upstream.headers.get("content-length") || 0);
    if (declared > MAX_BYTES) throw new Error("too large");
    const chunks = [];
    let total = 0;
    const reader = upstream.body && upstream.body.getReader ? upstream.body.getReader() : null;
    if (!reader) {
      body = Buffer.from(await upstream.arrayBuffer());
      if (body.length > MAX_BYTES) throw new Error("too large");
    } else {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.length;
        if (total > MAX_BYTES) {
          try { await reader.cancel(); } catch (e) {}
          throw new Error("too large");
        }
        chunks.push(Buffer.from(value));
      }
      body = Buffer.concat(chunks);
    }
  } catch (err) {
    console.error("transcript body read failed", err.message);
    return errorPage(req, res, 502, "Transcript unavailable",
      err.message === "too large"
        ? "This transcript is too large to display here. Please ask the server staff for the file."
        : "The transcript could not be loaded right now. Please try again in a little while.");
  }

  res.statusCode = 200;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Content-Length", String(body.length));
  setProtectiveHeaders(res);
  res.end(req.method === "HEAD" ? undefined : body);
};
