"""New search files against the ones published before: the same words at the same places, every ref whole and the same. A new file that is the same
names the old one in search-db.json ("same"), so a phone that has the old one does not download it again (searchDbPacks.js).
    python tools/search-db/compare.py build/search-db build/search-db-2"""
import json, sqlite3, sys, tempfile, zipfile
from pathlib import Path

old, new = Path(sys.argv[1]), Path(sys.argv[2])
A, B = (json.loads((d / "search-db.json").read_text(encoding="utf-8")) for d in (old, new))
assert A["packages"] == B["packages"] and set(A["shards"]) == set(B["shards"]), "not the same shelves"
size = lambda m, k: sum(s[k] for s in m["shards"].values()) / 1e6


def rows(db):
    named = any(c[1] == "heRef" for c in db.execute("PRAGMA table_info(book)"))
    a, b = ("coalesce(k.ref,'')||s.ref", "coalesce(k.heRef,'')||s.heRef") if named else ("s.ref", "s.heRef")
    return db.execute(f"SELECT s.first,k.title,{a},{b},s.n,v.lang,v.title FROM sec s CROSS JOIN book k ON k.id=s.book JOIN ver v ON v.id=s.ver ORDER BY s.first")


bad = 0
for sid in A["shards"]:
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as t:
        dbs = []
        for i, d in enumerate((old, new)):
            zipfile.ZipFile(d / f"search-{sid}.db.zip").extractall(f"{t}/{i}")
            dbs.append(sqlite3.connect(f"{t}/{i}/searchdb/{sid}.db"))
        a, b = dbs
        same = rows(a).fetchall() == rows(b).fetchall()
        words = all(x.execute("SELECT count(*) FROM t_data").fetchone() for x in dbs) and all(
            p == q for p, q in zip(a.execute("SELECT id,block FROM t_data ORDER BY id"), b.execute("SELECT id,block FROM t_data ORDER BY id"))
        ) and a.execute("SELECT count(*) FROM t_data").fetchone() == b.execute("SELECT count(*) FROM t_data").fetchone()
        bad += not (same and words)
        if same and words and A["shards"][sid]["sha256"] != B["shards"][sid]["sha256"]:
            B["shards"][sid]["same"] = sorted({A["shards"][sid]["sha256"], *A["shards"][sid].get("same", [])})
        print(sid, "same" if same and words else f"DIFFERENT (refs {same}, words {words})", flush=True)
        [x.close() for x in dbs]
print(f"on the phone {size(A, 'bytes'):.0f} MB -> {size(B, 'bytes'):.0f}; download {size(A, 'size'):.0f} -> {size(B, 'size'):.0f}")
(new / "search-db.json").write_text(json.dumps(B, ensure_ascii=False, indent=1), encoding="utf-8")
sys.exit(bool(bad))
