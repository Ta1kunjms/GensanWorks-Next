// Adviser review 2026-11, item A5 (R021, R045, R050): display labels and one
// set of band thresholds. Static source checks + pure function checks.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { matchScoreBand, MATCH_SCORE_BAND_LABEL } from "@/lib/matching/score-bands";
import { calibrateScore } from "@/lib/matching/scoring-engine";

const read = (p: string) => readFileSync(p, "utf8");
const SCREENS = [
  "app/admin/matching/[job_id]/page.tsx",
  "app/employer/matching/[job_id]/page.tsx",
  "app/admin/audit/page.tsx",
];

describe("A5 match-score band labels", () => {
  it("labels say 'match-score band', never 'confidence'", () => {
    assert.equal(MATCH_SCORE_BAND_LABEL.high, "High match-score band");
    assert.equal(MATCH_SCORE_BAND_LABEL.medium, "Medium match-score band");
    assert.equal(MATCH_SCORE_BAND_LABEL.low, "Low match-score band");
    for (const f of SCREENS) {
      const s = read(f);
      assert.ok(!/(High|Medium|Low) Confidence/.test(s), `${f} still shows a confidence label`);
      assert.ok(!/>\s*Calibrated( Score)?\s*</.test(s), `${f} still shows "Calibrated"`);
      assert.ok(!/Calibrated Scores\./.test(s), `${f} still says "Calibrated Scores."`);
    }
  });

  it("every screen and API uses the engine thresholds (80/60), not 72/48", () => {
    for (const f of [
      ...SCREENS,
      "app/api/admin/matching/[job_id]/route.ts",
      "app/api/admin/audit/bias/route.ts",
    ]) {
      assert.ok(!/>= 72 \? "high"/.test(read(f)), `${f} still uses 72/48`);
    }
    assert.equal(matchScoreBand(79.99), "medium");
    assert.equal(matchScoreBand(80), "high");
    assert.equal(matchScoreBand(59.99), "low");
    assert.equal(matchScoreBand(60), "medium");
  });

  it("the engine's band equals matchScoreBand of its own transformed score", () => {
    for (const raw of [0, 0.2, 0.4, 0.44, 0.5, 0.538, 0.539, 0.6, 1]) {
      const c = calibrateScore(raw);
      assert.equal(c.confidence_band, matchScoreBand(c.final_score));
    }
  });
});
