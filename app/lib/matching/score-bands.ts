// Match-score bands (adviser review 2026-11, item A5; R021, R045, R050).
// One source for the thresholds used by the scoring engine and every screen.
// Pure module (safe to import from client components).
//
// The band describes where the transformed match score falls. It is NOT a
// statistical confidence. The stored field keeps its historical name
// (confidence_band) so no database column or API field is renamed.

export const MATCH_SCORE_BAND_HIGH_MIN = 80;
export const MATCH_SCORE_BAND_MEDIUM_MIN = 60;

export type MatchScoreBand = "low" | "medium" | "high";

/** Band for a transformed match score on the 0–100 scale (classified on the 2-decimal rounded score). */
export function matchScoreBand(transformedScore: number): MatchScoreBand {
  if (transformedScore >= MATCH_SCORE_BAND_HIGH_MIN) return "high";
  if (transformedScore >= MATCH_SCORE_BAND_MEDIUM_MIN) return "medium";
  return "low";
}

export const MATCH_SCORE_BAND_LABEL: Record<MatchScoreBand, string> = {
  high: "High match-score band",
  medium: "Medium match-score band",
  low: "Low match-score band",
};

/** Display name for the 0–100 score after the sigmoid transform. */
export const TRANSFORMED_SCORE_LABEL = "Transformed match score";
