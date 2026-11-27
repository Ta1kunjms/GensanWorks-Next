// Adviser review Round 3, A4 (2026-11-27): "N month(s) of experience related
// to the vacancy title" must not count unrelated work history.
// Old rule (scoring-engine computeDomainRelevantMonths and a copy in
// ExplanationService): title containment, where an empty title also matched,
// or Jaro-Winkler >= 0.40 between whole titles, which counted every B7 history
// entry, including a cook's "Food Service Assistant" for "Network
// Administrator" (TC-B-12) and "Fish Processing Line Worker" for "Software
// Developer" (TC-B-20).
// The B7 scenario inputs are used as they are (scripts/adviser-review/b7-scenarios.ts).
// relevant_experience_months feeds no score: the expected scores below are the
// values before the change and must not move.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { computeUtilityScore, isRelatedWorkTitle } from "@/lib/matching/scoring-engine";
import { deidentifyJobseeker, type RawJobseeker } from "@/lib/matching/deidentify";
import { vacancyFromJob } from "@/lib/matching/vacancy-from-job";
import { buildNarrativeInput } from "@/lib/matching/agent";
import { SCENARIOS } from "../scripts/adviser-review/b7-scenarios";

async function run(id: string) {
  const s = SCENARIOS.find((x) => x.id === id);
  assert.ok(s, id);
  const job = {
    id: "00000000-0000-4000-8000-0000000000a4", position_title: s.job.title, description: s.job.description,
    main_skill_desired: s.job.skills, minimum_education_required: s.job.education || null,
    years_of_experience_required: s.job.years, work_type: "full-time",
    employers: { city: "General Santos City", province: "South Cotabato" },
  };
  const raw = {
    id: "synthetic", city: "General Santos City", province: "South Cotabato", job_seeking_status: "actively_looking",
    preferred_occupation_1: s.seeker.occupations[0] ?? null,
    other_skills: s.seeker.skills.map((name) => ({ name })),
    jobseeker_experience: s.seeker.history.map(([position, number_of_months]) => ({ position, number_of_months })),
    jobseeker_education: [{ level: s.seeker.education, course: s.seeker.course }],
    jobseeker_languages: (s.seeker.languages ?? []).map((language) => ({ language })),
  } as unknown as RawJobseeker;
  const seeker = deidentifyJobseeker(raw);
  const result = await computeUtilityScore(seeker, vacancyFromJob(job as never), undefined, undefined, true);
  const input = buildNarrativeInput(job as never, seeker, result as never);
  const experience = input.candidate.evidence.filter((e) => e.type === "experience").map((e) => e.text);
  return { result, experience };
}

describe("A4 related experience: B7 inputs", () => {
  it("TC-B-12 (cook vs Network Administrator): no related months; total kept; score unchanged", async () => {
    const { result, experience } = await run("TC-B-12");
    assert.equal(result.relevant_experience_months, 0);
    assert.equal(result.total_experience_months, 6);
    assert.deepEqual(experience, ["6 month(s) of total work history"]);
    assert.equal(result.final_score, 32.74);
    assert.equal(result.grade, "Weak");
  });

  it("TC-B-20 (fish processing vs Software Developer): no related months; total kept; score unchanged", async () => {
    const { result, experience } = await run("TC-B-20");
    assert.equal(result.relevant_experience_months, 0);
    assert.equal(result.total_experience_months, 12);
    assert.deepEqual(experience, ["12 month(s) of total work history"]);
    assert.equal(result.final_score, 40.75);
    assert.equal(result.grade, "Weak");
  });

  it("related work still counts: same title, shared word, shared stem", async () => {
    const welder = await run("NEW-01"); // Welder / Welder
    assert.equal(welder.result.relevant_experience_months, 36);
    assert.equal(welder.result.final_score, 97.31);
    const driver = await run("TC-B-08"); // Delivery Driver / Tricycle Driver
    assert.equal(driver.result.relevant_experience_months, 36);
    assert.equal(driver.result.final_score, 76.01);
    const accountant = await run("TC-B-11"); // Junior Accountant / Accounting Assistant
    assert.equal(accountant.result.relevant_experience_months, 48);
    assert.equal(accountant.result.final_score, 78.37);
    assert.ok(welder.experience.includes("36 month(s) of experience related to the vacancy title"));
  });
});

describe("A4 isRelatedWorkTitle", () => {
  it("does not count an empty title (the old rule did)", () => {
    assert.equal(isRelatedWorkTitle("", "Helper"), false);
    assert.equal(isRelatedWorkTitle(null, "Helper"), false);
  });

  it("does not count a shared generic role word or a letter run inside a word", () => {
    assert.equal(isRelatedWorkTitle("Food Service Assistant", "Administrative Assistant"), false);
    assert.equal(isRelatedWorkTitle("IT", "Security Guard"), false);
  });

  it("counts whole-word containment and word stems", () => {
    assert.equal(isRelatedWorkTitle("Tindera sa sari-sari store", "Tindera"), true);
    assert.equal(isRelatedWorkTitle("Welding Technician", "Welder"), true);
    assert.equal(isRelatedWorkTitle("Financial Analyst", "Finance Manager"), true);
  });

  it("the on-demand explanation path uses the same rule", () => {
    const src = readFileSync("app/lib/matching/services/ExplanationService.ts", "utf8");
    assert.match(src, /isRelatedWorkTitle\(/);
    assert.doesNotMatch(src, /sim >= 0\.40/);
  });
});
