// POST /api/auth/logout
// Clears the session cookie AND invalidates the session: the session id
// is denylisted on this instance and the Discord access/refresh tokens
// are revoked, so a copied cookie cannot be replayed. `revoked` in the
// response says honestly whether Discord confirmed the revocation.
"use strict";

const lib = require("../_lib");

module.exports = async (req, res) => {
  // POST only: a GET logout would be triggerable cross-site (SameSite=Lax
  // still sends the cookie on top-level GET navigation).
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return lib.sendError(res, 405, "Method not allowed.");
  }
  // Logout takes no body; refuse anything beyond a token amount.
  if (!lib.guardRequestSize(req, res, 16 * 1024)) return;
  if (!lib.csrfOk(req) || !lib.jsonContentTypeOk(req)) {
    return lib.sendError(res, 403, "Request blocked: it did not come from this site.");
  }
  if (!await lib.rateLimitOk(req, "auth-logout", 30, 60 * 1000)) return lib.tooMany(res, req);
  const session = lib.getSession(req);
  lib.clearSessionCookie(req, res);
  lib.clearOAuthCookie(req, res);
  const revoked = session ? await lib.revokeSession(session) : false;
  lib.sendJson(res, 200, { ok: true, revoked });
};
