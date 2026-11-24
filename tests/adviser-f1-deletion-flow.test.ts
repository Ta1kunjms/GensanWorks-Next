// Adviser review Round 2, F1: account deletion and anonymization on a synthetic
// account, end to end through the real routes: request -> stage 1 process ->
// stage 2 anonymize, with a before/after snapshot of every table and storage
// path that referenced the user. MOCKED: in-memory database, fake Storage and
// Auth admin API, synthetic sessions. Supabase itself is not exercised.
import assert from "node:assert/strict";
import { describe, it, afterEach } from "node:test";
import { NextRequest } from "next/server";

import { __setMockAuthSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { reauth } from "@/lib/reauth";
import { isRecentAuthentication, latestAuthenticationTime } from "@/lib/recent-auth";
import { POST as requestDeletion } from "@/api/auth/account-deletion/request/route";
import { POST as processDeletion } from "@/api/admin/account-deletion/process/route";
import { POST as anonymize } from "@/api/admin/account-deletion/anonymize/route";
import { createFakeSupabase, installFake, installStorageFake, installAuthAdminFake } from "./helpers/fake-supabase";

const SEEKER = "00000000-0000-4000-8000-0000000000f1";
const ADMIN = "00000000-0000-4000-8000-0000000000a1";
const nowSec = () => Math.floor(Date.now() / 1000);

const restores: Array<() => void> = [];
const origReauth = { ...reauth };
afterEach(() => {
  while (restores.length) restores.pop()!();
  Object.assign(reauth, origReauth);
  __setMockAuthSession(undefined);
  delete process.env.ACCOUNT_ANONYMIZATION_RETENTION_DAYS;
});

function world() {
  const tables: Record<string, any[]> = {
    jobseekers: [{
      id: SEEKER, email: "synthetic.f1@example.invalid", password_hash: "auth_managed", is_active: true,
      first_name: "Synthia", last_name: "Testcase", middle_name: "Q", suffix: null, phone: "09170000001",
      birth_date: "1995-05-05", gender: "Female", religion: "SyntheticFaith", civil_status: "Single", tin: "000-000-000-000",
      height: "160", is_pwd: true, pwd_type: "Visual", pwd_type_others: null, disability_visual: true, disability_speech: false,
      disability_mental: false, disability_hearing: false, disability_physical: false, disability_others: "synthetic note",
      house_number: "12", barangay: "Barangay Synthetic", zip_code: "9500", city: "General Santos City", province: "South Cotabato",
      is_four_ps: true, household_id_no: "HH-SYNTH-01", nsrp_id: "NSRP-SYN-F1", profile_image: "https://example.invalid/p.png",
      other_skills: [{ name: "SMAW" }], employment_status: "Unemployed", updated_at: "2026-11-01T00:00:00Z",
    }],
    jobseeker_experience: [{ id: "e1", jobseeker_id: SEEKER, company_name: "Synthetic Steel Works", address: "1 Synthetic Rd., General Santos City", position: "Welder", responsibilities: "Worked under Juan Synthetic" }],
    jobseeker_education: [{ id: "d1", jobseeker_id: SEEKER, school_name: "Synthetic NHS", level: "High School Graduate" }],
    applications: [{ id: "a1", jobseeker_id: SEEKER, job_id: "j1", employer_id: "emp1", status: "pending" }],
    referrals: [{ id: "r1", jobseeker_id: SEEKER, job_id: "j1", employer_id: "emp1", status: "referred" }],
    job_match_scores: [{ id: "m1", jobseeker_id: SEEKER, job_id: "j1", summary: "Synthetic explanation", strengths: ["Lists SMAW."] }],
    messages: [
      { id: "g1", sender_id: SEEKER, recipient_id: "emp1", content: "Hello, this is Synthia" },
      { id: "g2", sender_id: "emp1", recipient_id: SEEKER, content: "Hi Synthia, please come in on Monday" },
    ],
    account_deletion_requests: [],
    audit_logs: [],
  };
  const files: Record<string, string[]> = {
    resumes: [`${SEEKER}/1700000000-cv.pdf`, `${SEEKER}/1700000001-chat-attachment.pdf`, `someone-else/keep.pdf`],
    "jobseeker-documents": [`${SEEKER}/licence.png`],
    "employer-documents": [],
    "profile-images": [`jobseeker/${SEEKER}/photo.png`, `jobseeker/someone-else/photo.png`],
  };
  const users: Record<string, any> = {
    [SEEKER]: { id: SEEKER, email: "synthetic.f1@example.invalid", identities: [{ provider: "email" }], user_metadata: { full_name: "Synthia Testcase" } },
  };
  const fake = createFakeSupabase(tables);
  restores.push(installFake(supabaseAdmin, fake), installStorageFake(supabaseAdmin, files), installAuthAdminFake(supabaseAdmin, users));
  return { tables, files, users, fake };
}

function snapshot(w: ReturnType<typeof world>) {
  const touchingUser = (rows: any[]) => rows.filter((r) => JSON.stringify(r).includes(SEEKER)).length;
  return {
    profile: { ...w.tables.jobseekers[0] },
    rowsReferencingUser: Object.fromEntries(Object.entries(w.tables).map(([t, rows]) => [t, touchingUser(rows)])),
    files: Object.fromEntries(Object.entries(w.files).map(([b, ps]) => [b, ps.filter((p) => p.includes(SEEKER)).length])),
    authUser: { email: w.users[SEEKER].email, metadataKeys: Object.entries(w.users[SEEKER].user_metadata ?? {}).filter(([, v]) => v !== null).map(([k]) => k), banned: Boolean(w.users[SEEKER].ban_duration) },
  };
}

const post = (url: string, body: unknown) => new NextRequest(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

describe("F1 recent-authentication time", () => {
  it("uses the latest amr timestamp and fails closed", () => {
    assert.equal(latestAuthenticationTime([{ method: "password", timestamp: 100 }, { method: "totp", timestamp: 250 }]), 250);
    assert.equal(latestAuthenticationTime(undefined), undefined);
    assert.equal(isRecentAuthentication(undefined, 30), false);
    assert.equal(isRecentAuthentication(nowSec() - 29 * 60, 30), true);
    assert.equal(isRecentAuthentication(nowSec() - 31 * 60, 30), false);
  });
});

describe("F1 deletion request (job seeker)", () => {
  const session = (authenticatedAt?: number) => ({ user: { id: SEEKER, role: "jobseeker", email: "synthetic.f1@example.invalid", authenticatedAt } });

  it("signed in 40 minutes ago: refused, re-authentication still required", async () => {
    const w = world();
    __setMockAuthSession(session(nowSec() - 40 * 60) as any);
    const res = await requestDeletion(post("http://x/api/auth/account-deletion/request", { currentPassword: "Correct#1" }));
    console.log(`F1 stale sign-in: HTTP ${res.status} ${(await res.json()).error}`);
    assert.equal(res.status, 401);
    assert.equal(w.tables.account_deletion_requests.length, 0);
  });

  it("recent sign-in + wrong password: refused", async () => {
    const w = world();
    reauth.verifyPassword = async () => false;
    __setMockAuthSession(session(nowSec() - 60) as any);
    const res = await requestDeletion(post("http://x/api/auth/account-deletion/request", { currentPassword: "Wrong#1" }));
    console.log(`F1 wrong password: HTTP ${res.status}`);
    assert.equal(res.status, 400);
    assert.equal(w.tables.account_deletion_requests.length, 0);
  });

  it("recent sign-in + password with no password typed: refused", async () => {
    world();
    __setMockAuthSession(session(nowSec() - 60) as any);
    const res = await requestDeletion(post("http://x/api/auth/account-deletion/request", {}));
    assert.equal(res.status, 400);
  });

  it("Google-only account (no password identity), recent sign-in: accepted without a password", async () => {
    const w = world();
    w.users[SEEKER].identities = [{ provider: "google" }];
    __setMockAuthSession(session(nowSec() - 60) as any);
    const res = await requestDeletion(post("http://x/api/auth/account-deletion/request", {}));
    console.log(`F1 Google-only, recent: HTTP ${res.status}`);
    assert.ok(res.status === 200 || res.status === 201);
  });
});

describe("F1 full flow on a synthetic account: request -> process -> anonymize", () => {
  it("before/after snapshot", async () => {
    const w = world();
    const before = snapshot(w);
    console.log("F1_BEFORE " + JSON.stringify({ ...before, profile: undefined }));

    // 1. Request (recent sign-in + correct password, verified against Supabase Auth).
    let verifiedAgainst = "";
    reauth.verifyPassword = async (email: string) => { verifiedAgainst = email; return true; };
    __setMockAuthSession({ user: { id: SEEKER, role: "jobseeker", email: "synthetic.f1@example.invalid", authenticatedAt: nowSec() - 60 } } as any);
    const r1 = await requestDeletion(post("http://x/api/auth/account-deletion/request", { currentPassword: "Correct#1", reason: "synthetic test" }));
    const reqRow = w.tables.account_deletion_requests[0];
    const waitDays = Math.round((Date.parse(reqRow.delete_after) - Date.parse(reqRow.requested_at)) / 86400000);
    console.log(`F1 step 1 request: HTTP ${r1.status}; password verified against Supabase Auth for ${verifiedAgainst ? "the auth email" : "nobody"}; waiting period ${waitDays} days`);
    assert.ok(r1.status === 200 || r1.status === 201);
    assert.equal(waitDays, 7);

    // 2. Stage 1 after the waiting period (simulated by moving delete_after into the past).
    reqRow.delete_after = new Date(Date.now() - 1000).toISOString();
    __setMockAuthSession({ user: { id: ADMIN, role: "admin", email: "admin@example.invalid", authenticatedAt: nowSec() - 60 } } as any);
    const r2 = await processDeletion(new Request("http://x/api/admin/account-deletion/process", { method: "POST" }));
    console.log(`F1 step 2 stage-1 process: HTTP ${r2.status}; profile is_active=${w.tables.jobseekers[0].is_active}; request status=${reqRow.status}`);
    assert.equal(w.tables.jobseekers[0].is_active, false);

    // 3. Stage 2 after the retention period (1 day here; stage 1 is moved 2 days into the past).
    reqRow.processed_at = new Date(Date.now() - 2 * 86400000).toISOString();
    w.tables.jobseekers[0].updated_at = reqRow.processed_at;
    process.env.ACCOUNT_ANONYMIZATION_RETENTION_DAYS = "1";
    const r3 = await anonymize(post("http://x/api/admin/account-deletion/anonymize", { execute: true }));
    const body3 = await r3.json();
    console.log(`F1 step 3 stage-2 anonymize: HTTP ${r3.status} ${JSON.stringify({ anonymized: body3.anonymized, failed: body3.failed, filesRemoved: body3.filesRemoved })}`);
    assert.equal(r3.status, 200);
    assert.equal(body3.anonymized, 1);

    const after = snapshot(w);
    console.log("F1_AFTER " + JSON.stringify({ ...after, profile: undefined }));
    const changed = Object.keys(before.profile).filter((k) => JSON.stringify(before.profile[k]) !== JSON.stringify(after.profile[k]));
    const kept = Object.keys(before.profile).filter((k) => !changed.includes(k));
    console.log(`F1 profile columns changed: ${changed.join(", ")}`);
    console.log(`F1 profile columns kept: ${kept.join(", ")}`);
    console.log(`F1 rows still referencing the user id (by table): ${JSON.stringify(after.rowsReferencingUser)}`);

    for (const c of ["gender", "religion", "civil_status", "tin", "household_id_no", "birth_date", "house_number", "barangay", "zip_code", "height", "pwd_type", "disability_others"]) {
      assert.equal(after.profile[c], null, `${c} cleared`);
    }
    for (const c of ["is_pwd", "disability_visual"]) assert.equal(after.profile[c], false, `${c} cleared`);
    assert.deepEqual(after.files, { resumes: 0, "jobseeker-documents": 0, "employer-documents": 0, "profile-images": 0 });
    assert.ok(w.files.resumes.includes("someone-else/keep.pdf"), "other users' files untouched");
    assert.equal(after.authUser.banned, true);
    assert.ok(after.authUser.email.endsWith("@anonymized.invalid"));

    // Owner decision 2026-11-24 for related records.
    const exp = w.tables.jobseeker_experience[0];
    const edu = w.tables.jobseeker_education[0];
    const mine = w.tables.messages.find((m: any) => m.id === "g1");
    const theirs = w.tables.messages.find((m: any) => m.id === "g2");
    console.log(`F1 related: experience=${JSON.stringify({ company_name: exp.company_name, address: exp.address, responsibilities: exp.responsibilities, position: exp.position })}; education=${JSON.stringify({ school_name: edu.school_name, level: edu.level })}; own message="${mine?.content}"; other party's message kept=${Boolean(theirs)}; match_scores=${w.tables.job_match_scores.length}; applications=${w.tables.applications.length}; referrals=${w.tables.referrals.length}; summary=${JSON.stringify({ relatedExperienceRows: body3.relatedExperienceRows, relatedEducationRows: body3.relatedEducationRows, messagesReplaced: body3.messagesReplaced, matchScoresDeleted: body3.matchScoresDeleted })}`);
    assert.equal(exp.company_name, null);
    assert.equal(exp.address, null, "past employer's address cleared");
    assert.equal(exp.responsibilities, null);
    assert.equal(exp.position, "Welder", "position kept for statistics");
    assert.equal(edu.school_name, null);
    assert.equal(edu.level, "High School Graduate", "level kept");
    assert.equal(mine?.content, "[removed]");
    assert.ok(mine, "thread row kept");
    assert.equal(theirs?.content, "Hi Synthia, please come in on Monday", "other party's message untouched");
    assert.equal(w.tables.job_match_scores.length, 0, "match scores deleted");
    assert.equal(w.tables.applications.length, 1, "application kept");
    assert.equal(w.tables.referrals.length, 1, "referral kept");
  });
});
