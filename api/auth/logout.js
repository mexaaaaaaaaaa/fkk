// POST /api/auth/logout — clears the session cookie.
"use strict";

const lib = require("../_lib");

module.exports = async (req, res) => {
  // POST only: a GET logout would be triggerable cross-site (SameSite=Lax
  // still sends the cookie on top-level GET navigation).
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return lib.sendJson(res, 405, { error: "Method not allowed." });
  }
  lib.clearSessionCookie(req, res);
  lib.sendJson(res, 200, { ok: true });
};
