# Converts the original art in ../xmas card into web-sized WebP layers (no recolouring).
import os
from PIL import Image
SRC = os.path.join(os.path.dirname(__file__), '..', '..', 'xmas card')
OUT = os.path.join(os.path.dirname(__file__), '..', 'img')
jobs = {
  'paper-burgundy': ('Minimal Burgundy Christmas Paper with Corner Snowflakes-3.png', 1280, False),
  'paper-ivory':    ('Warm ivory stationery with faint snowflakes-1.png', 1280, False),
  'paper-champagne':('Pearlescent Champagne Christmas Paper-4.png', 1280, False),
  'bauble-burgundy':('Burgundy velvet snowflake bauble-2.png', 600, True),
  'bauble-gold':    ('Elegant champagne gold snowflake bauble-2.png', 600, True),
  'bauble-ivory':   ('Vintage Ivory Snowflake Bauble-1.png', 600, True),
  'star':           ('Champagne-gold embossed Christmas star-2.png', 700, True),
  'snowflake':      ('Frosted Ivory Snowflake Ornament-1.png', 300, True),
  'bells':          ('Antique Gold Jingle Bells with Burgundy Bow-4.png', 600, True),
  'gift':           ('Burgundy gift with gold bow-3.png', 800, True),
  'mistletoe':      ('Vintage mistletoe with burgundy bow-1.png', 900, True),
  'leaf':           ('Vintage olive mistletoe leaf-3.png', 400, True),
  'coupe':          ('Vintage champagne coupe with burgundy baubles-2.png', 900, False),
  'santa-recline':  ('Reclining vintage Santa sticker-3.png', 1200, False),
  'goblet':         ('Cranberry punch goblet with gold bow-4.png', 822, False),
  'santa-peek':     ('Vintage watercolor peeking Santa-1.png', 1053, False),
}
# Layered glass groups keep the full canvas (no crop) so coordinates match the originals,
# just scaled by a known factor (written to img/scales.txt).
with open(os.path.join(OUT, 'scales.txt'), 'w') as log:
  for name, (fn, w, crop) in jobs.items():
    im = Image.open(os.path.join(SRC, fn))
    if crop and im.mode == 'RGBA':
      im = im.crop(im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox())
    s = w / im.width
    im2 = im.resize((w, round(im.height * s)), Image.LANCZOS)
    q = 82 if im.mode == 'RGB' else 90
    im2.save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=q, method=6)
    log.write(f'{name} {im2.width}x{im2.height} scale={s:.4f}\n')
