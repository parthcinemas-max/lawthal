# Lawthal newsroom: the daily Claude session

Research and writing for Lawthal are done by Claude in a scheduled Claude session, on the publisher's Claude
plan. **No paid API calls are made for research or writing.** The GitHub workflow only builds and deploys.

The session runs once a day. It follows the same standard as the old API pipeline (`scripts/research.mjs`):
the house style (`STYLE`) and the fact-check rules (`VERIFY_RULES`) in that file are the rules. Read both
before starting, and `README.md` sections "The Lawthal lens" and "Evidence and bylines".

## GIFT City live wire

content/wire.json lists every official update from IFSCA, GIFT City and GIFT SEZ (refreshed every 10 minutes by .github/workflows/wire.yml; shown at https://lawthal.com/wire.html). Screen it first for GIFT City candidates. Standing instruction from the publisher: GIFT City runs as commentary on EVERY official update, at a bar of 3/10 (schedule.minSignificanceBySection["gift-city"]): every regulation, circular, master circular, framework, notification, FAQ set, informal guidance, enforcement order and press release of substance, and every consultation paper (written as commentary on a proposal: say plainly it is a proposal open for comments until its closing date, set out what it would change, and do not predict the outcome). Small same-day items may be grouped into one piece. Tenders, careers, events and canteen notices are not analysed; they appear on the wire only.

## SEZ commentary (standing instruction from the publisher)

Every SEZ gets many updates a month. The sez section runs as commentary on those updates, at a bar of 3/10 (schedule.minSignificanceBySection.sez): gazette notifications notifying, extending, enlarging, reducing or de-notifying SEZs, changes of developer or co-developer, Board of Approval minutes and decisions, SEZ Rules amendments, Department of Commerce instructions, SEZ-related CBIC/GST notifications, and court rulings. Small same-day items may be grouped into one piece; use format "Commentary" and kind "commentary". Every run screens sezindia.gov.in and the e-Gazette for these.

## The run

0. **Requests first.** Read `content/newsroom-requests.md`. Work through every open request before anything
   else, whatever its date, then mark each one done (slug or reason) in that file and commit it.

1. **Set up.** Clone the repository, run `npm ci`, and read `content/articles.json`, so that nothing already
   covered is repeated. Note today's date in India (IST).

2. **Screen.** Start with the official sources in `sourcePages`: for GIFT City, IFSCA's What's New, circulars,
   regulations and press releases, GIFT City's own updates page (giftgujarat.in/updates) and the e-Gazette;
   for SEZs, sezindia.gov.in, GIFT SEZ and the e-Gazette. Aggregators only help find items; the piece always
   rests on the official document. For each section in `site.config.json` (Gujarat, Supreme Court, High Courts, GIFT City & IFSC,
   SEZs; take them in a different order each day), read the listing pages in `sourcePages` and search the
   web for **decided or issued** developments since the section's latest piece (at most 7 days back; in a
   catch-up run, at most 45 days back):
   final judgments and orders, enacted Acts and rules, issued notifications and circulars. Never pending,
   interim or reserved matters, drafts or consultation papers. Keep only what plausibly rates at least
   `schedule.minSignificance` (6) out of 10 for legal significance and practical impact.

3. **Research.** For every candidate that clears the bar (there is no daily cap: research and writing cost
   nothing extra on the Claude plan, so cover everything significant; `schedule.postsPerDay`, 12, spreads them
   one every 2 hours), most significant first, read the
   primary document itself (court website, Indian Kanoon, e-Gazette, IFSCA, RBI, SEBI, Department of
   Commerce), the provisions it turns on, the earlier law it follows or changes, the commercial context, and
   reputable commentary. Write a dossier to `content/dossiers/<date>-<section>-session.md`: numbered facts,
   each with its **verbatim** quotation (5-30 words), URL, publication, byline as printed (or "no byline") and
   date, then the analytical points under each lens. A development without a readable primary document,
   or that cannot support 1,000 words of real analysis, is dropped.

4. **Write.** Turn each dossier entry into a piece in the `content/articles.json` schema (look at an existing
   piece for the shape): at least 1,000 words of analysis in at least seven Lawthal-lens sections, at most
   1,800 words in all; every sentence a claim with a kind and evidence quoting the dossier exactly; key
   points, "For corporates", "For students", a 3-question quiz with evidence, provisions, tags, sources with
   publisher and byline. Choose `imageId` from `media/library.json` by the image rules in `README.md`.

5. **Fact-check independently.** Give each draft and its dossier to a **separate agent** that has not seen
   the writing, with `VERIFY_RULES` as its brief. It returns the corrected piece, `verified`,
   `complianceOk`, a re-rated `significance` and its list of problems. Fix and re-check, or drop the piece.
   Never mark a piece verified yourself.

6. **Gate and schedule.** Put the checked pieces in a JSON array and run
   `node scripts/newsroom-add.mjs <pieces.json> <dossier.md>`. Only pieces that pass every gate are saved.
   Then run `node scripts/schedule.mjs` and `node scripts/validate.mjs`. In a catch-up run, add `--catch-up`
   to both newsroom-add and schedule, so the backlog goes live at once instead of over several days.

7. **Publish.** Commit `content/` with the message `Newsroom (Claude session): <n> new pieces` and push to
   `main`. The site rebuilds within 15 minutes.

8. **Log.** Always, even if nothing was published: write `content/newsroom-log/<date>-<HHMM>.md` with, per
   section, the window searched, every candidate found (title, date, URL), the rating you gave it, and what
   happened to it (published with slug, or dropped and the exact reason, including gate failures from
   newsroom-add). Commit and push it. This is how the publisher sees why a run published what it did.

Accuracy before volume: a day with no piece is acceptable; a wrong fact is not.

## Court websites: access notes

- **Bombay High Court** (bombayhighcourt.gov.in): its server needs legacy TLS renegotiation, which OpenSSL 3 refuses by default
  ("unsafe legacy renegotiation disabled"). Fetch it with `OPENSSL_CONF=scripts/tools/openssl-legacy.cnf curl -sL ...`
  (certificate verification stays on). Its judgment PDF links (`/bhc/file/download/...?expires=...&signature=...`) are signed
  and expire within days, so never cite them as a source. Cite the same judgment's Indian Kanoon page
  (`https://indiankanoon.org/doc/<id>/`, matched by CNR number), with publisher "Bombay High Court (via Indian Kanoon)",
  after checking that every quotation appears in that text.
- **Indian Kanoon** document pages download with `curl -A "Mozilla/5.0"`; search pages may need a web-fetch tool.
- **Delhi High Court** judgment PDFs (`delhihighcourt.nic.in/app/showFileJudgment/...`) are stable and download with plain curl.

## Grievances

Grievances are handled by `scripts/grievance.mjs` (GitHub Actions) and the "Lawthal grievance analyst"
scheduled task, not in this session.
If a piece has `takedown` set, never republish or rewrite it in this session.
