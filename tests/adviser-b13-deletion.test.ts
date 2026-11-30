// Adviser review 2026-11, B13 (R062, R098): account deletion / anonymization
// on a synthetic account. Real route + real pure helpers, in-memory fake DB.
// MOCKED evidence: Supabase Auth and Storage are not exercised.
import assert from "node:assert/strict";
import { describe, it, afterEach } from "node:test";
import { NextRequest } from "next/server";
import { readFileSync } from "node:fs";

import { __setMockAuthSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { POST as requestDeletion } from "@/api/auth/account-deletion/request/route";
import { POST as anonymize } from "@/api/admin/account-deletion/anonymize/route";
import { buildAnonymizedProfileUpdate, parseRetentionDays } from "@/lib/account-anonymization";
import { hashPassword } from "@/lib/utils";
import { createFakeSupabase, installFake } from "./helpers/fake-supabase";

const SEEKER = "00000000-0000-4000-8000-000000000321";
let restore: (() => void) | null = null;
afterEach(() => { restore?.(); restore = null; __setMockAuthSession(undefined); });

const req = (pw: string) => new NextRequest("http://x/api/auth/account-deletion/request", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ currentPassword: pw }) });

describe("B13 stage 0: the job seeker's own deletion request", () => {
  it("an account created through Supabase Auth (password_hash = 'auth_managed') cannot submit a request", async () => {
    const fake = createFakeSupabase({ jobseekers: [{ id: SEEKER, password_hash: "auth_managed" }], account_deletion_requests: [] });
    restore = installFake(supabaseAdmin, fake);
    __setMockAuthSession({ user: { id: SEEKER, role: "jobseeker", email: "synthetic@example.invalid" } } as any);
    let status: number | string;
    try {
      status = (await requestDeletion(req("CorrectPassword#1"))).status;
    } catch (e: any) {
      status = `threw: ${e?.message}`;
    }
    const created = fake.tables.account_deletion_requests.length;
    console.log(`B13 request with the correct Supabase password, password_hash='auth_managed': HTTP ${status}; deletion requests created=${created}`);
    assert.equal(created, 0);
  });

  it("control: even a valid legacy bcrypt hash is refused before the password check (recent-auth gate)", async () => {
    const fake = createFakeSupabase({ jobseekers: [{ id: SEEKER, password_hash: await hashPassword("CorrectPassword#1") }], account_deletion_requests: [] });
    restore = installFake(supabaseAdmin, fake);
    __setMockAuthSession({ user: { id: SEEKER, role: "jobseeker", email: "synthetic@example.invalid" } } as any);
    const res = await requestDeletion(req("CorrectPassword#1"));
    const body = await res.json();
    console.log(`B13 control (valid bcrypt hash): HTTP ${res.status} ${JSON.stringify(body.error?.message ?? body.error ?? body)}; rows=${fake.tables.account_deletion_requests.length}`);
    assert.equal(res.status, 401);
    assert.equal(fake.tables.account_deletion_requests.length, 0);
  });

  it("admin stage-2 anonymize route is refused by the same recent-auth gate", async () => {
    const fake = createFakeSupabase({ account_deletion_requests: [] });
    restore = installFake(supabaseAdmin, fake);
    __setMockAuthSession({ user: { id: "00000000-0000-4000-8000-000000000009", role: "admin", email: "admin@example.invalid" } } as any);
    const res = await anonymize(new NextRequest("http://x/api/admin/account-deletion/anonymize", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ dryRun: true }) }));
    const body = await res.json();
    console.log(`B13 admin anonymize (dry run): HTTP ${res.status} ${JSON.stringify(body.error?.message ?? body.error ?? body)}`);
    console.log("B13 cause: app/lib/api-handler.ts getAuthenticatedUser() sets issuedAt: undefined, so requireRecentAuthMinutes treats every session as stale.");
    assert.equal(res.status, 401);
  });
});

describe("B13 stage 2: what anonymization clears on the profile row", () => {
  it("applies the real builder to a full synthetic jobseeker row (every live column)", () => {
    const schema = JSON.parse(readFileSync("manuscript-deliverables/schema/live-schema-public.json", "utf8"));
    const cols: string[] = schema.tables.find((t: any) => String(t.name).endsWith("jobseekers")).columns.map((c: any) => c.name);
    const row = Object.fromEntries(cols.map((c) => [c, `synthetic-${c}`]));
    const update = buildAnonymizedProfileUpdate("jobseeker", SEEKER, row, new Date("2026-11-15T00:00:00Z"));
    const cleared = Object.keys(update).filter((c) => c !== "updated_at");
    const kept = cols.filter((c) => !(c in update));
    console.log(`B13 profile columns cleared/replaced (${cleared.length}): ${cleared.join(", ")}`);
    console.log(`B13 profile columns KEPT (${kept.length}): ${kept.join(", ")}`);
    for (const sensitive of ["gender", "religion", "civil_status", "is_pwd", "disability_visual", "is_four_ps", "city", "other_skills"]) {
      console.log(`B13 kept sensitive/quasi-identifier: ${sensitive} = ${kept.includes(sensitive)}`);
    }
    assert.ok(cleared.includes("email") && cleared.includes("tin"));
  });

  it("retention period and trigger", () => {
    const src = readFileSync("app/api/admin/account-deletion/anonymize/route.ts", "utf8");
    console.log(`B13 retention: parseRetentionDays(undefined)=${parseRetentionDays(undefined)} (feature OFF until ACCOUNT_ANONYMIZATION_RETENTION_DAYS is set); parseRetentionDays("30")=${parseRetentionDays("30")}`);
    console.log(`B13 anonymize route touches tables: ${[...new Set([...src.matchAll(/\.from\(["'`]?([a-z_]+|table)["'`]?\)/g)].map((m) => m[1]))].join(", ")} + supabaseAdmin.auth.admin.updateUserById (email, metadata, ban)`);
    assert.equal(parseRetentionDays(undefined), null);
  });
});
