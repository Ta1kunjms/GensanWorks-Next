// Adviser review Round 2, F4: the same pair through batch ranking and
// single-pair matching stores identical score fields. In-memory database;
// batch payload captured from the upsert RPC; single-pair from the upsert.
import assert from "node:assert/strict";
import { describe, it, afterEach } from "node:test";

import { supabaseAdmin } from "@/lib/supabase";
import { matchJobToSeeker } from "@/lib/matching/agent";
import { HybridEngine } from "@/lib/matching/engine/HybridEngine";
import { persistenceEngine } from "@/lib/matching/persistence-engine";
import { SCORE_DEFINITION } from "@/lib/matching/score-record";
import { createFakeSupabase, installFake } from "./helpers/fake-supabase";

const JOB = "00000000-0000-4000-8000-000000000401";
const SEEKER = "00000000-0000-4000-8000-000000000402";

let restore: (() => void) | null = null;
afterEach(() => { restore?.(); restore = null; });

function tables() {
  return {
    jobs: [{ id: JOB, position_title: "Welder", description: "smaw welding", main_skill_desired: "SMAW", minimum_education_required: "High School Graduate", years_of_experience_required: 2, employers: { city: "General Santos City", province: "South Cotabato" } }],
    jobseekers: [{
      id: SEEKER, is_active: true, consent_given_at: "2026-11-01T00:00:00Z", job_seeking_status: "actively_looking", created_at: "2026-11-01",
      city: "General Santos City", province: "South Cotabato", preferred_occupation_1: "Welder", other_skills: [{ name: "SMAW" }],
      jobseeker_experience: [{ position: "Welder", number_of_months: 24 }], jobseeker_education: [{ level: "High School Graduate" }],
      jobseeker_trainings: [], jobseeker_licenses: [], jobseeker_languages: [],
    }],
    jobseeker_experience: [{ jobseeker_id: SEEKER, position: "Welder" }],
  };
}

const PICK = ["utility_score", "suitability_score", "grade"] as const;
const DIM = ["raw_utility_score", "transformed_score", "match_score_band", "score_version", "score_definition", "skill_fit_method"] as const;
const pick = (row: any) => ({
  ...Object.fromEntries(PICK.map((k) => [k, row[k]])),
  ...Object.fromEntries(DIM.map((k) => [k, row.dimension_scores?.[k]])),
});

describe("F4 one stored score definition", () => {
  it("batch and single-pair store identical score fields for the same pair", async () => {
    let batchRow: any = null;
    const fake = createFakeSupabase(tables(), {
      rpc: {
        upsert_job_match_scores: (args: any) => { batchRow = args.new_scores.find((s: any) => s.jobseeker_id === SEEKER); return { data: null, error: null }; },
        compute_job_percentiles: () => ({ data: null, error: null }),
      },
    });
    restore = installFake(supabaseAdmin, fake);

    const results = await HybridEngine.match(JOB, true);
    await persistenceEngine.saveRankingResults(JOB, results);
    const single = await matchJobToSeeker(JOB, SEEKER);
    assert.ok(single.ok);
    const singleRow = fake.mutations.find((m) => m.table === "job_match_scores")?.values;

    const a = pick(batchRow);
    const b = pick(singleRow);
    console.log("F4 batch       " + JSON.stringify({ ...a, scoring_path: batchRow.dimension_scores.scoring_path }));
    console.log("F4 single-pair " + JSON.stringify({ ...b, scoring_path: (singleRow as any).dimension_scores.scoring_path }));
    assert.deepEqual(a, b);
    assert.equal(a.utility_score, a.transformed_score, "utility_score is the transformed score");
    assert.equal(a.score_definition, SCORE_DEFINITION);
    assert.equal(a.skill_fit_method, "title_rule");
  });
});
