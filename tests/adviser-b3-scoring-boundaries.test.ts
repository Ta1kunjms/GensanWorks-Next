// Adviser review 2026-11, B3 (R045, R071, R072, R103): scoring fixtures and
// boundaries. Pure in-process tests of computeUtilityScore / calibrateScore on
// the batch path (no TF-IDF scorer, AI role check skipped) with synthetic
// de-identified profiles. f8 is driven by supplied 2-D vectors so the raw
// score can be placed exactly on a threshold.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { calibrateScore, computeUtilityScore, buildVacancyPayload, type VacancyPayload } from "@/lib/matching/scoring-engine";
import type { DeidentifiedSeeker } from "@/lib/matching/deidentify";

const DESC = "welding of steel structures";

function vacancy(over: Partial<VacancyPayload> = {}): VacancyPayload {
  return buildVacancyPayload({
    id: "00000000-0000-4000-8000-000000000001",
    title: "Welder",
    requiredSkills: [{ name: "SMAW", years_min: 2, is_required: true }],
    preferredSkills: [],
    experienceMin: 2,
    experienceMax: 5,
    educationRequired: "High School Graduate",
    educationFieldPreferred: null,
    city: "General Santos City",
    province: "South Cotabato",
    workSetup: "onsite",
    workType: "full-time",
    description: DESC,
    salaryMin: null,
    salaryMax: null,
    ...over,
  });
}

function seeker(over: Partial<DeidentifiedSeeker> = {}): DeidentifiedSeeker {
  return {
    skills: [{ name: "SMAW", proficiency_level: "intermediate" }],
    experience_years: 2,
    work_history: [{ role_title: "Welder", company: null, months: 24, description: "" }],
    education_level: "High School Graduate",
    education_course: null,
    certifications: [],
    logistics_zone: "Same City",
    province: "South Cotabato",
    work_setup_preference: "any",
    expected_salary_min: null,
    expected_salary_max: null,
    preferred_occupations: ["Welder"],
    preferred_locations: [],
    work_type_preference: "either",
    job_seeking_status: "actively_looking",
    languages: [],
    raw_field_count: 10,
    ...over,
  };
}

const profileText = (s: DeidentifiedSeeker) =>
  [...s.skills.map((k) => k.name), ...s.work_history.map((w) => w.role_title), ...s.preferred_occupations, s.education_course]
    .filter(Boolean).join(" ").toLowerCase().trim();

/** Embedding map whose cosine(profile, description) equals sim exactly (2-D unit vectors). */
function f8Map(s: DeidentifiedSeeker, sim: number) {
  return { skill_embeddings_map: { [profileText(s)]: [1, 0], [DESC]: [sim, Math.sqrt(Math.max(0, 1 - sim * sim))] } };
}

const score = (s: DeidentifiedSeeker, v: VacancyPayload, sim?: number) =>
  computeUtilityScore(s, v, undefined, sim === undefined ? undefined : f8Map(s, sim), true);

/** Raw utility that makes the transformed score exactly F (inverse sigmoid). */
const rawFor = (F: number) => 0.4 + Math.log(F / (100 - F)) / 10;

describe("B3 hand-computed fixture", () => {
  it("Welder vacancy vs. a 2-year welder with SMAW (batch path, no embeddings)", async () => {
    // HAND CALCULATION (weights f1 .40, f2 .25, f3 .05, f7 .10, f8 .20):
    // f1 required skill present, no TF-IDF scorer -> title rule:
    //    work-history title "welder" contains vacancy title "welder" -> 0.95
    //    vague-skill adjustment: 1 specific skill -> (1 x 1.05 + 0 x 0.40) / 1 = 1.05
    //    f1 raw = min(1, 0.95 x 1.05) = 0.9975 ; weighted = 0.9975 x 0.40 = 0.39900
    // f2 one job: normalized titles equal -> relevance 1.0 (title contains -> max(1.0, 0.9) = 1.0)
    //    duration weight = min(1, 24 months / (2 years x 12)) = 1.0
    //    f2 raw = 1.0 ; weighted = 1.0 x 0.25 = 0.25000
    // f3 rank("High School Graduate") = 2 >= required 2 -> raw 1.0 ; weighted 0.05000
    // f7 education_course empty -> raw 0 ; weighted 0.00000
    // f8 description present, no vectors -> fallback raw 0.30 ; weighted 0.30 x 0.20 = 0.06000
    // rawUtility = 0.399 + 0.25 + 0.05 + 0 + 0.06 = 0.75900
    // utility_score (stored raw x100, 2 dp) = 75.90
    // transformed = 100 / (1 + e^(-10 x (0.759 - 0.40))) = 100 / (1 + e^-3.59)
    //    e^-3.59 = 0.0275983 ; 100 / 1.0275983 = 97.3143 -> rounded 97.31
    // grade: 97.31 >= 85 -> "Excellent" ; band: 97.31 >= 80 -> "high"
    // title cap: title similarity 1.0 (not < 0.45) -> no cap
    const r = await score(seeker(), vacancy());
    assert.equal(Number(r.f1.raw.toFixed(4)), 0.9975);
    assert.equal(r.f2.raw, 1);
    assert.equal(r.f3.raw, 1);
    assert.equal(r.f7.raw, 0);
    assert.equal(r.f8.raw, 0.3);
    assert.equal(r.utility_score, 75.9);
    assert.equal(r.final_score, 97.31);
    assert.equal(r.grade, "Excellent");
    assert.equal(r.confidence_band, "high");
    console.log("B3_FIXTURE " + JSON.stringify({ f1: r.f1.raw, f2: r.f2.raw, f3: r.f3.raw, f7: r.f7.raw, f8: r.f8.raw, utility_score: r.utility_score, final_score: r.final_score, grade: r.grade, band: r.confidence_band }));
  });
});

describe("B3 raw vs transformed (sigmoid centre 0.40, slope 10)", () => {
  it("five sample raw values", () => {
    const rows = [0.2, 0.4, 0.55, 0.7, 0.9].map((raw) => ({ raw, ...calibrateScore(raw) }));
    for (const r of rows) console.log(`B3_SIGMOID raw=${r.raw.toFixed(2)} transformed=${r.final_score.toFixed(2)} band=${r.confidence_band}`);
    assert.deepEqual(rows.map((r) => r.final_score), [11.92, 50, 81.76, 95.26, 99.33]);
  });
});

// Base seekers: f8 set to 0 to read the base, then f8 = sim lifts raw by 0.20 x sim.
// Vague skill (adjustment 0.40) + 6 of 24 required months: base = .152 + .0625 + .05 = .2645
const VAGUE_BASE = seeker({ skills: [{ name: "communication", proficiency_level: "basic" }], work_history: [{ role_title: "Welder", company: null, months: 6, description: "" }] });
const LOW_BASE = seeker({ work_history: [{ role_title: "Welder", company: null, months: 6, description: "" }] });
const HIGH_BASE = seeker();

async function atTransformed(F: number) {
  const target = rawFor(F);
  for (const s of [VAGUE_BASE, LOW_BASE, HIGH_BASE]) {
    const base = (await score(s, vacancy(), 0)).utility_score / 100;
    const sim = (target - base) / 0.2;
    if (sim >= 0 && sim <= 1) return score(s, vacancy(), sim);
  }
  throw new Error(`no fixture reaches transformed ${F}`);
}

describe("B3 grade thresholds 45 / 65 / 80 / 85 (classified on the 2-dp rounded transformed score)", () => {
  const cases: Array<[number, string]> = [
    [44.99, "Weak"], [45.0, "Fair"], [45.01, "Fair"],
    [64.99, "Fair"], [65.0, "Good"], [65.01, "Good"],
    [79.99, "Good"], [80.0, "Strong"], [80.01, "Strong"],
    [84.99, "Strong"], [85.0, "Excellent"], [85.01, "Excellent"],
  ];
  for (const [F, grade] of cases) {
    it(`transformed ${F.toFixed(2)} -> ${grade}`, async () => {
      const r = await atTransformed(F);
      assert.equal(r.final_score, F);
      assert.equal(r.grade, grade);
      console.log(`B3_GRADE transformed=${r.final_score.toFixed(2)} grade=${r.grade} band=${r.confidence_band}`);
    });
  }
});

describe("B3 band thresholds 60 / 80", () => {
  const cases: Array<[number, string]> = [[59.99, "low"], [60.0, "medium"], [60.01, "medium"], [79.99, "medium"], [80.0, "high"], [80.01, "high"]];
  for (const [F, band] of cases) {
    it(`transformed ${F.toFixed(2)} -> ${band}`, async () => {
      const r = await atTransformed(F);
      assert.equal(r.final_score, F);
      assert.equal(r.confidence_band, band);
      console.log(`B3_BAND transformed=${r.final_score.toFixed(2)} band=${r.confidence_band}`);
    });
  }
});

describe("B3 rounding and cap order", () => {
  it("rounding happens BEFORE classification: unrounded 79.996 is stored and classified as 80.00", async () => {
    const r = await atTransformed(79.996);
    assert.equal(r.final_score, 80);
    assert.equal(r.grade, "Strong");
    assert.equal(r.confidence_band, "high");
  });

  it("title-relevance cap (at 40) overrides a high raw score; grade is taken AFTER the cap", async () => {
    // Junior (experience_years < 2), one skill, titles unrelated to "Welder"
    // (Jaro-Winkler vs "welder": barista 0.000, accountancy 0.000; cap needs < 0.45).
    const junior = seeker({
      skills: [{ name: "SMAW", proficiency_level: "basic" }],
      experience_years: 1,
      work_history: [{ role_title: "Barista", company: null, months: 12, description: "" }],
      preferred_occupations: ["Barista"],
      education_course: "Accountancy",
    });
    const r = await score(junior, vacancy(), 1);
    // Pre-cap raw utility = sum of the weighted dimensions (utility_score itself is already capped).
    const preCapRaw = r.f1.weighted + r.f2.weighted + r.f3.weighted + r.f7.weighted + r.f8.weighted;
    const uncapped = calibrateScore(preCapRaw);
    console.log(`B3_CAP pre_cap_raw=${preCapRaw.toFixed(4)} stored_utility=${r.utility_score} transformed_before_cap=${uncapped.final_score} after_cap=${r.final_score} grade=${r.grade} band=${r.confidence_band}`);
    assert.ok(uncapped.final_score > 40, "fixture must have a transformed score above 40 before the cap");
    assert.equal(r.final_score, 40);
    assert.ok(r.utility_score <= 40);
    assert.equal(r.confidence_band, "low");
    assert.equal(r.grade, "Weak", "40 is below the Fair threshold of 45");
    assert.ok(r.constraint_violations.includes("Profile does not match job title or description."));
  });
});

describe("B3 education: partial credit + flag, never exclusion", () => {
  const levels: Array<[string, string | null, number]> = [
    ["below (Elementary Graduate vs High School Graduate)", "Elementary Graduate", 0.5],
    ["equal (High School Graduate)", "High School Graduate", 1],
    ["above (College Graduate)", "College Graduate", 1],
    ["unknown text ('Not specified')", "Not specified", 0],
    ["null / empty", "", 0],
  ];
  for (const [label, level, f3] of levels) {
    it(label, async () => {
      const r = await score(seeker({ education_level: level as string }), vacancy());
      assert.equal(r.f3.raw, f3);
      const flagged = r.constraint_violations.includes("Candidate does not meet the minimum education requirement.");
      assert.equal(flagged, f3 < 1);
      assert.ok(r.final_score > 5, "candidate is still scored and ranked (not excluded)");
      console.log(`B3_EDU ${label}: f3=${r.f3.raw} weighted=${r.f3.weighted.toFixed(3)} flagged=${flagged} transformed=${r.final_score} grade=${r.grade}`);
    });
  }
});
