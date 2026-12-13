# Lawthal: Analysis of Indian law for global trade

Daily **deep analysis** (not news) of decided developments in Gujarat's courts, the Supreme Court and High Courts
of India, GIFT City and its IFSC, and India's Special Economic Zones, for global corporates,
competitive-exam aspirants and law students.

## Who does the work (from 13 December 2026)

- **Research and writing:** Claude, in a daily scheduled Claude session on the publisher's Claude plan, following `NEWSROOM.md`. No paid API calls. `scripts/research.mjs` (the old API pipeline) is kept for reference and for its house style and fact-check rules, but nothing runs it.
- **Build and deploy:** `.github/workflows/publish.yml`, every 15 minutes and on every push.
- **Grievances:** readers use the WhatsApp button (straight to the publisher's phone) or email grievance@lawthal.com, which GoDaddy forwards to the publisher's Gmail. The "Lawthal grievance analyst" scheduled Claude task (every 2 hours) acknowledges each email grievance, analyses it, emails the publisher options with ready letters, carries out the option the publisher replies with (including withdrawing a piece), and applies a precautionary fallback on day 13. No passwords, no paid calls. See `GRIEVANCES.md`. (`scripts/grievance.mjs` is an unused mailbox-based alternative.)

## How it works (the original API pipeline)

```
research.mjs  ->  schedule.mjs  ->  build.mjs  ->  dist/  (static site)
```

The site publishes analysis only, never news, and only of matters already decided or issued (final judgments
and orders, enacted Acts and rules, issued notifications and circulars). Pending, interim and reserved matters
are never analysed. Each piece has a format: Deep dive, Explainer, Trend, Exam brief or Global brief.

0. **Triage**: Claude Haiku 5.5 (cheap) screens each beat's listing pages and flags decided developments that
   could reach the significance bar, erring towards inclusion. If nothing is flagged, Opus is not called.
1. **Research** (`npm run research`): Claude Opus 5.5 reads each flagged development's primary document, the
   provisions it turns on and the earlier law it follows or changes (about six pages a piece), and writes a
   dossier of facts and the analytical points they support (saved in `content/dossiers/`).
2. **Write**: the dossier becomes analysis in parts of at most 500 words (The development, The question,
   The reasoning, What changes, Open questions, What to watch), with a short display title, key points, notes
   for corporates and for students, provisions and sources. Deep analysis usually runs to two or three parts.
3. **Check**: code enforces the word limit and schema; failing drafts go back for a rewrite.
4. **Verify**: an independent pass fact-checks every sentence (and every analytical claim) against the dossier, checks the
   compliance rules (see `COMPLIANCE.md`), copy-edits and picks a licensed image. Anything not
   fully verified and cleared is withheld. There is no human review step. Two further gates apply to
   every piece: it must cite an official or full-text primary source (a `.gov.in`/`.nic.in` court,
   government or regulator site, the e-Gazette, RBI or Indian Kanoon; see `ai.officialDomains`), and it
   must rate at least `minSignificance` (8 of 10; the floor applies to analysis too, and the Opus
   fact-checker re-rates every story rather than trusting the writer's rating). Where the primary document and a news report differ,
   the primary document wins; an unresolved conflict means the story is withheld.
5. **Schedule** (`npm run schedule`): approved stories get one of 12 daily slots (every 2 hours;
   set `postsPerDay` in `site.config.json`). Section targets: Gujarat 3, Supreme Court 3, High Courts 3,
   GIFT City 2, SEZs 1. Accuracy comes before volume. Stories not slotted within 24 hours expire rather than run stale.
   Night slots (22:00–06:00 IST) go only to global-audience stories. An empty queue leaves slots empty:
   nothing is invented to fill them.
6. **Build** (`npm run build`): writes the front end, a static page per story, RSS and sitemap.

`npm run daily` runs all three. `.github/workflows/publish.yml` runs research once a day (20:37 IST) and rebuilds
every 15 minutes on GitHub Actions, deploying to GitHub Pages.

## Quiet days: context pieces

When few new developments clear the bar (weekends, holidays, court vacations, quiet regulators), the
pipeline fills the gap with **context pieces**: explainers, trends, exam briefs and global briefs, built on
decided judgments, enacted law and issued regulations, and linked to the piece they build on. They pass the
same fact-check and compliance gate. `--no-context` turns this off for a run.

## Budget (₹5,000 a month)

`scripts/lib/budget.mjs` logs the real cost of every API call to `content/spend.json` and gives each day
an equal share of what is left of the month (with a 5% safety margin). Research starts on a beat only if
enough of today's share is left to finish the story; when it is spent, the pipeline stops until tomorrow,
and unspent money rolls forward. Settings are under `ai` in `site.config.json`.

How the cost per story is kept down, without weakening the checks:

- **Triage first.** Haiku screens the listings; Opus researches only flagged stories. On a quiet day most
  beats cost a fraction of a rupee.
- **Batch API.** Writing and fact-checking for all beats go out as one batch each, at half price. A run
  takes longer (usually under an hour, at most `batchMaxWaitMinutes`), which does not matter because
  stories wait for a slot anyway. An unfinished batch is cancelled and nothing from it is published.
- **Targeted reading.** With a triage list, Opus reads about `maxFetchesPerStory` (4) pages per story
  instead of browsing.
- **Prompt caching.** The house style, compliance rules and image list are cached between calls.
- **Once a day.** Research runs at 20:37 IST, after the day's judgments are uploaded.
- **Analysis is rationed.** On thin days, at most `analysisSectionsPerDay` (1) beat gets an analysis
  attempt, because every attempt costs an Opus research call.
- Web search costs US$10 per 1,000 searches and is capped (`maxSearchesPerDay`); web fetch is not metered.
- Length: every new piece carries at least 1,000 words of analysis (`minWordsPerArticle`), at most 1,800 in all (`maxWordsPerArticle`). Pieces published before `minWordsFrom` (9 December 2026) keep the old 500-word format. Longer pieces need deeper research (`maxFetchesPerStory` is now 8), so each piece costs more; see below.

These are estimates until the pipeline has run for a few days; `content/spend.json` shows the real figures.
With the 8-out-of-10 floor, expect roughly 3–6 stories on a typical day (estimate); quiet days will have fewer.
Triage passes Opus at most one candidate more than a beat still needs, most significant first. The 12-slot
schedule is a ceiling: slots without a verified story stay empty.
The `sourcePages` URLs follow the patterns of pages read during research; confirm each one loads.

## Renaming the site

The name is not final. To rename, change `name` (masthead, titles, footer, feed, policy pages) and `seal`
(the initials on bylines, up to 3 characters) in `site.config.json`, then rebuild. Nothing else needs editing.

## Setup

```bash
npm install
ant auth login   # or set ANTHROPIC_API_KEY
npm run daily
```

Then complete the publisher details and the checklist in `COMPLIANCE.md`.

## Other commands

- `npm run validate`: check every article (word limits, fields, series completeness).
- `node scripts/review.mjs`: list, show, approve, reject or **take down** a story.
- `node scripts/schedule.mjs --dry-run`: preview slot assignment.

## Layout: the hero and the section cards

**The front page hero** follows the "Timed Cards Opening" reference: the most significant piece fills the
screen (photo, format and section, display title, headline, save and "Read the analysis"); the next pieces
wait as portrait cards; every 7 seconds the next card opens out to fill the screen. Readers can take
control: previous and next arrows, pause and play, clicking a waiting card, the left and right arrow keys,
and swiping on phones. Pointing at a waiting card, the text or the controls holds the timer, so does
keyboard focus, and with reduced motion set it does not run at all. The hero is the only full-screen view.

**The front-page hero follows the Pinterest reference**: the open story's photograph fills the whole screen, with only a soft dark shade behind the title; the cards, arrows, page number and gold progress line sit over it. Story pages work the same way.

**Sections are cards only**, on a plain white page, with no background picture. Below the hero, the home page
scrolls through every section in menu order (Gujarat, Supreme Court, High Courts, GIFT City, SEZs), five
cards each with a "See all" link; a section with no live piece is left out. Each section's own page, the
global edition, saved pieces and search results show all their cards the same way. A story page opens on
its photo, and the analysis follows below.

Code: `src/render.js` (`renderTimed`, `renderShelf`, `renderCard`), `src/app.js` (`startTimed`, `front`),
`src/style.css`.

## Images

`media/library.json` lists licensed Adobe Stock images the pipeline may use; originals are in
`media/originals/`, and graded web versions (1600px, plus 420px square thumbnails) in `media/web/`.

**The image rules.** The site is black, so every image must be a cinematic, low-key photograph of a
subject on a **pure black background** (a gavel, a pen, a GPU, a jet at night), specifically relevant to the
piece: it shows the thing the decision or rule is about, not just a courthouse. When licensing, search for
"<subject> on black background" and mark such images `"black": true` in the library; the fact-checker
prefers them. No identifiable people, currency notes or logos. The library only grows by hand, so add new
subjects as new kinds of piece appear; with a thin library the pipeline will repeat images.

**The grade.** `python3 scripts/tools/grade_images.py media/originals media/web` crushes near-blacks to
pure black, adds a film curve, warms highlights slightly and fades the edges to black. It cannot turn a
bright scene black. An image marked `"flip": true` is mirrored so its subject sits on the right, clear of
the headline. A good subject shot on a busy background can be cut out onto black (the licensed original is
kept in `media/originals/raw/`); see image 212881840.

**Cut-outs.** The timed-cards layout uses full-bleed photos, so cut-outs are not shown at present. The tool
and the `cutout` flags are kept in case a later design uses them. Make cut-outs with
`python3 scripts/tools/cutout.py media/originals media/web <id> ...` (needs `pip install "rembg[cpu]" pillow`),
check each by eye, and mark good ones `"cutout": true` in `media/library.json`. Scenes (skylines, ports,
server rooms) have no single subject and keep their normal crop. When licensing new images, prefer single
objects or people-free subjects on plain backgrounds: they cut out cleanly.

## Settings

`site.config.json`: name, sections and beats, the 500-word limit, schedule (cadence, night window),
publisher and grievance-officer details.

## Sections and reader tools

**Sections (27).** The five court and region sections (and the Global edition) are the research beats. On top of them, `site.config.json` defines:
- **19 topic desks** (`topics`), such as Insolvency & Restructuring, Arbitration & Disputes, Banking, Lending & Fintech, Capital Markets & Funds, Tax, Customs & Trade, Technology, Data & AI, and IFSC Regulation. A piece joins a topic when one of the topic's keywords appears, as a whole word, in its tags, provisions, title, standfirst or court. This is decided in the browser at no AI cost, and a piece may also list `topics` itself.
- **Two audience desks** (`desks`). *Boardroom Brief* is for corporates: each piece's "what it means for business" and its key points, with a copy button. *Exam Desk* is for aspirants and students: the exam angle, the provisions and a quiz link.

The home page shows every non-empty section as a row of cards. `#sections` lists them all, with counts and follow buttons.

**Reader tools.** Everything is stored only in the reader's browser (localStorage). There are no accounts, cookies, analytics or server.
- *Your briefing* (home page): progress through today's pieces, and links into every tool.
- *My Desk* (`#desk`): follow any section, topic or desk. The desk gathers their pieces, unread first, and the header badge counts unread ones. Cards already read are marked "Read".
- *Story pages*:
  - Reading modes: full analysis, 60-second brief, or exam view.
  - Copy brief: a plain-text brief for email or Teams, with key points, business impact, the link and a not-legal-advice line.
  - Copy citation, Print or PDF (print stylesheet), and share links for LinkedIn, X, WhatsApp and email. These are plain links, with no third-party scripts.
  - A reading progress bar, and glossary terms that open their meaning.
  - A 3-question quiz.
- *Explore*: Timeline (`#timeline`), Law index by Act (`#laws`), Courts & regulators (`#courts`), Glossary (`#glossary`, from `glossary` in the config; a term with `when` is only marked in pieces whose provisions mention that text).

**Quizzes.**
- The writer produces 3 questions per piece (`quiz` in the schema). The fact-checker confirms that each marked answer is correct and stated in the piece, and that no question asks how a pending matter will or should be decided.
- `validateArticle` checks the quiz's shape.
- The quizzes are not counted in the 500-word limit.

**Deliberately left out, for compliance:**
- Polls or votes on case outcomes, and prediction games (contempt risk on pending matters).
- Comment threads (moderation and intermediary duties).
- Chatbots giving answers on the law (legal-advice risk and cost).
- Any tracking.

## The Lawthal lens (from 9 December 2026)

Every analysis is at least 1,000 words of holistic analysis, in these sections:
1. The development
2. The reasoning
3. The lineage
4. The trade lens
5. Second-order effects
6. The unasked question
7. The counter-reading
8. The global view
9. What to watch

The writer may merge or omit a lens only where the dossier is silent, keeping at least seven. Research now also gathers:
- the history of the rule;
- the commercial and trade context;
- any sourced foreign comparison.

The fact-checker rejects a piece in any of these cases:
- it is a summary rather than analysis;
- it pads to reach the length;
- it makes an original-angle claim the dossier does not support, or compares foreign law without a source;
- trimming unsupported material leaves it under 1,000 words.

A counter-reading that attacks a judge rather than reasoning fails compliance. An original angle never licenses speculation.

## Evidence and bylines (from 9 December 2026)

Every sentence in a new piece (the sections, key points, "For corporates", "For students" and quiz explanations) is a claim with a kind (fact, analysis, assumption or question) and at least one piece of evidence. Each piece of evidence points to a listed source and carries a short verbatim quote from it.

- Sources are drawn from court records, official publications and media and legal publications worldwide. Each source records its publication, its author's byline (an empty string if none) and its date.
- The text is written in our own words. Where it relies on another writer's reporting or view, it names the publication and the byline in the sentence.
- Quotes are short: at most 30 words each and 150 words per source in a piece (a quote reused counts once). They must appear in the research dossier, so nothing is quoted from memory.
- `validateArticle` rejects any new piece with an unevidenced sentence, a quote that is too long, or a source without a publication or byline field. The fact-checker checks each quote against its source and each claim against its quote.
- On the page, numbered markers follow each sentence and an "Evidence" panel under each paragraph lists the kind of claim, the source with byline and date, and the quote.

### Rewriting earlier pieces

The 12 pieces first published on 5 December 2026 were rewritten to this standard on 8 December 2026 and carry `revised`, which holds them to the 1,000-word and evidence rules whatever their first publication date. Each was checked with `node scripts/check-piece.mjs <file>`, and every quotation was then re-fetched from its source page and checked word for word by a separate checker, which also tested each sentence against its quotes and against the compliance rules. Sentences that failed were corrected or removed.

## Publisher, daily cap and the weekly digest

- `publisher.publisherName` (Parth Joshi) appears on every piece ("Published by") and on the About page. Pieces keep the byline "Lawthal Analysis Desk", because they are researched, written and checked by AI systems.
- `schedule.postsPerDay` is 3. Each section has a target of 1, and sections take turns: the starting section moves on by one each day, and research stops once the day's total is reached, which also saves research cost.
- The weekly Boardroom Brief is built into `dist/digest.xml` (RSS, one issue per week, Monday to Sunday India time) and `dist/digest/latest.html` (an email-ready page). To send it by email, point an email service's "RSS to email" feature at `digest.xml` once the site is on its domain. Collecting subscribers' emails needs that service's sign-up form, consent wording under the Digital Personal Data Protection Act, 2023, and an update to the privacy policy.

## Evidence on screen

Fact sentences carry numbered markers and their quotations appear as clippings. Analysis, question and assumption sentences carry lighter grey markers; quotations that only underpin our analysis sit below a dashed rule in the clipping. Clippings run in one scrolling row under each paragraph. New pieces (not revised ones) must quote at least 5 words per item (`minQuoteWords`), so no bare dates or fragments.

## Extra compliance screens

`prediction` (forecasting how a court or authority will decide), `advice` ("companies should …") and `symbol-image` (a national flag, State Emblem, Ashoka Chakra or currency note in the image) are hard blocks: a piece that trips one is withheld, not published.
