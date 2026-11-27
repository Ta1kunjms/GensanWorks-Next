// Adviser review 2026-11, B8 (R073): provider failure paths. The network
// edge (globalThis.fetch) is stubbed so the real groq-sdk client, its built-in
// retries and the app's primary -> fallback -> score-only cascade all run.
// No request leaves the machine. Synthetic job/candidate in an in-memory DB.
import assert from "node:assert/strict";
import { describe, it, before, after } from "node:test";

import { supabaseAdmin } from "@/lib/supabase";
import { matchJobToSeeker, setNarrativeAttemptObserver, type NarrativeAttemptEvent } from "@/lib/matching/agent";
import { NO_GAP_STATEMENT } from "@/lib/matching/explanation-contract";
import { createFakeSupabase, installFake } from "./helpers/fake-supabase";

const PRIMARY = "openai/gpt-oss-120b";
const FALLBACK = "openai/gpt-oss-20b";
const JOB = "00000000-0000-4000-8000-000000000901";
const SEEKER = "00000000-0000-4000-8000-000000000001";

const VALID = JSON.stringify({
  headline: "Lists SMAW, a named vacancy skill.",
  narrative: "The candidate lists SMAW, which the vacancy names as a skill, and reports work history as a welder. Education is on file as High School Graduate, which meets the stated requirement. The supplied information does not establish a requirement gap. Staff should confirm details during screening; this text supports, and does not replace, the officer's decision.",
  summary: "SMAW listed; welder work history; education meets the stated level.",
  strengths: [{ statement: "Lists SMAW.", evidence_ids: ["C1"] }],
  gaps: [],
  no_gap_statement: NO_GAP_STATEMENT,
  suggestions: [],
  data_quality_note: null,
  // Not part of the v4.2 schema (A2); kept to show that a stray label from a model is ignored.
  recommendation: "Strong fit",
});
const UNGROUNDED = JSON.stringify({ ...JSON.parse(VALID), strengths: [{ statement: "Holds a TESDA NC II.", evidence_ids: ["C99"] }] });

type Behaviour = "ok" | "timeout" | "malformed" | "http500" | "ungrounded";

function completion(content: string) {
  return new Response(JSON.stringify({ id: "x", object: "chat.completion", choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }] }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

let calls: Array<{ model: string; behaviour: Behaviour }> = [];
let plan: Record<string, Behaviour> = {};
const realFetch = globalThis.fetch;

function stubFetch() {
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(input?.url ?? input);
    if (!url.includes("api.groq.com")) throw new Error(`unexpected network call in test: ${url}`);
    const body = JSON.parse(String(init?.body ?? "{}"));
    const behaviour = plan[body.model] ?? "http500";
    calls.push({ model: body.model, behaviour });
    switch (behaviour) {
      case "ok": return completion(VALID);
      case "ungrounded": return completion(UNGROUNDED);
      case "malformed": return completion("{ this is not json");
      case "http500": return new Response(JSON.stringify({ error: { message: "synthetic 500" } }), { status: 500, headers: { "content-type": "application/json" } });
      case "timeout": {
        // Equivalent to the SDK hitting its own 60 s timeout, without waiting 60 s.
        const err = new Error("The operation was aborted due to timeout");
        err.name = "TimeoutError";
        throw err;
      }
    }
  }) as typeof fetch;
}

const ENV_KEYS = ["GROQ_API_KEY", "GROQ_API_KEYS", "GROQ_PRIMARY_MODEL", "GROQ_FALLBACK_MODEL", "MATCHING_NARRATIVE_LIVE_EVAL", "MATCHING_NARRATIVE_PILOT_MODE", "DISABLE_NARRATIVE"];
const saved: Record<string, string | undefined> = {};
before(() => {
  for (const k of ENV_KEYS) saved[k] = process.env[k];
  process.env.GROQ_API_KEY = "synthetic-placeholder-key";
  delete process.env.GROQ_API_KEYS;
  process.env.GROQ_PRIMARY_MODEL = PRIMARY;
  process.env.GROQ_FALLBACK_MODEL = FALLBACK;
  process.env.MATCHING_NARRATIVE_LIVE_EVAL = "true"; // bypass the NODE_ENV=test stub so the real cascade runs
  delete process.env.MATCHING_NARRATIVE_PILOT_MODE; // pilot mode ON (default)
  delete process.env.DISABLE_NARRATIVE;
  stubFetch();
});
after(() => {
  globalThis.fetch = realFetch;
  setNarrativeAttemptObserver(null);
  for (const k of ENV_KEYS) (saved[k] === undefined ? delete process.env[k] : (process.env[k] = saved[k]));
});

function db() {
  return createFakeSupabase({
    jobs: [{ id: JOB, position_title: "Welder", description: "smaw welding", main_skill_desired: "SMAW", minimum_education_required: "High School Graduate", years_of_experience_required: 2, employers: { city: "General Santos City", province: "South Cotabato" } }],
    jobseekers: [{
      id: SEEKER, is_active: true, consent_given_at: "2026-11-01T00:00:00Z", job_seeking_status: "actively_looking",
      city: "General Santos City", province: "South Cotabato", preferred_occupation_1: "Welder",
      other_skills: [{ name: "SMAW" }],
      jobseeker_experience: [{ position: "Welder", number_of_months: 24 }],
      jobseeker_education: [{ level: "High School Graduate" }],
    }],
  });
}

async function scenario(name: string, p: Record<string, Behaviour>) {
  calls = [];
  plan = p;
  const events: NarrativeAttemptEvent[] = [];
  setNarrativeAttemptObserver((e) => events.push({ ...e, raw: undefined }));
  const fake = db();
  const restore = installFake(supabaseAdmin, fake);
  const t0 = Date.now();
  const r = await matchJobToSeeker(JOB, SEEKER);
  const ms = Date.now() - t0;
  restore();
  assert.ok(r.ok, JSON.stringify(!r.ok && r.error));
  const stored = fake.mutations.find((m) => m.table === "job_match_scores")?.values as any;
  const perModel = (m: string) => calls.filter((c) => c.model === m).length;
  const line = {
    scenario: name,
    http_requests_primary: perModel(PRIMARY),
    http_requests_fallback: perModel(FALLBACK),
    app_attempts: events.map((e) => `${e.model.split("/")[1]}#${e.attempt}:${e.outcome}${e.status ? `(${e.status})` : ""}`).join(" -> "),
    narrative_status: r.value.result.narrative_status,
    narrative_provider: r.value.result.narrative_provider,
    narrative_reason: r.value.result.narrative_reason,
    stored_utility_score: stored?.utility_score,
    stored_grade: stored?.grade,
    stored_gaps: stored?.gaps,
    elapsed_ms: ms,
  };
  console.log("B8 " + JSON.stringify(line));
  return line;
}

describe("B8 provider failure paths (pilot mode, one API key)", () => {
  let baseline: Awaited<ReturnType<typeof scenario>>;

  it("baseline: primary succeeds", async () => {
    baseline = await scenario("primary ok", { [PRIMARY]: "ok", [FALLBACK]: "ok" });
    assert.equal(baseline.narrative_status, "available");
    assert.equal(baseline.narrative_provider, PRIMARY);
    assert.equal(baseline.http_requests_primary, 1);
  });

  it("primary times out, fallback succeeds", async () => {
    const r = await scenario("primary timeout -> fallback ok", { [PRIMARY]: "timeout", [FALLBACK]: "ok" });
    assert.equal(r.narrative_provider, FALLBACK);
    assert.equal(r.http_requests_primary, 3, "1 request + 2 groq-sdk retries");
    assert.equal(r.stored_utility_score, baseline.stored_utility_score);
  });

  it("primary returns malformed JSON, fallback succeeds", async () => {
    const r = await scenario("primary malformed JSON -> fallback ok", { [PRIMARY]: "malformed", [FALLBACK]: "ok" });
    assert.equal(r.narrative_provider, FALLBACK);
    assert.equal(r.http_requests_primary, 1, "a 200 with bad JSON is not retried by the SDK");
    assert.equal(r.stored_utility_score, baseline.stored_utility_score);
  });

  it("primary output fails the grounding check, fallback succeeds", async () => {
    const r = await scenario("primary ungrounded -> fallback ok", { [PRIMARY]: "ungrounded", [FALLBACK]: "ok" });
    assert.equal(r.narrative_provider, FALLBACK);
    assert.equal(r.stored_utility_score, baseline.stored_utility_score);
  });

  it("primary HTTP 500, fallback succeeds", async () => {
    const r = await scenario("primary 500 -> fallback ok", { [PRIMARY]: "http500", [FALLBACK]: "ok" });
    assert.equal(r.narrative_provider, FALLBACK);
    assert.equal(r.http_requests_primary, 3);
    assert.equal(r.stored_utility_score, baseline.stored_utility_score);
  });

  it("both fail: score-only result, score unchanged, no Cloudflare/Ollama call", async () => {
    const r = await scenario("primary 500 + fallback timeout -> score-only", { [PRIMARY]: "http500", [FALLBACK]: "timeout" });
    assert.equal(r.narrative_status, "unavailable");
    assert.equal(r.narrative_reason, "primary_and_fallback_unavailable");
    assert.equal(r.narrative_provider, null);
    assert.equal(r.stored_utility_score, baseline.stored_utility_score);
    assert.equal(r.stored_grade, baseline.stored_grade);
    assert.deepEqual(r.stored_gaps, []);
    assert.equal(r.http_requests_primary + r.http_requests_fallback, 6);
  });

  it("both return malformed JSON: score-only", async () => {
    const r = await scenario("both malformed -> score-only", { [PRIMARY]: "malformed", [FALLBACK]: "malformed" });
    assert.equal(r.narrative_status, "unavailable");
    assert.equal(r.stored_utility_score, baseline.stored_utility_score);
  });
});

describe("B8 with two API keys (GROQ_API_KEYS)", () => {
  it("both fail: up to 2 app attempts per model x 3 SDK tries", async () => {
    process.env.GROQ_API_KEYS = "synthetic-key-a,synthetic-key-b";
    try {
      const r = await scenario("2 keys, both models 500 -> score-only", { [PRIMARY]: "http500", [FALLBACK]: "http500" });
      assert.equal(r.http_requests_primary, 6);
      assert.equal(r.http_requests_fallback, 6);
      assert.equal(r.narrative_status, "unavailable");
    } finally {
      delete process.env.GROQ_API_KEYS;
    }
  });
});
