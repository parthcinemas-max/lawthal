// Gives each approved article a publishing slot on a fixed daily grid: postsPerDay slots,
// evenly spaced from midnight IST (100 a day = one every 14.4 minutes, rounded to the minute).
//
// - Night slots (by default 22:00-06:00 IST) go only to audience "global" stories,
//   for multinational corporates, NRIs and the Indian diaspora.
// - Day slots take "india" stories first, then any global stories left over.
// - Slots are filled only from the approved queue. If the queue runs dry, slots stay empty:
//   nothing is generated, repeated or padded to fill them.
//
//   node scripts/schedule.mjs [--from 2026-12-05T18:00] [--dry-run]
import { CONFIG, loadArticles, saveArticles } from "./lib/content.mjs";

const { postsPerDay, nightStart, nightEnd, timezone, maxQueueAgeHours } = CONFIG.schedule;
const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? undefined : process.argv[i + 1] ?? true; };
const DRY = process.argv.includes("--dry-run");

const minutesOf = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
const istMinutes = (d) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(d).map((x) => [x.type, x.value]));
  return Number(p.hour) * 60 + Number(p.minute);
};
const isNight = (d) => {
  const m = istMinutes(d), s = minutesOf(nightStart), e = minutesOf(nightEnd);
  return s > e ? m >= s || m < e : m >= s && m < e;
};
// ISO string in IST, e.g. 2026-12-05T22:01:00+05:30
const toIst = (d) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00+05:30`;
};

const list = loadArticles();
// Stories that waited too long for a slot are expired, not published late.
for (const a of list) {
  if (a.status === "approved" && !a.publishAt && Date.parse(a.review?.at) < Date.now() - maxQueueAgeHours * 36e5) {
    a.status = "expired";
    console.log(`expired (waited over ${maxQueueAgeHours}h)  ${a.slug}`);
  }
}
// Catch-up pieces (research.mjs --catch-up) fill a gap in coverage, so they go live at once,
// a minute apart and most significant first, instead of waiting for the daily grid.
if (process.argv.includes("--catch-up")) {
  const now = Date.now();
  list.filter((a) => a.status === "approved" && !a.publishAt && a.catchUp)
    .sort((a, b) => (a.series?.id ?? "").localeCompare(b.series?.id ?? "") || (a.series?.part ?? 0) - (b.series?.part ?? 0) || (b.significance || 0) - (a.significance || 0))
    .forEach((a, i) => { a.publishAt = toIst(new Date(now + i * 60000)); a.status = "published"; console.log(`${a.publishAt}  catch-up     ${a.slug}`); });
}
const taken = new Set(list.filter((a) => a.publishAt).map((a) => Date.parse(a.publishAt)));
const queue = list.filter((a) => a.status === "approved" && !a.publishAt)
  .sort((a, b) => (a.series?.id ?? a.slug).localeCompare(b.series?.id ?? b.slug) || (a.series?.part ?? 0) - (b.series?.part ?? 0));
// News goes out before analysis; within each, the more significant first. Series stay in order.
const order = (list) => list.sort((a, b) => (a.kind === "analysis") - (b.kind === "analysis")
  || (a.series?.id === b.series?.id && a.series ? a.series.part - b.series.part : (b.significance || 0) - (a.significance || 0)));
const india = order(queue.filter((a) => a.audience === "india"));
const global = order(queue.filter((a) => a.audience === "global"));

// Slot k of an IST day starts at midnight IST + round(k * 1440 / postsPerDay) minutes.
const IST_OFFSET = 330 * 60000;
const dayStartUtc = (d) => { const local = d.getTime() + IST_OFFSET; return local - (local % 864e5) - IST_OFFSET; };
const slotsOf = (day0) => Array.from({ length: postsPerDay }, (_, k) => new Date(day0 + Math.round(k * 1440 / postsPerDay) * 60000));

const start = arg("from") ? new Date(arg("from") + (String(arg("from")).includes("+") ? "" : "+05:30")) : new Date();
let placed = 0, skippedNight = 0;
for (let day0 = dayStartUtc(start), days = 0; (india.length || global.length) && days < 3; day0 += 864e5, days++) {
  for (const t of slotsOf(day0)) {
    if (t < start || taken.has(t.getTime())) continue;
    if (!india.length && !global.length) break;
    let next;
    if (isNight(t)) { next = global.shift(); if (!next) { skippedNight++; continue; } }
    else next = india.shift() ?? global.shift();
    next.publishAt = toIst(t);
    next.status = "published";
    taken.add(t.getTime());
    placed++;
    console.log(`${next.publishAt}  ${isNight(t) ? "night/global" : "day        "}  ${next.slug}`);
  }
}
console.log(`\nScheduled ${placed} articles. ${india.length + global.length} still unscheduled.` +
  (skippedNight ? ` ${skippedNight} night slots left empty (no approved global stories).` : ""));
if (!DRY) saveArticles(list);
