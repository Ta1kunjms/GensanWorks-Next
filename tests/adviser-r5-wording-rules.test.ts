// Prompt v4.1 (2026-11-24): pronoun rule and suggestion wording, enforced by
// the validator. The validator only gets stricter: any violation rejects the
// whole explanation, and the system falls back to score-only.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { buildExplanationInput, validateExplanation, NO_GAP_STATEMENT } from "@/lib/matching/explanation-contract";
import { MATCHING_PROMPT_VERSION, MATCHING_SYSTEM_PROMPT } from "@/lib/matching/agent";

const input = buildExplanationInput(
  { position_title: "Warehouse Supervisor", description: "Cold storage.", main_skill_desired: "forklift operation, inventory control", minimum_education_required: "High School Graduate", years_of_experience_required: 2, employers: { city: "General Santos City", province: "South Cotabato" } },
  { preferred_occupations: ["Warehouse Staff"], languages: [], skills: [{ name: "forklift operation" }, { name: "inventory control" }], education_level: "High School Graduate", education_course: null, work_history: [{ role_title: "Warehouse Staff" }] },
  { overall: 82 }, 36, 36
);

const base = () => ({
  headline: "The candidate lists forklift operation and inventory control.",
  narrative: "The candidate lists forklift operation and inventory control, both named in the vacancy. They report work history as warehouse staff. Education is on file as High School Graduate, which meets the stated level.",
  summary: "Both listed vacancy skills appear in the candidate evidence. They meet the stated education level.",
  strengths: [{ statement: "Lists forklift operation.", evidence_ids: ["C1"] }],
  gaps: [],
  no_gap_statement: NO_GAP_STATEMENT,
  suggestions: ["A cold-storage handling course could strengthen a future application."],
  data_quality_note: null,
  recommendation: "Strong fit",
});

describe("v4.1 prompt", () => {
  it("is a new version and states both rules", () => {
    assert.equal(MATCHING_PROMPT_VERSION, "nsrp-narrative-v4.1-2026-11-24");
    assert.match(MATCHING_SYSTEM_PROMPT, /"the candidate" or "they"/);
    assert.match(MATCHING_SYSTEM_PROMPT, /could strengthen a future application/);
    assert.match(MATCHING_SYSTEM_PROMPT, /No gender is supplied and none may be assumed/);
  });
});

describe("pronoun check", () => {
  it("'the candidate' and 'they' pass", () => {
    const r = validateExplanation(base(), input);
    assert.equal(r.ok, true, JSON.stringify(r.report));
    assert.equal(r.report.genderedPronouns, 0);
  });

  for (const [field, text] of [
    ["narrative", "The candidate lists forklift operation. His work history is warehouse staff."],
    ["headline", "He lists forklift operation."],
    ["summary", "Skills match; she meets the education level."],
    ["strength", "Her forklift operation is listed."],
    ["suggestion", "A course could strengthen him for a future application."],
  ] as const) {
    it(`a gendered pronoun in the ${field} rejects the whole response`, () => {
      const o: any = base();
      if (field === "strength") o.strengths = [{ statement: text, evidence_ids: ["C1"] }];
      else if (field === "suggestion") o.suggestions = [text];
      else o[field] = text;
      const r = validateExplanation(o, input);
      assert.equal(r.ok, false);
      assert.equal(r.report.wordingValid, false);
      assert.ok(r.report.genderedPronouns >= 1);
      assert.equal(r.report.schemaValid, true, "a pronoun is not a schema error");
      assert.equal(r.report.grounded, true, "a pronoun is not a grounding error");
    });
  }

  it("words that merely contain the letters (their, the, other, where, this) do not trigger it", () => {
    const o: any = base();
    o.narrative = "The candidate's other experience is where their forklift skill was used; this matches the vacancy and the requirements listed there.";
    const r = validateExplanation(o, input);
    assert.equal(r.report.genderedPronouns, 0);
  });
});

describe("suggestion wording (stricter, never looser)", () => {
  for (const bad of [
    "The candidate must obtain a forklift certificate.",
    "The candidate needs to complete a cold-storage course.",
    "A forklift certificate is required.",
    "Has to finish TESDA NC II first.",
  ]) {
    it(`rejects: "${bad}"`, () => {
      const o: any = base();
      o.suggestions = [bad];
      const r = validateExplanation(o, input);
      assert.equal(r.ok, false);
      assert.equal(r.report.suggestionAsRequirement, 1);
    });
  }
  it("accepts optional advice", () => {
    const o: any = base();
    o.suggestions = ["A forklift certificate could strengthen a future application.", "Cold-storage training may help."];
    assert.equal(validateExplanation(o, input).ok, true);
  });
});
