"""The files of "Rashi inside the Gemara" (reader/rashiInside.js), from the website team's data:
    python -X utf8 tools/rashi-inside/build.py [out folder, build/rashi-inside]
Reads (only) RASHI_INLINE (Sofer/data/rashi_inline_site, what the website shows: corrected/ and vilna/, <masechta>.json.gz) and the library's
Bavli. Writes <Masechta>.<version>.zip, each with <Masechta>.<version>.json: {"sources", "amudim": {"2a": [html, ...]}}.
An amud whose lines are not the Gemara's own passages (another number of them, or other words) is left out and listed:
the app then shows it without Rashi, never with Rashi on the wrong passage."""
import gzip, html, json, os, re, sys, zipfile
from pathlib import Path

DATA = Path(os.environ.get("RASHI_INLINE", "C:/Users/morde/Sofer/data/rashi_inline_site"))
BAVLI = Path(os.environ.get("SOFER_LIBRARY", "C:/Users/morde/SoferShared/library")) / "sefaria-export/json/Talmud/Bavli"
OUT = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).parents[2] / "build/rashi-inside")
TAGS = re.compile(r"</?span(?: class=\"r\")?>|</?b>|<img [^<>]*src=\"data:image/[^<>]*>")


def pairs(line):
    line = re.sub(r'<span class="r">.*?</span>', " ", line, flags=re.S)
    s = re.sub(r"[^א-ת]", "", html.unescape(re.sub(r"<[^>]*>", "", line)))
    return {s[i:i + 2] for i in range(len(s) - 1)}


def fits(lines, own):
    if len(lines) != len(own):
        return f"{len(lines)} lines, the Gemara has {len(own)}"
    a, b = [pairs(x) for x in lines], [pairs(x) for x in own]
    same = lambda x, y: len(x & y) / max(1, min(len(x), len(y)))
    for i, x in enumerate(a):
        # (moved by one: far more like the passage beside it than its own; the censor's words and abbreviations are not that)
        near = [b[j] for j in (i - 1, i + 1) if 0 <= j < len(b)]
        if len(x) > 12 and same(x, b[i]) < 0.35 and any(len(y) > 12 and same(x, y) > 0.6 for y in near):
            return f"line {i + 1} is another passage's"
    return None


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    folders = {p.parent.parent.name: p for p in BAVLI.rglob("Hebrew/merged.json") if "ommentar" not in str(p)}
    total = left = 0
    for version in ("vilna", "corrected"):
        for f in sorted((DATA / version).glob("*.json.gz")):
            d = json.loads(gzip.decompress(f.read_bytes()))
            m = d["masechta"]
            own = json.loads(folders[m].read_text(encoding="utf-8"))["text"]
            amudim = {}
            for amud, lines in d["amudim"].items():
                n = (int(amud[:-1]) - 1) * 2 + (amud[-1] == "b")
                why = fits(lines, own[n] if n < len(own) else [])
                odd = [t for x in lines for t in re.findall(r"<[^>]*>", x) if not TAGS.fullmatch(t)]
                if odd:
                    raise SystemExit(f"{version} {m} {amud}: a tag the app does not know: {odd[0][:80]}")
                if why:
                    left += 1
                    print(f"left out: {version} {m} {amud}: {why}")
                else:
                    amudim[amud] = lines
            total += len(amudim)
            name = f"{m.replace(' ', '_')}.{version}"
            with zipfile.ZipFile(OUT / f"{name}.zip", "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
                info = zipfile.ZipInfo(f"{name}.json", (2026, 1, 1, 0, 0, 0))
                info.compress_type = zipfile.ZIP_DEFLATED
                z.writestr(info, json.dumps({"sources": d["sources"], "amudim": amudim}, ensure_ascii=False, separators=(",", ":")))
    size = sum(p.stat().st_size for p in OUT.glob("*.zip"))
    print(f"{total} amudim, {left} left out, {size / 1e6:.1f} MB in {OUT}")


main()
