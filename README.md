# ScholarBuddy

[![Tests](https://github.com/FastySnail/scholarbuddy/actions/workflows/test.yml/badge.svg)](https://github.com/FastySnail/scholarbuddy/actions/workflows/test.yml)

**Find scholarships that fit you, keep track of every application, and see how close you are to paying $0 for college.**

ScholarBuddy is a free website for high school, college and grad students. You answer a few questions (your state, your college and what kind of school it is, what you want to study, your grades, your citizenship), and it shows the scholarships you can actually get, sorted by deadline. Scholarships you can keep every year are marked "Renews yearly".

- **Find:** national, federal, state, military and college-specific scholarships matched to you, plus ready-made searches for your own college and town.
- **Any US college:** pick yours from the Department of Education's list of about 5,800 colleges, and ScholarBuddy links straight to its own financial aid page and net price calculator.
- **My list:** track each one as *Want to apply → Working on it → Applied → Won*, with notes and the essay prompt.
- **Share:** send a read-only link of your list to a parent or counselor. The list rides inside the link itself, so nothing is uploaded, and notes, grades, costs and essays are left out.
- **Money:** put in what college costs and what's paying for it, and see what's left.
- **Calendar:** save every deadline on your list (plus dated to-dos) as a calendar file with reminders a week and a day before. Works with Google Calendar, Apple Calendar and Outlook.
- **App + reminders:** install it on your phone or computer, use it offline, and get a reminder a week before deadlines (Settings → App and reminders).
- **To-do:** a checklist built from your graduation year (FAFSA, recommendation letters, test retakes…), plus your own tasks.
- **Essays:** write your main essays once and reuse them. Paste a scholarship's prompt on My list and ScholarBuddy points you to the saved essay that fits best, and tells you how much to trim if there's a word limit.
- **Backup:** download your data as a file and load it on another device.

No accounts, no ads, no tracking. Everything you type is saved in your own browser (localStorage) and never leaves your device.

---

## Put it online for free (GitHub Pages)

This repository deploys itself to GitHub Pages every time `main` changes (see `.github/workflows/pages.yml`).

1. Make the repository public: **Settings → General → Danger Zone → Change visibility → Public**. Free GitHub accounts only get Pages on public repositories.
2. Go to **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Open the **Actions** tab, pick **Deploy to GitHub Pages**, and click **Run workflow**.
4. In a minute or two your site is live at `https://YOUR-USERNAME.github.io/scholarbuddy/`.

Share that link with anyone. Each person's data stays in their own browser.

**Just want to try it on your computer?** Double-click `index.html`. Finding and tracking work right away. The college picker, installing it as an app, offline mode and share links need the online version (or `npm start`).

## For developers

There's no build step: it's plain HTML, CSS and JavaScript.

```sh
npm install      # only needed for the tests
npm start        # serves the site at http://localhost:8080
npm test         # checks the scholarship data, then clicks through the app in headless Chrome
```

**Keeping the data fresh:** on the 1st of every month, a GitHub Action (`.github/workflows/link-check.yml`) tests every official link. It opens an issue if a link breaks, or if `SB_UPDATED` in `data/scholarships.js` is more than a year old. After you review the data, set `SB_UPDATED` to the current month. You can run the same check yourself with `npm run check-links`.

Offline support lives in `sw.js`. It refreshes cached files in the background, so edits show up on the second visit. If you add a new file the app needs, add it to `FILES` in `sw.js` and bump `VERSION`. The tests check that every file in that list exists.

**How reminders work:** with no server, ScholarBuddy can't push messages. When reminders are on, it checks your list each day you open the app, and installed copies in Chrome or Edge also check once a day in the background. For reminders that always fire, use "Add to my calendar".

**Design rules we follow** (from Apple's interface guidelines, via the [apple-design](https://github.com/emilkowalski/skills/tree/main/skills/apple-design) skill):
- Buttons react the moment they're pressed (`:active`), with no tap delay.
- Things leave the way they came: the Settings dialog grows out of its button and shrinks back into it, and toasts rise and sink at the bottom. Every animation is a CSS transition, so it can reverse mid-way.
- The header is a translucent layer with content scrolling under it, and a soft edge appears only while scrolling. It turns solid when the device asks for reduced transparency or more contrast.
- Reduced motion swaps slides and scaling for short fades, so changes stay visible.
- Text sizes are in `rem` so the phone's text-size setting scales everything. Big headings get tighter letter spacing, small labels slightly looser.
- Problems show right under the field that needs fixing, and the field gets focus. Mistakes can be undone instead of asking "are you sure?".

The browser test uses your installed Chrome. If it lives somewhere unusual, set `CHROME_PATH`. Every push and pull request runs the same tests on GitHub Actions.

---

## Files

| File | What it does |
|---|---|
| `index.html` | The page itself |
| `styles.css` | Colors, fonts, layout |
| `app.js` | Matching, tracking, saving |
| `sw.js`, `manifest.webmanifest`, `icons/` | Install and offline support, reminders |
| `data/colleges.json` | Every US college with its aid links (built by `scripts/build-colleges.mjs`, don't edit by hand) |
| `data/scholarships.js` | **The scholarship list.** Edit this to add or fix scholarships |
| `tests/` | Data checks, link checker tests and a browser click-through test |
| `scripts/check-links.mjs` | The monthly link and freshness check |
| `.github/` | Tests, Pages deploy, monthly link check, issue templates |

## Colleges

Every active US college, community college and trade school is in `data/colleges.json`, built from the [IPEDS](https://nces.ed.gov/ipeds/) college directory. A GitHub Action rebuilds it every September (`.github/workflows/update-colleges.yml`), or run `npm run build-colleges` yourself.

These colleges also have a **starter pack** of their own scholarships: University of Central Missouri, University of Missouri, Missouri S&T, Missouri State, University of Kansas, Kansas State, Iowa State, University of Arkansas, Ohio State and Arizona State. Any other college still gets ready-made search links. Adding yours takes about 15 minutes.

## Add scholarships or your college

The best way to make ScholarBuddy better is more data. See [CONTRIBUTING.md](CONTRIBUTING.md). Adding a scholarship is copying one line and changing the words.

## Heads up

Scholarship amounts and deadlines change every year. ScholarBuddy shows *usual* deadlines and repeats them yearly, so always check the official page before you apply. If something's wrong, please [open an issue](https://github.com/FastySnail/scholarbuddy/issues/new/choose) or fix it in `data/scholarships.js`.

## What's changed

See [CHANGELOG.md](CHANGELOG.md).

## License

MIT: free to use, copy, change and share. See [LICENSE](LICENSE).
