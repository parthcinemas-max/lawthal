// Copies the published feed and its images into the Android app, as the offline snapshot it ships with.
//   node scripts/build.mjs && node scripts/app-assets.mjs
// Images are re-encoded at phone size (1080 px wide, WebP) so the app stays small.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const ASSETS = path.join(ROOT, "app", "app", "src", "main", "assets");
const feed = JSON.parse(fs.readFileSync(path.join(ROOT, "dist", "api", "feed.json"), "utf8"));
fs.mkdirSync(path.join(ASSETS, "img"), { recursive: true });
fs.copyFileSync(path.join(ROOT, "dist", "api", "feed.json"), path.join(ASSETS, "feed.json"));
const ids = [...new Set(feed.articles.map((a) => a.image?.id).filter(Boolean))];
for (const f of fs.readdirSync(path.join(ASSETS, "img"))) if (!ids.includes(f.replace(/\.webp$/, ""))) fs.rmSync(path.join(ASSETS, "img", f));
for (const id of ids) {
  const src = path.join(ROOT, "dist", "media", `${id}.jpg`), out = path.join(ASSETS, "img", `${id}.webp`);
  if (!fs.existsSync(src)) { console.warn(`missing image ${id}`); continue; }
  if (!fs.existsSync(out)) execFileSync("convert", [src, "-resize", "1080x>", "-strip", "-quality", "72", out]);
}
console.log(`App snapshot: ${feed.articles.length} pieces, ${ids.length} images.`);
