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
