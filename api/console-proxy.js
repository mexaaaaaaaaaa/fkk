// Generic console proxy: Discord session + guild-admin check server-side,
// then call bot API with DASHBOARD_TOKEN env. Browser never sees token.
// Owner-only modules (anti-nuke settings, panic, Warden, extra owners) are
// enforced by the bot API against _actor_id, which is set here from the
// Discord session — the browser cannot forge it. A plain guild
// Administrator gets a 403 from the bot for those writes.
//
// IDOR rule: the guild_id in the query is the only guild this request may
// touch. The caller must be admin of THAT guild (checked against Discord),
// any guild_id/_actor_id in the body is discarded and replaced, and every
// POST body is rebuilt from a per-endpoint allowlist with type/enum/length
// checks — unknown keys never reach the bot.
// GET/POST /api/console-proxy?path=/api/overview&guild_id=<id>
"use strict";
const lib = require("./_lib");

const GET_PATHS = new Set([
  "/api/config", "/api/overview", "/api/commands", "/api/features",
  "/api/tickets", "/api/transcripts", "/api/moderation", "/api/logs",
  "/api/analytics", "/api/economy", "/api/giveaways", "/api/suggestions",
  "/api/roles", "/api/leveling", "/api/automations", "/api/plans",
  "/api/music/state", "/api/serverpage", "/api/security/incidents",
  "/api/profile"
]);
const POST_PATHS = new Set([
  "/api/config/welcome", "/api/config/antinuke", "/api/config/extraowners",
  "/api/config/automod", "/api/config/autorole",
  "/api/config/captcha", "/api/config/raidmode", "/api/config/leveling", "/api/plans",
  "/api/announce", "/api/setup", "/api/panel", "/api/commands/toggle",
  "/api/features", "/api/tickets/action", "/api/moderation/action",
  "/api/embed/send", "/api/welcome/test", "/api/music/control", "/api/serverpage",
  "/api/security/incidents/transition"
]);
const CONSOLE_SECTIONS = new Set([
  "panic", "antibetray", "imageblock", "warden", "containers",
  "voicehubs", "serverlog", "backups"
]);

function allowedPath(method, path) {
  const m = /^\/api\/console\/([a-z]+)$/.exec(path);
  if (m) return CONSOLE_SECTIONS.has(m[1]);
  return method === "GET" ? GET_PATHS.has(path) : POST_PATHS.has(path);
}

// ------------------------------------------------------------- validation
// Each checker returns the cleaned value, or undefined for "invalid"
// (a present-but-invalid field fails the whole request with 400).
// Absent optional fields are simply not forwarded.
const INVALID = Symbol("invalid");
function vBool(v) { return typeof v === "boolean" ? v : INVALID; }
function vStr(max) {
  return (v) => (typeof v === "string" && v.length <= max ? v : INVALID);
}
function vEnum(values) {
  return (v) => (values.includes(v) ? v : INVALID);
}
function vInt(min, max) {
  return (v) => (Number.isInteger(v) && v >= min && v <= max ? v : INVALID);
}
function vSnowflake(v) {
  const s = String(v === null || v === undefined ? "" : v);
  return lib.isSnowflake(s) ? s : INVALID;
}
function vIncidentId(v) {
  if (Number.isInteger(v) && v >= 1) return v;
  if (typeof v === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(v)) return v;
  return INVALID;
}
function vSnowflakeOrNull(v) {
  if (v === null || v === "") return null;
  return vSnowflake(v);
}
function vHttpsUrl(max) {
  return (v) => {
    if (typeof v !== "string" || v.length > (max || 2048)) return INVALID;
    if (!v) return "";
    try {
      const u = new URL(v);
      return u.protocol === "https:" ? v : INVALID;
    } catch (e) { return INVALID; }
  };
}
function vStrArray(maxItems, maxLen) {
  return (v) => {
    if (!Array.isArray(v) || v.length > maxItems) return INVALID;
    for (const item of v) {
      if (typeof item !== "string" || item.length > maxLen) return INVALID;
    }
    return v.slice();
  };
}
function vSnowflakeArray(maxItems) {
  return (v) => {
    if (!Array.isArray(v) || v.length > maxItems) return INVALID;
    const out = [];
    for (const item of v) {
      const s = vSnowflake(item);
      if (s === INVALID) return INVALID;
      out.push(s);
    }
    return out;
  };
}
function vBoolMap(keyRe, maxKeys) {
  return (v) => {
    if (!v || typeof v !== "object" || Array.isArray(v)) return INVALID;
    const entries = Object.entries(v);
    if (entries.length > maxKeys) return INVALID;
    const out = {};
    for (const [k, val] of entries) {
      if (!keyRe.test(k) || typeof val !== "boolean") return INVALID;
      out[k] = val;
    }
    return out;
  };
}
function vEmbedFields(v) {
  if (!Array.isArray(v) || v.length > 25) return INVALID;
  const out = [];
  for (const f of v) {
    if (!f || typeof f !== "object" || Array.isArray(f)) return INVALID;
    const name = vStr(256)(f.name);
    const value = vStr(1024)(f.value);
    if (name === INVALID || value === INVALID) return INVALID;
    const row = { name, value };
    if (f.inline !== undefined) {
      if (typeof f.inline !== "boolean") return INVALID;
      row.inline = f.inline;
    }
    out.push(row);
  }
  return out;
}
function vContainer(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return INVALID;
  const name = vStr(100)(v.name === undefined ? "Untitled container" : v.name);
  if (name === INVALID) return INVALID;
  const out = { name };
  if (v.accent_color !== undefined) {
    if (typeof v.accent_color !== "string" ||
        !/^#[0-9a-fA-F]{6}$/.test(v.accent_color)) return INVALID;
    out.accent_color = v.accent_color;
  }
  if (!Array.isArray(v.blocks) || v.blocks.length > 50) return INVALID;
  const blockTypes = ["heading", "text", "field", "image", "button", "separator"];
  out.blocks = [];
  for (const b of v.blocks) {
    if (!b || typeof b !== "object" || Array.isArray(b)) return INVALID;
    if (!blockTypes.includes(b.type)) return INVALID;
    const row = { type: b.type };
    for (const [key, max] of [["text", 4000], ["name", 256], ["label", 80]]) {
      if (b[key] !== undefined) {
        const cleaned = vStr(max)(b[key]);
        if (cleaned === INVALID) return INVALID;
        row[key] = cleaned;
      }
    }
    if (b.url !== undefined) {
      const url = vHttpsUrl(2048)(b.url);
      if (url === INVALID) return INVALID;
      row.url = url;
    }
    if (b.style !== undefined) {
      if (!["pink", "gray"].includes(b.style)) return INVALID;
      row.style = b.style;
    }
    out.blocks.push(row);
  }
  return out;
}

// Per-endpoint allowlists: field -> checker. `required` fields must be
// present and valid; everything not listed is dropped.
const SCHEMAS = {
  "/api/config/welcome": {
    required: ["text"],
    fields: { text: vStr(2000) }
  },
  "/api/config/antinuke": {
    fields: {
      enabled: vBool, limit: vInt(2, 20), restore_enabled: vBool
    }
  },
  "/api/config/extraowners": {
    required: ["action", "user_id"],
    fields: { action: vEnum(["add", "remove"]), user_id: vSnowflake }
  },
  "/api/config/automod": {
    fields: {
      enabled: vBool, antilink: vBool, antiinvite: vBool, caps: vBool,
      mentions: vBool, scam: vBool,
      badwords: vStrArray(200, 64),
      punishments: (v) => {
        if (!v || typeof v !== "object" || Array.isArray(v)) return INVALID;
        const keys = ["invite", "badword", "link", "mention_spam", "caps"];
        const values = ["delete", "warn", "timeout", "kick", "ban"];
        const out = {};
        for (const [k, val] of Object.entries(v)) {
          if (!keys.includes(k) || !values.includes(val)) return INVALID;
          out[k] = val;
        }
        return out;
      }
    }
  },
  // Bot contract: { role_ids: [...] } replaces the whole auto-role set
  // (empty array clears it), or { action: "add"|"remove", role_id }
  // adjusts one role. The bot caps the set at 25 and rejects roles it
  // cannot safely grant. Cross-field rules below stop a bare role_id
  // (which the bot would read as "replace with empty") reaching it.
  "/api/config/autorole": {
    fields: {
      role_ids: vSnowflakeArray(25),
      action: vEnum(["add", "remove"]),
      role_id: vSnowflake
    }
  },
  "/api/config/captcha": { required: ["enabled"], fields: { enabled: vBool } },
  "/api/config/raidmode": { required: ["enabled"], fields: { enabled: vBool } },
  "/api/config/leveling": {
    fields: {
      channel_id: vSnowflakeOrNull, enabled: vBool, cooldown: vInt(0, 3600)
    }
  },
  "/api/plans": {
    required: ["key"],
    fields: {
      key: (v) => (typeof v === "string" && /^[A-Za-z0-9_-]{1,48}$/.test(v) ? v : INVALID),
      title: vStr(256), description: vStr(4000),
      price: (v) => {
        // Price tampering / negative price: numbers must be >= 0 and
        // strings must be a plain non-negative amount ("Free" ok).
        if (typeof v === "number") {
          return isFinite(v) && v >= 0 && v <= 1e9 ? v : INVALID;
        }
        if (typeof v === "string" && v.length <= 64) {
          const t = v.trim();
          if (/^free$/i.test(t)) return t;
          if (/^[\u20B9$\u20AC\u00A3]?\s?\d[\d,]*(\.\d{1,2})?(\s*\/\s*(month|mo|year|yr))?$/i.test(t)) return t;
        }
        return INVALID;
      }
    }
  },
  "/api/announce": {
    fields: {
      channel: (v) => (["announcements", "updates"].includes(v) ? v : vSnowflake(v)),
      title: vStr(256), message: vStr(4000)
    }
  },
  "/api/setup": { fields: {} },
  "/api/panel": {
    required: ["channel_id"],
    fields: {
      channel_id: vSnowflake, title: vStr(256), description: vStr(4000)
    }
  },
  "/api/commands/toggle": {
    required: ["name", "enabled"],
    fields: {
      name: (v) => (typeof v === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(v) ? v : INVALID),
      enabled: vBool
    }
  },
  "/api/features": {
    required: ["key", "enabled"],
    fields: {
      key: (v) => (typeof v === "string" && /^[A-Za-z0-9_]{1,48}$/.test(v) ? v : INVALID),
      enabled: vBool
    }
  },
  "/api/tickets/action": {
    required: ["channel_id", "action"],
    fields: {
      channel_id: vSnowflake, action: vEnum(["claim", "close"])
    }
  },
  "/api/moderation/action": {
    required: ["action", "user_id"],
    fields: {
      action: vEnum(["ban", "kick", "timeout", "unban"]),
      user_id: vSnowflake,
      reason: vStr(512),
      duration: vInt(1, 40320)
    }
  },
  "/api/embed/send": {
    required: ["channel_id"],
    fields: {
      channel_id: vSnowflake, title: vStr(256), description: vStr(4096),
      color: (v) => {
        if (typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v)) return v;
        if (Number.isInteger(v) && v >= 0 && v <= 0xffffff) return v;
        return INVALID;
      },
      footer: vStr(2048), image: vHttpsUrl(2048),
      thumbnail: vHttpsUrl(2048), fields: vEmbedFields
    }
  },
  "/api/welcome/test": { fields: {} },
  // Strict forward-only lifecycle open -> acknowledged -> contained ->
  // closed. The bot is the authority on the current state (409 on a
  // skipped/backward step, 403/404 as applicable); the proxy only
  // allowlists the shape and injects guild_id/_actor_id from the
  // query + session below, so a client-sent actor is never trusted.
  "/api/security/incidents/transition": {
    required: ["incident_id", "status"],
    fields: {
      incident_id: vIncidentId,
      status: vEnum(["acknowledged", "contained", "closed"])
    }
  },
  "/api/music/control": {
    required: ["action"],
    fields: {
      action: vEnum(["play", "pause", "resume", "skip", "stop", "shuffle",
        "clear", "leave", "remove", "volume", "loop"]),
      query: vStr(500), index: vInt(0, 10000), value: vInt(0, 100),
      mode: vEnum(["off", "track", "queue"])
      // actor_id from the browser is deliberately not forwarded; the bot
      // gets _actor_id from the session below.
    }
  },
  "/api/serverpage": {
    required: ["action"],
    fields: {
      action: vEnum(["description", "seturl", "draft", "clearurl"]),
      description: vStr(4000), page_url: vHttpsUrl(2048),
      category: vStr(64), traits: vStr(500), about: vStr(2000),
      reasons_to_join: vStr(2000), social_links: vStr(2000)
    }
  },
  "/api/console/panic": {
    fields: { enabled: vBool, action: vEnum(["lockdown", "release"]) }
  },
  "/api/console/antibetray": {
    fields: {
      enabled: vBool, threshold: vInt(1, 100),
      window_seconds: vInt(5, 86400),
      action: vEnum(["alert_only", "warn", "remove_roles", "kick", "ban"]),
      alert_channel_id: vSnowflakeOrNull,
      trusted_user_ids: vSnowflakeArray(100)
    }
  },
  "/api/console/imageblock": {
    fields: {
      enabled: vBool,
      action: vEnum(["delete", "alert_only", "warn", "timeout", "kick", "ban"]),
      alert_channel_id: vSnowflakeOrNull,
      blocked_hashes: vStrArray(500, 128),
      blocked_names: vStrArray(500, 255),
      blocked_urls: vStrArray(500, 2048),
      allowlisted_channel_ids: vSnowflakeArray(100)
    }
  },
  "/api/console/warden": {
    fields: {
      enabled: vBool, action: vEnum(["grant", "revoke"]),
      user_id: vSnowflake,
      capability: vEnum(["ban", "kick", "timeout", "mute", "warn"]),
      rate_per_hour: vInt(1, 100),
      grant_id: (v) => {
        const s = String(v === null || v === undefined ? "" : v);
        return /^[A-Za-z0-9_-]{1,64}$/.test(s) ? s : INVALID;
      }
    }
  },
  "/api/console/containers": {
    fields: {
      action: vEnum(["save", "send", "save_template", "apply_template",
        "delete_template"]),
      name: vStr(100), spec: vStr(4000), channel_id: vSnowflake,
      container: vContainer
    }
  },
  "/api/console/voicehubs": {
    fields: {
      enabled: vBool, lobby_channel_id: vSnowflakeOrNull,
      category_id: vSnowflakeOrNull, name_template: vStr(100),
      default_user_limit: vInt(0, 99)
    }
  },
  "/api/console/serverlog": {
    fields: {
      enabled: vBool, channel_id: vSnowflakeOrNull,
      events: vBoolMap(/^[a-z_]{1,48}$/, 32)
    }
  },
  "/api/console/backups": {
    fields: {
      enabled: vBool, schedule: vEnum(["manual", "daily", "weekly"]),
      retention: vInt(1, 90), include_roles: vBool,
      include_channels: vBool, action: vEnum(["create"])
    }
  }
};

// Extra query parameters a GET endpoint may carry, validated here and
// forwarded to the bot alongside guild_id + session _actor_id. Any
// other parameter (or a duplicate) is a 400; identity parameters from
// the browser are never accepted. `required` params must be present.
const GET_PARAMS = {
  "/api/security/incidents": {
    required: [],
    fields: {
      status: (v) => (["open", "acknowledged", "contained", "closed"]
        .includes(v) ? v : INVALID),
      page: (v) => (/^\d{1,5}$/.test(v) && Number(v) >= 1 &&
        Number(v) <= 10000 ? String(Number(v)) : INVALID),
      per_page: (v) => (/^\d{1,3}$/.test(v) && Number(v) >= 1 &&
        Number(v) <= 100 ? String(Number(v)) : INVALID),
      incident_id: (v) => (/^[A-Za-z0-9_-]{1,64}$/.test(v) ? v : INVALID)
    }
  },
  "/api/profile": {
    required: ["user_id"],
    fields: { user_id: (v) => (lib.isSnowflake(v) ? v : INVALID) }
  }
};

// Returns cleaned extra params for a GET, or null when a required
// param is missing or a present param is invalid.
function validateGetParams(path, url) {
  const spec = GET_PARAMS[path];
  const out = {};
  if (!spec) return out;
  for (const [key, check] of Object.entries(spec.fields)) {
    const raw = url.searchParams.get(key);
    if (raw === null) continue;
    const cleaned = check(raw);
    if (cleaned === INVALID) return null;
    out[key] = cleaned;
  }
  for (const key of spec.required) {
    if (out[key] === undefined) return null;
  }
  return out;
}

// Identity keys a browser may never set: they are discarded and
// replaced from the query + session (older cached clients still send
// actor_id on music control). Every OTHER unknown key is a strict
// schema violation and rejects the whole request — silently dropping
// typos would let a client believe a setting saved when it never
// reached the bot.
const IDENTITY_KEYS = new Set(["guild_id", "_actor_id", "actor_id"]);

// Returns the cleaned body, or null when a required field is missing,
// any present field is invalid, or an unknown key is present.
function validateBody(path, body) {
  const schema = SCHEMAS[path];
  if (!schema) return null;
  for (const key of Object.keys(body)) {
    if (!IDENTITY_KEYS.has(key) &&
        !Object.prototype.hasOwnProperty.call(schema.fields, key)) {
      return null;
    }
  }
  const out = {};
  for (const [key, check] of Object.entries(schema.fields)) {
    if (body[key] === undefined) continue;
    const cleaned = check(body[key]);
    if (cleaned === INVALID) return null;
    out[key] = cleaned;
  }
  for (const key of schema.required || []) {
    if (out[key] === undefined) return null;
  }
  // Cross-field rules the bot would otherwise 500 on.
  if (path === "/api/moderation/action" &&
      out.action === "timeout" && out.duration === undefined) return null;
  if (path === "/api/music/control" &&
      out.action === "play" && !(out.query || "").trim()) return null;
  if (path === "/api/announce" &&
      !(out.title || "").trim() && !(out.message || "").trim()) return null;
  if (path === "/api/config/autorole") {
    const hasSet = out.role_ids !== undefined;
    const hasAction = out.action !== undefined;
    // Exactly one form: a full set (possibly empty = clear), or
    // action + role_id together. Anything else is ambiguous and the
    // bot would silently clear the set, so reject it here.
    if (hasSet === hasAction) return null;
    if (hasAction && out.role_id === undefined) return null;
    if (hasSet && out.role_id !== undefined) return null;
    if (hasSet && new Set(out.role_ids).size !== out.role_ids.length) {
      out.role_ids = [...new Set(out.role_ids)];
    }
  }
  return out;
}

// Bot-owner check, fail closed: BOT_OWNER_ID env wins; otherwise only
// the owner of the guild the bot itself flags is_home. Never an
// arbitrary guild. Result cached briefly per user so /api/auth/me does
// not hit the bot on every page load.
const ownerCache = new Map(); // uid -> { exp, value }
async function isBotOwner(session) {
  const envOwner = process.env.BOT_OWNER_ID || "";
  if (envOwner) {
    return lib.isSnowflake(envOwner) &&
      String(session.uid) === String(envOwner);
  }
  const uid = String(session.uid);
  const hit = ownerCache.get(uid);
  if (hit && Date.now() < hit.exp) return hit.value;
  let value = false;
  try {
    const botRes = await lib.botFetch("/api/guilds");
    const rows = botRes.data && Array.isArray(botRes.data.guilds) ? botRes.data.guilds : [];
    const home = rows.find((g) => g && g.is_home);
    value = !!(home && home.owner_id && String(home.owner_id) === uid);
  } catch (e) { value = false; }
  ownerCache.set(uid, { exp: Date.now() + 60 * 1000, value });
  return value;
}

// In-flight dedupe for identical console GETs (same actor, guild and
// path): a module render + Security Center asking for the same section
// at once becomes one bot call. Results are never cached — only the
// in-flight promise is shared, so data is always fresh.
const getInflight = new Map();
function botGetDeduped(path, guildId, uid, extra) {
  const extraQs = Object.entries(extra || {})
    .map(([k, v]) => "&" + encodeURIComponent(k) + "=" +
      encodeURIComponent(v)).join("");
  const key = uid + "|" + guildId + "|" + path + extraQs;
  if (!getInflight.has(key)) {
    const promise = lib.botFetch(path + "?guild_id=" +
      encodeURIComponent(guildId) + "&_actor_id=" +
      encodeURIComponent(String(uid)) + extraQs);
    getInflight.set(key, promise);
    promise.catch(() => {}).then(() => {
      if (getInflight.get(key) === promise) getInflight.delete(key);
    });
  }
  return getInflight.get(key);
}

module.exports = async (req, res) => {
  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return lib.sendError(res, 405, "Method not allowed.");
  }
  if (!lib.guardRequestSize(req, res)) return;
  const session = await lib.requireSession(req, res);
  if (!session) return;
  if (req.method === "POST" &&
      (!lib.csrfOk(req) || !lib.jsonContentTypeOk(req))) {
    return lib.sendError(res, 403, "Request blocked: it did not come from this site.");
  }
  if (!await lib.rateLimitOk(req, "console-proxy", 300, 60 * 1000, session.uid)) {
    return lib.tooMany(res, req);
  }
  const { origin } = lib.requestOrigin(req);
  const url = new URL(req.url, origin);
  const path = url.searchParams.get("path") || "";
  const guildId = url.searchParams.get("guild_id") || "";
  const extraKeys = req.method === "GET" && GET_PARAMS[path]
    ? Object.keys(GET_PARAMS[path].fields) : [];
  if (!lib.onlyQueryParams(url, ["path", "guild_id"].concat(extraKeys))) {
    return lib.sendError(res, 400, "Unexpected query parameters.");
  }
  if (!allowedPath(req.method, path)) {
    return lib.sendError(res, 400, "That console endpoint is not available.");
  }
  if (!lib.isSnowflake(guildId)) {
    return lib.sendError(res, 400, "Choose a server first.");
  }
  let isAdmin;
  try { isAdmin = await lib.assertGuildAdmin(session, guildId); }
  catch (err) {
    return lib.sendError(res, err.status || 502, err.message,
      "guild admin check failed: " + err.message);
  }
  if (!isAdmin) {
    return lib.sendError(res, 403,
      "You need Administrator or Manage Server permission in that server.");
  }
  try {
    if (req.method === "GET") {
      const extra = validateGetParams(path, url);
      if (!extra) {
        return lib.sendError(res, 400,
          "Some parameters were invalid. Check the request and try again.");
      }
      const botRes = await botGetDeduped(path, guildId, session.uid, extra);
      return lib.proxyBotResponse(res, botRes);
    }
    const rawBody = await lib.readJsonBody(req);
    if (!rawBody) {
      return lib.sendError(res, 400, "Request body must be a valid JSON object.");
    }
    const body = validateBody(path, rawBody);
    if (!body) {
      return lib.sendError(res, 400,
        "Some fields were invalid. Check the form and try again.");
    }
    body.guild_id = guildId;
    body._actor_id = String(session.uid);
    const botRes = await lib.botFetch(path, { method: "POST", body });
    return lib.proxyBotResponse(res, botRes);
  } catch (err) {
    return lib.sendError(res, 502,
      "Could not reach the bot API. Please try again shortly.",
      "console proxy failed: " + err.message);
  }
};
module.exports.isBotOwner = isBotOwner;
module.exports.allowedPath = allowedPath;
module.exports.validateBody = validateBody;
module.exports.validateGetParams = validateGetParams;
