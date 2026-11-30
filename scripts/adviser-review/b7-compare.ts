// B7 before/after comparison. Reads two run folders' per-case files and computes,
// per model, the same metrics for both runs from the saved raw model outputs:
//   - as recorded at the time (the validator that ran)
//   - re-checked with the CURRENT validator (v4.1 rules) on the saved inputs, so
//     both runs are measured by the same rules
// Usage:
//   npx tsx --tsconfig tsconfig.standalone.json --import ./tests/test-env.ts scripts/adviser-review/b7-compare.ts <beforeRunFolder> <afterRunFolder> [out.md]
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { validateExplanation, type ExplanationInput } from "@/lib/matching/explanation-contract";
import { attemptCounts } from "./b7-summary";

const [beforeDir, afterDir, outFile] = process.argv.slice(2);
if (!beforeDir || !afterDir) {
  console.error("usage: b7-compare.ts <before> <after> [out.md]");
  process.exit(2);
}
const PRONOUNS = /\b(he|she|his|her|hers|him|himself|herself)\b/gi;

type Metrics = {
  scenarios: number; accepted: number; scoreOnly: number; responses: number;
  pronounUsesAccepted: number; acceptedWithPronoun: number; pronounUsesAllResponses: number;
  suggestionRejectionsAtTime: number; suggestionViolationsNow: number;
  formatErrors: number; invalidJson: number;
  inventedPositive: number; inventedNegative: number; scenariosWithInventedNegative: string[];
  missedRequirementGaps: number; scenariosWithMissedGaps: string[];
  promptVersion: string;
};

function textOf(raw: string | null): string {
  try {
    const v = JSON.parse(raw ?? "");
    return [v.headline, v.narrative, v.summary, v.data_quality_note, ...(v.strengths ?? []).map((s: any) => s?.statement), ...(v.gaps ?? []).map((g: any) => g?.statement), ...(v.suggestions ?? [])].filter((x) => typeof x === "string").join(" ");
  } catch { return ""; }
}

function measure(dir: string, modelFolder: string): Metrics | null {
  const d = path.join(dir, modelFolder);
  if (!existsSync(d)) return null;
  const m: Metrics = { scenarios: 0, accepted: 0, scoreOnly: 0, responses: 0, pronounUsesAccepted: 0, acceptedWithPronoun: 0, pronounUsesAllResponses: 0, suggestionRejectionsAtTime: 0, suggestionViolationsNow: 0, formatErrors: 0, invalidJson: 0, inventedPositive: 0, inventedNegative: 0, scenariosWithInventedNegative: [], missedRequirementGaps: 0, scenariosWithMissedGaps: [], promptVersion: "" };
  for (const f of readdirSync(d).filter((x) => x.endsWith(".json")).sort()) {
    const r = JSON.parse(readFileSync(path.join(d, f), "utf8"));
    if (r.outcome === "NOT RUN") continue;
    m.scenarios++;
    m.promptVersion = r.prompt_version;
    if (r.outcome === "explanation") m.accepted++;
    if (r.outcome === "score-only") m.scoreOnly++;
    const input = { job: r.minimized_vacancy_input, candidate: r.minimized_candidate_input, scores: { overall: r.score?.transformed ?? 0 } } as ExplanationInput;
    let neg = 0;
    let missed = 0;
    for (const a of r.attempts) {
      if (a.outcome === "http_error") continue;
      m.responses++;
      if (a.outcome === "invalid_json") m.invalidJson++;
      if (a.schema_valid === false) m.formatErrors++;
      m.inventedPositive += a.invented_positive ?? 0;
      // Missed education/experience gaps are counted apart from invented negatives (2026-11-27).
      const c = attemptCounts(a);
      m.inventedNegative += c.inventedNegative;
      neg += c.inventedNegative;
      m.missedRequirementGaps += c.missedGaps;
      missed += c.missedGaps;
      if ((a.grounding_errors ?? []).some((e: string) => e.startsWith("suggestion written as a requirement"))) m.suggestionRejectionsAtTime++;
      m.pronounUsesAllResponses += (textOf(a.raw_model_output).match(PRONOUNS) ?? []).length;
      try {
        const now = validateExplanation(JSON.parse(a.raw_model_output), input).report;
        if (now.suggestionAsRequirement > 0) m.suggestionViolationsNow++;
      } catch { /* invalid JSON already counted */ }
    }
    if (neg > 0) m.scenariosWithInventedNegative.push(r.scenario);
    if (missed > 0) m.scenariosWithMissedGaps.push(r.scenario);
    if (r.outcome === "explanation") {
      const ok = [...r.attempts].reverse().find((a: any) => a.outcome === "ok");
      const hits = (textOf(ok?.raw_model_output ?? null).match(PRONOUNS) ?? []).length;
      m.pronounUsesAccepted += hits;
      if (hits) m.acceptedWithPronoun++;
    }
  }
  return m;
}

const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : "—");
const lines: string[] = [];
lines.push(`# B7 before/after comparison`, "", `Before: \`${beforeDir}\``, `After: \`${afterDir}\``, "", "Counts per model; denominators in brackets. \"Responses\" = model replies excluding HTTP errors (retries included).", "");
for (const model of ["openai_gpt-oss-120b", "openai_gpt-oss-20b"]) {
  const b = measure(beforeDir, model);
  const a = measure(afterDir, model);
  if (!b || !a) { lines.push(`## ${model}: missing in one run`, ""); continue; }
  lines.push(`## ${model.replace("openai_", "")}`, "", `Prompt: before ${b.promptVersion}, after ${a.promptVersion}`, "", "| Metric | Before | After |", "|---|---|---|");
  const row = (name: string, x: string, y: string) => lines.push(`| ${name} | ${x} | ${y} |`);
  row("Scenarios run", `${b.scenarios}`, `${a.scenarios}`);
  row("Accepted explanations", `${b.accepted} [${b.scenarios}]`, `${a.accepted} [${a.scenarios}]`);
  row("Score-only rate", `${b.scoreOnly}/${b.scenarios} (${pct(b.scoreOnly, b.scenarios)})`, `${a.scoreOnly}/${a.scenarios} (${pct(a.scoreOnly, a.scenarios)})`);
  row("Accepted explanations using a gendered pronoun", `${b.acceptedWithPronoun} [${b.accepted}]`, `${a.acceptedWithPronoun} [${a.accepted}]`);
  row("Gendered pronoun uses in accepted explanations", `${b.pronounUsesAccepted}`, `${a.pronounUsesAccepted}`);
  row("Gendered pronoun uses in all responses (incl. rejected)", `${b.pronounUsesAllResponses} [${b.responses} responses]`, `${a.pronounUsesAllResponses} [${a.responses} responses]`);
  row("Suggestion rejections (validator at the time)", `${b.suggestionRejectionsAtTime} [${b.responses}]`, `${a.suggestionRejectionsAtTime} [${a.responses}]`);
  row("Suggestion violations under the current (v4.1) rule", `${b.suggestionViolationsNow} [${b.responses}]`, `${a.suggestionViolationsNow} [${a.responses}]`);
  row("Format (schema-invalid) responses", `${b.formatErrors} [${b.responses}]`, `${a.formatErrors} [${a.responses}]`);
  row("Invalid JSON", `${b.invalidJson}`, `${a.invalidJson}`);
  row("Invented positive claims", `${b.inventedPositive}`, `${a.inventedPositive}`);
  row("Invented negative claims (scenarios)", `${b.inventedNegative} (${b.scenariosWithInventedNegative.join(", ") || "none"})`, `${a.inventedNegative} (${a.scenariosWithInventedNegative.join(", ") || "none"})`);
  row("Missed requirement gaps (scenarios)", `${b.missedRequirementGaps} (${b.scenariosWithMissedGaps.join(", ") || "none"})`, `${a.missedRequirementGaps} (${a.scenariosWithMissedGaps.join(", ") || "none"})`);
  lines.push("");
}
lines.push("Notes: the before run's validator did not check pronouns and used the shorter suggestion word list; \"under the current rule\" re-checks the saved raw outputs with the v4.1 validator for a like-for-like comparison. Invented-claim counts are as recorded by each run's validator (the grounding rules did not change between runs).");
const out = lines.join("\n") + "\n";
if (outFile) writeFileSync(outFile, out);
console.log(out);
