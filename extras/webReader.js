/**
 * A sefer in SoferBooks' own book engine: a web page anyone can read it on (https://soferbooks.github.io/sefer-app/,
 * "?s=<its short name>"), offered where the app cannot open it. (Owner, 2026-12-27: "it offers to open it in sefaria
 * which doesnt have them, instead we should offer to open it thru our book engine as an html".)
 *
 * Which sefarim it has is read from its own list each time the app runs, so one added there needs no new app.
 */
export const ENGINE_URL = 'https://soferbooks.github.io/sefer-app/';
export const ENGINE_LIST = `${ENGINE_URL}books.json`;
const WAIT_MS = 5000;

let list = null;
export const _resetForTests = () => { list = null; };

async function engineList() {
  if (list) { return list; }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), WAIT_MS);
  try {
    const response = await fetch(ENGINE_LIST, { signal: controller.signal });
    const { books } = await response.json();
    // (a sefer there: [short name, Hebrew name, English name, shelf, ...])
    const found = new Map();
    for (const [slug, he, en] of books) {
      if (!/^[a-z0-9-]+$/.test(slug)) { continue; }
      for (const name of [he, en]) { if (name) { found.set(name, slug); } }
    }
    list = found;
    return found;
  } catch (e) {
    return new Map();     // (no internet: asked again the next time)
  } finally {
    clearTimeout(timer);
  }
}

/** The page of the sefer called any of `names`, or null. Never rejects. */
export async function ourPageOf(names) {
  const wanted = names.filter(Boolean);
  if (!wanted.length) { return null; }
  const slugs = await engineList();
  const name = wanted.find(n => slugs.has(n));
  return name ? `${ENGINE_URL}?s=${slugs.get(name)}` : null;
}
