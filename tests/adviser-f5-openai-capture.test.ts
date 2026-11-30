// Adviser review Round 2, F5: captures the REAL OpenAI embedding request body
// at the network edge (placeholder key; fetch is stubbed, nothing is sent).
// The key must be set before the embedding module loads, so it is imported
// dynamically after setting it.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

describe("F5 OpenAI embedding request is redacted", () => {
  it("vacancy text with email, mobile, landline and link", async () => {
    process.env.OPENAI_API_KEY = "synthetic-placeholder-key";
    const { supabaseAdmin } = await import("@/lib/supabase");
    const { createFakeSupabase, installFake } = await import("./helpers/fake-supabase");
    const restore = installFake(supabaseAdmin, createFakeSupabase({ skill_embeddings_cache: [] }));
    const sent: Array<{ url: string; body: string }> = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (url: any, init?: any) => {
      sent.push({ url: String(url), body: String(init?.body ?? "") });
      return new Response(JSON.stringify({ data: [{ embedding: [0.1, 0.2] }] }), { status: 200, headers: { "content-type": "application/json" } });
    }) as typeof fetch;
    try {
      const { getOrGenerateEmbedding } = await import("@/lib/matching/embedding-cache-service");
      const text = "Welder wanted. Email hr.synthetic@synthfab.invalid, text 0917-123-4567, call (083) 533-0000, apply https://synthfab.invalid/apply";
      await getOrGenerateEmbedding(text);
      console.log(`F5_OPENAI requests=${sent.length} url=${sent[0]?.url} body=${sent[0]?.body}`);
      assert.equal(sent.length, 1);
      assert.match(sent[0].url, /api\.openai\.com\/v1\/embeddings/);
      for (const v of ["hr.synthetic@synthfab.invalid", "0917-123-4567", "533-0000", "https://synthfab.invalid"]) {
        assert.ok(!sent[0].body.includes(v), `OpenAI body contains ${v}`);
      }
      assert.ok(sent[0].body.includes("welder wanted"));
    } finally {
      globalThis.fetch = realFetch;
      restore();
      delete process.env.OPENAI_API_KEY;
    }
  });
});
