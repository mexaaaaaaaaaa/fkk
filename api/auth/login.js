// GET /api/auth/login[?guild=<id>[&nonce=<verify nonce>]]
// Starts the Discord OAuth2 flow. Scopes: identify, guilds, and
// guilds.join only for the verification flow (it lets the bot add the
// user to a server after verification; Discord shows this clearly on
// the consent screen). A random state + PKCE verifier are kept in a
// sealed httpOnly cookie and verified in the callback, so a forged or
// replayed callback cannot log anyone in.
//
// Verification links from the bot carry a one-time nonce
// (/#verify?guild=<id>&nonce=<raw>, see bot HARDENING.md). It rides in
// the same sealed cookie — never in the Discord redirect — and the
// callback forwards it to the bot in both the verify-complete and the
// member-store bodies, as the bot's nonce contract requires.
"use strict";

const crypto = require("crypto");
const lib = require("../_lib");

module.exports = async (req, res) => {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return lib.sendError(res, 405, "Method not allowed.");
  }
  if (!lib.guardRequestSize(req, res)) return;
  if (!await lib.rateLimitOk(req, "auth-login", 30, 60 * 1000)) return lib.tooMany(res, req);
  const clientId = process.env.DISCORD_CLIENT_ID;
  if (!clientId || !lib.sessionSecretOk()) {
    return lib.sendError(res, 500,
      "Discord login is not configured on the server yet.",
      "login config missing: " +
      (!clientId ? "DISCORD_CLIENT_ID is not set" : lib.sessionSecretProblem()));
  }

  const { origin } = lib.requestOrigin(req);
  const url = new URL(req.url, origin);
  if (!lib.onlyQueryParams(url, ["guild", "nonce"])) {
    return lib.sendError(res, 400, "Unexpected query parameters.");
  }
  const guildParam = url.searchParams.get("guild") || "";
  if (guildParam && !lib.isSnowflake(guildParam)) {
    return lib.sendError(res, 400, "That verification link is invalid.");
  }
  const guild = guildParam || null;
  // A nonce only makes sense bound to a guild verify flow. A present
  // but malformed (or guild-less) nonce means a tampered/truncated
  // link: fail here with a clear 400 instead of silently dropping it
  // and letting verification fail after the full OAuth round-trip.
  const nonceParam = url.searchParams.get("nonce");
  if (nonceParam !== null && (!guild || !lib.isVerifyNonce(nonceParam))) {
    return lib.sendError(res, 400, "That verification link is invalid.");
  }
  const verifyNonce = nonceParam || null;

  const state = crypto.randomBytes(32).toString("hex");
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  const codeChallenge = crypto.createHash("sha256")
    .update(codeVerifier).digest("base64url");
  let sealed;
  try {
    sealed = lib.seal({
      state, guild, verify_nonce: verifyNonce,
      code_verifier: codeVerifier,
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
