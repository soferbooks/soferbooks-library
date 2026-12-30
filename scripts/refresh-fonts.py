"""Bring the app's copies of Sofer's fonts up to date with SoferShared\\fonts, the current copy of Sofer's fonts.

Owner, 2026-12-17: "Fonts: always the latest, with no special command" - every build first takes the newest fonts
(Antigravity's new fonts are installed in SoferShared\\fonts every night). Run by itself at the start of every
Android build (android/app/build.gradle, "refreshSoferFonts"); __tests__/fontsCurrent.test.js fails while a copy here
is behind, so stale fonts are never committed (the iPhone build, on GitHub, uses the committed copies).

The app's copies are not plain copies: tools/fonts/addShvaNaSequences.py (shva na and dagesh chazak on older phones) is
run on each. It moves no mark: where a dagesh stands is the font's own affair. (Until 2026-12-30 a second step,
centreDagesh.py of 2026-11-22, put the dagesh of Frank Sofer and Hadassah where the app thought best, and so undid
Antigravity's in every update; owner: "the app is supposed to redo the font every update, it hasnt in the last one".)
A copy is replaced only when the result differs from it.

    python scripts/refresh-fonts.py            bring them up to date (android and ios)
    python scripts/refresh-fonts.py --check    only say which differ (exit 1 if any)

Needs fontTools. Without SoferShared (a build on GitHub) it does nothing.
"""
from __future__ import annotations

import os
import shutil
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
SHARED = Path(os.environ.get("SOFER_SHARED", r"C:\Users\morde\SoferShared")) / "fonts"
COPIES = [HERE / "android" / "app" / "src" / "main" / "assets" / "fonts", HERE / "ios"]
# the app's file: SoferShared's
FONTS = {f"{name}{suffix}.ttf": f"{name}{src}.ttf"
         for name in ("FrankSofer", "VilnaSofer", "Hadassah", "MekorotRashi")
         for suffix, src in (("", ""), ("_bold", "-Bold"))}


def derived(source: Path, work: Path, name: str) -> bytes:
    """The font as the app ships it: SoferShared's, with the app's own step run on it."""
    sys.path.insert(0, str(HERE / "tools" / "fonts"))
    import addShvaNaSequences
    out = work / name
    shutil.copyfile(source, out)
    addShvaNaSequences.patch(out)
    # (saving stamps the time: the source's own kept, so the same font is the same file each time)
    from fontTools.ttLib import TTFont
    font = TTFont(out, recalcTimestamp=False)
    font["head"].modified = TTFont(source)["head"].modified
    font.save(out)
    return out.read_bytes()


def main() -> int:
    check = "--check" in sys.argv
    if not SHARED.is_dir():
        print(f"refresh-fonts: no {SHARED} here - the fonts committed are used")
        return 0
    stale = []
    with tempfile.TemporaryDirectory() as tmp:
        for name, src in FONTS.items():
            source = SHARED / src
            if not source.is_file():
                print(f"refresh-fonts: {src} is not in {SHARED}; {name} left as it is")
                continue
            new = derived(source, Path(tmp), name)
            for folder in COPIES:
                target = folder / name
                if target.is_file() and target.read_bytes() == new:
                    continue
                stale.append(target)
                if not check:
                    target.write_bytes(new)
    for t in stale:
        print(f"refresh-fonts: {'behind' if check else 'brought up to date'}: {t.relative_to(HERE)}")
    if not stale:
        print("refresh-fonts: the app's fonts are the current ones")
    return 1 if check and stale else 0


if __name__ == "__main__":
    sys.exit(main())
