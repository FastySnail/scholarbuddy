/* ScholarBuddy: everything runs in the browser and saves to localStorage. */
(() => {
"use strict";

// ---------- helpers ----------
const $ = s => document.querySelector(s);
const app = $("#app");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money = n => "$" + Math.round(Number(n) || 0).toLocaleString("en-US");
const num = v => Number(String(v ?? "").replace(/[^\d.]/g, "")) || 0;
const today = () => { const t = new Date(); return new Date(t.getFullYear(), t.getMonth(), t.getDate()); };
const ymd = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const parse = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const daysTo = d => Math.round((d - today()) / 864e5);
const fmt = d => d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const safe = u => /^https:\/\//i.test(u || "") ? u : "";
const google = q => "https://www.google.com/search?q=" + encodeURIComponent(q);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

const MAJORS = window.SB_MAJORS, WHO = window.SB_WHO, STATES = window.SB_STATES;
const STATUS = [["want","Want to apply"],["working","Working on it"],["applied","Applied"],["won","Won!"],["lost","Didn't win"],["skip","Skip it"]];
const LEVELS = [["hs","In high school"],["col","In college"],["grad","In grad school (or applying)"]];
const SCHOOLS = [["","Not sure yet"],["4yr","4-year college or university"],["cc","Community college (2-year)"],["trade","Trade or technical school"]];
const CITIZEN = [["","Rather not say"],["citizen","U.S. citizen"],["pr","Permanent resident (green card)"],["daca","DACA, TPS or undocumented"],["intl","International student (visa)"]];
const INCOME = [["","Not sure"],["lt30","Under $30,000"],["30-60","$30,000 to $60,000"],["60-75","$60,000 to $75,000"],["75-110","$75,000 to $110,000"],["110+","Over $110,000"]];
const CATS = ["Everything","College","State","Federal","National","STEM & tech","Military","Easy wins","Local"];

// SAT to ACT, rough concordance (lowest SAT for each ACT score)
const SAT_ACT = [[1570,36],[1530,35],[1490,34],[1450,33],[1420,32],[1390,31],[1360,30],[1330,29],[1300,28],[1260,27],[1230,26],[1200,25],[1160,24],[1130,23],[1100,22],[1060,21],[1030,20],[990,19],[960,18],[920,17],[880,16]];
const satToAct = s => { for (const [sat, act] of SAT_ACT) if (s >= sat) return act; return s ? 15 : 0; };

// ---------- storage ----------
const KEY = "scholarbuddy:v1";
const blank = () => ({ profile: null, tracked: {}, custom: {}, costs: { tuition: 10000, housing: 6500, food: 4000, books: 1200, other: 1500 }, aid: { college: 0, grants: 0, work: 0 }, tasks: {}, myTasks: [], essays: {}, myEssays: [], hidden: {} });
let S = blank();
// merge saved data over defaults so missing or broken fields never crash the app
function restore(x) {
  const b = blank(), out = Object.assign(b, x);
  for (const k of ["tracked", "custom", "tasks", "essays", "hidden"]) if (!out[k] || typeof out[k] !== "object" || Array.isArray(out[k])) out[k] = {};
  for (const k of ["myTasks", "myEssays"]) if (!Array.isArray(out[k])) out[k] = [];
  out.costs = Object.assign(blank().costs, typeof x.costs === "object" ? x.costs : {});
  out.aid = Object.assign(blank().aid, typeof x.aid === "object" ? x.aid : {});
  if (out.profile && typeof out.profile !== "object") out.profile = null;
  return out;
}
let storageOk = true, storageBroken = false, raw = null;
try { raw = localStorage.getItem(KEY); } catch (e) { storageOk = false; }
if (raw) { try { const x = JSON.parse(raw); if (x && typeof x === "object") S = restore(x); } catch (e) { storageBroken = true; try { localStorage.setItem(KEY + ":unreadable", raw); } catch (e2) {} } }
let saveT;
function save() {
  clearTimeout(saveT);
  saveT = setTimeout(() => { syncReminders(); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast("Couldn't save. Your browser may be in private mode."); } }, 250);
}
function copyText(t) { return navigator.clipboard && window.isSecureContext ? navigator.clipboard.writeText(t) : Promise.reject(new Error("no clipboard")); }
// Toasts stack at the bottom (newest last, at most 3). Pass undo to add an Undo button.
function toast(text, undo) {
  const box = $("#toast"), item = document.createElement("div");
  item.className = "toast-item"; item.textContent = text;
  if (undo) { const b = document.createElement("button"); b.type = "button"; b.textContent = "Undo"; b.onclick = () => { item.remove(); undo(); }; item.append(b); }
  box.append(item);
  while (box.children.length > 3) box.firstElementChild.remove();
  setTimeout(() => { item.classList.add("out"); setTimeout(() => item.remove(), 250); }, undo ? 6000 : 2600);
}
// Runs a change that the student might regret, with an Undo that puts everything back.
function undoable(label, change) {
  const before = JSON.stringify(S);
  change();
  toast(label, () => { S = restore(JSON.parse(before)); save(); if (!location.hash || location.hash === "#") location.hash = "#home"; route(); toast("Undone"); });
}

// ---------- buddy art ----------
const buddy = (mood = "happy") => `<svg class="buddy" viewBox="0 0 320 300" role="img" aria-label="ScholarBuddy mascot">
<ellipse cx="160" cy="282" rx="96" ry="12" fill="var(--line)"/>
<rect x="70" y="210" width="180" height="40" rx="10" fill="#3f8cff"/><rect x="80" y="196" width="160" height="22" rx="8" fill="#13a08f"/><rect x="76" y="182" width="168" height="20" rx="8" fill="#ff6f59"/>
<circle cx="160" cy="128" r="78" fill="#ffcf3f"/>
<circle cx="132" cy="122" r="9" fill="#23213a"/><circle cx="188" cy="122" r="9" fill="#23213a"/><circle cx="135" cy="119" r="3" fill="#fff"/><circle cx="191" cy="119" r="3" fill="#fff"/>
${mood === "wow" ? `<ellipse cx="160" cy="158" rx="12" ry="15" fill="#23213a"/>` : `<path d="M134 152q26 24 52 0" stroke="#23213a" stroke-width="7" fill="none" stroke-linecap="round"/>`}
<circle cx="116" cy="146" r="10" fill="#ff6f59" opacity=".35"/><circle cx="204" cy="146" r="10" fill="#ff6f59" opacity=".35"/>
<path d="M62 62 160 22l98 40-98 40z" fill="#23213a"/><path d="M110 82v30q50 22 100 0V82" fill="#23213a"/>
<path d="M240 70v52" stroke="#23213a" stroke-width="5"/><circle cx="240" cy="128" r="9" fill="#ff6f59"/>
<path d="M232 200l18-44 12 6-14 44z" fill="#8a5cf5"/>
</svg>`;
const mini = `<svg width="46" height="46" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="37" r="23" fill="#ffcf3f"/><circle cx="24" cy="36" r="3.2" fill="#23213a"/><circle cx="40" cy="36" r="3.2" fill="#23213a"/><path d="M25 45q7 6 14 0" stroke="#23213a" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M6 19 32 8l26 11-26 11z" fill="#23213a"/></svg>`;

// ---------- data + matching ----------
function college() {
  const p = S.profile; if (!p || !p.college) return null;
  return window.SB_findCollege(p.college, p.ipeds);
}
function allItems() {
  const pack = college();
  const base = window.SB_DATA.concat(pack ? pack.items : []);
  return base.concat(Object.values(S.custom));
}
function byId(id) { return allItems().find(x => x.id === id); }

// next deadline date for "MM-DD" (custom items may have a full date)
function nextDue(x) {
  if (!x.due) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(x.due)) return parse(x.due);
  const [m, d] = x.due.split("-").map(Number), t = today();
  let dt = new Date(t.getFullYear(), m - 1, d);
  if (dt < t) dt = new Date(t.getFullYear() + 1, m - 1, d);
  return dt;
}
// has a high-school-only deadline already passed for this student's class?
function missed(x) {
  const p = S.profile; if (!p || p.level !== "hs" || !x.due || x.custom) return false;
  if (x.lv && x.lv.includes("col")) return false;
  const g = Number(p.grad); if (!g) return false;
  const dt = nextDue(x), end = new Date(g, 7, 31);
  return dt > end;
}

function match(x) {
  const p = S.profile || {}, why = [], miss = [];
  if (x.custom) return { ok: true, why: [["", "Added by you"]], miss };
  if (x.lv && !x.lv.includes(p.level)) miss.push(x.lv.length === 1 ? { hs: "For high schoolers", col: "For college students", grad: "For grad students" }[x.lv[0]] : p.level === "grad" ? "Not for grad students" : x.lv.includes("hs") ? "For high schoolers" : "For college students");
  if (x.sch && p.sch && !x.sch.includes(p.sch)) miss.push(x.sch.includes("4yr") ? "For 4-year colleges" : "For 2-year and trade schools");
  if (x.cit) {
    const rule = x.cit.includes("daca") ? "For DREAMers" : x.cit.length === 1 && x.cit[0] === "citizen" ? "U.S. citizens only" : "Citizens and green card holders";
    if (!p.cit) why.push(["", rule]);                       // we don't know, so just say what the rule is
    else if (!x.cit.includes(p.cit)) miss.push(rule);
    else if (p.cit === "daca") why.push(["who", "Made for you"]);
  }
  if (x.nst && x.nst.includes(p.state)) miss.push("For out-of-state students");
  if (x.st) { if (x.st.includes(p.state)) why.push(["st", x.st.length > 1 ? "Your state qualifies" : STATES[p.state] || p.state]); else miss.push("Other states only"); }
  if (x.mj) { const hit = x.mj.filter(m => (p.majors || []).includes(m)); if (hit.length) why.push(["mj", "Your major"]); else miss.push("Different majors"); }
  if (x.who) { if (x.who.some(w => (p.who || []).includes(w))) why.push(["who", "Made for you"]); else miss.push("Specific groups only"); }
  const gpa = num(p.gpa), act = num(p.act) || satToAct(num(p.sat));
  if (x.gpa && gpa && gpa < x.gpa) miss.push("Needs a " + x.gpa.toFixed(1) + "+ GPA");
  if (x.act && act && act < x.act) miss.push("Needs a " + x.act + "+ ACT");
  if (x.act && act && act >= x.act) why.push(["st", "Your test score"]);
  if (x.need) { if (p.income === "110+") miss.push("Need-based (income may be too high)"); else why.push(["need", "Based on need"]); }
  if (x.c === "College") why.unshift(["col", "Your college"]);
  if ((x.tag || []).includes("noessay")) why.push(["easy", "No essay"]);
  if ((x.tag || []).includes("auto")) why.push(["easy", "Automatic"]);
  if ((x.tag || []).includes("service")) why.push(["", "Work commitment after"]);
  if (x.renew) why.push(["renew", "Renews yearly"]);
  return { ok: !miss.length, why, miss };
}

// ---------- routing ----------
const TABS = ["home","find","mylist","money","todo","essays"];
let tab = "home";
function route() {
  const h = location.hash.slice(1);
  if (h.startsWith("share=")) { $("#tabs").classList.add("hide"); return renderShared(h.slice(6)); }
  if (!S.profile) { $("#tabs").classList.add("hide"); return renderWelcome(); }
  $("#tabs").classList.remove("hide");
  tab = TABS.includes(h) ? h : "home";
  document.querySelectorAll("#tabs a").forEach(a => { if (a.dataset.tab === tab) { a.setAttribute("aria-current", "page"); a.scrollIntoView({ block: "nearest", inline: "nearest" }); } else a.removeAttribute("aria-current"); });
  ({ home: renderHome, find: renderFind, mylist: renderList, money: renderMoney, todo: renderTodo, essays: renderEssays })[tab]();
}
window.addEventListener("hashchange", () => { route(); window.scrollTo(0, 0); });

// ---------- welcome / profile wizard ----------
let step = 0, draft = null;
function renderWelcome() {
  if (!draft) draft = Object.assign({ name: "", level: "hs", sch: "", cit: "", ipeds: 0, aid: "", npc: "", grad: String(today().getFullYear() + (today().getMonth() >= 7 ? 1 : 0)), state: "", place: "", college: "", site: "", majors: [], gpa: "", act: "", sat: "", income: "", who: [] }, S.profile || {});
  const stepsBar = `<div class="steps">${[0,1,2].map(i => `<i class="${i <= step ? "on" : ""}"></i>`).join("")}</div>`;
  let body = "";
  if (step === 0) body = `
    <h2>First, a little about you</h2>
    <label class="f">Your first name <input type="text" id="w-name" value="${esc(draft.name)}" autocomplete="given-name"></label>
    <div class="grid2">
      <label class="f">Where are you right now?
        <select id="w-level">${LEVELS.map(([k,v]) => `<option value="${k}" ${draft.level===k?"selected":""}>${v}</option>`).join("")}</select></label>
      <label class="f">High school graduation year <input type="number" id="w-grad" value="${esc(draft.grad)}" min="2020" max="2040"></label>
    </div>
    <div class="grid2">
      <label class="f">State you live in
        <select id="w-state"><option value="">Pick one</option>${Object.entries(STATES).map(([k,v]) => `<option value="${k}" ${draft.state===k?"selected":""}>${v}</option>`).join("")}</select></label>
      <label class="f">City or county <input type="text" id="w-place" value="${esc(draft.place)}" placeholder="For local scholarships"></label>
    </div>`;
  if (step === 1) body = `
    <h2>Where are you headed?</h2>
    <div class="f"><label for="w-college">College name</label>
      <input type="text" id="w-college" value="${esc(draft.college)}" placeholder="Start typing, e.g. Central Missouri" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="w-sugg" aria-describedby="w-picked">
      <div id="w-sugg" class="sugg" role="listbox" aria-label="Matching colleges"></div>
      <span id="w-picked" class="small mute">${pickedNote(draft)}</span></div>
    <label class="f">What kind of school?
      <select id="w-sch">${SCHOOLS.map(([k,v]) => `<option value="${k}" ${draft.sch===k?"selected":""}>${v}</option>`).join("")}</select></label>
    <label class="f">College website (optional) <input type="text" id="w-site" value="${esc(draft.site)}" placeholder="e.g. ucmo.edu"></label>
    <p class="mute small">Don't know yet? Leave it blank. You can change it any time.</p>
    <div class="f">What do you want to study? Pick as many as you like.
      <div class="chips" id="w-majors">${MAJORS.map(([k,v]) => `<button type="button" class="chip" data-m="${k}" aria-pressed="${draft.majors.includes(k)}">${v}</button>`).join("")}</div></div>`;
  if (step === 2) body = `
    <h2>Grades and money stuff</h2>
    <p class="mute small">This stays on your device. It only decides which scholarships to show you.</p>
    <div class="grid2">
      <label class="f">GPA (4.0 scale) <input type="number" step="0.01" min="0" max="5" id="w-gpa" value="${esc(draft.gpa)}"></label>
      <label class="f">ACT (best or superscore) <input type="number" min="1" max="36" id="w-act" value="${esc(draft.act)}"></label>
      <label class="f">or SAT <input type="number" min="400" max="1600" id="w-sat" value="${esc(draft.sat)}"></label>
    </div>
    <label class="f">Citizenship <span class="small mute">(some scholarships have rules about this)</span>
      <select id="w-cit">${CITIZEN.map(([k,v]) => `<option value="${k}" ${draft.cit===k?"selected":""}>${v}</option>`).join("")}</select></label>
    <label class="f">Family income per year
      <select id="w-income">${INCOME.map(([k,v]) => `<option value="${k}" ${draft.income===k?"selected":""}>${v}</option>`).join("")}</select></label>
    <div class="f">Anything here that fits you? (optional, it unlocks more scholarships)
      <div class="chips" id="w-who">${WHO.map(([k,v]) => `<button type="button" class="chip" data-w="${k}" aria-pressed="${draft.who.includes(k)}">${v}</button>`).join("")}</div></div>`;

  app.innerHTML = `<div class="welcome">
    <div>${buddy(step === 2 ? "wow" : "happy")}</div>
    <div class="stack">
      ${S.profile ? "" : `<h1>Let's find you <span>free money</span> for college.</h1><p class="mute">Answer a few quick questions and ScholarBuddy will pull up the scholarships you can actually get, then help you keep track of all of them.</p>`}
      <form class="card stack" id="wiz">${stepsBar}${body}
        <div class="row">${step > 0 ? `<button type="button" class="ghost" id="w-back">Back</button>` : ""}
        <button class="btn coral" type="submit">${step < 2 ? "Next" : S.profile ? "Save changes" : "Show my scholarships"}</button>
        ${S.profile ? `<button type="button" class="ghost" id="w-cancel">Cancel</button>` : ""}</div>
      </form>
      ${S.profile || step ? "" : `<p class="mute small">Moving from another device? <button class="linkbtn" id="w-import">Load a backup file</button></p>`}
    </div></div>`;
}
// Problems show right under the field (and the field gets focus), not in a pop-up.
function fieldError(id, msg) {
  const el = $("#" + id); if (!el) return;
  let note = $("#" + id + "-err");
  if (!msg) { el.removeAttribute("aria-invalid"); if (note) note.remove(); return; }
  if (!note) { note = document.createElement("span"); note.id = id + "-err"; note.className = "err"; el.after(note); }
  note.textContent = msg; el.setAttribute("aria-invalid", "true"); el.setAttribute("aria-describedby", note.id);
}
function checkStep0(only) {
  const bad = [];
  if (!only || only === "w-state") { const ok = !!$("#w-state").value; fieldError("w-state", ok ? "" : "Pick your state so we can find state aid."); if (!ok) bad.push("w-state"); }
  if (!only || only === "w-grad") { const ok = /^(19|20)\d\d$/.test($("#w-grad").value.trim()); fieldError("w-grad", ok ? "" : "Type your graduation year, like 2027."); if (!ok) bad.push("w-grad"); }
  if (bad.length && !only) $("#" + bad[0]).focus();
  return !bad.length;
}
function grab() {
  const v = id => { const el = $("#" + id); return el ? el.value.trim() : null; };
  if (step === 0) Object.assign(draft, { name: v("w-name"), level: v("w-level"), grad: v("w-grad"), state: v("w-state"), place: v("w-place") });
  if (step === 1 && v("w-college") !== draft.college) Object.assign(draft, { ipeds: 0, aid: "", npc: "" }); // typed a different name than the one picked
  if (step === 1) Object.assign(draft, { college: v("w-college"), sch: v("w-sch"), site: v("w-site").replace(/^https?:\/\//, "").replace(/\/.*$/, "") });
  if (step === 2) Object.assign(draft, { gpa: v("w-gpa"), act: v("w-act"), sat: v("w-sat"), income: v("w-income"), cit: v("w-cit") });
}
app.addEventListener("submit", e => {
  if (e.target.id === "wiz") {
    e.preventDefault(); grab();
    if (step === 0 && !checkStep0()) return;
    if (step < 2) { step++; renderWelcome(); window.scrollTo(0, 0); return; }
    const first = !S.profile;
    S.profile = draft; draft = null; step = 0; save();
    if (first) seedTasks();
    location.hash = first ? "#find" : "#home"; route();
    toast(first ? "Here's what fits you!" : "Profile updated");
  }
  if (e.target.id === "addForm") { e.preventDefault(); addCustom(); }
  if (e.target.id === "taskForm") { e.preventDefault(); const t = $("#tText").value.trim(), d = $("#tDate").value; if (!t) return; S.myTasks.push({ id: "m" + uid(), t, d }); save(); renderTodo(); }
  if (e.target.id === "essayForm") { e.preventDefault(); const t = $("#eTitle").value.trim(); if (!t) return; S.myEssays.push({ id: "e" + uid(), t }); save(); renderEssays(); }
});

// ---------- college picker (every US college, from IPEDS) ----------
// data/colleges.json is built from the Department of Education's college directory
// (see scripts/build-colleges.mjs). It's about 1 MB, so it only loads once someone
// starts typing a college name. If it can't load, the box works as plain text.
const LEVEL_NAME = { "4yr": "4-year", cc: "2-year", trade: "trade school" };
let collegesP = null;
function loadColleges() {
  return collegesP = collegesP || fetch("data/colleges.json").then(r => r.ok ? r.json() : Promise.reject()).then(d => d.rows.map(r => {
    const o = Object.fromEntries(d.cols.map((c, i) => [c, r[i]]));
    o.key = (o.name + " " + o.alias + " " + o.city).toLowerCase().replace(/[^a-z0-9 ]+/g, " ");
    return o;
  })).catch(() => (collegesP = null, []));
}
function searchColleges(list, q, state) {
  const t = q.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean); if (!t.length) return [];
  const n = q.toLowerCase().trim(), out = [];
  for (const c of list) {
    const words = c.key.split(" ");
    if (!t.every(w => words.some(x => x.startsWith(w)))) continue;
    const name = c.name.toLowerCase();
    out.push([c, (name.startsWith(n) ? 0 : name.includes(n) ? 1 : 2) * 2 + (c.state === state ? 0 : 1), c]);
  }
  return out.sort((a, b) => a[1] - b[1] || a[0].name.length - b[0].name.length).slice(0, 8).map(x => x[0]);
}
function pickedNote(d) { return d.ipeds ? `From the official college list${d.aid ? ", with a direct link to its financial aid page" : ""}.` : ""; }
// Combobox pattern: focus stays in the text box, arrow keys move a highlight through
// the options (aria-activedescendant), Enter picks, Escape closes.
let suggestions = [], active = -1;
// wraps the parts of the name that match what was typed in <mark>
function highlight(name, q) {
  const words = q.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  return name.split(/(\s+)/).map(part => {
    const w = words.find(w => part.toLowerCase().startsWith(w));
    return w ? `<mark>${esc(part.slice(0, w.length))}</mark>${esc(part.slice(w.length))}` : esc(part);
  }).join("");
}
function showSuggestions(q) {
  const box = $("#w-sugg"), input = $("#w-college"); if (!box) return;
  box.innerHTML = suggestions.map((c, i) => `<div role="option" id="sugg-${i}" data-pick="${i}" aria-selected="${i === active}"><b>${highlight(c.name, q)}</b><span class="small mute">${esc(c.city)}, ${esc(c.state)} · ${LEVEL_NAME[c.level] || ""}</span></div>`).join("");
  input.setAttribute("aria-expanded", suggestions.length ? "true" : "false");
  if (active >= 0) { input.setAttribute("aria-activedescendant", "sugg-" + active); $("#sugg-" + active).scrollIntoView({ block: "nearest" }); }
  else input.removeAttribute("aria-activedescendant");
}
async function suggestColleges(input) {
  const list = await loadColleges();
  suggestions = input.value.trim().length >= 2 ? searchColleges(list, input.value, draft && draft.state) : [];
  active = -1; showSuggestions(input.value);
}
function closeSuggestions() { suggestions = []; active = -1; if ($("#w-sugg")) showSuggestions(""); }
function pickCollege(c) {
  const domain = (c.web || "").replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
  Object.assign(draft, { college: c.name, ipeds: c.id, aid: c.aid, npc: c.netprice, site: domain, sch: c.level });
  $("#w-college").value = c.name; $("#w-site").value = domain; $("#w-sch").value = c.level;
  closeSuggestions();
  $("#w-picked").textContent = pickedNote(draft);
}

// ---------- home ----------
function totals() {
  const c = S.costs, cost = num(c.tuition) + num(c.housing) + num(c.food) + num(c.books) + num(c.other);
  const won = Object.entries(S.tracked).filter(([, t]) => t.status === "won").reduce((s, [, t]) => s + num(t.award), 0);
  const other = num(S.aid.college) + num(S.aid.grants) + num(S.aid.work);
  return { cost, won, other, gap: Math.max(0, cost - won - other) };
}
function upcoming(limit) {
  return Object.keys(S.tracked).map(id => [byId(id), S.tracked[id]]).filter(([x, t]) => x && x.due && ["want","working"].includes(t.status))
    .map(([x, t]) => [x, t, nextDue(x)]).filter(([x, , dt]) => !missed(x) && daysTo(dt) >= 0).sort((a, b) => a[2] - b[2]).slice(0, limit);
}
function dlRow(x, dt) {
  const n = daysTo(dt);
  return `<div class="dl"><div class="dday ${n <= 7 ? "hot" : ""}">${n === 0 ? "!" : n}<small>${n === 0 ? "today" : n === 1 ? "day" : "days"}</small></div>
  <div><b>${esc(x.n)}</b><div class="small mute">${fmt(dt)} · ${esc(x.a)}</div></div></div>`;
}
function renderHome() {
  const p = S.profile, T = totals(), tr = Object.values(S.tracked);
  const cnt = s => tr.filter(t => t.status === s).length;
  const matches = allItems().filter(x => !x.custom && !S.hidden[x.id] && match(x).ok && !missed(x)).length;
  const up = upcoming(5);
  const pct = (v, before = 0) => T.cost ? Math.max(0, Math.min(v, T.cost - before) / T.cost * 100) : 0;
  const pWon = pct(T.won), pOther = pct(T.other, T.won);
  const tips = [
    "Local scholarships get way fewer applicants than national ones. Ask your counselor for the list.",
    "Write 3 strong essays once, then tweak them. Most prompts ask the same things.",
    "File the FAFSA as soon as it opens on Oct 1. Some money is first come, first served.",
    "A few more ACT or SAT points can unlock bigger automatic awards. Check your college's chart.",
    "Thank-you notes to donors matter. Some scholarships renew, and donors remember.",
    "Small $500 awards add up fast, and fewer people bother applying for them."
  ];
  app.innerHTML = `
  <h1>Hey${p.name ? " " + esc(p.name) : ""}!</h1>
  <p class="mute" style="margin-top:6px">${p.college ? "Headed to " + esc(p.college) : "College: not picked yet"} · ${esc(STATES[p.state] || "")} · Class of ${esc(p.grad)}</p>
  <div class="hello sec">
    <div class="card meter">
      <div class="meterTop"><div>
        <div class="small" style="font-weight:800">Still left to pay each year</div>
        <div class="big" data-count="${T.gap}" data-from="${T.cost}" data-money>${money(T.gap)}</div>
      </div>${ring(pWon, pOther)}</div>
      <div class="small"><span class="dot" style="background:var(--teal)"></span>${money(T.won)} from scholarships you won · <span class="dot" style="background:var(--sky)"></span>${money(T.other)} from your college and grants · out of ${money(T.cost)}</div>
      <div class="row" style="margin-top:12px"><a class="btn teal" href="#money">Update my costs</a></div>
    </div>
    <div class="tiles">
      <a class="tile t1" href="#find" style="text-decoration:none"><b data-count="${matches}">${matches}</b>matches for you</a>
      <a class="tile t2" href="#mylist" style="text-decoration:none"><b data-count="${tr.length}">${tr.length}</b>on your list</a>
      <a class="tile t3" href="#mylist" style="text-decoration:none"><b data-count="${cnt("applied")}">${cnt("applied")}</b>applied</a>
      <a class="tile t4" href="#mylist" style="text-decoration:none"><b data-count="${cnt("won")}">${cnt("won")}</b>won</a>
    </div>
  </div>
  <div class="sec"><div class="row" style="justify-content:space-between"><h2>Coming up</h2>${up.length ? `<button class="ghost small" id="ics">Add to my calendar</button>` : ""}</div>
    <div class="card">${up.length ? up.map(([x, , dt]) => dlRow(x, dt)).join("") : `<p class="empty">No deadlines yet. Add scholarships from <a href="#find">Find</a> and they'll show up here.</p>`}</div>
  </div>
  <div class="sec tip">${mini}<div><b>Buddy tip</b><p>${tips[today().getDate() % tips.length]}</p></div></div>`;
  animateHome();
}
// Ring meter: how much of a year's cost is covered, teal for scholarships you won and
// blue for college aid and grants. Arcs grow in from zero the first time Home opens.
function ring(pWon, pOther) {
  const C = 2 * Math.PI * 52, total = Math.round(pWon + pOther);
  const arc = (p, start, color) => `<circle cx="60" cy="60" r="52" fill="none" stroke="${color}" stroke-width="14" stroke-linecap="${p > 0 ? "round" : "butt"}" stroke-dasharray="0 ${C}" data-dash="${p / 100 * C} ${C}" stroke-dashoffset="${-start / 100 * C}"/>`;
  return `<svg class="ring" viewBox="0 0 120 120" role="img" aria-label="${total}% of your costs are covered">
    <circle cx="60" cy="60" r="52" fill="none" stroke="var(--card)" stroke-width="14"/>
    <g transform="rotate(-90 60 60)">${arc(pWon, 0, "var(--teal)")}${arc(pOther, pWon, "var(--sky)")}</g>
    <text x="60" y="58" text-anchor="middle" class="ringPct">${total}%</text><text x="60" y="76" text-anchor="middle" class="ringLbl">covered</text></svg>`;
}
// Numbers count up (and the amount left counts down) once per visit; after that they just show.
let homeAnimated = false;
function animateHome() {
  const still = homeAnimated || matchMedia("(prefers-reduced-motion: reduce)").matches;
  homeAnimated = true;
  requestAnimationFrame(() => document.querySelectorAll(".ring [data-dash]").forEach(c => c.setAttribute("stroke-dasharray", c.dataset.dash)));
  if (still) { document.querySelectorAll(".ring circle").forEach(c => c.style.transition = "none"); return; }
  document.querySelectorAll("[data-count]").forEach(el => {
    const to = Number(el.dataset.count), from = Number(el.dataset.from || 0), t0 = performance.now(), ms = 900;
    const show = v => el.textContent = el.hasAttribute("data-money") ? money(v) : Math.round(v);
    const step = now => { const k = Math.min(1, (now - t0) / ms), ease = 1 - Math.pow(1 - k, 3); show(from + (to - from) * ease); if (k < 1) requestAnimationFrame(step); };
    show(from); requestAnimationFrame(step);
  });
}

// ---------- find ----------
let fCat = "Everything", fQ = "", fAll = false;
function itemCard(x, mode) {
  const m = match(x), t = S.tracked[x.id], dt = nextDue(x), n = dt ? daysTo(dt) : null, ms = missed(x), u = safe(x.u);
  const due = x.due ? (ms ? "Missed for your class this year" : n < 0 ? `Deadline passed ${fmt(dt)}` : n === 0 ? `Due today, ${fmt(dt)}` : `Due ${fmt(dt)}${n <= 30 ? ` · ${n} day${n === 1 ? "" : "s"} left` : ""}`) : (x.dn ? "No fixed date" : "");
  const search = x.search ? google(x.search.replace("{place}", (S.profile.place || "") + " " + (STATES[S.profile.state] || "")).replace("{college}", S.profile.college || "")) : google(x.n + " " + (x.o || "") + " scholarship");
  return `<article class="item ${ms ? "missed" : ""}" data-id="${esc(x.id)}">
    <div class="ihead"><div><h3>${esc(x.n)}</h3><div class="small mute">${esc(x.o || "")}</div></div><div class="amt">${esc(x.a)}</div></div>
    <div class="due ${n !== null && n >= 0 && n <= 14 && !ms ? "soon" : ""}">${esc(due)}</div>
    <div class="tags">${m.why.map(([k, l]) => `<span class="tag ${k}">${esc(l)}</span>`).join("")}${m.miss.map(l => `<span class="tag">${esc(l)}</span>`).join("")}</div>
    <div class="more">
      <p>${esc(x.d)}</p>
      ${x.h ? `<p><b>How to apply:</b> ${esc(x.h)}</p>` : ""}
      ${x.dn ? `<p class="small mute"><b>Deadline:</b> ${esc(x.dn)}</p>` : ""}
      <p class="row small">${u ? `<a href="${esc(u)}" target="_blank" rel="noopener">Official page</a>` : ""}<a href="${esc(search)}" target="_blank" rel="noopener">Search for it</a></p>
    </div>
    ${mode === "list" ? listControls(x, t) : `<div class="row"><button class="linkbtn" data-act="more">Details</button>
      ${t ? `<button class="ghost small tracked" data-act="untrack">On your list ✓</button>` : `<button class="btn sun small" data-act="track">+ Add to my list</button>`}</div>`}
  </article>`;
}
function collegeLinks() {
  const p = S.profile; if (!p.college) return `<div class="card"><p>Add your college in Settings and ScholarBuddy will build links to its scholarships and aid pages.</p></div>`;
  const maj = (p.majors || []).filter(m => m !== "undecided").map(m => (MAJORS.find(x => x[0] === m) || [])[1]).filter(Boolean)[0] || "";
  const L = [
    safe(p.aid) ? [p.college + " financial aid office (official site)", p.aid] : null,
    safe(p.npc) ? ["Net price calculator (official site)", p.npc] : null,
    ["All scholarships at " + p.college, google(p.college + " scholarships incoming freshmen")],
    p.site ? ["Scholarship pages on " + p.site, google("site:" + p.site + " scholarships")] : null,
    ["Automatic merit awards (GPA and test score charts)", google(p.college + " automatic merit scholarship GPA ACT chart")],
    maj ? [maj + " department scholarships", google(p.college + " " + maj + " department scholarships")] : null,
    safe(p.npc) ? null : ["Net price calculator (what you'd really pay)", google(p.college + " net price calculator")],
    ["Financial aid office and deadlines", google(p.college + " financial aid priority deadline FAFSA")],
    p.place ? ["Local scholarships near " + p.place, google("scholarships " + p.place + " " + (STATES[p.state] || "") + " high school seniors")] : null,
    ["All " + (STATES[p.state] || "state") + " grant programs", google((STATES[p.state] || "") + " state grant scholarship program college students")]
  ].filter(Boolean);
  return `<details class="card collegebox"><summary><span>Dig up more at ${esc(p.college)}</span><span aria-hidden="true">+</span></summary><div class="stack"><p class="small mute">${college() ? "We have a starter pack for your college, and it's mixed into the list below. These searches dig up the rest." : "We don't have a starter pack for your college yet, so these searches pull up its scholarships. Found good ones? Add them with \"Add your own\" in My list."}</p>
  ${L.map(([t, u]) => `<a class="ghost" style="text-decoration:none;display:flex;justify-content:space-between;gap:10px;align-items:center" href="${esc(u)}" target="_blank" rel="noopener"><span>${esc(t)}</span><span aria-hidden="true">↗</span></a>`).join("")}</div></details>`;
}
function findList() {
  const q = fQ.toLowerCase();
  return allItems().filter(x => !x.custom && !S.hidden[x.id] && (fCat === "Everything" || x.c === fCat) && (!q || [x.n, x.o, x.d, x.a].join(" ").toLowerCase().includes(q)));
}
function renderFind() {
  const list = findList();
  const good = list.filter(x => match(x).ok), rest = list.filter(x => !match(x).ok);
  const sortFn = (a, b) => (missed(a) - missed(b)) || ((nextDue(a) || 9e15) - (nextDue(b) || 9e15));
  good.sort(sortFn); rest.sort(sortFn);
  const notTracked = good.filter(x => !S.tracked[x.id] && !missed(x));
  app.innerHTML = `
  <h1>Scholarships for you</h1>
  <p class="mute" style="margin-top:6px">Matched to your state, college, major, grades and background. Tap <b>Add to my list</b> on the ones you'll go for.</p>
  <div class="sec">${collegeLinks()}</div>
  <div class="sec">
    <div class="row"><input type="search" id="fq" placeholder="Search scholarships" value="${esc(fQ)}" style="flex:1 1 220px">
    ${notTracked.length ? `<button class="btn sun" id="addAll">Add all ${notTracked.length} ${fCat === "Everything" && !fQ ? "" : "shown "}match${notTracked.length === 1 ? "" : "es"}</button>` : ""}</div>
    <div class="chips scrollx" style="margin-top:12px">${CATS.map(c => `<button class="chip" data-cat="${esc(c)}" aria-pressed="${c === fCat}">${esc(c)}</button>`).join("")}</div>
    <p class="count">${good.length - good.filter(missed).length} you can apply for${good.filter(missed).length ? ` · ${good.filter(missed).length} already closed for your class (at the bottom)` : ""}</p>
    <div class="stack">${good.map(x => itemCard(x)).join("") || `<p class="empty">Nothing here. Try another category.</p>`}</div>
    ${rest.length ? `<div class="groupT"><h3>Probably not for you</h3><span>${rest.length}</span></div>
      ${fAll ? `<div class="stack">${rest.map(x => itemCard(x)).join("")}</div>` : `<button class="ghost" id="showAll">Show them anyway</button>`}` : ""}
  </div>`;
}

// ---------- my list ----------
let lFilter = "all";
function listControls(x, t) {
  t = t || {};
  return `<div class="ctrl">
    <select class="status s-${esc(t.status || "want")}" data-act="status" aria-label="Status">${STATUS.map(([k, v]) => `<option value="${k}" ${t.status === k ? "selected" : ""}>${v}</option>`).join("")}</select>
    ${t.status === "won" ? `<input type="text" inputmode="numeric" data-act="award" placeholder="$ per year" value="${esc(t.award || "")}" aria-label="Amount won per year">` : ""}
    <button class="linkbtn" data-act="more">Details</button>
    <button class="linkbtn" data-act="untrack">Remove</button>
  </div>
  <textarea data-act="prompt" placeholder="Paste the essay prompt here and we'll find your best saved essay for it" aria-label="Essay prompt" style="min-height:60px">${esc(t.prompt || "")}</textarea>
  <div data-fit>${fitHtml(t.prompt)}</div>
  <textarea data-act="notes" placeholder="Notes: login, who's writing your letter…" aria-label="Notes" style="min-height:70px">${esc(t.notes || "")}</textarea>`;
}
function renderList() {
  const ids = Object.keys(S.tracked).filter(id => byId(id));
  const cnt = k => ids.filter(id => S.tracked[id].status === k).length;
  let list = ids.filter(id => lFilter === "all" || S.tracked[id].status === lFilter).map(byId);
  list.sort((a, b) => ((nextDue(a) || 9e15) - (nextDue(b) || 9e15)));
  app.innerHTML = `
  <h1>My list</h1>
  <p class="mute" style="margin-top:6px">Everything you're going after. Update the status as you go, and when you win one, type the amount to update your Money page.</p>
  ${ids.length ? `<div class="row" style="margin-top:12px"><button class="ghost small" id="ics">Add deadlines to my calendar</button><button class="ghost small" id="share">Share my list</button></div>` : ""}
  <div class="chips scrollx sec" style="margin-top:18px">
    <button class="chip" data-lf="all" aria-pressed="${lFilter === "all"}">All ${ids.length}</button>
    ${STATUS.map(([k, v]) => `<button class="chip" data-lf="${k}" aria-pressed="${lFilter === k}">${v} ${cnt(k)}</button>`).join("")}
  </div>
  <div class="stack" style="margin-top:16px">${list.map(x => itemCard(x, "list")).join("") || `<div class="card empty">Nothing here yet. Head to <a href="#find">Find</a> and add some.</div>`}</div>
  <div class="sec"><h2>Add your own</h2>
  <form class="card stack" id="addForm">
    <p class="mute small">Found one from your counselor, a local club, or your college? Add it here.</p>
    <div class="grid2"><label class="f">Name <input type="text" id="aN" required></label><label class="f">Who gives it <input type="text" id="aO"></label></div>
    <div class="grid2"><label class="f">Amount <input type="text" id="aA" placeholder="$1,000"></label><label class="f">Deadline <input type="date" id="aD"></label></div>
    <label class="f">Link <input type="url" id="aU" placeholder="https://"></label>
    <label class="f">What do they want? <textarea id="aW" style="min-height:70px"></textarea></label>
    <div><button class="btn coral" type="submit">Add it</button></div>
  </form></div>`;
}
function addCustom() {
  const n = $("#aN").value.trim(); if (!n) return;
  const id = "c" + uid();
  S.custom[id] = { id, custom: true, n, o: $("#aO").value.trim(), a: $("#aA").value.trim() || "Varies", v: num($("#aA").value), due: $("#aD").value, dn: "", u: $("#aU").value.trim(), d: $("#aW").value.trim() || "Added by you.", h: "", c: "Local" };
  S.tracked[id] = { status: "want", added: ymd(today()) };
  save(); renderList(); toast("Added to your list");
}

// ---------- read-only share link ----------
// The whole list rides in the link itself (after the #), compressed, so nothing is
// uploaded anywhere. Notes, grades, money and essays are never included.
const b64url = bytes => btoa(Array.from(bytes, b => String.fromCharCode(b)).join("")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
async function squeeze(text, way) {
  const stream = new Blob([text]).stream().pipeThrough(way === "in" ? new CompressionStream("deflate-raw") : new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
function shareData() {
  const p = S.profile, i = [], x = [];
  for (const [id, t] of Object.entries(S.tracked)) {
    if (t.status === "skip") continue;
    const c = S.custom[id];
    if (c) x.push([c.n, c.a, c.due, safe(c.u), t.status, t.award || ""]);
    else if (byId(id)) i.push([id, t.status, t.award || ""]);
  }
  return { v: 1, n: p.name || "", c: p.college || "", i, x };
}
async function shareLink() {
  const bytes = await squeeze(JSON.stringify(shareData()), "in");
  return location.href.split("#")[0] + "#share=" + b64url(bytes);
}
function anyItem(id) { return window.SB_DATA.concat(...window.SB_COLLEGES.map(c => c.items)).find(x => x.id === id); }
async function renderShared(code) {
  let d;
  try { d = JSON.parse(new TextDecoder().decode(await squeeze(unb64url(code), "out"))); if (!d || d.v !== 1 || !Array.isArray(d.i) || !Array.isArray(d.x)) throw 0; }
  catch (e) { app.innerHTML = `<h1>That link didn't work</h1><p class="mute">It may have been cut off when it was copied. Ask for the link again.</p><p><a class="btn sun" href="#home">Go to ScholarBuddy</a></p>`; return; }
  const label = Object.fromEntries(STATUS);
  const rows = d.i.map(([id, st, aw]) => { const x = anyItem(String(id)); return x && { n: x.n, a: x.a, dt: nextDue(x), u: safe(x.u), st, aw }; }).filter(Boolean)
    .concat(d.x.map(([n, a, due, u, st, aw]) => ({ n, a, dt: /^\d{4}-\d{2}-\d{2}$/.test(due || "") ? parse(due) : null, u: safe(u), st, aw })));
  rows.sort((a, b) => (a.dt || 9e15) - (b.dt || 9e15));
  const won = rows.filter(r => r.st === "won").reduce((s, r) => s + num(r.aw), 0);
  app.innerHTML = `
  <p class="small mute">Read-only view. Nothing here changes your own ScholarBuddy.</p>
  <h1>${d.n ? esc(d.n) + "'s" : "A"} scholarship list</h1>
  <p class="mute" style="margin-top:6px">${d.c ? "Headed to " + esc(d.c) + " · " : ""}${rows.length} scholarship${rows.length === 1 ? "" : "s"} · ${rows.filter(r => r.st === "applied").length} applied · ${rows.filter(r => r.st === "won").length} won${won ? " (" + money(won) + " a year)" : ""}</p>
  <div class="card sec">${rows.map(r => `<div class="dl" style="grid-template-columns:minmax(0,1fr) auto">
    <div><b>${r.u ? `<a href="${esc(r.u)}" target="_blank" rel="noopener">${esc(r.n)}</a>` : esc(r.n)}</b><div class="small mute">${r.dt ? (daysTo(r.dt) < 0 ? "Was due " : "Due ") + fmt(r.dt) : "No fixed date"} · ${esc(r.a)}${r.st === "won" && r.aw ? " · won " + money(r.aw) : ""}</div></div><span class="tag ${r.st === "won" ? "col" : ""}">${esc(label[r.st] || r.st)}</span></div>`).join("") || `<p class="empty">This list is empty.</p>`}</div>
  <p class="sec"><a class="btn sun" href="#home">${S.profile ? "Back to my ScholarBuddy" : "Find my own scholarships"}</a></p>`;
}

// ---------- money ----------
function renderMoney() {
  const T = totals(), c = S.costs, a = S.aid;
  const row = (grp, k, label) => `<label class="mrow"><span>${label}</span><input type="text" inputmode="numeric" data-money="${grp}.${k}" value="${S[grp][k] || ""}" placeholder="0"></label>`;
  const p = S.profile;
  app.innerHTML = `
  <h1>Money</h1>
  <p class="mute" style="margin-top:6px">Put in your real numbers for one year. Your college's aid letter or net price calculator has them.${p.college ? ` <a href="${esc(google(p.college + " cost of attendance"))}" target="_blank" rel="noopener">Find ${esc(p.college)}'s costs</a>` : ""}</p>
  <div class="money sec">
    <div class="card"><h3>What college costs</h3>
      ${row("costs","tuition","Tuition and fees")}${row("costs","housing","Housing")}${row("costs","food","Food / meal plan")}${row("costs","books","Books and supplies")}${row("costs","other","Travel, phone, other")}
      <div class="mrow total"><span>Total</span><span id="mCost">${money(T.cost)}</span></div></div>
    <div class="card"><h3>What's paying for it</h3>
      ${row("aid","college","Scholarships from your college")}${row("aid","grants","Grants (Pell, state)")}${row("aid","work","Work-study / job")}
      <div class="mrow"><span>Scholarships you won <span class="small mute">(from My list)</span></span><b id="mWon">${money(T.won)}</b></div>
      <div class="mrow total"><span>Still left</span><span id="mGap" style="color:${T.gap ? "var(--coral)" : "var(--teal)"}">${money(T.gap)}</span></div></div>
  </div>
  <div class="sec tip">${mini}<div><b>Closing the gap</b><p>Ask your college's financial aid office whether they have "last-dollar" grants, and whether outside scholarships reduce your college aid (some colleges cut aid when you win outside money). Loans don't count here on purpose, since the goal is money you never pay back.</p></div></div>`;
}

// ---------- to-do ----------
function seedTasks() { S.tasks = S.tasks || {}; save(); }
function autoTasks() {
  const p = S.profile, G = Number(p.grad) || today().getFullYear() + 1, t = today();
  const d = (y, m, dd) => ymd(new Date(y, m - 1, dd));
  let L;
  if (p.level === "hs") L = [
    ["psat", "Take the PSAT in October of junior year (National Merit)", d(G - 2, 10, 15)],
    ["recs", "Ask 2 or 3 teachers for recommendation letters", d(G - 1, 9, 30)],
    ["fsaid", "Make FSA IDs for you and a parent at studentaid.gov", d(G - 1, 9, 30)],
    ["fafsa", "File the FAFSA (it opens Oct 1)", d(G - 1, 10, 31)],
    ["essays", "Write your 3 master essays (Essays tab)", d(G - 1, 11, 1)],
    ["counselor", "Get the local scholarship list from your counselor", d(G - 1, 12, 1)],
    ["portal", "Fill out your college's scholarship application", d(G, 2, 1)],
    ["state", "Check your state's FAFSA deadline (some are early)", d(G, 2, 1)],
    ["retest", "Retake the ACT/SAT if you're close to a cutoff", d(G, 4, 1)],
    ["compare", "Compare aid offers, and ask aid offices about any gap", d(G, 4, 15)],
    ["transcript", "Send your final transcript to your college", d(G, 6, 30)]
  ];
  else { const y = t.getMonth() >= 7 ? t.getFullYear() + 1 : t.getFullYear(); L = [
    ["fafsa", "Renew the FAFSA (opens Oct 1)", d(y - 1, 10, 31)],
    ["dept", "Apply to your department's scholarships", d(y, 2, 15)],
    ["portal", "Redo your college's scholarship application for next year", d(y, 3, 1)],
    ["smart", "Look into SMART, CyberCorps and other full-ride programs for your major", d(y - 1, 11, 15)],
    ["renew", "Check the GPA you need to keep each scholarship", d(y, 5, 15)]
  ]; }
  L.push(["monthly", "Enter the no-essay drawings (monthly)", ""], ["thanks", "Send thank-you notes for every award you win", ""]);
  return L.filter(([, , dd]) => !dd || parse(dd) >= new Date(t.getFullYear() - 1, t.getMonth(), t.getDate()));
}
function todoList() { return autoTasks().map(([id, t, d]) => ({ id: "a-" + id, t, d, auto: 1 })).concat(S.myTasks); }
function renderTodo() {
  const L = todoList();
  L.sort((a, b) => (a.d ? parse(a.d) : 9e15) - (b.d ? parse(b.d) : 9e15));
  const done = L.filter(x => S.tasks[x.id]).length;
  app.innerHTML = `
  <h1>To-do</h1>
  <div class="prog"><span style="width:${L.length ? done / L.length * 100 : 0}%"></span></div>
  <p class="small mute">${done} of ${L.length} done</p>
  <div class="card sec">${L.map(x => { const n = x.d ? daysTo(parse(x.d)) : null; return `<label class="task ${S.tasks[x.id] ? "done" : ""}">
    <input type="checkbox" data-task="${esc(x.id)}" ${S.tasks[x.id] ? "checked" : ""}><span>${esc(x.t)}</span>
    <span class="row" style="gap:4px"><span class="when ${n !== null && n <= 14 && !S.tasks[x.id] ? "hot" : ""}">${x.d ? (n < 0 ? "Past · " : "") + parse(x.d).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "Ongoing"}</span>${x.auto ? "" : `<button type="button" class="x" data-deltask="${esc(x.id)}" aria-label="Delete task">×</button>`}</span></label>`; }).join("")}</div>
  <form class="card row sec" id="taskForm"><input type="text" id="tText" placeholder="Add a task" style="flex:2 1 220px"><input type="date" id="tDate" style="flex:1 1 150px" aria-label="Due date"><button class="btn teal" type="submit">Add</button></form>`;
}

// ---------- essays ----------
const ESSAYS = [
  ["why", "Why this major?", "Most STEM and major-specific scholarships ask this. Tell how you got hooked, something you made or figured out, and where you want to go with it."],
  ["challenge", "A challenge you got through", "Common for need-based and community scholarships. Pick one real moment, what you did, and what changed."],
  ["lead", "Leadership and helping others", "Local clubs and foundations love this. One specific example with a result beats a list of titles."],
  ["goals", "Your goals (short)", "Keep a 100 to 150 word version you can paste into any \"tell us about yourself\" box."]
];
// ---------- confetti ----------
// A short burst of paper bits from (x, y) when a scholarship is marked Won.
function confetti(x, y) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !document.body.animate) return;
  const colors = ["#ffcf3f", "#ff6f59", "#13a08f", "#3f8cff", "#8a5cf5"], layer = document.createElement("div");
  layer.className = "confetti"; layer.setAttribute("aria-hidden", "true"); document.body.append(layer);
  for (let i = 0; i < 60; i++) {
    const bit = document.createElement("i"), angle = Math.random() * Math.PI * 2, speed = 120 + Math.random() * 220;
    bit.style.cssText = `left:${x}px;top:${y}px;background:${colors[i % colors.length]};width:${6 + Math.random() * 6}px;height:${8 + Math.random() * 8}px`;
    layer.append(bit);
    const dx = Math.cos(angle) * speed, dy = Math.sin(angle) * speed - 160;
    bit.animate([{ transform: "translate(0,0) rotate(0)", opacity: 1 }, { transform: `translate(${dx}px,${dy}px) rotate(${360 + Math.random() * 360}deg)`, opacity: 1, offset: .6 }, { transform: `translate(${dx * 1.2}px,${dy + 260}px) rotate(720deg)`, opacity: 0 }],
      { duration: 1100 + Math.random() * 500, easing: "cubic-bezier(.2,.7,.4,1)", fill: "forwards" });
  }
  setTimeout(() => layer.remove(), 1800);
}

// ---------- essay helper ----------
// Paste a scholarship's prompt on My list and ScholarBuddy points to the saved essay
// that fits best: shared words between the prompt and the essay, plus a few theme
// words per built-in essay. Simple on purpose; it's a starting point, not a grade.
const THEMES = {
  why: "major career study field subject interest passion why choose chose pursue degree",
  challenge: "challenge obstacle adversity overcome hardship difficult struggle failure setback barrier",
  lead: "leadership leader community service volunteer impact help helped others team organize club",
  goals: "goals future plans yourself describe introduce dream aspire hope achieve"
};
const STOP = new Set("a an and are as at be by can did do does for from has have how i if in is it its me my of on or our so that the their them they this to us was we what when where which who why will with you your about would should could into also than then there these those been being".split(" "));
const stem = w => w.replace(/(ings?|ed|es|s|ly|ment|ness)$/, "");
const words = t => new Set(String(t || "").toLowerCase().match(/[a-z']+/g)?.filter(w => w.length > 2 && !STOP.has(w)).map(stem) || []);
function essayList() { return ESSAYS.map(([id, t, h]) => ({ id, t, h })).concat(S.myEssays.map(e => ({ id: e.id, t: e.t, h: "", mine: 1 }))); }
function bestEssay(prompt) {
  const P = words(prompt); if (!P.size) return null;
  let best = null;
  for (const e of essayList()) {
    const E = words([e.t, THEMES[e.id] || "", S.essays[e.id] || ""].join(" "));
    let hits = 0; for (const w of P) if (E.has(w)) hits++;
    const score = hits / P.size + (S.essays[e.id] ? 0.05 : 0); // small nudge toward essays you've actually written
    if (hits && (!best || score > best.score)) best = { ...e, score };
  }
  return best;
}
function wordLimit(prompt) {
  const m = String(prompt || "").match(/(\d{2,4})\s*(?:-|to)?\s*(\d{2,4})?\s*words?/i);
  return m ? Number(m[2] || m[1]) : 0;
}
function fitHtml(prompt) {
  if (!String(prompt || "").trim()) return "";
  const e = bestEssay(prompt), lim = wordLimit(prompt);
  if (!e) return `<p class="small mute">No saved essay fits yet. <a href="#essays">Start one in Essays</a>.</p>`;
  const n = wc(S.essays[e.id]);
  const size = !n ? "not written yet" : lim && n > lim ? `${n} words, trim ${n - lim} to fit the ${lim}-word limit` : `${n} words${lim ? `, fits the ${lim}-word limit` : ""}`;
  return `<p class="small"><b>Best fit:</b> <a href="#essays" data-goessay="${esc(e.id)}">${esc(e.t)}</a> <span class="mute">(${esc(size)})</span></p>`;
}

function wc(s) { s = (s || "").trim(); return s ? s.split(/\s+/).length : 0; }
let goEssay = null;
function renderEssays() {
  const L = essayList(), uses = {};
  for (const [id, t] of Object.entries(S.tracked)) { const e = t.prompt && ["want", "working"].includes(t.status) && bestEssay(t.prompt), x = e && byId(id); if (x) (uses[e.id] = uses[e.id] || []).push(x.n); }
  app.innerHTML = `
  <h1>Essays</h1>
  <p class="mute" style="margin-top:6px">Write each one once, then trim it to fit different prompts. Saves as you type.</p>
  <div class="stack sec">${L.map(e => `<div class="card essay"><div class="row" style="justify-content:space-between"><h3>${esc(e.t)}</h3>${e.mine ? `<button class="x" data-delessay="${esc(e.id)}" aria-label="Delete essay">×</button>` : ""}</div>
    ${e.h ? `<p class="small mute" style="margin-top:4px">${esc(e.h)}</p>` : ""}
    ${uses[e.id] ? `<p class="small" style="margin-top:4px"><b>Best fit for:</b> ${uses[e.id].map(esc).join(", ")}</p>` : ""}
    <textarea data-essay="${esc(e.id)}" aria-label="${esc(e.t)}">${esc(S.essays[e.id] || "")}</textarea>
    <div class="row small mute" style="justify-content:space-between;margin-top:6px"><span data-wc="${esc(e.id)}">${wc(S.essays[e.id])} words</span><button class="ghost small" data-copy="${esc(e.id)}">Copy</button></div></div>`).join("")}</div>
  <form class="card row sec" id="essayForm"><input type="text" id="eTitle" placeholder="New essay title, e.g. Rotary club prompt" style="flex:1 1 240px"><button class="btn teal" type="submit">Add essay</button></form>`;
  if (goEssay) { const ta = document.querySelector(`[data-essay="${CSS.escape(goEssay)}"]`); goEssay = null; if (ta) setTimeout(() => { ta.scrollIntoView({ block: "center" }); ta.focus(); }, 0); }
}

// ---------- calendar export (.ics) ----------
// Every upcoming deadline on your list plus dated to-dos, as all-day events
// with a reminder a week before and a day before.
function calendarEvents() {
  const ev = upcoming(Infinity).map(([x, , dt]) => ({ uid: "sch-" + x.id, date: dt, title: "Due: " + x.n, desc: [x.a, x.u].filter(Boolean).join("\n") }));
  for (const t of todoList()) if (t.d && !S.tasks[t.id] && daysTo(parse(t.d)) >= 0) ev.push({ uid: "todo-" + t.id, date: parse(t.d), title: "To-do: " + t.t, desc: "" });
  return ev;
}
function buildIcs(events) {
  const text = s => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  const day = d => ymd(d).replace(/-/g, "");
  // lines over 75 characters must be folded onto continuation lines that start with a space
  const fold = l => l.length <= 74 ? l : l.slice(0, 74) + "\r\n " + fold(l.slice(74));
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ScholarBuddy//EN", "CALSCALE:GREGORIAN", "X-WR-CALNAME:ScholarBuddy deadlines"];
  for (const e of events) {
    const next = new Date(e.date.getFullYear(), e.date.getMonth(), e.date.getDate() + 1);
    L.push("BEGIN:VEVENT", "UID:" + e.uid + "@scholarbuddy", "DTSTAMP:" + stamp, "DTSTART;VALUE=DATE:" + day(e.date), "DTEND;VALUE=DATE:" + day(next), "SUMMARY:" + text(e.title));
    if (e.desc) L.push("DESCRIPTION:" + text(e.desc));
    for (const before of ["-P7D", "-P1D"]) L.push("BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + text(e.title), "TRIGGER:" + before, "END:VALARM");
    L.push("END:VEVENT");
  }
  L.push("END:VCALENDAR");
  return L.map(fold).join("\r\n") + "\r\n";
}
function download(name, type, body) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([body], { type })); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- installable app + reminders ----------
// The service worker (sw.js) makes the app work offline. Reminders: the page copies
// upcoming deadlines into Cache Storage so the service worker can read them on its
// daily check, and also shows them itself once a day when the app is opened.
const canSW = "serviceWorker" in navigator && /^https?:$/.test(location.protocol);
const canNotify = "Notification" in window;
let installPrompt = null;
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); installPrompt = e; });
if (canSW) navigator.serviceWorker.register("sw.js").catch(() => {});

function syncReminders() {
  if (!S.reminders || !("caches" in window) || !S.profile) return;
  const items = calendarEvents().map(e => ({ id: e.uid, title: e.title.replace(/^(Due|To-do): /, ""), date: ymd(e.date) }));
  caches.open("sb-reminders").then(c => c.put("reminders.json", new Response(JSON.stringify({ items }), { headers: { "content-type": "application/json" } }))).catch(() => {});
}
async function notify(title, body) {
  const reg = canSW && await navigator.serviceWorker.getRegistration();
  if (reg) return reg.showNotification(title, { body, icon: "icons/icon-192.png", tag: title });
  new Notification(title, { body, icon: "icons/icon-192.png" });
}
function remindOnOpen() {
  if (!S.reminders || !canNotify || Notification.permission !== "granted" || !S.profile || S.lastReminded === ymd(today())) return;
  const soon = calendarEvents().filter(e => daysTo(e.date) <= 7);
  S.lastReminded = ymd(today()); save();
  if (!soon.length) return;
  const first = soon.sort((a, b) => a.date - b.date)[0], n = daysTo(first.date);
  notify(soon.length === 1 ? first.title : soon.length + " deadlines this week", (soon.length === 1 ? "" : "Next: " + first.title + ", ") + (n ? "in " + n + " day" + (n === 1 ? "" : "s") : "today")).catch(() => {});
}
async function turnOnReminders() {
  if (!canNotify) return toast("This browser can't show reminders. Use \"Add to my calendar\" instead.");
  const ok = (await Notification.requestPermission()) === "granted";
  if (!ok) return toast("Reminders are blocked. You can allow them in your browser's site settings.");
  S.reminders = true; save();
  try { const reg = await navigator.serviceWorker.ready; if (reg.periodicSync) await reg.periodicSync.register("deadlines", { minInterval: 864e5 }); } catch (e) { /* daily background check isn't available here; on-open reminders still work */ }
  toast("Reminders on. You'll hear about deadlines a week ahead.");
  $("#settingsBtn").click();
}
function appCard() {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent), standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  const install = standalone ? `<p class="small mute">You're using the installed app.</p>`
    : installPrompt ? `<button class="ghost" id="install">Install ScholarBuddy</button>`
    : `<p class="small mute">${ios ? "On iPhone or iPad: tap Share, then <b>Add to Home Screen</b>." : "Use your browser's menu and pick <b>Install app</b> or <b>Add to Home Screen</b>."}</p>`;
  const rem = !canNotify ? `<p class="small mute">This browser can't show reminders. "Add to my calendar" on My list works everywhere.</p>`
    : S.reminders && Notification.permission === "granted" ? `<p class="small">Reminders are on.</p><button class="ghost" id="remOff">Turn off reminders</button>`
    : `<button class="ghost" id="remOn">Turn on deadline reminders</button>`;
  return `<div class="card stack"><b>App and reminders</b><p class="small mute">Install ScholarBuddy to open it like an app, even offline. Reminders pop up a week before each deadline on your list${ios ? " (on iPhone, install the app first)" : ""}.</p>${install}${rem}</div>`;
}

// ---------- settings + backup ----------
// The dialog grows out of the button that opened it and shrinks back into it on close
// (same path in and out). It's a CSS transition, so reopening mid-close just reverses
// from wherever it is, and a closing dialog never blocks taps.
let lastFocus = null, lastTrigger = null, modalOpen = false;
document.addEventListener("pointerdown", e => { lastTrigger = e.target.closest("button, a, label"); }, true);
function aimSheet(from) {
  const sheet = $("#modal .sheet"), r = from && document.contains(from) && from.getBoundingClientRect();
  if (!r) { sheet.style.transformOrigin = ""; return; }
  sheet.style.transformOrigin = `${r.left + r.width / 2 - sheet.offsetLeft}px ${r.top + r.height / 2 - sheet.offsetTop}px`;
}
function openModal(html) {
  const m = $("#modal");
  $("#modalBody").innerHTML = html;
  const h = $("#modalBody").querySelector("h2"); if (h) h.id = "modalTitle";
  if (!modalOpen) {
    lastFocus = document.activeElement;
    m.hidden = false; m.classList.add("closed");
    aimSheet(lastTrigger || lastFocus);
    m.offsetWidth; // let the browser see the start state before animating
    m.classList.remove("closed");
  }
  modalOpen = true;
  const f = $("#modalBody").querySelector("button, input, textarea, select"); if (f) f.focus();
}
function closeModal() {
  if (!modalOpen) return;
  modalOpen = false;
  const m = $("#modal"); aimSheet(lastFocus); m.classList.add("closed");
  setTimeout(() => { if (!modalOpen) m.hidden = true; }, 330);
  if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
}
$("#modal").addEventListener("click", e => { if (e.target.id === "modal" || e.target.dataset.close !== undefined) closeModal(); });
document.addEventListener("keydown", e => {
  if (e.target.id === "w-college" && suggestions.length) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); active = (active + (e.key === "ArrowDown" ? 1 : suggestions.length)) % suggestions.length; showSuggestions(e.target.value); return; }
    if (e.key === "Enter" && active >= 0) { e.preventDefault(); pickCollege(suggestions[active]); return; }
    if (e.key === "Escape") { e.preventDefault(); closeSuggestions(); return; }
  }
  if (e.key === "Escape") closeModal();
});
// pick with the mouse without the text box losing focus first
document.addEventListener("mousedown", e => { if (e.target.closest("#w-sugg [data-pick]")) e.preventDefault(); });
$("#settingsBtn").addEventListener("click", () => {
  openModal(`<h2>Settings</h2>
  <div class="stack" style="margin-top:14px">
    ${S.profile ? `<button class="btn sun" id="editProfile">Edit my answers</button>` : ""}
    ${appCard()}
    <div class="card stack"><b>Back up or move devices</b><p class="small mute">Everything lives in this browser. Download a backup file to keep it safe or open it on another device.</p>
      <div class="row"><button class="ghost" id="dl">Download backup</button><button class="ghost" id="copyB">Copy backup</button>
      <label class="ghost" style="display:inline-flex;align-items:center">Load backup<input type="file" id="ul" accept=".json,application/json" hidden></label></div>
      <textarea id="pasteB" placeholder="Or paste a backup here" style="min-height:70px"></textarea><button class="ghost" id="loadPaste">Load pasted backup</button></div>
    <div class="card stack"><b>Start over</b><p class="small mute">Deletes everything ScholarBuddy saved in this browser.</p><button class="ghost" id="reset" style="color:var(--coral)">Erase all my data</button></div>
    <button class="ghost" data-close>Close</button>
  </div>`);
});
function loadBackup(text) {
  try { const x = JSON.parse(text); if (!x || typeof x !== "object" || !("tracked" in x)) throw 0; S = restore(x); save(); closeModal(); location.hash = "#home"; route(); toast("Backup loaded"); }
  catch (e) { toast("That file isn't a ScholarBuddy backup"); }
}
document.addEventListener("click", e => {
  const t = e.target, id = t.id;
  if (id === "editProfile") { closeModal(); draft = null; step = 0; renderWelcome(); window.scrollTo(0, 0); return; }
  if (id === "w-back") { grab(); step--; renderWelcome(); return; }
  if (id === "w-cancel") { draft = null; step = 0; route(); return; }
  if (id === "w-import") { $("#settingsBtn").click(); return; }
  if (id === "dl") { download("scholarbuddy-backup-" + ymd(today()) + ".json", "application/json", JSON.stringify(S, null, 1)); toast("Backup downloaded"); return; }
  if (id === "install" && installPrompt) { installPrompt.prompt(); installPrompt.userChoice.finally(() => { installPrompt = null; closeModal(); }); return; }
  if (id === "remOn") { turnOnReminders(); return; }
  if (id === "remOff") { S.reminders = false; save(); window.caches?.delete("sb-reminders"); navigator.serviceWorker?.ready.then(r => r.periodicSync?.unregister("deadlines")).catch(() => {}); toast("Reminders off"); $("#settingsBtn").click(); return; }
  if (id === "share") { shareLink().then(link => openModal(`<h2>Share your list</h2>
    <p class="mute small" style="margin-top:8px">Anyone with this link can see your scholarships, their status and deadlines. It does <b>not</b> include your notes, grades, college costs or essays (amounts you won are included). The link is a snapshot, so send a new one after you make changes.${location.protocol === "file:" ? " This copy of ScholarBuddy is running from a file on your computer, so the link only works here. Share from the online version instead." : ""}</p>
    <textarea id="shareL" readonly style="min-height:90px;margin-top:12px">${esc(link)}</textarea>
    <div class="row" style="margin-top:12px"><button class="btn sun" id="copyShare">Copy link</button>${navigator.share ? `<button class="ghost" id="sendShare">Send…</button>` : ""}<button class="ghost" data-close>Close</button></div>`)).catch(() => toast("This browser is too old to make share links")); return; }
  if (id === "copyShare") { const l = $("#shareL").value; copyText(l).then(() => toast("Link copied")).catch(() => { $("#shareL").select(); toast("Link selected. Press Ctrl+C (or Cmd+C) to copy"); }); return; }
  if (id === "sendShare") { navigator.share({ title: "My scholarship list", url: $("#shareL").value }).catch(() => {}); return; }
  if (id === "ics") { const ev = calendarEvents(); if (!ev.length) return toast("Add scholarships with deadlines to your list first"); download("scholarbuddy-deadlines.ics", "text/calendar", buildIcs(ev)); toast(ev.length + " deadline" + (ev.length === 1 ? "" : "s") + " saved. Open the file to add them to your calendar"); return; }
  if (id === "copyB") { copyText(JSON.stringify(S)).then(() => toast("Copied. Paste it somewhere safe")).catch(() => { $("#pasteB").value = JSON.stringify(S); toast("Select the text in the box and copy it"); }); return; }
  if (id === "loadPaste") { loadBackup($("#pasteB").value); return; }
  if (id === "reset") { if (t.dataset.sure) { undoable("Everything erased", () => { S = blank(); try { localStorage.removeItem(KEY); } catch (e) {} closeModal(); draft = null; step = 0; location.hash = ""; route(); }); return; } t.dataset.sure = 1; t.textContent = "Tap again to erase everything"; return; }
  if (id === "addAll") { const L = findList().filter(x => match(x).ok && !missed(x) && !S.tracked[x.id]); undoable(L.length + " added to your list", () => { L.forEach(x => S.tracked[x.id] = { status: "want", added: ymd(today()) }); save(); renderFind(); }); return; }
  if (id === "showAll") { fAll = true; renderFind(); return; }

  const pk = t.closest("[data-pick]"); if (pk) { pickCollege(suggestions[pk.dataset.pick]); return; }
  if (suggestions.length && !t.closest("#w-sugg") && t.id !== "w-college") closeSuggestions();
  const m = t.closest("[data-m]"); if (m) { const k = m.dataset.m; draft.majors = draft.majors.includes(k) ? draft.majors.filter(x => x !== k) : draft.majors.concat(k); m.setAttribute("aria-pressed", draft.majors.includes(k)); return; }
  const w = t.closest("[data-w]"); if (w) { const k = w.dataset.w; draft.who = draft.who.includes(k) ? draft.who.filter(x => x !== k) : draft.who.concat(k); w.setAttribute("aria-pressed", draft.who.includes(k)); return; }
  const c = t.closest("[data-cat]"); if (c) { fCat = c.dataset.cat; renderFind(); return; }
  const lf = t.closest("[data-lf]"); if (lf) { lFilter = lf.dataset.lf; renderList(); return; }
  const dtk = t.closest("[data-deltask]"); if (dtk) { e.preventDefault(); undoable("Task deleted", () => { S.myTasks = S.myTasks.filter(x => x.id !== dtk.dataset.deltask); save(); renderTodo(); }); return; }
  const de = t.closest("[data-delessay]"); if (de) { undoable("Essay deleted", () => { S.myEssays = S.myEssays.filter(x => x.id !== de.dataset.delessay); delete S.essays[de.dataset.delessay]; save(); renderEssays(); }); return; }
  const cp = t.closest("[data-copy]"); if (cp) { copyText(S.essays[cp.dataset.copy] || "").then(() => toast("Copied")).catch(() => { const ta = document.querySelector(`[data-essay="${CSS.escape(cp.dataset.copy)}"]`); if (ta) ta.select(); toast("Text selected. Press Ctrl+C (or Cmd+C) to copy"); }); return; }

  const ge = t.closest("[data-goessay]"); if (ge) { goEssay = ge.dataset.goessay; return; }

  const act = t.closest("[data-act]"); if (!act) return;
  const card = act.closest(".item"), iid = card && card.dataset.id, a = act.dataset.act;
  if (a === "more") { card.classList.toggle("open"); act.textContent = card.classList.contains("open") ? "Less" : "Details"; }
  if (a === "track") { S.tracked[iid] = { status: "want", added: ymd(today()) }; save(); act.outerHTML = `<button class="ghost small tracked" data-act="untrack">On your list ✓</button>`; toast("Added to your list"); }
  if (a === "untrack") undoable("Removed from your list", () => { delete S.tracked[iid]; if (S.custom[iid]) delete S.custom[iid]; save(); tab === "mylist" ? renderList() : (act.outerHTML = `<button class="btn sun small" data-act="track">+ Add to my list</button>`); });
});
document.addEventListener("change", e => {
  const t = e.target;
  if (t.id === "w-state" || t.id === "w-grad") checkStep0(t.id);
  if (t.id === "ul" && t.files[0]) { t.files[0].text().then(loadBackup); return; }
  if (t.dataset.task) { S.tasks[t.dataset.task] = t.checked; save(); renderTodo(); return; }
  if (t.dataset.act === "status") {
    const iid = t.closest(".item").dataset.id, from = t.getBoundingClientRect(), tr = S.tracked[iid];
    tr.status = t.value;
    let filled = false;
    if (t.value === "won" && !tr.award) { const x = byId(iid); if (x && x.v) { tr.award = String(x.v); filled = true; } }
    save(); renderList();
    if (t.value === "won") { navigator.vibrate?.(18); confetti(from.left + from.width / 2, from.top + from.height / 2); toast(filled ? `You won! We filled in ${money(tr.award)} a year. Change it if yours is different` : "You won! Add the amount so Money stays accurate"); }
  }
});
document.addEventListener("input", e => {
  const t = e.target;
  if (t.id === "w-college") { clearTimeout(t._t); t._t = setTimeout(() => suggestColleges(t), 120); if (t.value !== draft.college) $("#w-picked").textContent = ""; return; }
  if (t.id === "fq") { fQ = t.value; clearTimeout(t._t); t._t = setTimeout(() => { const pos = t.selectionStart; renderFind(); const n = $("#fq"); n.focus(); n.setSelectionRange(pos, pos); }, 150); return; }
  if (t.dataset.act === "notes" || t.dataset.act === "award" || t.dataset.act === "prompt") {
    const card = t.closest(".item"); S.tracked[card.dataset.id][t.dataset.act] = t.value; save();
    if (t.dataset.act === "prompt") card.querySelector("[data-fit]").innerHTML = fitHtml(t.value);
    return;
  }
  if (t.dataset.money) { const [g, k] = t.dataset.money.split("."); S[g][k] = num(t.value); save(); const T = totals(); $("#mCost").textContent = money(T.cost); $("#mWon").textContent = money(T.won); const gp = $("#mGap"); gp.textContent = money(T.gap); gp.style.color = T.gap ? "var(--coral)" : "var(--teal)"; return; }
  if (t.dataset.essay) { S.essays[t.dataset.essay] = t.value; save(); const w = document.querySelector(`[data-wc="${CSS.escape(t.dataset.essay)}"]`); if (w) w.textContent = wc(t.value) + " words"; }
});

if (!storageOk) toast("This browser won't let ScholarBuddy save. Try turning off private mode.");
else if (storageBroken) toast("Your saved data couldn't be read, so ScholarBuddy started fresh. Load a backup in Settings if you have one.");
route();
remindOnOpen();
// header shows its soft bottom edge only while content scrolls under it
addEventListener("scroll", () => document.body.classList.toggle("scrolled", scrollY > 4), { passive: true });
})();
