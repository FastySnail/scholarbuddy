# Changelog

## December 2026

**New**
- **Apple-style polish** (following the apple-design skill): buttons react on press, the Settings dialog grows out of its button and back, a frosted header with a soft scroll edge, gentler reduced-motion fades, support for reduced transparency and high contrast, text that scales with the phone's text-size setting, size-aware letter spacing, form problems shown under the field instead of in a pop-up, a small vibration on phones when you win, and "Home" renamed to "Overview".
- **Nicer controls, inspired by 21st.dev** (rebuilt in plain JavaScript, no React): the college picker works like a proper combobox, toasts stack and offer **Undo** for removing, deleting, "Add all" and erasing everything, Home shows a ring of how much of college is covered with numbers that count up, and marking a scholarship **Won!** throws confetti.
- **Pick any US college:** about 5,800 colleges from the Department of Education's IPEDS directory, with direct links to each one's financial aid page and net price calculator. Rebuilt every September by a GitHub Action.
- Starter packs for 9 more colleges: University of Missouri, Missouri S&T, Missouri State, University of Kansas, Kansas State, Iowa State, University of Arkansas, Ohio State and Arizona State.
- **Add to my calendar:** saves your deadlines and dated to-dos as an `.ics` file with reminders a week and a day before.
- **Install as an app:** works offline, with optional deadline reminders (Settings → App and reminders).
- **Share my list:** a read-only link for a parent or counselor. Notes, grades, costs and essays stay private.
- **Smarter matching:** asks what kind of school you're headed to and (optionally) your citizenship, supports grad students, and marks scholarships that renew every year. Added the Cooke Transfer Scholarship, TheDream.US, the NSF Graduate Research Fellowship and grad assistantships.
- **Essay helper:** paste a prompt on My list to see which saved essay fits best and how much to trim.
- **Monthly link check:** a GitHub Action tests every official link and opens an issue when something breaks or the data is a year old.

**Fixed**
- The Settings dialog had no accessible name for screen readers.
- Look-alike names pulled in the wrong college pack (North Central Missouri College got UCM's, Ohio State beauty schools got Ohio State's). Packs now match by official college id when you pick from the list.
- A blank graduation year marked every scholarship as missed.
- "Add all matches" added scholarships hidden by the current filter or search.
- Your own scholarships with past deadlines showed negative days.
- The Home match count didn't agree with Find.
- Old or partial backups could show $NaN on the Money page.
- Copy buttons crashed where the browser blocks the clipboard.
- Unreadable saved data was silently overwritten; it's now kept aside.
- The money bar could pass 100%, and the hidden pop-up peeked out at the bottom of the page.
- Dead links: Sallie Mae no-essay drawing (fixed) and the National Cyber Scholarship (removed: its site no longer works and there's no sign of a current competition).
- CyberCorps is now listed under its new name, CyberAICorps.
