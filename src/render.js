// Shared HTML templates. Used by the browser app and by the static build (Node).
// Every value from content is escaped before it joins markup.
//
// Layout: "timed cards". Every listing (front page, each section, the global edition, saved pieces,
// search results) is one full-screen view: the active piece fills the screen, its details sit on the
// left, the next pieces wait as portrait cards on the right, and the view advances on a timer, the next
// card opening out to fill the screen. A story page opens the same way and the analysis follows below.
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
// "2026-11-26" -> "26 November 2026" (parsed as parts, never as a UTC date)
const longDate = (d) => { const [y, m, day] = String(d).split("-").map(Number); return `${day} ${MONTHS[m - 1]} ${y}`; };
const shortDate = (d) => { const [, m, day] = String(d).split("-").map(Number); return `${day} ${MONTHS[m - 1].slice(0, 3)}`; };
const pad2 = (n) => String(n).padStart(2, "0");

// The large display title: the piece's short title, or the head of its headline.
const shortOf = (a) => a.shortTitle || String(a.title).split(/[:(]/)[0].split(" ").slice(0, 4).join(" ");
// Two display lines, split near the middle, as in the reference.
function lines(text) {
  const w = String(text).split(" ");
  if (w.length < 2) return [text, ""];
  let best = 1, diff = Infinity;
  for (let i = 1; i < w.length; i++) {
    const d = Math.abs(w.slice(0, i).join(" ").length - w.slice(i).join(" ").length);
    if (d < diff) { diff = d; best = i; }
  }
  return [w.slice(0, best).join(" "), w.slice(best).join(" ")];
}
const place = (a, sec) => `${a.format || "Analysis"} · ${sec.label}`;
const imgSrc = (a, media) => a.image ? `${media}/${esc(a.image.id)}.jpg` : "";
const pic = (a, media, cls = "", lazy = false) => a.image
  ? `<img class="${cls}" src="${imgSrc(a, media)}" alt="" style="object-position:${esc(a.image.focus || "50% 50%")}" decoding="async"${lazy ? ` loading="lazy"` : ""}>` : "";

// Topic desks: a piece belongs to every topic whose keywords appear in its tags, provisions, title or
// standfirst (whole words, any case), plus any topics it names itself. Decided at build time, no AI cost.
const kwRe = (k) => new RegExp(`(^|[^A-Za-z0-9])${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^A-Za-z0-9])`, "i");
const topicCache = new Map();
export function topicsOf(a, topics = []) {
  if (topicCache.has(a.slug)) return topicCache.get(a.slug);
  const hay = [...(a.tags || []), ...(a.statutes || []), a.title, a.dek, a.court].join(" · ");
  const ids = topics.filter((t) => (a.topics || []).includes(t.id) || t.keywords.some((k) => kwRe(k).test(hay))).map((t) => t.id);
  topicCache.set(a.slug, ids);
  return ids;
}
// The Act a provision belongs to: "Limitation Act, 1963, Section 18" -> "Limitation Act, 1963".
export const actOf = (s) => String(s).split(/,\s*(?:Sections?|Rules?|Articles?|Order|new proviso)\b/)[0].trim();
// ---------- Evidence model ----------
// From 9 December 2026 every sentence a piece says is a claim with its evidence:
//   { text, kind: "fact" | "analysis" | "question" | "assumption", evidence: [{ source, quote, note }] }
// `source` indexes the piece's sources ({ title, url, publisher, byline, date }); `quote` is the source's
// own words (short, verbatim); our text puts it in our own words and names the publication and byline.
// Older pieces stored plain strings; these helpers read both shapes.
export const claimsOf = (x) => x == null || x === "" ? [] : typeof x === "string" ? [{ text: x, evidence: [] }]
  : Array.isArray(x) ? x.flatMap(claimsOf) : Array.isArray(x.sentences) ? x.sentences.map((c) => ({ evidence: [], ...c }))
  : x.text != null ? [{ evidence: [], ...x }] : [];
export const textOf = (x) => claimsOf(x).map((c) => c.text).join(" ");
const KIND = { fact: "Fact", analysis: "Our analysis, based on", question: "Question we raise, based on", assumption: "Assumption, based on" };
const srcName = (s) => s ? [s.publisher, s.byline].filter(Boolean).join(", ") || s.title : "";
// Sentences with numbered markers that point to their evidence.
function said(a, x) {
  return claimsOf(x).map((c) => {
    const ids = [...new Set((c.evidence || []).map((e) => e.source).filter((i) => a.sources?.[i]))];
    const cls = !c.kind || c.kind === "fact" ? "cites" : "cites an";   // analysis, questions and assumptions get lighter markers
    return esc(c.text) + (ids.length ? `<sup class="${cls}">${ids.map((i) => `<a class="cite" href="#src-${i + 1}" data-src="${i}" title="${esc(srcName(a.sources[i]))}">${i + 1}</a>`).join("")}</sup>` : "");
  }).join(" ");
}
// The evidence behind one block of text: for each sentence, what kind of statement it is and the
// source lines that support it, with the publication and byline.
// Evidence is shown as clippings drawn in our own style: our type, no publication logos or page images.
// One clipping per source under each paragraph; each short quotation carries the sentence it supports.
const USE = { fact: "Fact", analysis: "Our analysis", question: "Our question", assumption: "Our assumption" };
const TILT = [-0.8, 0.6, -0.4, 0.9, -0.6, 0.3];
// Facts get the clippings; quotations that only underpin our analysis sit lighter, below a rule in the same
// clipping (or in a small clipping of their own), so every sentence's evidence stays on the page.
function evidenceList(a, x) {
  const cs = claimsOf(x).filter((c) => c.evidence?.length);
  if (!cs.length) return "";
  const multi = cs.length > 1, by = new Map();
  cs.forEach((c, k) => c.evidence.forEach((e) => {
    if (!a.sources[e.source]) return;
    if (!by.has(e.source)) by.set(e.source, new Map());
    const m = by.get(e.source), key = String(e.quote || "").trim();
    if (!m.has(key)) m.set(key, { quote: key, uses: [] });
    const u = m.get(key).uses;
    if (!u.some((x) => x.k === k + 1)) u.push({ k: k + 1, kind: c.kind || "fact" });
  }));
  const tag = (q, onlyFacts) => q.uses.filter((u) => !onlyFacts || u.kind === "fact")
    .map((u) => multi ? `Sentence ${u.k}${u.kind === "fact" ? "" : ": " + esc(USE[u.kind] || "")}` : esc(USE[u.kind] || USE.fact)).join(" · ");
  const list = [...by].map(([i, m]) => {
    const qs = [...m.values()], facts = qs.filter((q) => q.uses.some((u) => u.kind === "fact")), basis = qs.filter((q) => !facts.includes(q));
    return { i, facts, basis };
  }).sort((p, q) => (q.facts.length ? 1 : 0) - (p.facts.length ? 1 : 0));
  const clips = list.map(({ i, facts, basis }, j) => {
    const s = a.sources[i];
    const meta = [s.byline ? `By ${esc(s.byline)}` : "", s.date ? esc(longDate(s.date)) : ""].filter(Boolean).join(" · ");
    return `<figure class="clip${facts.length ? "" : " basis"}" data-src="${i}" style="--tilt:${TILT[j % TILT.length]}deg"><div class="paper">
<span class="clip-no" aria-label="Source ${i + 1}">${i + 1}</span>
<p class="clip-pub">${esc(s.publisher || s.title)}</p>${meta ? `<p class="clip-meta">${meta}</p>` : ""}
${facts.map((q) => `<blockquote>${esc(q.quote)}</blockquote><p class="clip-use">${tag(q, true)}</p>`).join("")}
${basis.length ? `<div class="clip-basis"><p class="clip-basis-h">${facts.length ? "Also the basis for our analysis" : "The basis for our analysis"}</p>${basis.map((q) => `<blockquote>${esc(q.quote)}</blockquote><p class="clip-use">${tag(q, false)}</p>`).join("")}</div>` : ""}
<a class="clip-src" href="${esc(s.url)}" rel="noopener nofollow" target="_blank">Read the original</a></div></figure>`;
  }).join("");
  // Phones show the sources as a row of small buttons; each opens its clipping in a panel (see app.js).
  const chips = list.map(({ i, facts }) => `<button type="button" class="ev-chip${facts.length ? "" : " basis"}" data-src="${i}" aria-label="Open the clipping from ${esc(a.sources[i].publisher || a.sources[i].title)}"><b>${i + 1}</b>${esc(a.sources[i].publisher || a.sources[i].title)}</button>`).join("");
  return `<div class="ev" role="group" aria-label="Evidence for this paragraph"><p class="ev-label">Evidence <span>${by.size} ${by.size === 1 ? "source" : "sources"}<span class="ev-desk">${by.size > 1 ? " · scroll for more" : ""}</span><span class="ev-mob"> · tap to see the clipping</span></span></p><div class="ev-chips">${chips}</div><div class="clips">${clips}</div></div>`;
}
const paraHTML = (a, p) => `<p>${said(a, p)}</p>${evidenceList(a, p)}`;
const words = (a) => [...a.sections.flatMap((x) => [x.heading, ...x.paragraphs.map(textOf)]), ...(a.takeaways || []).map(textOf), textOf(a.forCorporates), textOf(a.forStudents)].join(" ").split(/\s+/).filter(Boolean).length;

// The byline seal (initials of the site's name) comes from site.config.json "seal".
let SEAL = "";
export const setSeal = (v) => { SEAL = String(v || ""); };
let PUBLISHER = "";
export const setPublisher = (v) => { PUBLISHER = String(v || ""); };
// Grievances by WhatsApp: the reader's own WhatsApp opens a chat with the Grievance Officer, message pre-filled.
let GRIEVANCE = { wa: "", email: "", site: "" };
export const setGrievance = (v) => { GRIEVANCE = { wa: String(v?.wa || "").replace(/\D/g, ""), email: String(v?.email || ""), site: String(v?.site || "") }; };
export const waLink = (text) => GRIEVANCE.wa ? `https://wa.me/${GRIEVANCE.wa}?text=${encodeURIComponent(text)}` : "";
// Topics, for the topic name on each card.
let TOPIC_LIST = [];
export const setTopics = (v) => { TOPIC_LIST = Array.isArray(v) ? v : []; };
// The piece's main topic: the topic whose keywords it matches most often (ties go to the order in the config).
export function mainTopic(a) {
  const ids = topicsOf(a, TOPIC_LIST); if (!ids.length) return null;
  const hay = [...(a.tags || []), ...(a.statutes || []), a.title, a.dek].join(" · ");
  const score = (t) => ((a.topics || []).includes(t.id) ? 100 : 0) + t.keywords.filter((k) => kwRe(k).test(hay)).length;
  return TOPIC_LIST.filter((t) => ids.includes(t.id)).sort((x, y) => score(y) - score(x))[0];
}
// Every topic a piece belongs to, the main one first (at most `max`).
export function allTopics(a, max = 3) {
  const m = mainTopic(a); if (!m) return [];
  return [m, ...TOPIC_LIST.filter((t) => t.id !== m.id && topicsOf(a, TOPIC_LIST).includes(t.id))].slice(0, max);
}
const topicChips = (a, cls) => { const ts = allTopics(a, 1); return ts.length ? `<span class="${cls}">${ts.map((t) => `<span>${esc(t.label)}</span>`).join("")}</span>` : ""; };
const byline = (a) =>
  `<p class="by"><span class="seal" aria-hidden="true">${esc(SEAL)}</span><span>Lawthal Analysis Desk${PUBLISHER ? `<br>Published by ${esc(PUBLISHER)}` : ""}<br><time datetime="${esc(a.eventDate)}">${esc(a.dateLabel)} · ${longDate(a.eventDate)}</time></span></p>`;

const ICON = {
  save: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-6-4.5L6 21z" fill="currentColor"/></svg>`,
  prev: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>`,
  next: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>`,
  pause: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14" stroke="currentColor" stroke-width="2"/></svg>`,
  play: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z" fill="currentColor"/></svg>`,
};

// Details panel for one piece (two panels alternate during a change).
function details(a, sec, href, n) {
  const [l1, l2] = lines(shortOf(a));
  return `<div class="det" data-i="${n}">
  <p class="det-place"><span>${esc(place(a, sec))}${a.audience === "global" ? " · Global" : ""}</span></p>
  ${topicChips(a, "det-topics")}
  <p class="det-title${Math.max(l1.length, l2.length) > 13 ? " long" : ""}" aria-hidden="true"><span>${esc(l1)}</span><span>${esc(l2)}</span></p>
  <h2 class="det-head"><a href="${href(a)}">${esc(a.title)}</a></h2>
  <div class="det-cta">
    <button class="tc-save" type="button" data-save="${esc(a.slug)}" aria-pressed="false" aria-label="Save this piece">${ICON.save}</button>
    <a class="tc-pill" href="${href(a)}">Read the analysis</a>
  </div>
</div>`;
}

// One timed-cards view. `label` names it for screen readers ("Today's analysis", "Gujarat Courts").
export function renderTimed(list, ctx) {
  const { secOf, href, media, label, kicker = "" } = ctx;
  if (!list.length) return `<section class="tc tc-empty"><div class="tc-shade"></div><div class="det on"><p class="det-place"><span>${esc(kicker || label)}</span></p>
    <p class="det-title"><span>Nothing</span><span>here yet</span></p><p class="det-head">${esc(ctx.empty || "New analysis appears here as it is published.")}</p></div></section>`;
  return `<section class="tc" aria-roledescription="carousel" aria-label="${esc(label)}" data-count="${list.length}">
  <div class="tc-indicator" aria-hidden="true"></div>
  ${ctx.next ? `<p class="tc-next" aria-hidden="true">Next · ${esc(ctx.next)}<i></i></p>` : ""}
  ${list.map((a, i) => `<a class="tc-card" href="${href(a)}" data-i="${i}" tabindex="${i ? 0 : -1}" aria-label="${esc(a.title)}">
    ${pic(a, media)}
    <span class="tc-card-text" aria-hidden="true"><i></i><small>${esc(place(a, secOf(a)))}</small><b>${lines(shortOf(a)).map(esc).join("<br>")}</b></span>
  </a>`).join("")}
  <div class="tc-shade" aria-hidden="true"></div>
  <div class="tc-details" aria-live="off">${list.map((a, i) => details(a, secOf(a), href, i)).join("")}</div>
  <div class="tc-pager">
    <button class="tc-arrow" type="button" data-go="-1" aria-label="Previous piece">${ICON.prev}</button>
    <button class="tc-arrow" type="button" data-go="1" aria-label="Next piece">${ICON.next}</button>
    <button class="tc-arrow tc-play" type="button" aria-label="Pause the slideshow" aria-pressed="false">${ICON.pause}${ICON.play}</button>
    <span class="tc-bar" aria-hidden="true"><span></span></span>
    <span class="tc-num" aria-hidden="true"><span>01</span></span>
    <span class="sr" aria-live="polite" data-status></span>
  </div>
</section>`;
}

// Sections are cards only: a heading and a grid of portrait cards on black, with no full-screen picture.
// The full-screen timed view is the front page's hero alone. `level` is 1 on a section's own page.
export function renderShelf(list, ctx) {
  const { secOf, href, media, label, all, level = 2, empty = "", follow = "", about = "", kicker = "" } = ctx;
  const h = `h${level}`;
  return `<section class="shelf${level === 1 ? " shelf-page" : ""}" aria-label="${esc(label)}">
  <header class="shelf-head">${kicker ? `<p class="shelf-kicker">${esc(kicker)}</p>` : ""}<${h}>${esc(label)}</${h}>${follow ? followBtn(follow, label) : ""}${all ? `<a href="${esc(all)}" aria-label="All ${esc(label)}">See all</a>` : ""}</header>
  ${about ? `<p class="shelf-about">${esc(about)}</p>` : ""}
  ${list.length ? `<div class="row">${list.map((a) => renderCard(a, secOf(a), href, media)).join("")}</div>` : `<p class="shelf-empty">${esc(empty)}</p>`}
</section>`;
}

// A plain card, for the section shelves and the "more" row on story pages.
export const followBtn = (id, label) => `<button class="follow" type="button" data-follow="${esc(id)}" aria-pressed="false" aria-label="Follow ${esc(label)} on My Desk"><span class="f-off">+ Follow</span><span class="f-on">Following</span></button>`;

export function renderCard(a, sec, href, media) {
  // A card: one link over the whole card (named by the headline), with the save ribbon and "Read the analysis" on top of it.
  return `<div class="tile" data-slug="${esc(a.slug)}">
  <span class="tile-pic">${pic(a, media, "", true)}${topicChips(a, "tile-topics")}<span class="tc-card-text"><i></i><small>${esc(place(a, sec))}</small><b>${lines(shortOf(a)).map(esc).join("<br>")}</b></span></span>
  <span class="tile-head">${esc(a.title)}</span>
  <span class="tile-meta">${esc(a.dateLabel)} · ${shortDate(a.eventDate)}${a.series ? ` · Part ${a.series.part} of ${a.series.total}` : ""}</span>
  <a class="tile-link" href="${href(a)}"><span class="sr">${esc(a.title)}</span></a>
  <span class="tile-acts"><button class="tc-save" type="button" data-save="${esc(a.slug)}" aria-pressed="false" aria-label="Save this piece">${ICON.save}</button><a class="tc-pill" href="${href(a)}" tabindex="-1" aria-hidden="true">Read the analysis</a></span>
</div>`;
}

export function renderArticle(a, sec, ctx) {
  const { href, media, seriesParts = [], related = [], secOf, basedOn } = ctx;
  const [l1, l2] = lines(shortOf(a));
  const facts = [["Court or authority", a.court], ["Bench", a.bench], ["Case or instrument", a.citation],
    [a.dateLabel, longDate(a.eventDate)], ["Published", longDate(a.published)], ["Revised", a.revised ? longDate(a.revised) + ", to our evidence standard" : ""]].filter(([, v]) => v);
  const series = a.series ? `<nav class="series" aria-label="Parts of this analysis">
    <span>This analysis is in ${a.series.total} parts</span>
    ${seriesParts.map((p) => p.slug === a.slug ? `<b>Part ${p.series.part}</b>` : `<a href="${href(p)}">Part ${p.series.part}</a>`).join("")}
  </nav>` : "";
  const quiz = a.quiz?.length ? `<section class="quiz" data-m="full exam" data-quiz="${esc(a.slug)}" aria-labelledby="qz-h">
        <h2 id="qz-h">Test yourself</h2>
        <p class="qz-note">${a.quiz.length} questions drawn only from this piece. Your answers stay in this browser.</p>
        <ol>${a.quiz.map((q, i) => `<li class="qz" data-ans="${Number(q.answer)}" data-i="${i}">
          <p class="qz-q">${esc(q.q)}</p>
          <div class="qz-opts">${q.options.map((o, j) => `<button type="button" data-o="${j}">${esc(o)}</button>`).join("")}</div>
          <p class="qz-why" hidden>${said(a, { text: q.why, evidence: q.evidence || [] })}</p>
          <details class="qz-nojs"><summary>Show answer</summary><p><b>${esc(q.options[q.answer])}.</b> ${said(a, { text: q.why, evidence: q.evidence || [] })}</p></details>
        </li>`).join("")}</ol>
        <p class="qz-score" aria-live="polite"></p>
      </section>` : "";
  const mins = Math.max(1, Math.round(words(a) / 220));
  return `<article class="story" data-mode="full">
  <div class="readbar" aria-hidden="true"><span></span></div>
  <header class="tc tc-story">
    ${pic(a, media, "tc-story-pic")}
    <div class="tc-shade" aria-hidden="true"></div>
    <div class="det on">
      <p class="det-place"><span>${esc(place(a, sec))}${a.audience === "global" ? " · Global" : ""}</span></p>
      ${topicChips(a, "det-topics")}
      <p class="det-title${Math.max(l1.length, l2.length) > 13 ? " long" : ""}" aria-hidden="true"><span>${esc(l1)}</span><span>${esc(l2)}</span></p>
      <h1 class="det-head">${esc(a.title)}</h1>
      <p class="det-dek">${esc(a.dek)}</p>
      <div class="det-cta">
        <button class="tc-save" type="button" data-save="${esc(a.slug)}" aria-pressed="false" aria-label="Save this piece">${ICON.save}</button>
        <a class="tc-pill" href="#read">Read the analysis</a>
      </div>
    </div>
    ${a.image ? `<p class="credit">Representational image. Adobe Stock #${esc(a.image.id)}.</p>` : ""}
  </header>
  <div class="story-grid" id="read">
    <aside class="facts">
      ${byline(a)}
      <dl>${facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
    </aside>
    <div class="body">
      <div class="tools-bar" role="group" aria-label="Reading tools">
        <div class="modes" role="radiogroup" aria-label="Reading mode">
          <button type="button" role="radio" data-mode="full" aria-checked="true">Full analysis</button>
          <button type="button" role="radio" data-mode="brief" aria-checked="false">60-second brief</button>
          <button type="button" role="radio" data-mode="exam" aria-checked="false">Exam view</button>
        </div>
        <div class="acts">
          <button type="button" data-act="brief">Copy brief</button>
          <button type="button" data-act="cite">Copy citation</button>
          <button type="button" data-act="print">Print or PDF</button>
          <button type="button" data-act="share" class="share-btn">Share</button>
          <span class="share" aria-label="Share">
            <a data-share="linkedin" href="#" target="_blank" rel="noopener noreferrer">LinkedIn</a>
            <a data-share="x" href="#" target="_blank" rel="noopener noreferrer">X</a>
            <a data-share="whatsapp" href="#" target="_blank" rel="noopener noreferrer">WhatsApp</a>
            <a data-share="email" href="#">Email</a>
          </span>
        </div>
        <p class="toast" role="status" aria-live="polite"></p>
      </div>
      <p class="readtime">${mins} min read · ${a.takeaways.length} key points${a.quiz?.length ? ` · ${a.quiz.length}-question quiz` : ""}</p>
      <p class="note-an">${esc(a.format || "Analysis")}: this piece explains and interprets a decided judgment, enacted law or issued regulation. It is analysis, not legal advice.${a.sections.some((x) => x.paragraphs.some((p) => typeof p !== "string")) ? " Every statement carries numbered evidence: select a number, or open “Evidence” under a paragraph, to see the source, its byline and its own words." : ""}${basedOn ? ` It builds on our piece <a href="${href(basedOn)}">${esc(basedOn.title)}</a>.` : ""}</p>
      ${series}
      <div class="prose" data-m="full">${a.sections.map((s) => `<h2>${esc(s.heading)}</h2>${s.paragraphs.map((p) => paraHTML(a, p)).join("")}`).join("")}</div>
      <section class="box" data-m="full brief"><h2>Key points</h2><ul>${a.takeaways.map((t) => `<li>${said(a, t)}</li>`).join("")}</ul>${evidenceList(a, a.takeaways)}</section>
      <div class="notes">
        <section data-m="full brief"><h2>For corporates</h2>${paraHTML(a, a.forCorporates)}</section>
        <section data-m="full exam"><h2>For aspirants and law students</h2>${paraHTML(a, a.forStudents)}</section>
      </div>
      ${a.statutes?.length ? `<div data-m="full exam"><h2>Provisions</h2><ul class="plain">${a.statutes.map((s) => `<li>${esc(s)}</li>`).join("")}</ul></div>` : ""}
      ${quiz}
      <h2>Sources</h2>
      <ol class="sources">${a.sources.map((s, i) => `<li id="src-${i + 1}">${s.publisher ? `<b>${esc(s.publisher)}</b>${s.byline ? `, ${esc(s.byline)}` : ""}${s.date ? ` · ${esc(s.date)}` : ""}<br>` : ""}<a href="${esc(s.url)}" rel="noopener nofollow" target="_blank">${esc(s.title)}</a></li>`).join("")}</ol>
      ${GRIEVANCE.wa ? `<p class="report">Something wrong in this piece? <a class="wa-btn" href="${esc(waLink(`Grievance about ${GRIEVANCE.site}/a/${a.slug}.html ("${a.title}")\n\nWhat is wrong:\n\nMy name:\nNationality:\nCity:`))}" target="_blank" rel="noopener noreferrer">Report on WhatsApp</a>${GRIEVANCE.email ? ` or email <a href="mailto:${esc(GRIEVANCE.email)}">${esc(GRIEVANCE.email)}</a>` : ""}. <a href="${ctx.page("grievance")}">Grievance policy</a></p>` : ""}
      ${series}
      <p class="fine">This analysis is for information and education. It is not legal advice and is not a substitute for the official text of the judgment, order or notification. Spotted an error? See our <a href="${ctx.page("corrections")}">corrections policy</a>.</p>
    </div>
  </div>
  ${related.length ? `<section class="more"><h2 class="row-h"><i></i>More from ${esc(sec.label)}</h2><div class="row">${related.map((r) => renderCard(r, secOf(r), href, media)).join("")}</div></section>` : ""}
</article>`;
}

export { esc, longDate, pad2 };
