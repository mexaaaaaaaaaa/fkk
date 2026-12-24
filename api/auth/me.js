// GET /api/auth/me — current logged-in Discord user, or 401.
// Only public profile fields are returned; tokens stay in the sealed cookie.
"use strict";

const lib = require("../_lib");
const { isBotOwner } = require("../console-proxy");

module.exports = async (req, res) => {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return lib.sendJson(res, 405, { error: "Method not allowed." });
  }
  const session = lib.getSession(req);
  if (!session) return lib.sendJson(res, 401, { error: "Not logged in." });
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
