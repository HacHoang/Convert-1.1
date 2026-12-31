"""Build the Hermes raven logo kit from the approved concept artwork.

Requires Pillow. The transparent mascot-master.png is the source artwork;
this script only composes sizes, lockups, and semantic UI badges.
"""
from pathlib import Path
from math import cos, sin, pi
from zipfile import ZipFile, ZIP_DEFLATED
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public' / 'assets' / 'hermes-raven'
OUT.mkdir(parents=True, exist_ok=True)
MASTER = Image.open(OUT / 'mascot-master.png').convert('RGBA')
INK = '#111724'
PAPER = '#EEE9DF'
GOLD = '#C7A15A'
PALE = '#F9F6EF'
BLUE = '#283455'
FONT = Path('C:/Windows/Fonts')


def font(size, bold=False, serif=False):
    path = FONT / ('georgiab.ttf' if serif else ('segoeuib.ttf' if bold else 'segoeui.ttf'))
    return ImageFont.truetype(str(path), size)


def portrait():
    # Crop to the face and caduceus; the lower body naturally runs off the tile.
    cut = MASTER.crop((240, 20, 1010, 1060))
    return cut.resize((950, 1283), Image.Resampling.LANCZOS)


def app_icon(background=PAPER):
    tile = Image.new('RGBA', (1024, 1024), background)
    bird = portrait()
    tile.alpha_composite(bird, ((1024 - bird.width) // 2, 95))
    return tile.convert('RGB')


primary = app_icon()
primary.save(OUT / 'app-icon-1024.png', optimize=True)
app_icon('#DDE5E7').save(OUT / 'app-icon-mist-1024.png', optimize=True)
for size in (32, 48, 64, 96, 128, 192, 256, 512):
    primary.resize((size, size), Image.Resampling.LANCZOS).save(OUT / f'app-icon-{size}.png', optimize=True)
primary.save(OUT / 'app-icon.ico', sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])


def letterspaced(draw, text, xy, fill, size=185, tracking=14):
    face = font(size, bold=True, serif=True)
    x, y = xy
    for char in text:
        draw.text((x, y), char, font=face, fill=fill, stroke_width=0)
        x += draw.textlength(char, font=face) + tracking


def lockup(dark=False):
    canvas = Image.new('RGBA', (1800, 500), (0, 0, 0, 0))
    # The paper tile keeps the dark raven legible on either surface.
    tile = primary.resize((390, 390), Image.Resampling.LANCZOS).convert('RGBA')
    mask = Image.new('L', tile.size)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, 389, 389), radius=76, fill=255)
    tile.putalpha(mask)
    canvas.alpha_composite(tile, (38, 55))
    draw = ImageDraw.Draw(canvas)
    letterspaced(draw, 'HERMES', (490, 122), PALE if dark else INK)
    return canvas


lockup().save(OUT / 'wordmark-light.png', optimize=True)
lockup(True).save(OUT / 'wordmark-dark.png', optimize=True)


def symbol(draw, kind, cx=416, cy=410):
    """Simple line icons inside a 76 px radius badge."""
    navy = INK
    line = 10
    def L(points, width=line):
        draw.line(points, fill=navy, width=width, joint='curve')
    if kind == 'reading':
        L([(cx-44, cy-28), (cx-9, cy-24), (cx, cy-15), (cx+9, cy-24), (cx+44, cy-28)])
        L([(cx-44, cy-28), (cx-44, cy+30), (cx-8, cy+25), (cx, cy+33), (cx+8, cy+25), (cx+44, cy+30), (cx+44, cy-28)])
        L([(cx, cy-15), (cx, cy+31)], 7)
    elif kind == 'translate':
        L([(cx-42, cy-17), (cx+38, cy-17), (cx+21, cy-33)])
        L([(cx+38, cy-17), (cx+21, cy-2)])
        L([(cx+42, cy+20), (cx-38, cy+20), (cx-21, cy+4)])
        L([(cx-38, cy+20), (cx-21, cy+36)])
    elif kind == 'batch':
        for dx, dy in ((-28, -31), (-9, -13), (10, 5)):
            draw.rounded_rectangle((cx+dx-21, cy+dy-22, cx+dx+25, cy+dy+29), radius=4, outline=navy, width=7)
    elif kind == 'dictionary':
        draw.ellipse((cx-37, cy-37, cx+13, cy+13), outline=navy, width=10)
        L([(cx+11, cy+10), (cx+38, cy+37)], 12)
    elif kind == 'save':
        L([(cx-30, cy-38), (cx+30, cy-38), (cx+30, cy+36), (cx, cy+16), (cx-30, cy+36), (cx-30, cy-38)])
    elif kind == 'success':
        L([(cx-39, cy+2), (cx-11, cy+30), (cx+42, cy-27)], 14)
    elif kind == 'attention':
        L([(cx, cy-38), (cx, cy+8)], 14)
        draw.ellipse((cx-7, cy+24, cx+7, cy+38), fill=navy)
    elif kind == 'library':
        for dx, h in ((-32, 62), (-5, 76), (24, 57)):
            draw.rounded_rectangle((cx+dx-8, cy+36-h, cx+dx+11, cy+36), radius=3, outline=navy, width=7)
        L([(cx-52, cy+43), (cx+51, cy+43)], 8)
    elif kind == 'settings':
        draw.ellipse((cx-25, cy-25, cx+25, cy+25), outline=navy, width=9)
        draw.ellipse((cx-8, cy-8, cx+8, cy+8), fill=navy)
        for i in range(8):
            a = 2*pi*i/8
            L([(cx+int(32*cos(a)),cy+int(32*sin(a))), (cx+int(46*cos(a)),cy+int(46*sin(a)))], 10)


BADGES = [
    ('01-neutral', 'Mặc định', None),
    ('02-reading', 'Đọc', 'reading'),
    ('03-translate', 'Dịch nhanh', 'translate'),
    ('04-batch', 'Dịch hàng loạt', 'batch'),
    ('05-dictionary', 'Tra từ', 'dictionary'),
    ('06-save', 'Lưu chương', 'save'),
    ('07-success', 'Hoàn tất', 'success'),
    ('08-attention', 'Chú ý', 'attention'),
    ('09-library', 'Thư viện', 'library'),
    ('10-settings', 'Cài đặt', 'settings'),
]
ICON_DIR = OUT / 'function-icons'
ICON_DIR.mkdir(exist_ok=True)
bird = portrait().resize((380, 514), Image.Resampling.LANCZOS)
for filename, _, kind in BADGES:
    canvas = Image.new('RGBA', (512, 512), (0, 0, 0, 0))
    canvas.alpha_composite(bird, (28, 24))
    if kind:
        draw = ImageDraw.Draw(canvas)
        draw.ellipse((338, 332, 494, 488), fill=PALE, outline=INK, width=9)
        symbol(draw, kind)
    canvas.save(ICON_DIR / f'{filename}.png', optimize=True)


def sheet():
    board = Image.new('RGB', (1600, 1080), '#E8E9E8')
    d = ImageDraw.Draw(board)
    d.text((52, 34), 'HERMES  /  THE RAVEN MESSENGER', font=font(40, True), fill=INK)
    d.text((54, 87), 'Quạ đen từ ảnh tham chiếu · Mũ có cánh · Quyền trượng Hermes', font=font(22), fill='#536073')
    d.rounded_rectangle((48, 136, 456, 579), radius=24, fill='white')
    board.paste(primary.resize((376, 376), Image.Resampling.LANCZOS), (64, 152))
    d.text((72, 541), '01  Icon ứng dụng', font=font(21, True), fill=INK)
    d.rounded_rectangle((476, 136, 966, 579), radius=24, fill='white')
    full = MASTER.copy()
    full.thumbnail((370, 370), Image.Resampling.LANCZOS)
    board.paste(full, (536+(370-full.width)//2, 152), full)
    d.text((500, 541), '02  Linh vật toàn thân', font=font(21, True), fill=INK)
    d.rounded_rectangle((986, 136, 1552, 349), radius=24, fill='white')
    light = lockup().resize((530, 147), Image.Resampling.LANCZOS)
    board.paste(light, (1005, 163), light)
    d.rounded_rectangle((986, 366, 1552, 579), radius=24, fill=INK)
    dark = lockup(True).resize((530, 147), Image.Resampling.LANCZOS)
    board.paste(dark, (1005, 394), dark)
    d.text((52, 620), 'BỘ ICON CHỨC NĂNG', font=font(30, True), fill=INK)
    for i, (filename, label, _) in enumerate(BADGES):
        x = 48+(i%5)*310
        y = 670+(i//5)*190
        d.rounded_rectangle((x, y, x+286, y+174), radius=18, fill='white')
        small = Image.open(ICON_DIR / f'{filename}.png').resize((135, 135), Image.Resampling.LANCZOS)
        board.paste(small, (x+13, y+8), small)
        d.text((x+150, y+58), label, font=font(17, True), fill=INK)
    return board


sheet().save(OUT / 'brand-sheet.png', optimize=True)

README = '''# Hermes raven logo kit

This version was rebuilt from the user's black raven reference. The illustration
keeps the raven's heavy beak, blue-black plumage, folded wings, tail and feet.
Hermes is represented by the winged cap and caduceus clasp.

## Files

- `mascot-master.png`: transparent full-body mascot, primary generated artwork.
- `concept-detailed.png`: more detailed alternate concept.
- `app-icon-1024.png`: primary square app icon with a warm paper background.
- `app-icon-mist-1024.png`: alternate cool background.
- `app-icon-{32,48,64,96,128,192,256,512}.png` and `app-icon.ico`: launcher sizes.
- `wordmark-light.png`, `wordmark-dark.png`: transparent horizontal lockups.
- `function-icons/`: ten transparent PNGs using the same raven portrait.
- `brand-sheet.png`: overview of the kit.

Source images are raster artwork. The derived icon sizes and sheets can be
regenerated with `python scripts/build-hermes-raven-kit.py` from the project root
(requires Pillow). This kit has not yet replaced the configured app icon.
'''
(OUT / 'README.md').write_text(README, encoding='utf-8')

archive = ROOT / 'docs' / 'hermes-raven-logo-kit.zip'
with ZipFile(archive, 'w', ZIP_DEFLATED) as z:
    for path in sorted(OUT.rglob('*')):
        if path.is_file() and path.name != 'app-icon-preview.png':
            z.write(path, path.relative_to(OUT))
print(f'Built {archive}')
