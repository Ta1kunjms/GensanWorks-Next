import "server-only";
import { supabaseAdmin } from "@/lib/supabase";
import type { AnonymizableRole } from "@/lib/account-anonymization";

// Stage-2 anonymization of records that reference the user outside the profile
// row (owner decision 2026-11-24, adviser review Round 2 F1):
//   - work history: company name, company address (owner decision 2026-11-24)
//     and responsibilities cleared (position, months kept)
//   - education: school name cleared (level, course, years kept)
//   - messages the user sent: text replaced with "[removed]"; rows kept so threads stay intact
//   - job_match_scores: the user's rows deleted (includes AI explanations)
//   - applications, referrals, referral slips: kept for PESO statistics
// Idempotent: a second run changes nothing new.

export const REMOVED_MESSAGE_TEXT = "[removed]";

export type RelatedCleanupCounts = {
  experienceRows: number;
  educationRows: number;
  messagesReplaced: number;
  matchScoresDeleted: number;
};

export async function anonymizeRelatedRecords(role: AnonymizableRole, userId: string): Promise<RelatedCleanupCounts> {
  const counts: RelatedCleanupCounts = { experienceRows: 0, educationRows: 0, messagesReplaced: 0, matchScoresDeleted: 0 };

  const messages = await supabaseAdmin
    .from("messages")
    .update({ content: REMOVED_MESSAGE_TEXT })
    .eq("sender_id", userId)
    .select("id");
  if (messages.error) throw new Error("message anonymization failed");
  counts.messagesReplaced = messages.data?.length ?? 0;

  if (role !== "jobseeker") return counts;

  const experience = await supabaseAdmin
    .from("jobseeker_experience")
    .update({ company_name: null, address: null, responsibilities: null })
    .eq("jobseeker_id", userId)
    .select("id");
  if (experience.error) throw new Error("work history anonymization failed");
  counts.experienceRows = experience.data?.length ?? 0;

  const education = await supabaseAdmin
    .from("jobseeker_education")
    .update({ school_name: null })
    .eq("jobseeker_id", userId)
    .select("id");
  if (education.error) throw new Error("education anonymization failed");
  counts.educationRows = education.data?.length ?? 0;

  const scores = await supabaseAdmin
    .from("job_match_scores")
    .delete()
    .eq("jobseeker_id", userId)
    .select("id");
  if (scores.error) throw new Error("match score removal failed");
  counts.matchScoresDeleted = scores.data?.length ?? 0;

  return counts;
}
