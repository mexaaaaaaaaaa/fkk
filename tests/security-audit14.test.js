// Security 14-point audit (2026-12-26). Each point: PASS with evidence
// or N/A because the feature does not exist. No "hacker-proof" claim.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const APP = ["app.js","app2.js","app3.js","app4.js","app5.js","app6.js","app10.js"]
  .map(read).join("\n");
const API = fs.readdirSync(path.join(ROOT, "api"))
  .filter((f) => f.endsWith(".js")).map((f) => read("api/" + f)).join("\n");

test("1 XSS username: esc() escapes all five chars, names rendered via esc", () => {
  assert.match(read("app.js"), /replace\(\/&\/g, "&amp;"\)/);
  assert.match(read("app.js"), /&lt;.*&gt;.*&quot;.*&#39;/s);
  assert.match(APP, /esc\(f\.name/);
  assert.doesNotMatch(APP, /innerHTML\s*=\s*[^;]*\+\s*(user|member|guild)\.name\s*\+/);
});

test("2 IDOR: every console call re-checks guild admin server-side", () => {
  assert.match(read("api/console-proxy.js"), /assertGuildAdmin\(session, guildId\)/);
  assert.match(read("api/_lib.js"), /async function assertGuildAdmin/);
  assert.match(read("api/console-proxy.js"), /IDENTITY_KEYS/);
});

test("3 /admin open: no admin route exists; console needs session+admin", () => {
  assert.doesNotMatch(read("index.html"), /href="#admin|href="\/admin/);
  assert.doesNotMatch(API, /"\/admin"|'\/admin'/);
  assert.match(read("api/console-proxy.js"), /requireSession/);
});

test("4 API key browser leak: no secret names/values in client code", () => {
  assert.doesNotMatch(APP + read("index.html"),
    /DASHBOARD_TOKEN|SESSION_SECRET|DISCORD_CLIENT_SECRET|sk-[A-Za-z0-9]{20}/);
  assert.match(read("api/_lib.js"), /X-Dashboard-Token.*process\.env\.DASHBOARD_TOKEN/s);
});

test("5 prompt injection: N/A - no AI chatbot/LLM endpoint in dashboard", () => {
  assert.doesNotMatch(API, /openai|chat\/completions|anthropic/i);
});

test("6 mass assignment role=admin: strict body allowlist rejects unknowns", () => {
  const proxy = read("api/console-proxy.js");
  assert.match(proxy, /hasOwnProperty\.call\(schema\.fields, key\)/);
  assert.doesNotMatch(proxy, /fields:\s*\{[^}]*\brole\s*:/);
});

test("7 price tampering + 10 negative quantity: price >= 0, ints bounded", () => {
  const proxy = read("api/console-proxy.js");
  assert.match(proxy, /v >= 0 && v <= 1e9/);
  assert.doesNotMatch(proxy, /Math\.abs\(v\)/);
  assert.match(proxy, /duration: vInt\(1, 40320\)/);
  assert.match(proxy, /value: vInt\(0, 100\)/);
});

test("8 fake payment webhook + 9 coupon replay: N/A, no payment/coupon", () => {
  assert.doesNotMatch(API, /stripe|razorpay|coupon|checkout/i);
  // Dashboard->bot writes do carry optional HMAC signatures (Part 2).
  assert.match(read("api/_lib.js"), /X-Petalnodes-Signature/);
});

test("11 login brute force: Discord OAuth only + rate limits on auth", () => {
  for (const f of ["api/auth/login.js", "api/auth/callback.js"]) {
    assert.match(read(f), /rateLimitOk\(req, "auth-/);
  }
  assert.doesNotMatch(API, /req\.body\.password|body\.password|type="password"/i);
});

test("12 SQL injection: dashboard has no SQL; bot side tested separately", () => {
  assert.doesNotMatch(API, /SELECT .*FROM|INSERT INTO/i);
});

test("13 .env in git / secrets scan: gitignore + no secret patterns", () => {
  assert.match(read(".gitignore"), /^\.env$/m);
  const all = APP + API + read("index.html") + read("vercel.json");
  assert.doesNotMatch(all,
    /ghp_[A-Za-z0-9]{20}|AKIA[0-9A-Z]{16}|-----BEGIN (RSA |EC )?PRIVATE KEY/);
});

test("14 malicious upload jpg.php: no dashboard upload; bot validates magic", () => {
  assert.doesNotMatch(read("index.html"), /type="file"/);
  assert.doesNotMatch(API, /multipart\/form-data/);
});
