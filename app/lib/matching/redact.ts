// Removes contact details from free text before it is sent to an AI provider
// (adviser review Round 2, F5). Pure module. Applied to vacancy text and to
// candidate free text in the Groq explanation input and in every OpenAI
// embedding input. Over-redaction (e.g. a date written as 123-4567) is
// accepted; under-redaction of contacts is not.

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const URL_WITH_SCHEME = /\b(?:https?:\/\/|www\.)[^\s<>"')]+/gi;
const BARE_DOMAIN = /\b(?:[a-z0-9-]+\.)+(?:com|net|org|gov|edu|ph|io|co|info|biz|me|app|site|online)(?:\.[a-z]{2})?(?:\/[^\s<>"')]*)?/gi;
// Philippine mobile: 09xx xxx xxxx / +63 9xx xxx xxxx (any spaces, dots or dashes).
const PH_MOBILE = /(?:\+?63[\s.-]?|\b0)9\d{2}[\s.-]?\d{3}[\s.-]?\d{4}\b/g;
// Landlines: (083) 533-3479, 083-533-3479, +63 83 533 3479, 533-3479.
const LANDLINE = /(?:\+?63[\s.-]?\d{1,2}[\s.-]?|\(0?\d{1,3}\)\s*|\b0\d{1,3}[\s.-])?\b\d{3}[\s.-]\d{4}\b/g;
// Any other long digit run that looks like a phone number (8+ digits with separators).
const LONG_DIGITS = /\+?\d(?:[\s().-]*\d){7,}/g;

export const REDACTION = { email: "[email removed]", link: "[link removed]", phone: "[number removed]" } as const;

export function redactContactDetails(text: string | null | undefined): string {
  if (!text) return "";
  return String(text)
    .replace(EMAIL, REDACTION.email)
    .replace(URL_WITH_SCHEME, REDACTION.link)
    .replace(BARE_DOMAIN, REDACTION.link)
    .replace(PH_MOBILE, REDACTION.phone)
    .replace(LANDLINE, REDACTION.phone)
    .replace(LONG_DIGITS, REDACTION.phone);
}
