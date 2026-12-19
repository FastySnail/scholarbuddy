// Clicks through the whole app in headless Chrome and fails on any page error.
// Needs: npm install (puppeteer-core) and Chrome. Set CHROME_PATH if Chrome isn't at the usual place.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
let server, browser, page, base;
const errors = [];

before(async () => {
  const puppeteer = (await import("puppeteer-core")).default;
  server = http.createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^([/\\])+/, "") || "index.html";
    try { const body = await readFile(join(root, path)); res.writeHead(200, { "content-type": TYPES[extname(path)] || "application/octet-stream" }); res.end(body); }
    catch { res.writeHead(404); res.end(); }
  }).listen(0);
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
  page = await browser.newPage();
  await page.setRequestInterception(true);
  page.on("request", r => r.url().startsWith(base) ? r.continue() : r.abort()); // no network (fonts)
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(base);
});
after(async () => { await browser?.close(); server?.close(); });

const text = () => page.$eval("#app", el => el.innerText);
// Real mouse click; if a toast or an opening dialog is still in the way, click the element directly.
const click = async sel => {
  try { await page.click(sel); } catch (e) { if (!/covered|not clickable/i.test(e.message)) throw e; await page.$eval(sel, el => el.click()); }
  await new Promise(r => setTimeout(r, 50));
};

test("wizard shows problems right under the field", async () => {
  await click("#wiz button[type=submit]");
  assert.match(await page.$eval("#w-state-err", e => e.textContent), /state/);
  assert.equal(await page.evaluate(() => document.activeElement.id), "w-state", "the field with the problem gets focus");
  await page.select("#w-state", "MO");
  assert.equal(await page.$("#w-state-err"), null, "fixing it clears the message right away");
  await page.$eval("#w-grad", e => e.value = "");
  await click("#wiz button[type=submit]");
  assert.match(await page.$eval("#w-grad-err", e => e.textContent), /graduation year/);
  assert.equal(await page.$eval("#w-grad", e => e.getAttribute("aria-invalid")), "true");
});

test("wizard finishes and shows matches", async () => {
  await page.type("#w-name", "Sam");
  await page.$eval("#w-grad", e => e.value = String(new Date().getFullYear() + 1));
  await click("#wiz button[type=submit]");
  await page.type("#w-college", "University of Central Missouri");
  await click('[data-m="cs"]');
  await click("#wiz button[type=submit]");
  await page.type("#w-gpa", "3.6");
  await page.type("#w-act", "27");
  await click("#wiz button[type=submit]");
  assert.equal(new URL(page.url()).hash, "#find");
  assert.match(await text(), /Scholarships for you/);
  assert.ok((await page.$$(".item")).length > 5);
});

test("add all only adds what is shown", async () => {
  await click('[data-cat="Federal"]');
  const shown = await page.$$eval(".stack > .item:not(.missed) [data-act=track]", l => l.length);
  if (shown) await click("#addAll");
  const saved = await page.evaluate(() => new Promise(r => setTimeout(() => r(JSON.parse(localStorage.getItem("scholarbuddy:v1"))), 400)));
  assert.equal(Object.keys(saved.tracked).length, shown);
  await click('[data-cat="Everything"]');
});

test("custom item with a past date doesn't show negative days", async () => {
  await page.goto(base + "#mylist");
  await page.type("#aN", "Old local award");
  await page.$eval("#aD", e => e.value = "2020-01-01");
  await click("#addForm button[type=submit]");
  const t = await text();
  assert.match(t, /Deadline passed/);
  assert.doesNotMatch(t, /-\d+ days? left/);
  await page.goto(base + "#home");
  assert.doesNotMatch(await text(), /Old local award/);
});

test("every tab renders", async () => {
  for (const tab of ["home", "find", "mylist", "money", "todo", "essays"]) {
    await page.goto(base + "#" + tab);
    assert.ok((await text()).length > 50, tab);
  }
});

test("money page totals", async () => {
  await page.goto(base + "#money");
  await page.$eval('[data-money="costs.tuition"]', e => { e.value = "20000"; e.dispatchEvent(new Event("input", { bubbles: true })); });
  assert.match(await page.$eval("#mCost", e => e.textContent), /\$33,200/);
});

test("broken backup is refused, good backup loads", async () => {
  await click("#settingsBtn");
  await page.$eval("#pasteB", e => e.value = "{not json");
  await click("#loadPaste");
  assert.match(await page.$eval("#toast", e => e.textContent), /isn't a ScholarBuddy backup/);
  await page.$eval("#pasteB", e => e.value = JSON.stringify({ tracked: {}, costs: { tuition: 100 }, profile: { name: "Ri", state: "TX", level: "col", grad: "2024" } }));
  await click("#loadPaste");
  assert.match(await text(), /Hey Ri/);
  assert.match(await text(), /\$13,300/); // missing cost fields fall back to defaults instead of NaN
});


test("out-of-state awards are hidden from in-state students", async () => {
  // profile from the backup test above lives in Texas; switch to Missouri at Mizzou
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem("scholarbuddy:v1")); s.profile = { name: "Mo", state: "MO", level: "hs", grad: String(new Date().getFullYear() + 1), college: "University of Missouri", majors: [], who: [] }; localStorage.setItem("scholarbuddy:v1", JSON.stringify(s)); });
  await page.goto(base + "#find"); await page.reload();
  const good = await page.$$eval(".stack > .item h3", l => l.map(e => e.textContent));
  assert.ok(good.includes("Mizzou merit scholarships (Missouri residents)"));
  assert.ok(!good.includes("Mark Twain Nonresident Scholarship"));
});

test("calendar export has one event per upcoming deadline", async () => {
  await page.goto(base + "#find");
  await click("[data-act=track]");
  await page.evaluate(() => { window.__dl = []; URL.createObjectURL = b => { window.__dl.push(b); return "blob:x"; }; });
  await page.goto(base + "#mylist");
  await click("#ics");
  const ics = await page.evaluate(() => window.__dl.at(-1).text());
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /END:VCALENDAR\r\n$/);
  assert.ok((ics.match(/BEGIN:VEVENT/g) || []).length >= 1);
  assert.match(ics, /DTSTART;VALUE=DATE:\d{8}/);
  assert.match(ics, /TRIGGER:-P7D/);
  assert.ok(ics.split("\r\n").every(l => l.length <= 75), "lines are folded");
});

test("installable: manifest, icons and offline worker", async () => {
  const manifest = await page.evaluate(async () => (await fetch("manifest.webmanifest")).json());
  assert.equal(manifest.display, "standalone");
  for (const i of manifest.icons) assert.equal(await page.evaluate(async src => (await fetch(src)).status, i.src), 200, i.src);
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
  assert.equal(scope, base);
  const sw = await page.evaluate(async () => (await fetch("sw.js")).text());
  for (const f of sw.match(/const FILES = \[(.*?)\]/)[1].match(/"[^"]*"/g).map(JSON.parse))
    assert.equal(await page.evaluate(async f => (await fetch(f)).status, f), 200, "sw.js caches a missing file: " + f);
});

test("settings shows install and reminder options", async () => {
  await page.goto(base + "#home");
  await click("#settingsBtn");
  assert.match(await page.$eval("#modalBody", e => e.innerText), /App and reminders/);
  await click("[data-close]");
});

test("turning on reminders saves upcoming deadlines for the worker", async () => {
  await browser.defaultBrowserContext().overridePermissions(base, ["notifications"]);
  await click("#settingsBtn");
  await click("#remOn");
  await new Promise(r => setTimeout(r, 600));
  const saved = await page.evaluate(async () => { const r = await (await caches.open("sb-reminders")).match("reminders.json"); return r && r.json(); });
  assert.ok(saved && Array.isArray(saved.items) && saved.items.length > 0);
  assert.match(saved.items[0].date, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(await page.$eval("#modalBody", e => e.innerText), /Reminders are on/);
  await click("[data-close]");
});

test("share link opens a read-only list somewhere else without notes", async () => {
  await page.goto(base + "#mylist");
  await page.$eval("textarea[data-act=notes]", e => { e.value = "my password is hunter2"; e.dispatchEvent(new Event("input", { bubbles: true })); });
  await click("#share");
  await page.waitForSelector("#shareL");
  const link = await page.$eval("#shareL", e => e.value);
  assert.match(link, /#share=[A-Za-z0-9_-]+$/);
  await click("[data-close]");
  const ctx = await browser.createBrowserContext();
  const other = await ctx.newPage();
  await other.goto(link);
  await other.waitForSelector("#app h1");
  const t = await other.$eval("#app", e => e.innerText);
  assert.match(t, /Mo's scholarship list/);
  assert.doesNotMatch(t, /hunter2/);
  assert.equal(await other.evaluate(() => localStorage.getItem("scholarbuddy:v1")), null, "viewing doesn't save anything");
  await other.goto(base + "#share=broken");
  await other.reload();
  await other.waitForFunction(() => /didn't work/.test(document.querySelector("#app").innerText));
  await ctx.close();
});

test("smarter matching: citizenship, school type, grad school, renewable", async () => {
  const set = profile => page.evaluate(p => { const s = JSON.parse(localStorage.getItem("scholarbuddy:v1")); s.profile = Object.assign({ name: "T", state: "MO", grad: "2020", majors: ["cs"], who: [] }, p); localStorage.setItem("scholarbuddy:v1", JSON.stringify(s)); }, profile);
  const matches = async () => { await page.goto(base + "#find"); await page.reload(); return page.$$eval(".stack > .item h3", l => l.map(e => e.textContent)); };
  await set({ level: "col", cit: "daca", sch: "cc" });
  let m = await matches();
  assert.ok(m.includes("TheDream.US National Scholarship"), "DACA student sees TheDream.US");
  assert.ok(m.includes("Cooke Undergraduate Transfer Scholarship"), "community college student sees the transfer scholarship");
  assert.ok(!m.includes("Federal Pell Grant"), "DACA student doesn't see Pell as a match");
  await set({ level: "col", cit: "citizen", sch: "4yr" });
  m = await matches();
  assert.ok(m.includes("Federal Pell Grant") && !m.includes("TheDream.US National Scholarship"));
  assert.ok(!m.includes("Cooke Undergraduate Transfer Scholarship"));
  await set({ level: "grad", cit: "citizen" });
  m = await matches();
  assert.ok(m.includes("NSF Graduate Research Fellowship") && !m.includes("Federal Pell Grant"));
  assert.match(await page.$eval("#app", e => e.innerText), /Renews yearly|Citizens and green card holders/);
});

test("essay helper points a prompt at the best saved essay", async () => {
  await page.goto(base + "#essays");
  await page.$eval('[data-essay="challenge"]', e => { e.value = Array(40).fill("When my family lost our home I kept going").join(" "); e.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.goto(base + "#mylist");
  await page.waitForSelector("textarea[data-act=prompt]");
  await page.type("textarea[data-act=prompt]", "Describe an obstacle or hardship you have overcome. Maximum 250 words.");
  const fit = await page.$eval("[data-fit]", e => e.innerText);
  assert.match(fit, /Best fit: A challenge you got through/);
  assert.match(fit, /trim \d+ to fit the 250-word limit/);
  await page.$eval("[data-fit] [data-goessay]", e => e.click());
  await page.waitForFunction(() => location.hash === "#essays");
  await new Promise(r => setTimeout(r, 100));
  assert.equal(await page.evaluate(() => document.activeElement.dataset.essay), "challenge");
  assert.match(await page.$eval("#app", e => e.innerText), /Best fit for:/);
});

test("pick any US college from the official list", async () => {
  await page.goto(base + "#home");
  await click("#settingsBtn");
  await click("#editProfile");
  await click("#wiz button[type=submit]");
  await page.$eval("#w-college", e => e.value = "");
  await page.type("#w-college", "harvard");
  await page.waitForSelector("#w-sugg [data-pick]");
  assert.match(await page.$eval("#w-sugg", e => e.innerText), /Harvard University/);
  assert.equal(await page.$eval("#w-college", e => e.getAttribute("aria-expanded")), "true");
  assert.match(await page.$eval("#w-sugg", e => e.innerHTML), /<mark>Harvard<\/mark>/, "typed letters are highlighted");
  await page.keyboard.press("ArrowDown");
  assert.equal(await page.evaluate(() => document.activeElement.id), "w-college", "focus stays in the box");
  assert.equal(await page.$eval("#w-college", e => e.getAttribute("aria-activedescendant")), "sugg-0");
  await page.keyboard.press("Enter");
  assert.equal(await page.$eval("#w-college", e => e.getAttribute("aria-expanded")), "false");
  assert.equal(await page.$eval("#w-college", e => e.value), "Harvard University");
  assert.equal(await page.$eval("#w-site", e => e.value), "harvard.edu");
  assert.equal(await page.$eval("#w-sch", e => e.value), "4yr");
  await click("#wiz button[type=submit]");
  await click("#wiz button[type=submit]");
  await page.goto(base + "#find");
  const links = await page.$$eval(".collegebox a", l => l.map(a => [a.textContent, a.href]));
  assert.ok(links.some(([t, h]) => /financial aid office \(official site\)/.test(t) && /^https:\/\/college\.harvard\.edu/.test(h)), "direct aid link");
  assert.ok(links.some(([t]) => /Net price calculator \(official site\)/.test(t)));
});

test("picking a college with a starter pack uses its id, not a look-alike name", async () => {
  await click("#settingsBtn");
  await click("#editProfile");
  await click("#wiz button[type=submit]");
  await page.$eval("#w-college", e => e.value = "");
  await page.type("#w-college", "north central missouri");
  await page.waitForSelector("#w-sugg [data-pick]");
  await click("#w-sugg [data-pick]");
  await click("#wiz button[type=submit]");
  await click("#wiz button[type=submit]");
  await page.goto(base + "#find");
  assert.doesNotMatch(await page.$eval("#app", e => e.innerText), /Red & Black Scholarship/, "North Central Missouri College doesn't get UCM's pack");
});

test("remove, delete and erase can all be undone", async () => {
  await page.goto(base + "#mylist");
  const before = await page.$$eval("#app .item", l => l.length);
  await click(".item [data-act=untrack]");
  assert.equal(await page.$$eval("#app .item", l => l.length), before - 1);
  await page.click(".toast-item:last-child button");
  await new Promise(r => setTimeout(r, 50));
  assert.equal(await page.$$eval("#app .item", l => l.length), before, "Undo brings it back");
  await click("#settingsBtn");
  await page.$eval("#reset", e => e.click()); // toasts from earlier steps may sit over the button
  await page.$eval("#reset", e => e.click());
  assert.match(await page.$eval("#app", e => e.innerText), /Let's find you/);
  await page.$eval(".toast-item:last-child button", e => e.click());
  await new Promise(r => setTimeout(r, 50));
  assert.match(await page.$eval("#app", e => e.innerText), /Hey /, "Undo restores everything after erasing");
  await new Promise(r => setTimeout(r, 400));
  assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem("scholarbuddy:v1")).profile), "and it's saved again");
});

test("marking a scholarship Won throws confetti and fills in the amount", async () => {
  await page.goto(base + "#mylist");
  await page.select(".item select[data-act=status]", "won");
  assert.ok(await page.$(".confetti i"), "confetti appears");
  assert.match(await page.$eval("#toast", e => e.textContent), /You won!/);
  await new Promise(r => setTimeout(r, 1900));
  assert.equal(await page.$(".confetti"), null, "and cleans itself up");
});

test("settings dialog grows from its button and is labeled", async () => {
  await page.goto(base + "#home");
  await click("#settingsBtn");
  assert.equal(await page.$eval("#modal", e => e.hidden), false);
  assert.equal(await page.$eval("#modalTitle", e => e.textContent), "Settings", "dialog has an accessible name");
  assert.notEqual(await page.$eval("#modal .sheet", e => e.style.transformOrigin), "", "animates from the trigger");
  await page.$eval("[data-close]", e => e.click()); // a toast from the last test may still cover it
  await new Promise(r => setTimeout(r, 400));
  assert.equal(await page.$eval("#modal", e => e.hidden), true);
  assert.equal(await page.evaluate(() => document.activeElement.id), "settingsBtn", "focus goes back to the button");
});

test("no page errors", () => assert.deepEqual(errors, []));
