// Checks that every official scholarship link still works, and that the data
// has been reviewed in the last year. Run: npm run check-links
// Writes a Markdown report to link-report.md and exits 1 if anything needs a look.
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { loadData, allItems } from "./load-data.mjs";

const UA = "Mozilla/5.0 (compatible; ScholarBuddyLinkCheck/1.0; +https://github.com/FastySnail/scholarbuddy)";

// Returns "ok", "broken" (404, 410, dead host...) or "blocked" (the site refuses bots, so we can't tell).
export async function checkUrl(url, timeout = 15000) {
  for (const method of ["HEAD", "GET"]) {
    try {
      const res = await fetch(url, { method, redirect: "follow", headers: { "user-agent": UA }, signal: AbortSignal.timeout(timeout) });
      res.body?.cancel().catch(() => {});
      if (res.ok) return { status: "ok", code: res.status };
      if (method === "HEAD" && res.status !== 404 && res.status !== 410) continue; // some sites don't answer HEAD properly
      if ([401, 403, 429, 999].includes(res.status)) return { status: "blocked", code: res.status };
      return { status: "broken", code: res.status };
    } catch (e) {
      if (method === "HEAD") continue;
      return { status: "broken", code: e.name === "TimeoutError" ? "timeout" : (e.cause?.code || e.message) };
    }
  }
}

export async function checkAll(items, { concurrency = 8, timeout } = {}) {
  const byUrl = new Map();
  for (const x of items) if (x.u) byUrl.set(x.u, (byUrl.get(x.u) || []).concat(x.id));
  const urls = [...byUrl.keys()], results = [];
  let next = 0;
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (next < urls.length) { const u = urls[next++]; results.push({ url: u, ids: byUrl.get(u), ...(await checkUrl(u, timeout)) }); }
  }));
  return results.sort((a, b) => a.url.localeCompare(b.url));
}

export function staleMonths(updated, now = new Date()) {
  const [y, m] = String(updated || "").split("-").map(Number);
  return y ? (now.getFullYear() - y) * 12 + (now.getMonth() + 1 - m) : Infinity;
}

export function report(results, updated, now = new Date()) {
  const broken = results.filter(r => r.status === "broken"), blocked = results.filter(r => r.status === "blocked");
  const age = staleMonths(updated, now), stale = age >= 12;
  const L = [`Checked ${results.length} links on ${now.toISOString().slice(0, 10)}.`, ""];
  if (broken.length) L.push(`### ${broken.length} broken link${broken.length === 1 ? "" : "s"}`, "", "| Scholarship id | Link | Result |", "|---|---|---|", ...broken.map(r => `| ${r.ids.join(", ")} | ${r.url} | ${r.code} |`), "");
  if (stale) L.push("### Deadlines and amounts may be out of date", "", `\`SB_UPDATED\` in \`data/scholarships.js\` says the data was last reviewed ${updated || "never"}. Scholarship details change every year. Check each entry's official page, fix what changed, and set \`SB_UPDATED\` to this month.`, "");
  if (blocked.length) L.push(`<details><summary>${blocked.length} site${blocked.length === 1 ? "" : "s"} refused the checker (probably fine, check by hand if you're unsure)</summary>`, "", ...blocked.map(r => `- ${r.url} (${r.code}): ${r.ids.join(", ")}`), "", "</details>", "");
  if (!broken.length && !stale) L.push("Everything looks good.");
  return { text: L.join("\n"), problems: broken.length + (stale ? 1 : 0) };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const data = loadData();
  const results = await checkAll(allItems(data));
  const { text, problems } = report(results, data.SB_UPDATED);
  writeFileSync("link-report.md", text + "\n");
  console.log(text);
  process.exit(problems ? 1 : 0);
}
