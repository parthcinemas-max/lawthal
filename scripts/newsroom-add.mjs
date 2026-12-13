// Adds pieces researched and written in a Claude session (see NEWSROOM.md) to content/articles.json,
// after the same gates the API pipeline applies. Nothing reaches the site without passing all of them.
//
//   node scripts/newsroom-add.mjs <pieces.json> <dossier.md> [--catch-up] [--dry-run]
//
// pieces.json: an array of article objects in the content/articles.json schema (without status, review
// or publishAt), each with "significance" (1-10, as re-rated by the fact-checker), "verified": true and
// "complianceOk": true from the independent fact-check, and "imageId" from media/library.json.
// dossier.md: the research dossier; every evidence quotation must appear in it word for word.
import fs from "node:fs";
import path from "node:path";
import { CONFIG, ROOT, loadArticles, saveArticles, validateArticle, articleWords, complianceFlags, claimsOf, slugify } from "./lib/content.mjs";

const [file, dossierFile] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const DRY = process.argv.includes("--dry-run");
const CATCH_UP = process.argv.includes("--catch-up");   // publish at once (schedule.mjs --catch-up)
if (!file || !dossierFile) { console.error("usage: node scripts/newsroom-add.mjs <pieces.json> <dossier.md> [--dry-run]"); process.exit(1); }
const pieces = JSON.parse(fs.readFileSync(file, "utf8"));
const dossier = fs.readFileSync(dossierFile, "utf8");
const LIBRARY = JSON.parse(fs.readFileSync(path.join(ROOT, "media", "library.json"), "utf8"));
const HARD_BLOCK = new Set(["protected-identity", "in-camera", "prediction", "advice", "symbol-image"]);
const OFFICIAL = CONFIG.ai.officialDomains ?? [];
const MIN_SIG = CONFIG.schedule.minSignificance ?? 0;
const MIN_DATE = CONFIG.schedule.minEventDate || "";
const TODAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

const norm = (t) => String(t).toLowerCase().replace(/[“”"‘’']/g, "").replace(/[–—]/g, "-").replace(/\s+/g, " ").trim();
const quotesOf = (a) => [
  ...a.sections.flatMap((x) => x.paragraphs.flatMap((p) => claimsOf(p))), ...(a.takeaways || []).flatMap(claimsOf),
  ...claimsOf(a.forCorporates), ...claimsOf(a.forStudents), ...(a.quiz || []).map((q) => ({ evidence: q.evidence || [] })),
].flatMap((c) => (c.evidence || []).map((e) => e.quote).filter(Boolean));
const isOfficial = (url) => { try { const h = new URL(url).hostname.replace(/^www\./, ""); return OFFICIAL.some((d) => h === d || h.endsWith("." + d)); } catch { return false; } };

const existing = loadArticles();
const added = [];
let failed = 0;
for (const p of pieces) {
  const rec = { ...p };
  rec.slug = rec.slug ? slugify(rec.slug) : slugify(rec.title).slice(0, 70) + "-" + rec.eventDate.replaceAll("-", "");
  rec.published = TODAY;
  rec.kind = rec.format === "Guide" ? "guide" : rec.format === "Commentary" ? "commentary" : "analysis";   // guides (Request 11); commentary on official updates (Requests 9, 10)
  delete rec.status; delete rec.publishAt; delete rec.review;
  const { verified, complianceOk, imageId } = rec;
  delete rec.verified; delete rec.complianceOk; delete rec.imageId;
  const pic = LIBRARY.find((i) => String(i.id) === String(imageId));
  if (pic) rec.image = { id: pic.id, alt: pic.alt, focus: pic.focus || "50% 50%" };
  rec.status = "approved";
  if (CATCH_UP) rec.catchUp = true;
  rec.review = { editor: "Automated standards check (AI, Claude session)", at: new Date().toISOString(), flagsAcknowledged: [] };
  const flags = complianceFlags(rec);
  rec.review.flagsAcknowledged = flags.map((f) => f.id);
  const reasons = [
    ...(verified !== true ? ["not marked verified by the independent fact-check"] : []),
    ...(complianceOk !== true ? ["not cleared for compliance by the independent fact-check"] : []),
    ...(!pic ? [`imageId ${imageId} is not in media/library.json`] : []),
    ...flags.filter((f) => HARD_BLOCK.has(f.id)).map((f) => `hard block: ${f.id} (${f.why})`),
    ...validateArticle(rec),
    ...quotesOf(rec).filter((q) => !norm(dossier).includes(norm(q))).map((q) => `quotation not in the dossier: "${q.slice(0, 70)}"`),
    ...(!rec.sources.some((x) => isOfficial(x.url)) ? ["no official primary source (see ai.officialDomains)"] : []),
    ...(MIN_DATE && !((rec.eventDate || "") >= MIN_DATE) ? [`eventDate ${rec.eventDate} before ${MIN_DATE} (publisher: nothing older than December 2026)`] : []),
    ...((rec.significance || 0) < (CONFIG.schedule.minSignificanceBySection?.[rec.section] ?? MIN_SIG) ? [`significance ${rec.significance} below ${CONFIG.schedule.minSignificanceBySection?.[rec.section] ?? MIN_SIG}`] : []),
    ...([...existing, ...added].some((e) => e.slug === rec.slug) ? ["duplicate slug"] : []),
  ];
  if (reasons.length) { failed++; console.log(`WITHHELD ${rec.slug}\n  - ${reasons.join("\n  - ")}`); continue; }
  added.push(rec);
  console.log(`APPROVED ${rec.slug} (${articleWords(rec)} words, significance ${rec.significance}${flags.length ? `, flags: ${flags.map((f) => f.id).join(", ")}` : ""})`);
}
// A series goes out only if every part passed.
const bySeries = Object.groupBy(added.filter((a) => a.series), (a) => a.series.id);
const complete = added.filter((a) => !a.series || bySeries[a.series.id].length === a.series.total);
if (complete.length < added.length) console.log(`dropped ${added.length - complete.length} part(s) of an incomplete series`);
if (!DRY && complete.length) saveArticles([...existing, ...complete]);
console.log(`${complete.length} approved, ${failed} withheld${DRY ? " (dry run: nothing saved)" : ""}.`);
process.exit(complete.length || !pieces.length ? 0 : 2);
