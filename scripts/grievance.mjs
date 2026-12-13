// Grievance desk: the 24-hour acknowledgement and the 15-day decision required of a digital news
// publisher by rule 10 of the IT (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021.
// Runs every 15 minutes on GitHub Actions (.github/workflows/grievance.yml). Makes no AI or paid calls.
//
//   node scripts/grievance.mjs              process the mailbox
//   node scripts/grievance.mjs --dry-run    read, but send nothing, move nothing, change nothing
//
// 1. Acknowledge. Every new message to contact@lawthal.com (except bounces, mailing lists and
//    auto-replies) gets a reference (LGR-YYMMDD-XXXX) and an acknowledgement with the date by which it
//    will be decided, is forwarded to the publisher, and moves to the "Grievances-Open" folder.
// 2. Analyse (not here). The "Lawthal grievance analyst" scheduled Claude task reads the forwarded
//    grievance in the publisher's Gmail, analyses it against the piece, and emails the publisher the
//    options, each with its ready decision letter, copied to contact@lawthal.com.
// 3. Decide. The publisher replies to that email (reply all) with the letter of the chosen option.
//    This desk then sends that option's letter to the complainant from contact@lawthal.com, withdraws the
//    piece if the option says so, confirms to the publisher, and closes the grievance.
// 4. Deadline. A grievance still open on day 13 gets a fallback decision: the piece it names is withdrawn
//    as a precaution, or, if it names none, it is closed and the complainant asked for particulars.
//
// Personal data stays in the mailboxes: nothing about a complainant is written to this public repository.
//
// Environment: MAIL_USER (default contact@lawthal.com), MAIL_PASSWORD; PUBLISHER_EMAILS (comma-separated:
// the addresses the publisher writes from; the first also receives forwards and confirmations).
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import nodemailer from "nodemailer";
import crypto from "node:crypto";
import { CONFIG, loadArticles, saveArticles, textOf } from "./lib/content.mjs";

const DRY = process.argv.includes("--dry-run");
const USER = process.env.MAIL_USER || CONFIG.publisher.grievanceOfficer.email;
const PASS = process.env.MAIL_PASSWORD;
const PUBLISHERS = (process.env.PUBLISHER_EMAILS || "parth.wrrites@gmail.com,hello@septembers.in").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
const NOTIFY = PUBLISHERS[0] || "";
const SITE = CONFIG.siteUrl.replace(/\/$/, "");
const FALLBACK_DAY = 13;           // decide by then whatever happens, two days inside the 15-day limit
const F = { open: "Grievances-Open", closed: "Grievances-Closed", other: "Grievances-Other" };
const log = (...m) => console.log(`[${new Date().toISOString().slice(11, 19)}]`, ...m);

if (!PASS) { log("MAIL_PASSWORD is not set; nothing to do."); process.exit(0); }

// ---------- dates, references ----------
const ist = (d, withTime = true) => new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric",
  ...(withTime ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" } : {}),
}).format(d) + (withTime ? " IST" : "");
const REF_RE = /\bLGR-\d{6}-[0-9A-F]{4}\b/;
function refOf(msg, received) {
  const fromSubject = (msg.subject || "").match(REF_RE)?.[0];
  if (fromSubject) return fromSubject;
  const d = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "2-digit", month: "2-digit", day: "2-digit" })
    .format(received).replace(/-/g, "");
  const h = crypto.createHash("sha1").update(msg.messageId || `${received.toISOString()}${msg.subject}`).digest("hex").slice(0, 4).toUpperCase();
  return `LGR-${d}-${h}`;
}
const deadlineOf = (received) => new Date(received.getTime() + 15 * 864e5);

// Bounces, auto-replies and mailing lists are never treated as grievances (and never answered,
// which would risk a mail loop).
function isAutomatic(msg) {
  const h = msg.headers;
  const from = (msg.from?.value?.[0]?.address || "").toLowerCase();
  const auto = String(h.get("auto-submitted") || "no").toLowerCase();
  const prec = String(h.get("precedence") || "").toLowerCase();
  return !from || from === USER.toLowerCase() || /mailer-daemon|postmaster|no-?reply|bounce/.test(from)
    || auto !== "no" || ["bulk", "list", "junk"].includes(prec) || h.has("list-id") || h.has("list-unsubscribe")
    || h.has("x-autoreply") || h.has("x-autorespond");
}

// ---------- mail transport ----------
async function hostsFor(domain) {
  if (process.env.MAIL_IMAP_HOST) return { imap: process.env.MAIL_IMAP_HOST, smtp: process.env.MAIL_SMTP_HOST || process.env.MAIL_IMAP_HOST };
  const { resolveMx } = await import("node:dns/promises");
  const mx = (await resolveMx(domain).catch(() => [])).map((r) => r.exchange).join(" ");
  // GoDaddy Professional Email (Titan) and GoDaddy's older Workspace Email.
  return /titan/i.test(mx) ? { imap: "imap.titan.email", smtp: "smtp.titan.email" }
    : { imap: "imap.secureserver.net", smtp: "smtpout.secureserver.net" };
}
const hosts = await hostsFor(USER.split("@")[1]);
const imap = new ImapFlow({ host: hosts.imap, port: 993, secure: true, auth: { user: USER, pass: PASS }, logger: false });
const smtp = nodemailer.createTransport({ host: hosts.smtp, port: 465, secure: true, auth: { user: USER, pass: PASS } });
const SIGNATURE = `\n\n${CONFIG.publisher.grievanceOfficer.name}\n${CONFIG.name} (${SITE})\n${USER} · ${CONFIG.publisher.grievanceOfficer.phone}\n\nGrievance policy: ${SITE}/#grievance`;

async function send(to, original, ref, subject, body, copyPublisher = false) {
  const mail = {
    from: `"${CONFIG.name} Grievance Officer" <${USER}>`, to,
    ...(copyPublisher && NOTIFY ? { bcc: NOTIFY } : {}),
    subject: `${subject} [${ref}]`,
    text: body + SIGNATURE,
    headers: { "Auto-Submitted": "auto-replied" },
    ...(original?.messageId ? { inReplyTo: original.messageId, references: [original.messageId] } : {}),
  };
  if (DRY) { log(`(dry run) would send to ${to}: ${mail.subject}\n${body}\n`); return; }
  const info = await smtp.sendMail(mail);
  // Keep a copy in Sent, so the mailbox is the complete record of the grievance.
  try {
    const raw = await new Promise((res, rej) => nodemailer.createTransport({ streamTransport: true, buffer: true })
      .sendMail({ ...mail, messageId: info.messageId }, (e, r) => e ? rej(e) : res(r.message)));
    const sent = (await imap.list()).find((b) => b.specialUse === "\\Sent")?.path || "Sent";
    await imap.append(sent, raw, ["\\Seen"]);
  } catch (e) { log(`could not file a copy in Sent: ${e.message}`); }
}

// ---------- decisions ----------
// The analyst's email carries each option as a block:
//   [[OPTION B | reject]]            or   [[OPTION A | withdraw | <slug>]]
//   <the decision letter to the complainant>
//   [[END B]]
// The publisher's reply quotes the email; the chosen letter is read from the quoted blocks.
const unquote = (t) => String(t || "").split(/\r?\n/).map((l) => l.replace(/^(\s*>)+\s?/, "")).join("\n");
function chosenOption(text) {
  const own = String(text || "").split(/\r?\n/).filter((l) => !/^\s*>/.test(l)).map((l) => l.trim()).filter(Boolean);
  const m = own[0]?.match(/^(?:decision|option)?\s*[:\-]?\s*([A-D])\b[.)]?/i);
  return m ? m[1].toUpperCase() : null;
}
function optionBlock(text, letter) {
  const t = unquote(text);
  const re = new RegExp(`\\[\\[OPTION ${letter}\\s*\\|\\s*([a-z-]+)\\s*(?:\\|\\s*([a-z0-9-]+))?\\s*\\]\\]([\\s\\S]*?)\\[\\[END ${letter}\\]\\]`, "i");
  const m = t.match(re);
  return m ? { action: m[1].toLowerCase(), slug: m[2] || "", letter: m[3].trim() } : null;
}
const fromPublisher = (msg) => {
  const from = (msg.from?.value?.[0]?.address || "").toLowerCase();
  const auth = String(msg.headers.get("authentication-results") || "");
  return PUBLISHERS.includes(from) && !/dkim=fail|spf=fail|dmarc=fail/i.test(auth);
};

const OUTCOME = {
  withdraw: "Decision: grievance upheld; the piece has been withdrawn",
  reject: "Decision: grievance not upheld",
  particulars: "Decision: grievance closed; further particulars needed",
  "not-a-grievance": "Your message",
};
function decisionLetter(ticket, action, body, piece) {
  const further = action === "reject" || action === "withdraw"
    ? `\n\nIf you are not satisfied with this decision, you may take your grievance further under rule 10 of the Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021.`
    : "";
  return `Dear ${ticket.name || "Sir or Madam"},\n\nReference: ${ticket.ref}\nReceived: ${ist(ticket.received)}\n${piece ? `Piece: ${piece.title} (${SITE}/a/${piece.slug}.html)\n` : ""}\n${OUTCOME[action] || "Decision on your grievance"}.\n\n${body.trim()}${further}`;
}
function fallback(ticket, articles) {
  const piece = articles.filter((a) => a.status === "published").find((a) => ticket.messages.some((m) => m.text.includes(`/a/${a.slug}`)));
  return piece
    ? { action: "withdraw", slug: piece.slug, letter: `We were not able to complete our review of your grievance in time, so, as a precaution, we have withdrawn the piece you identified from ${CONFIG.name} while it is reviewed. It will be restored only if the review finds no problem with it.` }
    : { action: "particulars", slug: "", letter: `Your message does not identify a piece published on ${CONFIG.name}, so we cannot assess it. If your grievance concerns our content, please write again with the link to the piece and a description of what is wrong with it, and we will take it up as a new grievance.` };
}

// ---------- main ----------
await imap.connect();
for (const f of Object.values(F)) { try { await imap.mailboxCreate(f); } catch { /* exists */ } }
const articles = loadArticles();
let changed = false;

async function readFolder(path) {
  const out = [];
  const lock = await imap.getMailboxLock(path);
  try {
    for await (const m of imap.fetch("1:*", { uid: true, source: true, internalDate: true }, { uid: false })) {
      const msg = await simpleParser(m.source);
      out.push({ uid: m.uid, received: new Date(m.internalDate || msg.date || Date.now()), msg });
    }
  } catch (e) { if (!/Nothing to fetch|empty/i.test(e.message)) throw e; } finally { lock.release(); }
  return out;
}
async function move(from, uids, to) {
  if (DRY || !uids.length) return;
  const lock = await imap.getMailboxLock(from);
  try { await imap.messageMove(uids, to, { uid: true }); } finally { lock.release(); }
}

// Grievances currently open, grouped by reference.
async function openTickets() {
  const open = (await imap.status(F.open, { messages: true })).messages ? await readFolder(F.open) : [];
  const tickets = new Map();
  for (const o of open) {
    const ref = refOf(o.msg, o.received);
    const t = tickets.get(ref) ?? { ref, uids: [], messages: [], received: o.received, name: "", to: "", first: null };
    t.uids.push(o.uid);
    t.messages.push({ received: o.received, subject: o.msg.subject || "", text: (o.msg.text || "").trim() || "(no text)" });
    if (!t.first || o.received <= t.received) { t.received = o.received; t.first = o.msg; t.name = o.msg.from?.value?.[0]?.name || ""; t.to = o.msg.replyTo?.value?.[0]?.address || o.msg.from?.value?.[0]?.address; }
    tickets.set(ref, t);
  }
  for (const t of tickets.values()) t.messages.sort((a, b) => a.received - b.received);
  return tickets;
}

// Carry out a decision: withdraw the piece if the option says so, send the letter, close the grievance.
async function carryOut(t, opt, how) {
  let piece = opt.slug ? articles.find((a) => a.slug === opt.slug) : null;
  if (opt.action === "withdraw") {
    if (!piece) { log(`${t.ref}: option names no known piece (${opt.slug})`); return false; }
    if (piece.status === "published") {
      piece.status = "rejected";
      piece.takedown = { at: new Date().toISOString(), reason: `Grievance ${t.ref}`, grievance: t.ref };
      changed = true;
      log(`${t.ref}: withdrew ${piece.slug}`);
    }
  }
  await send(t.to, t.first, t.ref, opt.action === "not-a-grievance" ? "Reply to your message" : "Decision on your grievance",
    decisionLetter(t, opt.action, opt.letter, piece));
  if (NOTIFY && !DRY) await smtp.sendMail({ from: USER, to: NOTIFY, subject: `[${CONFIG.name}] ${t.ref} decided: ${opt.action}`,
    text: `${how}\n\nThe decision letter has been sent to the complainant${piece ? `. Piece: ${piece.title} ${SITE}/a/${piece.slug}.html${opt.action === "withdraw" ? " (withdrawn; it leaves the site within 15 minutes)" : ""}` : ""}.\nThe record is in ${USER}, folder ${F.closed}.`,
    headers: { "Auto-Submitted": "auto-generated" } }).catch((e) => log(`confirmation failed: ${e.message}`));
  await move(F.open, t.uids, F.closed);
  log(`${t.ref}: decided (${opt.action}, ${how})`);
  return true;
}

// 1. New mail: grievances, and the publisher's decisions.
const inbox = (await imap.status("INBOX", { messages: true })).messages ? await readFolder("INBOX") : [];
let tickets = await openTickets();
for (const { uid, received, msg } of inbox) {
  // The publisher can test the desk end to end: mail from them whose subject starts with [TEST] is handled
  // exactly like a reader's grievance.
  const isTest = fromPublisher(msg) && /^\s*\[TEST\]/i.test(msg.subject || "");
  if (fromPublisher(msg) && !isTest) {
    const ref = (msg.subject || "").match(REF_RE)?.[0];
    const letter = chosenOption(msg.text);
    const t = ref && tickets.get(ref);
    if (ref && letter && t) {
      const opt = optionBlock(msg.text, letter);
      if (!opt) {
        if (!DRY) await smtp.sendMail({ from: USER, to: NOTIFY, subject: `[${CONFIG.name}] ${ref}: option ${letter} not found`,
          text: `Your reply chose option ${letter}, but the quoted analysis in it has no block for option ${letter}. Reply to the analysis email again, keeping the quoted text, with just the letter of your choice.`, headers: { "Auto-Submitted": "auto-generated" } });
      } else if (await carryOut(t, opt, `Chosen by the publisher: option ${letter}`)) tickets.delete(ref);
    }
    await move("INBOX", [uid], F.other);   // the analysis copy, the decision reply, or other mail from the publisher
    continue;
  }
  if (isAutomatic(msg)) { await move("INBOX", [uid], F.other); log(`filed automatic message ${uid} in ${F.other}`); continue; }
  const ref = refOf(msg, received);
  const to = msg.replyTo?.value?.[0]?.address || msg.from.value[0].address;
  const name = msg.from.value[0].name || "";
  const isAddition = tickets.has(ref);
  const body = isAddition
    ? `Dear ${name || "Sir or Madam"},\n\nWe have received your further message about grievance ${ref} on ${ist(received)}. It has been added to your grievance and will be considered in our decision.`
    : `Dear ${name || "Sir or Madam"},\n\nWe acknowledge receipt of your message, received on ${ist(received)}.\n\nIf it is a grievance about content published on ${CONFIG.name}, it has been registered under reference ${ref}, and you will receive our decision by ${ist(deadlineOf(received), false)}. To add details or evidence, reply to this email and keep the reference in the subject line. It helps us if you include the link to the piece concerned and tell us what is wrong with it.`;
  await send(to, msg, ref, isAddition ? "Further message received" : "Acknowledgement of your grievance", body);
  // Forward to the publisher; the grievance analyst picks it up from there.
  if (NOTIFY && !DRY) await smtp.sendMail({ from: USER, to: NOTIFY, replyTo: USER,
    subject: `[Lawthal grievance ${ref}] ${isAddition ? "further message: " : ""}${msg.subject || "(no subject)"}`,
    text: `Reference: ${ref}\nReceived: ${ist(received)}\nDecision due by: ${ist(deadlineOf(isAddition ? tickets.get(ref).received : received), false)}\nFrom: ${name} <${to}>\nSubject: ${msg.subject || ""}\n\n----- Message -----\n${(msg.text || "").trim() || "(no text)"}${msg.attachments?.length ? `\n\n(${msg.attachments.length} attachment(s): ${msg.attachments.map((a) => a.filename).join(", ")}; see ${USER})` : ""}`,
    headers: { "Auto-Submitted": "auto-generated" } }).catch((e) => log(`forward failed: ${e.message}`));
  await move("INBOX", [uid], F.open);
  if (!isAddition) tickets.set(ref, { ref, uids: [], messages: [], received, name, to, first: msg });
  log(`${isAddition ? "added to" : "acknowledged"} ${ref}`);
}

// 2. Deadline: nothing stays open past day 13.
tickets = DRY ? tickets : await openTickets();
for (const t of tickets.values()) {
  if ((Date.now() - t.received) / 36e5 < FALLBACK_DAY * 24) continue;
  await carryOut(t, fallback(t, articles), "Fallback at the deadline: no decision was chosen by day 13");
}

await imap.logout();
if (changed && !DRY) saveArticles(articles);
log(changed ? "content/articles.json updated (takedowns)" : "no content changes");
