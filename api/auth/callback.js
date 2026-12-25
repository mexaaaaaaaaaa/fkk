// GET /api/auth/callback?code=...&state=...
// Exchanges the code for Discord tokens (server-side only), loads the user,
// and stores a sealed httpOnly session cookie. The Discord access token is
// never exposed to frontend JavaScript.
//
// Verification flow: if the OAuth cookie carries a guild id, the bot API is
// told to complete verification and to store the member's tokens for the
// member-backup system, then the user lands on /#verify-done. The bot's
// one-time verify nonce (sealed into the OAuth cookie by login) is
// forwarded in BOTH bot bodies — {guild_id, user_id, nonce} to
// /api/verify/complete and {guild_id, user_id, nonce, ...} to
// /api/members/store — per the contract in the bot's HARDENING.md. The
// bot consumes it once per purpose; replay/expiry/wrong user is a 403
// there and surfaces here as verify_failed/store_failed, never faked.
// Normal login lands on /#servers.
"use strict";

const crypto = require("crypto");
const lib = require("../_lib");

function stateMatches(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || !a || !b) return false;
  const ba = Buffer.from(a), bb = Buffer.from(b);
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

// One-time state, enforced server-side as well as by clearing the
// cookie: a captured callback URL + cookie replayed against this
// instance is rejected. Per-instance only (like the session jti
// denylist); Discord authorization codes are themselves single-use,
// which is the cross-instance backstop.
const usedStates = new Map(); // sha256(state) -> exp
function claimState(state, exp) {
  const key = crypto.createHash("sha256").update(String(state)).digest("hex");
  if (usedStates.has(key)) return false;
  usedStates.set(key, exp);
  if (usedStates.size > 5000) {
    const now = Date.now();
    for (const [k, v] of usedStates) if (now > v) usedStates.delete(k);
  }
  return true;
}

module.exports = async (req, res) => {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return lib.sendError(res, 405, "Method not allowed.");
  }
  if (!lib.guardRequestSize(req, res)) return;
  if (!await lib.rateLimitOk(req, "auth-callback", 30, 60 * 1000)) return lib.tooMany(res, req);
  const { origin } = lib.requestOrigin(req);
  const url = new URL(req.url, origin);
  // Discord sends error/error_description instead of code on denial.
  if (!lib.onlyQueryParams(url,
      ["code", "state", "error", "error_description"])) {
    return lib.redirect(res, "/#servers?error=login_failed");
  }
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");

  const oauth = lib.unseal(lib.getCookie(req, lib.OAUTH_COOKIE));
  // The one-time OAuth cookie is cleared whatever happens next, so the
  // state/verifier pair can never be replayed.
  lib.clearOAuthCookie(req, res);

  if (!code || code.length > 512 || !oauth || !stateMatches(oauth.state, state) ||
      !oauth.exp || Date.now() > oauth.exp ||
      !oauth.code_verifier || !claimState(state, oauth.exp)) {
    return lib.redirect(res, "/#servers?error=login_failed");
  }

  const clientId = process.env.DISCORD_CLIENT_ID;
  const clientSecret = process.env.DISCORD_CLIENT_SECRET;
  if (!clientId || !clientSecret || !lib.sessionSecretOk()) {
    return lib.sendError(res, 500,
      "Discord login is not configured on the server yet.",
      "callback config missing: " +
      ((!clientId || !clientSecret)
        ? "DISCORD_CLIENT_ID/SECRET is not set"
        : lib.sessionSecretProblem()));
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
        redirect_uri: origin + "/api/auth/callback",
        ...(oauth.code_verifier
          ? { code_verifier: oauth.code_verifier } : {})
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

  let me;
  try {
    me = await lib.discordFetch("/users/@me", tokenData.access_token);
  } catch (err) {
    console.error("Discord /users/@me failed", err.message);
    return lib.redirect(res, "/#servers?error=login_failed");
  }
  if (!me.ok || !me.data || !lib.isSnowflake(String(me.data.id || ""))) {
    return lib.redirect(res, "/#servers?error=login_failed");
  }
  const user = me.data;
  const now = Date.now();
  const expiresIn = Math.min(
    Math.max(Number(tokenData.expires_in) || 3600, 60), 30 * 24 * 3600);
  try {
    lib.setSessionCookie(req, res, {
      uid: String(user.id),
      username: String(user.global_name || user.username || "").slice(0, 64),
      avatar: typeof user.avatar === "string" &&
        /^[A-Za-z0-9_]{1,64}$/.test(user.avatar) ? user.avatar : null,
      at: tokenData.access_token,
      rt: tokenData.refresh_token || null,
      iat: now,
      at_exp: now + expiresIn * 1000,
      jti: crypto.randomBytes(16).toString("hex"),
      exp: now + lib.SESSION_MAX_AGE * 1000
    });
  } catch (err) {
    return lib.sendError(res, 500,
      "Discord login is not configured on the server yet.", err.message);
  }

  if (oauth.guild) {
    // Verification: tell the bot, and store tokens for member backup.
    // The landing page must reflect what the bot actually confirmed —
    // never show "Verification complete" for a failed bot call.
    // Forward the one-time nonce in both bodies when the verify link
    // carried one. Absent (older link) the field is omitted entirely:
    // the bot warns in compat mode and 403s once VERIFY_NONCE_REQUIRED=1.
    const nonceField = lib.isVerifyNonce(oauth.verify_nonce)
      ? { nonce: oauth.verify_nonce } : {};
    let verifyOk = false;
    try {
      const verifyRes = await lib.botFetch("/api/verify/complete", {
        method: "POST",
        body: { guild_id: oauth.guild, user_id: user.id, ...nonceField }
      });
      verifyOk = verifyRes.ok;
      if (!verifyOk) console.error("verify/complete rejected", verifyRes.status);
    } catch (err) {
      console.error("verify/complete failed", err.message);
    }
    let storeOk = false;
    try {
      const storeRes = await lib.botFetch("/api/members/store", {
        method: "POST",
        body: {
          user_id: user.id,
          access_token: tokenData.access_token,
          refresh_token: tokenData.refresh_token || null,
          expires_in: tokenData.expires_in || null,
          guild_id: oauth.guild,
          ...nonceField
        }
      });
      storeOk = storeRes.ok;
      if (!storeOk) console.error("members/store rejected", storeRes.status);
    } catch (err) {
      console.error("members/store failed", err.message);
    }
    if (!verifyOk) return lib.redirect(res, "/#verify-done?error=verify_failed");
    if (!storeOk) return lib.redirect(res, "/#verify-done?error=store_failed");
    return lib.redirect(res, "/#verify-done");
  }

  lib.redirect(res, "/#servers");
};
