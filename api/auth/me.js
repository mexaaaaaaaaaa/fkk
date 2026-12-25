// GET /api/auth/me — current logged-in Discord user, or 401.
// Only public profile fields are returned; tokens stay in the sealed
// cookie. requireSession also rotates the Discord tokens when they are
// near expiry, so a live session does not silently die at token expiry.
"use strict";

const lib = require("../_lib");
const { isBotOwner } = require("../console-proxy");

module.exports = async (req, res) => {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return lib.sendError(res, 405, "Method not allowed.");
  }
  if (!lib.guardRequestSize(req, res)) return;
  const { origin } = lib.requestOrigin(req);
  if (!lib.onlyQueryParams(new URL(req.url, origin), [])) {
    return lib.sendError(res, 400, "Unexpected query parameters.");
  }
  const session = await lib.requireSession(req, res);
  if (!session) return;
  if (!await lib.rateLimitOk(req, "auth-me", 120, 60 * 1000, session.uid)) {
    return lib.tooMany(res, req);
  }
  const isOwner = await isBotOwner(session).catch(() => false);
  lib.sendJson(res, 200, {
    is_owner: isOwner,
    id: session.uid,
    username: session.username,
    avatar: session.avatar,
    avatar_url: session.avatar
      ? "https://cdn.discordapp.com/avatars/" + session.uid + "/" + session.avatar + ".png?size=128"
      : null
  });
};
