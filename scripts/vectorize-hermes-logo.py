"""Flatten the approved Hermes raven concept and trace it into a real SVG."""

from pathlib import Path

import cv2
import numpy as np
import vtracer


ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "docs" / "hermes-raven-ip-logo"
SOURCE = ASSETS / "hermes-crow-holding-caduceus-mature.png"
FLAT = ASSETS / "hermes-raven-logo-flat.png"
VECTOR = ASSETS / "hermes-raven-logo.svg"

src = cv2.imread(str(SOURCE), cv2.IMREAD_COLOR)
if src is None:
    raise FileNotFoundError(SOURCE)

blue, green, red = (src[:, :, i].astype(np.int16) for i in range(3))
light = cv2.cvtColor(src, cv2.COLOR_BGR2GRAY)

# ImageGen softened the supposedly flat colors. Collapse those pixels onto a
# small deliberate brand palette before tracing; all output paths remain vector.
cream = np.array([0xEA, 0xF2, 0xF7], dtype=np.uint8)  # BGR #F7F2EA
black = np.array([0x08, 0x09, 0x0B], dtype=np.uint8)  # #0B0908
gold = np.array([0x22, 0xC1, 0xF6], dtype=np.uint8)   # #F6C122
slate = np.array([0x6D, 0x61, 0x5E], dtype=np.uint8)  # #5E616D
highlight = np.array([0xBE, 0xBC, 0xBB], dtype=np.uint8)
white = np.array([0xFF, 0xFF, 0xFF], dtype=np.uint8)

flat = np.empty_like(src)
flat[:] = cream
foreground = light < 216
flat[foreground] = black

# Gold has a warm red/green bias; slate has a cool blue bias. These distinctions
# keep antialiased crow edges from becoming spurious grey contours.
gold_mask = (red - green > 24) & (green - blue > 31) & (red > 95)
slate_mask = (blue - red > 4) & (light > 43) & (light < 205)
highlight_mask = slate_mask & (light > 142)
white_mask = (light > 216) & (abs(red - green) < 5) & (abs(green - blue) < 5)

flat[gold_mask] = gold
flat[slate_mask] = slate
flat[highlight_mask] = highlight
flat[white_mask] = white

# Eliminate isolated antialias flecks without changing significant shapes.
for color in (black, gold, slate, highlight, white):
    match = cv2.inRange(flat, color, color)
    count, labels, stats, _ = cv2.connectedComponentsWithStats(match)
    for index in range(1, count):
        if stats[index, cv2.CC_STAT_AREA] <= 3:
            flat[labels == index] = cream

cv2.imwrite(str(FLAT), flat)
vtracer.convert_file(
    str(FLAT),
    str(VECTOR),
    vtracer.Config(
        clustering="color-cluster",
        hierarchical="stacked",
        mode="spline",
        filter_speckle=4,
        color_precision=8,
        layer_difference=0,
        corner_threshold=55,
        length_threshold=3.0,
        splice_threshold=35,
        path_precision=2,
    ),
)
svg = VECTOR.read_text(encoding="utf-8")
svg = svg.replace('width="1254" height="1254"', 'width="1254" height="1254" viewBox="0 0 1254 1254"', 1)
VECTOR.write_text(svg, encoding="utf-8")
print(VECTOR)
