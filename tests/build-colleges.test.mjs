// Tests the IPEDS college list builder with a few made-up rows (no internet needed).
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCsv, buildRows } from "../scripts/build-colleges.mjs";

test("CSV parser handles quotes, commas and line breaks", () => {
  assert.deepEqual(parseCsv('a,b\r\n"x, y","say ""hi"""\n'), [["a", "b"], ["x, y", 'say "hi"']]);
});

test("keeps active colleges in our states and tidies links", () => {
  const csv = "\uFEFFUNITID,INSTNM,IALIAS,CITY,STABBR,WEBADDR,FAIDURL,NPRICURL,ICLEVEL,CONTROL,CYACTIVE\n" +
    '1,"Zed College","",Townville,MO,www.zed.edu/,http://www.zed.edu/aid,,1,1,1\n' +
    '2,Closed School,,Oldtown,MO,old.edu,,,1,2,3\n' +
    '3,Island U,,San Juan,PR,iu.edu,,,1,1,1\n' +
    '4,"Alpha Community College","ACC, Alpha CC",Alpha,KS,alpha.edu,alpha.edu/finaid,alpha.edu/npc,2,1,1\n' +
    '5,No Level,,X,KS,x.edu,,,-3,1,1\n';
  const rows = buildRows(csv, new Set(["MO", "KS"]));
  assert.deepEqual(rows.map(r => r[1]), ["Alpha Community College", "Zed College"], "sorted, inactive and out-of-list states dropped");
  assert.deepEqual(rows[0], [4, "Alpha Community College", "Alpha", "KS", "cc", 1, "https://alpha.edu", "https://alpha.edu/finaid", "https://alpha.edu/npc", "ACC, Alpha CC"]);
  assert.equal(rows[1][7], "https://www.zed.edu/aid", "http links become https");
});

test("refuses a file without the columns we need", () => {
  assert.throws(() => buildRows("UNITID,INSTNM\n1,A\n", new Set(["MO"])), /missing column/);
});
