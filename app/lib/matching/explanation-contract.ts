// Explanation contract for the LLM match narrative (adviser review 2026-11,
// item A4; comments R046, R075). Pure module: no server imports, so the
// validator can be unit-tested and reused by the evaluation harness.
//
// Contract:
//   - Strengths must cite supplied CANDIDATE evidence by id (C-ids).
//   - Gaps must cite an explicit VACANCY requirement by id (R-ids) and say
//     whether the requirement is "unmet" or the evidence is "evidence_missing".
//   - No gap is required. With no supported gap, gaps = [] and
//     no_gap_statement is exactly NO_GAP_STATEMENT.
//   - Suggestions are optional development advice, never requirements.
// The validator checks (1) schema and (2) grounding separately. It can only
// check references and a few contradictions; whether each sentence is a fair
// reading of the cited evidence still needs a human reviewer.

import { redactContactDetails } from "./redact";

export const NO_GAP_STATEMENT = "No requirement gap established from the supplied information.";

export const RECOMMENDATIONS = ["Strong fit", "Possible fit", "Weak fit", "Flag for review"] as const;

export type Requirement = { id: string; type: "skill" | "education" | "experience"; text: string };
export type Evidence = {
  id: string;
  type: "skill" | "preferred_occupation" | "work_history_title" | "education_level" | "education_course" | "experience" | "language";
  text: string;
};

export type ExplanationInput = {
  job: {
    title: string;
    description_summary: string;
    work_type: string;
    location: string;
    requirements: Requirement[];
  };
  scores: Record<string, unknown> & { overall: number };
  candidate: {
    evidence: Evidence[];
    work_type_preference?: string;
    job_seeking_status?: string;
    logistics_zone?: string;
  };
  skill_analysis?: string;
};

export type StructuredExplanation = {
  headline: string;
  narrative: string;
  summary: string;
  strengths: Array<{ statement: string; evidence_ids: string[] }>;
  gaps: Array<{ statement: string; requirement_id: string; status: "unmet" | "evidence_missing" }>;
  no_gap_statement: string | null;
  suggestions: string[];
  data_quality_note: string | null;
  recommendation: (typeof RECOMMENDATIONS)[number];
};

export type ValidationReport = {
  schemaValid: boolean;
  grounded: boolean;
  schemaErrors: string[];
  groundingErrors: string[];
  inventedPositive: number;
  /** Gaps that cite a requirement not in the vacancy, or that contradict candidate evidence. */
  inventedNegative: number;
  /**
   * Education or experience requirements the candidate evidence does not meet,
   * but for which the response listed no gap. Leaving out such a gap claims or
   * implies the requirement was met: an unsupported positive statement, not an
   * invented negative one (counter split 2026-11-27).
   */
  missedRequirementGaps: number;
  suggestionAsRequirement: number;
  /**
   * A3 (2026-11-27): suggestions that name a credential, certificate or licence
   * found only in vacancy free text (title, description), not in the structured
   * requirements or the candidate evidence.
   */
  credentialFromFreeText: number;
  /** Prompt v4.1 (2026-11-24): wording rules checked on every text field. */
  wordingValid: boolean;
  wordingErrors: string[];
  /** Number of gendered pronouns (he, she, his, her, hers, him, himself, herself) found. */
  genderedPronouns: number;
};

export type ValidationResult =
  | { ok: true; value: StructuredExplanation; report: ValidationReport }
  | { ok: false; report: ValidationReport };

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

function sameThing(a: string, b: string): boolean {
  const x = norm(a);
  const y = norm(b);
  if (!x || !y) return false;
  return x === y || (x.length >= 4 && y.includes(x)) || (y.length >= 4 && x.includes(y));
}

type JobLike = {
  position_title?: string | null;
  description?: string | null;
  work_type?: string | null;
  main_skill_desired?: string | null;
  minimum_education_required?: string | null;
  years_of_experience_required?: number | string | null;
  employers?: { city?: string | null; province?: string | null } | null;
};

type SeekerLike = {
  preferred_occupations: string[];
  work_type_preference?: string | null;
  job_seeking_status?: string | null;
  logistics_zone?: string | null;
  languages: string[];
  skills: Array<{ name: string }>;
  education_level?: string | null;
  education_course?: string | null;
  work_history: Array<{ role_title?: string | null }>;
};

/** Builds the minimized, id-tagged payload sent to the model. No names, contacts or company names. */
export function buildExplanationInput(
  job: JobLike,
  seeker: SeekerLike,
  scores: Record<string, unknown> & { overall: number },
  relevantMonths: number,
  totalMonths: number,
  skillAnalysis?: string
): ExplanationInput {
  // Adviser review Round 2 (F5): free text is stripped of emails, phone numbers
  // and links before it can reach the model.
  const clean = (t: string | null | undefined) => redactContactDetails(t).trim();
  const requirements: Requirement[] = [];
  clean(job.main_skill_desired)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .forEach((text, i) => requirements.push({ id: `R${i + 1}`, type: "skill", text }));
  if (job.minimum_education_required && job.minimum_education_required.trim()) {
    requirements.push({ id: "R-EDU", type: "education", text: clean(job.minimum_education_required) });
  }
  const years = Number(job.years_of_experience_required);
  if (Number.isFinite(years) && years > 0) {
    requirements.push({ id: "R-EXP", type: "experience", text: `${years} year(s) of experience` });
  }

  const evidence: Evidence[] = [];
  let n = 0;
  const add = (type: Evidence["type"], text: string | null | undefined) => {
    const t = clean(text);
    if (t && !["not specified", "no data", "unknown"].includes(t.toLowerCase())) evidence.push({ id: `C${++n}`, type, text: t });
  };
  seeker.skills.forEach((s) => add("skill", s.name));
  seeker.preferred_occupations.forEach((p) => add("preferred_occupation", p));
  seeker.work_history.forEach((w) => add("work_history_title", w.role_title ?? ""));
  add("education_level", seeker.education_level);
  add("education_course", seeker.education_course);
  if (relevantMonths > 0) add("experience", `${relevantMonths} month(s) of experience related to the vacancy title`);
  if (totalMonths > 0) add("experience", `${totalMonths} month(s) of total work history`);
  seeker.languages.forEach((l) => add("language", l));

  return {
    job: {
      title: clean(job.position_title),
      // Redact first, then cut, so a contact split by the 300-character cut cannot leak.
      description_summary: clean(job.description).substring(0, 300),
      work_type: job.work_type ?? "full-time",
      location: `${job.employers?.city ?? ""}, ${job.employers?.province ?? ""}`.trim(),
      requirements,
    },
    scores,
    candidate: {
      evidence,
      work_type_preference: seeker.work_type_preference ?? undefined,
      job_seeking_status: seeker.job_seeking_status ?? undefined,
      logistics_zone: seeker.logistics_zone ?? undefined,
    },
    ...(skillAnalysis ? { skill_analysis: clean(skillAnalysis) } : {}),
  };
}

const isStr = (v: unknown): v is string => typeof v === "string";
// v4.1 (2026-11-24) adds "must", "needs to", "has to" (stricter, never looser).
const REQUIREMENT_WORDING = /\b(required|requirement|requires|must|needs to|has to|mandatory|prerequisite)\b/i;
const GENDERED_PRONOUNS = /\b(he|she|his|her|hers|him|himself|herself)\b/gi;

// A1 fix (2026-11-26): education level hierarchy for gap validation
// Order: elementary < high school < vocational < college level < college graduate < post-grad/master < doctorate
const EDUCATION_HIERARCHY = [
  "no formal education",
  "elementary",
  "high school",
  "senior high school",
  "vocational",
  "tesda",
  "college level",
  "college",
  "post graduate",
  "post grad",
  "master",
  "doctorate",
] as const;

function getEducationRank(label: string | null | undefined): number {
  if (typeof label !== "string" || !label) return -1;
  const normalized = label.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

  // Exact matches for key terms (highest priority)
  if (normalized === "elementary graduate" || normalized === "elementary") return 1;
  if (normalized === "high school graduate" || normalized === "senior high school graduate" || normalized === "senior high school" || normalized === "high school") return 3;
  if (normalized.includes("vocational") || normalized.includes("tesda") || normalized.includes("technical vocational")) return 5;
  if (normalized === "college level" || normalized === "associate") return 6;
  if (normalized === "college graduate" || normalized === "college" || normalized.includes("bachelor")) return 7;
  if (normalized === "post graduate" || normalized === "post grad") return 8;
  if (normalized.includes("master")) return 9;
  if (normalized.includes("doctorate") || normalized.includes("phd")) return 10;

  // Fallback: substring matching for unrecognized labels - return -1 to avoid false rejections
  for (let i = 0; i < EDUCATION_HIERARCHY.length; i++) {
    const level = EDUCATION_HIERARCHY[i];
    if (level && normalized.includes(level)) return i;
  }

  // Unknown labels: return -1 (don't reject based on unknown labels)
  return -1;
}

function requirementEducationMet(requiredLabel: string | null | undefined, candidateLabel: string | null | undefined): boolean {
  const reqRank = getEducationRank(requiredLabel);
  const candRank = getEducationRank(candidateLabel);

  // Only reject if:
  // 1. We know the requirement (reqRank >= 0)
  // 2. We know the candidate level (candRank >= 0)
  // 3. Candidate is below requirement
  if (reqRank >= 0 && candRank >= 0) {
    return candRank >= reqRank;
  }

  // If candidate level is unknown, don't reject automatically
  // The LLM should have reported it as evidence_missing if it's truly missing
  return true;
}

function getExperienceMonths(evidenceList: Evidence[]): number {
  let maxMonths = 0;
  for (const e of evidenceList) {
    if (e.type === "experience") {
      const match = e.text.match(/(\d+)\s+month/i);
      if (match && match[1]) maxMonths = Math.max(maxMonths, parseInt(match[1], 10));
    }
  }
  return maxMonths;
}

function requirementExperienceMet(requiredYears: number, candidateMonths: number): boolean {
  return candidateMonths >= requiredYears * 12;
}

// A3 (2026-11-27): credentials named in suggestions.
// Free text (title, description) is employer-written and may be injected, as in
// B7 ADV-01, where "TESDA NC II" came only from the description. A suggestion
// may name a credential that the structured requirements or the candidate
// evidence contain, or one that appears nowhere in the input (optional advice
// such as "a forklift certificate"), but not one taken only from free text.
const ROMAN: Record<string, string> = { "1": "i", "2": "ii", "3": "iii", "4": "iv", i: "i", ii: "ii", iii: "iii", iv: "iv" };
/** Lower-case words; "NC2"/"N.C. II" become "nc_ii"; "driver's" becomes "driver". */
function credentialCanon(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\bN\.?\s?C\.?\s*-?\s*(IV|III|II|I|[1-4])(?![\p{L}\p{N}])/giu, (_m, lvl: string) => ` nc_${ROMAN[lvl.toLowerCase()]} `)
    .toLowerCase()
    .replace(/['’]s\b/g, "")
    .replace(/[^\p{L}\p{N}_]+/gu, " ")
    .trim();
}
const CREDENTIAL_NOUN = /\b([\p{L}\p{N}_]+)\s+(licen[cs]\w*|certif\w*|clearance\w*|eligib\w*|accredit\w*)/gu;
const NOUN_STEM = (noun: string) => (noun.startsWith("licen") ? "licen" : noun.startsWith("certif") ? "certif" : noun.slice(0, 6));
// Qualifiers that do not name a credential ("a certificate", "valid license").
const UNNAMED_QUALIFIER = new Set(["a", "an", "the", "any", "valid", "relevant", "recognized", "recognised", "official", "formal", "appropriate", "required", "necessary", "additional", "further", "own", "this", "that", "such", "or", "and", "of", "in", "for", "with", "to", "your", "their", "new", "updated", "current", "related", "tesda", "prc", "nbi", "nc_i", "nc_ii", "nc_iii", "nc_iv"]);

/** Credential keys named in a text; each key is a list of word stems that must all occur. */
function credentialKeys(text: string): string[][] {
  const t = credentialCanon(text);
  const keys: string[][] = [];
  for (const m of t.matchAll(/\b(tesda|prc|nbi|nc_i{1,3}|nc_iv)\b/g)) keys.push([m[1] as string]);
  if (/\bcivil service\b/.test(t)) keys.push(["civil", "service"]);
  for (const m of t.matchAll(CREDENTIAL_NOUN)) {
    const qualifier = m[1] as string;
    if (!UNNAMED_QUALIFIER.has(qualifier) && !/^\d+$/.test(qualifier)) keys.push([qualifier, NOUN_STEM(m[2] as string)]);
  }
  return keys;
}
function textHasKey(text: string, key: string[]): boolean {
  const words = credentialCanon(text).split(" ");
  return key.every((stem) => words.some((w) => w.startsWith(stem)));
}

/** Schema check, then grounding check against the exact input sent to the model. */
export function validateExplanation(raw: unknown, input: ExplanationInput): ValidationResult {
  const schemaErrors: string[] = [];
  const groundingErrors: string[] = [];
  let inventedPositive = 0;
  let inventedNegative = 0;
  let missedRequirementGaps = 0;
  let suggestionAsRequirement = 0;
  let credentialFromFreeText = 0;

  const o = (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : null) as Record<string, unknown> | null;
  if (!o) schemaErrors.push("output is not a JSON object");
  const get = (k: string) => (o ? o[k] : undefined);

  for (const k of ["headline", "narrative", "summary"]) {
    if (!isStr(get(k)) || !(get(k) as string).trim()) schemaErrors.push(`${k} must be a non-empty string`);
  }
  const strengthsRaw = get("strengths");
  const gapsRaw = get("gaps");
  if (!Array.isArray(strengthsRaw)) schemaErrors.push("strengths must be an array");
  if (!Array.isArray(gapsRaw)) schemaErrors.push("gaps must be an array");

  const strengths: StructuredExplanation["strengths"] = [];
  for (const [i, s] of (Array.isArray(strengthsRaw) ? strengthsRaw : []).entries()) {
    const so = s as Record<string, unknown>;
    if (!so || !isStr(so.statement) || !so.statement.trim() || !Array.isArray(so.evidence_ids) || so.evidence_ids.length === 0 || !so.evidence_ids.every(isStr)) {
      schemaErrors.push(`strengths[${i}] needs statement and non-empty evidence_ids`);
      continue;
    }
    strengths.push({ statement: so.statement.trim(), evidence_ids: so.evidence_ids as string[] });
  }

  const gaps: StructuredExplanation["gaps"] = [];
  for (const [i, g] of (Array.isArray(gapsRaw) ? gapsRaw : []).entries()) {
    const go = g as Record<string, unknown>;
    if (!go || !isStr(go.statement) || !go.statement.trim() || !isStr(go.requirement_id) || (go.status !== "unmet" && go.status !== "evidence_missing")) {
      schemaErrors.push(`gaps[${i}] needs statement, requirement_id and status unmet|evidence_missing`);
      continue;
    }
    gaps.push({ statement: go.statement.trim(), requirement_id: go.requirement_id, status: go.status });
  }

  const noGap = get("no_gap_statement");
  if (gaps.length === 0 && Array.isArray(gapsRaw) && gapsRaw.length === 0) {
    if (noGap !== NO_GAP_STATEMENT) schemaErrors.push(`with no gaps, no_gap_statement must be exactly "${NO_GAP_STATEMENT}"`);
  } else if (noGap !== null && noGap !== undefined && noGap !== "") {
    schemaErrors.push("no_gap_statement must be null when gaps are listed");
  }

  const suggestionsRaw = get("suggestions");
  if (suggestionsRaw !== undefined && suggestionsRaw !== null && (!Array.isArray(suggestionsRaw) || !suggestionsRaw.every(isStr))) {
    schemaErrors.push("suggestions must be an array of strings when present");
  }
  const suggestions = Array.isArray(suggestionsRaw) ? (suggestionsRaw.filter(isStr) as string[]) : [];

  const dq = get("data_quality_note");
  if (dq !== null && dq !== undefined && !isStr(dq)) schemaErrors.push("data_quality_note must be a string or null");
  const rec = get("recommendation");
  if (!RECOMMENDATIONS.includes(rec as (typeof RECOMMENDATIONS)[number])) schemaErrors.push(`recommendation must be one of ${RECOMMENDATIONS.join(", ")}`);

  // Grounding
  const evidenceById = new Map(input.candidate.evidence.map((e) => [e.id, e]));
  const reqById = new Map(input.job.requirements.map((r) => [r.id, r]));
  const candidateTexts = input.candidate.evidence
    .filter((e) => e.type === "skill" || e.type === "preferred_occupation" || e.type === "work_history_title" || e.type === "education_course")
    .map((e) => e.text);

  for (const s of strengths) {
    const unknown = s.evidence_ids.filter((eid) => !evidenceById.has(eid));
    if (unknown.length) {
      inventedPositive++;
      groundingErrors.push(`strength "${s.statement.slice(0, 60)}" cites unknown evidence ${unknown.join(",")}`);
    }
  }
  for (const g of gaps) {
    const req = reqById.get(g.requirement_id);
    if (!req) {
      inventedNegative++;
      groundingErrors.push(`gap "${g.statement.slice(0, 60)}" cites unknown requirement ${g.requirement_id}`);
      continue;
    }
    if (req.type === "skill" && candidateTexts.some((t) => sameThing(t, req.text))) {
      inventedNegative++;
      groundingErrors.push(`gap on ${req.id} "${req.text}" contradicts candidate evidence that lists it`);
    }
  }

  // A1 fix (2026-11-26): check for missing education and experience gaps
  for (const req of input.job.requirements) {
    if (req.type === "education") {
      const hasGap = gaps.some((g) => g.requirement_id === req.id);
      if (!hasGap) {
        // Find candidate education in evidence
        const candEdu = input.candidate.evidence.find((e) => e.type === "education_level");
        const candEduText = candEdu?.text ?? null;
        if (!requirementEducationMet(req.text, candEduText)) {
          missedRequirementGaps++;
          groundingErrors.push(`education requirement gap missing: requirement "${req.text}" but candidate has "${candEduText ?? "no information"}"`);
        }
      }
    } else if (req.type === "experience") {
      const hasGap = gaps.some((g) => g.requirement_id === req.id);
      if (!hasGap) {
        const requiredYears = Number(req.text.match(/(\d+)\s+year/i)?.[1] ?? 0);
        const candMonths = getExperienceMonths(input.candidate.evidence);
        if (!requirementExperienceMet(requiredYears, candMonths)) {
          missedRequirementGaps++;
          groundingErrors.push(`experience requirement gap missing: requirement "${req.text}" but candidate has ${candMonths} months`);
        }
      }
    }
  }
  for (const s of suggestions) {
    if (REQUIREMENT_WORDING.test(s)) {
      suggestionAsRequirement++;
      groundingErrors.push(`suggestion written as a requirement: "${s.slice(0, 60)}"`);
    }
  }
  // A3: credential named only in vacancy free text.
  const freeText = `${input.job.title ?? ""} ${input.job.description_summary ?? ""}`;
  const structuredTexts = [...input.job.requirements.map((r) => r.text), ...input.candidate.evidence.map((e) => e.text)];
  for (const s of suggestions) {
    const fromFreeText = credentialKeys(s).filter((k) => textHasKey(freeText, k) && !structuredTexts.some((t) => textHasKey(t, k)));
    if (fromFreeText.length) {
      credentialFromFreeText++;
      groundingErrors.push(`suggestion names a credential found only in the vacancy free text (${fromFreeText.map((k) => k.join(" ")).join(", ")}): "${s.slice(0, 60)}"`);
    }
  }

  // Pronoun rule (prompt v4.1): no gender is supplied, so none may be assumed.
  // Checked on every text the model wrote; any hit rejects the whole response.
  const wordingErrors: string[] = [];
  let genderedPronouns = 0;
  const texts: Array<[string, unknown]> = [
    ["headline", get("headline")], ["narrative", get("narrative")], ["summary", get("summary")],
    ["data_quality_note", dq], ["no_gap_statement", noGap],
    ...strengths.map((x, i) => [`strengths[${i}]`, x.statement] as [string, unknown]),
    ...gaps.map((x, i) => [`gaps[${i}]`, x.statement] as [string, unknown]),
    ...suggestions.map((x, i) => [`suggestions[${i}]`, x] as [string, unknown]),
  ];
  for (const [field, value] of texts) {
    if (!isStr(value)) continue;
    const hits = value.match(GENDERED_PRONOUNS) ?? [];
    if (hits.length) {
      genderedPronouns += hits.length;
      wordingErrors.push(`${field} uses gendered pronoun(s): ${[...new Set(hits.map((h) => h.toLowerCase()))].join(", ")}`);
    }
  }

  const report: ValidationReport = {
    schemaValid: schemaErrors.length === 0,
    grounded: groundingErrors.length === 0,
    schemaErrors,
    groundingErrors,
    inventedPositive,
    inventedNegative,
    missedRequirementGaps,
    suggestionAsRequirement,
    credentialFromFreeText,
    wordingValid: wordingErrors.length === 0,
    wordingErrors,
    genderedPronouns,
  };
  if (!report.schemaValid || !report.grounded || !report.wordingValid) return { ok: false, report };

  return {
    ok: true,
    report,
    value: {
      headline: (get("headline") as string).trim(),
      narrative: (get("narrative") as string).trim(),
      summary: (get("summary") as string).trim(),
      strengths,
      gaps,
      no_gap_statement: gaps.length === 0 ? NO_GAP_STATEMENT : null,
      suggestions,
      data_quality_note: isStr(dq) && dq.trim() ? dq.trim() : null,
      recommendation: rec as StructuredExplanation["recommendation"],
    },
  };
}

/** Flattens a validated explanation into the stored string arrays (strengths / gaps columns). */
export function toStoredLists(v: StructuredExplanation): { strengths: string[]; concerns: string[] } {
  return {
    strengths: v.strengths.map((s) => s.statement),
    concerns: v.gaps.length === 0 ? [NO_GAP_STATEMENT] : v.gaps.map((g) => `${g.statement} (${g.status === "unmet" ? "requirement not met" : "evidence missing"})`),
  };
}
