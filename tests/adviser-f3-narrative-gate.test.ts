// Adviser review Round 2, F3: an employer may request an AI explanation only
// after the PESO Administrator has sent the match report for that job.
// Real route + real ExplanationService (provider stubbed at the network edge);
// in-memory database. MOCKED.
import assert from "node:assert/strict";
import { describe, it, afterEach, before, after } from "node:test";
import { NextRequest } from "next/server";

import { __setMockAuthSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { POST } from "@/api/matching/narrative/route";
import { createFakeSupabase, installFake } from "./helpers/fake-supabase";

const JOB = "00000000-0000-4000-8000-000000000301";
const SEEKER = "00000000-0000-4000-8000-000000000302";
const EMP = "00000000-0000-4000-8000-000000000303";

let providerCalls = 0;
const realFetch = globalThis.fetch;
before(() => {
  // Any provider call (Groq/OpenAI) would go through fetch; count and refuse it.
  globalThis.fetch = (async () => { providerCalls++; throw new Error("network blocked in test"); }) as typeof fetch;
});
after(() => { globalThis.fetch = realFetch; });

let restore: (() => void) | null = null;
afterEach(() => { restore?.(); restore = null; __setMockAuthSession(undefined); });

function db(reportSent: boolean) {
  const fake = createFakeSupabase({
    jobs: [{ id: JOB, employer_id: EMP, position_title: "Welder", employers: { city: "General Santos City" } }],
    jobseekers: [{ id: SEEKER, other_skills: [{ name: "SMAW" }], jobseeker_experience: [{ position: "Welder", number_of_months: 24 }] }],
    job_match_scores: [{ id: "m1", job_id: JOB, jobseeker_id: SEEKER, utility_score: 75.9, grade: "Excellent", dimension_scores: {} }],
    audit_logs: reportSent ? [{ id: "l1", action: "matching_report_sent", resource_type: "job", resource_id: JOB, created_at: "2026-11-20T00:00:00Z" }] : [],
  });
  restore = installFake(supabaseAdmin, fake);
  return fake;
}
const req = () => new NextRequest("http://x/api/matching/narrative", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jobId: JOB, jobseekerId: SEEKER }) });

describe("F3 explanation gate for employers", () => {
  it("before PESO sends the report: 403, no provider call, nothing written", async () => {
    const fake = db(false);
    providerCalls = 0;
    __setMockAuthSession({ user: { id: EMP, role: "employer" } } as any);
    const res = await POST(req() as any);
    const writes = fake.mutations.filter((m) => m.table !== "audit_logs");
    console.log(`F3 before report sent: HTTP ${res.status}; provider calls=${providerCalls}; writes=${writes.length}; ${(await res.json()).error}`);
    assert.equal(res.status, 403);
    assert.equal(providerCalls, 0);
    assert.equal(writes.length, 0);
  });

  it("after PESO sends the report: allowed (narrative from the NODE_ENV=test stub, no network)", async () => {
    db(true);
    providerCalls = 0;
    __setMockAuthSession({ user: { id: EMP, role: "employer" } } as any);
    const res = await POST(req() as any);
    console.log(`F3 after report sent: HTTP ${res.status}; provider calls=${providerCalls}`);
    assert.equal(res.status, 200);
  });

  it("PESO admin is not gated (reviews before sending)", async () => {
    db(false);
    __setMockAuthSession({ user: { id: "00000000-0000-4000-8000-0000000000aa", role: "admin" } } as any);
    const res = await POST(req() as any);
    assert.equal(res.status, 200);
  });
});
