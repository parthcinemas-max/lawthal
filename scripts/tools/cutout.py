"""Cut the main subject out of licensed photos, for the front page's cut-out style
(the subject sits straight on the page with no frame, as in the reference front page).

    pip install "rembg[cpu]" pillow
    python3 scripts/tools/cutout.py media/originals media/web 134477298 212881840 ...

For each id, reads media/originals/AdobeStock_<id>.jpg and writes media/web/<id>-cut.webp
(transparent background, trimmed to the subject). Check every result by eye before marking the image
"cutout": true in media/library.json: scenes such as skylines, ports or server rooms have no single
subject and do not cut out cleanly; only objects with a clear outline do.
"""
import os
import sys

from PIL import Image
from rembg import new_session, remove

src, out, ids = sys.argv[1], sys.argv[2], sys.argv[3:]
session = new_session("isnet-general-use")
for id_ in ids:
    im = Image.open(os.path.join(src, f"AdobeStock_{id_}.jpg")).convert("RGB")
    im.thumbnail((1800, 1800))
    cut = remove(im, session=session, post_process_mask=True)
    box = cut.split()[-1].point(lambda v: 255 if v > 24 else 0).getbbox()
    if not box:
        print(id_, "no subject found")
        continue
    pad = 12
    box = (max(0, box[0] - pad), max(0, box[1] - pad), min(cut.width, box[2] + pad), min(cut.height, box[3] + pad))
    cut = cut.crop(box)
    cut.thumbnail((1400, 1400))
    path = os.path.join(out, f"{id_}-cut.webp")
    cut.save(path, "WEBP", quality=88, method=6)
    print(id_, f"{cut.width}x{cut.height}", f"{os.path.getsize(path) // 1024} KB")
