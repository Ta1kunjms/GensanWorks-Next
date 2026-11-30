// Adviser review 2026-11, item A6 (R101): prototype mark on referral
// documents, on by default, and what the public QR verification returns.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it, afterEach } from "node:test";

import { PROTOTYPE_REFERRAL_MARK, isReferralPrototypeMarkEnabled } from "@/lib/prototype-mark";
import { __setMockAuthSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { GET as verifySlip } from "@/api/public/referrals/[slip-number]/route";
import { createFakeSupabase, installFake } from "./helpers/fake-supabase";

let restore: (() => void) | null = null;
afterEach(() => {
  restore?.();
  restore = null;
  __setMockAuthSession(undefined);
});

describe("A6 prototype mark", () => {
  it("is on by default and only the exact string 'false' turns it off", () => {
    assert.equal(PROTOTYPE_REFERRAL_MARK, "PROTOTYPE SAMPLE – NOT AN OFFICIAL PESO REFERRAL");
    assert.equal(isReferralPrototypeMarkEnabled(undefined), true);
    assert.equal(isReferralPrototypeMarkEnabled(""), true);
    assert.equal(isReferralPrototypeMarkEnabled("FALSE"), true);
    assert.equal(isReferralPrototypeMarkEnabled("0"), true);
    assert.equal(isReferralPrototypeMarkEnabled("false"), false);
  });

  it("both the generated PDF and the printable slip render the mark", () => {
    const pdf = readFileSync("app/components/admin/referral-slip-pdf.tsx", "utf8");
    assert.match(pdf, /prototypeMark = isReferralPrototypeMarkEnabled\(\)/);
    assert.match(pdf, /\{prototypeMark && <Text style=\{markStyles\.banner\} fixed>\{PROTOTYPE_REFERRAL_MARK\}<\/Text>\}/);
    const print = readFileSync("app/admin/applicants/page.tsx", "utf8");
    assert.match(print, /isReferralPrototypeMarkEnabled\(\) && \(/);
    assert.match(print, /\{PROTOTYPE_REFERRAL_MARK\}/);
  });
});

describe("A6 QR verification for an anonymous visitor (records exactly what is returned)", () => {
  it("returns validity, job, employer and a masked name only", async () => {
    const fake = createFakeSupabase({
      referral_slips: [{
        id: "11111111-1111-4111-8111-111111111111",
        slip_number: "RS-2026-SYNTHETIC1",
        issued_at: "2026-11-10T00:00:00Z",
        valid_until: "2026-12-10T00:00:00Z",
        status: "issued",
        qr_code_url: "data:image/png;base64,SYNTHETIC",
        job_id: "22222222-2222-4222-8222-222222222222",
        applicant_id: "33333333-3333-4333-8333-333333333333",
        jobs: { position_title: "Welder", employer_id: "44444444-4444-4444-8444-444444444444", employers: { establishment_name: "Synthetic Fabrication Co.", address: "1 Synthetic St.", city: "General Santos City" } },
      }],
      jobseekers: [{ id: "33333333-3333-4333-8333-333333333333", first_name: "Synthia", middle_name: "Q", last_name: "Testcase", email: "synthia@example.invalid", nsrp_id: "NSRP-SYN-9", profile_image: "https://example.invalid/p.png" }],
      referrals: [],
    });
    restore = installFake(supabaseAdmin, fake);
    __setMockAuthSession(null);
    const res = await verifySlip(new Request("http://x", { headers: { "x-forwarded-for": "203.0.113.9" } }) as any, { params: Promise.resolve({ "slip-number": "RS-2026-SYNTHETIC1" }) } as any);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.applicant.name, "Synthia T.");
    assert.equal(body.applicant.email, "");
    assert.equal(body.applicant.id, null);
    assert.equal(body.applicant.nsrpId, null);
    assert.equal(body.applicant.profileImage, null);
    assert.equal(body.referralId, null);
    assert.equal(body.job.employerId, null);
    // What an anonymous visitor DOES receive (documented in the evidence file):
    assert.equal(body.slipNumber, "RS-2026-SYNTHETIC1");
    assert.equal(body.status, "issued");
    assert.equal(body.job.title, "Welder");
    assert.equal(body.job.employerName, "Synthetic Fabrication Co.");
    assert.equal(body.job.employerAddress, "1 Synthetic St., General Santos City");
    assert.equal(body.id, "11111111-1111-4111-8111-111111111111");
    assert.equal(body.job.id, "22222222-2222-4222-8222-222222222222");
    assert.equal(body.pdfUrl, "data:image/png;base64,SYNTHETIC");
    console.log("ANON_QR_RESPONSE " + JSON.stringify(body));
  });
});
