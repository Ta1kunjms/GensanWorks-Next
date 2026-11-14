// Prototype marking for generated referral documents (adviser review
// 2026-11, item A6; R101). Pure module, usable in client components.
//
// ON by default. Only the exact string "false" in
// NEXT_PUBLIC_REFERRAL_PROTOTYPE_MARK turns it off (build-time variable,
// because the PDF is rendered in the browser).

export const PROTOTYPE_REFERRAL_MARK = "PROTOTYPE SAMPLE – NOT AN OFFICIAL PESO REFERRAL";

export function isReferralPrototypeMarkEnabled(
  value: string | undefined = process.env.NEXT_PUBLIC_REFERRAL_PROTOTYPE_MARK
): boolean {
  return value !== "false";
}
