import { loadArticles, validateAll, articleWords } from "./lib/content.mjs";
const list = loadArticles();
const problems = validateAll(list);
for (const a of list) console.log(`${String(articleWords(a)).padStart(4)} words  ${a.section.padEnd(14)} ${a.slug}`);
if (problems.length) { console.error("\nProblems:\n- " + problems.join("\n- ")); process.exit(1); }
console.log(`\nAll ${list.length} articles pass.`);
