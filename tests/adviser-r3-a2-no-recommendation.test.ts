// Adviser review Round 3, A2 (2026-11-27): the model's "recommendation" label
// (Strong fit / Possible fit / Weak fit / Flag for review) is removed from the
// prompt and the output schema (prompt v4.2). B7 runs showed it disagreeing
// with the deterministic grade and the listed gaps. Screens show only the
// deterministic grade and match-score band. Rows stored before v4.2 keep the
// field, but it is dropped before dimension_scores leave the server.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { supabaseAdmin } from "@/lib/supabase";
import {
  buildFinalNarrativeFields,
  matchJobToSeeker,
  MATCHING_PROMPT_SHA256,
  MATCHING_PROMPT_VERSION,
  MATCHING_SYSTEM_PROMPT,
  parseNarrativeOutput,
} from "@/lib/matching/agent";
import { buildExplanationInput, NO_GAP_STATEMENT, validateExplanation } from "@/lib/matching/explanation-contract";
import { omitModelRecommendation } from "@/lib/matching/score-record";
import { createFakeSupabase, installFake } from "./helpers/fake-supabase";

const LABELS = /recommendation|strong fit|possible fit|weak fit|flag for review/i;
// SHA-256 of the v4.2 prompt with LF line endings (as stored in Git and built on Vercel).
const V42_SHA256 = "29d3592765e2bc4f0bdb94a5c842f296dfc9831bc3f89285bda8dc92e1e5beb9";

const input = buildExplanationInput(
  { position_title: "Welder", description: "Fabrication shop.", main_skill_desired: "SMAW", minimum_education_required: "High School Graduate", years_of_experience_required: 1, employers: { city: "General Santos City", province: "South Cotabato" } },
  { preferred_occupations: ["Welder"], languages: [], skills: [{ name: "SMAW" }], education_level: "High School Graduate", education_course: null, work_history: [{ role_title: "Welder" }] },
  { overall: 90 },
  24,
  24
);
const output = (extra: Record<string, unknown> = {}) => ({
  headline: "Lists SMAW, the named vacancy skill.",
  narrative: "The candidate lists SMAW and reports work history as a welder. Education is on file as High School Graduate.",
  summary: "SMAW listed; welder work history.",
  strengths: [{ statement: "Lists SMAW.", evidence_ids: ["C1"] }],
  gaps: [],
  no_gap_statement: NO_GAP_STATEMENT,
  suggestions: [],
  data_quality_note: null,
  ...extra,
});

describe("A2 prompt v4.2", () => {
  it("has a new version, no recommendation field or fit labels, and the recorded SHA-256", () => {
    assert.equal(MATCHING_PROMPT_VERSION, "nsrp-narrative-v4.2-2026-11-27");
    assert.doesNotMatch(MATCHING_SYSTEM_PROMPT, LABELS);
    assert.equal(MATCHING_PROMPT_SHA256, crypto.createHash("sha256").update(MATCHING_SYSTEM_PROMPT).digest("hex"));
    const lf = MATCHING_SYSTEM_PROMPT.replace(/\r\n/g, "\n");
    assert.equal(crypto.createHash("sha256").update(lf).digest("hex"), V42_SHA256);
  });
});

describe("A2 output schema", () => {
  it("an output without a recommendation is valid", () => {
    const r = validateExplanation(output(), input);
    assert.equal(r.ok, true, JSON.stringify(r.report));
  });

  it("a stray recommendation from a model is ignored: not validated, not returned, not stored", () => {
    const r = validateExplanation(output({ recommendation: "Hire now" }), input);
    assert.equal(r.ok, true, JSON.stringify(r.report));
    if (r.ok) assert.equal("recommendation" in r.value, false);
    const parsed = parseNarrativeOutput(JSON.stringify(output({ recommendation: "Strong fit" })), input, "test-model");
    assert.equal(parsed.ok, true);
    if (parsed.ok) assert.equal("recommendation" in parsed.value, false);
  });

  it("the score-only fallback carries no recommendation label", () => {
    const f = buildFinalNarrativeFields({ ok: false, error: { code: "NARRATIVE_UNAVAILABLE", message: "x" } }, "Good");
    assert.equal("recommendation" in f, false);
  });

  it("single-pair matching stores and returns no recommendation", async () => {
    const JOB = "00000000-0000-4000-8000-000000000a02";
    const SEEKER = "00000000-0000-4000-8000-000000000a01";
    const fake = createFakeSupabase({
      jobs: [{ id: JOB, position_title: "Welder", description: "smaw welding", main_skill_desired: "SMAW", minimum_education_required: "High School Graduate", years_of_experience_required: 2, employers: { city: "General Santos City", province: "South Cotabato" } }],
      jobseekers: [{
        id: SEEKER, is_active: true, consent_given_at: "2026-11-01T00:00:00Z", job_seeking_status: "actively_looking",
        city: "General Santos City", province: "South Cotabato", preferred_occupation_1: "Welder",
        other_skills: [{ name: "SMAW" }], jobseeker_experience: [{ position: "Welder", number_of_months: 24 }], jobseeker_education: [{ level: "High School Graduate" }],
      }],
    });
    const restore = installFake(supabaseAdmin, fake);
    try {
      const r = await matchJobToSeeker(JOB, SEEKER);
      assert.ok(r.ok, JSON.stringify(!r.ok && r.error));
      assert.equal("recommendation" in r.value.result, false);
      const stored = fake.mutations.find((m) => m.table === "job_match_scores")?.values as { dimension_scores: Record<string, unknown>; grade: string };
      assert.ok(stored, "score row written");
      assert.equal("recommendation" in stored.dimension_scores, false);
      assert.equal(stored.dimension_scores.narrative_prompt_version, "nsrp-narrative-v4.2-2026-11-27");
      assert.ok(stored.grade);
    } finally {
      restore();
    }
  });
});

describe("A2 old stored rows", () => {
  it("omitModelRecommendation drops only the label", () => {
    const old = { f1: { raw: 0.9 }, grade: "Good", recommendation: "Strong fit", narrative: "x" };
    assert.deepEqual(omitModelRecommendation(old), { f1: { raw: 0.9 }, grade: "Good", narrative: "x" });
    assert.equal(omitModelRecommendation(null), null);
    const clean = { f1: { raw: 0.5 } };
    assert.equal(omitModelRecommendation(clean), clean);
  });

  it("every server path that returns or copies dimension_scores drops the label", () => {
    for (const file of [
      "app/api/admin/matching/[job_id]/route.ts",
      "app/api/employer/matching/[job_id]/route.ts",
      "app/api/matching/[jobId]/route.ts",
      "app/api/admin/audit/bias/route.ts",
      "app/api/employer/outcomes/route.ts",
    ]) {
      const src = readFileSync(file, "utf8");
      assert.match(src, /omitModelRecommendation\(/, file);
    }
  });

  it("no screen reads or prints a fit label", () => {
    for (const file of [
      "app/admin/matching/[job_id]/page.tsx",
      "app/employer/matching/[job_id]/page.tsx",
      "app/admin/audit/page.tsx",
    ]) {
      const src = readFileSync(file, "utf8");
      assert.doesNotMatch(src, /\.recommendation\b|Strong fit|Possible fit|Weak fit|Flag for review/i, file);
    }
  });
});
