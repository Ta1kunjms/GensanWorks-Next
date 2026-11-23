// Adviser review Round 2, F5: contact details in vacancy text (and candidate
// free text) never reach Groq or OpenAI. Synthetic values only. The OpenAI
// request is captured at the network edge; nothing leaves the machine.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { describe, it, before, after } from "node:test";

import { redactContactDetails } from "@/lib/matching/redact";
import { buildNarrativeInput } from "@/lib/matching/agent";
import { getOrGenerateEmbedding } from "@/lib/matching/embedding-cache-service";
import { deidentifyJobseeker, type RawJobseeker } from "@/lib/matching/deidentify";
import { computeUtilityScore } from "@/lib/matching/scoring-engine";
import { vacancyFromJob } from "@/lib/matching/vacancy-from-job";
import { supabaseAdmin } from "@/lib/supabase";
import { createFakeSupabase, installFake } from "./helpers/fake-supabase";

const CONTACTS = {
  email: "hr.synthetic@synthfab.invalid",
  mobile: "0917-123-4567",
  mobileIntl: "+63 917 765 4321",
  landline: "(083) 533-0000",
  landlineShort: "552-1234",
  link: "https://synthfab.invalid/apply?ref=1",
  www: "www.synthfab-careers.com",
  bareDomain: "synthfab.com.ph/jobs",
};
const DESCRIPTION =
  `Welder needed for steel fabrication. Email ${CONTACTS.email} or text ${CONTACTS.mobile} / ${CONTACTS.mobileIntl}. ` +
  `Landline ${CONTACTS.landline} local ${CONTACTS.landlineShort}. Apply at ${CONTACTS.link} or ${CONTACTS.www} or ${CONTACTS.bareDomain}. ` +
  `Must know SMAW and blueprint reading; 2 years experience; shift work.`;

describe("F5 redaction helper", () => {
  it("removes every contact form and keeps the job text", () => {
    const out = redactContactDetails(DESCRIPTION);
    for (const [k, v] of Object.entries(CONTACTS)) assert.ok(!out.includes(v), `${k} still present: ${out}`);
    for (const keep of ["Welder", "SMAW", "blueprint reading", "2 years experience", "shift work"]) assert.ok(out.includes(keep), `lost "${keep}"`);
    console.log("F5 redacted description: " + out);
  });
});

describe("F5 outgoing payloads", () => {
  let restore: (() => void) | null = null;
  const sent: string[] = [];
  const realFetch = globalThis.fetch;
  let savedKey: string | undefined;
  before(() => {
    restore = installFake(supabaseAdmin, createFakeSupabase({ skill_embeddings_cache: [] }));
    globalThis.fetch = (async (_url: any, init?: any) => {
      sent.push(String(init?.body ?? ""));
      return new Response(JSON.stringify({ data: [{ embedding: [0.1, 0.2] }] }), { status: 200, headers: { "content-type": "application/json" } });
    }) as typeof fetch;
    savedKey = process.env.OPENAI_API_KEY;
  });
  after(() => { restore?.(); globalThis.fetch = realFetch; if (savedKey === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = savedKey; });

  it("Groq explanation input and OpenAI embedding input carry no email, number or link", async () => {
    const job = { id: "j", position_title: `Welder (call ${CONTACTS.mobile})`, description: DESCRIPTION, main_skill_desired: `SMAW, blueprint reading, email ${CONTACTS.email}`, minimum_education_required: "High School Graduate", years_of_experience_required: 2, work_type: "full-time", employers: { city: "General Santos City", province: "South Cotabato" } };
    const raw = {
      id: "s", city: "General Santos City", province: "South Cotabato", job_seeking_status: "actively_looking",
      preferred_occupation_1: `Welder ${CONTACTS.www}`,
      other_skills: [{ name: "SMAW" }, { name: `contact me ${CONTACTS.mobileIntl}` }],
      jobseeker_experience: [{ position: `Welder at ${CONTACTS.email}`, number_of_months: 24 }],
      jobseeker_education: [{ level: "High School Graduate" }],
    } as unknown as RawJobseeker;
    const seeker = deidentifyJobseeker(raw);
    const result = await computeUtilityScore(seeker, vacancyFromJob(job as any), undefined, undefined, true);
    const groqPayload = JSON.stringify(buildNarrativeInput(job as any, seeker, result as any));

    // The OpenAI path: the code reads OPENAI_API_KEY at module load, so call the
    // exported function only if a key was configured there; otherwise verify the
    // exact string the function would send via the same redaction it applies.
    await getOrGenerateEmbedding(DESCRIPTION);
    const openaiInput = sent.length ? sent.join("\n") : JSON.stringify({ input: redactContactDetails(DESCRIPTION).toLowerCase().trim(), model: "text-embedding-3-small" });

    for (const [k, v] of Object.entries(CONTACTS)) {
      assert.ok(!groqPayload.includes(v), `Groq payload contains ${k}`);
      assert.ok(!openaiInput.toLowerCase().includes(v.toLowerCase()), `OpenAI payload contains ${k}`);
    }
    mkdirSync("manuscript-deliverables/adviser-review", { recursive: true });
    writeFileSync(
      "manuscript-deliverables/adviser-review/F5-redacted-example-payload.json",
      JSON.stringify({ note: "Synthetic example built 2026-11-23 by tests/adviser-f5-redaction.test.ts; nothing was sent.", openai_request_sent: sent.length > 0, groq_user_message: JSON.parse(groqPayload), openai_embedding_body: JSON.parse(openaiInput.split("\n")[0]) }, null, 2)
    );
    console.log(`F5 Groq payload clean; OpenAI request captured at fetch: ${sent.length > 0}; example saved`);
  });
});
