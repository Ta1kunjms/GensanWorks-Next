// Adviser review 2026-11, B5 (R044): candidate retrieval without pgvector.
// Runs the real DataFetcher (RPC pass + keyword pass + recent-profile backfill
// + eligibility filter, exactly as HybridEngine calls them with limit 100)
// against an in-memory fake that reproduces PostgREST ilike/or semantics.
// 30 synthetic profiles, relevance labelled in advance.
import assert from "node:assert/strict";
import { describe, it, afterEach } from "node:test";

import { supabaseAdmin } from "@/lib/supabase";
import { DataFetcher } from "@/lib/matching/engine/DataFetcher";
import { createFakeSupabase, installFake } from "./helpers/fake-supabase";

const CONSENT = "2026-01-01T00:00:00Z";
const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const JOBS = { welder: uid(9001), cashier: uid(9002), crew: uid(9003) } as const;
type Vac = keyof typeof JOBS;

type P = { key: string; relevantTo: Vac[]; why: string; occ1?: string; occ2?: string; occ3?: string; exp?: string; skills?: string; created: string };

// created_at: smaller month = older profile.
const PROFILES: P[] = [
  // Welder
  { key: "W1", relevantTo: ["welder"], why: "exact title", occ1: "Welder", created: "2026-10-01" },
  { key: "W2", relevantTo: ["welder"], why: "title only in work history", occ1: "Construction Worker", exp: "SMAW Welder", created: "2026-09-01" },
  { key: "W3", relevantTo: ["welder"], why: "alternate title", occ1: "Metal Fabricator", created: "2026-08-01" },
  { key: "W4", relevantTo: ["welder"], why: "misspelling", occ1: "Weldr", created: "2026-07-01" },
  { key: "W5", relevantTo: ["welder"], why: "Cebuano wording", occ1: "Manghihinang", created: "2026-06-01" },
  { key: "W6", relevantTo: ["welder"], why: "title only in preferred occupation 3", occ1: "Helper", occ3: "Welder", created: "2026-05-01" },
  { key: "W7", relevantTo: ["welder"], why: "sparse: only a skill", skills: "welding", created: "2026-04-01" },
  { key: "W8", relevantTo: ["welder"], why: "older profile, exact title", occ1: "Welder", created: "2025-01-15" },
  { key: "W9", relevantTo: ["welder"], why: "transferable: pipe fitter", occ1: "Pipe Fitter", exp: "Pipefitter", created: "2026-03-01" },
  { key: "W10", relevantTo: ["welder"], why: "plural/variant title", occ1: "Welding Technician", created: "2026-02-01" },
  // Cashier
  { key: "C1", relevantTo: ["cashier"], why: "exact title", occ1: "Cashier", created: "2026-10-02" },
  { key: "C2", relevantTo: ["cashier"], why: "Filipino wording", occ1: "Kahera", created: "2026-09-02" },
  { key: "C3", relevantTo: ["cashier"], why: "misspelling", occ1: "Casher", created: "2026-08-02" },
  { key: "C4", relevantTo: ["cashier"], why: "transferable: sales clerk", occ1: "Sales Clerk", exp: "Sales Clerk", created: "2026-07-02" },
  { key: "C5", relevantTo: ["cashier"], why: "combined title", occ1: "Cashier/Bagger", created: "2026-06-02" },
  { key: "C6", relevantTo: ["cashier"], why: "older, title in work history only", occ1: "Office Staff", exp: "Cashier", created: "2025-02-15" },
  { key: "C7", relevantTo: ["cashier"], why: "sparse: no occupation, skill only", skills: "cash handling", created: "2026-05-02" },
  { key: "C8", relevantTo: ["cashier"], why: "transferable: bookkeeper", occ1: "Bookkeeper", created: "2026-04-02" },
  { key: "C9", relevantTo: ["cashier"], why: "occupation 2", occ1: "Encoder", occ2: "Cashier", created: "2026-03-02" },
  // Service crew
  { key: "S1", relevantTo: ["crew"], why: "exact title", occ1: "Service Crew", created: "2026-10-03" },
  { key: "S2", relevantTo: ["crew"], why: "alternate title: waiter", occ1: "Waiter", created: "2026-09-03" },
  { key: "S3", relevantTo: ["crew"], why: "alternate title: food server", occ1: "Food Server", created: "2026-08-03" },
  { key: "S4", relevantTo: ["crew"], why: "partial: crew member", occ1: "Crew Member", created: "2026-07-03" },
  { key: "S5", relevantTo: ["crew"], why: "Filipino/Cebuano wording", occ1: "Tigsilbi sa kan-anan", created: "2026-06-03" },
  { key: "S6", relevantTo: ["crew"], why: "older, title in work history", occ1: "Utility Worker", exp: "Service Crew", created: "2025-03-15" },
  { key: "S7", relevantTo: ["crew"], why: "misspelling", occ1: "Servise Crew", created: "2026-05-03" },
  // Not relevant to any vacancy (precision checks)
  { key: "N1", relevantTo: [], why: "unrelated", occ1: "Nurse", created: "2026-10-04" },
  { key: "N2", relevantTo: [], why: "keyword collision: 'service'", occ1: "Customer Service Representative", created: "2026-09-04" },
  { key: "N3", relevantTo: [], why: "unrelated", occ1: "Driver", created: "2026-08-04" },
  { key: "N4", relevantTo: [], why: "unrelated", occ1: "Teacher", created: "2026-07-04" },
];

function db(fillerNewer: number) {
  const seekers = PROFILES.map((p, i) => ({
    id: uid(i + 1), key: p.key, is_active: true, consent_given_at: CONSENT, job_seeking_status: "actively_looking",
    preferred_occupation_1: p.occ1 ?? null, preferred_occupation_2: p.occ2 ?? null, preferred_occupation_3: p.occ3 ?? null,
    other_skills_others: p.skills ?? null, created_at: `${p.created}T00:00:00Z`,
  }));
  const filler = Array.from({ length: fillerNewer }, (_, i) => ({
    id: uid(5000 + i), key: `F${i}`, is_active: true, consent_given_at: CONSENT, job_seeking_status: "actively_looking",
    preferred_occupation_1: "Farm Worker", preferred_occupation_2: null, preferred_occupation_3: null, created_at: `2026-11-${String(1 + (i % 9)).padStart(2, "0")}T00:00:00Z`,
  }));
  const experience = PROFILES.flatMap((p, i) => (p.exp ? [{ jobseeker_id: uid(i + 1), position: p.exp }] : []));
  return {
    jobs: [
      { id: JOBS.welder, position_title: "Welder" },
      { id: JOBS.cashier, position_title: "Cashier" },
      { id: JOBS.crew, position_title: "Service Crew" },
    ],
    jobseekers: [...seekers, ...filler],
    jobseeker_experience: experience,
  };
}

let restore: (() => void) | null = null;
afterEach(() => { restore?.(); restore = null; });

async function retrieve(vac: Vac, filler: number) {
  const fake = createFakeSupabase(db(filler));
  restore = installFake(supabaseAdmin, fake);
  // Same calls and limits as HybridEngine.match()
  const [vec, sql] = await Promise.all([DataFetcher.fetchRawVector(JOBS[vac], 100), DataFetcher.fetchRawSQL(JOBS[vac], 100)]);
  const viaKeyword = new Set(sql.filter((c) => c.score === 1).map((c) => c.id));
  const pool = new Set(await DataFetcher.filterEligible([...vec, ...sql].map((c) => c.id)));
  restore(); restore = null;
  return { vec: vec.length, viaKeyword, pool };
}

describe("B5 retrieval recall on a labelled synthetic pool", () => {
  for (const filler of [0, 600]) {
    it(`pool of ${PROFILES.length} labelled profiles + ${filler} newer unrelated profiles`, async () => {
      console.log(`\nB5 ===== scenario: ${PROFILES.length} labelled + ${filler} newer filler profiles (total ${PROFILES.length + filler}) =====`);
      for (const vac of Object.keys(JOBS) as Vac[]) {
        const { vec, viaKeyword, pool } = await retrieve(vac, filler);
        const rel = PROFILES.map((p, i) => ({ ...p, id: uid(i + 1) })).filter((p) => p.relevantTo.includes(vac));
        const inPool = rel.filter((p) => pool.has(p.id));
        const byKw = rel.filter((p) => viaKeyword.has(p.id));
        const irrelevantKw = PROFILES.map((p, i) => ({ ...p, id: uid(i + 1) })).filter((p) => !p.relevantTo.includes(vac) && viaKeyword.has(p.id));
        console.log(`B5 [${vac}] pgvector rows=${vec} | pool size=${pool.size} | relevant=${rel.length} | relevant in pool=${inPool.length} | relevant found by keyword=${byKw.length} | irrelevant keyword hits=${irrelevantKw.map((p) => p.key).join(",") || "none"}`);
        for (const p of rel) {
          const how = viaKeyword.has(p.id) ? "KEYWORD" : pool.has(p.id) ? "BACKFILL ONLY" : "MISSED";
          console.log(`B5   ${p.key.padEnd(4)} ${how.padEnd(13)} ${p.why} (created ${p.created})`);
        }
        assert.equal(vec, 0, "match_jobseekers_to_job RPC is absent, so the vector pass returns nothing");
        assert.ok(pool.size <= 500 + 200, "hard ceiling: up to 100 occupation hits + 100 experience hits + backfill to 500");
      }
    });
  }
});
