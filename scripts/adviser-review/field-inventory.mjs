#!/usr/bin/env node
// B12: field inventory for jobseekers and employers. Columns come from the
// live-schema metadata snapshot (manuscript-deliverables/schema/live-schema-public.json);
// usage comes from scanning the frozen source. "External" and "anonymized" are
// fixed lists transcribed from the code paths cited below the table.
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const schema = JSON.parse(readFileSync("manuscript-deliverables/schema/live-schema-public.json", "utf8"));
const cols = (t) => schema.tables.find((x) => String(x.name).endsWith(`.${t}`) || x.name === t).columns.map((c) => c.name);

function walk(d) {
  return readdirSync(d).flatMap((f) => {
    const p = path.join(d, f);
    return statSync(p).isDirectory() ? (f === "__tests__" ? [] : walk(p)) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
}
const files = walk("app").map((f) => ({ f: f.replace(/\\/g, "/"), s: readFileSync(f, "utf8") }));
const camel = (s) => s.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());
const has = (file, name) => new RegExp(`\\b(${name}|${camel(name)})\\b`).test(file.s);
const where = (name, test) => files.filter((x) => test(x.f) && has(x, name)).map((x) => x.f);

// Jobseeker data sent to an external provider (agent.ts buildNarrativeInput / f8 embedding text):
// raw columns that feed de-identified fields that reach Groq (explanation) or OpenAI (embedding).
const JS_EXTERNAL = {
  other_skills: "Groq + OpenAI (skill names)",
  other_skills_others: "Groq + OpenAI (skill names)",
  preferred_occupation_1: "Groq + OpenAI", preferred_occupation_2: "Groq + OpenAI", preferred_occupation_3: "Groq + OpenAI",
  city: "Groq (as logistics zone label only, e.g. 'Same City')", province: "Groq (logistics zone label only)",
  job_seeking_status: "Groq", preference_full_time: "Groq (work type preference)", preference_part_time: "Groq (work type preference)",
};
const JS_ANON = ["first_name", "last_name", "middle_name", "suffix", "phone", "house_number", "barangay", "zip_code", "birth_date", "tin", "household_id_no", "nsrp_id", "profile_image", "profile_embedding", "email", "password_hash"];
const EMP_ANON = ["contact_person", "contact_phone", "designation", "company_tax_id", "profile_image", "email", "password_hash"];
const SENSITIVE = new Set(["religion", "civil_status", "birth_date", "gender", "tin", "household_id_no", "is_pwd", "pwd_type", "pwd_type_others", "disability_visual", "disability_speech", "disability_mental", "disability_hearing", "disability_physical", "disability_others", "is_four_ps"]);

const publicProfile = files.find((x) => x.f.endsWith("api/public/profile/[nsrp_id]/route.ts")).s;
const pubCols = (publicProfile.match(/PROFILE_COLUMNS =\s*([\s\S]*?);/)?.[1] ?? "");
const employerVisibleJs = (c) => (pubCols.includes(c) ? (["birth_date", "gender", "is_pwd", "pwd_type"].includes(c) ? "selected but withheld from employers" : "employer (selected by public-profile route; shown to applicant/referred or matched+consent+report-sent employers)") : "");

function row(table, c) {
  if (c === "password_hash") return `| password_hash | legacy, NOT a login credential (sign-in is Supabase Auth only; value is 'auth_managed') | - | nobody (stripped by omitSecrets / never selected) | no | replaced with 'anonymized' |`;
  if (c === "id") return `| id | system (= Supabase Auth user id) | - | owner; PESO admin; employers it is linked to | no | kept |`;
  const isSystem = /^(id|created_at|updated_at|last_login|settings|profile_complete|profile_completeness|matching_completeness_pct|is_active|consent_given_at|consent_privacy_notice_version|account_status|password_hash)$/.test(c);
  const forms = where(c, (f) => /(profile-wizard|employer-wizard|signup|auth\/consent)/.test(f) && f.endsWith(".tsx"));
  const routes = where(c, (f) => f.startsWith("app/api/"));
  const adminUi = where(c, (f) => f.startsWith("app/admin/"));
  const refs = files.filter((x) => has(x, c)).length;
  const status = c === "password_hash" ? "legacy (not a login credential)" : refs === 0 ? "UNUSED by app code" : isSystem ? "system" : forms.length ? (SENSITIVE.has(c) ? "optional / sensitive" : "collected") : "stored, not in any form";
  const visible = [
    "owner (own profile API)",
    adminUi.length || routes.some((r) => r.includes("/admin/")) ? "PESO admin" : "",
    table === "jobseekers" ? employerVisibleJs(c) : "",
  ].filter(Boolean).join("; ");
  const ext = table === "jobseekers" ? JS_EXTERNAL[c] ?? "no" : c === "email" ? "Resend (notification emails to the employer)" : "no";
  const anon = (table === "jobseekers" ? JS_ANON : EMP_ANON).includes(c) ? "cleared/replaced" : "kept";
  return `| ${c} | ${status} | ${forms.map((f) => f.replace(/^app\//, "")).join(", ") || "-"} | ${visible} | ${ext} | ${anon} |`;
}

for (const table of ["jobseekers", "employers"]) {
  console.log(`\n### ${table}\n`);
  console.log("| Column | Status | Collected in (form) | Who can see it | Sent to external provider | Stage-2 anonymization |");
  console.log("|---|---|---|---|---|---|");
  for (const c of cols(table)) console.log(row(table, c));
}
console.log("\nSources: external = app/lib/matching/agent.ts buildNarrativeInput + f8 embedding text (profileParts) via deidentify.ts; anonymization = app/lib/account-anonymization.ts DIRECT_IDENTIFIERS (+ email, password_hash); employer visibility = app/api/public/profile/[nsrp_id]/route.ts PROFILE_COLUMNS.");
