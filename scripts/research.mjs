// Daily research-and-write pipeline. The site publishes deep analysis of current affairs, not news:
// every piece explains, in depth, a significant development that has already been decided or issued
// (a judgment, an enacted rule, a circular), or, on quiet days, a framework or trend behind recent ones.
//
//   node scripts/research.mjs [--sections gujarat,sez] [--per-section 2] [--no-context] [--dry-run]
//   node scripts/research.mjs --catch-up [--per-section 2] [--budget-inr 2500] [--max-days 45]
//     Catch-up: each section is researched for everything decided since its latest piece (at most
//     --max-days back), and the approved pieces are marked to publish at once (schedule.mjs --catch-up).
//
// Run once a day (researchRunsPerDay). Each section asks for what is left of its daily target in
// site.config.json (12 pieces a day at most, chosen for accuracy).
//
// Stages:
//   0. Triage     - Claude Haiku 5.5 screens the beat's listing pages for decided developments that could
//                   reach the significance bar. Nothing flagged: Opus is not called for that beat.
//   1. Research   - Claude Opus 5.5 reads each candidate's primary document and the law around it (the
//                   statute, the leading earlier cases; about six pages per piece) and writes a dossier.
//   2. Write      - Claude Sonnet 5.5 turns the dossiers into holistic analysis of at least 1,000 words,
//                   read through the Lawthal lens (one batch for all beats).
//   3. Check      - code enforces the word limits, schema and sources; failures go back for a rewrite.
//   4. Verify     - Claude Opus 5.5 fact-checks every sentence against the dossier, re-rates the
//                   significance, checks the legal-compliance rules, copy-edits the English and picks
//                   a licensed image (one batch). Anything not fully verified and cleared is withheld.
// Writing and fact-checking use the Message Batches API (half price). Cleared articles are saved as
// "approved"; scripts/schedule.mjs gives them slots. There is no human review: the gate is strict by design.
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import fs from "node:fs";
import path from "node:path";
import {
  CONFIG, ROOT, MAX_WORDS, MIN_WORDS, claimsOf, loadArticles, saveArticles, validateArticle, articleWords, slugify, complianceFlags,
} from "./lib/content.mjs";

// Pre-licensed images the pipeline may choose from (media/library.json).
const LIBRARY = JSON.parse(fs.readFileSync(path.join(ROOT, "media", "library.json"), "utf8"));
// Stories touching these are never auto-published (reporting restrictions).
const HARD_BLOCK = new Set(["protected-identity", "in-camera", "prediction", "advice", "symbol-image"]);

import { record, status, canSpend, report } from "./lib/budget.mjs";

const AI = CONFIG.ai;
const M = AI.models;  // model per stage: research, write, verify (set in site.config.json)
// Server-side refusal fallbacks exist for these models only.
const FALLBACK_OK = /^claude-(opus-5|fable-5|sonnet-5-5)/;
const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const [k, v] = a.replace(/^--/, "").split("=");
  return [k, v ?? true];
}));
// Per-run quota: each section's daily target spread over the day's research runs,
// minus what is already approved or published today. --per-section overrides it.
const SCHED = CONFIG.schedule;
const DRY_RUN = Boolean(args["dry-run"]);
const CATCH_UP = Boolean(args["catch-up"]);
if (args["budget-inr"]) process.env.LAWTHAL_RUN_BUDGET_INR = String(args["budget-inr"]);
const MAX_DAYS = Number(args["max-days"] || 45);
const wanted = args.sections ? String(args.sections).split(",") : CONFIG.sections.map((s) => s.id);
// Beats take turns going first, so a tight budget is shared fairly across sections over the week.
const rotation = Math.floor(Date.now() / (864e5 / CONFIG.schedule.researchRunsPerDay));
const inScope = CONFIG.sections.filter((s) => wanted.includes(s.id));
const sections = inScope.map((_, i) => inScope[(i + rotation) % inScope.length]);

// Local calendar date in India, not UTC.
const TODAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
const client = new Anthropic();
const LOG_DIR = path.join(ROOT, "content", "dossiers");
fs.mkdirSync(LOG_DIR, { recursive: true });
const log = (...m) => console.log(`[${new Date().toISOString().slice(11, 19)}]`, ...m);

// ---------- Schemas ----------
// Evidence model: every sentence is a claim with its evidence (see src/render.js).
const Evidence = z.object({
  source: z.number().int().describe("0-based index of the supporting source in this article's sources"),
  quote: z.string().describe("That source's own words, copied exactly from the dossier, at most 30 words"),
  note: z.string().describe("A few words on how it supports the sentence; empty string if obvious"),
});
const Claim = z.object({
  text: z.string().describe("One sentence, in our own words. Where it relies on a publication, it names the publication and the writer's byline"),
  kind: z.enum(["fact", "analysis", "question", "assumption"]).describe("fact: stated by a source. analysis, question, assumption: our reasoning; its evidence is the facts it rests on"),
  evidence: z.array(Evidence).describe("At least one item; every item quotes a source in the dossier"),
});
const Section = z.object({ heading: z.string(), paragraphs: z.array(z.object({ sentences: z.array(Claim) })) });
const Source = z.object({
  title: z.string(), url: z.string(),
  publisher: z.string().describe("The publication, court or authority, as the dossier names it"),
  byline: z.string().describe("The author or authors exactly as printed on the page, as the dossier records them; empty string if the page prints none (e.g. a judgment or a gazette)"),
  date: z.string().describe("Publication date YYYY-MM-DD as the dossier records it; empty string if not recorded"),
});
const Article = z.object({
  title: z.string().describe("Factual headline, at most 110 characters, no clickbait"),
  shortTitle: z.string().describe("Display title: 2 to 4 words, at most 28 characters, naming the subject (e.g. 'Informed food choice'); it must not state a holding"),
  dek: z.string().describe("One-sentence standfirst, at most 35 words"),
  eventDate: z.string().describe("Date of the judgment, order or notification, YYYY-MM-DD"),
  court: z.string().describe("Court, tribunal or authority; empty string if not applicable"),
  bench: z.string().describe("Judges as named in the source; empty string if not verified"),
  citation: z.string().describe("Case name and number or notification number; empty string if not verified"),
  sections: z.array(Section).describe("The Lawthal lens: 7 to 9 sections in the house-style order, at least 1,000 words in all"),
  takeaways: z.array(Claim).describe("3 to 4 short key points, each with its evidence"),
  forCorporates: z.array(Claim).describe("Two sentences on what this means for businesses and investors, each with its evidence"),
  forStudents: z.array(Claim).describe("Two sentences on the exam angle: provisions, doctrines, likely questions, each with its evidence"),
  statutes: z.array(z.string()),
  tags: z.array(z.string()),
  quiz: z.array(z.object({
    q: z.string().describe("A question on a fact, holding or provision stated in this piece"),
    options: z.array(z.string()).describe("4 short options, exactly one correct"),
    answer: z.number().int().describe("0-based index of the correct option"),
    why: z.string().describe("One sentence from the piece's own content explaining the answer"),
    evidence: z.array(Evidence).describe("The source line that settles the answer; at least one"),
  })).describe("Exactly 3 multiple-choice questions for readers to test themselves. Every answer must be stated in the piece itself. Never ask how a pending matter will or should be decided, and never ask for advice"),
  sources: z.array(Source).describe("Only URLs that appear in the dossier, primary documents first, each with its publisher and byline"),
  format: z.enum(["Deep dive", "Explainer", "Trend", "Exam brief", "Global brief"]).describe("Deep dive: one decided development read closely. Explainer: how a framework works, tied to a recent development. Trend: a pattern across several decided cases or notifications. Exam brief: provisions, leading cases and likely questions. Global brief: what a development means for foreign businesses, investors, NRIs or the diaspora"),
  relatedSlug: z.string().describe("Slug of the site's earlier piece it builds on, from the list provided; otherwise empty string"),
  significance: z.number().int().describe("1-10: legal significance and practical impact for corporates and students; 9-10 only for landmark rulings or major regulatory shifts"),
  audience: z.enum(["india", "global"]).describe("global if the story matters to multinational corporates, foreign investors, NRIs or the Indian diaspora; otherwise india"),
  dateLabel: z.enum(["Judgment", "Order", "Notification", "Circular", "Act", "Rules"]).describe("What eventDate is the date of, confirmed from the primary document"),
  seriesKey: z.string().describe("Same short key for all parts of one split story; empty string if not split"),
  part: z.number().int().describe("Part number within the series; 1 if not split"),
  totalParts: z.number().int().describe("Number of parts in the series; 1 if not split"),
});
const ArticleBatch = z.object({ articles: z.array(Article) });
const Verdict = z.object({
  results: z.array(z.object({
    index: z.number().int(),
    verified: z.boolean().describe("true only if every factual statement is supported by the dossier"),
    problems: z.array(z.string()),
    complianceOk: z.boolean().describe("true only if the article meets every legal-compliance rule in the house style"),
    complianceIssues: z.array(z.string()),
    imageId: z.string().describe("id of the most fitting image from the image library, or empty string if none fits"),
    corrected: Article.describe("The article with unsupported statements removed and the English corrected"),
  })),
});

// ---------- Quiet days: context pieces ----------
// On weekends, holidays, court vacations or any quiet stretch, few new developments clear the bar.
// The shortfall is filled with explainers, trends and exam briefs grounded in decided law, never padding.
function contextPrompt(section, existingTitles, n, recentStories, wantGlobal) {
  return `Today is ${TODAY} (India). Beat: ${section.label}.
${section.beat}

Few new developments on this beat clear the bar today, so plan and research ${n} analysis pieces of real intellectual value for corporate counsel, investors, exam aspirants and law students. Each must add something a news report does not: reasoning, context, comparison, consequences. Only propose pieces on subjects that rate at least ${CONFIG.schedule.minSignificance ?? 0} out of 10 for legal significance and practical impact (9-10 means a landmark ruling or a major regulatory shift); anything lower will be discarded. Proposing fewer pieces, or none, is acceptable.

Formats (vary them):
- Deep dive: one significant recent judgment, rule or circular, read from its primary text: the reasoning, how it changes earlier law, open questions.
- Explainer: how a legal framework works (for example Section 7 IBC admission, the SEZ Act and IFSCA overlap, Section 8 arbitration references), tied to a recent development.
- Trend: a pattern across several recent decided cases or notifications, each one cited.
- Exam brief: the provisions, leading cases and likely questions arising from recent developments.
${wantGlobal ? "- Global brief: what a recent Indian development means for multinational companies, foreign investors, NRIs or the Indian diaspora. Prioritise these today: the overnight global edition is short of stories.\n" : ""}
Build on these recent stories from our site where useful (give the slug of the one each piece builds on):
${recentStories.map((a) => `- ${a.slug}: ${a.title}`).join("\n") || "- (none)"}

Do not repeat these titles:
${existingTitles.slice(0, 250).map((t) => "- " + t).join("\n") || "- (none)"}

Strict limits:
- Subjects must be decided judgments, enacted statutes and rules, or issued regulations and circulars. Never analyse the merits of a pending, interim or reserved matter, and never predict or argue how a pending case should be decided.
- Read the primary text (judgment, Act, Gazette notification, circular) wherever it exists, and record only facts you read, each with its URL. Cite every case you mention by name with a verifiable citation or source.
- Analysis must be reasoned and measured, criticise reasoning rather than judges, and must not give legal advice.

Write a dossier. For each piece: "PIECE n: <working title>", its format, the related slug if any, numbered facts each followed by the supporting URL, then the analytical points you will make and which facts support each. End with "SOURCES:" listing every URL you read, each with its publication, byline (or "no byline") and date.`;
}

// ---------- Stage 0: triage ----------
// A cheap first look (Claude Haiku 5.5) at the beat's listing pages. It lists anything that might reach
// the significance bar, erring towards inclusion. Opus researches only those; with none, Opus is not called.
// Returns null when the list cannot be read, so the caller falls back to full research (accuracy first).
// The research window: normally the last 48 hours (7 days at most); in catch-up mode, everything since the
// section's latest piece, so a gap left by quiet runs or downtime is filled in one pass.
const sinceOf = new Map();
function windowText(section) {
  const since = sinceOf.get(section.id);
  return since
    ? `decided or issued between ${since} and ${TODAY} (inclusive)`
    : "from the last 48 hours (extend to 7 days only if fewer significant items exist; never older)";
}

const Candidate = z.object({ headline: z.string(), date: z.string().optional(), url: z.string(), why: z.string().optional() });
async function triage(section, existingTitles) {
  const pages = CONFIG.sourcePages?.[section.id] || [];
  if (!pages.length) return null;
  const bar = CONFIG.schedule.minSignificance ?? 0;
  const messages = [{ role: "user", content: `Today is ${TODAY} (India). Beat: ${section.label}.
${section.beat}

Read these listing pages with web_fetch:
${pages.map((u) => "- " + u).join("\n")}

We publish deep analysis, not news, and only of matters that are decided or issued: final judgments and final orders, enacted Acts and rules, issued notifications and circulars. Leave out anything pending, interim or reserved for judgment, and drafts or consultation papers.
List, most significant first, every such development ${windowText(section)} that could plausibly rate ${bar} or more out of 10 for legal significance and practical impact for corporate counsel, investors and law students. ${bar >= 9 ? "9-10 means a landmark ruling (for example a Constitution Bench or a ruling that settles or changes the law on a commercial question) or a major regulatory shift." : ""}
Err on the side of including: a missed landmark is worse than an extra candidate. Do not research them; just screen the listings.
Skip anything already covered:
${existingTitles.slice(0, 150).map((t) => "- " + t).join("\n") || "- (nothing yet)"}

End your reply with a JSON array and nothing after it: [{"headline": "...", "date": "YYYY-MM-DD", "url": "<the report's URL as it appears on the page>", "why": "<one line>"}]. Return [] if nothing qualifies.` }];
  let container, response;
  for (let resumes = 0; resumes <= 4; resumes++) {
    response = await client.beta.messages.create({
      model: M.triage, max_tokens: 16000,
      thinking: { type: "adaptive" },
      output_config: { effort: AI.effort.triage },
      tools: [{ type: "web_fetch_20260318", name: "web_fetch", max_uses: pages.length + 2, max_content_tokens: AI.maxFetchTokens }],
      messages, ...(container ? { container } : {}),
    });
    record(M.triage, response.usage, "triage");
    if (response.container?.id) container = response.container.id;
    if (response.stop_reason !== "pause_turn") break;
    messages.push({ role: "assistant", content: response.content });
  }
  const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("\n");
  const json = text.match(/\[[\s\S]*\]\s*(```)?\s*$/)?.[0]?.replace(/```\s*$/, "");
  try {
    const list = z.array(Candidate).parse(JSON.parse(json));
    return list.filter((c) => /^https?:\/\//.test(c.url));
  } catch { log(`${section.label}: triage list unreadable, falling back to full research`); return null; }
}

// ---------- Stage 1: research ----------
async function research(section, existingTitles, PER_SECTION, mode = "fresh", recentStories = [], wantGlobal = false, candidates = null) {
  // Web fetch is not metered; web search is billed per search, so it is capped per call and per day.
  const searches = Math.min(AI.maxSearchesPerCall, status().searchesLeftToday);
  const tools = [
    { type: "web_fetch_20260318", name: "web_fetch", max_content_tokens: AI.maxFetchTokens,
      // With a triage list, Opus goes straight to each candidate's sources: about maxFetchesPerStory pages each.
      max_uses: candidates ? Math.min(AI.maxFetchesPerCall, AI.maxFetchesPerStory * Math.max(1, candidates.length)) : AI.maxFetchesPerCall },
    ...(searches > 0 ? [{ type: "web_search_20260318", name: "web_search", max_uses: searches,
      user_location: { type: "approximate", country: "IN", timezone: "Asia/Kolkata" } }] : []),
  ];
  const pages = CONFIG.sourcePages?.[section.id] || [];
  const sourcing = candidates ? `\n\nOur screening desk read the listing pages and flagged these candidates. Research only these; drop any that does not reach the bar or cannot be verified from its primary document. Go straight to each candidate's report and primary document; do not browse the listing pages again.\n${candidates.map((c, i) => `${i + 1}. ${c.headline} (${c.date || "date unknown"}) ${c.url}${c.why ? ` - ${c.why}` : ""}`).join("\n")}\n${searches > 0 ? `You may run at most ${searches} web searches, only to find a primary document you cannot reach from the report.` : "Web search is unavailable for this run; work from fetched pages only."}`
    : `\n\nStart by reading these listing pages with web_fetch (free), then fetch the individual reports and primary sources they link to:\n${pages.map((u) => "- " + u).join("\n")}\n${searches > 0 ? `You may run at most ${searches} web searches; use them only for what the pages do not cover.` : "Web search is unavailable for this run; work from fetched pages only."}`;
  const system = `You are the research desk of ${CONFIG.name}, a legal and regulatory intelligence service read by global corporate counsel, competitive-exam aspirants and law students. Accuracy outranks speed: a missing story is acceptable, a wrong fact is not.`;
  const prompt = mode === "context" ? contextPrompt(section, existingTitles, PER_SECTION, recentStories, wantGlobal) : `Today is ${TODAY} (India). Beat: ${section.label}.
${section.beat}

We publish deep analysis of current affairs, not news. Choose the ${PER_SECTION} most important and intellectually significant developments on this beat ${windowText(section)} and research each one deeply enough for a close analysis. Include only developments that rate at least ${CONFIG.schedule.minSignificance ?? 0} out of 10 for legal significance and practical impact (9-10 means a landmark ruling or a major regulatory shift); anything lower will be discarded, so leave it out. Returning nothing is acceptable. About a third of the site's slots run overnight in India for a global audience, so actively look for significant developments that matter to multinational companies, foreign investors, NRIs or the Indian diaspora (for example cross-border disputes, foreign-seated arbitration, FEMA, tax treaties, foreign investment, IFSC and SEZ rules), but never include a weak one for that reason. Rank by legal significance and practical impact, not by popularity.

Only decided or issued matters: final judgments and final orders, enacted Acts and rules, issued notifications and circulars. Never take up a pending, interim or reserved matter, a draft or a consultation paper.

Skip anything already covered:
${existingTitles.slice(0, 250).map((t) => "- " + t).join("\n") || "- (nothing yet)"}

For each development, read:
- the primary document itself (the judgment on the court website or Indian Kanoon, the notification in the e-Gazette, the circular on the IFSCA, RBI, SEBI or Department of Commerce site), closely enough to set out its reasoning, not just its result. A development with no readable primary document will be rejected, so leave it out;
- the provisions it turns on, from the statute or rules;
- the leading earlier decisions or rules it follows, distinguishes or changes, as the primary document cites them (open them where you can), and the history of the rule: amendments, earlier policy, how the position developed;
- the commercial and trade context, from reputable sources: the sector, the sums or volumes involved, how the rule affects contracts, capital, goods or services moving into and out of India, and any official statement of the rule's purpose;
- where a reliable source compares the position abroad (a regulator's paper, a judgment that cites foreign law, a reputable law journal), that comparison with its URL;
- the world's media and publications on the development and its context: Indian outlets (LiveLaw, Bar & Bench, SCC Online, Business Standard, The Hindu, Indian Express, Economic Times, Mint) and international ones (Reuters, Bloomberg, Financial Times, The Economist, The Wall Street Journal, Nikkei Asia, the BBC), law-firm and academic commentary and law journals, and official statements. Use them for context, cross-checks and the views of others; never let them replace the primary document.

Rules:
- Record only facts you read on a page. Never infer a judge's name, case number, date, figure or quotation.
- Evidence for everything: every fact, figure, view and piece of context in the dossier must carry the exact words that support it, copied verbatim from the page in double quotation marks (at most 30 words), with the URL, the publication's name, the byline exactly as printed (or "no byline" where the page prints none) and the page's date. Never paraphrase inside the quotation marks and never invent a byline.
- Give exact dates as YYYY-MM-DD. Name statutes with section numbers as the source gives them.

Write a dossier. For each development: a heading line "PIECE n: <working title>", then the date, court or authority, bench, case name and number, numbered facts each followed by its verbatim quotation, URL, publication, byline and date (the holding, the steps of the reasoning, the provisions, the earlier law and how it now stands), then the analytical points the piece will make under each lens of the house style (the reasoning, the lineage, the trade lens, second-order effects, the unasked question, the counter-reading, the global view, what to watch) and which facts support each. Gather enough to support at least ${MIN_WORDS} words of real analysis per piece; if a development cannot support that, leave it out. End with "SOURCES:" listing every URL you read, each with its publication, byline (or "no byline") and date.`;

  const messages = [{ role: "user", content: prompt + sourcing }];
  let container;
  let response;
  for (let resumes = 0; resumes <= 6; resumes++) {
    const stream = client.beta.messages.stream({
      model: M.research,
      max_tokens: 64000,
      ...(FALLBACK_OK.test(M.research) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } : {}),
      thinking: { type: "adaptive" },
      output_config: { effort: AI.effort.research },
      cache_control: { type: "ephemeral" },   // resumed turns re-read the same prefix at a tenth of the price
      system,
      tools,
      messages,
      ...(container ? { container } : {}),
    });
    response = await stream.finalMessage();
    record(M.research, response.usage, "research");
    if (response.container?.id) container = response.container.id;
    if (response.stop_reason !== "pause_turn") break;
    messages.push({ role: "assistant", content: response.content });
  }
  if (response.stop_reason === "refusal") throw new Error(`research refused for ${section.id}`);
  if (response.stop_reason === "pause_turn") throw new Error(`research still paused for ${section.id}`);
  const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("\n");
  fs.writeFileSync(path.join(LOG_DIR, `${TODAY}-${section.id}.md`), text);
  return text;
}

// ---------- Stage 2: write ----------
const STYLE = `House style:
- International English with Indian legal conventions (judgment, programme, licence; "Rs" figures as "₹1,200 crore"). Formal, precise, plain. No hype, no rhetorical questions, no exclamation marks.
- We publish analysis, not news: explain why a development matters, how the reasoning works, what it changes and what remains open. Analytical statements must follow from facts in the dossier and read as analysis ("the effect is", "this suggests"), never as new facts.
- Length: every piece is at least ${MIN_WORDS} words of analysis (section headings and sentences), and at most ${MAX_WORDS} words in all including takeaways and the two audience notes. Aim for 1,100 to 1,400 words of analysis. Reach the length with substance from the dossier, never with repetition, filler or generalities; if the dossier cannot support ${MIN_WORDS} words of real analysis, return no article for that piece.
- One development, one piece. Use a series ("(Part n of N)", same seriesKey, part/totalParts set) only when the material genuinely supports two pieces of at least ${MIN_WORDS} words each.
- Holistic, original analysis: the Lawthal lens. Most commentary summarises the holding and lists who is affected. Do not stop there. Read every development through each of these lenses, as sections in this order, using only facts in the dossier:
  1. "The development": what was decided or issued, by whom, when, in precise terms.
  2. "The reasoning": how the court or authority got there, step by step, with the provisions and the earlier law it relied on.
  3. "The lineage": where this sits in the history of the rule (the earlier cases, amendments or policy it follows, distinguishes or changes), as the dossier records them.
  4. "The trade lens": how the decision moves money, goods, contracts, capital or risk, and who gains and who bears the cost, for businesses in India and those dealing with India from abroad.
  5. "Second-order effects": consequences beyond the parties: on compliance, contract drafting, pricing, markets, regulators and the courts, reasoned from the facts.
  6. "The unasked question": what the decision does not decide, the gap or tension it leaves, or the angle routine commentary misses. This is where the piece must say something new; state it as analysis, not as fact.
  7. "The counter-reading": the strongest alternative reading of the same text or rule, set out fairly, and why the court or authority did or did not adopt it. Measured, about reasoning only; never about a judge's motives.
  8. "The global view": how the development reads to a foreign investor, multinational or overseas lawyer. Compare with another country's law only if the dossier contains that comparison with a source; otherwise set out the questions a foreign reader would ask.
  9. "What to watch": issued next steps, deadlines and follow-on rules. Never predict how a pending matter will be decided.
  Merge or omit a lens only where the dossier gives nothing for it; keep at least seven.
- Originality: find the insight a reader will not get elsewhere, from the facts in the dossier. Do not reproduce any other publication's analysis, structure or phrasing; paraphrase and credit reports you rely on.
- Name the court, bench, case and statute exactly as the dossier gives them; leave a field empty rather than guess.
- Every factual statement must be supported by the dossier. Do not add facts from memory.
- Sources: only URLs that appear in the dossier, primary sources first.

Evidence (non-negotiable):
- Write every sentence as a claim with its evidence: every fact, analytical point, assumption and question, in the sections, key points, both audience notes and the quiz explanations. No sentence without evidence.
- A "fact" is evidenced by the source line that states it. An "analysis", "question" or "assumption" is evidenced by the facts it rests on; if no fact in the dossier supports it, leave it out.
- Each evidence item quotes the source's own words exactly as the dossier records them, at least 5 and at most 30 words, a phrase a reader can understand on its own (never a bare date, name or fragment), and at most 150 quoted words from any one source in a piece. Never alter a quotation.
- Our text is always in our own words. Where a sentence relies on a publication, name the publication and the writer's byline in the sentence (for example "Writing in Business Standard, Jane Doe notes that ..."; for a judgment, "the Court held that ..."). Use the byline exactly as the dossier records it; where the page prints none, name the publication alone.
- Report other publications' views as their views, attributed; never adopt a contested view as fact.

Legal compliance (non-negotiable):
- Never name or give details that could identify a victim of a sexual offence, a child, a juvenile, or a party the court has anonymised or heard in camera. Use the anonymised title the court uses (for example "X v. State").
- Analyse only decided or issued matters. If a piece mentions a related pending, interim or reserved matter, say so plainly, state only what the court recorded, and express no opinion on its merits or on how it should be decided.
- Attribute every allegation ("the petition alleges"); never state an allegation as fact. Never call anyone guilty unless convicted.
- Do not scandalise or attribute motives to any judge or court. Criticism, if any, must be of reasoning, fair and measured.
- Paraphrase news reports in your own words; short quotations of judgments are permitted and must be exact.
- Do not give legal advice; "For corporates" notes describe implications, not instructions.
- An original or unconventional angle never licenses speculation: every analytical claim must follow from facts in the dossier, be framed as analysis, and stay within these rules.`;

// Writing and fact-checking go through the Message Batches API: half price, usually done within an hour.
// Stories wait for a slot anyway, so the delay costs nothing. The fixed instructions come first and are
// marked for caching; the dossier and drafts follow.
const formatOf = (schema) => { const { type, schema: js } = zodOutputFormat(schema); return { type, schema: js }; };

function writeParams(section, dossier, feedback = "", mode = "fresh") {
  return {
    model: M.write,
    max_tokens: 64000,   // 32,000 ran out mid-piece (adaptive thinking plus 1,000+ words with evidence)
    thinking: { type: "adaptive" },
    output_config: { effort: AI.effort.write, format: formatOf(ArticleBatch) },
    system: [{ type: "text", text: `You are the senior legal editor of ${CONFIG.name}.\n${STYLE}`, cache_control: { type: "ephemeral" } }],
    messages: [{
      role: "user",
      content: [
        { type: "text", text: `Section: ${section.label}. Write one analysis (one article or one series) per piece in this dossier. ${mode === "context"
          ? `Choose the format each piece calls for (Explainer, Trend, Exam brief or Global brief) and set relatedSlug where the dossier gives one.`
          : `Each is a close reading of one decided development: format "Deep dive", or "Global brief" where its main readers are abroad. Set relatedSlug="".`} eventDate is the date of the main judgment, rule or circular discussed.`
          + `\n\n<dossier>\n${dossier}\n</dossier>`, cache_control: { type: "ephemeral" } },   // rewrites reuse it
        ...(feedback ? [{ type: "text", text: `Your previous draft failed these checks; fix them:\n${feedback}` }] : []),
      ],
    }],
  };
}

const VERIFY_RULES = `Check each draft against the dossier, sentence by sentence.
- Mark verified=false if any name, date, number, holding, quotation or statute is not supported by the dossier, and list each problem. Where the dossier's primary document and a news report disagree, the primary document wins; if the conflict cannot be resolved, mark verified=false.
- Mark verified=false if the bench, case number, citation or date has not been confirmed from the primary document.
- Re-rate "significance" yourself in "corrected" (1-10; 9-10 only for a landmark ruling or a major regulatory shift). Lower any inflated rating; never raise it to clear the bar.
- Every draft is analysis: analytical statements are allowed if they follow reasonably from facts in the dossier and are framed as analysis; an analytical claim the facts do not support is a problem (verified=false). Mark complianceOk=false if a piece analyses the merits of a pending, interim or reserved matter, predicts its outcome, or gives legal advice.
- Check the evidence, sentence by sentence: every sentence (sections, key points, both notes, quiz explanations) must have evidence; each quotation must appear word for word in the dossier and must actually support the sentence; each source's publisher, byline and date must match the dossier. A fact needs a source that states it; an analysis, question or assumption needs the facts it rests on. Mark verified=false for any sentence without adequate evidence, any altered quotation, any invented or wrong byline, or text copied from a publication rather than put in our own words. In "corrected", fix the evidence or delete the sentence; never invent evidence.
- Check the Lawthal lens: the piece must be holistic analysis, not a summary. Mark verified=false if it mostly restates the holding, pads to reach the length, repeats itself, or makes an "unasked question", "counter-reading" or "global view" claim the dossier does not support (including any foreign-law comparison without a source in the dossier). Mark complianceOk=false if the counter-reading attacks a judge or court rather than reasoning.
- In "corrected", remove or fix every unsupported statement and correct grammar, spelling and punctuation. Keep at least ${MIN_WORDS} words of analysis and at most ${MAX_WORDS} words in all; never pad. If removing unsupported material leaves fewer than ${MIN_WORDS} words, mark verified=false. Keep every source URL that is in the dossier and drop any that is not.
- Check every legal-compliance rule in the house style. Set complianceOk=false and list each issue if any rule is broken, or if you are unsure.
- Choose the image from the library below that is most specifically relevant to this piece's subject: the thing the decision or rule is about (the goods, the instrument, the industry, the document), not merely the court or regulator. A generic courtroom or skyline image is a last resort. The site is black: strongly prefer an image marked "black": true (a cinematic, low-key photograph of the subject on a pure black background); choose another only if no black image fits the subject. Never choose an image that shows an identifiable person, a currency note, a party's logo or a real document that could be mistaken for the one discussed. Return an empty imageId if nothing fits.
- Check the quiz: each question's marked answer must be correct and stated in the piece, exactly one option may be correct, and no question may ask how a pending matter will or should be decided. Fix or replace any faulty question in "corrected"; if you cannot, mark complianceOk=false.
- Return one result per draft, with "index" matching the draft's position (0-based).

<image_library>\n${JSON.stringify(LIBRARY.map(({ id, alt, tags, black }) => ({ id, alt, tags, ...(black ? { black } : {}) })))}\n</image_library>`;

function verifyParams(dossier, drafts) {
  return {
    model: M.verify,
    max_tokens: 128000,  // the verdict carries a full corrected copy of every draft
    thinking: { type: "adaptive" },
    output_config: { effort: AI.effort.verify, format: formatOf(Verdict) },
    system: [{ type: "text", text: `You are the fact-checker and chief sub-editor of ${CONFIG.name}. You are sceptical. ${STYLE}` }],
    messages: [{
      role: "user",
      content: [
        { type: "text", text: VERIFY_RULES, cache_control: { type: "ephemeral" } },   // same for every section
        { type: "text", text: `<dossier>\n${dossier}\n</dossier>\n\n<drafts>\n${JSON.stringify(drafts, null, 1)}\n</drafts>` },
      ],
    }],
  };
}

// Runs one batch and returns Map(custom_id -> parsed output). Failed, refused or unparseable requests are
// simply missing from the map, so their stories are withheld. A batch not finished in time is cancelled.
async function runBatch(stage, requests, schema) {
  if (!requests.length) return new Map();
  const modelOf = new Map(requests.map((q) => [q.custom_id, q.params.model]));
  const batch = await client.messages.batches.create({ requests });
  log(`${stage}: batch ${batch.id} submitted (${requests.length} requests)`);
  const deadline = Date.now() + (AI.batchMaxWaitMinutes ?? 180) * 60000;
  let b = batch;
  while (b.processing_status !== "ended") {
    if (Date.now() > deadline) {
      log(`${stage}: batch ${b.id} not finished in time; cancelling (nothing from it is published)`);
      await client.messages.batches.cancel(b.id);
      return new Map();
    }
    await new Promise((r) => setTimeout(r, 30000));
    b = await client.messages.batches.retrieve(b.id);
  }
  const out = new Map();
  for await (const r of await client.messages.batches.results(b.id)) {
    if (r.result.type !== "succeeded") { log(`${stage}: ${r.custom_id} ${r.result.type}`); continue; }
    const msg = r.result.message;
    record(modelOf.get(r.custom_id), msg.usage, stage, { batch: true });
    if (msg.stop_reason !== "end_turn") { log(`${stage}: ${r.custom_id} stopped (${msg.stop_reason})`); continue; }
    try {
      out.set(r.custom_id, schema.parse(JSON.parse(msg.content.filter((x) => x.type === "text").map((x) => x.text).join(""))));
    } catch (err) { log(`${stage}: ${r.custom_id} output unreadable (${err.message.slice(0, 120)})`); }
  }
  return out;
}

// ---------- Helpers ----------
function toRecord(section, a) {
  const series = a.totalParts > 1 && a.seriesKey
    ? { id: slugify(`${a.eventDate}-${a.seriesKey}`), part: a.part, total: a.totalParts }
    : undefined;
  return {
    slug: slugify(`${a.title}`).slice(0, 70) + "-" + a.eventDate.replaceAll("-", ""),
    section: section.id,
    title: a.title.trim(), shortTitle: a.shortTitle.trim(), dek: a.dek.trim(),
    eventDate: a.eventDate, published: TODAY,
    court: a.court, bench: a.bench, citation: a.citation,
    sections: a.sections, takeaways: a.takeaways,
    forCorporates: a.forCorporates, forStudents: a.forStudents,
    statutes: a.statutes, tags: a.tags, sources: a.sources, quiz: a.quiz,
    audience: a.audience, dateLabel: a.dateLabel, significance: a.significance,
    kind: "analysis", format: a.format, ...(a.relatedSlug ? { relatedSlug: a.relatedSlug } : {}),
    status: "pending-review",   // nothing reaches readers until an editor approves it
    image: null,                // the editor attaches a licensed image at review
    ...(series ? { series } : {}),
  };
}

// Every quotation used as evidence must appear word for word in the dossier (spacing, case and quote marks aside).
const norm = (t) => String(t).toLowerCase().replace(/[“”"‘’']/g, "").replace(/[–—]/g, "-").replace(/\s+/g, " ").trim();
const quotesOf = (a) => [
  ...a.sections.flatMap((x) => x.paragraphs.flatMap((p) => claimsOf(p))), ...(a.takeaways || []).flatMap(claimsOf),
  ...claimsOf(a.forCorporates), ...claimsOf(a.forStudents), ...(a.quiz || []).map((q) => ({ evidence: q.evidence || [] })),
].flatMap((c) => (c.evidence || []).map((e) => e.quote).filter(Boolean));

const urlsIn = (text) => new Set((text.match(/https?:\/\/[^\s)\]>"']+/g) || []).map((u) => u.replace(/[.,;]+$/, "")));

function check(section, dossier, drafts) {
  const known = urlsIn(dossier);
  const problems = [];
  drafts.forEach((d, i) => {
    const rec = toRecord(section, d);
    for (const p of validateArticle(rec)) problems.push(`Draft ${i} "${d.title}": ${p}`);
    for (const s of d.sources) if (!known.has(s.url)) problems.push(`Draft ${i}: source ${s.url} is not in the dossier`);
    for (const q of quotesOf(rec)) if (!norm(dossier).includes(norm(q))) problems.push(`Draft ${i}: quotation not found word for word in the dossier: "${q.slice(0, 80)}"`);
  });
  return problems;
}

// A source is "official" if it is a court, government or regulator site, or a full-text judgment database.
const OFFICIAL = AI.officialDomains ?? [];
const isOfficial = (url) => { try { const h = new URL(url).hostname.replace(/^www\./, ""); return OFFICIAL.some((d) => h === d || h.endsWith("." + d)); } catch { return false; } };
const MIN_SIG = CONFIG.schedule.minSignificance ?? 0;

// ---------- Main ----------
const existing = loadArticles();
const added = [];

class BudgetExhausted extends Error {}
// Research starts only if enough of today's allowance is left to finish the story (write and fact-check too).
const ensureBudget = (what, need = AI.minUsdToStartJob ?? AI.minUsdToStartCall) => {
  if (!canSpend(need)) throw new BudgetExhausted(`budget for today used (${report()}); skipping ${what}`);
};

const guard = async (label, fn) => {
  try { return await fn(); } catch (err) {
    if (err instanceof BudgetExhausted) { log(err.message); return null; }
    if (err instanceof Anthropic.RateLimitError) log(`${label}: rate limited, skipping`);
    else if (err instanceof Anthropic.APIError) log(`${label}: API error ${err.status}: ${err.message}`);
    else log(`${label}: ${err.message}`);
    return null;
  }
};

// Stage 0-1 for one section: triage (fresh developments only), then Opus research. Returns a job or null.
async function gather(section, mode, quota, extra = {}) {
  ensureBudget(`${section.label} ${mode}`);
  const recent = existing.filter((a) => a.section === section.id && (CATCH_UP || Date.parse(a.published) > Date.now() - 10 * 864e5));
  const titles = recent.map((a) => a.title);
  let candidates = null;
  // Listing pages show only the latest items, so a catch-up over weeks goes straight to research (with search).
  if (mode === "fresh" && M.triage && !CATCH_UP) {
    candidates = await triage(section, titles);
    if (candidates && !candidates.length) { log(`${section.label}: triage found nothing that could reach the bar; Opus not called`); return null; }
    if (candidates) { candidates = candidates.slice(0, Math.min(AI.maxCandidatesPerSection ?? 4, quota + 1)); log(`${section.label}: triage flagged ${candidates.length} candidate(s)`); }
    ensureBudget(`${section.label} research`);
  }
  const recentLive = existing.filter((a) => a.section === section.id && a.status === "published" && Date.parse(a.published) > Date.now() - 30 * 864e5)
    .sort((a, b) => (b.significance || 0) - (a.significance || 0)).slice(0, 25);
  const dossier = await research(section, titles, quota, mode, recentLive, extra.wantGlobal, candidates);
  fs.writeFileSync(path.join(LOG_DIR, `${TODAY}-${section.id}-${mode}-${Date.now()}.md`), dossier);
  if (/^\s*$/.test(dossier) || !/PIECE\s+1/.test(dossier)) { log(`${section.label} [${mode}]: research found nothing that qualifies`); return null; }
  return { id: `${section.id}-${mode}`, section, mode, dossier };
}

// Gate one verdict. Returns an approved record or null.
function gate(job, v) {
  const rec = toRecord(job.section, v.corrected);
  if (rec.relatedSlug && !existing.some((e) => e.slug === rec.relatedSlug)) delete rec.relatedSlug;
  const flags = complianceFlags(rec);
  const blocked = flags.filter((f) => HARD_BLOCK.has(f.id));
  const reasons = [
    ...(!v.verified || v.problems.length ? [`fact-check: ${v.problems.join("; ") || "not verified"}`] : []),
    ...(!v.complianceOk || v.complianceIssues.length ? [`compliance: ${v.complianceIssues.join("; ") || "not cleared"}`] : []),
    ...blocked.map((f) => `hard block: ${f.id}`),
    ...validateArticle(rec),
    ...quotesOf(rec).filter((q) => !norm(job.dossier).includes(norm(q))).map((q) => `quotation not in the dossier: "${q.slice(0, 60)}"`),
    ...(!rec.sources.some((x) => isOfficial(x.url)) ? ["no official primary source"] : []),
    ...((rec.significance || 0) < MIN_SIG ? [`significance ${rec.significance} below ${MIN_SIG}`] : []),
    ...([...existing, ...added].some((e) => e.slug === rec.slug) ? ["duplicate"] : []),
  ];
  if (reasons.length) { log(`  withheld "${rec.title}": ${reasons.join(" | ")}`); return null; }
  const pic = LIBRARY.find((i) => i.id === v.imageId);
  if (pic) rec.image = { id: pic.id, alt: pic.alt, focus: pic.focus || "50% 50%", ...(pic.cutout ? { cutout: true } : {}) };
  if (rec.image && complianceFlags(rec).some((f) => f.id === "symbol-image")) { log(`  withheld "${rec.title}": image may show a national symbol or currency`); return null; }
  rec.status = "approved";
  if (CATCH_UP) rec.catchUp = true;
  rec.review = { editor: "Automated standards check (AI)", at: new Date().toISOString(), flagsAcknowledged: flags.map((f) => f.id) };
  const final = validateArticle(rec);
  if (final.length) { log(`  withheld "${rec.title}": ${final.join("; ")}`); return null; }
  log(`  approved [${rec.format}] (${articleWords(rec)} words) ${rec.title}`);
  return rec;
}

const countToday = (pred) => [...existing, ...added].filter((a) => a.published === TODAY && ["approved", "published"].includes(a.status) && pred(a)).length;
log(`Budget: ${report()}`);
const jobs = [];

// Pass 1: analysis of fresh developments. Each section asks for what is left of its daily target, within the
// daily total (postsPerDay). Sections take turns: the starting section moves on by one each day.
const dayNo = Math.floor(Date.parse(TODAY) / 864e5);
const order = sections.map((_, i) => sections[(i + dayNo) % sections.length]);
let asked = 0;
if (CATCH_UP) {
  for (const s of sections) {
    const latest = existing.filter((a) => a.section === s.id && ["published", "approved"].includes(a.status))
      .map((a) => a.eventDate).sort().at(-1);
    const floor = new Date(Date.parse(TODAY) - MAX_DAYS * 864e5).toISOString().slice(0, 10);
    const next = latest ? new Date(Date.parse(latest) + 864e5).toISOString().slice(0, 10) : floor;
    sinceOf.set(s.id, next > floor ? next : floor);
  }
}
for (const section of order) {
  if (CATCH_UP) {
    const quota = Number(args["per-section"] || 2);
    log(`${section.label} [catch-up]: looking for up to ${quota} developments decided since ${sinceOf.get(section.id)}`);
    const job = await guard(section.label, () => gather(section, "fresh", quota));
    if (job) jobs.push(job);
    continue;
  }
  const left = SCHED.postsPerDay - countToday(() => true) - asked;
  if (left <= 0) { log(`Daily total of ${SCHED.postsPerDay} reached; ${section.label} waits for its turn`); continue; }
  const target = SCHED.sectionTargets[section.id] ?? 1;
  const have = countToday((a) => a.section === section.id);
  const quota = args["per-section"] ? Number(args["per-section"])
    : Math.max(0, Math.min(Math.ceil(target / SCHED.researchRunsPerDay), target - have, left));
  if (!quota) { log(`${section.label}: daily target of ${target} reached`); continue; }
  log(`${section.label} [fresh]: looking for up to ${quota} developments to analyse (${have}/${target} today)`);
  const job = await guard(section.label, () => gather(section, "fresh", quota));
  if (job) { jobs.push(job); asked += quota; }
}

// Pass 2: context pieces (explainers, trends, exam briefs), only on thin days and only for a limited number
// of sections a day (most behind first), because every attempt costs an Opus research call.
const freshJobs = jobs.length;
if (!CATCH_UP && !args["no-context"] && countToday(() => true) + freshJobs * 2 < SCHED.postsPerDay / 2) {
  const nightSlots = Math.round(SCHED.postsPerDay * 8 / 24);
  const wantGlobal = countToday((a) => a.audience === "global") < nightSlots;
  const behind = sections
    .filter((s) => !jobs.some((j) => j.section === s))
    .map((s) => ({ s, gap: (SCHED.sectionTargets[s.id] ?? 1) - countToday((a) => a.section === s.id) }))
    .filter((x) => x.gap > 0)
    .slice(0, SCHED.analysisSectionsPerDay ?? 1);
  for (const { s, gap } of behind) {
    log(`${s.label} [context]: thin day, looking for up to ${Math.min(gap, SCHED.maxAnalysisPerRun ?? 2)} context pieces`);
    const job = await guard(`${s.label} context`, () => gather(s, "context", Math.min(gap, SCHED.maxAnalysisPerRun ?? 2), { wantGlobal }));
    if (job) jobs.push(job);
  }
}

// Stage 2-3: write in one batch; drafts that fail the code checks go back for up to two rewrites.
const drafts = new Map();
// Writing and fact-checking are not stopped by the daily allowance once research has been paid for
// (the research check above reserves for them); only the monthly cap itself stops them.
const monthOk = (what) => { const st = status(); if (st.monthUsd < st.budgetUsd) return true; log(`monthly budget reached; skipping ${what}`); return false; };
if (jobs.length && !monthOk("writing")) jobs.length = 0;
let pending = jobs.map((j) => ({ job: j, feedback: "" }));
for (let round = 0; round <= 2 && pending.length; round++) {
  const res = await guard("write batch", () => runBatch("write", pending.map(({ job, feedback }) =>
    ({ custom_id: job.id, params: writeParams(job.section, job.dossier, feedback, job.mode) })), ArticleBatch)) ?? new Map();
  const next = [];
  for (const { job } of pending) {
    const out = res.get(job.id);
    if (!out) continue;
    drafts.set(job.id, out.articles);
    const problems = check(job.section, job.dossier, out.articles);
    if (problems.length && round < 2) { log(`${job.section.label}: ${problems.length} problems, rewriting`); next.push({ job, feedback: problems.join("\n") }); }
  }
  pending = next;
}

// Stage 4: fact-check in one batch. Unverified drafts are never published.
const toVerify = jobs.filter((j) => drafts.get(j.id)?.length);
if (toVerify.length && monthOk("fact-check")) {
  log(`fact-checking ${toVerify.reduce((n, j) => n + drafts.get(j.id).length, 0)} drafts`);
  const res = await guard("verify batch", () => runBatch("verify", toVerify.map((j) =>
    ({ custom_id: j.id, params: verifyParams(j.dossier, drafts.get(j.id)) })), Verdict)) ?? new Map();
  for (const j of toVerify) for (const v of res.get(j.id)?.results ?? []) {
    const rec = gate(j, v);
    if (rec) added.push(rec);
  }
}

// Keep a series only if every part survived.
const bySeries = Object.groupBy(added.filter((a) => a.series), (a) => a.series.id);
const complete = added.filter((a) => !a.series || bySeries[a.series.id].length === a.series.total);

log(`Budget after this run: ${report()}`);
if (DRY_RUN) {
  console.log(JSON.stringify(complete, null, 2));
} else {
  saveArticles([...existing, ...complete]);
  log(`Saved ${complete.length} new articles (${added.length - complete.length} dropped from incomplete series).`);
}
