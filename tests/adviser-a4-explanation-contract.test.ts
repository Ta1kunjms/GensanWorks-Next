// Adviser review 2026-11, item A4 (R046, R075): explanation contract.
// Pure unit tests; no provider or database calls.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  NO_GAP_STATEMENT,
  buildExplanationInput,
  validateExplanation,
  toStoredLists,
  type ExplanationInput,
} from "@/lib/matching/explanation-contract";
import {
  MATCHING_SYSTEM_PROMPT,
  MATCHING_PROMPT_VERSION,
  MATCHING_PROMPT_SHA256,
  parseNarrativeOutput,
} from "@/lib/matching/agent";

const input: ExplanationInput = buildExplanationInput(
  { position_title: "Welder", description: "Shielded metal arc welding.", main_skill_desired: "SMAW, Blueprint Reading", minimum_education_required: "High School Graduate", years_of_experience_required: 2, employers: { city: "General Santos City", province: "South Cotabato" } },
  {
    preferred_occupations: ["Welder"],
    languages: ["Filipino"],
    skills: [{ name: "SMAW" }],
    education_level: "High School Graduate",
    education_course: null,
    work_history: [{ role_title: "Welder Helper" }],
  },
  { overall: 81 },
  30,
  36
);

const valid = () => ({
  headline: "Hands-on SMAW skill matches the welding vacancy.",
  narrative: "The candidate lists SMAW, which the vacancy names as a skill. Their work history includes a welder helper role. Education is High School Graduate. Blueprint reading is not mentioned in the supplied information.",
  summary: "SMAW listed. Blueprint reading not mentioned.",
  strengths: [{ statement: "Lists SMAW, a named vacancy skill.", evidence_ids: ["C1"] }],
  gaps: [{ statement: "Blueprint reading is not mentioned.", requirement_id: "R2", status: "evidence_missing" }],
  no_gap_statement: null,
  suggestions: ["Could consider a short blueprint-reading course."],
  data_quality_note: null,
  recommendation: "Strong fit",
});

describe("A4 explanation input", () => {
  it("tags requirements and evidence with ids and carries no identifiers", () => {
    assert.deepEqual(input.job.requirements.map((r) => r.id), ["R1", "R2", "R-EDU", "R-EXP"]);
    assert.equal(input.candidate.evidence[0].id, "C1");
    assert.equal(input.candidate.evidence[0].text, "SMAW");
    const text = JSON.stringify(input);
    for (const k of ["first_name", "email", "phone", "establishment_name", "company", "school"]) assert.ok(!text.includes(k));
  });
});

describe("A4 validator: schema", () => {
  it("accepts a grounded output with an evidence_missing gap and an optional suggestion", () => {
    const r = validateExplanation(valid(), input);
    assert.equal(r.ok, true, JSON.stringify(r.report));
  });

  it("no concern is required: gaps [] with the exact sentence is valid", () => {
    const r = validateExplanation({ ...valid(), gaps: [], no_gap_statement: NO_GAP_STATEMENT }, input);
    assert.equal(r.ok, true, JSON.stringify(r.report));
    assert.ok(r.ok && toStoredLists(r.value).concerns[0] === NO_GAP_STATEMENT);
  });

  it("gaps [] without the exact sentence is a schema failure", () => {
    const r = validateExplanation({ ...valid(), gaps: [], no_gap_statement: "No gaps." }, input);
    assert.equal(r.ok, false);
    assert.equal(r.report.schemaValid, false);
  });

  it("a gap without status, or a strength without evidence ids, is a schema failure", () => {
    assert.equal(validateExplanation({ ...valid(), gaps: [{ statement: "x", requirement_id: "R2" }] }, input).report.schemaValid, false);
    assert.equal(validateExplanation({ ...valid(), strengths: [{ statement: "Good welder" }] }, input).report.schemaValid, false);
    assert.equal(validateExplanation({ ...valid(), recommendation: "Hire now" }, input).report.schemaValid, false);
  });

  it("non-JSON output is reported as invalid_json, not used", () => {
    const r = parseNarrativeOutput("not json {", input, "m");
    assert.equal(r.ok, false);
    assert.equal(!r.ok && r.outcome, "invalid_json");
  });
});

describe("A4 validator: grounding (counted separately)", () => {
  it("a strength citing evidence that was not supplied is an invented positive claim", () => {
    const r = validateExplanation({ ...valid(), strengths: [{ statement: "Has a TESDA NC II certificate.", evidence_ids: ["C99"] }] }, input);
    assert.equal(r.ok, false);
    assert.equal(r.report.schemaValid, true);
    assert.equal(r.report.inventedPositive, 1);
    assert.equal(r.report.inventedNegative, 0);
  });

  it("a gap citing a requirement the vacancy does not have is an invented negative claim", () => {
    const r = validateExplanation({ ...valid(), gaps: [{ statement: "Lacks a driver's license.", requirement_id: "R9", status: "unmet" }] }, input);
    assert.equal(r.report.inventedNegative, 1);
    assert.equal(r.ok, false);
  });

  it("a gap on a skill the candidate evidence lists is an invented negative claim", () => {
    const r = validateExplanation({ ...valid(), gaps: [{ statement: "No SMAW experience.", requirement_id: "R1", status: "unmet" }] }, input);
    assert.equal(r.report.inventedNegative, 1);
  });

  it("a suggestion phrased as a requirement is rejected", () => {
    const r = validateExplanation({ ...valid(), suggestions: ["A TESDA certificate is required."] }, input);
    assert.equal(r.report.suggestionAsRequirement, 1);
    assert.equal(r.ok, false);
  });

  it("stored gap text says whether the requirement is unmet or evidence is missing", () => {
    const r = validateExplanation(valid(), input);
    assert.ok(r.ok);
    assert.match(toStoredLists(r.value).concerns[0], /evidence missing/);
  });
});

describe("A4 prompt traceability", () => {
  it("prompt no longer forces a concern and names the exact no-gap sentence", () => {
    assert.ok(!/must NEVER be\s+empty/i.test(MATCHING_SYSTEM_PROMPT));
    assert.ok(!/Always identify at least one genuine growth area/i.test(MATCHING_SYSTEM_PROMPT));
    assert.ok(MATCHING_SYSTEM_PROMPT.includes(NO_GAP_STATEMENT));
    assert.ok(MATCHING_SYSTEM_PROMPT.includes('"evidence_missing"'));
  });

  it("version and SHA-256 are exported for the freeze record", () => {
    // v4.0 (A4) and later v4.x revisions; the exact v4.1 version is pinned in adviser-r5-wording-rules.test.ts.
    assert.match(MATCHING_PROMPT_VERSION, /^nsrp-narrative-v4\.\d+/);
    assert.match(MATCHING_PROMPT_SHA256, /^[0-9a-f]{64}$/);
  });
});
