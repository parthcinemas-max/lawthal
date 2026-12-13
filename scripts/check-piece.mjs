// Check a rewritten piece before it replaces the published one.
// Usage: node scripts/check-piece.mjs <rewrite.json>   (the file holds the rewritten fields and "slug")
import fs from "node:fs";
import { validateArticle, bodyWords, articleWords, claimsOf } from "./lib/content.mjs";

const file = process.argv[2];
const r = JSON.parse(fs.readFileSync(file, "utf8"));
const raw = JSON.parse(fs.readFileSync(new URL("../content/articles.json", import.meta.url), "utf8"));
const list = Array.isArray(raw) ? raw : raw.articles;
const old = list.find((x) => x.slug === r.slug);
if (!old) { console.error(`no published piece with slug ${r.slug}`); process.exit(1); }
const a = { ...old, ...r, revised: r.revised || "2026-12-08" };
const problems = validateArticle(a);
// Extra checks for rewrites.
const all = [...a.sections.flatMap((s) => s.paragraphs.flatMap(claimsOf)), ...(a.takeaways || []).flatMap(claimsOf),
  ...(a.forCorporates ? claimsOf(a.forCorporates) : []), ...(a.forStudents ? claimsOf(a.forStudents) : []),
  ...(a.quiz || []).map((q) => ({ text: q.why, evidence: q.evidence || [] }))];
if (!(a.quiz || []).every((q) => q.evidence?.length)) problems.push("every quiz explanation needs evidence");
const used = new Set(all.flatMap((c) => (c.evidence || []).map((e) => e.source)));
a.sources.forEach((s, i) => { if (!used.has(i)) problems.push(`source ${i + 1} (${s.publisher}) is listed but never used as evidence`); });
const headings = a.sections.map((s) => s.heading);
if (headings.length < 7) problems.push(`only ${headings.length} sections; the lens needs at least 7`);
console.log(`${r.slug}\n  analysis words ${bodyWords(a)}, total ${articleWords(a)}, sentences ${all.length}, sources ${a.sources.length}`);
console.log(`  sections: ${headings.join(" | ")}`);
console.log(problems.length ? "  PROBLEMS:\n   - " + problems.join("\n   - ") : "  OK: passes every check");
process.exit(problems.length ? 2 : 0);
