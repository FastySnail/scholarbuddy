# Adding to ScholarBuddy

Thanks for helping! All the scholarship info lives in **`data/scholarships.js`**.

## Add a scholarship

Find a similar entry in `window.SB_DATA`, copy it, and change the details. Example:

```js
{id:"my-new-one",n:"Example Scholarship",o:"Example Foundation",a:"$1,000",v:1000,due:"03-01",dn:"Usually opens in January.",u:"https://example.org/scholarship",d:"Who it's for, in plain words.",h:"How to apply.",c:"National",lv:["hs"],gpa:3.0},
```

| Field | Meaning |
|---|---|
| `id` | Unique, short, no spaces |
| `n` / `o` | Name / who gives it |
| `a` / `v` | Amount as text / rough dollars per year as a number (0 if unknown) |
| `due` | Usual deadline as `"MM-DD"`. It repeats every year. Use `""` if there's no set date |
| `dn` | Note about the deadline |
| `u` | Official link (must start with `https://`) |
| `d` / `h` | Who it's for / how to apply |
| `c` | `Federal`, `National`, `STEM & tech`, `State`, `College`, `Military`, `Easy wins` or `Local` |
| `lv` | `["hs"]` high schoolers, `["col"]` college students, `["grad"]` grad students, or any mix |
| `sch` | Optional: kinds of school it pays for: `"4yr"`, `"cc"` (community college), `"trade"` |
| `cit` | Optional: citizenship it needs: `"citizen"`, `"pr"` (green card), `"daca"` (DACA/TPS/undocumented), `"intl"`. Only set this when the official page says so |
| `renew` | `1` if you can keep it every year (shows a "Renews yearly" tag) |
| `st` | Optional: states you must live in, like `["TX"]` |
| `nst` | Optional: states that *can't* use it, like `["MO"]` for an out-of-state award at a Missouri college |
| `mj` | Optional: majors, using the codes in `SB_MAJORS` (like `"cs"`, `"nursing"`) |
| `gpa`, `act` | Optional: minimums (SAT gets converted to ACT automatically) |
| `need` | `1` if it's based on financial need |
| `who` | Optional: only for people who picked one of these (codes in `SB_WHO`) |
| `tag` | Optional: `"noessay"`, `"video"`, `"service"`, `"auto"` |

Leave a field out and it means "anyone".

## Add your college

Copy the University of Central Missouri block in `window.SB_COLLEGES`, then change:

- `name`: the full name
- `match`: words people might type (lowercase), like `["ohio state"]`. Avoid short codes that other colleges share ("osu" is also Oklahoma State and Oregon State)
- `skip` (optional): words that mean it's a *different* college, like `["southeast"]` so "Southeast Missouri State" doesn't get the Missouri State pack
- `ipeds`: the college's IPEDS id. Find it by searching for the college's name in `data/colleges.json` (it's the first number in its row). Students who pick the college from the list get the pack by this id
- `site`: the college's domain
- `items`: its scholarships (same format as above, with `c:"College"`)

The tests check that no other college's official name accidentally matches your pack. If one does, add a `skip` word. Then add a line to the "college names find the right pack" test in `tests/data.test.mjs`, and run `npm run test:data`.

## Rules of thumb

- Only add things that are free money (no loans, no "pay to apply" contests).
- Link to the official page, not a scholarship aggregator, when you can.
- Write like you're explaining it to a friend.

## Check your work

If you have Node.js, run `npm install` and then `npm run test:data`. It catches typos like a bad deadline, a duplicate `id`, an unknown major code, or a link that isn't `https`. The same check runs automatically on every pull request.

Not comfortable editing code? [Open an issue](https://github.com/FastySnail/scholarbuddy/issues/new/choose) with the "Add or fix a scholarship" form and someone will add it.
