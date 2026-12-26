// POST /api/error-report — client error tracking sink.
// Allowlisted fields only, length-capped, rate-limited; writes one
// structured log line (Vercel logs) with an error_id. No PII, no
// stack traces, no request bodies beyond the allowlist are stored.
// A real Sentry-style service still needs an owner DSN/account.
"use strict";
const lib = require("./_lib");
module.exports = async (req, res) => {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return lib.sendError(res, 405, "Method not allowed.");
  }
  if (!lib.guardRequestSize(req, res)) return;
  if (!await lib.rateLimitOk(req, "error-report", 30, 60 * 1000)) {
    return lib.tooMany(res, req);
  }
  const body = await lib.readJsonBody(req);
  if (!body || typeof body !== "object") {
    return lib.sendError(res, 400, "Invalid error report.");
  }
  const clean = (v, n) => String(v == null ? "" : v)
    .replace(/[\r\n\t]/g, " ").slice(0, n);
  const entry = {
    type: "client_error",
    error_id: lib.errorId(),
    kind: clean(body.kind, 40) || "error",
    message: clean(body.message, 300),
    page: clean(body.page, 120),
    version: clean(body.version, 40)
  };
  console.error("[client-error] " + JSON.stringify(entry));
  return lib.sendJson(res, 202, { ok: true, error_id: entry.error_id });
};
