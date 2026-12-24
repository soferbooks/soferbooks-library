# The app's search indexes

`build_search_db.py` makes one SQLite (FTS5) file for each shelf of Sefaria's library from the hosted search lines
(`SoferShared/library-app/sefaria-packs/_search_hosted`: openly licensed versions only), and `search-db.json`, the
list the app reads. It only reads SoferShared.

    python C:/Users/morde/SoferShared/tools/heavy.py --gb 4 --name "library app search index" -- python tools/search-db/build_search_db.py --out build/search-db

Publish everything in the folder as a release of its own in soferbooks/soferbooks-library-data, tagged
`search-db-<date>`, **not** marked latest: the app finds the library's own release by "latest".

    gh release create search-db-<date> build/search-db/* -R soferbooks/soferbooks-library-data --latest=false

The app has one tag built in (`searchDbPacks.js` SEARCH_DB_TAG). A newer one reaches phones without an app update when the
library's `manifest.json` names it (format 2 files are read only by the app from 2026-12-24 on: do not name them there
while earlier versions are in use; set `SEARCH_DB_TAG` in `searchDbPacks.js`): `"releases": {"search-db": "search-db-<date>"}` (`releaseTags.js`).

The index has the words only; a result's text is read from the book on the phone. So one a few weeks old does no harm: a
passage changed since is found by its old words, and shows its new ones.

The old search files (`search.shards`, `search.packages`) must stay in the library's release: versions up to 1.0.4 use them.

`schema.json` and `cases.json` keep this script and the app (`searchDb.js`, `searchText.js`) the same; `__tests__/searchDb.test.js` checks it.

When only the way the files are made has changed, compare them with the published ones before publishing:
`python tools/search-db/compare.py <published> <new>` (phones that have the published ones then keep them).
