// Shared rules for every article: the schema, the word limits (at least 1,000 words of analysis), and validation.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { claimsOf, textOf } from "../../src/render.js";
export { claimsOf, textOf };

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const CONFIG = JSON.parse(fs.readFileSync(path.join(ROOT, "site.config.json"), "utf8"));
export const ARTICLES_FILE = path.join(ROOT, "content", "articles.json");
export const SECTION_IDS = CONFIG.sections.map((s) => s.id);
export const MAX_WORDS = CONFIG.maxWordsPerArticle;
export const MIN_WORDS = CONFIG.minWordsPerArticle || 0;
// Pieces published before this date were written under the old 500-word rule and are kept as they are.
export const MIN_WORDS_FROM = CONFIG.minWordsFrom || "0000-00-00";

export function loadArticles() {
  if (!fs.existsSync(ARTICLES_FILE)) return [];
  return JSON.parse(fs.readFileSync(ARTICLES_FILE, "utf8"));
}

export function saveArticles(list) {
  const sorted = [...list].sort((a, b) =>
    b.published.localeCompare(a.published) || (a.series?.part ?? 0) - (b.series?.part ?? 0));
  fs.writeFileSync(ARTICLES_FILE, JSON.stringify(sorted, null, 2) + "\n");
}

export const countWords = (text) =>
  (String(text).match(/[A-Za-z0-9À-ɏ₹$€%]+(?:[’'.\-/][A-Za-z0-9]+)*/g) || []).length;

// Words a reader reads in the article body: section headings and text,
// key takeaways, and the two audience notes. Title, metadata and sources are not counted.
// The analysis itself: section headings and paragraphs only. The 1,000-word minimum applies to this.
export const bodyWords = (a) => (a.sections || []).flatMap((s) => [s.heading, ...s.paragraphs.map(textOf)]).reduce((n, t) => n + countWords(t), 0);

export function articleWords(a) {
  const parts = [
    ...a.sections.flatMap((s) => [s.heading, ...s.paragraphs.map(textOf)]),
    ...(a.takeaways || []).map(textOf),
    textOf(a.forCorporates),
    textOf(a.forStudents),
  ];
  return parts.reduce((n, t) => n + countWords(t), 0);
}

export const slugify = (s) =>
  s.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim()
    .replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 80).replace(/-$/, "");

const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));

// Analysis formats. Every piece the pipeline writes is analysis; "kind" is kept for older records.
export const FORMATS = ["Deep dive", "Explainer", "Trend", "Exam brief", "Global brief", "Guide", "Commentary"];

// Returns a list of problems; an empty list means the article may be published.
export function validateArticle(a) {
  const e = [];
  const need = ["slug", "section", "title", "dek", "eventDate", "published", "sections", "sources"];
  for (const k of need) if (a[k] == null || a[k] === "") e.push(`missing ${k}`);
  if (a.section && !SECTION_IDS.includes(a.section)) e.push(`unknown section "${a.section}"`);
  if (a.slug && a.slug !== slugify(a.slug)) e.push(`slug is not URL-safe`);
  if (a.eventDate && !isDate(a.eventDate)) e.push(`eventDate is not YYYY-MM-DD`);
  if (a.published && !isDate(a.published)) e.push(`published is not YYYY-MM-DD`);
  if (a.revised && !isDate(a.revised)) e.push(`revised is not YYYY-MM-DD`);
  if (a.title && a.title.length > 120) e.push(`title longer than 120 characters`);
  if (a.shortTitle && a.shortTitle.length > 32) e.push(`shortTitle longer than 32 characters`);
  if (!Array.isArray(a.sections) || a.sections.length < 2) e.push(`needs at least two sections`);
  for (const s of a.sections || []) {
    if (!s.heading || !s.paragraphs?.length) e.push(`empty section "${s.heading || "?"}"`);
  }
  if (!Array.isArray(a.sources) || a.sources.length < 1) e.push(`needs at least one source`);
  for (const src of a.sources || []) {
    try { const u = new URL(src.url); if (!/^https?:$/.test(u.protocol)) throw 0; }
    catch { e.push(`bad source URL ${src.url}`); }
  }
  if (a.sections) {
    const w = articleWords(a);
    if (w > MAX_WORDS) e.push(`piece is ${w} words; the limit is ${MAX_WORDS}`);
    const b = bodyWords(a);
    if (MIN_WORDS && newStandard(a) && b < MIN_WORDS) e.push(`analysis is ${b} words; the minimum is ${MIN_WORDS}`);
  }
  if (!["pending-review", "approved", "published", "rejected", "expired"].includes(a.status)) e.push(`invalid status "${a.status}"`);
  if (a.kind && !["news", "analysis", "guide", "commentary"].includes(a.kind)) e.push(`kind must be "news", "analysis", "guide" or "commentary"`);
  if (a.format && !FORMATS.includes(a.format)) e.push(`format must be one of ${FORMATS.join(", ")}`);
  if (!["india", "global"].includes(a.audience)) e.push(`audience must be "india" or "global"`);
  if (a.publishAt && Number.isNaN(Date.parse(a.publishAt))) e.push(`publishAt is not a date-time`);
  if (a.status === "published" && !a.publishAt) e.push(`published article has no publishAt slot`);
  if (a.image && !/^\d+$/.test(a.image.id || "")) e.push(`image.id must be a licensed Adobe Stock asset id`);
  if (a.image && !a.image.alt) e.push(`image needs alt text`);
  if (["approved", "published"].includes(a.status) && !a.image) e.push(`approved article needs a licensed image`);
  if (["approved", "published"].includes(a.status) && !a.review?.editor) e.push(`approved article has no editor sign-off`);
  // Evidence (from minWordsFrom): every statement in the piece names its evidence. Non-negotiable.
  if (newStandard(a)) for (const p of evidenceProblems(a)) e.push(p);
  if (a.quiz != null) {
    if (!Array.isArray(a.quiz)) e.push(`quiz must be a list`);
    else a.quiz.forEach((q, i) => {
      if (!q.q || !q.why || !Array.isArray(q.options) || q.options.length < 2 || q.options.length > 5) e.push(`quiz question ${i + 1} is incomplete`);
      else if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.options.length) e.push(`quiz question ${i + 1} has no valid answer`);
    });
  }
  if (a.series) {
    const { id, part, total } = a.series;
    if (!id || !(part >= 1) || !(total >= 2) || part > total) e.push(`invalid series ${JSON.stringify(a.series)}`);
  }
  return e;
}

// A piece rewritten to the standard carries `revised` (YYYY-MM-DD) and is held to it whatever its first publication date.
export const newStandard = (a) => !!a.revised || !(a.published && a.published < MIN_WORDS_FROM);
export const MAX_QUOTE_WORDS = CONFIG.maxQuoteWords || 30;
export const MIN_QUOTE_WORDS = CONFIG.minQuoteWords || 5;   // new pieces only (not revised ones): no bare dates or fragments          // one quotation
export const MAX_QUOTED_PER_SOURCE = CONFIG.maxQuotedWordsPerSource || 150;   // all quotations from one source in one piece
const KINDS = ["fact", "analysis", "question", "assumption"];

// Every sentence (sections, key points, the two notes, quiz explanations) must be a claim with at least one
// item of evidence pointing to a listed source, with a short verbatim quotation from it. Every source must
// name its publisher and carry a byline field (the author as printed, or empty where none is printed).
export function evidenceProblems(a) {
  const e = [], quoted = new Map();
  const src = a.sources || [];
  src.forEach((s, i) => {
    if (!s.publisher) e.push(`source ${i + 1} has no publisher`);
    if (typeof s.byline !== "string") e.push(`source ${i + 1} has no byline field`);
  });
  const check = (where, x, structured = true) => {
    if (structured && typeof x === "string") { e.push(`${where}: plain text without evidence`); return; }
    claimsOf(x).forEach((c, k) => {
      const at = `${where}, sentence ${k + 1}`;
      if (!c.text) e.push(`${at}: empty`);
      if (c.kind != null && !KINDS.includes(c.kind)) e.push(`${at}: unknown kind "${c.kind}"`);
      if (!c.evidence?.length) e.push(`${at}: no evidence`);
      for (const ev of c.evidence || []) {
        if (!Number.isInteger(ev.source) || !src[ev.source]) { e.push(`${at}: evidence points to no listed source`); continue; }
        const n = countWords(ev.quote || "");
        if (!n) e.push(`${at}: evidence has no quotation`);
        if (n > MAX_QUOTE_WORDS) e.push(`${at}: quotation of ${n} words; the limit is ${MAX_QUOTE_WORDS}`);
        if (n && !a.revised && n < MIN_QUOTE_WORDS) e.push(`${at}: quotation of ${n} words is a fragment; quote at least ${MIN_QUOTE_WORDS} words that make sense on their own`);
        if (!quoted.has(ev.source)) quoted.set(ev.source, new Map());
        quoted.get(ev.source).set(String(ev.quote).trim().toLowerCase(), n);   // a quotation reused for several sentences counts once
      }
    });
  };
  (a.sections || []).forEach((s, i) => s.paragraphs.forEach((p, j) => check(`section ${i + 1} paragraph ${j + 1}`, p)));
  (a.takeaways || []).forEach((t, i) => check(`key point ${i + 1}`, t));
  check("for corporates", a.forCorporates);
  check("for students", a.forStudents);
  (a.quiz || []).forEach((q, i) => check(`quiz ${i + 1} explanation`, { text: q.why, evidence: q.evidence || [] }, false));
  for (const [i, m] of quoted) { const n = [...m.values()].reduce((x, y) => x + y, 0); if (n > MAX_QUOTED_PER_SOURCE) e.push(`source ${i + 1}: ${n} words quoted; the limit per source is ${MAX_QUOTED_PER_SOURCE}`); }
  return e;
}

export function validateAll(list) {
  const problems = [];
  const slugs = new Set();
  for (const a of list) {
    for (const p of validateArticle(a)) problems.push(`${a.slug || a.title}: ${p}`);
    if (slugs.has(a.slug)) problems.push(`${a.slug}: duplicate slug`);
    slugs.add(a.slug);
  }
  const series = Object.groupBy(list.filter((a) => a.series), (a) => a.series.id);
  for (const [id, parts] of Object.entries(series)) {
    const total = parts[0].series.total;
    const got = parts.map((p) => p.series.part).sort((x, y) => x - y).join(",");
    const want = Array.from({ length: total }, (_, i) => i + 1).join(",");
    if (got !== want) problems.push(`series ${id}: has parts ${got}, expected ${want}`);
  }
  return problems;
}

// ---------- Reporting-restriction screen ----------
// Indian law forbids identifying certain people in reports of legal proceedings
// (e.g. BNS s.72-73, POCSO Act s.23, Juvenile Justice Act s.74) and restricts
// comment that may prejudice pending proceedings (Contempt of Courts Act, 1971).
// This screen cannot decide compliance; it forces a human editor to look.
const SCREENS = [
  { id: "protected-identity", why: "Possible sexual-offence, child or juvenile matter: confirm no victim, child or juvenile is identified, directly or indirectly (BNS ss.72-73; POCSO s.23; JJ Act s.74).",
    re: /\b(rape|sexual (assault|harassment|offence|intercourse)|POCSO|minor|child in conflict|juvenile|victim|survivor|acid attack|outrag\w* (the )?modesty|section 6[3-9] BNS|BNS,? s(ection)?\.? ?6[3-9])\b/i },
  { id: "in-camera", why: "Possible in-camera or family proceedings: confirm the parties are anonymised as the court directed (e.g. Hindu Marriage Act s.22; Family Courts).",
    re: /\b(in[- ]camera|matrimonial|divorce|custody|maintenance|domestic violence|Special Marriage Act|Family Court|X v\.)\b/i },
  { id: "pending-matter", why: "Pending or interim matter: confirm the report is fair and accurate, states that it is interim, and offers no opinion on the merits (Contempt of Courts Act, 1971, ss.3-5).",
    re: /\b(interim|pending|part-heard|reserved|listed (before|for)|next hearing|remitted|remanded)\b/i },
  { id: "prediction", why: "Possible prediction of a court's or authority's decision: we never forecast how a pending matter will or should be decided.",
    re: /\b((is|are) (likely|expected|unlikely|bound) to (be )?(allow|dismiss|uphold|quash|set aside|succeed|fail|win|lose)\w*|(appeal|petition|challenge|plea|case|matter|claim) (will|should|ought to) (likely )?(be )?(allow|dismiss|uphold|quash|succeed|fail)\w*|(court|tribunal|NCLT|NCLAT|bench|judge)s? (will|would|should|must|ought to) (now |likely |probably )?(hold|find|rule|decide) (that|in favour|against)|(will|should) (likely |probably )?(win|lose) (the|its|their) (case|appeal))/i },
  { id: "advice", why: "Possible advice: notes describe implications, never instructions to the reader.",
    re: /\b(you should|you must|we advise|we recommend|readers should|companies should|businesses should|investors should|lenders should|borrowers should)\b/i },
  { id: "allegation", why: "Allegations about named people or companies: confirm they are attributed and not stated as fact, and that the outcome is reported accurately.",
    re: /\b(alleg\w+|accused|FIR|charge-?sheet|fraud|scam|arrest\w*|custody)\b/i },
];

const SYMBOLS = /\b(national flag|tricolou?r|ashoka|chakra|state emblem|lion capital|emblem of india|currency note|banknote|rupee note)\b/i;
export function complianceFlags(a) {
  const text = [a.title, a.dek, ...a.sections.flatMap((s) => [s.heading, ...s.paragraphs.map(textOf)]), ...(a.takeaways || []).map(textOf),
    textOf(a.forCorporates), textOf(a.forStudents), ...(a.quiz || []).flatMap((q) => [q.q, q.why])].join("\n");
  const flags = SCREENS.filter((s) => s.re.test(text)).map(({ id, why }) => ({ id, why }));
  // Images: never a national flag, the State Emblem or Ashoka Chakra (Emblems and Names Act, 1950; State Emblem of India Act, 2005), or a currency note.
  if (a.image && SYMBOLS.test([a.image.alt, ...(a.image.tags || [])].join(" "))) flags.push({ id: "symbol-image", why: "The image may show a national symbol or a currency note; choose another." });
  return flags;
}
