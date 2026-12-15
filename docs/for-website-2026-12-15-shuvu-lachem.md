# Shuvu Lachem LeOhaleichem does not download in the app (release of 2026-12-15)

For the website team, who build `sofer-library-2026-11-17` (`build_sofer_library.py`). The build of 2026-12-15
11:26 UTC, `Shuvu-Lachem-LeOhaleichem-1ed8645f.zip`, is the only sefer of the 196 with these problems:

1. **"?" in file names.** Its sections now have their English names, and 18 of the 250 files have a "?" ("..., What is a
   Praiseworthy Wife?.metadata.json"). Every app version in the stores reads a file address only up to the "?", so the
   download fails with "The book could not be downloaded". Please leave `? # % / \ : * < > |` out of section names
   (and so of refs, file names, `prev`/`next` and links), in every book.
2. **The contents do not match the files.** In `_index.json` each node of the schema still has `key`/`title` "S1",
   "S2", while the files and refs use the English names. The app makes a section's ref from `title`, so all 83 lines of the
   contents page open nothing. `title` must be the name the refs use.

The app is fixed for both, but only from its next version. Rebuilding this one sefer (and its catalogue entry and
`sofer-library-all.zip`) with both put right makes it download again in the versions people have now.

Smaller: `Notes and Insights on Moreh Nevuchim` has 5 sections in its contents with no files (Introduction of Ibn
Tibon is the first).
