// Part 3 prompts pass: browser caching, render cap, duplicate
// prevention, retry/backoff, button feedback, contrast token,
// keyboard trap, scroll restore, error boundary, backpressure,
// parallel guilds, load-test script guards.
"use strict";

const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const APP = ["app.js", "app2.js", "app3.js", "app4.js", "app5.js"]
  .map(read).join("\n");
const CSS = read("style.css");
const INDEX = read("index.html");
const VERCEL = JSON.parse(read("vercel.json"));

test("browser caching: versioned assets cached, HTML revalidates", () => {
  const asset = VERCEL.headers.find((h) => h.source.includes("app.js"));
  const cache = asset.headers.find((h) => h.key === "Cache-Control");
  assert.match(cache.value, /max-age=86400/);
  assert.match(cache.value, /stale-while-revalidate/);
  const root = VERCEL.headers.find((h) => h.source === "/");
  assert.match(root.headers[0].value, /no-cache/);
  // Cache is only safe because asset URLs carry a version query.
  assert.match(INDEX, /app\.js\?v=[^"]+/);
  assert.match(INDEX, /style\.css\?v=[^"]+/);
});

test("CSP keeps upgrade-insecure-requests; no emoji in website copy", () => {
  const all = VERCEL.headers.find((h) => h.source === "/(.*)");
  const csp = all.headers.find((h) => h.key === "Content-Security-Policy");
  assert.match(csp.value, /upgrade-insecure-requests/);
  assert.match(csp.value, /default-src 'self'/);
  assert.doesNotMatch(INDEX, /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
});

test("long lists are render-capped with an honest count note", () => {
  assert.match(APP, /MAX_TABLE_ROWS = 200/);
  assert.match(APP, /Showing first/);
});

test("duplicate POSTs share one in-flight request; GETs retry w/ backoff", () => {
  assert.match(APP, /apiPostInflight\[dedupeKey\]/);
  assert.match(APP, /400 \* Math\.pow\(2, n\)/);
  assert.match(APP, /Retry-After/);
  // POST path must not contain a retry loop.
  const post = APP.slice(APP.indexOf("function apiPost"),
    APP.indexOf("function postToast"));
  assert.doesNotMatch(post, /attempt\(/);
});

test("button click feedback: busy state + retry button disables", () => {
  assert.match(APP, /aria-busy/);
  assert.match(APP, /Retrying\.\.\./);
  assert.match(CSS, /button\[aria-busy="true"\]/);
});

test("contrast: placeholder token passes on surface, tokens exist", () => {
  assert.match(CSS, /--placeholder:#b3a7ae/);
  assert.match(CSS, /--bg:#0f0f10/);
  assert.match(CSS, /prefers-reduced-motion:reduce/);
  assert.match(CSS, /:focus-visible/);
});

test("keyboard trap, scroll restore and error boundary are wired", () => {
  assert.match(APP, /e\.key !== "Tab"/);
  assert.match(APP, /pn_scroll:/);
  assert.match(APP, /scrollRestoration = "manual"/);
  assert.match(APP, /unhandledrejection/);
  assert.match(APP, /pn-error-boundary/);
  assert.match(APP, /aria-current/);
});

test("guilds endpoint fetches Discord + bot in parallel", () => {
  assert.match(read("api/guilds.js"), /Promise\.allSettled/);
});

test("load-test script only allows public GET paths, capped", () => {
  const lt = require("../scripts/load-test");
  assert.throws(() => lt.validate(
    { url: "https://example.com", path: "/api/guilds",
      requests: 10, concurrency: 2 }), /must be one of/);
  assert.throws(() => lt.validate(
    { url: "https://example.com", path: "/",
      requests: 501, concurrency: 2 }), /1\.\.500/);
  assert.throws(() => lt.validate(
    { url: "https://example.com", path: "/",
      requests: 10, concurrency: 21 }), /1\.\.20/);
  assert.strictEqual(lt.validate(
    { url: "https://example.com/", path: "/api/public?path=stats",
      requests: 10, concurrency: 2 }),
    "https://example.com/api/public?path=stats");
  assert.strictEqual(lt.percentile([10, 20, 30, 40], 50), 20);
});

// --- botFetch retry/backpressure against a stubbed fetch -----------
const lib = require("../api/_lib");
const realFetch = global.fetch;
function jsonRes(status, obj) {
  return { ok: status >= 200 && status < 300, status,
    text: async () => JSON.stringify(obj),
    json: async () => obj };
}

test("botFetch GET retries a transient 503 once, POST never retries", async () => {
  let calls = 0;
  global.fetch = async () => {
    calls += 1;
    return calls === 1 ? jsonRes(503, { error: "busy" })
      : jsonRes(200, { ok: true });
  };
  try {
    const res = await lib.botFetch("/api/overview");
    assert.strictEqual(res.ok, true);
    assert.strictEqual(calls, 2);
    calls = 0;
    global.fetch = async () => { calls += 1; return jsonRes(503, {}); };
    const post = await lib.botFetch("/api/announce",
      { method: "POST", body: {} });
    assert.strictEqual(post.status, 503);
    assert.strictEqual(calls, 1, "POST must not be replayed");
  } finally { global.fetch = realFetch; }
});

test("botFetch backpressure fails fast past the concurrency cap", async () => {
  let release;
  const gate = new Promise((r) => { release = r; });
  global.fetch = async () => { await gate; return jsonRes(200, {}); };
  try {
    const pending = [];
    for (let i = 0; i < lib.MAX_BOT_INFLIGHT; i++) {
      pending.push(lib.botFetch("/api/overview"));
    }
    await assert.rejects(lib.botFetch("/api/overview"),
      (err) => err.status === 503);
    release();
    await Promise.all(pending);
    assert.strictEqual(lib.botInflightCount(), 0);
  } finally { global.fetch = realFetch; }
});
