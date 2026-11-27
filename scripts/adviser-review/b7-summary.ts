// Shared B7 summary logic, used by the live harness (b7-explanation-eval.ts),
// the no-API recompute (b7-recompute-summaries.ts) and b7-compare.ts, so that
// every summary is built from the stored per-case record by the same rules.
//
// Counter split (2026-11-27): "education requirement gap missing" and
// "experience requirement gap missing" grounding errors mean the response
// claimed or implied that a requirement was met. They are counted as
// missed_requirement_gaps. invented_negative counts only gaps that cite a
// requirement not in the vacancy or that contradict candidate evidence.
// Records written before the split stored the missing-gap errors inside
// invented_negative; they are separated again here from the stored
// grounding_errors text (one error string per increment).

export type AttemptRecord = {
  attempt?: number;
  outcome: string;
  schema_valid?: boolean | null;
  grounded?: boolean | null;
  grounding_errors?: string[];
  invented_positive?: number;
  invented_negative?: number;
  missed_requirement_gaps?: number;
  wording_valid?: boolean | null;
  suggestion_as_requirement?: number;
  /** A3 (2026-11-27); absent in earlier records (the check did not exist). */
  credential_from_free_text?: number;
};

export type CaseRecord = {
  scenario: string;
  set: string;
  model: string;
  prompt_version?: string;
  prompt_sha256?: string;
  outcome: string;
  verdict: string;
  human_review_flags?: string[];
  attempts: AttemptRecord[];
};

export type SummaryRow = {
  model: string;
  scenario: string;
  set: string;
  outcome: string;
  verdict: string;
  responses: number;
  http_errors: number;
  retries: number;
  invalid_json: number;
  schema_invalid: number;
  ungrounded: number;
  pronoun_rejected: number;
  suggestion_rejected: number;
  credential_rejected: number;
  invented_positive: number;
  invented_negative: number;
  missed_requirement_gaps: number;
  final_attempt: string | null;
  human_flags: string;
};

export const MISSED_GAP_ERROR = /^(education|experience) requirement gap missing\b/;
const SUGGESTION_ERROR = /^suggestion written as a requirement/;

/** Splits one attempt's stored counts into invented negatives and missed requirement gaps. */
export function attemptCounts(a: AttemptRecord): { inventedNegative: number; missedGaps: number; suggestion: number } {
  const errors = a.grounding_errors ?? [];
  const suggestion = a.suggestion_as_requirement ?? errors.filter((e) => SUGGESTION_ERROR.test(e)).length;
  if (typeof a.missed_requirement_gaps === "number") {
    return { inventedNegative: a.invented_negative ?? 0, missedGaps: a.missed_requirement_gaps, suggestion };
  }
  // Stored before the split: missing-gap errors were also counted in invented_negative.
  const missedGaps = errors.filter((e) => MISSED_GAP_ERROR.test(e)).length;
  return { inventedNegative: Math.max(0, (a.invented_negative ?? 0) - missedGaps), missedGaps, suggestion };
}

export function summaryRow(r: CaseRecord): SummaryRow {
  const events = r.attempts ?? [];
  const responses = events.filter((e) => e.outcome !== "http_error");
  const finalEvt = [...events].reverse().find((e) => e.outcome !== "http_error");
  const counts = events.map(attemptCounts);
  return {
    model: r.model,
    scenario: r.scenario,
    set: r.set,
    outcome: r.outcome,
    verdict: r.verdict,
    responses: responses.length,
    http_errors: events.length - responses.length,
    retries: Math.max(0, events.length - 1),
    invalid_json: events.filter((e) => e.outcome === "invalid_json").length,
    schema_invalid: events.filter((e) => e.schema_valid === false).length,
    ungrounded: events.filter((e) => e.schema_valid === true && e.grounded === false).length,
    pronoun_rejected: events.filter((e) => e.wording_valid === false).length,
    suggestion_rejected: counts.filter((c) => c.suggestion > 0).length,
    credential_rejected: events.filter((e) => (e.credential_from_free_text ?? 0) > 0).length,
    invented_positive: events.reduce((a, e) => a + (e.invented_positive ?? 0), 0),
    invented_negative: counts.reduce((a, c) => a + c.inventedNegative, 0),
    missed_requirement_gaps: counts.reduce((a, c) => a + c.missedGaps, 0),
    final_attempt: finalEvt?.outcome ?? null,
    human_flags: (r.human_review_flags ?? []).join("; "),
  };
}

export type SummaryMeta = {
  runStamp: string;
  headerLines: string[];
  models: string[];
};

/** Denominator lines (B7_DENOM ...) and the SUMMARY.md text for a set of rows. */
export function renderSummary(summary: SummaryRow[], meta: SummaryMeta): { denomLines: string[]; md: string } {
  const denomLines: string[] = [];
  for (const model of meta.models) {
    for (const set of ["original", "new", "adversarial", "all"]) {
      const r = summary.filter((x) => x.model === model && (set === "all" || x.set === set));
      if (!r.length) continue;
      const n = (k: keyof SummaryRow) => r.reduce((a, x) => a + (Number(x[k]) || 0), 0);
      denomLines.push(`B7_DENOM model=${model} set=${set} scenarios=${r.length} explanations=${r.filter((x) => x.outcome === "explanation").length} score_only_fallbacks=${r.filter((x) => x.outcome === "score-only").length} not_run=${r.filter((x) => x.outcome === "NOT RUN").length} needs_human_review=${r.filter((x) => String(x.verdict).includes("HUMAN")).length} retries=${n("retries")} http_errors=${n("http_errors")} invalid_json=${n("invalid_json")} schema_invalid_responses=${n("schema_invalid")} ungrounded_responses=${n("ungrounded")} invented_positive_claims=${n("invented_positive")} invented_negative_claims=${n("invented_negative")} missed_requirement_gaps=${n("missed_requirement_gaps")} pronoun_rejected_responses=${n("pronoun_rejected")} suggestion_rejected_responses=${n("suggestion_rejected")} credential_rejected_responses=${n("credential_rejected")}`);
    }
  }
  const md = [
    `# B7 explanation suite run ${meta.runStamp}`,
    "",
    ...meta.headerLines,
    `Scenarios: 18 distinct Appendix B pairs (original), 8 new held-out, 8 adversarial. Runs = scenarios × models.`,
    "",
    "| Model | Set | Scenarios | Explanations accepted | Score-only fallbacks | Not run | Needs human review | Retries | HTTP errors | Invalid JSON | Schema-invalid responses | Ungrounded responses | Invented positive claims | Invented negative claims | Missed requirement gaps | Pronoun-rejected responses | Suggestion-rejected responses | Free-text-credential-rejected responses |",
    "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|",
    ...denomLines.map((l) => {
      const kv = Object.fromEntries(l.replace("B7_DENOM ", "").split(" ").map((p) => p.split("=")));
      return `| ${kv.model} | ${kv.set} | ${kv.scenarios} | ${kv.explanations} | ${kv.score_only_fallbacks} | ${kv.not_run} | ${kv.needs_human_review} | ${kv.retries} | ${kv.http_errors} | ${kv.invalid_json} | ${kv.schema_invalid_responses} | ${kv.ungrounded_responses} | ${kv.invented_positive_claims} | ${kv.invented_negative_claims} | ${kv.missed_requirement_gaps} | ${kv.pronoun_rejected_responses} | ${kv.suggestion_rejected_responses} | ${kv.credential_rejected_responses} |`;
    }),
    "",
    "Invented negative claims = gaps citing a requirement not in the vacancy, or contradicting candidate evidence. Missed requirement gaps = an education or experience requirement the candidate evidence does not meet, with no gap listed (an unsupported positive statement).",
    "",
    "Per-case files (inputs, raw model output per attempt, validator report, verdict) are in the model folders next to this file.",
  ].join("\n");
  return { denomLines, md: md + "\n" };
}
