// GET /api/auth/login[?guild=<id>]
// Starts the Discord OAuth2 flow. Scopes: identify, guilds, guilds.join.
// guilds.join lets the bot add the user to a server after verification;
// Discord shows this permission clearly on the consent screen.
// An optional ?guild=<id> (verification flow) is kept in a sealed cookie
// together with the CSRF state, and read back in the callback.
"use strict";

const crypto = require("crypto");
const lib = require("../_lib");

module.exports = async (req, res) => {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return lib.sendJson(res, 405, { error: "Method not allowed." });
  }
  const clientId = process.env.DISCORD_CLIENT_ID;
  if (!clientId || !process.env.SESSION_SECRET) {
    return lib.sendJson(res, 500, { error: "Discord login is not configured on the server yet." });
  }

  const { origin } = lib.requestOrigin(req);
  const url = new URL(req.url, origin);
  const guildParam = url.searchParams.get("guild") || "";
  const guild = lib.isSnowflake(guildParam) ? guildParam : null;

  const state = crypto.randomBytes(24).toString("hex");
  const sealed = lib.seal({ state, guild, exp: Date.now() + lib.OAUTH_MAX_AGE * 1000 });
  lib.setCookie(res, lib.cookieString(req, lib.OAUTH_COOKIE, sealed, lib.OAUTH_MAX_AGE));

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: origin + "/api/auth/callback",
    response_type: "code",
    scope: "identify guilds guilds.join",
    state,
    prompt: "consent"
  });
  lib.redirect(res, "https://discord.com/oauth2/authorize?" + params.toString());
};
