// Adviser review Round 2, F2: duplicates and status transitions. Real route
// handlers; in-memory database that enforces the unique keys from migration
// 20261123120000 (applications (jobseeker_id, job_id); open referrals).
// MOCKED: stand-in database and sessions.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it, afterEach } from "node:test";
import { NextRequest } from "next/server";

import { __setMockAuthSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { checkApplicationTransition, checkReferralTransition } from "@/lib/status-transitions";
import { POST as apply } from "@/api/jobs/[id]/apply/route";
import { POST as jobseekerApply } from "@/api/jobseeker/applications/route";
import { PATCH as employerPatch } from "@/api/employer/applications/[id]/route";
import { PATCH as employerBulk } from "@/api/employer/applications/status/route";
import { PATCH as referralStatus } from "@/api/referrals/[referralId]/status/route";
import { createFakeSupabase, installFake, type FakeOptions } from "./helpers/fake-supabase";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const JOB = id(30), EMP = id(10), OTHER_EMP = id(11);
const UNIQUE: FakeOptions = {
  unique: {
    applications: [{ columns: ["jobseeker_id", "job_id"] }],
    referrals: [{ columns: ["jobseeker_id", "job_id"], where: (r) => String(r.status ?? "").toLowerCase() !== "withdrawn" }],
  },
};

let restore: (() => void) | null = null;
afterEach(() => { restore?.(); restore = null; __setMockAuthSession(undefined); });

function db(extra: Record<string, any[]> = {}) {
  const fake = createFakeSupabase({
    jobs: [{ id: JOB, employer_id: EMP, job_status: "active", is_active: true, archived: false, position_title: "Welder", status: "active" }],
    jobseekers: [{ id: id(101), first_name: "Syn", last_name: "One", email: "one@example.invalid", employment_status: "Unemployed" }],
    applications: [], referrals: [], messages: [], notifications: [], audit_logs: [],
    ...extra,
  }, UNIQUE);
  restore = installFake(supabaseAdmin, fake);
  return fake;
}
const ctx = (k: string, v: string) => ({ params: Promise.resolve({ [k]: v }) }) as any;
const json = (url: string, method: string, body: unknown) => new NextRequest(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

describe("F2 transition table (pure)", () => {
  const app: Array<[string, string, string, boolean]> = [
    ["employer", "hired", "pending", false], ["employer", "rejected", "shortlisted", false], ["employer", "withdrawn", "hired", false],
    ["employer", "shortlisted", "reviewed", false], ["employer", "pending", "withdrawn", false],
    ["employer", "pending", "reviewed", true], ["employer", "pending", "shortlisted", true], ["employer", "shortlisted", "interview", true],
    ["employer", "interview", "hired", true], ["employer", "pending", "rejected", true], ["employer", "hired", "hired", true],
    ["jobseeker", "pending", "withdrawn", true], ["jobseeker", "hired", "withdrawn", false], ["jobseeker", "pending", "hired", false],
    ["admin", "hired", "pending", true], ["employer", "pending", "nonsense", false],
  ];
  for (const [role, from, to, ok] of app) {
    it(`application ${role}: ${from} -> ${to} ${ok ? "allowed" : "rejected"}`, () => {
      assert.equal(checkApplicationTransition(role as any, from, to).ok, ok);
    });
  }
  const ref: Array<[string, string, string, boolean]> = [
    ["employer", "referred", "interview", true], ["employer", "interview", "hired", true], ["employer", "referred", "rejected", true],
    ["employer", "hired", "referred", false], ["employer", "rejected", "interview", false], ["employer", "referred", "withdrawn", false],
    ["admin", "hired", "referred", true], ["jobseeker", "referred", "hired", false],
  ];
  for (const [role, from, to, ok] of ref) {
    it(`referral ${role}: ${from} -> ${to} ${ok ? "allowed" : "rejected"}`, () => {
      assert.equal(checkReferralTransition(role as any, from, to).ok, ok);
    });
  }
});

describe("F2 double submit creates one row", () => {
  it("POST /api/jobs/[id]/apply: two simultaneous submissions", async () => {
    const fake = db();
    __setMockAuthSession({ user: { id: id(201), role: "jobseeker" } } as any);
    const req = () => new NextRequest("http://x/api/jobs/apply", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    const [a, b] = await Promise.all([apply(req(), ctx("id", JOB)), apply(req(), ctx("id", JOB))]);
    const rows = fake.tables.applications.filter((r: any) => r.jobseeker_id === id(201)).length;
    const bodies = [await a.json(), await b.json()].map((x) => x.error ?? "ok");
    console.log(`F2 /api/jobs/[id]/apply concurrent: HTTP ${a.status},${b.status}; rows=${rows}; responses=${JSON.stringify(bodies)}`);
    assert.equal(rows, 1);
    assert.deepEqual([a.status, b.status].sort(), [200, 400]);
  });

  it("POST /api/jobseeker/applications: two simultaneous submissions", async () => {
    const fake = db();
    __setMockAuthSession({ user: { id: id(202), role: "jobseeker" } } as any);
    const req = () => json("http://x/api/jobseeker/applications", "POST", { jobId: JOB });
    const [a, b] = await Promise.all([jobseekerApply(req()), jobseekerApply(req())]);
    const rows = fake.tables.applications.filter((r: any) => r.jobseeker_id === id(202)).length;
    console.log(`F2 /api/jobseeker/applications concurrent: HTTP ${a.status},${b.status}; rows=${rows}`);
    assert.equal(rows, 1);
    assert.ok([a.status, b.status].includes(409));
  });
});

describe("F2 transitions enforced in the routes", () => {
  for (const [from, to, expect] of [["hired", "pending", 409], ["withdrawn", "hired", 409], ["rejected", "shortlisted", 409], ["pending", "shortlisted", 200], ["interview", "hired", 200]] as const) {
    it(`employer PATCH application ${from} -> ${to}: HTTP ${expect}`, async () => {
      const fake = db({ applications: [{ id: id(500), job_id: JOB, employer_id: EMP, jobseeker_id: id(103), status: from }] });
      __setMockAuthSession({ user: { id: EMP, role: "employer" } } as any);
      const res = await employerPatch(json("http://x/api/employer/applications/x", "PATCH", { status: to }), ctx("id", id(500)));
      const stored = fake.tables.applications[0].status;
      console.log(`F2 route employer ${from} -> ${to}: HTTP ${res.status}; stored "${stored}"`);
      assert.equal(res.status, expect);
      assert.equal(stored, expect === 200 ? to : from);
    });
  }

  it("bulk route stores 'under_review' as 'reviewed' and refuses to reopen a hired application", async () => {
    const fake = db({ applications: [{ id: id(501), job_id: JOB, employer_id: EMP, jobseeker_id: id(104), status: "pending" }, { id: id(502), job_id: JOB, employer_id: EMP, jobseeker_id: id(105), status: "hired" }] });
    __setMockAuthSession({ user: { id: EMP, role: "employer" } } as any);
    const ok = await employerBulk(json("http://x/api/employer/applications/status", "PATCH", { applicationId: id(501), status: "under_review" }));
    const bad = await employerBulk(json("http://x/api/employer/applications/status", "PATCH", { applicationId: id(502), status: "interview" }));
    console.log(`F2 bulk: under_review -> HTTP ${ok.status} stored "${fake.tables.applications[0].status}"; hired -> interview HTTP ${bad.status} stored "${fake.tables.applications[1].status}"`);
    assert.equal(ok.status, 200);
    assert.equal(fake.tables.applications[0].status, "reviewed");
    assert.equal(bad.status, 409);
    assert.equal(fake.tables.applications[1].status, "hired");
  });

  for (const [from, to, expect] of [["hired", "Pending", 409], ["rejected", "For Interview", 409], ["referred", "For Interview", 200], ["interview", "Hired", 200]] as const) {
    it(`employer referral status ${from} -> ${to}: HTTP ${expect}`, async () => {
      const fake = db({
        referrals: [{ id: id(600), job_id: JOB, employer_id: EMP, jobseeker_id: id(106), status: from }],
        applications: [{ id: id(601), job_id: JOB, employer_id: EMP, jobseeker_id: id(106), status: from === "referred" ? "pending" : from === "interview" ? "interview" : from }],
      });
      __setMockAuthSession({ user: { id: EMP, role: "employer" } } as any);
      const res = await referralStatus(json("http://x/api/referrals/x/status", "PATCH", { status: to }) as any, { params: Promise.resolve({ referralId: id(600) }) } as any);
      console.log(`F2 referral ${from} -> ${to}: HTTP ${res.status}; referral "${fake.tables.referrals[0].status}"; application "${fake.tables.applications[0].status}"`);
      assert.equal(res.status, expect);
    });
  }

  it("another employer still cannot touch the referral (404, unchanged)", async () => {
    const fake = db({ referrals: [{ id: id(602), job_id: JOB, employer_id: EMP, jobseeker_id: id(107), status: "referred" }] });
    __setMockAuthSession({ user: { id: OTHER_EMP, role: "employer" } } as any);
    const res = await referralStatus(json("http://x/api/referrals/x/status", "PATCH", { status: "Hired" }) as any, { params: Promise.resolve({ referralId: id(602) }) } as any);
    assert.equal(res.status, 404);
    assert.equal(fake.tables.referrals[0].status, "referred");
  });
});

describe("F2 migration file", () => {
  it("adds the applications constraint and the open-referral partial index, deletes nothing", () => {
    const sql = readFileSync("supabase/migrations/20261123120000_unique_applications_and_open_referrals.sql", "utf8");
    const code = sql.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");
    assert.match(code, /ADD CONSTRAINT applications_jobseeker_job_unique UNIQUE \(jobseeker_id, job_id\)/);
    assert.match(code, /CREATE UNIQUE INDEX IF NOT EXISTS referrals_open_jobseeker_job_unique/);
    assert.ok(!/\bDELETE\b|\bDROP\b|\bTRUNCATE\b/i.test(code));
  });
});
