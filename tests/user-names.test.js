// Dashboard user-name rendering tests: table cells for user-id fields
// show the real display name (+ @username + avatar), never the raw
// Discord ID; unknown users read "Unknown user"; enrichment helper
// columns stay hidden. Extracts the real helpers from app.js/app2.js
// and runs them with the real esc/isObj/cellText/fmtDate.
// Run: node --test tests/user-names.test.js
"use strict";

const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const APP1 = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
const APP2 = fs.readFileSync(path.join(ROOT, "app2.js"), "utf8");

function slice(src, startMarker, endMarker) {
  const a = src.indexOf(startMarker);
  const b = src.indexOf(endMarker, a);
  assert.ok(a !== -1 && b !== -1, "markers found: " + startMarker);
  return src.slice(a, b);
}

const code = [
  slice(APP1, "  function esc(v) {", "  function show(el, on) {"),
  slice(APP1, "  var USER_ID_FIELDS = {", "  function numericCards("),
  slice(APP2, "  function safeAvatarUrl(url) {",
        "  function infoCardHTML("),
  slice(APP2, "  function userLabel(row) {",
        "  // True rank position:")
].join("\n");

const api = new Function(
  code + "\nreturn { tableHTML, userLabel, userCellHTML };")();

const UID = "1256542442144923661";
const MOD = "987654321098765432";

test("moderation case row shows names, not IDs", () => {
  const html = api.tableHTML([{
    id: 7, guild_id: "1345298665878847518", user_id: UID,
    username: "jagmohan", display_name: "Jagmohan Ji",
    avatar_url: "https://cdn.discordapp.com/avatars/" + UID + "/x.png",
    moderator_id: MOD, moderator_name: "Mod Bhai",
    moderator_username: "modbhai", moderator_avatar_url: null,
    action: "ban", reason: "spam", created_at: "2026-12-25T00:00:00Z",
    status: "open"
  }]);
  assert.ok(html.includes("Jagmohan Ji"), "display name shown");
  assert.ok(html.includes("@jagmohan"), "username shown");
  assert.ok(html.includes("Mod Bhai"), "moderator name shown");
  assert.ok(html.includes("cdn.discordapp.com"), "avatar shown");
  // Avatar CDN URLs contain the id in the path; that is not display.
  const visible = html.replace(/src="[^"]*"/g, "");
  assert.ok(!visible.includes(UID), "raw user id hidden");
  assert.ok(!visible.includes(MOD), "raw moderator id hidden");
  assert.ok(!visible.includes("1345298665878847518"), "guild id hidden");
  assert.ok(!html.includes("display name"), "enrichment columns hidden");
  assert.ok(html.includes("<th>User</th>"), "User header");
  assert.ok(html.includes("<th>Moderator</th>"), "Moderator header");
});

test("ticket row shows owner, claimer and channel name", () => {
  const html = api.tableHTML([{
    id: 3, channel_id: "700000000000000001", channel_name: "#ticket-3",
    user_id: UID, username: "jagmohan", display_name: "Jagmohan Ji",
    avatar_url: null, type: "support", status: "open",
    claimed_by: MOD, claimed_by_name: "Mod Bhai",
    claimed_by_username: "modbhai", claimed_by_avatar_url: null,
    closed_by: null, closed_by_name: null
  }]);
  assert.ok(html.includes("Jagmohan Ji"));
  assert.ok(html.includes("Mod Bhai"));
  assert.ok(html.includes("#ticket-3"), "channel name shown");
  assert.ok(!html.includes("700000000000000001"), "channel id hidden");
  assert.ok(!html.includes(UID) && !html.includes(MOD));
});

test("unknown user reads Unknown user, never the snowflake", () => {
  const html = api.tableHTML([{
    user_id: UID, username: null, display_name: null, avatar_url: null,
    xp: 100, level: 2
  }]);
  assert.ok(html.includes("Unknown user"));
  assert.ok(!html.includes(UID));
  assert.strictEqual(api.userLabel({ user_id: UID }), "Unknown user");
  assert.strictEqual(
    api.userLabel({ user_id: UID, display_name: "Jagmohan Ji" }),
    "Jagmohan Ji");
});

test("join row shows member and inviter names", () => {
  const html = api.tableHTML([{
    member_id: UID, member_name: "Jagmohan Ji",
    member_username: "jagmohan", member_avatar_url: null,
    inviter_id: MOD, inviter_name: "Mod Bhai",
    inviter_username: "modbhai", inviter_avatar_url: null,
    code: "abc", joined_at: "2026-12-25T00:00:00Z"
  }]);
  assert.ok(html.includes("Jagmohan Ji") && html.includes("Mod Bhai"));
  assert.ok(html.includes("<th>Member</th>"));
  assert.ok(html.includes("<th>Invited by</th>"));
  assert.ok(!html.includes(UID) && !html.includes(MOD));
});

test("level role row shows role name, not role id", () => {
  const html = api.tableHTML([{
    level: 5, role_id: "600000000000000001", role_name: "Level 5"
  }]);
  assert.ok(html.includes("Level 5"));
  assert.ok(!html.includes("600000000000000001"));
});
