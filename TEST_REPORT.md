# Test Report

Last run: 25 Dec 2026 (post-audit completion). No deploy was done;
live Discord/bot verification still needs staging.

- `node --check` on app.js, every api/*.js, api/auth/*.js and
  tests/*.js — pass.
- `npm test` — **37/37 pass, 0 skipped** (with jsdom available):
  - `tests/security.test.js` — 17/17: seal/tamper/weak-secret,
    unauthorized 401s, cross-guild IDOR, body guild/actor replace,
    CSRF, invalid input, members owner gate, public allowlist,
    error leakage, OAuth login/callback, logout revocation,
    session expiry/refresh rotation, rate limit 429, guilds
    bot-outage honesty, Security Center no-score.
  - `tests/post-audit.test.js` — 10/10: autorole set/clear/add-remove
    contract, ambiguous autorole bodies 400, cross-guild autorole
    403 + bot rejection surfaced, SESSION_SECRET weak/missing
    fail-closed (500 config error), production startup log without
    the secret value, PKCE challenge = S256(verifier) + state replay
    rejected, per-instance rate-limit fallback, shared KV rate
    limit (hashed keys), KV outage degradation, guild switching
    guild_id forwarding.
  - `tests/dom.test.js` — 10/10 (jsdom, mocked dashboard API):
    all 31 console modules render, Security Center real section
    data + unavailable states, autorole preselect/save/error/
    unreported states, guild switching, deep-link restore,
    API-failure retry, mobile layout CSS rules.
    Without jsdom installed, 9 of these skip and 1 (CSS) still runs;
    jsdom is a test-only tool, not a dashboard dependency. Run with
    `NODE_PATH=<dir-with-jsdom>/node_modules npm test`.
- Mobile visual check (headless Chromium, 390x844, stub API):
  Roles autorole picker and Security Center render in the
  charcoal/baby-pink theme with no horizontal overflow; long role
  names truncate; bottom nav does not cover content.
- Not tested live: real Discord OAuth, real bot API responses and
  role granting need the deployed staging environment. The shared
  KV rate limiter is tested against a mocked Redis REST endpoint;
  no KV store is provisioned yet, so production currently uses the
  per-instance fallback (see API_DOCUMENTATION.md).
