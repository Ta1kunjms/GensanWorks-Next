// Server-side status transition rules (adviser review Round 2, F2).
// Pure module, unit-tested in tests/adviser-f2-integrity.test.ts.
//
// Applications: pending -> reviewed -> shortlisted -> interview, and hired /
// rejected from any open state. Employers move forward only and never out of
// a final state (hired, rejected, withdrawn). A job seeker may only withdraw
// an open application. PESO admins may make any change (staff correction);
// every change is still validated against the known status list.
// Referrals (stored lowercase): referred -> interview -> hired / rejected;
// withdrawn is set by PESO admins only.
// Hiring outcomes are not a state machine: employer_hiring_outcomes is an
// append-only log of decisions whose values are limited by a database CHECK.
// Setting the same status again is allowed (idempotent double click).

export type ActorRole = "admin" | "employer" | "jobseeker";

export const APPLICATION_STATUSES = ["pending", "reviewed", "shortlisted", "interview", "hired", "rejected", "withdrawn"] as const;
export const REFERRAL_STATUSES = ["referred", "interview", "hired", "rejected", "withdrawn"] as const;

const APPLICATION_OPEN_ORDER = ["pending", "reviewed", "shortlisted", "interview"];
const FINAL = new Set(["hired", "rejected", "withdrawn"]);

/** Accepts legacy spellings: "under_review" (bulk status route) is "reviewed". */
export function normalizeApplicationStatus(value: string | null | undefined): string {
  const v = String(value ?? "").trim().toLowerCase();
  return v === "under_review" ? "reviewed" : v;
}

export type TransitionResult = { ok: true } | { ok: false; error: string };

function refuse(kind: string, from: string, to: string, role: ActorRole): TransitionResult {
  return { ok: false, error: `A ${role} cannot change ${kind} status from "${from || "none"}" to "${to}".` };
}

export function checkApplicationTransition(role: ActorRole, fromRaw: string | null | undefined, toRaw: string): TransitionResult {
  const from = normalizeApplicationStatus(fromRaw) || "pending";
  const to = normalizeApplicationStatus(toRaw);
  if (!(APPLICATION_STATUSES as readonly string[]).includes(to)) return { ok: false, error: `Unknown application status "${toRaw}".` };
  if (from === to) return { ok: true };
  if (role === "admin") return { ok: true };
  if (FINAL.has(from)) return refuse("application", from, to, role);
  if (role === "jobseeker") return to === "withdrawn" ? { ok: true } : refuse("application", from, to, role);
  // employer
  if (to === "hired" || to === "rejected") return { ok: true };
  const a = APPLICATION_OPEN_ORDER.indexOf(from);
  const b = APPLICATION_OPEN_ORDER.indexOf(to);
  return a >= 0 && b > a ? { ok: true } : refuse("application", from, to, role);
}

const REFERRAL_EMPLOYER: Record<string, string[]> = {
  referred: ["interview", "hired", "rejected"],
  interview: ["hired", "rejected"],
  hired: [],
  rejected: [],
  withdrawn: [],
};

export function checkReferralTransition(role: ActorRole, fromRaw: string | null | undefined, toRaw: string): TransitionResult {
  const from = String(fromRaw ?? "").trim().toLowerCase();
  const to = String(toRaw ?? "").trim().toLowerCase();
  if (!(REFERRAL_STATUSES as readonly string[]).includes(to)) return { ok: false, error: `Unknown referral status "${toRaw}".` };
  if (from === to) return { ok: true };
  if (role === "admin") return { ok: true };
  if (role === "employer") return (REFERRAL_EMPLOYER[from] ?? []).includes(to) ? { ok: true } : refuse("referral", from, to, role);
  return refuse("referral", from, to, role);
}
