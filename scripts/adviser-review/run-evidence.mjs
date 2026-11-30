#!/usr/bin/env node
// Runs one evidence command and writes manuscript-deliverables/adviser-review/<id>.md
// with date/time, git commit, environment, exact command, full raw output and
// exit code. The plain-English result is added by hand afterwards.
//
// Usage: node scripts/adviser-review/run-evidence.mjs <id> "<title>" "<environment>" -- <command...>
import { spawnSync, execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const argv = process.argv.slice(2);
const sep = argv.indexOf("--");
if (sep < 3) {
  console.error('usage: run-evidence.mjs <id> "<title>" "<environment>" -- <command...>');
  process.exit(2);
}
const [id, title, environment] = argv;
const command = argv.slice(sep + 1).join(" ");

const outDir = path.join("manuscript-deliverables", "adviser-review");
mkdirSync(outDir, { recursive: true });

const commit = execSync("git rev-parse HEAD").toString().trim();
const dirty = execSync("git status --porcelain -- app tests scripts").toString().trim();
// Frozen build for all Part B evidence (application code). Later commits add tests/scripts only.
// Round 1 freeze by default; Round 2 reruns pass ADVISER_FREEZE=<fix commit>.
const FREEZE = execSync(`git rev-parse ${process.env.ADVISER_FREEZE ?? "3482068158956184ba2ce36e75715828344446f7"}`).toString().trim();
const appDiff = execSync(`git diff --stat ${FREEZE} -- app supabase package.json package-lock.json`).toString().trim();
const appCheck = appDiff ? `**DIFFERS from freeze ${FREEZE.slice(0, 7)}:** ${appDiff.split("\n").pop()}` : `identical to freeze \`${FREEZE.slice(0, 7)}\` (git diff of app/, supabase/, package files is empty)`;
const started = new Date();
const res = spawnSync(command, { shell: true, encoding: "utf8", maxBuffer: 256 * 1024 * 1024, env: process.env });
const ended = new Date();
const raw = `${res.stdout ?? ""}${res.stderr ? `\n--- stderr ---\n${res.stderr}` : ""}`;

const local = (d) => d.toLocaleString("en-PH", { timeZone: "Asia/Manila", hour12: false });
const md = `# ${id} — ${title}

| Field | Value |
|---|---|
| Date and time (start) | ${local(started)} Asia/Manila (${started.toISOString()}) |
| Date and time (end) | ${local(ended)} Asia/Manila |
| Git commit | \`${commit}\`${dirty ? " (uncommitted changes in app/tests/scripts at run time: see note)" : ""} |
| Application code | ${appCheck} |
| Environment | ${environment} |
| Machine | ${os.type()} ${os.release()}, ${os.cpus()[0]?.model ?? "CPU"} ×${os.cpus().length}, ${Math.round(os.totalmem() / 2 ** 30)} GB RAM, Node ${process.version} |
| Exact command | \`${command}\` |
| Exit code | ${res.status} |

## Result (plain English)

_PENDING_

## Raw output

\`\`\`text
${raw.replace(/```/g, "ʼʼʼ")}
\`\`\`
${dirty ? `\nNote: \`git status --porcelain -- app tests scripts\` at run time:\n\n\`\`\`text\n${dirty}\n\`\`\`\n` : ""}`;

const file = path.join(outDir, `${id}.md`);
writeFileSync(file, md);
console.log(`wrote ${file} (exit ${res.status}, ${raw.length} chars)`);
process.exit(0);
