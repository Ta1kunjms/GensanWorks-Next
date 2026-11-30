// Recomputes the summary of every B7 run folder from the stored per-case JSON.
// No model or API calls; per-case files are only read, never written.
// The original summary.json / SUMMARY.md stay unchanged; the recomputed summary
// is written next to them as summary-recomputed-<date>.json / SUMMARY-recomputed-<date>.md,
// and an overview (old vs new counts for each run) as B7-runs/RECOMPUTE-<date>.md.
// Folders marked *-INTERRUPTED-NOT-EVIDENCE are reported in the overview only
// (nothing is written into them).
//
// Usage:
//   npx tsx --tsconfig tsconfig.standalone.json scripts/adviser-review/b7-recompute-summaries.ts [runsDir]
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

import { SCENARIOS } from "./b7-scenarios";
import { renderSummary, summaryRow, type CaseRecord, type SummaryRow } from "./b7-summary";

const RUNS = process.argv[2] ?? path.join("manuscript-deliverables", "adviser-review", "B7-runs");
const DATE = new Date().toISOString().slice(0, 10);
const COMPARED: Array<keyof SummaryRow> = ["outcome", "verdict", "responses", "http_errors", "retries", "invalid_json", "schema_invalid", "ungrounded", "pronoun_rejected", "suggestion_rejected", "invented_positive", "final_attempt", "human_flags"];

const overview: string[] = [
  `# B7 summaries recomputed ${DATE} (counter split: missed requirement gaps)`,
  "",
  "Recomputed from the stored per-case JSON with no model or API calls. Per-case files were read only.",
  "\"Education/experience requirement gap missing\" errors were counted as invented negative claims by the validator from commit `da1f07e` (A1, 2026-11-26) until the split; a missing gap claims or implies that a requirement was met, so it is now counted separately as a missed requirement gap. Runs recorded before A1 had no such check, so their counts do not change.",
  "",
  "| Run | Model | Scenarios | Invented negative (old) | Invented negative (new) | Missed requirement gaps (new) | Scenarios with missed gaps | Other fields identical to stored summary |",
  "|---|---|---|---|---|---|---|---|",
];

for (const run of readdirSync(RUNS).filter((d) => statSync(path.join(RUNS, d)).isDirectory()).sort()) {
  const dir = path.join(RUNS, run);
  const interrupted = run.includes("INTERRUPTED");
  const oldPath = path.join(dir, "summary.json");
  const old: SummaryRow[] | null = existsSync(oldPath) ? JSON.parse(readFileSync(oldPath, "utf8")) : null;

  const records: CaseRecord[] = [];
  for (const m of readdirSync(dir).filter((d) => d.startsWith("openai_") && statSync(path.join(dir, d)).isDirectory()).sort()) {
    for (const f of readdirSync(path.join(dir, m)).filter((x) => x.endsWith(".json"))) {
      records.push(JSON.parse(readFileSync(path.join(dir, m, f), "utf8")));
    }
  }
  // Same order as the stored summary (else scenario order of b7-scenarios.ts).
  const key = (r: { model: string; scenario: string }) => `${r.model}|${r.scenario}`;
  const order = new Map((old ?? []).map((r, i) => [key(r), i]));
  const sIdx = (id: string) => SCENARIOS.findIndex((s) => s.id === id);
  records.sort((a, b) => (order.get(key(a)) ?? 1e6 + sIdx(a.scenario)) - (order.get(key(b)) ?? 1e6 + sIdx(b.scenario)) || a.model.localeCompare(b.model));
  const rows = records.map(summaryRow);
  const models = [...new Set(rows.map((r) => r.model))];

  for (const model of models) {
    const mine = rows.filter((r) => r.model === model);
    const olds = (old ?? []).filter((r) => r.model === model);
    const oldNeg = old ? String(olds.reduce((a, r) => a + (r.invented_negative ?? 0), 0)) : "— (no stored summary)";
    const newNeg = mine.reduce((a, r) => a + r.invented_negative, 0);
    const missed = mine.reduce((a, r) => a + r.missed_requirement_gaps, 0);
    const withMissed = mine.filter((r) => r.missed_requirement_gaps > 0).map((r) => `${r.scenario} (${r.missed_requirement_gaps})`).join(", ") || "none";
    let same = "— (no stored summary)";
    if (old) {
      const diffs: string[] = [];
      if (olds.length !== mine.length) diffs.push(`row count ${olds.length} vs ${mine.length}`);
      for (const o of olds) {
        const n = mine.find((r) => r.scenario === o.scenario);
        if (!n) { diffs.push(`${o.scenario} missing`); continue; }
        for (const k of COMPARED) if (k in o && String(o[k]) !== String(n[k])) diffs.push(`${o.scenario}.${k} ${o[k]}→${n[k]}`);
      }
      same = diffs.length ? `NO: ${diffs.join("; ")}` : "yes";
    }
    overview.push(`| ${run} | ${model} | ${mine.length} | ${oldNeg} | ${newNeg} | ${missed} | ${withMissed} | ${same} |`);
  }

  if (interrupted || records.length === 0) continue;
  const promptVersions = [...new Set(records.map((r) => r.prompt_version).filter(Boolean))].join(", ");
  const oldMd = existsSync(path.join(dir, "SUMMARY.md")) ? readFileSync(path.join(dir, "SUMMARY.md"), "utf8") : "";
  const oldHeader = oldMd.split("\n").find((l) => l.startsWith("Prompt ")) ?? `Prompt ${promptVersions}.`;
  const { md } = renderSummary(rows, {
    runStamp: run,
    models,
    headerLines: [
      `**Recomputed ${DATE} from the stored per-case files (no model calls).** The original SUMMARY.md and summary.json in this folder are unchanged. Change: missed education/experience requirement gaps are counted separately and no longer as invented negative claims.`,
      "",
      oldHeader,
    ],
  });
  writeFileSync(path.join(dir, `summary-recomputed-${DATE}.json`), JSON.stringify(rows, null, 2));
  writeFileSync(path.join(dir, `SUMMARY-recomputed-${DATE}.md`), md);
}

writeFileSync(path.join(RUNS, `RECOMPUTE-${DATE}.md`), overview.join("\n") + "\n");
console.log(overview.join("\n"));
