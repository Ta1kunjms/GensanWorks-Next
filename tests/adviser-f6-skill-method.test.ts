// Adviser review Round 2, F6: TF-IDF is behind an OFF flag, its setup cannot
// crash on the live other_skills shape, and the score record names the skill
// method. In-memory database; NODE_ENV=test narrative stub.
import assert from "node:assert/strict";
import { describe, it, afterEach } from "node:test";

import { supabaseAdmin } from "@/lib/supabase";
import { matchJobToSeeker, invalidateTFIDFCache, isTfidfSkillScoringEnabled, toSkillText } from "@/lib/matching/agent";
import { createFakeSupabase, installFake } from "./helpers/fake-supabase";

const JOB = "00000000-0000-4000-8000-000000000601";
const SEEKER = "00000000-0000-4000-8000-000000000602";

function tables(extraSeekers = 4) {
  const seeker = (id: string) => ({
    id, is_active: true, consent_given_at: "2026-11-01T00:00:00Z", job_seeking_status: "actively_looking",
    city: "General Santos City", province: "South Cotabato", preferred_occupation_1: "Welder",
    other_skills: [{ name: "smaw welding" }, { name: "steel fabrication" }], // live JSON-array shape
    jobseeker_experience: [{ position: "Welder", number_of_months: 24 }], jobseeker_education: [{ level: "High School Graduate" }],
  });
  return {
    jobs: [{ id: JOB, position_title: "Welder", description: "smaw welding and steel fabrication", main_skill_desired: "smaw welding, steel fabrication", minimum_education_required: "High School Graduate", years_of_experience_required: 2, employers: { city: "General Santos City", province: "South Cotabato" } }],
    jobseekers: [seeker(SEEKER), ...Array.from({ length: extraSeekers }, (_, i) => seeker(`00000000-0000-4000-8000-00000000070${i}`))],
  };
}

let restore: (() => void) | null = null;
afterEach(() => { restore?.(); restore = null; delete process.env.MATCHING_TFIDF_SKILL_SCORING_ENABLED; invalidateTFIDFCache(); });

describe("F6 TF-IDF flag and guard", () => {
  it("flag is off by default; only the exact string 'true' enables it", () => {
    assert.equal(isTfidfSkillScoringEnabled(), false);
    for (const v of ["TRUE", "1", "yes", " true"]) { process.env.MATCHING_TFIDF_SKILL_SCORING_ENABLED = v; assert.equal(isTfidfSkillScoringEnabled(), false); }
    process.env.MATCHING_TFIDF_SKILL_SCORING_ENABLED = "true";
    assert.equal(isTfidfSkillScoringEnabled(), true);
  });

  it("flag off: no corpus query, skill fit by the title rule, recorded in the score row", async () => {
    const fake = createFakeSupabase(tables());
    restore = installFake(supabaseAdmin, fake);
    const r = await matchJobToSeeker(JOB, SEEKER);
    assert.ok(r.ok);
    const row = fake.mutations.find((m) => m.table === "job_match_scores")!.values as any;
    const corpusQueries = fake.queries.filter((q) => q.select === "description, main_skill_desired" || q.select === "other_skills").length;
    console.log(`F6 flag off: f1=${r.value.result.f1.raw}; skill_fit_method=${row.dimension_scores.skill_fit_method}; corpus queries=${corpusQueries}`);
    assert.equal(row.dimension_scores.skill_fit_method, "title_rule");
    assert.equal(corpusQueries, 0);
  });

  it("flag on with live JSON-array skills: setup no longer crashes (method recorded)", async () => {
    process.env.MATCHING_TFIDF_SKILL_SCORING_ENABLED = "true";
    const fake = createFakeSupabase(tables());
    restore = installFake(supabaseAdmin, fake);
    const errors: string[] = [];
    const warn = console.warn;
    console.warn = (...a: unknown[]) => { errors.push(a.map(String).join(" ")); };
    try {
      const r = await matchJobToSeeker(JOB, SEEKER);
      assert.ok(r.ok);
      const row = fake.mutations.find((m) => m.table === "job_match_scores")!.values as any;
      console.log(`F6 flag on (NOT evaluated for the pilot): skill_fit_method=${row.dimension_scores.skill_fit_method}; f1=${r.value.result.f1.raw}`);
      assert.ok(!errors.some((e) => e.includes("toLowerCase is not a function")), "no crash in fitting");
    } finally {
      console.warn = warn;
    }
  });

  it("toSkillText flattens the stored shapes", () => {
    assert.equal(toSkillText([{ name: "SMAW" }, "Blueprint", { skill: "Cutting" }, { name: "" }]), "SMAW, Blueprint, Cutting");
    assert.equal(toSkillText("a, b"), "a, b");
    assert.equal(toSkillText(null), "");
  });
});
