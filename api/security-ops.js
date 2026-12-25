// GET /api/security-ops?guild_id=<id>
// Security Operations Center data for one guild, aggregated server-side
// from the bot API's real records. Nothing here is invented:
//   incidents / permission changes / moderation  <- bot GET /api/logs
//     (mod_history rows the bot recorded for antinuke-restore,
//     antibetray, raidmode, panic, scam-filter, imageblock, automod,
//     extraowner-*, warden-*, ban/kick/timeout/...)
//   gateway health + latency + module states     <- bot GET /api/overview
//   backup + database status                     <- bot console/backups
//   panic / anti-betray / warden / image-block   <- bot console sections
//   music queue                                  <- bot GET /api/music/state
//   failed auth / rate-limit / permission denials on the DASHBOARD
//     <- this instance's in-memory security-event ring (see _lib).
// Tracked incidents (ack/contain/close lifecycle) and the bot API's
// own security-event counts come from the bot's
// GET /api/security/incidents, which the browser reads through the
// console proxy so a transition is always followed by fresh state;
// this aggregate carries the recorded history from /api/logs. A source that
// does not answer is marked unavailable; the rest still render.
//
// Auth: Discord session + Administrator/Manage Server in THAT guild,
// revalidated against Discord on every request (same as console-proxy).
// Recent dashboard-event detail is bot-owner only; guild admins see
// counts. Responses are no-store; a 10s per-guild server cache plus
// in-flight dedupe keep SOC reloads from hammering the bot.
"use strict";

const lib = require("./_lib");
const { isBotOwner } = require("./console-proxy");

const CACHE_TTL_MS = 10 * 1000;
const cache = new Map();    // guildId -> { exp, payload }
const inflight = new Map(); // guildId -> Promise<payload>

// mod_history action -> SOC category. Actions not listed stay in the
// raw recent list under "other" so nothing recorded is hidden.
function categorize(action) {
  const a = String(action || "").toLowerCase();
  if (a.startsWith("antinuke")) return "antinuke";
  if (a === "antibetray") return "antibetray";
  if (a === "raidmode" || a === "panic") return "raid_panic";
  if (a === "scam-filter" || a === "imageblock" || a === "automod") {
    return "content_filter";
  }
  if (a.startsWith("extraowner-") || a.startsWith("warden-") ||
      a.startsWith("warden:")) return "permission_change";
  if (["ban", "kick", "timeout", "mute", "warn", "tempban", "unban"]
      .includes(a)) return "moderation";
  return "other";
}
const INCIDENT_CATEGORIES = new Set(
  ["antinuke", "antibetray", "raid_panic", "content_filter"]);

function cleanId(v) {
  // An unsafe JS number has already lost precision — showing it would
  // display a wrong id, so it becomes null. Exact ids arrive as
  // strings via parseJsonPreservingIds in _lib.
  if (typeof v === "number" && !Number.isSafeInteger(v)) return null;
  const s = v === null || v === undefined ? "" : String(v);
  return /^\d{1,25}$/.test(s) && s !== "0" ? s : null;
}
function cleanText(v, max) {
  if (typeof v !== "string") return null;
  const s = v.replace(/\s+/g, " ").trim().slice(0, max || 200);
  return s || null;
}
function cleanEvent(row) {
  if (!row || typeof row !== "object") return null;
  const action = cleanText(row.action, 64);
  if (!action) return null;
  return {
    id: Number.isInteger(row.id) ? row.id : null,
    action,
    category: categorize(action),
    target_id: cleanId(row.user_id),
    target_name: cleanText(row.display_name || row.username, 80),
    actor_id: cleanId(row.moderator_id),
    actor_name: cleanText(row.moderator_name || row.moderator_username, 80),
    detail: cleanText(row.reason, 200),
    at: cleanText(row.created_at, 40)
  };
}

async function botSource(path, guildId, uid) {
  try {
    const res = await lib.botFetch(path + "?guild_id=" +
      encodeURIComponent(guildId) + "&_actor_id=" +
      encodeURIComponent(String(uid)));
    if (!res.ok || !res.data || typeof res.data !== "object" ||
        (!Array.isArray(res.data) && res.data.error)) {
      return { available: false, status: res.status, data: null };
    }
    return { available: true, status: res.status, data: res.data };
  } catch (err) {
    return { available: false, status: 0, data: null };
  }
}

async function buildPayload(guildId, uid) {
  const [logs, overview, backups, panic, antibetray, warden, imageblock,
    music] = await Promise.all([
    botSource("/api/logs", guildId, uid),
    botSource("/api/overview", guildId, uid),
    botSource("/api/console/backups", guildId, uid),
    botSource("/api/console/panic", guildId, uid),
    botSource("/api/console/antibetray", guildId, uid),
    botSource("/api/console/warden", guildId, uid),
    botSource("/api/console/imageblock", guildId, uid),
    botSource("/api/music/state", guildId, uid)
  ]);

  const sources = {
    logs: logs.available, overview: overview.available,
    backups: backups.available, panic: panic.available,
    antibetray: antibetray.available, warden: warden.available,
    imageblock: imageblock.available, music: music.available
  };

  // ---- events from the bot's recorded history
  let recordedIncidents = null;
  let permissionChanges = null;
  let recentEvents = null;
  let eventCounts = null;
  if (logs.available) {
    const history = Array.isArray(logs.data.history) ? logs.data.history : [];
    const events = history.map(cleanEvent).filter(Boolean);
    recentEvents = events.slice(0, 30);
    recordedIncidents = events
      .filter((e) => INCIDENT_CATEGORIES.has(e.category)).slice(0, 30);
    permissionChanges = events
      .filter((e) => e.category === "permission_change").slice(0, 30);
    eventCounts = {};
    for (const e of events) {
      eventCounts[e.category] = (eventCounts[e.category] || 0) + 1;
    }
  }

  // ---- gateway / bot health (overview is the bot's own report)
  let gateway = null;
  let modules = null;
  if (overview.available) {
    const d = overview.data;
    gateway = {
      online: typeof d.online === "boolean" ? d.online : null,
      latency_ms: Number.isFinite(d.latency_ms) ? d.latency_ms : null,
      uptime_seconds: Number.isFinite(d.uptime_seconds)
        ? d.uptime_seconds : null,
      open_mod_cases: Number.isFinite(d.open_mod_cases)
        ? d.open_mod_cases : null,
      open_tickets: Number.isFinite(d.open_tickets) ? d.open_tickets : null
    };
    if (Array.isArray(d.features)) {
      modules = d.features.slice(0, 64).map((f) => ({
        key: cleanText(f && f.key, 48),
        name: cleanText(f && f.name, 80),
        enabled: f && typeof f.enabled === "boolean" ? f.enabled : null
      })).filter((m) => m.key || m.name);
    }
  }

  // ---- backup + database status
  let backup = null;
  if (backups.available) {
    const live = backups.data.live && typeof backups.data.live === "object"
      ? backups.data.live : {};
    const cfg = backups.data.config && typeof backups.data.config === "object"
      ? backups.data.config : {};
    const db = live.database && typeof live.database === "object"
      ? live.database : {};
    const sb = live.server_backup && typeof live.server_backup === "object"
      ? live.server_backup : {};
    const last = cfg.last_backup && typeof cfg.last_backup === "object"
      ? cfg.last_backup : null;
    backup = {
      snapshot_exists: typeof live.console_snapshot_exists === "boolean"
        ? live.console_snapshot_exists : null,
      snapshot_size_bytes: Number.isFinite(live.console_snapshot_size_bytes)
        ? live.console_snapshot_size_bytes : null,
      last_snapshot_at: last ? cleanText(last.at, 40) : null,
      server_backup_exists: typeof sb.exists === "boolean" ? sb.exists : null,
      server_backup_matches_guild: typeof sb.matches_this_guild === "boolean"
        ? sb.matches_this_guild : null,
      database_exists: typeof db.exists === "boolean" ? db.exists : null,
      database_size_bytes: Number.isFinite(db.size_bytes)
        ? db.size_bytes : null,
      database_modified_at: cleanText(db.modified_at, 40),
      schedule: cleanText(cfg.schedule, 16),
      enforcement: cleanText(backups.data.enforcement, 32)
    };
  }

  // ---- protection section states (real config + live where reported)
  function sectionState(src, pick) {
    if (!src.available) return null;
    const cfg = src.data.config && typeof src.data.config === "object"
      ? src.data.config : {};
    const live = src.data.live && typeof src.data.live === "object"
      ? src.data.live : {};
    return Object.assign({
      enabled: typeof cfg.enabled === "boolean" ? cfg.enabled : null,
      enforcement: cleanText(src.data.enforcement, 32)
    }, pick(cfg, live));
  }
  const protection = {
    panic: sectionState(panic, (cfg, live) => ({
      panic_on: typeof live.panic_on === "boolean" ? live.panic_on : null,
      raidmode_enabled: typeof live.raidmode_enabled === "boolean"
        ? live.raidmode_enabled : null,
      antiraid_lockdown: typeof live.antiraid_lockdown === "boolean"
        ? live.antiraid_lockdown : null,
      verification_level: cleanText(live.verification_level, 32),
      missing_permissions: Array.isArray(live.missing_permissions)
        ? live.missing_permissions.slice(0, 8)
            .map((p) => cleanText(p, 48)).filter(Boolean)
        : null
    })),
    antibetray: sectionState(antibetray, (cfg) => ({
      action: cleanText(cfg.action, 32),
      threshold: Number.isFinite(cfg.threshold) ? cfg.threshold : null,
      window_seconds: Number.isFinite(cfg.window_seconds)
        ? cfg.window_seconds : null
    })),
    warden: sectionState(warden, (cfg, live) => ({
      active_grants: Array.isArray(live.grants) ? live.grants.length : null,
      audit_entries: Array.isArray(live.audit) ? live.audit.length : null
    })),
    imageblock: sectionState(imageblock, (cfg, live) => ({
      action: cleanText(cfg.action, 32),
      recent_blocked: Array.isArray(live.recent_blocked)
        ? live.recent_blocked.length : null
    }))
  };

  // ---- music queue (the only queue the bot reports)
  let queue = null;
  if (music.available) {
    const d = music.data;
    queue = {
      playing: typeof d.playing === "boolean" ? d.playing : null,
      length: Array.isArray(d.queue) ? d.queue.length : null
    };
  }

  return {
    guild_id: guildId,
    generated_at: new Date().toISOString(),
    sources,
    recorded_incidents: recordedIncidents,
    permission_changes: permissionChanges,
    recent_events: recentEvents,
    event_counts: eventCounts,
    // Tracked incidents live in the bot's incident store, read via
    // GET /api/security/incidents through the console proxy (fresh
    // after every transition). recorded_incidents above is the raw
    // history classified from /api/logs.
    incident_tracking: {
      supported: true,
      note: "Tracked incidents are loaded from the bot incident " +
        "store; recorded history below is classified from bot logs."
    },
    gateway,
    modules,
    backup,
    protection,
    queue,
    queue_note: "Music queue is the only queue the bot reports; " +
      "there is no job-queue health endpoint.",
    bot_auth_events: {
      reported: true,
      note: "Bot API security counts are shown with the tracked " +
        "incidents above. Dashboard-side events are below."
    }
  };
}

module.exports = async (req, res) => {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return lib.sendError(res, 405, "Method not allowed.");
  }
  if (!lib.guardRequestSize(req, res)) return;
  const session = await lib.requireSession(req, res);
  if (!session) return;
  if (!await lib.rateLimitOk(req, "security-ops", 60, 60 * 1000, session.uid)) {
    return lib.tooMany(res, req);
  }
  const { origin } = lib.requestOrigin(req);
  const url = new URL(req.url, origin);
  if (!lib.onlyQueryParams(url, ["guild_id"])) {
    return lib.sendError(res, 400, "Unexpected query parameters.");
  }
  const guildId = url.searchParams.get("guild_id") || "";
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

  // Admin check above runs before any cached payload is served. The
  // cache key includes owner-ness because bot section reads may answer
  // differently for the owner than for a plain admin.
  const owner = await isBotOwner(session).catch(() => false);
  const cacheKey = guildId + "|" + (owner ? "owner" : "admin");
  let payload;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() < hit.exp) {
    payload = hit.payload;
  } else {
    if (!inflight.has(cacheKey)) {
      const promise = buildPayload(guildId, session.uid).then((built) => {
        cache.set(cacheKey, { exp: Date.now() + CACHE_TTL_MS, payload: built });
        if (cache.size > 500) {
          const now = Date.now();
          for (const [k, v] of cache) if (now >= v.exp) cache.delete(k);
        }
        return built;
      });
      inflight.set(cacheKey, promise);
      promise.catch(() => {}).then(() => {
        if (inflight.get(cacheKey) === promise) inflight.delete(cacheKey);
      });
    }
    try {
      payload = await inflight.get(cacheKey);
    } catch (err) {
      return lib.sendError(res, 502,
        "Could not load security operations data. Please try again shortly.",
        "security-ops build failed: " + err.message);
    }
  }

  const out = Object.assign({}, payload, {
    dashboard_events: lib.securityEventSnapshot(owner),
    rate_limit_backend: lib.rateLimitBackend()
  });
  return lib.sendJson(res, 200, lib.stripSensitive(out, 0));
};
module.exports.categorize = categorize;
module.exports.cleanEvent = cleanEvent;
