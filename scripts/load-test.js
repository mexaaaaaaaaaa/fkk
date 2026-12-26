// Load test for the dashboard's public, read-only surface.
// No dependencies (Node >=18 global fetch).
//
// Usage:
//   node scripts/load-test.js --url https://bot.petalnodes.cloud
//   node scripts/load-test.js --url http://localhost:3000 \
//     --path "/api/public?path=stats" --requests 200 --concurrency 10
//
// Safety rails, by design:
// - GET only, and only an allowlist of public paths (home page, the
//   two public proxy reads, static assets). Authenticated/console
//   endpoints can never be load-tested with this script.
// - Hard caps: 500 requests, concurrency 20. This is a smoke-level
//   check that caching/dedupe hold up, not a stress tool; for real
//   load testing use a staging deploy and a proper tool (k6 etc.).
// - Exits non-zero when errors occur or p95 exceeds --p95-ms.
"use strict";

const ALLOWED_PATHS = new Set([
  "/",
  "/api/public?path=stats",
  "/api/public?path=commands",
  "/style.css",
  "/app.js"
]);

function parseArgs(argv) {
  const out = { url: "", path: "/", requests: 100, concurrency: 10,
    p95Ms: 3000 };
  for (let i = 2; i < argv.length; i++) {
    const key = argv[i];
    const val = argv[i + 1];
    if (key === "--help" || key === "-h") out.help = true;
    else if (key === "--url") { out.url = val; i++; }
    else if (key === "--path") { out.path = val; i++; }
    else if (key === "--requests") { out.requests = Number(val); i++; }
    else if (key === "--concurrency") { out.concurrency = Number(val); i++; }
    else if (key === "--p95-ms") { out.p95Ms = Number(val); i++; }
    else throw new Error("Unknown argument: " + key);
  }
  return out;
}

function validate(opts) {
  if (!opts.url) throw new Error("--url is required (see --help)");
  const base = new URL(opts.url);
  if (base.protocol !== "https:" && base.protocol !== "http:") {
    throw new Error("--url must be http(s)");
  }
  if (!ALLOWED_PATHS.has(opts.path)) {
    throw new Error("--path must be one of: " +
      [...ALLOWED_PATHS].join(", "));
  }
  if (!Number.isInteger(opts.requests) ||
      opts.requests < 1 || opts.requests > 500) {
    throw new Error("--requests must be 1..500");
  }
  if (!Number.isInteger(opts.concurrency) ||
      opts.concurrency < 1 || opts.concurrency > 20) {
    throw new Error("--concurrency must be 1..20");
  }
  return base.origin + opts.path;
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1,
    Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

async function run(opts) {
  const target = validate(opts);
  const latencies = [];
  const statuses = {};
  let errors = 0;
  let next = 0;
  const started = Date.now();
  async function worker() {
    while (next < opts.requests) {
      next += 1;
      const t0 = Date.now();
      try {
        const res = await fetch(target, {
          method: "GET",
          headers: { "User-Agent": "petalnodes-load-test" },
          signal: AbortSignal.timeout(15000)
        });
        await res.arrayBuffer(); // drain so timing includes the body
        statuses[res.status] = (statuses[res.status] || 0) + 1;
        if (!res.ok) errors += 1;
      } catch (e) {
        errors += 1;
        statuses.network_error = (statuses.network_error || 0) + 1;
      }
      latencies.push(Date.now() - t0);
    }
  }
  await Promise.all(Array.from(
    { length: Math.min(opts.concurrency, opts.requests) }, worker));
  latencies.sort((a, b) => a - b);
  const report = {
    target,
    requests: opts.requests,
    concurrency: opts.concurrency,
    wall_ms: Date.now() - started,
    errors,
    statuses,
    p50_ms: percentile(latencies, 50),
    p95_ms: percentile(latencies, 95),
    p99_ms: percentile(latencies, 99),
    max_ms: latencies[latencies.length - 1] || 0
  };
  console.log(JSON.stringify(report, null, 2));
  if (errors > 0 || report.p95_ms > opts.p95Ms) process.exitCode = 1;
  return report;
}

if (require.main === module) {
  const opts = parseArgs(process.argv);
  if (opts.help) {
    console.log("Usage: node scripts/load-test.js --url <origin> " +
      "[--path /] [--requests 100] [--concurrency 10] [--p95-ms 3000]");
    console.log("Allowed paths: " + [...ALLOWED_PATHS].join(", "));
  } else {
    run(opts).catch((err) => {
      console.error("load-test: " + err.message);
      process.exitCode = 2;
    });
  }
}

module.exports = { parseArgs, validate, percentile, ALLOWED_PATHS };
