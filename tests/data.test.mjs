// Checks every scholarship entry in data/scholarships.js. Run: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadData } from "../scripts/load-data.mjs";
import { readFileSync } from "node:fs";

const window = loadData();
const { SB_DATA, SB_COLLEGES, SB_MAJORS, SB_WHO, SB_STATES, SB_findCollege } = window;

const CATS = ["Federal", "National", "STEM & tech", "State", "College", "Military", "Easy wins", "Local"];
const TAGS = ["noessay", "video", "service", "auto"];
const majors = new Set(SB_MAJORS.map(m => m[0]));
const who = new Set(SB_WHO.map(w => w[0]));
const all = SB_DATA.concat(...SB_COLLEGES.map(c => c.items));

test("data loads", () => {
  assert.match(window.SB_UPDATED, /^\d{4}-\d{2}$/, "SB_UPDATED should look like 2026-12");
  assert.ok(Array.isArray(SB_DATA) && SB_DATA.length > 0);
  assert.ok(Array.isArray(SB_COLLEGES));
});

test("ids are unique and well formed", () => {
  const seen = new Set();
  for (const x of all) {
    assert.match(x.id, /^[a-z0-9-]+$/i, `bad id ${x.id}`);
    assert.ok(!seen.has(x.id), `duplicate id ${x.id}`);
    seen.add(x.id);
  }
});

for (const x of all) {
  test(`entry ${x.id}`, () => {
    for (const k of ["n", "a", "d", "c"]) assert.ok(typeof x[k] === "string" && x[k].trim(), `${x.id}: missing ${k}`);
    assert.ok(CATS.includes(x.c), `${x.id}: unknown category ${x.c}`);
    assert.equal(typeof x.v, "number", `${x.id}: v must be a number`);
    if (x.due) {
      assert.match(x.due, /^\d{2}-\d{2}$/, `${x.id}: due must be MM-DD`);
      const [m, d] = x.due.split("-").map(Number);
      const dt = new Date(2025, m - 1, d);
      assert.ok(dt.getMonth() === m - 1 && dt.getDate() === d, `${x.id}: ${x.due} is not a real date`);
    }
    if (x.u) assert.match(x.u, /^https:\/\//, `${x.id}: link must be https`);
    if (!x.search) assert.ok(Array.isArray(x.lv) && x.lv.length && x.lv.every(l => ["hs", "col", "grad"].includes(l)), `${x.id}: lv must list hs, col and/or grad`);
    if (x.sch) x.sch.forEach(t => assert.ok(["4yr", "cc", "trade"].includes(t), `${x.id}: unknown school type ${t}`));
    if (x.cit) x.cit.forEach(t => assert.ok(["citizen", "pr", "daca", "intl"].includes(t), `${x.id}: unknown citizenship ${t}`));
    if (x.renew !== undefined) assert.equal(x.renew, 1, `${x.id}: renew should be 1 or left out`);
    if (x.st) x.st.forEach(s => assert.ok(SB_STATES[s], `${x.id}: unknown state ${s}`));
    if (x.nst) x.nst.forEach(s => assert.ok(SB_STATES[s], `${x.id}: unknown state ${s} in nst`));
    if (x.mj) x.mj.forEach(m => assert.ok(majors.has(m), `${x.id}: unknown major ${m}`));
    if (x.who) x.who.forEach(w => assert.ok(who.has(w), `${x.id}: unknown group ${w}`));
    if (x.tag) x.tag.forEach(t => assert.ok(TAGS.includes(t), `${x.id}: unknown tag ${t}`));
    if (x.gpa !== undefined) assert.ok(x.gpa > 0 && x.gpa <= 5, `${x.id}: odd gpa`);
    if (x.act !== undefined) assert.ok(x.act >= 1 && x.act <= 36, `${x.id}: odd act`);
  });
}

test("college packs are complete", () => {
  for (const c of SB_COLLEGES) {
    assert.ok(c.name && c.site, "college needs name and site");
    assert.ok(Array.isArray(c.match) && c.match.every(m => m === m.toLowerCase()), `${c.name}: match words must be lowercase`);
    assert.ok((c.skip || []).every(m => m === m.toLowerCase()), `${c.name}: skip words must be lowercase`);
    assert.equal(SB_findCollege(c.name), c, `${c.name}: its own name should find its pack`);
    assert.ok(c.items.every(x => x.c === "College"), `${c.name}: items must use c:"College"`);
  }
});

test("college names find the right pack", () => {
  const cases = {
    "University of Central Missouri": "University of Central Missouri",
    "UCM": "University of Central Missouri",
    "University of Missouri": "University of Missouri (Mizzou)",
    "Mizzou": "University of Missouri (Mizzou)",
    "University of Missouri-Kansas City": null,
    "Missouri State University": "Missouri State University",
    "Southeast Missouri State University": null,
    "Missouri S&T": "Missouri University of Science and Technology",
    "University of Kansas": "University of Kansas",
    "Kansas State University": "Kansas State University",
    "Arkansas State University": null,
    "University of Arkansas": "University of Arkansas",
    "University of Arkansas at Little Rock": null,
    "Ohio State": "The Ohio State University",
    "Harvard": null
  };
  for (const [typed, want] of Object.entries(cases)) assert.equal(SB_findCollege(typed)?.name ?? null, want, typed);
});

test("college list (IPEDS) is sane and lines up with the college packs", () => {
  const list = JSON.parse(readFileSync(new URL("../data/colleges.json", import.meta.url), "utf8"));
  assert.ok(list.rows.length > 3000, "has thousands of colleges");
  assert.deepEqual(list.cols.slice(0, 5), ["id", "name", "city", "state", "level"]);
  for (const r of list.rows) {
    assert.ok(SB_STATES[r[3]], `${r[1]}: unknown state ${r[3]}`);
    for (const u of [r[6], r[7], r[8]]) if (u) assert.match(u, /^https:\/\//, `${r[1]}: link must be https`);
  }
  const byId = new Map(list.rows.map(r => [r[0], r]));
  for (const c of SB_COLLEGES) {
    assert.ok(c.ipeds && byId.has(c.ipeds), `${c.name}: ipeds id ${c.ipeds} not in colleges.json`);
    assert.equal(SB_findCollege("", c.ipeds), c);
    assert.equal(SB_findCollege(byId.get(c.ipeds)[1]), c, `${c.name}: its official name should match its pack`);
  }
  // typing any other college's official name must not pull in the wrong pack
  for (const r of list.rows) {
    const c = SB_findCollege(r[1]);
    if (c) assert.equal(c.ipeds, r[0], `"${r[1]}" wrongly matches the ${c.name} pack. Add a skip word.`);
  }
});
