// Builds the static site into dist/.
//   dist/index.html        the front end (front page, sections, stories, search, policies)
//   dist/a/<slug>.html     a crawlable static page per live story (SEO, sharing)
//   dist/feed.xml, dist/sitemap.xml, dist/robots.txt
//   dist/api/feed.json     the data feed for the Android app
//   dist/media/            graded, licensed images
//
//   node scripts/build.mjs [--lookahead 60]
// Stories scheduled within the lookahead (minutes) are embedded so the page can reveal each
// one at its slot without a rebuild; they are hidden until then and get no static page yet.
import fs from "node:fs";
import path from "node:path";
import { ROOT, CONFIG, loadArticles, validateAll } from "./lib/content.mjs";
import * as R from "../src/render.js";
import { PAGES } from "../src/pages.js";

const i = process.argv.indexOf("--lookahead");
const LOOKAHEAD = (i > 0 ? Number(process.argv[i + 1]) : 60) * 60000;
const DIST = path.join(ROOT, "dist");
const now = Date.now();

const all = loadArticles();
const problems = validateAll(all);
if (problems.length) { console.error("Refusing to build:\n- " + problems.join("\n- ")); process.exit(1); }
// A public build must name its real address and publisher: the grievance and contact details are required by the
// IT Rules, 2021 and must never go live as placeholders. Set LAWTHAL_PRODUCTION=1 (the deploy workflow does).
if (process.env.LAWTHAL_PRODUCTION) {
  const missing = [];
  if (/example\.com/.test(CONFIG.siteUrl)) missing.push("siteUrl is still https://example.com");
  const walk = (o, k) => typeof o === "string" ? (/\[[^\]]+\]/.test(o) && missing.push(`publisher.${k} is a placeholder: ${o}`)) : o && Object.entries(o).forEach(([kk, v]) => walk(v, k ? `${k}.${kk}` : kk));
  walk(CONFIG.publisher, "");
  if (missing.length) { console.error("Refusing a public build:\n- " + missing.join("\n- ")); process.exit(1); }
}

const MIN_DATE = CONFIG.schedule?.minEventDate || "";
const pub = all.filter((a) => a.status === "published" && a.publishAt && (!MIN_DATE || (a.eventDate || "") >= MIN_DATE));
const embed = pub.filter((a) => Date.parse(a.publishAt) <= now + LOOKAHEAD);
const live = pub.filter((a) => Date.parse(a.publishAt) <= now).sort((a, b) => Date.parse(b.publishAt) - Date.parse(a.publishAt));
const pages = PAGES(CONFIG);
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const css = read("src/style.css");
const renderLib = read("src/render.js").replace(/^export \{[^}]*\};?\s*$/m, "").replace(/^export /gm, "");
const jsonForScript = (v) => JSON.stringify(v).replace(/</g, "\\u003c");
const { esc } = R;
R.setSeal(CONFIG.seal); R.setPublisher(CONFIG.publisher?.publisherName); R.setTopics(CONFIG.topics);
R.setGrievance({ wa: CONFIG.publisher?.grievanceWhatsApp, email: CONFIG.publisher?.grievanceOfficer?.email, site: CONFIG.siteUrl.replace(/\/$/, "") });
// Fonts are served from this site (copied from the @fontsource packages), never from a third party,
// so a reader's browser contacts no one but us. Latin and Latin Extended subsets (the latter has ₹).
const FONT_FILES = [["inter", ["400", "500", "600"]], ["roboto-condensed", ["500", "700"]], ["source-serif-4", ["400", "600", "700", "400-italic"]]];
const fontFaces = FONT_FILES.flatMap(([pkg, weights]) => weights.flatMap((w) => {
  const css = fs.readFileSync(path.join(ROOT, "node_modules", "@fontsource", pkg, `${w}.css`), "utf8");
  return [...css.matchAll(/@font-face\s*{[^}]*}/g)].map((m) => m[0]).filter((b) => /-latin(-ext)?-\d+-(normal|italic)\.woff2/.test(b))
    .map((b) => b.replace(/src:[^;]*;/, (src) => `src: url(FONTBASE${src.match(/files\/([^)]+\.woff2)/)[1]}) format('woff2');`));
}));
const fontFileNames = fontFaces.map((b) => b.match(/FONTBASE([^)]+)/)[1]);
const fonts = (base = "") => `<style>${fontFaces.join("").replaceAll("FONTBASE", `${base}fonts/`).replace(/\s+/g, " ")}</style>`;

const nav = (base = "") => `<nav class="nav" id="mainnav" aria-label="Sections"><a href="${base}#">Today</a>${CONFIG.sections.map((s) => `<a href="${base}#${s.id}">${esc(s.navLabel || s.label)}</a>`).join("")}<a href="${base}#global">Global</a><a href="${base}#boardroom">Boardroom</a><a href="${base}#exam-desk">Exam Desk</a><a href="${base}#sections">All sections</a><a href="${base}#about">About</a></nav>`;
const ICON_SEARCH = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16 16l4.5 4.5" stroke="currentColor" stroke-width="2"/></svg>`;
const ICON_DESK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v4H4zM4 11h7v8H4zM13 11h7v8h-7z" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>`;
const ICON_SAVED = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-6-4.5L6 21z" fill="currentColor"/></svg>`;
const logo = (base = "") => `<a class="logo" href="${base}#" aria-label="${esc(CONFIG.name)}: ${esc(CONFIG.motto || "")}"><span class="seal" aria-hidden="true">${esc(CONFIG.seal)}</span><span class="mark" aria-hidden="true"><b>${esc(CONFIG.name)}</b>${CONFIG.motto ? `<small>${esc(CONFIG.motto)}</small>` : ""}</span></a>`;
const topBar = (base = "", search = true) => `<header class="top">${logo(base)}${nav(base)}<div class="tools"><button id="mbtn" class="mbtn" type="button" aria-label="Sections menu" aria-expanded="false" aria-controls="mainnav"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2"/></svg></button>${search ? `<button id="qbtn" type="button" aria-label="Search">${ICON_SEARCH}</button>` : ""}<a class="desk-link" href="${base}#desk" aria-label="My Desk">${ICON_DESK}<span id="deskn" class="badge" hidden></span></a><a href="${base}#saved" aria-label="Saved pieces">${ICON_SAVED}</a></div>
${search ? `<form id="qform" role="search"><label for="q" class="sr">Search</label><input id="q" type="search" placeholder="Search judgments, statutes, regulators" autocomplete="off"></form>` : ""}</header>`;
const footer = (base = "") => `<footer><div class="wrap"><div class="foot">
  <div><b>${esc(CONFIG.name)}</b><p class="motto">${esc(CONFIG.motto || "")}</p><p>${esc(CONFIG.tagline)}.</p><p class="edition" id="edition"><i aria-hidden="true"></i><span>Day edition · India</span></p></div>
  <ul>${CONFIG.sections.map((s) => `<li><a href="${base}#${s.id}">${esc(s.label)}</a></li>`).join("")}<li><a href="${base}#sections">All sections</a></li></ul>
  <ul><li><a href="${base}#desk">My Desk</a></li><li><a href="${base}#boardroom">Boardroom Brief</a></li><li><a href="${base}#exam-desk">Exam Desk</a></li><li><a href="${base}#timeline">Timeline</a></li><li><a href="${base}#laws">Law index</a></li><li><a href="${base}#courts">Courts &amp; regulators</a></li><li><a href="${base}#glossary">Glossary</a></li></ul>
  <ul>${Object.entries(pages).map(([id, p]) => `<li><a href="${base}#${id}">${esc(p.title)}</a></li>`).join("")}<li><a href="${base}feed.xml">RSS feed</a></li><li><a href="${base}digest.xml">Weekly Boardroom Brief (RSS)</a></li></ul>
</div>
<p class="legal">An independent publication, not affiliated with any court, government or regulator. Stories are produced and checked by AI systems and are not legal advice; always rely on the official text. Grievances: see <a href="${base}#grievance">Grievance redressal</a>. Images licensed from Adobe Stock.</p></div></footer>`;

const index = `<!DOCTYPE html>
<html lang="${CONFIG.language}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(CONFIG.name)} · ${esc(CONFIG.motto || CONFIG.tagline)}</title>
<meta name="description" content="${esc(CONFIG.tagline)}">
<link rel="alternate" type="application/rss+xml" title="${esc(CONFIG.name)}" href="feed.xml">
<meta property="og:title" content="${esc(CONFIG.name)}: ${esc(CONFIG.motto || "")}"><meta property="og:description" content="${esc(CONFIG.tagline)}"><meta property="og:image" content="${CONFIG.siteUrl.replace(/\/$/, "")}/media/lothal-og.jpg"><meta name="twitter:card" content="summary_large_image">
<link rel="preload" as="image" href="media/lothal.jpg" media="(min-width: 701px)"><link rel="preload" as="image" href="media/lothal-m.jpg" media="(max-width: 700px)">
${fonts()}
<style>${css}</style>
</head>
<body>
<div id="intro" class="intro" role="dialog" aria-label="${esc(CONFIG.name)}: from Lothal to Lawthal">
  <div class="half ht" aria-hidden="true"></div><div class="half hb" aria-hidden="true"></div>
  <i class="cut" aria-hidden="true"></i>
  <div class="intro-copy">
    <p class="ik">From Lothal to ${esc(CONFIG.name)}</p>
    <h1>${esc(CONFIG.name)}</h1>
    <p class="il">Four thousand years ago, Lothal in Gujarat was India's gateway to the world's trade, with one of the earliest known dockyards. Today, GIFT City and the Special Economic Zones are. ${esc(CONFIG.name)} analyses the law that governs them.</p>
    <p class="ib"><button type="button" id="introGo">Enter</button><a href="#why-lawthal" id="introWhy">Why ${esc(CONFIG.name)}</a></p>
  </div>
  <p class="icap">An artist's impression of Lothal, created with AI</p>
</div>
<script>{
  const el = document.getElementById("intro");
  let seen = false; try { seen = sessionStorage.getItem("lw-intro") === "1"; } catch {}
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (seen || location.hash.length > 1) el.remove();
  else {
    try { sessionStorage.setItem("lw-intro", "1"); } catch {}
    document.documentElement.classList.add("intro-on");
    let done = false, timer;
    const open = () => {
      if (done) return; done = true; clearTimeout(timer);
      el.classList.add(still ? "fade" : "split");
      document.documentElement.classList.remove("intro-on");
      setTimeout(() => el.remove(), still ? 500 : 2200);
    };
    requestAnimationFrame(() => el.classList.add("show"));
    timer = setTimeout(open, 5200);
    document.getElementById("introGo").addEventListener("click", open);
    document.getElementById("introWhy").addEventListener("click", open);
    addEventListener("keydown", (e) => { if (["Enter", "Escape", " ", "ArrowDown"].includes(e.key)) open(); });
    addEventListener("wheel", open, { passive: true, once: true });
    el.addEventListener("touchmove", open, { passive: true, once: true });
  }
}</script>
${topBar()}
<main id="main"></main>
${footer()}
<script id="data" type="application/json">${jsonForScript({ config: CONFIG, articles: embed, pages })}</script>
<script>const R = (() => { ${renderLib}; return { esc, longDate, pad2, setSeal, setPublisher, setGrievance, waLink, setTopics, mainTopic, renderTimed, renderShelf, renderCard, renderArticle, topicsOf, actOf, followBtn, claimsOf, textOf }; })();</script>
<script>${read("src/app.js")}</script>
</body>
</html>`;

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(path.join(DIST, "a"), { recursive: true });
fs.cpSync(path.join(ROOT, "media", "web"), path.join(DIST, "media"), { recursive: true });
fs.mkdirSync(path.join(DIST, "fonts"), { recursive: true });
for (const [pkg] of FONT_FILES) for (const f of fontFileNames) {
  const src = path.join(ROOT, "node_modules", "@fontsource", pkg, "files", f);
  if (fs.existsSync(src)) fs.copyFileSync(src, path.join(DIST, "fonts", f));
}
fs.writeFileSync(path.join(DIST, ".nojekyll"), "");
fs.copyFileSync(path.join(ROOT, "src", "progress.html"), path.join(DIST, "progress.html"));
fs.copyFileSync(path.join(ROOT, "src", "wire.html"), path.join(DIST, "wire.html"));
fs.writeFileSync(path.join(DIST, "index.html"), index);

// Static story pages for search engines and link previews.
const secOf = (a) => CONFIG.sections.find((s) => s.id === a.section);
const site = CONFIG.siteUrl.replace(/\/$/, "");
for (const a of live) {
  const html = R.renderArticle(a, secOf(a), {
    href: (x) => `${x.slug}.html`, media: "../media", secOf, page: (id) => `../index.html#${id}`,
    basedOn: live.find((x) => x.slug === a.relatedSlug),
    seriesParts: a.series ? live.filter((x) => x.series?.id === a.series.id).sort((x, y) => x.series.part - y.series.part) : [],
    related: live.filter((x) => x.section === a.section && x.slug !== a.slug).slice(0, 3),
  });
  const ld = { "@context": "https://schema.org", "@type": "NewsArticle", headline: a.title, description: a.dek,
    datePublished: a.publishAt, inLanguage: CONFIG.language, isAccessibleForFree: true,
    publisher: { "@type": "Organization", name: CONFIG.name }, ...(a.image ? { image: `${site}/media/${a.image.id}.jpg` } : {}) };
  fs.writeFileSync(path.join(DIST, "a", `${a.slug}.html`), `<!DOCTYPE html><html lang="${CONFIG.language}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(a.title)} · ${esc(CONFIG.name)}</title>
<meta name="description" content="${esc(a.dek)}"><link rel="canonical" href="${site}/a/${a.slug}.html">
<meta property="og:type" content="article"><meta property="og:title" content="${esc(a.title)}"><meta property="og:description" content="${esc(a.dek)}">
${a.image ? `<meta property="og:image" content="${site}/media/${esc(a.image.id)}.jpg">` : ""}
<script type="application/ld+json">${jsonForScript(ld)}</script>${fonts("../")}<style>${css}</style></head>
<body>${topBar("../index.html", false)}
<main>${html}</main>${footer("../index.html")}</body></html>`);
}

// App feed: dist/api/feed.json, read by the Lawthal Android app (and bundled into it as an offline snapshot).
// Only live, published pieces; text blocks are normalised to claims { t: text, k: kind, e: [{ s: source, q: quote, n: note }] }.
const claims = (x) => R.claimsOf(x).map((c) => ({ t: c.text, k: c.kind || "fact", e: (c.evidence || []).filter((e) => a0(e)).map((e) => ({ s: e.source, q: e.quote || "", ...(e.note ? { n: e.note } : {}) })) }));
const a0 = (e) => Number.isInteger(e?.source);
const topicLabel = (a) => R.mainTopic(a)?.label || "";
const appArticle = (a) => ({
  slug: a.slug, section: a.section, sectionLabel: secOf(a).label, topic: topicLabel(a), audience: a.audience || "",
  format: a.format || "Analysis", kind: a.kind || "analysis", publishAt: a.publishAt, published: a.published, revised: a.revised || "",
  eventDate: a.eventDate, dateLabel: a.dateLabel, title: a.title, shortTitle: a.shortTitle || "", dek: a.dek,
  court: a.court || "", bench: a.bench || "", citation: a.citation || "",
  image: a.image ? { id: a.image.id, alt: a.image.alt || "", focus: a.image.focus || "50% 50%" } : null,
  sections: a.sections.map((x) => ({ heading: x.heading, paragraphs: x.paragraphs.map(claims) })),
  takeaways: a.takeaways.map(claims), forCorporates: claims(a.forCorporates), forStudents: claims(a.forStudents),
  statutes: a.statutes || [], tags: a.tags || [],
  sources: a.sources.map((s) => ({ title: s.title, url: s.url, publisher: s.publisher || "", byline: s.byline || "", date: s.date || "" })),
  quiz: (a.quiz || []).map((q) => ({ q: q.q, options: q.options, answer: Number(q.answer), why: claims({ text: q.why, evidence: q.evidence || [] }) })),
  series: a.series || null, url: `${site}/a/${a.slug}.html`,
});
fs.mkdirSync(path.join(DIST, "api"), { recursive: true });
if (fs.existsSync(path.join(ROOT, "content", "wire.json"))) fs.copyFileSync(path.join(ROOT, "content", "wire.json"), path.join(DIST, "api", "wire.json"));
fs.writeFileSync(path.join(DIST, "api", "feed.json"), JSON.stringify({
  version: 1, generated: new Date(now).toISOString(), siteUrl: site,
  site: { name: CONFIG.name, motto: CONFIG.motto, tagline: CONFIG.tagline, publisherName: CONFIG.publisher?.publisherName || "",
    sections: CONFIG.sections.map((s) => ({ id: s.id, label: s.label, navLabel: s.navLabel || s.label, beat: s.beat })),
    topics: CONFIG.topics.map((t) => ({ id: t.id, label: t.label })) },
  pages: Object.entries(pages).map(([id, p]) => ({ id, title: p.title, html: p.body })),
  articles: live.map(appArticle),
}));

const xml = (s) => esc(s);
fs.writeFileSync(path.join(DIST, "feed.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>${xml(CONFIG.name)}</title><link>${site}/</link><description>${xml(CONFIG.tagline)}</description>
${live.slice(0, 100).map((a) => `<item><title>${xml(a.title)}</title><link>${site}/a/${a.slug}.html</link><guid>${site}/a/${a.slug}.html</guid><pubDate>${new Date(a.publishAt).toUTCString()}</pubDate><description>${xml(a.dek)}</description><category>${xml(secOf(a).label)}</category></item>`).join("\n")}
</channel></rss>`);
fs.writeFileSync(path.join(DIST, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${site}/</loc></url><url><loc>${site}/gift-city.html</loc></url><url><loc>${site}/wire.html</loc></url>
${live.map((a) => `<url><loc>${site}/a/${a.slug}.html</loc><lastmod>${a.publishAt.slice(0, 10)}</lastmod></url>`).join("\n")}
</urlset>`);
fs.writeFileSync(path.join(DIST, "robots.txt"), `User-agent: *\nAllow: /\nDisallow: /progress.html\nSitemap: ${site}/sitemap.xml\n`);

if (CONFIG.indexNowKey) fs.writeFileSync(path.join(DIST, `${CONFIG.indexNowKey}.txt`), CONFIG.indexNowKey);

// GIFT City for global investors: a static, indexable landing page grouping the live GIFT City guides by the
// question a family office, fund manager or treasury head starts from. Rebuilt with every build.
{
  const gift = live.filter((a) => a.section === "gift-city");
  const GROUPS = [
    ["Funds, fund managers and family offices", /fund management|venture capital|retail scheme|family investment|exemptions for non-residents|relocation/i],
    ["Banking, treasury and finance", /banking unit|finance compan|treasury|in-house|payment|insurance|fintech|techfin/i],
    ["Aircraft and ship leasing", /aircraft leasing|ship leasing/i],
    ["Capital markets, listing and bullion", /exchange|listing|depository|broker|intermediar|market abuse|bullion/i],
    ["Tax, FEMA and setting up", /tax holiday|section 147|gst|fema|setting up|aml|enforcement|complaints|universit/i],
  ];
  const used = new Set();
  const groups = GROUPS.map(([h, re]) => [h, gift.filter((a) => a.kind === "guide" && !used.has(a.slug) && re.test(a.title) && used.add(a.slug))]);
  const rest = gift.filter((a) => a.kind === "guide" && !used.has(a.slug));
  if (rest.length) groups.push(["More guides", rest]);
  const latest = gift.filter((a) => a.kind !== "guide").sort((x, y) => y.publishAt.localeCompare(x.publishAt)).slice(0, 6);
  const li = (a) => `<li><a href="/a/${a.slug}.html">${esc(a.title)}</a><span>${esc(a.dek || "")}</span></li>`;
  const desc = "GIFT City IFSC explained for global investors, family offices, fund managers and treasury teams: funds, banking, leasing, listing, tax and FEMA, with the law in force today and every official IFSCA update.";
  fs.writeFileSync(path.join(DIST, "gift-city.html"), `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>GIFT City for global investors and family offices · ${esc(CONFIG.name)}</title>
<meta name="description" content="${esc(desc)}"><link rel="canonical" href="${site}/gift-city.html">
<meta property="og:title" content="GIFT City for global investors and family offices"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="website"><meta property="og:url" content="${site}/gift-city.html"><meta property="og:image" content="${site}/media/lothal-og.jpg">
<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "CollectionPage", name: "GIFT City for global investors and family offices", description: desc, url: `${site}/gift-city.html`, publisher: { "@type": "Organization", name: CONFIG.name, url: site }, hasPart: gift.map((a) => ({ "@type": "Article", headline: a.title, url: `${site}/a/${a.slug}.html` })) }).replace(/</g, "\\u003c")}</script>
<link href="https://fonts.googleapis.com/css2?family=Roboto+Condensed:wght@700;800&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<style>:root{color-scheme:light dark;--bg:light-dark(#fff,#0f0f10);--ink:light-dark(#111,#f2f2f2);--mute:light-dark(#666,#9a9a9a);--rule:light-dark(#e4e4e4,#2a2a2c);--gold:#d9a93a}
*{box-sizing:border-box;min-width:0}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 Inter,system-ui,sans-serif}
a{color:inherit}.w{max-width:960px;margin:0 auto;padding:18px 18px 56px}
header a{display:flex;align-items:center;gap:12px;text-decoration:none;border-bottom:1px solid var(--rule);padding-bottom:14px}
.l{width:38px;height:38px;border:2px solid var(--ink);border-radius:50%;display:grid;place-items:center;font-weight:700}
header b{font:800 22px "Roboto Condensed",sans-serif;letter-spacing:.2em}
h1,h2{font-family:"Roboto Condensed",sans-serif;font-weight:800;line-height:1.05}
h1{font-size:clamp(34px,6vw,54px);margin:34px 0 12px}h1::before{content:"";display:block;width:48px;height:4px;background:var(--gold);margin-bottom:16px}
.lede{font-size:19px;max-width:62ch;color:var(--mute);margin:0 0 18px}
.cta{display:flex;flex-wrap:wrap;gap:10px;margin:18px 0 8px}.cta a{min-height:44px;display:inline-flex;align-items:center;padding:0 18px;border-radius:22px;border:1px solid var(--ink);text-decoration:none;font-weight:600}.cta a:first-child{background:var(--ink);color:var(--bg)}
h2{font-size:26px;margin:40px 0 8px;padding-top:16px;border-top:2px solid var(--ink)}
ul{list-style:none;margin:0;padding:0}li{padding:12px 0;border-bottom:1px solid var(--rule)}li a{font-weight:600;text-decoration:none}li a:hover{text-decoration:underline}li span{display:block;color:var(--mute);font-size:14px;margin-top:3px}
.foot{margin-top:36px;color:var(--mute);font-size:13px}</style></head><body><div class="w">
<header><a href="/"><div class="l">L</div><b>LAWTHAL</b></a></header>
<h1>GIFT City for global investors and family offices</h1>
<p class="lede">India's international financial centre, explained: what you can run from GIFT City, the rules that apply today, and every new official update as it is issued.</p>
<div class="cta"><a href="/wire.html">Every official update</a><a href="/#gift-city">Latest analysis</a></div>
${groups.filter(([, l]) => l.length).map(([h, l]) => `<h2>${esc(h)}</h2><ul>${l.map(li).join("")}</ul>`).join("")}
${latest.length ? `<h2>Latest analysis</h2><ul>${latest.map(li).join("")}</ul>` : ""}
<p class="foot">Analysis, not legal advice. Each guide states the law as at its date and links to the official texts.</p>
</div></body></html>`);
}
// Weekly digest: the Boardroom Brief for the week (Monday to Sunday, India time). dist/digest.xml is an RSS feed
// that an email service can send as a weekly newsletter ("RSS to email"); dist/digest/latest.html is the same
// issue as an email-ready page with inline styles. Only our own text is used: title, summary and the note for corporates.
const weekOf = (iso) => { const d = new Date(Date.parse(iso) + 5.5 * 36e5); const day = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - day); return d.toISOString().slice(0, 10); };
const weeks = Object.entries(Object.groupBy(live, (a) => weekOf(a.publishAt))).sort(([x], [y]) => y.localeCompare(x)).slice(0, 12);
const issueHTML = (wk, list) => {
  const s = "font-family:Georgia,serif;color:#111";
  return `<div style="max-width:640px;margin:0 auto;${s}">
<p style="font:600 12px Arial,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#8a5a00;margin:0">${esc(CONFIG.name)} · Boardroom Brief</p>
<h1 style="font:700 26px/1.25 Georgia,serif;margin:6px 0 4px">The week of ${R.longDate(wk)}</h1>
<p style="font:14px/1.5 Arial,sans-serif;color:#555;margin:0 0 20px">${list.length} ${list.length === 1 ? "analysis" : "analyses"} of Indian law for global trade, with what each means for business.</p>
${list.map((a) => `<div style="border-top:1px solid #ddd;padding:16px 0">
<p style="font:600 11px Arial,sans-serif;letter-spacing:.1em;text-transform:uppercase;color:#666;margin:0">${esc(secOf(a).label)} · ${esc(a.court || "")}</p>
<h2 style="font:700 19px/1.3 Georgia,serif;margin:6px 0"><a href="${site}/a/${a.slug}.html" style="color:#111">${esc(a.title)}</a></h2>
<p style="font:15px/1.55 Georgia,serif;margin:0 0 8px">${esc(a.dek)}</p>
${R.textOf(a.forCorporates) ? `<p style="font:14px/1.55 Arial,sans-serif;margin:0;padding:10px 12px;background:#f6f6f7;border-left:3px solid #ecad29"><b>For corporates:</b> ${esc(R.textOf(a.forCorporates))}</p>` : ""}
<p style="font:13px Arial,sans-serif;margin:8px 0 0"><a href="${site}/a/${a.slug}.html" style="color:#8a5a00">Read the analysis and its evidence</a></p></div>`).join("")}
<p style="font:12px/1.5 Arial,sans-serif;color:#666;border-top:1px solid #ddd;padding-top:14px">For information and education only; not legal advice. Every statement in each analysis carries its evidence on the site. Published by ${esc(CONFIG.publisher?.publisherName || CONFIG.name)}.</p></div>`;
};
fs.writeFileSync(path.join(DIST, "digest.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>${xml(CONFIG.name)} · Weekly Boardroom Brief</title><link>${site}/</link><description>${xml("A weekly brief of Indian law for global trade, for corporate readers.")}</description>
${weeks.map(([wk, list]) => `<item><title>${xml(`Boardroom Brief: the week of ${R.longDate(wk)}`)}</title><link>${site}/#boardroom</link><guid isPermaLink="false">${site}/digest/${wk}</guid><pubDate>${new Date(Date.parse(wk) + 7 * 864e5 - 5.5 * 36e5).toUTCString()}</pubDate><description><![CDATA[${issueHTML(wk, list).replaceAll("]]>", "]]&gt;")}]]></description></item>`).join("\n")}
</channel></rss>`);
fs.mkdirSync(path.join(DIST, "digest"), { recursive: true });
if (weeks[0]) fs.writeFileSync(path.join(DIST, "digest", "latest.html"), `<!DOCTYPE html><html lang="${CONFIG.language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(CONFIG.name)} · Boardroom Brief</title></head><body style="margin:0;padding:24px;background:#fff">${issueHTML(...weeks[0])}</body></html>`);
console.log(`Built ${live.length} live stories (${embed.length - live.length} queued within the lookahead) into dist/.`);

// Anonymous visit counts (Cloudflare Web Analytics: no cookies, no individual tracking) on every reader page.
if (CONFIG.cloudflareBeaconToken) {
  const beacon = `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "${CONFIG.cloudflareBeaconToken}"}'></script>`;
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  for (const f of walk(DIST).filter((f) => f.endsWith(".html") && !/progress\.html$|[\/]digest[\/]/.test(f))) {
    const h = fs.readFileSync(f, "utf8");
    if (!h.includes("cloudflareinsights") && h.includes("</body>")) fs.writeFileSync(f, h.replace(/<\/body>(?![\s\S]*<\/body>)/, beacon + "</body>"));
  }
}
