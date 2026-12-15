"""When each of the library's sefarim is from -> search/bookYears.json, for the library's chronological order
(owner, 2026-12-15: "can there be an option for it to be chronological (like we have for the site)").

The site's own rule (Sofer src/sofer/mg_books.py _lived_or_dated, author_years.py): by the year the author was
BORN; with only a death year, that less 70; with no author's years, the year the sefer was composed less 70; then its
era less 70; then the shelf it is on (Rishonim, Acharonim, Modern). Reads, and never writes, SoferShared\\library
(Sefaria's schemas: authors, compDate, era) and the site's table of years checked by hand.

    python tools/library-export/build_book_years.py

Written by the commentary's name where all its sefarim have one year ("Rashi": 1040), by title for the rest.
The sefarim of Tanach, Mishnah, Gemara ... themselves have no year: they keep their own order (bookOrder.js)."""
import glob, json, os, re, sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LIBRARY = Path(os.environ.get("SOFER_LIBRARY", r"C:\Users\morde\SoferShared\library"))
SITE = Path(os.environ.get("SOFER_SITE", r"C:\Users\morde\Sofer")) / "src/sofer/data"
PERIOD = [(re.compile("Geonim"), 900), (re.compile("Rishonim"), 1400), (re.compile("Acharonim"), 1800), (re.compile("Modern"), 1980)]
NOISE = re.compile(r"[֑-׉\"'׳״”“,.()\[\]]")
key = lambda n: re.sub(r"\s+", " ", NOISE.sub("", n or "").replace("־", " ")).strip().lower()
num = lambda v: int(v) if re.fullmatch(r"-?\d+", str(v if v is not None else "")) else None


def born(rec):
    b, d = num(rec.get("birth")), num(rec.get("death"))
    return b if b is not None else d - 70 if d is not None else None


names, titles = {}, {}
for rec in json.loads((SITE / "author_years_sefaria.json").read_text(encoding="utf8")).values():
    if born(rec) is not None:
        for n in rec.get("names", ()):
            names.setdefault(key(n), born(rec))
for rec in json.loads((SITE / "author_years.json").read_text(encoding="utf8"))["authors"]:
    if born(rec) is not None:
        names.update({key(n): born(rec) for n in rec.get("names", ())})
        titles.update({key(t): born(rec) for t in rec.get("titles", ())})

schemas, bad = {}, 0
for f in glob.glob(str(LIBRARY / "sefaria-export/schemas/*.json")):
    try:
        s = json.load(open(f, encoding="utf8"))
        schemas[s["title"]] = s
    except Exception:
        bad += 1

eras = {}                        # (an era's year: the middle one of its sefarim that have a date)
by_era = defaultdict(list)
for s in schemas.values():
    c = s.get("compDate")
    c = c[0] if isinstance(c, list) and c else c
    if num(c) is not None and isinstance(s.get("era"), str):
        by_era[s["era"]].append(num(c))
for e, ys in by_era.items():
    eras[e] = sorted(ys)[len(ys) // 2]

why = Counter()


def year(title, he, path):
    s = schemas.get(title, {})
    ys = [y for a in s.get("authors") or () if isinstance(a, dict) for y in [next((names[key(n)] for n in (a.get("en"), a.get("he")) if key(n) in names), None)] if y is not None]
    if ys:
        why["author"] += 1
        return min(ys)
    for t in (title, he):
        base = re.sub(r"\s*\(.*\)$", "", re.split(r" on | על ", t or "", maxsplit=1)[0])
        for k in (key(t), key(base)):
            if k and k in titles:
                why["by hand"] += 1
                return titles[k]
    c = s.get("compDate")
    c = c[0] if isinstance(c, list) and c else c
    if num(c) is not None:
        why["composed"] += 1
        return num(c) - 70
    if s.get("era") in eras:
        why["era"] += 1
        return eras[s["era"]] - 70
    for r, y in PERIOD:
        if any(r.search(p) for p in path):
            why["shelf"] += 1
            return y - 70
    why["none"] += 1
    return None


CORE = {"Tanakh", "Mishnah", "Bavli", "Yerushalmi", "Tosefta"}
books = []


def walk(items, path):
    for i in items:
        if "contents" in i:
            walk(i["contents"], path + [i["category"]])
        elif not (i.get("corpus") in CORE or (path[0] == "Tanakh" and path[1] in ("Torah", "Prophets", "Writings"))):
            books.append((i["title"], i.get("collectiveTitle"), year(i["title"], i.get("heTitle"), path), path))


walk(json.load(open(ROOT / "ios/sources/toc.json", encoding="utf8")), [])
same = defaultdict(set)
for t, c, y, _ in books:
    if c:
        same[c].add(y)
out = {}
for t, c, y, _ in books:
    if y is not None:
        out[c if c and len(same[c]) == 1 else t] = y
by_year = defaultdict(list)
for t, y in out.items():
    by_year[y].append(t)
(ROOT / "search/bookYears.json").write_text(json.dumps({str(y): sorted(by_year[y]) for y in sorted(by_year)}, ensure_ascii=False, indent=0) + "\n", encoding="utf8", newline="\n")
sys.stdout.reconfigure(encoding="utf8")
print(len(books), "sefarim,", len(out), "names;", dict(why), "; unreadable schemas:", bad, "; eras:", eras)
print("no year:", [t for t, c, y, _ in books if y is None][:60])
