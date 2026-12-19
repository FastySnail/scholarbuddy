// Loads data/scholarships.js outside the browser (for tests and scripts).
import { readFileSync } from "node:fs";
import vm from "node:vm";

export function loadData() {
  const src = readFileSync(new URL("../data/scholarships.js", import.meta.url), "utf8");
  const window = {};
  vm.runInNewContext(src, { window });
  return window;
}

export function allItems(data = loadData()) {
  return data.SB_DATA.concat(...data.SB_COLLEGES.map(c => c.items));
}
