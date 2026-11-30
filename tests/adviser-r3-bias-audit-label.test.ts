// Adviser review Round 3 (2026-11-29): the Bias Audit per-dimension tooltip
// showed "confidence: N%". That number is dimension_scores.<f>.confidence, a
// fixed preset each scoring rule attaches (e.g. 0.5 for the f1 title rule, 0.8
// for f2, 0.3 when f7/f8 input is missing, 1.0 for f3); the score uses only the
// weighted values. The visible label now says what it is.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { computeUtilityScore } from "@/lib/matching/scoring-engine";
import { deidentifyJobseeker, type RawJobseeker } from "@/lib/matching/deidentify";
import { vacancyFromJob } from "@/lib/matching/vacancy-from-job";

describe("Bias Audit dimension tooltip label", () => {
  it("names the preset plainly and never says confidence or calibration", () => {
    const src = readFileSync("app/admin/audit/page.tsx", "utf8");
    const titles = [...src.matchAll(/title=\{`([^`]*)`\}/g)].map((m) => m[1] ?? "");
    const tip = titles.find((t) => t.includes("ds.raw"));
    assert.ok(tip, "dimension tooltip found");
    assert.match(tip, /rule preset: \$\{\(ds\.confidence \* 100\)\.toFixed\(0\)\}% \(fixed by the scoring rule; not used in the score\)/);
    for (const t of titles) assert.doesNotMatch(t, /confidence:|calibrat/i);
  });

  it("the preset does not change the score (only weighted values are summed)", async () => {
    const seeker = deidentifyJobseeker({ id: "synthetic", city: "General Santos City", province: "South Cotabato", job_seeking_status: "actively_looking", preferred_occupation_1: "Welder", other_skills: [{ name: "SMAW" }], jobseeker_experience: [{ position: "Welder", number_of_months: 24 }], jobseeker_education: [{ level: "High School Graduate" }] } as unknown as RawJobseeker);
    const vacancy = vacancyFromJob({ id: "j", position_title: "Welder", description: "Fabrication shop.", main_skill_desired: "SMAW", minimum_education_required: "High School Graduate", years_of_experience_required: 2, work_type: "full-time", employers: { city: "General Santos City", province: "South Cotabato" } } as never);
    const r = await computeUtilityScore(seeker, vacancy, undefined, undefined, true);
    const sum = [r.f1, r.f2, r.f3, r.f7, r.f8].reduce((a, d) => a + (d.weighted || 0), 0);
    assert.equal(r.utility_score, Math.round(sum * 10000) / 100);
  });
});

describe("Bias Audit score colour uses the match-score band thresholds", () => {
  it("the page colours by matchScoreBand and no longer uses 72/48", () => {
    const src = readFileSync("app/admin/audit/page.tsx", "utf8");
    assert.match(src, /BAND_SCORE_TEXT_CLASS\[matchScoreBand\(\(c\.finalScore \?\? c\.suitabilityScore\) \|\| 0\)\]/);
    assert.doesNotMatch(src, />=\s*72\b|>=\s*48\b/);
  });

  it("High is 80 and above, Medium 60 to below 80, Low below 60", async () => {
    const { matchScoreBand } = await import("@/lib/matching/score-bands");
    assert.equal(matchScoreBand(80), "high");
    assert.equal(matchScoreBand(79.99), "medium");
    assert.equal(matchScoreBand(72), "medium");
    assert.equal(matchScoreBand(60), "medium");
    assert.equal(matchScoreBand(59.99), "low");
    assert.equal(matchScoreBand(48), "low");
  });
});
