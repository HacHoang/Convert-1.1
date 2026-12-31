"""Build the Hermes crow identity from one shared vector mark."""
from pathlib import Path
from html import escape

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public' / 'assets' / 'brand'
OUT.mkdir(parents=True, exist_ok=True)

INK = '#151D22'
TEAL = '#376D72'
MIST = '#DCEDEA'
IVORY = '#F5F1E8'
GOLD = '#D5B36A'


def crow(body=INK, wing=TEAL, eye=MIST, emblem=GOLD):
    """A raven profile with a winged petasos cue for Hermes."""
    return f'''<g id="crow" fill="{body}">
  <path id="raven" d="M96 449c-4-81 28-150 83-189 15-35 11-70 39-105 30-40 85-62 137-51 55 12 92 48 95 91l47-1 12 11-29 10c-9 20-27 35-53 40l-10-21-24-11c-9 26-26 46-49 61l17 10-24 12 15 16-29 8c27 37 39 76 35 113Z"/>
</g>
<g id="hermes-wing" fill="{wing}">
  <path d="M269 132c-35-30-71-47-120-50 42-13 85-11 125 7-25-25-53-40-86-48 56-1 107 19 141 59l-60 32Z"/>
  <path d="M240 145c41-29 85-36 127-25l-4 14c-38-7-75 2-111 27Z"/>
</g>
<path id="flight-wing" d="M125 337c48-19 105-17 158 3l-35 24-21 29-36 9-15 24c-26-20-44-49-51-89Z" fill="{wing}"/>
<g id="caduceus" fill="none" stroke="{emblem}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">
  <path d="M254 355v75"/>
  <path d="M248 365c-12-20-27-25-45-23 9 18 24 27 45 29m12-6c12-20 27-25 45-23-9 18-24 27-45 29"/>
  <path d="M230 382c20-4 45 1 47 14-1 12-25 17-47 12"/>
</g>
<circle id="eye" cx="376" cy="177" r="9" fill="{eye}"/>'''


def svg(name, width, height, body, title):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" role="img" aria-label="{escape(title)}">{body}</svg>\n'


def write(name, data):
    (OUT / name).write_text(data, encoding='utf-8')


def icon(bg, title):
    return svg('icon', 512, 512, f'<rect width="512" height="512" fill="{bg}"/>{crow(eye=bg)}', title)


write('crow-app-icon.svg', icon(MIST, 'Hermes — icon quạ đen'))
write('crow-app-icon-ivory.svg', icon(IVORY, 'Hermes — icon quạ đen trên nền ngà'))
write('crow-mark-dark.svg', svg('mark', 512, 512, crow(eye=IVORY), 'Biểu tượng quạ đen Hermes'))
write('crow-mark-light.svg', svg('mark', 512, 512, crow(IVORY, '#89B9B8', INK), 'Biểu tượng quạ sáng Hermes'))
write('crow-mark-mono.svg', svg('mark', 512, 512, crow(INK, INK, IVORY, IVORY), 'Biểu tượng quạ đơn sắc Hermes'))

wordmark_style = 'font-family="Segoe UI, Arial, sans-serif" font-size="142" font-weight="750" letter-spacing="9"'
for mode, text_color, body_color, wing_color, eye_color in [
    ('light', INK, INK, TEAL, IVORY),
    ('dark', IVORY, IVORY, '#89B9B8', INK),
]:
    mark = f'<g transform="translate(28 6) scale(.42)">{crow(body_color, wing_color, eye_color)}</g>'
    word = f'<text x="250" y="213" fill="{text_color}" {wordmark_style}>HERMES</text>'
    write(f'hermes-lockup-{mode}.svg', svg('lockup', 1040, 260, mark + word, f'Hermes — logo ngang {mode}'))

sheet = [
    '<rect width="1200" height="790" fill="#EEF2F0"/>',
    '<text x="52" y="62" fill="#151D22" font-family="Segoe UI,Arial" font-size="32" font-weight="700">HERMES / QUẠ ĐEN</text>',
    '<text x="52" y="91" fill="#637471" font-family="Segoe UI,Arial" font-size="16">Quạ sứ giả · cánh mũ và quyền trượng của Hermes</text>',
    '<rect x="50" y="128" width="340" height="380" rx="22" fill="#FFFFFF"/>',
    '<rect x="74" y="151" width="292" height="292" rx="64" fill="#DCEDEA"/>',
    f'<g transform="translate(74 151) scale(.57)">{crow(eye=MIST)}</g>',
    '<text x="75" y="479" fill="#151D22" font-family="Segoe UI,Arial" font-size="18" font-weight="650">01  Icon app chính</text>',
    '<rect x="410" y="128" width="340" height="380" rx="22" fill="#FFFFFF"/>',
    '<rect x="434" y="151" width="292" height="292" rx="64" fill="#F5F1E8"/>',
    f'<g transform="translate(434 151) scale(.57)">{crow(eye=IVORY)}</g>',
    '<text x="435" y="479" fill="#151D22" font-family="Segoe UI,Arial" font-size="18" font-weight="650">02  Nền giấy ấm</text>',
    '<rect x="770" y="128" width="380" height="380" rx="22" fill="#151D22"/>',
    '<rect x="813" y="153" width="294" height="294" rx="64" fill="#293A3D"/>',
    f'<g transform="translate(813 153) scale(.574)">{crow(IVORY, "#89B9B8", "#293A3D")}</g>',
    '<text x="797" y="479" fill="#F5F1E8" font-family="Segoe UI,Arial" font-size="18" font-weight="650">03  Trên nền tối</text>',
    '<rect x="50" y="532" width="1100" height="98" rx="18" fill="#FFFFFF"/>',
    f'<g transform="translate(66 532) scale(.19)">{crow(eye=IVORY)}</g>',
    f'<text x="184" y="598" fill="{INK}" font-family="Segoe UI,Arial" font-size="44" font-weight="750" letter-spacing="5">HERMES</text>',
    '<text x="777" y="591" fill="#6E7C78" font-family="Segoe UI,Arial" font-size="15">Logo ngang · nền sáng</text>',
    '<rect x="50" y="650" width="1100" height="98" rx="18" fill="#151D22"/>',
    f'<g transform="translate(66 650) scale(.19)">{crow(IVORY, "#89B9B8", INK)}</g>',
    f'<text x="184" y="716" fill="{IVORY}" font-family="Segoe UI,Arial" font-size="44" font-weight="750" letter-spacing="5">HERMES</text>',
    '<text x="777" y="709" fill="#A5B7B2" font-family="Segoe UI,Arial" font-size="15">Logo ngang · nền tối</text>',
]
write('crow-brand-sheet.svg', svg('sheet', 1200, 790, ''.join(sheet), 'Bảng logo Hermes hình quạ đen'))

# Optional in-app crow icons use the same exact body, head, beak, wing and eye.
MAS = OUT / 'mascot-icons'
MAS.mkdir(exist_ok=True)

def badge(symbol, fill=IVORY):
    return f'<circle cx="386" cy="385" r="77" fill="{fill}" stroke="{INK}" stroke-width="12"/>{symbol}'

icons = [
    ('01-neutral', 'Quạ mặc định', ''),
    ('02-reading', 'Quạ đang đọc', badge(
        '<path d="M343 358q20-10 43 3v49q-23-13-43-3zM429 358q-20-10-43 3v49q23-13 43-3z" fill="none" stroke="#151D22" stroke-width="9" stroke-linejoin="round"/>'
        '<path d="M386 362v48" stroke="#376D72" stroke-width="7"/>')),
    ('03-translate', 'Quạ dịch nhanh', badge(
        '<path d="M346 370h76m-12-12 13 12-13 12M426 399h-76m12-12-13 12 13 12" fill="none" stroke="#151D22" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>')),
    ('04-batch', 'Quạ dịch hàng loạt', badge(
        '<rect x="353" y="350" width="58" height="70" rx="5" fill="#DCEDEA" stroke="#151D22" stroke-width="7"/>'
        '<path d="M366 341h51q7 0 7 7v58M368 369h30m-30 15h30m-30 15h21" fill="none" stroke="#151D22" stroke-width="7" stroke-linecap="round"/>')),
    ('05-dictionary', 'Quạ tra từ', badge(
        '<path d="M343 355q20-9 42 3v41q-22-12-42-3zM428 355q-20-9-43 3v41q23-12 43-3z" fill="none" stroke="#151D22" stroke-width="7"/>'
        '<circle cx="412" cy="405" r="16" fill="#F5F1E8" stroke="#376D72" stroke-width="8"/>'
        '<path d="m424 417 14 14" stroke="#376D72" stroke-width="8" stroke-linecap="round"/>')),
    ('06-save', 'Quạ lưu chương', badge(
        '<path d="M365 342h43v77l-21-15-22 15z" fill="#376D72" stroke="#151D22" stroke-width="8" stroke-linejoin="round"/>')),
    ('07-success', 'Quạ hoàn tất', badge(
        '<path d="m352 384 23 23 47-51" fill="none" stroke="#376D72" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/>')),
    ('08-attention', 'Quạ cần chú ý', badge(
        '<path d="M386 347v44" stroke="#151D22" stroke-width="14" stroke-linecap="round"/>'
        '<circle cx="386" cy="411" r="8" fill="#151D22"/>', '#F7DEBB')),
    ('09-library', 'Quạ mở thư viện', badge(
        '<rect x="351" y="347" width="18" height="69" rx="3" fill="#376D72" stroke="#151D22" stroke-width="5"/>'
        '<rect x="375" y="344" width="18" height="72" rx="3" fill="#DCEDEA" stroke="#151D22" stroke-width="5"/>'
        '<rect x="398" y="353" width="18" height="63" rx="3" fill="#F5F1E8" stroke="#151D22" stroke-width="5"/>'
        '<path d="M345 422h77" stroke="#151D22" stroke-width="8" stroke-linecap="round"/>')),
    ('10-settings', 'Quạ cài đặt', badge(
        '<circle cx="386" cy="384" r="22" fill="none" stroke="#151D22" stroke-width="9"/>'
        '<circle cx="386" cy="384" r="7" fill="#376D72"/>'
        '<path d="M386 343v14m0 54v14m-41-41h14m54 0h14m-69-28 10 10m36 36 10 10m0-56-10 10m-36 36-10 10" stroke="#151D22" stroke-width="8" stroke-linecap="round"/>')),
]

for name, label, symbol in icons:
    art = f'<g id="mascot" transform="translate(14 15) scale(.76)">{crow(eye=IVORY)}</g><g id="fx">{symbol}</g>'
    (MAS / f'{name}.svg').write_text(svg(name, 512, 512, art, label), encoding='utf-8')

preview = ['<rect width="1440" height="700" fill="#EEF2F0"/>',
           '<text x="42" y="54" fill="#151D22" font-family="Segoe UI,Arial" font-size="30" font-weight="700">BỘ ICON QUẠ HERMES</text>']
for i, (name, label, symbol) in enumerate(icons):
    x = 40 + (i % 5) * 280
    y = 90 + (i // 5) * 300
    preview.append(f'<rect x="{x}" y="{y}" width="260" height="276" rx="19" fill="#FFFFFF"/>')
    preview.append(f'<g transform="translate({x+26} {y+12}) scale(.405)"><g transform="translate(14 15) scale(.76)">{crow(eye=IVORY)}</g>{symbol}</g>')
    preview.append(f'<text x="{x+22}" y="{y+252}" fill="#151D22" font-family="Segoe UI,Arial" font-size="16" font-weight="600">{escape(label)}</text>')
write('crow-mascot-sheet.svg', svg('mascot-sheet', 1440, 700, ''.join(preview), 'Bộ mười icon quạ Hermes'))
print(f'Generated SVG brand assets in {OUT}')
