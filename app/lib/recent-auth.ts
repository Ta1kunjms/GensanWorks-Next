// Recent-authentication time for sensitive actions (adviser review Round 2, F1).
// Pure helper: no server imports, so it can be unit-tested.
//
// The time used is the latest sign-in or verification step recorded in the
// session's `amr` claim (Supabase returns it as currentAuthenticationMethods:
// password, otp, oauth, totp, ...). It does NOT change when an access token is
// silently refreshed, unlike the token's `iat`, so "signed in within the last
// N minutes" means a real sign-in (or a TOTP verification) happened then.

export type AuthenticationMethod = { method?: string; timestamp?: number };

/** Latest authentication timestamp (seconds since epoch), or undefined when none is recorded. */
export function latestAuthenticationTime(methods: ReadonlyArray<AuthenticationMethod | string> | null | undefined): number | undefined {
  let latest: number | undefined;
  for (const m of methods ?? []) {
    const ts = typeof m === "object" && m !== null ? m.timestamp : undefined;
    if (typeof ts === "number" && Number.isFinite(ts) && ts > 0 && (latest === undefined || ts > latest)) latest = ts;
  }
  return latest;
}

/** True when the last authentication happened within maxMinutes of now (fails closed on a missing time). */
export function isRecentAuthentication(authenticatedAtSeconds: number | undefined, maxMinutes: number, nowMs: number = Date.now()): boolean {
  if (authenticatedAtSeconds === undefined || authenticatedAtSeconds <= 0) return false;
  const ageMs = nowMs - authenticatedAtSeconds * 1000;
  return ageMs >= -60_000 && ageMs <= maxMinutes * 60_000; // 1 min clock-skew allowance
}
