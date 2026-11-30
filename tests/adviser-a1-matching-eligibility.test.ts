// Adviser review 2026-11, item A1: only "actively_looking" job seekers are
// matched. In-memory fake database (synthetic rows); no network, no real DB.
import assert from "node:assert/strict";
import { describe, it, afterEach } from "node:test";

import { supabaseAdmin } from "@/lib/supabase";
import { DataFetcher } from "@/lib/matching/engine/DataFetcher";
import {
  isEligibleForMatching,
  JOB_SEEKING_STATUS_VALUES,
  MATCHING_ELIGIBLE_SEEKING_STATUS,
} from "@/lib/matching/eligibility";
import { matchJobToSeeker } from "@/lib/matching/agent";
import { createFakeSupabase, installFake } from "./helpers/fake-supabase";

const CONSENT = "2026-11-01T00:00:00Z";
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const ACTIVE = id(1); // actively_looking
const EMPLOYED_OPEN = id(2); // employment_status Employed, seeking status "open"
const NOT_LOOKING = id(3);
const EMPLOYED_NOT_LOOKING = id(4);
const NULL_STATUS = id(5);
const INACTIVE_ACTIVE = id(6); // actively_looking but deactivated
const NO_CONSENT = id(7); // actively_looking but no consent
const JOB = id(100);

function seekers() {
  return [
    { id: ACTIVE, is_active: true, consent_given_at: CONSENT, job_seeking_status: "actively_looking", employment_status: "Unemployed", preferred_occupation_1: "Welder", created_at: "2026-11-01" },
    { id: EMPLOYED_OPEN, is_active: true, consent_given_at: CONSENT, job_seeking_status: "open", employment_status: "Employed", preferred_occupation_1: "Welder", created_at: "2026-11-02" },
    { id: NOT_LOOKING, is_active: true, consent_given_at: CONSENT, job_seeking_status: "not_looking", employment_status: "Unemployed", preferred_occupation_1: "Welder", created_at: "2026-11-03" },
    { id: EMPLOYED_NOT_LOOKING, is_active: true, consent_given_at: CONSENT, job_seeking_status: "not_looking", employment_status: "Employed", preferred_occupation_1: "Welder", created_at: "2026-11-04" },
    { id: NULL_STATUS, is_active: true, consent_given_at: CONSENT, job_seeking_status: null, employment_status: "Unemployed", preferred_occupation_1: "Welder", created_at: "2026-11-05" },
    { id: INACTIVE_ACTIVE, is_active: false, consent_given_at: CONSENT, job_seeking_status: "actively_looking", preferred_occupation_1: "Welder", created_at: "2026-11-06" },
    { id: NO_CONSENT, is_active: true, consent_given_at: null, job_seeking_status: "actively_looking", preferred_occupation_1: "Welder", created_at: "2026-11-07" },
  ];
}

let restore: (() => void) | null = null;
afterEach(() => {
  restore?.();
  restore = null;
});

describe("A1 matching eligibility: actively_looking only", () => {
  it("the DB enum has exactly three values and only actively_looking is eligible", () => {
    assert.deepEqual([...JOB_SEEKING_STATUS_VALUES], ["actively_looking", "open", "not_looking"]);
    assert.equal(MATCHING_ELIGIBLE_SEEKING_STATUS, "actively_looking");
    const base = { is_active: true, consent_given_at: CONSENT };
    assert.equal(isEligibleForMatching({ ...base, job_seeking_status: "actively_looking" }), true);
    assert.equal(isEligibleForMatching({ ...base, job_seeking_status: "open" }), false);
    assert.equal(isEligibleForMatching({ ...base, job_seeking_status: "not_looking" }), false);
    assert.equal(isEligibleForMatching({ ...base, job_seeking_status: null }), false);
    assert.equal(isEligibleForMatching({ ...base, job_seeking_status: "employed" }), false);
    assert.equal(isEligibleForMatching({ is_active: false, consent_given_at: CONSENT, job_seeking_status: "actively_looking" }), false);
    assert.equal(isEligibleForMatching({ is_active: true, consent_given_at: null, job_seeking_status: "actively_looking" }), false);
  });

  it("filterEligible keeps the actively_looking seeker and drops employed, not_looking, open, null, inactive, unconsented", async () => {
    const fake = createFakeSupabase({ jobseekers: seekers() });
    restore = installFake(supabaseAdmin, fake);
    const kept = await DataFetcher.filterEligible(seekers().map((s) => s.id));
    assert.deepEqual(kept, [ACTIVE]);
  });

  it("the keyword pass + backfill never returns an ineligible backfill row, and the batch filter removes keyword hits", async () => {
    const fake = createFakeSupabase({
      jobs: [{ id: JOB, position_title: "Welder" }],
      jobseekers: seekers(),
      jobseeker_experience: [],
    });
    restore = installFake(supabaseAdmin, fake);
    const raw = await DataFetcher.fetchRawSQL(JOB, 100);
    // The keyword pass itself matches every "Welder" profile (no status filter there) ...
    assert.ok(raw.some((c) => c.id === NOT_LOOKING));
    // ... so HybridEngine always applies filterEligible afterwards.
    const pool = await DataFetcher.filterEligible(raw.map((c) => c.id));
    assert.deepEqual(pool, [ACTIVE]);
    assert.ok(!pool.includes(EMPLOYED_OPEN));
    assert.ok(!pool.includes(NOT_LOOKING));
    assert.ok(!pool.includes(EMPLOYED_NOT_LOOKING));
  });

  it("single-pair matching refuses a not_looking or employed/open seeker before any scoring or write", async () => {
    for (const seekerId of [NOT_LOOKING, EMPLOYED_OPEN, EMPLOYED_NOT_LOOKING]) {
      const fake = createFakeSupabase({
        jobs: [{ id: JOB, position_title: "Welder", employers: { city: "General Santos City", province: "South Cotabato" } }],
        jobseekers: seekers(),
      });
      restore = installFake(supabaseAdmin, fake);
      const result = await matchJobToSeeker(JOB, seekerId);
      assert.equal(result.ok, false);
      assert.equal(!result.ok && result.error.code, "NOT_ELIGIBLE");
      assert.equal(fake.mutations.length, 0, "no job_match_scores write for an ineligible seeker");
      restore();
      restore = null;
    }
  });
});
