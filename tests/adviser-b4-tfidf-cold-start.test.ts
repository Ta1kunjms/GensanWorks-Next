// Adviser review 2026-11, B4 (R069): TF-IDF cold start in single-pair
// matching (matchJobToSeeker). Batch ranking (HybridEngine) never builds a
// TF-IDF scorer, so this only affects the admin single-pair route.
// In-memory fake database, synthetic rows, NODE_ENV=test narrative stub.
import assert from "node:assert/strict";
import { describe, it, afterEach } from "node:test";

import { supabaseAdmin } from "@/lib/supabase";
import { matchJobToSeeker, invalidateTFIDFCache, getTFIDFCacheStatus } from "@/lib/matching/agent";
import { createFakeSupabase, installFake } from "./helpers/fake-supabase";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const JOB = id(900);
const CANDIDATE = id(1);
const CONSENT = "2026-11-01T00:00:00Z";

type Shape = "string (hypothetical)" | "jsonb-array (live shape)" | "jsonb-empty-array (live default [])";
function tables(extraSeekers: number, otherSkillsShape: Shape) {
  const arr = (s: string) => s.split(", ").map((name) => ({ name }));
  // Corpus rows only; the candidate always uses the live array shape (deidentify needs an array).
  const os = (s: string) => (otherSkillsShape.startsWith("string") ? s : otherSkillsShape.startsWith("jsonb-empty") ? [] : arr(s));
  const candidate = {
    id: CANDIDATE, is_active: true, consent_given_at: CONSENT, job_seeking_status: "actively_looking",
    city: "General Santos City", province: "South Cotabato",
    preferred_occupation_1: "Welder", other_skills: arr("smaw welding, blueprint reading"),
    jobseeker_experience: [{ position: "Welder", number_of_months: 24, responsibilities: "smaw welding of steel" }],
    jobseeker_education: [{ level: "High School Graduate", course: null, school_name: "Synthetic NHS" }],
    jobseeker_trainings: [], jobseeker_licenses: [], jobseeker_languages: [],
  };
  const others = Array.from({ length: extraSeekers }, (_, i) => ({
    id: id(10 + i), is_active: true, consent_given_at: CONSENT, job_seeking_status: "actively_looking",
    other_skills: os(i % 2 ? "welding fabrication, steel cutting" : "smaw welding, steel fabrication"),
  }));
  return {
    jobs: [{
      id: JOB, position_title: "Welder", description: "smaw welding and steel fabrication work",
      main_skill_desired: "smaw welding, blueprint reading", minimum_education_required: "High School Graduate",
      years_of_experience_required: 2, work_type: "full-time", work_setup: "onsite",
      employers: { city: "General Santos City", province: "South Cotabato", industry: "Manufacturing", establishment_name: "Synthetic Fab" },
    }],
    jobseekers: [candidate, ...others],
  };
}

let restore: (() => void) | null = null;
afterEach(() => { restore?.(); restore = null; invalidateTFIDFCache(); });

async function run(extraSeekers: number, shape: Shape) {
  invalidateTFIDFCache();
  const t = tables(extraSeekers, shape);
  const fake = createFakeSupabase(t);
  restore = installFake(supabaseAdmin, fake);
  // Corpus = jobs.description (1) + jobs.main_skill_desired (1) + one per seeker with other_skills.
  const corpusDocs = 2 + 1 + extraSeekers;
  const r = await matchJobToSeeker(JOB, CANDIDATE);
  assert.ok(r.ok, JSON.stringify(!r.ok && r.error));
  const v = r.value.result;
  const status = getTFIDFCacheStatus();
  const stored = fake.mutations.find((m) => m.table === "job_match_scores");
  restore();
  restore = null;
  return { corpusDocs, status, f1: v.f1.raw, utility: v.utility_score, final: v.final_score, grade: v.grade, storedKeys: Object.keys(stored?.values?.dimension_scores ?? {}) };
}

describe("B4 TF-IDF cold-start threshold (corpus < 5 documents => no TF-IDF)", () => {
  for (const shape of ["string (hypothetical)", "jsonb-array (live shape)", "jsonb-empty-array (live default [])"] as const) {
    it(`other_skills stored as ${shape}: same candidate and vacancy just below and at the threshold`, async () => {
      const below = await run(1, shape); // 4 documents
      const at = await run(2, shape); // 5 documents
      console.log(`B4 ${shape} BELOW corpus=${below.corpusDocs} cache=${JSON.stringify(below.status)} f1=${below.f1} utility=${below.utility} transformed=${below.final} grade=${below.grade}`);
      console.log(`B4 ${shape} AT    corpus=${at.corpusDocs} cache=${JSON.stringify(at.status)} f1=${at.f1} utility=${at.utility} transformed=${at.final} grade=${at.grade}`);
      console.log(`B4 ${shape} stored dimension_scores keys: ${at.storedKeys.join(", ")}`);
      assert.equal(below.corpusDocs, 4);
      assert.equal(at.corpusDocs, 5);
      assert.equal(below.status.status, "miss", "below the threshold no vectorizer is cached");
    });
  }
});
