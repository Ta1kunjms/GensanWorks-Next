// Adviser review Round 3, Part E UI (2026-11-28): the job seeker Referrals page
// shows "Employer contact" only where GET /api/jobseeker/referrals returns
// employerContact (referral at Interview or Hired; see
// adviser-r3-e-employer-contact.test.ts for the server rule).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { EmployerContact } from "../app/jobseeker/referrals/employer-contact";

const CONTACT = { contactPerson: "Synth Contact Person", phone: "09170000101", email: "hr-synthetic@example.invalid" };

describe("Part E Employer contact block", () => {
  it("renders the heading and the three details when the API returned a contact", () => {
    const html = renderToStaticMarkup(createElement(EmployerContact, { contact: CONTACT }));
    assert.match(html, /<h4[^>]*>Employer contact<\/h4>/);
    assert.ok(html.includes(CONTACT.contactPerson));
    assert.ok(html.includes(`href="tel:${CONTACT.phone}"`));
    assert.ok(html.includes(`href="mailto:${CONTACT.email}"`));
  });

  it("renders nothing when the API returned no contact (before Interview/Hired)", () => {
    assert.equal(renderToStaticMarkup(createElement(EmployerContact, { contact: undefined })), "");
    assert.equal(renderToStaticMarkup(createElement(EmployerContact, { contact: null })), "");
  });

  it("with an empty contact, shows the heading and a not-provided note, no blank rows", () => {
    const html = renderToStaticMarkup(createElement(EmployerContact, { contact: { contactPerson: null, phone: "", email: null } }));
    assert.match(html, /Employer contact/);
    assert.match(html, /has not provided contact details/);
    assert.doesNotMatch(html, /<dd/);
  });

  it("the Referrals page passes only the API's employerContact field to the block", () => {
    const src = readFileSync("app/jobseeker/referrals/page.tsx", "utf8");
    assert.match(src, /<EmployerContact contact=\{slip\.employerContact\} \/>/);
    assert.equal((src.match(/<EmployerContact\b/g) ?? []).length, 1);
  });
});

describe("Part E notice to employers", () => {
  it("the employer profile wizard states when contact details are shown, next to the contact fields", () => {
    const src = readFileSync("app/employer/profile/employer-wizard.tsx", "utf8");
    const notice = "Your contact person, phone number, and email will be shown to a job seeker after you move that job seeker&apos;s PESO referral to Interview or Hired.";
    assert.ok(src.includes(notice));
    const at = src.indexOf(notice);
    assert.ok(at > src.indexOf('name="contactPhone"') && at < src.indexOf("SRS Form 2A — Prepared By"));
  });
});
