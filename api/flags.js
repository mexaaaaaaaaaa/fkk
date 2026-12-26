// GET /api/flags — feature flags (safe booleans only, from env).
// Owner kills a Part 2 surface by setting FEATURE_<NAME>=0 in Vercel
// env; no redeploy of code needed beyond env change + redeploy.
"use strict";
const lib = require("./_lib");
module.exports = async (req, res) => {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return lib.sendError(res, 405, "Method not allowed.");
  }
  res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
  return lib.sendJson(res, 200, { flags: lib.featureFlags() });
};
