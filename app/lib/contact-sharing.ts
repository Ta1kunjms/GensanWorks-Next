import { supabaseAdmin } from "@/lib/supabase";
import { getMatchingReportSentAt } from "@/lib/matching/report-sent";

// Contact sharing for matched job seekers (adviser review 2026-11, item A2).
//
// An employer may see a MATCHED job seeker's name, email and phone only when
//   (a) the match is for one of that employer's own vacancies,
//   (b) the PESO Administrator has sent the match report for that vacancy, and
//   (c) the job seeker turned on share_contact_with_matched_employers.
// Applicants and referred job seekers are handled separately (employerMayView
// in the public profile route) and are unchanged.
//
// Before migration 20261114120000 is applied the consent column does not exist;
// every lookup then fails closed (consent = false, contact withheld).

export const CONTACT_CONSENT_COLUMN = "share_contact_with_matched_employers";
export const CONTACT_CONSENT_AT_COLUMN = "share_contact_consent_at";

/** jobseekerId -> consent flag. Missing ids, query errors and a missing column all mean false. */
export async function getContactSharingConsent(jobseekerIds: string[]): Promise<Map<string, boolean>> {
  const consent = new Map<string, boolean>();
  if (jobseekerIds.length === 0) return consent;
  const { data, error } = await supabaseAdmin
    .from("jobseekers")
    .select(`id, ${CONTACT_CONSENT_COLUMN}`)
    .in("id", jobseekerIds);
  if (error) {
    // Error code only: no personal data in logs.
    console.warn("[contact-sharing] consent lookup failed; withholding contact details", { code: error.code });
    return consent;
  }
  for (const row of (data ?? []) as Array<Record<string, unknown>>) {
    consent.set(String(row.id), row[CONTACT_CONSENT_COLUMN] === true);
  }
  return consent;
}

/**
 * True when jobseekerId was matched to one of employerId's vacancies, PESO has
 * sent that vacancy's match report, and the job seeker consented to sharing.
 */
export async function employerMayViewMatchedCandidate(employerId: string, jobseekerId: string): Promise<boolean> {
  const { data: jobs, error: jobsError } = await supabaseAdmin
    .from("jobs")
    .select("id")
    .eq("employer_id", employerId);
  if (jobsError || !jobs || jobs.length === 0) return false;

  const jobIds = jobs.map((j: { id: string }) => j.id);
  const { data: scores, error: scoresError } = await supabaseAdmin
    .from("job_match_scores")
    .select("job_id")
    .eq("jobseeker_id", jobseekerId)
    .in("job_id", jobIds);
  if (scoresError || !scores || scores.length === 0) return false;

  const matchedJobIds = Array.from(new Set(scores.map((s: { job_id: string }) => String(s.job_id))));
  const sent = await getMatchingReportSentAt(matchedJobIds);
  if (sent.size === 0) return false;

  const consent = await getContactSharingConsent([jobseekerId]);
  return consent.get(jobseekerId) === true;
}
