# Static TTFs for the PDF report (pdf-lib cannot embed variable or split fonts): the app's own Inter and JetBrains
# Mono (OFL 1.1, no reserved names), latin + latin-ext merged, then pinned to one weight. Run: python3 brand/build/pdf_fonts.py
# Needs fontTools and brotli. "≤" is not in these subsets: the PDF writes "max." instead.
import sys
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.merge import Merger
import os
HERE = os.path.dirname(os.path.abspath(__file__))
src = os.path.join(HERE, "../../app/public/fonts/")
out_dir = os.path.join(src, "pdf/")
tmp = os.environ.get("TMPDIR", "/tmp") + "/"
def build(family, weight, out):
    parts = []
    for sub in ("latin", "latin-ext"):
        f = TTFont(src + f"{family}-{sub}-wght-normal.woff2")
        f = instancer.instantiateVariableFont(f, {"wght": weight})
        f.flavor = None
        p = tmp + f"{family}-{sub}-{weight}.ttf"
        f.save(p)
        parts.append(p)
    m = Merger().merge(parts)
    out = out_dir + out
    m.save(out)
    cmap = TTFont(out).getBestCmap()
    print(out, all(ord(c) in cmap for c in "ăâîșțĂÂÎȘȚ≤·–"), [c for c in "ăâîșțĂÂÎȘȚ≤·–" if ord(c) not in cmap])
build("inter", 400, "Inter-Regular.ttf")
build("inter", 700, "Inter-Bold.ttf")
build("jetbrains-mono", 400, "JetBrainsMono-Regular.ttf")
