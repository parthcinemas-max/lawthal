// Manual overrides: inspect, approve, reject or take down a story. The daily pipeline
// approves automatically; use this for grievances, court orders and corrections.
//
//   node scripts/review.mjs                       list articles awaiting review, with compliance flags
//   node scripts/review.mjs show <slug>           print one article in full
//   node scripts/review.mjs approve <slug> --editor "Name" --image 123456 --alt "Description" [--ack]
//   node scripts/review.mjs reject  <slug> --editor "Name" --reason "Why"
//   node scripts/review.mjs takedown <slug> --reason "Court order / grievance ref"   remove a live story now
//
// --ack is required when the article has compliance flags: it records that the editor
// checked each flag (reporting restrictions, pending matters, allegations).
import { loadArticles, saveArticles, validateArticle, complianceFlags, articleWords } from "./lib/content.mjs";

const [cmd, slug, ...rest] = process.argv.slice(2);
const opt = {};
for (let i = 0; i < rest.length; i++) {
  if (rest[i].startsWith("--")) opt[rest[i].slice(2)] = rest[i + 1]?.startsWith("--") || rest[i + 1] == null ? true : rest[++i];
}
const list = loadArticles();
const find = () => list.find((a) => a.slug === slug) ?? (console.error(`No article "${slug}"`), process.exit(1));
const now = new Date().toISOString();

if (!cmd) {
  const pending = list.filter((a) => a.status === "pending-review");
  if (!pending.length) console.log("Nothing awaiting review.");
  for (const a of pending) {
    console.log(`\n${a.slug}\n  ${a.title}\n  ${a.section} · ${a.audience} · ${articleWords(a)} words · ${a.sources.length} sources`);
    for (const f of complianceFlags(a)) console.log(`  ! ${f.id}: ${f.why}`);
  }
} else if (cmd === "show") {
  const a = find();
  console.log(JSON.stringify(a, null, 2));
  for (const f of complianceFlags(a)) console.log(`! ${f.id}: ${f.why}`);
} else if (cmd === "approve") {
  const a = find();
  if (!opt.editor) throw new Error("--editor is required");
  if (opt.image) a.image = { id: String(opt.image), alt: opt.alt || "", focus: opt.focus || "50% 50%" };
  const flags = complianceFlags(a);
  if (flags.length && !opt.ack) {
    console.error("This article has compliance flags. Check each one, then re-run with --ack:");
    for (const f of flags) console.error(`  ! ${f.id}: ${f.why}`);
    process.exit(1);
  }
  a.status = "approved";
  a.review = { editor: opt.editor, at: now, flagsAcknowledged: flags.map((f) => f.id) };
  const errs = validateArticle(a);
  if (errs.length) { console.error("Cannot approve:\n- " + errs.join("\n- ")); process.exit(1); }
  saveArticles(list);
  console.log(`Approved ${slug}. Run "npm run schedule" to give it a publishing slot.`);
} else if (cmd === "reject") {
  const a = find();
  a.status = "rejected";
  a.review = { editor: opt.editor || "unknown", at: now, reason: opt.reason || "" };
  saveArticles(list);
  console.log(`Rejected ${slug}.`);
} else if (cmd === "takedown") {
  const a = find();
  a.status = "rejected";
  a.takedown = { at: now, reason: opt.reason || "" };
  saveArticles(list);
  console.log(`Taken down ${slug}. Rebuild and deploy now ("npm run build") to remove it from the live site.`);
} else {
  console.error(`Unknown command "${cmd}"`); process.exit(1);
}
