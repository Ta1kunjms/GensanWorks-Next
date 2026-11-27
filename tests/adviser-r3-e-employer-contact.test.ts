// Adviser review Round 3, Part E (2026-11-27): the job seeker sees the
// employer's contact person, phone and email only after the employer accepts
// the referral (EMPLOYER_CONTACT_VISIBLE_AT_STATUSES = interview, hired; PESO's
// meaning of "accepts" is pending confirmation). Enforced in
// GET /api/jobseeker/referrals. In-memory fake database, synthetic rows.
import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { __setMockAuthSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { GET } from "@/api/jobseeker/referrals/route";
import { createFakeSupabase, installFake } from "./helpers/fake-supabase";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const EMPLOYER = id(101);
const JOB = id(201);
const SEEKER_A = id(301);
const SEEKER_B = id(302);
const CONTACT = { person: "Synth Contact Person", phone: "09170000101", email: "hr-synthetic@example.invalid" };

// The fake ignores embedded resources, so the nested job/employer object sits on the slip row.
const nestedJob = { position_title: "Welder", employers: { establishment_name: "Synthetic Fabrication", address: "Synthetic St.", city: "General Santos City" } };
const slip = (n: number, applicant: string) => ({
  id: id(400 + n), slip_number: `SLIP-SYN-${n}`, issued_at: `2026-11-2${n}T00:00:00Z`, valid_until: "2026-12-31T00:00:00Z",
  status: "issued", qr_code_url: null, job_id: JOB, applicant_id: applicant, jobs: nestedJob,
});

function tables(statusA: string, statusB = "referred") {
  return {
    employers: [{ id: EMPLOYER, establishment_name: "Synthetic Fabrication", contact_person: CONTACT.person, contact_phone: CONTACT.phone, email: CONTACT.email }],
    jobs: [{ id: JOB, position_title: "Welder", employer_id: EMPLOYER }],
    referral_slips: [slip(1, SEEKER_A), slip(2, SEEKER_B)],
    referrals: [
      { id: id(501), job_id: JOB, jobseeker_id: SEEKER_A, employer_id: EMPLOYER, status: statusA },
      { id: id(502), job_id: JOB, jobseeker_id: SEEKER_B, employer_id: EMPLOYER, status: statusB },
    ],
  };
}

async function getAs(seeker: string, t: ReturnType<typeof tables>) {
  const fake = createFakeSupabase(t);
  const restore = installFake(supabaseAdmin, fake);
  __setMockAuthSession({ user: { id: seeker, role: "jobseeker" } } as never);
  try {
    const res = await GET();
    const body = await res.json();
    return { status: res.status, body, text: JSON.stringify(body), fake };
  } finally {
    restore();
  }
}

const noContact = (text: string) => !text.includes(CONTACT.person) && !text.includes(CONTACT.phone) && !text.includes(CONTACT.email);

afterEach(() => __setMockAuthSession(undefined));

describe("Part E employer contact on the job seeker's referrals", () => {
  it("before acceptance: no contact fields (referred, rejected, withdrawn), and contact columns are not read", async () => {
    for (const status of ["referred", "rejected", "withdrawn"]) {
      const r = await getAs(SEEKER_A, tables(status));
      assert.equal(r.status, 200);
      assert.equal(r.body.slips.length, 1, status);
      assert.equal("employerContact" in r.body.slips[0], false, status);
      assert.ok(noContact(r.text), status);
      assert.equal(r.fake.queries.some((q) => q.table === "employers"), false, status);
    }
  });

  it("after acceptance (interview, hired): contact person, phone and email are returned", async () => {
    for (const status of ["interview", "hired", "Interview"]) {
      const r = await getAs(SEEKER_A, tables(status));
      assert.equal(r.status, 200);
      assert.deepEqual(r.body.slips[0].employerContact, { contactPerson: CONTACT.person, phone: CONTACT.phone, email: CONTACT.email }, status);
    }
  });

  it("a different job seeker gets nothing from another seeker's accepted referral", async () => {
    // Seeker A's referral is accepted; seeker B has a slip for the same job but is only "referred".
    const b = await getAs(SEEKER_B, tables("interview", "referred"));
    assert.equal(b.status, 200);
    assert.equal(b.body.slips.length, 1);
    assert.equal(b.body.slips[0].slipNumber, "SLIP-SYN-2");
    assert.equal("employerContact" in b.body.slips[0], false);
    assert.ok(noContact(b.text));

    // A job seeker with no slips or referrals gets an empty list.
    const other = await getAs(id(399), tables("hired", "hired"));
    assert.deepEqual(other.body, { slips: [] });

    // Other roles and anonymous requests are refused.
    const t = tables("hired");
    for (const session of [undefined, { user: { id: EMPLOYER, role: "employer" } }]) {
      const fake = createFakeSupabase(t);
      const restore = installFake(supabaseAdmin, fake);
      __setMockAuthSession(session as never);
      try {
        const res = await GET();
        assert.equal(res.status, 401);
        assert.ok(noContact(JSON.stringify(await res.json())));
      } finally {
        restore();
      }
    }
  });
});
