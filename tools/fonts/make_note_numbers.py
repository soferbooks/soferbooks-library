"""NoteNumbers.ttf: the open commentary's numbers as a footnote's - small and raised (owner, 2026-12-15:
"above and small like a footnote is supposed to be"). React Native cannot raise a piece of text inside a
line, so the letters themselves are small and raised, the text's own size and line height kept.

Miriam Libre's bold (SIL Open Font License 1.1), its Hebrew letters, digits and punctuation only, at 58%
and raised; renamed, as a changed version should be. Run from the repository's root.
"""
import shutil
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.subset import Subsetter, Options
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.transformPen import TransformPen

SCALE, TOP, NARROW = 0.58, 800, 45     # (TOP: where a letter's top comes, of 1000 a line's letter; NARROW: U+202F's width)
A = 'android/app/src/main/assets/fonts/'
f = TTFont(A + 'MiriamLibre-Regular.ttf')
f = instantiateVariableFont(f, {'wght': 700}, inplace=False)
opts = Options(); opts.layout_features = []; opts.name_IDs = ['*']; opts.notdef_outline = True; opts.hinting = False
keep = [0x20, *range(0x21, 0x7F), *range(0x5D0, 0x5EB), 0x5F3, 0x5F4, 0x2013, 0xB0]
s = Subsetter(opts); s.populate(unicodes=keep); s.subset(f)
gs, glyf, hmtx = f.getGlyphSet(), f['glyf'], f['hmtx']
cmap = f.getBestCmap()
height = glyf[cmap[0x5D0]].yMax
up = TOP - height * SCALE
new = {}
for name in f.getGlyphOrder():
    pen = TTGlyphPen(None)
    from fontTools.pens.recordingPen import DecomposingRecordingPen
    rec = DecomposingRecordingPen(gs); gs[name].draw(rec)
    rec.replay(TransformPen(pen, (SCALE, 0, 0, SCALE, 0, up)))
    new[name] = pen.glyph()
for name, g in new.items():
    glyf[name] = g
    w, _ = hmtx[name]
    g.recalcBounds(glyf)
    hmtx[name] = (round(w * SCALE), getattr(g, 'xMin', 0) or 0)
space = cmap[0x20]
order = f.getGlyphOrder() + ['narrow']
f.setGlyphOrder(order); glyf['narrow'] = TTGlyphPen(None).glyph(); hmtx['narrow'] = (NARROW, 0)
for t in f['cmap'].tables:
    if t.isUnicode(): t.cmap[0x202F] = 'narrow'; t.cmap[0x26AC] = cmap[0xB0]
for tag in ('GSUB', 'GPOS', 'GDEF', 'STAT', 'avar', 'HVAR', 'MVAR'):
    if tag in f: del f[tag]
n = f['name']; lic = n.getDebugName(0)
n.names = []
for i, v in {0: lic + '. Changed (reduced, raised) and renamed for SoferBooks, 2026.', 1: 'NoteNumbers', 2: 'Regular', 3: 'NoteNumbers 1.0',
             4: 'NoteNumbers', 5: 'Version 1.0', 6: 'NoteNumbers',
             13: 'This Font Software is licensed under the SIL Open Font License, Version 1.1.', 14: 'https://scripts.sil.org/OFL'}.items():
    n.setName(v, i, 3, 1, 0x409); n.setName(v, i, 1, 0, 0)
f['OS/2'].usWeightClass = 400; f['OS/2'].fsSelection = 0x40; f['head'].macStyle = 0
f.save(A + 'NoteNumbers.ttf'); shutil.copy(A + 'NoteNumbers.ttf', 'ios/NoteNumbers.ttf')
print('letter', height, 'raised', round(up), 'digits top', glyf[cmap[0x31]].yMax)
