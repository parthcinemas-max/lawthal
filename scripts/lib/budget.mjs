// Monthly spending cap. Every API call's cost is computed from its real usage and logged to
// content/spend.json. Each day may spend its fair share of what is left of the month's budget,
// so unspent money rolls forward and the monthly cap holds whatever the per-call costs turn out to be.
import fs from "node:fs";
import path from "node:path";
import { ROOT, CONFIG } from "./content.mjs";

const FILE = path.join(ROOT, "content", "spend.json");
const AI = CONFIG.ai;
const istDate = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

function load() { try { return JSON.parse(fs.readFileSync(FILE, "utf8")); } catch { return {}; } }
function save(l) { fs.writeFileSync(FILE, JSON.stringify(l, null, 2) + "\n"); }

export const budgetUsd = () => AI.budgetInrPerMonth / AI.inrPerUsd;

// Cost in USD of one response's usage on a given model.
// Batch requests (opts.batch) are billed at half price for all tokens.
export function costOf(model, usage, opts = {}) {
  const p = AI.prices[model];
  if (!p) throw new Error(`No price for ${model} in site.config.json ai.prices`);
  const input = (usage.input_tokens || 0) + (usage.cache_creation_input_tokens || 0);
  const long = p.longPromptThreshold && input + (usage.cache_read_input_tokens || 0) > p.longPromptThreshold;
  const inRate = long ? p.longIn : p.in, outRate = long ? p.longOut : p.out;
  const searches = usage.server_tool_use?.web_search_requests || 0;
  const k = opts.batch ? 0.5 : 1;
  return {
    usd: k * ((usage.input_tokens || 0) * inRate / 1e6
      + (usage.cache_creation_input_tokens || 0) * (p.cacheWrite ?? inRate * 1.25) / 1e6
      + (usage.cache_read_input_tokens || 0) * (p.cacheRead ?? inRate * 0.1) / 1e6
      + (usage.output_tokens || 0) * outRate / 1e6)
      + searches * AI.searchUsdPer1000 / 1000,
    searches,
  };
}

export function record(model, usage, stage, opts = {}) {
  const { usd, searches } = costOf(model, usage, opts);
  const l = load(), day = istDate(), month = day.slice(0, 7);
  const m = (l[month] ??= { usd: 0, searches: 0, calls: 0, days: {} });
  const d = (m.days[day] ??= { usd: 0, searches: 0, calls: 0, byStage: {} });
  for (const o of [m, d]) { o.usd += usd; o.searches += searches; o.calls += 1; }
  d.byStage[stage] = (d.byStage[stage] || 0) + usd;
  save(l);
  return usd;
}

// Today's allowance: what is left of the month, divided over the days left (today included).
export function status() {
  const l = load(), day = istDate(), month = day.slice(0, 7);
  const m = l[month] ?? { usd: 0, searches: 0, days: {} };
  const today = m.days[day] ?? { usd: 0, searches: 0 };
  const [y, mo, dd] = day.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const daysLeft = daysInMonth - dd + 1;
  const spentBefore = m.usd - today.usd;
  let allowance = Math.max(0, (budgetUsd() * AI.safetyMargin - spentBefore) / daysLeft);
  // A one-off run (such as a catch-up) may be given its own allowance, still within the monthly cap.
  const runInr = Number(process.env.LAWTHAL_RUN_BUDGET_INR || 0);
  if (runInr > 0) allowance = Math.min(Math.max(allowance, today.usd + runInr / AI.inrPerUsd), Math.max(0, budgetUsd() * AI.safetyMargin - spentBefore));
  return {
    month, monthUsd: m.usd, budgetUsd: budgetUsd(), todayUsd: today.usd, allowanceUsd: allowance,
    remainingTodayUsd: Math.max(0, allowance - today.usd),
    searchesToday: today.searches, searchesLeftToday: Math.max(0, AI.maxSearchesPerDay - today.searches),
  };
}

export const canSpend = (estimateUsd = 0) => status().remainingTodayUsd > estimateUsd;

export function report() {
  const s = status(), r = AI.inrPerUsd;
  return `month ₹${(s.monthUsd * r).toFixed(0)} of ₹${AI.budgetInrPerMonth} · today ₹${(s.todayUsd * r).toFixed(0)} of ₹${(s.allowanceUsd * r).toFixed(0)} · searches today ${s.searchesToday}/${AI.maxSearchesPerDay}`;
}
