# Security 14-point audit — 2026-12-26 (bot + dashboard)

No system is "hacker-proof"; this is a point-in-time audit of the 14
named checks, with tests in tests/security-audit14.test.js (dashboard)
and test_security_audit14.py (bot). N/A = feature does not exist.

| # | Check | Result |
|---|-------|--------|
| 1 | XSS via username | PASS — esc() on all rendered names; app6 href now escaped too |
| 2 | IDOR | PASS — assertGuildAdmin re-checked server-side per request; body guild/actor discarded |
| 3 | /admin open | PASS — no /admin route; console needs Discord session + guild admin |
| 4 | API key in browser | PASS — tokens server-side env only; none in client code |
| 5 | Prompt injection | N/A — no AI chatbot/LLM endpoint |
| 6 | Mass assignment role=admin | PASS — strict per-endpoint body allowlist, unknown keys 400 |
| 7 | Price tampering | FIXED — negative/junk plan price now rejected dashboard + bot |
| 8 | Fake payment webhook | N/A payment; dashboard->bot HMAC signatures added (enforce by setting DASHBOARD_SIGNING_SECRET both sides) |
| 9 | Coupon replay | N/A — no coupons |
| 10 | Negative quantity | PASS — bounded int validators; economy pay amount > 0 |
| 11 | Login brute force | PASS — Discord OAuth only (no passwords) + auth rate limits |
| 12 | SQL injection | PASS — parameterized queries; f-string SQL only internal identifiers |
| 13 | .env in git / secrets | PASS — .env 404 in repo, .gitignore added, secret-pattern scan clean |
| 14 | Malicious upload jpg.php | PASS — no dashboard upload; bot magic-byte + extension + size validation |

Known remaining risks (owner/infra): bot API origin is plain HTTP until
HTTPS tunnel; DASHBOARD_SIGNING_SECRET not yet set on either side;
Discord-account 2FA is owner-side; SQLite has no row-level security
(guild isolation enforced in code + tests).
