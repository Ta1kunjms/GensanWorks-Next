// B14: example outbound payloads built by the production code from ONE synthetic
// profile that deliberately contains identifying text (names, contacts, company
// names, school names, free-text responsibilities). Nothing is sent anywhere.
//   npx tsx --tsconfig tsconfig.standalone.json --import ./tests/test-env.ts scripts/adviser-review/b14-payloads.ts
// Modules are imported inside main() AFTER a placeholder OpenAI key is set and
// fetch is stubbed, so the real embedding service builds the real request body.
import type { RawJobseeker } from "@/lib/matching/deidentify";

const raw = {
  id: "00000000-0000-4000-8000-0000000000b1",
  first_name: "Synthia", last_name: "Testcase", email: "synthia@example.invalid", phone: "09170000000",
  tin: "000-000-000-000", religion: "SyntheticFaith", gender: "Female", birth_date: "1995-05-05", civil_status: "Single",
  barangay: "Barangay Synthetic", house_number: "12 Sample St.", city: "General Santos City", province: "South Cotabato",
  is_pwd: true, disability_visual: true, is_four_ps: true, household_id_no: "HH-SYNTH-01",
  job_seeking_status: "actively_looking", preferred_occupation_1: "Welder",
  other_skills: [{ name: "SMAW" }, { name: "Blueprint Reading" }], other_skills_others: "Steel cutting",
  jobseeker_experience: [{ position: "Welder", company_name: "Synthetic Steel Works Inc.", number_of_months: 30, responsibilities: "Worked under supervisor Juan Synthetic at Synthetic Steel Works, contact 0917-000-0001" }],
  jobseeker_education: [{ level: "High School Graduate", course: "Welding Technology NC II", school_name: "Synthetic National High School" }],
  jobseeker_languages: [{ language: "Cebuano" }, { language: "Filipino" }],
} as unknown as RawJobseeker;

const job = {
  id: "00000000-0000-4000-8000-0000000000b2",
  position_title: "Welder",
  description: "Synthetic Fab Corp needs a welder. Apply to HR head Maria Synthetic, maria@synthfab.invalid, 0918-000-0002.",
  main_skill_desired: "SMAW, blueprint reading",
  minimum_education_required: "High School Graduate",
  years_of_experience_required: 2,
  work_type: "full-time",
  employers: { city: "General Santos City", province: "South Cotabato", establishment_name: "Synthetic Fab Corp" },
};

async function main() {
  process.env.OPENAI_API_KEY = "synthetic-placeholder-key";
  const bodies: string[] = [];
  globalThis.fetch = (async (url: unknown, init?: { body?: unknown }) => {
    if (!String(url).includes("api.openai.com")) throw new Error("unexpected network call");
    bodies.push(String(init?.body ?? ""));
    return new Response(JSON.stringify({ data: [{ embedding: [0.1, 0.2] }] }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  const { supabaseAdmin } = await import("@/lib/supabase");
  (supabaseAdmin as any).from = () => { const c: any = { select: () => c, eq: () => c, in: () => c, maybeSingle: async () => ({ data: null, error: null }), upsert: () => ({ then: (r: any) => r({ error: null }) }) }; return c; };
  const { deidentifyJobseeker } = await import("@/lib/matching/deidentify");
  const { computeUtilityScore } = await import("@/lib/matching/scoring-engine");
  const { vacancyFromJob } = await import("@/lib/matching/vacancy-from-job");
  const { buildNarrativeInput } = await import("@/lib/matching/agent");
  const { getOrGenerateEmbedding } = await import("@/lib/matching/embedding-cache-service");

  const seeker = deidentifyJobseeker(raw);
  const result = await computeUtilityScore(seeker, vacancyFromJob(job as any), undefined, undefined, true);
  const explanation = buildNarrativeInput(job as any, seeker, result as any);

  // The same embedding inputs agent.ts requests (skill names, f8 profile text,
  // f8 vacancy description), sent through the REAL service; bodies captured at fetch.
  const profileText = [...seeker.skills.map((s) => s.name), ...seeker.work_history.map((w) => w.role_title), ...seeker.preferred_occupations, seeker.education_course].filter(Boolean).join(" ").toLowerCase().trim();
  const inputs = [...vacancyFromJob(job as any).requiredSkills.map((s) => s.name), ...seeker.skills.map((s) => s.name), profileText, (job.description || "").toLowerCase().trim()];
  for (const t of inputs) await getOrGenerateEmbedding(t);
  const embeddingPayloads = bodies.map((b) => JSON.parse(b));

  console.log("=== Explanation call payload (Groq chat.completions user message) ===");
  console.log(JSON.stringify(explanation, null, 2));
  console.log("\n=== Embedding request bodies captured at fetch (OpenAI /v1/embeddings) ===");
  console.log(JSON.stringify(embeddingPayloads, null, 2));

  const probes: Record<string, string> = {
    "candidate first name": "Synthia", "candidate email": "synthia@example.invalid", "candidate phone": "09170000000", "TIN": "000-000-000-000",
    religion: "SyntheticFaith", gender: "Female", "birth date": "1995-05-05", barangay: "Barangay Synthetic", "4Ps household id": "HH-SYNTH-01",
    "candidate employer (company) name": "Synthetic Steel Works", "school name": "Synthetic National High School",
    "free-text responsibilities (supervisor name)": "Juan Synthetic",
    "vacancy employer name (establishment)": "Synthetic Fab Corp", "person named in vacancy text": "Maria Synthetic", "email in vacancy text": "maria@synthfab.invalid", "phone in vacancy text": "0918-000-0002",
  };
  const g = JSON.stringify(explanation);
  const e = JSON.stringify(embeddingPayloads);
  console.log("\n=== Leak check (probe found in payload?) ===");
  for (const [k, v] of Object.entries(probes)) console.log(`B14_LEAK ${k.padEnd(45)} groq=${g.includes(v) ? "YES" : "no "} openai=${e.includes(v.toLowerCase()) || e.includes(v) ? "YES" : "no "}`);
}
main();
