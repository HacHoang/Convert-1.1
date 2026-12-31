"""Export placement-specific Hermes logos from the approved vector master."""

from pathlib import Path
import sys
import xml.etree.ElementTree as ET


ROOT = Path(__file__).resolve().parents[1]
BRAND = ROOT / "public" / "assets" / "brand"
SOURCE = ROOT / "docs" / "hermes-raven-ip-logo" / "hermes-raven-logo.svg"
NS = "http://www.w3.org/2000/svg"
ET.register_namespace("", NS)


def make_transparent_svg(filename: str, outline_width: int) -> Path:
    root = ET.parse(SOURCE).getroot()
    paths = list(root)
    if paths[0].get("fill") != "#F7F2EA":
        raise ValueError("The master SVG no longer starts with its cream background")
    root.remove(paths[0])

    # A square crop keeps the entire raven while enlarging it within small UI slots.
    root.set("width", "512")
    root.set("height", "512")
    root.set("viewBox", "0 35 1160 1160")
    root.set("role", "img")
    root.set("aria-label", "Hermes raven holding a golden caduceus")

    # The black silhouette needs a narrow light keyline on dark taskbars and UI.
    # This path sits behind every original detail and leaves the canvas transparent.
    silhouette = paths[1]
    outline = ET.Element(f"{{{NS}}}path", {
        "d": silhouette.get("d", ""),
        "fill": "none",
        "stroke": "#F7F2EA",
        "stroke-width": str(outline_width),
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
    })
    root.insert(0, outline)

    output = BRAND / filename
    ET.ElementTree(root).write(output, encoding="unicode", xml_declaration=True)
    return output


BRAND.mkdir(parents=True, exist_ok=True)
ui = make_transparent_svg("hermes-raven-mark.svg", 35)
taskbar = make_transparent_svg("hermes-raven-taskbar.svg", 55)
print(f"UI: {ui}\nTaskbar: {taskbar}")

if "--ico-from-png" in sys.argv:
    from PIL import Image

    png = BRAND / "hermes-raven-taskbar.png"
    image = Image.open(png).convert("RGBA")
    if image.getpixel((0, 0))[3] != 0:
        raise ValueError("Taskbar PNG must have a transparent canvas")
    ico = BRAND / "hermes-raven-taskbar.ico"
    image.save(ico, format="ICO", sizes=[
        (16, 16), (24, 24), (32, 32), (48, 48),
        (64, 64), (128, 128), (256, 256),
    ])
    print(f"ICO: {ico}")
