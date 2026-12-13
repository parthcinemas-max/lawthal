"""Grade licensed originals for the web: cinematic, on pure black.

    python3 scripts/tools/grade_images.py media/originals media/web

The site is black, so every photograph should read as a lit subject on a black ground. The grade crushes
the near-blacks to pure black, adds a film contrast curve, warms the highlights a touch, keeps colour rich,
and fades the edges to black (a soft vignette) so the picture melts into the page. Dark, low-key originals
need very little; it cannot turn a bright scene black, so license subjects shot on black in the first place.
Writes <id>.jpg (1600px) and <id>-sq.jpg (420px square). An image marked "flip": true in
media/library.json is mirrored, so that its subject sits on the right, clear of the headline.
"""
import sys, glob, os, json
from PIL import Image, ImageEnhance, ImageFilter, ImageOps, ImageStat

src, out = sys.argv[1], sys.argv[2]
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FLIP = {e["id"] for e in json.load(open(os.path.join(ROOT, "media", "library.json"))) if e.get("flip")}
clamp = lambda v: max(0, min(255, round(v)))

def curve(f):
    return [clamp(f(i / 255) * 255) for i in range(256)]

def grade(im):
    # Crush near-blacks to pure black and add a film S-curve.
    def tone(x):
        x = max(0.0, (x - 0.045) / 0.955)
        return x + 0.16 * (x - 0.5) * (1 - abs(2 * x - 1))
    r = curve(lambda x: tone(x) + 0.025 * x * x)                      # warm highlights
    g = curve(lambda x: tone(x) + 0.008 * x * x)
    b = curve(lambda x: tone(x) - 0.02 * x * x)
    im = im.point(r + g + b)
    im = ImageEnhance.Color(im).enhance(1.12)
    # Edges fade to black.
    w, h = im.size
    m = Image.radial_gradient("L").resize((w, h))                    # 0 centre .. 255 corners
    m = m.point(lambda v: 255 - min(255, max(0, round((v - 120) * 1.7))))
    im = Image.composite(im, Image.new("RGB", (w, h)), m)
    return im.filter(ImageFilter.UnsharpMask(radius=1.2, percent=55, threshold=3))

for f in sorted(glob.glob(f"{src}/*.jpg")):
    sid = os.path.basename(f).replace("AdobeStock_", "").replace(".jpg", "")
    im = Image.open(f).convert("RGB")
    im.thumbnail((1600, 1600), Image.LANCZOS)
    if sid in FLIP:
        im = ImageOps.mirror(im)
    im = grade(im)
    im.save(f"{out}/{sid}.jpg", quality=80, optimize=True, progressive=True)
    ImageOps.fit(im, (420, 420), Image.LANCZOS).save(f"{out}/{sid}-sq.jpg", quality=78, optimize=True)
    print(sid, im.size)
