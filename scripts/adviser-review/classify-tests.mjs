#!/usr/bin/env node
// B2: runs every unit-test file on its own and classifies what it depends on.
// Classification is from the file source (heuristic, listed per file so a
// human can check it):
//   static      - reads source files and asserts on their text
//   pure        - calls functions directly with in-memory values
//   mocked      - replaces Supabase / auth / fetch / modules with stubs
//   live-server - sends HTTP to a running app (BASE_URL); skipped when none
// No unit-test file talks to a real database or AI provider: tests/test-env.ts
// sets placeholder credentials on ".invalid" hosts before any test loads.
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith(".test.ts") ? [p] : [];
  });
}

const files = [...walk("tests"), "app/lib/matching/__tests__/bias.test.ts"].map((f) => f.replace(/\\/g, "/")).sort();

function classify(src) {
  const tags = [];
  if (/BASE_URL|baseUrl|PLAYWRIGHT|smoke server/i.test(src) && /fetch\(/.test(src)) tags.push("live-server (skips without BASE_URL)");
  if (/__setMockAuthSession|mock\.module|mock\.method|\.from = |createFakeSupabase|installFake|globalThis\.fetch\s*=|mock\.fn/.test(src)) tags.push("mocked");
  if (/readFileSync|readSource|existsSync/.test(src)) tags.push("static");
  if (tags.length === 0) tags.push("pure");
  return tags.join(" + ");
}

const rows = [];
let total = { tests: 0, pass: 0, fail: 0, skipped: 0 };
for (const f of files) {
  const r = spawnSync(
    `npx tsx --tsconfig tsconfig.standalone.json --import ./tests/test-env.ts --test --experimental-test-module-mocks "${f}"`,
    { shell: true, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }
  );
  const out = `${r.stdout}\n${r.stderr}`;
  const num = (k) => Number((out.match(new RegExp(`ℹ ${k} (\\d+)`)) ?? [])[1] ?? NaN);
  const row = { file: f, tests: num("tests"), pass: num("pass"), fail: num("fail"), skipped: num("skipped"), kind: classify(readFileSync(f, "utf8")), inNpmTest: f.startsWith("tests/") };
  rows.push(row);
  if (row.inNpmTest) for (const k of Object.keys(total)) total[k] += row[k] || 0;
}

console.log("| File | In `npm test` | Tests | Pass | Fail | Skipped | Dependencies |");
console.log("|---|---|---|---|---|---|---|");
for (const r of rows) console.log(`| ${r.file} | ${r.inNpmTest ? "yes" : "no"} | ${r.tests} | ${r.pass} | ${r.fail} | ${r.skipped} | ${r.kind} |`);
console.log(`\nSum over files in npm test glob: tests ${total.tests}, pass ${total.pass}, fail ${total.fail}, skipped ${total.skipped}`);
const byKind = {};
for (const r of rows) byKind[r.kind] = (byKind[r.kind] ?? 0) + (r.tests || 0);
console.log("Tests by dependency class (all files incl. bias.test.ts):", JSON.stringify(byKind));
