// GIFT City live wire: lists every update published by the official sources, with a link to the
// official document. No AI, no rewriting: titles, types and dates are taken as the source gives them.
//   IFSCA        https://ifsca.gov.in/Home/NewSection  (What's New: every circular, regulation, notification,
//                press release, consultation, FAQ, order, tender, career notice, report…)
//   GIFT City    https://api.giftgujarat.in/api/updates?updateTypes=TENDERS|EVENTS  (GIFT City Ltd's own notices;
//                its "News" list is left out because those are links to newspapers, not official documents)
//   GIFT SEZ     https://api.giftgujarat.in/api/circularlist/ and /api/giftsez/  (Development Commissioner's
//                circulars, instructions and public notices; Approval Committee agendas and minutes)
// Run: node scripts/wire.mjs   → updates content/wire.json; exits 0 whether or not anything changed.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const FILE = path.join(ROOT, "content", "wire.json");
const UA = { "user-agent": "Mozilla/5.0 (compatible; LawthalWire/1.0; +https://lawthal.com)" };
const old = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, "utf8")) : { items: [], sources: {} };

const ent = (s) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const day = (v) => (v ? String(v).slice(0, 10) : "");
const id = (...p) => crypto.createHash("sha1").update(p.join("|")).digest("hex").slice(0, 16);

async function get(url, json) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(45000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return json ? await r.json() : await r.text();
    } catch (e) { if (i === 2) throw e; await new Promise((s) => setTimeout(s, 4000)); }
  }
}

const SOURCES = {
  async ifsca() {
    const s = await get("https://ifsca.gov.in/Home/NewSection");
    const rows = [...s.matchAll(/<span style="display:none;">(\d{8})<\/span>[\s\S]*?data-label="Type">([\s\S]*?)<\/td>[\s\S]*?href="([^"]+)">([\s\S]*?)<\/a>/g)];
    if (rows.length < 100) throw new Error(`only ${rows.length} rows parsed; page layout may have changed`);
    return rows.map(([, d, type, url, title]) => ({ source: "IFSCA", issuer: "International Financial Services Centres Authority",
      type: ent(type) || "Update", title: ent(title), date: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, url: url.replace(/&amp;/g, "&").trim().replace(/ /g, "%20") }));
  },
  async gift() {
    const out = [];
    for (const [t, label] of [["TENDERS", "Tender"], ["EVENTS", "Event"]]) {
      const j = await get(`https://api.giftgujarat.in/api/updates?updateTypes=${t}`, true);
      for (const x of j.data || []) if (x.isActive !== false) out.push({ source: "GIFT City", issuer: "GIFT City (Gujarat International Finance Tec-City Co. Ltd)",
        type: label, title: ent(x.title || ""), ref: x.bid_no || "", date: day(x.date || x.createdAt),
        url: (x.url && /^https:\/\/(api\.|crm\.|www\.)?giftgujarat\.in/.test(x.url)) ? x.url : (x.images?.[0] || "https://www.giftgujarat.in/updates") });
    }
    return out;
  },
  async sez() {
    const out = [];
    const c = await get("https://api.giftgujarat.in/api/circularlist/", true);
    for (const x of c.data || []) if (x.isActive !== false) out.push({ source: "GIFT SEZ", issuer: "Development Commissioner, GIFT-SEZ",
      type: ({ circular: "Circular", instructions: "Instruction", "office-memorandum": "Office memorandum / public notice" })[x.type] || ent(x.type || "Circular"),
      title: ent(x.title || ""), ref: x.orderNo ? `No. ${x.orderNo}` : "", date: day(x.date || x.createdAt), url: x.document?.[0] || "https://www.giftgujarat.in/gift-sez/circulars-instructions" });
    const m = await get("https://api.giftgujarat.in/api/giftsez/", true);
    for (const x of m.data || []) {
      const doc = x.momDocument?.[0] || x.agendaDocument?.[0] || x.document?.[0];
      out.push({ source: "GIFT SEZ", issuer: "Approval Committee, GIFT-SEZ",
        type: x.momDocument?.length ? "Approval Committee minutes" : "Approval Committee agenda",
        title: ent((x.title || "").replace(/^Agenda\s*/i, x.momDocument?.length ? "Minutes of the " : "Agenda for the ")),
        date: day(x.activationDateandTime || x.createdAt), url: doc || "https://www.giftgujarat.in/gift-sez/uac-other-meetings" });
    }
    return out;
  },
};

const now = new Date().toISOString();
const prev = new Map(old.items.map((i) => [i.id, i]));
const sources = {};
let items = [];
for (const [name, fn] of Object.entries(SOURCES)) {
  try {
    const got = (await fn()).filter((i) => i.title && i.url);
    for (const i of got) {
      if (/\s/.test(i.url)) i.url = encodeURI(i.url);
      i.id = id(i.source, i.url, i.title, i.date);
      const p = prev.get(i.id);
      i.firstSeen = p ? (p.firstSeen || "") : (old.items.length ? now : "");   // the first ever run marks nothing as new
      items.push(i);
    }
    sources[name] = { ok: true, count: got.length };
  } catch (e) {
    console.error(`${name}: ${e.message}; keeping the last good list`);
    items.push(...old.items.filter((i) => ({ ifsca: "IFSCA", gift: "GIFT City", sez: "GIFT SEZ" })[name] === i.source));
    sources[name] = { ok: false, count: old.sources?.[name]?.count || 0, error: e.message.slice(0, 200) };
  }
}
const seen = new Set();
items = items.filter((i) => !seen.has(i.id) && seen.add(i.id))
  .sort((a, b) => b.date.localeCompare(a.date) || (b.firstSeen || "").localeCompare(a.firstSeen || "") || a.title.localeCompare(b.title));

const added = items.filter((i) => !prev.has(i.id)).length;
const next = { note: "Every update from the official GIFT City sources. Titles as issued; each links to the official document.", sources, items };
const before = JSON.stringify({ sources: old.sources, items: old.items });
if (JSON.stringify({ sources, items }) !== before) {
  fs.writeFileSync(FILE, JSON.stringify(next, null, 1) + "\n");
  console.log(`wire: ${items.length} items, ${added} new`);
} else console.log(`wire: no change (${items.length} items)`);
