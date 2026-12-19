// Tests the link checker against a tiny local server (no internet needed).
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { checkAll, report, staleMonths } from "../scripts/check-links.mjs";

test("sorts links into ok, broken and blocked", async () => {
  const server = http.createServer((req, res) => {
    if (req.url === "/ok") return res.end("hi");
    if (req.url === "/nohead") { res.writeHead(req.method === "HEAD" ? 405 : 200); return res.end(); }
    if (req.url === "/bot") { res.writeHead(403); return res.end(); }
    if (req.url === "/down") { res.writeHead(503); return res.end(); }
    if (req.url === "/moved") { res.writeHead(301, { location: "/ok" }); return res.end(); }
    res.writeHead(404); res.end();
  }).listen(0);
  const b = `http://127.0.0.1:${server.address().port}`;
  const items = [["a", "/ok"], ["b", "/nohead"], ["c", "/bot"], ["d", "/gone"], ["e", "/moved"], ["f", "/ok"], ["g", "/down"], ["h", "https://no-such-host.invalid/"]].map(([id, p]) => ({ id, u: p.startsWith("/") ? b + p : p }));
  const r = Object.fromEntries((await checkAll(items, { timeout: 3000 })).map(x => [x.url.replace(b, ""), x]));
  server.close();
  assert.equal(r["/ok"].status, "ok");
  assert.deepEqual(r["/ok"].ids, ["a", "f"], "same link is checked once");
  assert.equal(r["/nohead"].status, "ok");
  assert.equal(r["/bot"].status, "blocked");
  assert.equal(r["/gone"].status, "broken");
  assert.equal(r["/moved"].status, "ok");
  assert.equal(r["/down"].status, "blocked", "a server error isn't proof the page is gone");
  assert.equal(r["https://no-such-host.invalid/"].status, "broken", "a site that doesn't exist is broken");
});

test("flags data older than a year", () => {
  const now = new Date(2027, 11, 5);
  assert.equal(staleMonths("2026-12", now), 12);
  assert.equal(report([], "2026-12", now).problems, 1);
  assert.equal(report([], "2027-06", now).problems, 0);
  assert.equal(report([{ url: "x", ids: ["a"], status: "broken", code: 404 }], "2027-06", now).problems, 1);
});
