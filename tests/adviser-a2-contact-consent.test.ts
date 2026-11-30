// Adviser review 2026-11, items A2 (contact-sharing consent) and A3 (profile
// fields). In-memory fake database with synthetic rows; no network.
import assert from "node:assert/strict";
import { describe, it, afterEach } from "node:test";

import { __setMockAuthSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { GET as employerMatchingGET } from "@/api/employer/matching/[job_id]/route";
import { GET as publicProfileGET } from "@/api/public/profile/[nsrp_id]/route";
import { PUT as profilePUT } from "@/api/jobseeker/profile/route";
import { createFakeSupabase, installFake, type FakeOptions } from "./helpers/fake-supabase";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const EMPLOYER_A = id(10);
const EMPLOYER_B = id(11);
const JOB_A = id(20);
const JOB_B = id(21);
const SEEKER_CONSENT = id(30);
const SEEKER_NO_CONSENT = id(31);
const SEEKER_APPLICANT = id(32);

const SENSITIVE_VALUES = ["123-456-789-000", "SyntheticFaith", "HH-0000-SYNTH", "1990-01-15", "Married"];

function seeker(sid: string, n: number, share: boolean) {
  return {
    id: sid,
    nsrp_id: `NSRP-SYN-${n}`,
    first_name: `Synth${n}`,
    last_name: `Tester${n}`,
    email: `synthetic${n}@example.invalid`,
    phone: `0917000000${n}`,
    tin: "123-456-789-000",
    religion: "SyntheticFaith",
    household_id_no: "HH-0000-SYNTH",
    is_four_ps: true,
    birth_date: "1990-01-15",
    civil_status: "Married",
    gender: "Female",
    is_pwd: true,
    pwd_type: "Visual",
    disability_visual: true,
    barangay: "Barangay Synthetic",
    city: "General Santos City",
    province: "South Cotabato",
    job_seeking_status: "actively_looking",
    is_active: true,
    share_contact_with_matched_employers: share,
    other_skills: ["Welding"],
  };
}

function baseTables(opts: { reportSent?: boolean } = {}) {
  return {
    employers: [
      { id: EMPLOYER_A, account_status: "approved", is_active: true },
      { id: EMPLOYER_B, account_status: "approved", is_active: true },
    ],
    jobs: [
      { id: JOB_A, position_title: "Welder", employer_id: EMPLOYER_A },
      { id: JOB_B, position_title: "Cook", employer_id: EMPLOYER_B },
    ],
    jobseekers: [seeker(SEEKER_CONSENT, 1, true), seeker(SEEKER_NO_CONSENT, 2, false), seeker(SEEKER_APPLICANT, 3, false)],
    job_match_scores: [
      { id: id(40), job_id: JOB_A, jobseeker_id: SEEKER_CONSENT, utility_score: 88, suitability_score: 88, grade: "Excellent", computed_at: "2026-11-10" },
      { id: id(41), job_id: JOB_A, jobseeker_id: SEEKER_NO_CONSENT, utility_score: 70, suitability_score: 70, grade: "Good", computed_at: "2026-11-10" },
    ],
    audit_logs: opts.reportSent === false
      ? []
      : [{ id: id(50), action: "matching_report_sent", resource_type: "job", resource_id: JOB_A, created_at: "2026-11-11T00:00:00Z" }],
    applications: [{ id: id(60), employer_id: EMPLOYER_A, jobseeker_id: SEEKER_APPLICANT }],
    referrals: [],
    jobseeker_education: [],
    jobseeker_experience: [],
    jobseeker_languages: [],
    jobseeker_licenses: [],
  };
}

let restore: (() => void) | null = null;
function use(tables: ReturnType<typeof baseTables>, options?: FakeOptions) {
  const fake = createFakeSupabase(tables, options);
  restore = installFake(supabaseAdmin, fake);
  return fake;
}
afterEach(() => {
  restore?.();
  restore = null;
  __setMockAuthSession(undefined);
});

const ctx = (key: string, value: string) => ({ params: Promise.resolve({ [key]: value }) }) as any;

describe("A2 employer match report: contact details only with consent", () => {
  it("consent off: candidate stays ranked, no name/email/phone/NSRP in the body, contactWithheld true", async () => {
    use(baseTables());
    __setMockAuthSession({ user: { id: EMPLOYER_A, role: "employer" } } as any);
    const res = await employerMatchingGET(new Request("http://x") as any, ctx("job_id", JOB_A));
    assert.equal(res.status, 200);
    const text = await res.text();
    const body = JSON.parse(text);
    assert.equal(body.scores.length, 2);
    const withheld = body.scores.find((s: any) => s.jobseekerId === SEEKER_NO_CONSENT);
    assert.equal(withheld.contactWithheld, true);
    assert.equal(withheld.name, null);
    assert.equal(withheld.email, null);
    assert.equal(withheld.phone, null);
    assert.equal(withheld.nsrpId, null);
    for (const leaked of ["Synth2", "Tester2", "synthetic2@example.invalid", "09170000002", "NSRP-SYN-2"]) {
      assert.ok(!text.includes(leaked), `response must not contain ${leaked}`);
    }
  });

  it("consent on: name, email and phone are returned for the employer's own vacancy after the report is sent", async () => {
    use(baseTables());
    __setMockAuthSession({ user: { id: EMPLOYER_A, role: "employer" } } as any);
    const body = await (await employerMatchingGET(new Request("http://x") as any, ctx("job_id", JOB_A))).json();
    const shared = body.scores.find((s: any) => s.jobseekerId === SEEKER_CONSENT);
    assert.equal(shared.contactWithheld, false);
    assert.equal(shared.name, "Synth1 Tester1");
    assert.equal(shared.email, "synthetic1@example.invalid");
    assert.equal(shared.phone, "09170000001");
  });

  it("another employer gets 403 for the vacancy", async () => {
    use(baseTables());
    __setMockAuthSession({ user: { id: EMPLOYER_B, role: "employer" } } as any);
    const res = await employerMatchingGET(new Request("http://x") as any, ctx("job_id", JOB_A));
    assert.equal(res.status, 403);
    const text = await res.text();
    assert.ok(!text.includes("Synth1"));
  });

  it("report not sent: empty list", async () => {
    use(baseTables({ reportSent: false }));
    __setMockAuthSession({ user: { id: EMPLOYER_A, role: "employer" } } as any);
    const body = await (await employerMatchingGET(new Request("http://x") as any, ctx("job_id", JOB_A))).json();
    assert.deepEqual(body.scores, []);
  });

  it("before the migration (consent column missing): everyone is withheld, no error", async () => {
    use(baseTables(), { missingColumns: { jobseekers: ["share_contact_with_matched_employers"] } });
    __setMockAuthSession({ user: { id: EMPLOYER_A, role: "employer" } } as any);
    const res = await employerMatchingGET(new Request("http://x") as any, ctx("job_id", JOB_A));
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(body.scores.every((s: any) => s.contactWithheld === true && s.email === null));
  });
});

describe("A2 public profile access for employers", () => {
  async function open(employerId: string, seekerId: string, tables = baseTables(), options?: FakeOptions) {
    use(tables, options);
    __setMockAuthSession({ user: { id: employerId, role: "employer" } } as any);
    return publicProfileGET(new Request("http://x") as any, ctx("nsrp_id", seekerId));
  }

  it("matched + report sent + consent: viewable by that vacancy's employer, without sensitive fields", async () => {
    const res = await open(EMPLOYER_A, SEEKER_CONSENT);
    assert.equal(res.status, 200);
    const text = await res.text();
    const body = JSON.parse(text);
    assert.equal(body.name, "Synth1 Tester1");
    assert.equal(body.email, "synthetic1@example.invalid");
    assert.equal(body.contactNumber, "09170000001");
    assert.equal(body.age, null);
    assert.equal(body.sex, null);
    assert.equal(body.pwdStatus, false);
    assert.equal(body.disabilityType, null);
    assert.ok(!String(body.address).includes("Barangay Synthetic"), "barangay is not part of the matched-candidate consent");
    for (const v of SENSITIVE_VALUES) assert.ok(!text.includes(v), `must not return ${v}`);
    for (const k of ["tin", "religion", "household_id_no", "birth_date", "civil_status", "disability_visual"]) {
      assert.ok(!(k in body), `must not return key ${k}`);
    }
  });

  it("matched without consent: not viewable (404)", async () => {
    assert.equal((await open(EMPLOYER_A, SEEKER_NO_CONSENT)).status, 404);
  });

  it("matched with consent but report not sent: not viewable (404)", async () => {
    assert.equal((await open(EMPLOYER_A, SEEKER_CONSENT, baseTables({ reportSent: false }))).status, 404);
  });

  it("another employer: not viewable (404)", async () => {
    assert.equal((await open(EMPLOYER_B, SEEKER_CONSENT)).status, 404);
  });

  it("applicant without consent: still viewable as before, still without sensitive fields", async () => {
    const res = await open(EMPLOYER_A, SEEKER_APPLICANT);
    assert.equal(res.status, 200);
    const text = await res.text();
    for (const v of SENSITIVE_VALUES) assert.ok(!text.includes(v), `must not return ${v}`);
  });

  it("before the migration: matched candidates are not viewable, applicants still are", async () => {
    const missing = { missingColumns: { jobseekers: ["share_contact_with_matched_employers"] } };
    assert.equal((await open(EMPLOYER_A, SEEKER_CONSENT, baseTables(), missing)).status, 404);
    assert.equal((await open(EMPLOYER_A, SEEKER_APPLICANT, baseTables(), missing)).status, 200);
  });
});

describe("A2/A3 job seeker profile save", () => {
  function put(body: Record<string, unknown>) {
    return profilePUT(new Request("http://x/api/jobseeker/profile", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }));
  }

  it("turning consent on stores the timestamp; turning it off keeps sharing off", async () => {
    const tables = baseTables();
    use(tables);
    __setMockAuthSession({ user: { id: SEEKER_NO_CONSENT, role: "jobseeker" } } as any);
    const on = await put({ shareContactWithMatchedEmployers: true });
    assert.equal(on.status, 200);
    const row = tables.jobseekers.find((r: any) => r.id === SEEKER_NO_CONSENT) as any;
    assert.equal(row.share_contact_with_matched_employers, true);
    assert.match(String(row.share_contact_consent_at), /^\d{4}-\d{2}-\d{2}T/);
    const off = await put({ shareContactWithMatchedEmployers: false });
    assert.equal(off.status, 200);
    assert.equal(row.share_contact_with_matched_employers, false);
  });

  it("a client-supplied consent timestamp is ignored", async () => {
    const tables = baseTables();
    use(tables);
    __setMockAuthSession({ user: { id: SEEKER_NO_CONSENT, role: "jobseeker" } } as any);
    await put({ shareContactConsentAt: "2000-01-01T00:00:00Z", firstName: "Synth2" } as any);
    const row = tables.jobseekers.find((r: any) => r.id === SEEKER_NO_CONSENT) as any;
    assert.equal(row.share_contact_consent_at, undefined);
  });

  it("before the migration: a normal save (consent unchanged) still succeeds", async () => {
    const tables = baseTables();
    tables.jobseekers.forEach((r: any) => delete r.share_contact_with_matched_employers);
    use(tables, { missingColumns: { jobseekers: ["share_contact_with_matched_employers", "share_contact_consent_at"] } });
    __setMockAuthSession({ user: { id: SEEKER_NO_CONSENT, role: "jobseeker" } } as any);
    const res = await put({ firstName: "Synth2", shareContactWithMatchedEmployers: false });
    assert.equal(res.status, 200);
    const turnOn = await put({ shareContactWithMatchedEmployers: true });
    assert.equal(turnOn.status, 503, "turning it on before the migration reports 'not available yet'");
  });

  it("A3: a blank religion does not lower profile completeness", async () => {
    const withReligion = baseTables();
    use(withReligion);
    __setMockAuthSession({ user: { id: SEEKER_NO_CONSENT, role: "jobseeker" } } as any);
    const a = await (await put({ religion: "SyntheticFaith", employmentStatus: "Unemployed" } as any)).json();
    restore?.();
    const withoutReligion = baseTables();
    use(withoutReligion);
    const b = await (await put({ religion: "", employmentStatus: "Unemployed" } as any)).json();
    assert.equal(a.profile.profile_completeness, b.profile.profile_completeness);
  });

  it("A3: unticking 4Ps clears the household ID", async () => {
    const tables = baseTables();
    use(tables);
    __setMockAuthSession({ user: { id: SEEKER_NO_CONSENT, role: "jobseeker" } } as any);
    const res = await put({ isFourPs: false, householdIdNo: "HH-0000-SYNTH" });
    assert.equal(res.status, 200);
    const row = tables.jobseekers.find((r: any) => r.id === SEEKER_NO_CONSENT) as any;
    assert.equal(row.household_id_no, null);
  });
});
