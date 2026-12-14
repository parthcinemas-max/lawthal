// Tells IndexNow search engines (Bing, Yandex, Seznam, Naver…) about pages that went live recently.
// Free, no account: the key file is served at /<key>.txt by the build. Run after each deploy.
import fs from "node:fs";
const CONFIG = JSON.parse(fs.readFileSync(new URL("../site.config.json", import.meta.url)));
const site = CONFIG.siteUrl.replace(/\/$/, ""), key = CONFIG.indexNowKey;
if (!key) process.exit(0);
const MIN = CONFIG.schedule?.minEventDate || "";
const now = Date.now(), since = now - 3 * 3600e3;
const arts = JSON.parse(fs.readFileSync(new URL("../content/articles.json", import.meta.url)));
const fresh = arts.filter((a) => a.status === "published" && !a.takedown && (a.eventDate || "") >= MIN && Date.parse(a.publishAt) <= now && Date.parse(a.publishAt) > since);
const all = process.argv.includes("--all");
const urls = [`${site}/`, `${site}/gift-city.html`, `${site}/wire.html`,
  ...(all ? arts.filter((a) => a.status === "published" && (a.eventDate || "") >= MIN && Date.parse(a.publishAt) <= now) : fresh).map((a) => `${site}/a/${a.slug}.html`)];
const r = await fetch("https://api.indexnow.org/indexnow", { method: "POST", headers: { "content-type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: new URL(site).host, key, keyLocation: `${site}/${key}.txt`, urlList: urls }) });
console.log(`IndexNow: ${urls.length} URLs, HTTP ${r.status}`);
