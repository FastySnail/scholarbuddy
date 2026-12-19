// Builds data/colleges.json, the list of every active US college, from the U.S.
// Department of Education's IPEDS "Directory information" (HD) file.
// Run: npm run build-colleges   (GitHub Actions runs it every September; see
// .github/workflows/update-colleges.yml). Needs internet and the `unzip` command.
import { writeFileSync, readFileSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

// Tiny CSV parser that handles quoted fields with commas, quotes and newlines.
export function parseCsv(text) {
  const rows = []; let row = [], f = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(f); f = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(f); rows.push(row); row = []; f = ""; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}

const url = u => { u = String(u || "").trim(); if (!u) return ""; if (!/^https?:\/\//i.test(u)) u = "https://" + u; return u.replace(/^http:/i, "https:"); };
const LEVEL = { 1: "4yr", 2: "cc", 3: "trade" };

// Turns the HD CSV into compact rows: [id, name, city, state, level, control, website, aid page, net price calculator, other names]
export function buildRows(csvText, states) {
  const [head, ...rows] = parseCsv(csvText.replace(/^\uFEFF/, ""));
  const col = Object.fromEntries(head.map((h, i) => [h.trim().toUpperCase(), i]));
  for (const need of ["UNITID", "INSTNM", "CITY", "STABBR", "WEBADDR", "FAIDURL", "NPRICURL", "ICLEVEL", "CONTROL", "CYACTIVE"]) if (!(need in col)) throw new Error("HD file is missing column " + need);
  const get = (r, k) => (r[col[k]] ?? "").trim();
  return rows
    .filter(r => r.length > 1 && get(r, "CYACTIVE") === "1" && states.has(get(r, "STABBR")) && LEVEL[get(r, "ICLEVEL")])
    .map(r => [Number(get(r, "UNITID")), get(r, "INSTNM"), get(r, "CITY"), get(r, "STABBR"), LEVEL[get(r, "ICLEVEL")], Number(get(r, "CONTROL")) || 0,
      url(get(r, "WEBADDR")), url(get(r, "FAIDURL")), url(get(r, "NPRICURL")), "IALIAS" in col ? get(r, "IALIAS").slice(0, 120) : ""])
    .sort((a, b) => a[1].localeCompare(b[1]));
}

function decode(buf) {
  try { return new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch { return new TextDecoder("latin1").decode(buf); }
}

async function download() {
  const now = new Date().getFullYear();
  for (let y = now; y >= now - 4; y--) {
    const res = await fetch(`https://nces.ed.gov/ipeds/datacenter/data/HD${y}.zip`);
    if (!res.ok) { console.log(`HD${y}.zip: ${res.status}`); continue; }
    const dir = mkdtempSync(join(tmpdir(), "ipeds-")), zip = join(dir, "hd.zip");
    writeFileSync(zip, Buffer.from(await res.arrayBuffer()));
    execFileSync("unzip", ["-o", "-q", zip, "-d", dir]);
    const csv = execFileSync("ls", [dir]).toString().split("\n").find(f => /^hd\d{4}\.csv$/i.test(f));
    if (!csv) throw new Error("No hd CSV in HD" + y + ".zip");
    return { year: y, text: decode(readFileSync(join(dir, csv))) };
  }
  throw new Error("Couldn't find an IPEDS HD file for the last 5 years");
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { loadData } = await import("./load-data.mjs");
  const states = new Set(Object.keys(loadData().SB_STATES));
  const { year, text } = await download();
  const rows = buildRows(text, states);
  if (rows.length < 3000) throw new Error(`Only ${rows.length} colleges; something is off, not saving`);
  const out = { source: `IPEDS HD${year}, U.S. Department of Education (nces.ed.gov/ipeds)`, built: new Date().toISOString().slice(0, 10),
    cols: ["id", "name", "city", "state", "level", "control", "web", "aid", "netprice", "alias"], rows };
  writeFileSync(new URL("../data/colleges.json", import.meta.url), JSON.stringify(out));
  console.log(`Saved ${rows.length} colleges from HD${year}`);
}
