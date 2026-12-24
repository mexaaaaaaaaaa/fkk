// GET /api/auth/login[?guild=<id>]
// Starts the Discord OAuth2 flow. Scopes: identify, guilds, and
// guilds.join only for the verification flow (it lets the bot add the
// user to a server after verification; Discord shows this clearly on
// the consent screen). A random state + PKCE verifier are kept in a
// sealed httpOnly cookie and verified in the callback, so a forged or
// replayed callback cannot log anyone in.
"use strict";

const crypto = require("crypto");
const lib = require("../_lib");

module.exports = async (req, res) => {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return lib.sendError(res, 405, "Method not allowed.");
  }
  if (!lib.rateLimitOk(req, "auth-login", 30, 60 * 1000)) return lib.tooMany(res, req);
  const clientId = process.env.DISCORD_CLIENT_ID;
  if (!clientId || !lib.sessionSecretOk()) {
    return lib.sendError(res, 500,
      "Discord login is not configured on the server yet.",
      "login config missing: client id or SESSION_SECRET < 32 chars");
  }

  const { origin } = lib.requestOrigin(req);
  const url = new URL(req.url, origin);
  const guildParam = url.searchParams.get("guild") || "";
  if (guildParam && !lib.isSnowflake(guildParam)) {
    return lib.sendError(res, 400, "That verification link is invalid.");
  }
  const guild = guildParam || null;

  const state = crypto.randomBytes(32).toString("hex");
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  const codeChallenge = crypto.createHash("sha256")
    .update(codeVerifier).digest("base64url");
  let sealed;
  try {
    sealed = lib.seal({
      state, guild, code_verifier: codeVerifier,
      exp: Date.now() + lib.OAUTH_MAX_AGE * 1000
    });
  } catch (err) {
    return lib.sendError(res, 500,
      "Discord login is not configured on the server yet.", err.message);
  }
  lib.setCookie(res, lib.cookieString(req,
    lib.cookieName(req, lib.OAUTH_COOKIE), sealed, lib.OAUTH_MAX_AGE));

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: origin + "/api/auth/callback",
    response_type: "code",
    scope: guild ? "identify guilds guilds.join" : "identify guilds",
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    prompt: "consent"
  });
  lib.redirect(res, "https://discord.com/oauth2/authorize?" + params.toString());
};
