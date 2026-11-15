// B15: deterministic scoring time for one vacancy against a synthetic pool.
// START = just before de-identifying the first profile; END = after the ranked
// list is sorted (the HybridEngine scoring pass). Excludes database reads,
// embedding calls (no key -> f8 fallback) and persistence.
//   B15_MODE=warm|cold  B15_POOL=500  B15_SAMPLES=25
import { performance } from "node:perf_hooks";
import { computeUtilityScore } from "@/lib/matching/scoring-engine";
import { deidentifyJobseeker, type RawJobseeker } from "@/lib/matching/deidentify";
import { vacancyFromJob } from "@/lib/matching/vacancy-from-job";

const POOL = Number(process.env.B15_POOL ?? 500);
const SAMPLES = Number(process.env.B15_SAMPLES ?? 25);
const MODE = process.env.B15_MODE ?? "warm";
const titles = ["Welder", "Cashier", "Service Crew", "Driver", "Electrician", "Clerk", "Cook", "Mason"];

const vacancy = vacancyFromJob({ id: "v", position_title: "Welder", description: "Steel fabrication.", main_skill_desired: "SMAW, blueprint reading", years_of_experience_required: 2, minimum_education_required: "High School Graduate", employers: { city: "General Santos City", province: "South Cotabato" } });
const pool: RawJobseeker[] = Array.from({ length: POOL }, (_, i) => ({
  id: `p${i}`, city: "General Santos City", province: "South Cotabato", job_seeking_status: "actively_looking",
  preferred_occupation_1: titles[i % titles.length],
  other_skills: [{ name: i % 3 ? "SMAW" : "customer service" }, { name: `skill ${i % 17}` }],
  jobseeker_experience: [{ position: titles[(i + 1) % titles.length], number_of_months: (i % 60) + 1 }],
  jobseeker_education: [{ level: i % 2 ? "High School Graduate" : "College Graduate" }],
}) as unknown as RawJobseeker);

async function pass(): Promise<number> {
  const t0 = performance.now();
  const scored = await Promise.all(pool.map(async (r) => ({ id: (r as any).id, s: (await computeUtilityScore(deidentifyJobseeker(r), vacancy, undefined, undefined, true)).final_score })));
  scored.sort((a, b) => b.s - a.s);
  return performance.now() - t0;
}

const pct = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)]; };

async function main() {
  if (MODE === "cold") {
    console.log(`B15_COLD_SAMPLE_MS ${(await pass()).toFixed(2)}`);
    return;
  }
  await pass(); // discard one warm-up
  const xs: number[] = [];
  for (let i = 0; i < SAMPLES; i++) xs.push(await pass());
  console.log(`B15_WARM pool=${POOL} samples=${xs.length} median_ms=${pct(xs, 50).toFixed(2)} p95_ms=${pct(xs, 95).toFixed(2)} min_ms=${Math.min(...xs).toFixed(2)} max_ms=${Math.max(...xs).toFixed(2)}`);
  console.log(`B15_WARM_SAMPLES ${xs.map((x) => x.toFixed(2)).join(",")}`);
}
main();
