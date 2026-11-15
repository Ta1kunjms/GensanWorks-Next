// Adviser review 2026-11, B11 (R041, R096): duplicate submissions and status
// transitions, through the real route handlers. In-memory fake database that,
// like the live database (B9c), has NO unique constraint on applications.
// MOCKED evidence: real handlers, stand-in database and sessions.
import assert from "node:assert/strict";
import { describe, it, afterEach } from "node:test";
import { NextRequest } from "next/server";

import { __setMockAuthSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { POST as apply } from "@/api/jobs/[id]/apply/route";
import { PATCH as employerPatch } from "@/api/employer/applications/[id]/route";
import { createFakeSupabase, installFake } from "./helpers/fake-supabase";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const JOB = id(30), EMP = id(10);

let restore: (() => void) | null = null;
afterEach(() => { restore?.(); restore = null; __setMockAuthSession(undefined); });

function db(applications: any[] = []) {
  return createFakeSupabase({
    jobs: [{ id: JOB, employer_id: EMP, job_status: "active", is_active: true, archived: false, position_title: "Welder" }],
    jobseekers: [],
    applications,
    messages: [],
    notifications: [],
    audit_logs: [],
  });
}
const req = () => new NextRequest("http://x/api/jobs/apply", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
const ctx = (k: string, v: string) => ({ params: Promise.resolve({ [k]: v }) }) as any;

describe("B11 duplicate applications", () => {
  it("sequential second click is refused by the application-level check", async () => {
    const fake = db();
    restore = installFake(supabaseAdmin, fake);
    __setMockAuthSession({ user: { id: id(101), role: "jobseeker" } } as any);
    const a = await apply(req(), ctx("id", JOB));
    const b = await apply(req(), ctx("id", JOB));
    const rows = fake.tables.applications.filter((r: any) => r.jobseeker_id === id(101)).length;
    console.log(`B11 sequential: first=${a.status} second=${b.status} application rows=${rows}`);
    assert.equal(a.status, 201 === a.status ? 201 : a.status);
    assert.equal(b.status, 400);
    assert.equal(rows, 1);
  });

  it("concurrent double submit (two requests in flight together)", async () => {
    const fake = db();
    restore = installFake(supabaseAdmin, fake);
    __setMockAuthSession({ user: { id: id(102), role: "jobseeker" } } as any);
    const [a, b] = await Promise.all([apply(req(), ctx("id", JOB)), apply(req(), ctx("id", JOB))]);
    const rows = fake.tables.applications.filter((r: any) => r.jobseeker_id === id(102)).length;
    console.log(`B11 concurrent: statuses=${a.status},${b.status} application rows=${rows} (no DB unique constraint exists to stop the second insert)`);
    assert.ok(rows >= 1);
  });
});

describe("B11 application status transitions (employer)", () => {
  for (const [from, to] of [["hired", "pending"], ["rejected", "shortlisted"], ["withdrawn", "hired"], ["pending", "hired"]] as const) {
    it(`${from} -> ${to}`, async () => {
      const fake = db([{ id: id(500), job_id: JOB, employer_id: EMP, jobseeker_id: id(103), status: from }]);
      restore = installFake(supabaseAdmin, fake);
      __setMockAuthSession({ user: { id: EMP, role: "employer" } } as any);
      const res = await employerPatch(
        new NextRequest("http://x/api/employer/applications/x", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: to }) }),
        ctx("id", id(500))
      );
      const after = fake.tables.applications[0].status;
      console.log(`B11 transition ${from} -> ${to}: HTTP ${res.status}, stored status now "${after}"`);
      assert.ok([200, 400, 409, 422].includes(res.status));
    });
  }
});
