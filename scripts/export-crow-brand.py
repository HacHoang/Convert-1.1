"""Export launcher sizes and a downloadable zip from the rendered crow PNG."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
BRAND = ROOT / 'public' / 'assets' / 'brand'
SOURCE = BRAND / 'crow-app-icon.png'

with Image.open(SOURCE) as original:
    icon = original.convert('RGB')
    if icon.size != (512, 512):
        raise SystemExit(f'Expected 512×512 icon, got {icon.size}')
    for size in (32, 48, 64, 96, 128, 192, 256):
        icon.resize((size, size), Image.Resampling.LANCZOS).save(BRAND / f'crow-app-icon-{size}.png')
    icon.save(BRAND / 'crow-app-icon.ico', sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])

archive = ROOT / 'docs' / 'crow-logo-kit.zip'
with ZipFile(archive, 'w', ZIP_DEFLATED) as bundle:
    for item in sorted(BRAND.rglob('*')):
        if item.is_file():
            bundle.write(item, item.relative_to(BRAND))
print(f'Exported icon sizes and {archive}')
