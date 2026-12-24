// GET /api/auth/callback?code=...&state=...
// Exchanges the code for Discord tokens (server-side only), loads the user,
// and stores a sealed httpOnly session cookie. The Discord access token is
// never exposed to frontend JavaScript.
//
// Verification flow: if the OAuth cookie carries a guild id, the bot API is
// told to complete verification and to store the member's tokens for the
// member-backup system, then the user lands on /#verify-done.
// Normal login lands on /#servers.
"use strict";

const crypto = require("crypto");
const lib = require("../_lib");

function stateMatches(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || !a || !b) return false;
  const ba = Buffer.from(a), bb = Buffer.from(b);
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

module.exports = async (req, res) => {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return lib.sendJson(res, 405, { error: "Method not allowed." });
  }
  const { origin } = lib.requestOrigin(req);
  const url = new URL(req.url, origin);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");

  const cookies = lib.parseCookies(req);
  const oauth = lib.unseal(cookies[lib.OAUTH_COOKIE]);
  // The one-time OAuth cookie is cleared whatever happens next.
  lib.setCookie(res, lib.cookieString(req, lib.OAUTH_COOKIE, "", 0));

  if (!code || code.length > 512 || !oauth || !stateMatches(oauth.state, state) ||
      !oauth.exp || Date.now() > oauth.exp) {
    return lib.redirect(res, "/#servers?error=login_failed");
  }

  const clientId = process.env.DISCORD_CLIENT_ID;
  const clientSecret = process.env.DISCORD_CLIENT_SECRET;
  if (!clientId || !clientSecret || !process.env.SESSION_SECRET) {
    return lib.sendJson(res, 500, { error: "Discord login is not configured on the server yet." });
  }

  let tokenData;
  try {
    const tokenRes = await lib.fetchWithTimeout(lib.DISCORD_API + "/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: "authorization_code",
        code,
        redirect_uri: origin + "/api/auth/callback"
      })
    });
    tokenData = await tokenRes.json().catch(() => null);
    if (!tokenRes.ok || !tokenData || !tokenData.access_token) {
      console.error("Discord token exchange failed", tokenRes.status);
      return lib.redirect(res, "/#servers?error=login_failed");
    }
  } catch (err) {
    console.error("Discord token exchange error", err.message);
    return lib.redirect(res, "/#servers?error=login_failed");
  }

  const me = await lib.discordFetch("/users/@me", tokenData.access_token);
  if (!me.ok || !me.data || !me.data.id) {
    return lib.redirect(res, "/#servers?error=login_failed");
  }
  const user = me.data;

  lib.setSessionCookie(req, res, {
    uid: user.id,
    username: user.global_name || user.username,
    avatar: user.avatar || null,
    at: tokenData.access_token,
    rt: tokenData.refresh_token || null,
    exp: Date.now() + lib.SESSION_MAX_AGE * 1000
  });

  if (oauth.guild) {
    // Verification: tell the bot, and store tokens for member backup.
    // Best effort: a bot API hiccup must not break the login itself.
    try {
      await lib.botFetch("/api/verify/complete", {
        method: "POST",
        body: { guild_id: oauth.guild, user_id: user.id }
      });
    } catch (err) {
      console.error("verify/complete failed", err.message);
    }
    try {
      await lib.botFetch("/api/members/store", {
        method: "POST",
        body: {
          user_id: user.id,
          access_token: tokenData.access_token,
          refresh_token: tokenData.refresh_token || null,
          expires_in: tokenData.expires_in || null,
          guild_id: oauth.guild
        }
      });
    } catch (err) {
      console.error("members/store failed", err.message);
    }
    return lib.redirect(res, "/#verify-done");
  }

  lib.redirect(res, "/#servers");
};
