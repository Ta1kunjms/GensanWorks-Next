// Adviser review 2026-11, B9 (R038, R066, R100): server-side access control.
// Direct calls to the real route handlers (no UI) with synthetic sessions for
// each role, against an in-memory fake database. Records status code and
// whether the request attempted any write. MOCKED evidence: auth sessions and
// the database are stand-ins; this does not exercise Supabase RLS.
import assert from "node:assert/strict";
import { describe, it, afterEach } from "node:test";

import { __setMockAuthSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { createFakeSupabase, installFake } from "./helpers/fake-supabase";
import { NextRequest } from "next/server";

import * as employerMatching from "@/api/employer/matching/[job_id]/route";
import * as adminMatching from "@/api/admin/matching/[job_id]/route";
import * as singlePair from "@/api/matching/[jobId]/route";
import * as narrative from "@/api/matching/narrative/route";
import * as publicProfile from "@/api/public/profile/[nsrp_id]/route";
import * as exportApplicants from "@/api/admin/export/applicants/route";
import * as exportReferrals from "@/api/admin/export/referrals/route";
import * as employerJobApps from "@/api/employer/jobs/[id]/applications/route";
import * as jobseekerProfile from "@/api/jobseeker/profile/route";
import * as adminApplicants from "@/api/admin/applicants/route";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const JS_A = id(1), JS_B = id(2), EMP_A = id(10), EMP_B = id(11), ADMIN = id(20);
const JOB_A = id(30), JOB_B = id(31), GUESS = id(999);

const SESSIONS = {
  anonymous: null,
  jobseekerA: { user: { id: JS_A, role: "jobseeker" } },
  employerA: { user: { id: EMP_A, role: "employer" } },
  employerB: { user: { id: EMP_B, role: "employer" } },
  admin: { user: { id: ADMIN, role: "admin" } },
} as const;
type Who = keyof typeof SESSIONS;

function tables() {
  return {
    employers: [{ id: EMP_A, account_status: "approved", is_active: true }, { id: EMP_B, account_status: "approved", is_active: true }],
    jobs: [{ id: JOB_A, employer_id: EMP_A, position_title: "Welder", employers: { id: EMP_A, establishment_name: "Synthetic A" } }, { id: JOB_B, employer_id: EMP_B, position_title: "Cook", employers: { id: EMP_B, establishment_name: "Synthetic B" } }],
    jobseekers: [
      { id: JS_A, nsrp_id: "NSRP-A", first_name: "SynA", last_name: "Seeker", email: "a@example.invalid", is_active: true, job_seeking_status: "actively_looking", created_at: "2026-11-01" },
      { id: JS_B, nsrp_id: "NSRP-B", first_name: "SynB", last_name: "Seeker", email: "b@example.invalid", is_active: true, job_seeking_status: "actively_looking", created_at: "2026-11-02" },
    ],
    job_match_scores: [{ id: id(40), job_id: JOB_A, jobseeker_id: JS_A, utility_score: 80, suitability_score: 80, dimension_scores: {}, computed_at: "2026-11-10" }],
    applications: [{ id: id(50), job_id: JOB_A, employer_id: EMP_A, jobseeker_id: JS_A, status: "pending", created_at: "2026-11-05" }],
    referrals: [],
    audit_logs: [],
  };
}

let restore: (() => void) | null = null;
afterEach(() => { restore?.(); restore = null; __setMockAuthSession(undefined); });

const results: string[] = [];
async function call(label: string, who: Who, fn: () => Promise<Response>, expect: number | number[]) {
  const fake = createFakeSupabase(tables());
  restore = installFake(supabaseAdmin, fake);
  __setMockAuthSession(SESSIONS[who] as any);
  const res = await fn();
  const writes = fake.mutations.filter((m) => m.table !== "audit_logs");
  const line = `B9 | ${label} | as ${who} | HTTP ${res.status} | data changed: ${writes.length ? `YES (${writes.map((w) => `${w.op} ${w.table}`).join(", ")})` : "no"}`;
  results.push(line);
  console.log(line);
  restore(); restore = null;
  const ok = Array.isArray(expect) ? expect.includes(res.status) : res.status === expect;
  assert.ok(ok, `${label} as ${who}: expected ${expect}, got ${res.status}`);
  return { res, writes };
}

const get = (url = "http://x/api") => new NextRequest(url) as any;
const post = (body: unknown) => new NextRequest("http://x/api", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }) as any;
const ctx = (k: string, v: string | string[]) => ({ params: Promise.resolve({ [k]: v }) }) as any;

describe("B9 server-side access matrix (direct handler calls)", () => {
  it("anonymous requests are refused", async () => {
    await call("GET /api/jobseeker/profile", "anonymous", () => jobseekerProfile.GET(get()), 401);
    await call("GET /api/public/profile/[A]", "anonymous", () => publicProfile.GET(get(), ctx("nsrp_id", JS_A)), 401);
    await call("GET /api/employer/matching/[jobA]", "anonymous", () => employerMatching.GET(get(), ctx("job_id", JOB_A)), 401);
    await call("GET /api/admin/matching/[jobA]", "anonymous", () => adminMatching.GET(get(), ctx("job_id", JOB_A)), 401);
    await call("GET /api/admin/export/applicants", "anonymous", () => exportApplicants.GET(get("http://x/api?format=csv")), 401);
    await call("POST /api/matching/narrative", "anonymous", () => narrative.POST(post({ jobId: JOB_A, jobseekerId: JS_A })), 401);
  });

  it("job seeker A cannot read job seeker B", async () => {
    await call("GET /api/public/profile/[B]", "jobseekerA", () => publicProfile.GET(get(), ctx("nsrp_id", JS_B)), 404);
    await call("GET /api/public/profile/[A] (self)", "jobseekerA", () => publicProfile.GET(get(), ctx("nsrp_id", JS_A)), 200);
  });

  it("employer B cannot read employer A's vacancy, applicants or match report", async () => {
    await call("GET /api/employer/matching/[jobA]", "employerB", () => employerMatching.GET(get(), ctx("job_id", JOB_A)), 403);
    await call("GET /api/employer/jobs/[jobA]/applications", "employerB", () => (employerJobApps as any).GET(get(), ctx("id", JOB_A)), [403, 404]);
    await call("GET /api/public/profile/[A] (A applied to employer A only)", "employerB", () => publicProfile.GET(get(), ctx("nsrp_id", JS_A)), 404);
    await call("POST /api/matching/narrative for jobA", "employerB", () => narrative.POST(post({ jobId: JOB_A, jobseekerId: JS_A })), 403);
  });

  it("guessed record IDs", async () => {
    await call("GET /api/employer/matching/[random uuid]", "employerA", () => employerMatching.GET(get(), ctx("job_id", GUESS)), 404);
    await call("GET /api/public/profile/[random uuid]", "employerA", () => publicProfile.GET(get(), ctx("nsrp_id", GUESS)), 404);
    await call("GET /api/public/profile/[JS_B, never applied]", "employerA", () => publicProfile.GET(get(), ctx("nsrp_id", JS_B)), 404);
  });

  it("job seeker calling admin routes", async () => {
    await call("GET /api/admin/matching/[jobA]", "jobseekerA", () => adminMatching.GET(get(), ctx("job_id", JOB_A)), 401);
    await call("POST /api/admin/matching/[jobA] (run matching)", "jobseekerA", () => adminMatching.POST(get(), ctx("job_id", JOB_A)), 401);
    await call("PATCH /api/admin/matching/[jobA] (send report)", "jobseekerA", () => adminMatching.PATCH(get(), ctx("job_id", JOB_A)), 401);
    await call("GET /api/admin/export/applicants", "jobseekerA", () => exportApplicants.GET(get("http://x/api?format=csv")), 401);
    await call("GET /api/admin/export/referrals", "jobseekerA", () => exportReferrals.GET(get("http://x/api?format=csv")), 401);
    await call("GET /api/admin/applicants", "jobseekerA", () => (adminApplicants as any).GET(get()), [401, 403]);
  });

  it("employer calling the matching trigger and explanation routes", async () => {
    await call("POST /api/admin/matching/[jobA] (run matching)", "employerA", () => adminMatching.POST(get(), ctx("job_id", JOB_A)), 401);
    await call("PATCH /api/admin/matching/[jobA] (send report)", "employerA", () => adminMatching.PATCH(get(), ctx("job_id", JOB_A)), 401);
    await call("POST /api/matching/[jobA] (single-pair scoring)", "employerA", () => singlePair.POST(post({ jobseekerId: JS_A }), ctx("jobId", JOB_A)), 403);
    await call("GET /api/admin/export/applicants", "employerA", () => exportApplicants.GET(get("http://x/api?format=csv")), 401);
    // Round 1 FINDING (HTTP 200, explanation written) fixed in Round 2 (F3):
    // the route now refuses until PESO has sent the match report.
    const r = await call("POST /api/matching/narrative own jobA, report NOT sent", "employerA", () => narrative.POST(post({ jobId: JOB_A, jobseekerId: JS_A })), 403);
    console.log(`B9 narrative before report sent -> HTTP ${r.res.status}; data changed: ${r.writes.length ? "YES" : "no"}`);
    assert.equal(r.writes.length, 0);
  });

  it("admin can do what the matrix refuses to others", async () => {
    await call("GET /api/admin/matching/[jobA]", "admin", () => adminMatching.GET(get(), ctx("job_id", JOB_A)), 200);
    await call("GET /api/public/profile/[B]", "admin", () => publicProfile.GET(get(), ctx("nsrp_id", JS_B)), 200);
  });
});
