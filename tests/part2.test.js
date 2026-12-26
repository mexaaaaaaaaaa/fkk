// Part 2 prompts pass: CDN/lazy split, theme, toast+undo, form
// errors, feature flags, health, error tracking, request signing.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

test("code split: aesthetic layers lazy-loaded by app10, not static", () => {
  const index = read("index.html");
  assert.doesNotMatch(index, /<script src="app[6-9]\.js/);
  assert.match(index, /app10\.js\?v=20261226part3/);
  const app10 = read("app10.js");
  assert.match(app10, /LAZY = \["app6\.js", "app7\.js", "app8\.js", "app9\.js"\]/);
  assert.match(app10, /requestIdleCallback/);
});

test("dark default + light theme toggle, persisted, no emoji", () => {
  assert.match(read("index.html"), /id="themeToggle"/);
  assert.match(read("app10.js"), /pn_theme/);
  assert.match(read("style.css"), /\[data-theme="light"\]/);
  assert.doesNotMatch(read("app10.js"), /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
});

test("undo toast + inline form errors wired", () => {
  assert.match(read("app10.js"), /window\.PNUndo/);
  assert.match(read("app10.js"), /window\.PNFormError/);
  assert.match(read("app10.js"), /aria-invalid/);
  assert.match(read("app2.js"), /PNUndo\(/);
  assert.match(read("app3.js"), /PNFormError\(\$\("tpChannel"\)/);
  assert.match(read("app3.js"), /PNFormError\(\$\("modUser"\)/);
});

test("feature flags: env booleans, kill switch works", () => {
  process.env.FEATURE_UNDO = "0";
  delete require.cache[require.resolve("../api/_lib")];
  const lib = require("../api/_lib");
  const flags = lib.featureFlags();
  assert.strictEqual(flags.undo, false);
  assert.strictEqual(flags.theme_toggle, true);
  delete process.env.FEATURE_UNDO;
});

test("request signing: HMAC matches bot-side formula, unset = none", () => {
  const lib = require("../api/_lib");
  delete process.env.DASHBOARD_SIGNING_SECRET;
  assert.deepStrictEqual(lib.signBotRequest("POST", "/api/x", "{}"), {});
  process.env.DASHBOARD_SIGNING_SECRET = "test-secret-for-signing-only";
  const h = lib.signBotRequest("POST", "/api/features", '{"a":1}');
  const expect = crypto.createHmac("sha256", "test-secret-for-signing-only")
    .update(h["X-Petalnodes-Timestamp"] + '.POST./api/features.{"a":1}')
    .digest("hex");
  assert.strictEqual(h["X-Petalnodes-Signature"], expect);
  delete process.env.DASHBOARD_SIGNING_SECRET;
});

test("health + flags + error-report folded into public (12-fn cap)", () => {
  const pub = read("api/public.js");
  assert.match(pub, /handleHealth/);
  assert.match(pub, /botFetch\("\/api\/stats"\)/);
  assert.match(pub, /error-report/);
  assert.match(pub, /featureFlags\(\)/);
  const vc = JSON.parse(read("vercel.json"));
  const sources = vc.rewrites.map((r) => r.source);
  for (const s of ["/api/health", "/api/flags", "/api/error-report"]) {
    assert.ok(sources.includes(s), s + " rewrite");
  }
  assert.match(read("app10.js"), /sendBeacon/);
});
