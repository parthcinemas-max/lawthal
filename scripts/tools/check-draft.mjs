// Checks draft pieces against every newsroom gate before the fact-check, without saving anything.
//   node scripts/tools/check-draft.mjs <pieces.json> <dossier.md>
// Runs newsroom-add's gates in dry-run mode (verified/complianceOk assumed) plus the extra checks of check-piece.mjs.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { validateArticle, bodyWords, articleWords, claimsOf } from "../lib/content.mjs";

const [file, dossier] = process.argv.slice(2);
const pieces = JSON.parse(fs.readFileSync(file, "utf8"));
const tmp = path.join(os.tmpdir(), `draft-${process.pid}.json`);
fs.writeFileSync(tmp, JSON.stringify(pieces.map((p) => ({ ...p, verified: true, complianceOk: true }))));
let out = "";
try { out = execFileSync("node", ["scripts/newsroom-add.mjs", tmp, dossier, "--dry-run"], { encoding: "utf8" }); }
catch (e) { out = e.stdout || String(e); }
console.log(out.trim());
for (const a of pieces) {
  const problems = [];
  const all = [...a.sections.flatMap((s) => s.paragraphs.flatMap(claimsOf)), ...(a.takeaways || []).flatMap(claimsOf),
    ...(a.forCorporates ? claimsOf(a.forCorporates) : []), ...(a.forStudents ? claimsOf(a.forStudents) : [])];
  if (!(a.quiz || []).every((q) => q.evidence?.length)) problems.push("every quiz explanation needs evidence");
  const used = new Set([...all, ...(a.quiz || [])].flatMap((c) => (c.evidence || []).map((e) => e.source)));
  a.sources.forEach((s, i) => { if (!used.has(i)) problems.push(`source ${i} (${s.title.slice(0, 50)}) is listed but never used as evidence`); });
  if (a.sections.length < 7) problems.push(`only ${a.sections.length} sections; the lens needs at least 7`);
  console.log(`${a.title.slice(0, 80)}\n  analysis words ${bodyWords(a)}, total ${articleWords(a)}, sections ${a.sections.length}`);
  console.log(problems.length ? "  EXTRA PROBLEMS:\n   - " + problems.join("\n   - ") : "  extra checks OK");
}
fs.rmSync(tmp, { force: true });
