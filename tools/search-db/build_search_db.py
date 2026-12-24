"""Build the app's search databases (searchDb.js) from the hosted search lines.

One SQLite file per shard of the library release (the same shards as its search-<id>.zip): the words of every
segment in an FTS5 index with no text of its own - what a result shows is read from the book on the phone. About a
third of the size of the search lines, and a search takes milliseconds instead of reading whole books.

Reads (never writes) SoferShared: <work>/_search_hosted (openly licensed versions only, made by Sofer's
build_sefaria_packs.py) and <work>/core/packages.json; the shards are split by Sofer's own make_shards.

    python tools/search-db/build_search_db.py --out build/search-db [--shards liturgy,kabbalah]

Writes search-<id>.db.zip (holding searchdb/<id>.db) and search-db.json, which the app reads:
    {"format": 1, "shards": {"<id>": {"name", "size", "sha256", "bytes", "books"}}, "packages": {"<PACKAGE>": [ids]}}
"""
import argparse
import hashlib
import json
import re
import sqlite3
import sys
import time
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
WORK = Path(r"C:\Users\morde\SoferShared\library-app\sefaria-packs")
SOFER_TOOLS = Path(r"C:\Users\morde\Sofer\scripts\library_app")
FORMAT = 2          # (2: book.ref and heRef, 2026-12-24. The app before that reads only 1 and leaves these files alone)
SCHEMA = json.loads((HERE / "schema.json").read_text(encoding="utf-8"))["statements"]

# (the same as searchDb.js searchText; both are held to tools/search-db/cases.json)
_POINTS = re.compile("[\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7\u00ad\u034f\u200b-\u200f\u202a-\u202e\u2060\ufeff]")
_QUOTES = re.compile("[\u05f3\u05f4'\"\u2018\u2019\u201c-\u201e]")
_NUMBERED = re.compile(r"^(.*):(\d+)$", re.S)


def search_text(text: str) -> str:
    return _QUOTES.sub("", _POINTS.sub("", text.replace("\u05be", " ")))


for _c in json.loads((HERE / "cases.json").read_text(encoding="utf-8")):
    assert search_text(_c["text"]) == _c["search"], _c


def library_order() -> dict:
    """{title: its place}: main texts before commentaries, then the library's own order."""
    toc = json.loads((HERE.parents[1] / "android/app/src/main/assets/sources/toc.json").read_text(encoding="utf-8"))
    out = {}

    def walk(items):
        for x in items:
            if "contents" in x:
                walk(x["contents"])
            elif x.get("title"):
                dep = bool(x.get("dependence")) or any("Commentar" in c for c in x.get("categories") or [])
                out.setdefault(x["title"], (dep, len(out)))
    walk(toc)
    return out


class Writer:
    """Adds books' lines to an open database (searchDb.js addLines does the same on the phone)."""

    def __init__(self, db):
        self.db, self.row, self.versions, self.cur = db, 0, {}, None

    def version(self, lang, title):
        key = (lang, title)
        if key not in self.versions:
            self.versions[key] = self.db.execute("INSERT INTO ver(lang,title) VALUES(?,?)", key).lastrowid
        return self.versions[key]

    def book(self, title, lines):
        book = self.db.execute("INSERT INTO book(title,kind,first) VALUES(?,'h',?)", (title, self.row + 1)).lastrowid
        self.cur, rows, secs = None, [], []
        for line in lines:
            f = line.rstrip("\n").split("\t")
            if len(f) < 5:
                continue
            ref, he, lang, vtitle, text = f[:5]
            m, h = _NUMBERED.match(ref), _NUMBERED.match(he)
            if m and h and m[2] == h[2]:
                base, hbase, n = m[1], h[1], int(m[2])
            else:
                base, hbase, n = ref, he, 0
            self.row += 1
            ver = self.version(lang, vtitle)
            here = (base, hbase, ver)
            if not (self.cur and n and self.cur[0] == here and self.cur[1] + 1 == n):
                secs.append((self.row, book, base, hbase, n, ver))
            self.cur = (here, n)
            rows.append((self.row, search_text(text)))
        ref0, he0 = common_start([s[2] for s in secs]), common_start([s[3] for s in secs])      # (searchDb.js commonStart)
        self.db.executemany("INSERT INTO sec(first,book,ref,heRef,n,ver) VALUES(?,?,?,?,?,?)",
                            [(f, b, r[len(ref0):], h[len(he0):], n, v) for f, b, r, h, n, v in secs])
        self.db.executemany("INSERT INTO t(rowid,x) VALUES(?,?)", rows)
        self.db.executemany("INSERT INTO bookver(book,ver) VALUES(?,?)", {(book, x[5]) for x in secs})
        self.db.execute("UPDATE book SET last=?, ref=?, heRef=? WHERE id=?", (self.row, ref0, he0, book))
        return len(rows)


def common_start(items):
    """What all of them begin with."""
    if not items:
        return ""
    a, b, n = min(items), max(items), 0
    while n < min(len(a), len(b)) and a[n] == b[n]:
        n += 1
    return a[:n]


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while b := f.read(1 << 20):
            h.update(b)
    return h.hexdigest()


def build(sid, titles, hosted, out, fs_name):
    path = out / f"{sid}.db"
    path.unlink(missing_ok=True)
    db = sqlite3.connect(path)
    db.execute("PRAGMA journal_mode=OFF")
    db.execute("PRAGMA synchronous=OFF")
    for s in SCHEMA:
        db.execute(s.replace("CONTENTLESS", "columnsize=0"))
    w, books = Writer(db), 0
    for t in titles:
        src = hosted / f"{fs_name(t)}.txt"
        if src.is_file() and src.stat().st_size:
            with open(src, encoding="utf-8", newline="\n") as f:
                books += 1 if w.book(t, f) else 0
    db.execute("DROP INDEX sec_book")      # (only for taking a book out, which is not done here)
    db.execute("INSERT INTO t(t) VALUES('optimize')")
    db.commit()
    db.execute("VACUUM")
    assert db.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
    db.close()
    zpath = out / f"search-{sid}.db.zip"
    with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        z.write(path, f"searchdb/{sid}.db")
    entry = {"name": zpath.name, "size": zpath.stat().st_size, "sha256": sha256(zpath), "bytes": path.stat().st_size,
             "books": books, "segments": w.row}
    path.unlink()
    return entry


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", type=Path, default=WORK)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--shards", default="")
    a = ap.parse_args()
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(SOFER_TOOLS))
    from build_sefaria_packs import fs_name, make_shards
    packages = json.loads((a.work / "core/packages.json").read_text(encoding="utf-8"))
    dates = json.loads((a.work / "core/last_updated.json").read_text(encoding="utf-8")).get("titles") or {}
    shards = make_shards(packages, sorted(dates))
    order = library_order()
    a.out.mkdir(parents=True, exist_ok=True)
    mpath = a.out / "search-db.json"
    manifest = json.loads(mpath.read_text(encoding="utf-8")) if mpath.is_file() else {"format": FORMAT, "shards": {}}
    pk = {}
    for sid, s in shards.items():
        for p in [*s["packages"], "COMPLETE LIBRARY"]:
            if sid not in pk.setdefault(p, []):
                pk[p].append(sid)
    manifest["packages"] = pk
    only = set(filter(None, a.shards.split(",")))
    for sid, s in shards.items():
        if only and sid not in only:
            continue
        t = time.time()
        titles = sorted(s["titles"], key=lambda x: order.get(x, (True, len(order))))
        manifest["shards"][sid] = e = build(sid, titles, a.work / "_search_hosted", a.out, fs_name)
        mpath.write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"{sid}: {e['books']} books, {e['segments']:,} segments, {e['bytes'] / 1e6:.0f} MB "
              f"({e['size'] / 1e6:.0f} zipped), {time.time() - t:.0f} s", flush=True)


if __name__ == "__main__":
    main()
