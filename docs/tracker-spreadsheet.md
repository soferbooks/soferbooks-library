# The learning tracker's spreadsheet

What My Learning saves ("Save as a spreadsheet") and reads back (a file, or a Google Sheet's link). Anyone can
make or change one by hand. (Owner, 2026-12-15: "have some form of standard that is easily human readable".)

A sheet (tab) for each thing being learned, a row for each part of it:

| Type | Sefer | Part | Learned on | Rashi | Times learned |
|---|---|---|---|---|---|
| Gemara | Beitzah | Perek 1 | 2026-12-15 | done | 1 |
| Gemara | Beitzah | Perek 2 | done | | 1 |
| Gemara | Beitzah | Perek 3 | | | |

- **Type**: Gemara, Mishnah, Tanach, Rambam, Halacha, Yerushalmi. For any other sefer, the shelf it is
  on: `Jewish Thought · Rishonim`, `Talmud · Bavli · Minor Tractates` (the library's own names), or anything.
- **Part**: `Perek 2`, `Daf 5`, `5b`, `2:3` (a mishna or halacha), `Siman 8`, `Chapter 4`; `All` for a whole sefer, or
  `7-9` for a sefer counted as one of which only those perakim are learned.
- **Learned on**: a date (year-month-day, or a date cell), `done` when the day is not known, empty when not learned.
- A commentary followed too has a column of its own, under its name, filled in the same way.
- **Times learned** may be left out. Type and Sefer may be written only in the first of their rows.
- Only the parts listed are in the list: to learn some perakim, list only those.

A daily or weekly limud: `Limud` (its name in the app), `Day`, `Learning`, `Learned on`.

The headings and words may be English or Hebrew. The first sheet, "All", is a summary and is not read back. Goals and
reminders are not in the spreadsheet; they are in the full backup (a `.json` file).

Other spreadsheets are read too, when they list masechtos (a row for each perek, or for each masechta with the
perakim it needs) with "done" beside what was learned. Code: `tracker/sheets.js`, `tracker/transfer.js`.
