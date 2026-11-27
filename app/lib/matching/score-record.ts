// One stored score definition for job_match_scores (adviser review Round 2, F4).
// Both batch ranking (persistence-engine.ts) and single-pair matching (agent.ts)
// store exactly these fields with the same meaning. Pure module.
//
//   utility_score, suitability_score   transformed match score (0-100, 2 dp) — what screens show
//   grade                              from the transformed score (after the title cap)
//   dimension_scores.raw_utility_score weighted composite x 100, before the transform
//   dimension_scores.transformed_score same as utility_score (explicit copy)
//   dimension_scores.match_score_band  high / medium / low (80 / 60)
//   dimension_scores.score_version     MATCHING_SCORE_VERSION (default 2.0.0)
//   dimension_scores.score_definition  "v2-transformed" marks rows written under this definition;
//                                      rows without it are legacy (written before 2026-11-23)
//   dimension_scores.scoring_path      "batch" | "single_pair"
//   dimension_scores.skill_fit_method  how f1 was computed (see F6)

export const SCORE_DEFINITION = "v2-transformed";

export function currentScoreVersion(env: Record<string, string | undefined> = process.env): string {
  return env.MATCHING_SCORE_VERSION ?? "2.0.0";
}

type ScoreLike = {
  utility_score: number; // raw composite x 100 (computeUtilityScore)
  final_score: number; // transformed, after cap
  grade: string;
  confidence_band: "low" | "medium" | "high";
  explanation?: { skill_fit_method?: string };
};

export function buildScoreRecord(result: ScoreLike, scoringPath: "batch" | "single_pair") {
  return {
    utility_score: result.final_score,
    suitability_score: result.final_score,
    grade: result.grade,
    dimension: {
      raw_utility_score: result.utility_score,
      transformed_score: result.final_score,
      match_score_band: result.confidence_band,
      score_version: currentScoreVersion(),
      score_definition: SCORE_DEFINITION,
      scoring_path: scoringPath,
      skill_fit_method: result.explanation?.skill_fit_method ?? null,
    },
  };
}

/**
 * Adviser review Round 3, A2 (2026-11-27): single-pair rows written before
 * prompt v4.2 may hold the model's "recommendation" label (Strong/Possible/
 * Weak fit, Flag for review) in dimension_scores. Stored rows are left as they
 * are; this drops the label wherever dimension_scores leave the server or are
 * copied, so only the deterministic grade and band reach a screen.
 */
export function omitModelRecommendation<T>(dimensionScores: T): T {
  if (!dimensionScores || typeof dimensionScores !== "object" || Array.isArray(dimensionScores)) return dimensionScores;
  if (!("recommendation" in dimensionScores)) return dimensionScores;
  const rest: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(dimensionScores)) if (k !== "recommendation") rest[k] = v;
  return rest as T;
}
