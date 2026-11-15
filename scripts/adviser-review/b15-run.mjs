#!/usr/bin/env node
// Runs B15: N cold samples (one fresh Node/tsx process each) then a warm series.
import { spawnSync } from "node:child_process";
const N = Number(process.env.B15_COLD_N ?? 20);
const cmd = "npx tsx --tsconfig tsconfig.standalone.json --import ./tests/test-env.ts scripts/adviser-review/b15-perf.ts";
const cold = [];
for (let i = 0; i < N; i++) {
  const r = spawnSync(cmd, { shell: true, encoding: "utf8", env: { ...process.env, B15_MODE: "cold" } });
  const m = /B15_COLD_SAMPLE_MS ([\d.]+)/.exec(r.stdout);
  if (m) cold.push(Number(m[1]));
}
const s = [...cold].sort((a, b) => a - b);
const p = (q) => s[Math.min(s.length - 1, Math.ceil((q / 100) * s.length) - 1)];
console.log(`B15_COLD pool=500 samples=${cold.length} median_ms=${p(50)?.toFixed(2)} p95_ms=${p(95)?.toFixed(2)} min_ms=${s[0]?.toFixed(2)} max_ms=${s.at(-1)?.toFixed(2)}`);
console.log(`B15_COLD_SAMPLES ${cold.map((x) => x.toFixed(2)).join(",")}`);
const warm = spawnSync(cmd, { shell: true, encoding: "utf8", env: { ...process.env, B15_MODE: "warm", B15_SAMPLES: "25" } });
console.log(warm.stdout.split("\n").filter((l) => l.startsWith("B15_")).join("\n"));
console.log("NOT RUN: one explanation call (no Groq key available to the agent); dashboard load (needs a running app against a database with synthetic data; the only connected database is production).");
