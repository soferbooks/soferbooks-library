"""The Gemara labels' files (tools/gemara-labels/files) as the one zip the app downloads (reader/gemaraLabelsPrefs.js):
    python tools/gemara-labels/pack.py      -> build/gemara-labels/gemara-labels.zip
The same files give the same zip. sages.txt is last: where it is unpacked, all are."""
import zipfile
from pathlib import Path

HERE = Path(__file__).parent
OUT = HERE.parents[1] / "build/gemara-labels/gemara-labels.zip"
OUT.parent.mkdir(parents=True, exist_ok=True)
files = sorted((HERE / "files").glob("*.txt"), key=lambda f: (f.stem == "sages", f.name))
with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for f in files:
        info = zipfile.ZipInfo(f.name, (2026, 1, 1, 0, 0, 0))
        info.compress_type = zipfile.ZIP_DEFLATED
        z.writestr(info, f.read_bytes(), compresslevel=9)
print(len(files), "files", OUT.stat().st_size, "bytes")
