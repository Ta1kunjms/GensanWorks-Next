// Matching eligibility (adviser review 2026-11, item A1).
//
// Only job seekers who marked themselves "Actively Looking" enter a candidate
// pool or receive a match score. The other stored values are excluded:
//   - "open"        (Open to Offers) -> excluded from matching
//   - "not_looking" (Not Currently Looking) -> excluded from matching
//   - NULL / anything else -> excluded (fail-closed)
// The live CHECK constraint allows only the three values above.
//
// No server-only imports here, so the rule can be unit-tested directly.

export const JOB_SEEKING_STATUS_VALUES = ["actively_looking", "open", "not_looking"] as const;
export type JobSeekingStatus = (typeof JOB_SEEKING_STATUS_VALUES)[number];

export const MATCHING_ELIGIBLE_SEEKING_STATUS: JobSeekingStatus = "actively_looking";

export type MatchingEligibilityInput = {
  is_active?: boolean | null;
  consent_given_at?: string | null;
  job_seeking_status?: string | null;
};

/** Same rule as the DataFetcher database filter, for a single loaded profile. */
export function isEligibleForMatching(profile: MatchingEligibilityInput | null | undefined): boolean {
  if (!profile) return false;
  return (
    profile.is_active === true &&
    typeof profile.consent_given_at === "string" &&
    profile.consent_given_at.length > 0 &&
    profile.job_seeking_status === MATCHING_ELIGIBLE_SEEKING_STATUS
  );
}
