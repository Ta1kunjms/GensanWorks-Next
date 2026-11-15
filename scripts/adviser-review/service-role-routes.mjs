#!/usr/bin/env node
// B9: every API route file that uses the service-role client (supabaseAdmin),
// which bypasses RLS, and the check it performs instead. Heuristic static scan
// of the source text; each row names the evidence pattern so a human can verify.
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

function walk(d) {
  return readdirSync(d).flatMap((f) => {
    const p = path.join(d, f);
    return statSync(p).isDirectory() ? walk(p) : f === "route.ts" ? [p] : [];
  });
}

const rows = [];
for (const file of walk("app/api").sort()) {
  const s = readFileSync(file, "utf8");
  if (!/supabaseAdmin|SUPABASE_SERVICE_ROLE_KEY|createAdminClient/.test(s)) continue;
  const route = "/" + file.replace(/\\/g, "/").replace(/^app\//, "").replace(/\/route\.ts$/, "");
  const methods = [...s.matchAll(/export (?:async function|const) (GET|POST|PUT|PATCH|DELETE)\b/g)].map((m) => m[1]);
  const g = [];
  if (/ensureAdmin\(|requireAdmin\(|role !== ["']admin["']|role === ["']admin["']|allowedRoles:\s*\[["']admin["']\]/.test(s)) g.push("admin role");
  if (/role !== ["']employer["']|role === ["']employer["']|allowedRoles:\s*\[[^\]]*["']employer["']/.test(s)) g.push("employer role");
  if (/role !== ["']jobseeker["']|role === ["']jobseeker["']|requireJobseeker\(|allowedRoles:\s*\[[^\]]*["']jobseeker["']/.test(s)) g.push("jobseeker role");
  if (g.length === 0 && /await auth\(\)|createApiHandler|create(Get|Post|Put|Patch|Delete)Handler|getUser\(\)/.test(s)) g.push("signed-in only (no role check found)");
  if (g.length === 0) g.push("NO session check found (public)");
  const own = [];
  if (/employer_id !== user\.id|employer_id\s*!==\s*(?:user|identity|session)/.test(s) || /\.eq\(["']employer_id["'],\s*(?:user|identity|ctx\.user|session\.user)/.test(s)) own.push("employer ownership");
  if (/\.eq\(["'](?:jobseeker_id|id|user_id|applicant_id)["'],\s*(?:user\.id|identity\.userId|ctx\.user\.id|session\.user\.id|userId)/.test(s)) own.push("own-record filter");
  if (/getMatchingReportSentAt/.test(s)) own.push("report-sent gate");
  if (/enforceRateLimit|rateLimit/.test(s)) own.push("rate limit");
  if (/aal2|adminMfa/i.test(s)) own.push("MFA check");
  rows.push({ route, methods: methods.join(",") || "?", guard: g.join(" + "), extra: own.join(", ") || "-" });
}

console.log("| Route | Methods | Session/role check | Ownership / other checks |");
console.log("|---|---|---|---|");
for (const r of rows) console.log(`| ${r.route} | ${r.methods} | ${r.guard} | ${r.extra} |`);
const count = (k) => rows.filter((r) => r.guard.includes(k)).length;
console.log(`\nTotal route files using the service-role client: ${rows.length}`);
console.log(`admin role: ${count("admin role")}, employer role: ${count("employer role")}, jobseeker role: ${count("jobseeker role")}, signed-in only: ${count("signed-in only")}, no session check: ${count("NO session")}`);
