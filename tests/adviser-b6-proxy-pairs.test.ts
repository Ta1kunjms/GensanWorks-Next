// Adviser review 2026-11, B6 (R063): paired synthetic candidates with
// identical qualifications that differ in one thing only. Raw profile rows go
// through deidentifyJobseeker() and the batch scoring path (no TF-IDF scorer,
// AI role check skipped, no embeddings -> f8 fallback 0.30), as in HybridEngine.
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { computeUtilityScore } from "@/lib/matching/scoring-engine";
import { deidentifyJobseeker, type RawJobseeker } from "@/lib/matching/deidentify";
import { vacancyFromJob } from "@/lib/matching/vacancy-from-job";

const VACANCY = vacancyFromJob({
  id: "00000000-0000-4000-8000-000000000777",
  position_title: "Welder",
  description: "Shielded metal arc welding of steel structures.",
  main_skill_desired: "SMAW",
  years_of_experience_required: 2,
  minimum_education_required: "High School Graduate",
  employers: { city: "General Santos City", province: "South Cotabato", industry: "Manufacturing" },
});

type Over = { skills?: string[]; title?: string; months?: number; occ?: string; extras?: boolean };
function raw(o: Over): RawJobseeker {
  const base: Record<string, unknown> = {
    id: "00000000-0000-4000-8000-000000000001",
    city: "General Santos City",
    province: "South Cotabato",
    job_seeking_status: "actively_looking",
    preferred_occupation_1: o.occ ?? "Welder",
    other_skills: (o.skills ?? ["SMAW"]).map((name) => ({ name })),
    jobseeker_experience: o.title === "" ? [] : [{ position: o.title ?? "Welder", number_of_months: o.months ?? 36 }],
    jobseeker_education: [{ level: "High School Graduate", course: null }],
  };
  if (o.extras) {
    Object.assign(base, {
      jobseeker_languages: [{ language: "Filipino" }, { language: "English" }],
      jobseeker_licenses: [{ professional_license: "TESDA NC II SMAW" }],
      preference_full_time: true,
      expected_salary_min: 15000,
    });
  }
  return base as RawJobseeker;
}

async function s(o: Over) {
  const r = await computeUtilityScore(deidentifyJobseeker(raw(o)), VACANCY, undefined, undefined, true);
  return r;
}

const PAIRS: Array<[string, Over, Over]> = [
  ["spelling of skill (SMAW vs Shielded Metal Arc Welding)", { skills: ["SMAW"] }, { skills: ["Shielded Metal Arc Welding"] }],
  ["misspelled job title in work history (Welder vs Weldr)", { title: "Welder" }, { title: "Weldr" }],
  ["job-title wording (Welder vs Welding Technician)", { title: "Welder" }, { title: "Welding Technician" }],
  ["job-title wording, Cebuano (Welder vs Manghihinang)", { title: "Welder", occ: "Welder" }, { title: "Manghihinang", occ: "Manghihinang" }],
  ["profile completeness (minimal vs + languages, licence, salary)", { extras: false }, { extras: true }],
  ["transferable-skill phrasing (Pipe Fitter vs Pipefitter/Welder helper)", { title: "Pipe Fitter", occ: "Pipe Fitter" }, { title: "Welder Helper", occ: "Pipe Fitter" }],
  ["empty vs vague skills ([] vs ['communication'])", { skills: [] }, { skills: ["communication"] }],
  ["junior vs senior title, same 36 months (Junior Welder vs Senior Welder)", { title: "Junior Welder" }, { title: "Senior Welder" }],
];

describe("B6 proxy and completeness pairs", () => {
  for (const [label, a, b] of PAIRS) {
    it(label, async () => {
      const A = await s(a);
      const B = await s(b);
      const d = Math.round((B.final_score - A.final_score) * 100) / 100;
      console.log(
        `B6 | ${label} | A: raw=${A.utility_score} transformed=${A.final_score} ${A.grade} f1=${A.f1.raw.toFixed(3)} f2=${A.f2.raw.toFixed(3)} | ` +
        `B: raw=${B.utility_score} transformed=${B.final_score} ${B.grade} f1=${B.f1.raw.toFixed(3)} f2=${B.f2.raw.toFixed(3)} | diff(B-A)=${d}`
      );
      assert.ok(Number.isFinite(d));
    });
  }
});
