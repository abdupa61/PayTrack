"""PayTrack uygulama simgelerini üretir (Android mipmap PNG'leri).
Kullanım: python3 tools/gen_icons.py
"""
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.join(os.path.dirname(__file__), '..', 'android', 'app', 'src', 'main', 'res')
FONT = '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf'
C1, C2 = (79, 70, 229), (139, 92, 246)   # indigo → violet
DENS = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}


def gradient(size):
    img = Image.new('RGB', (size, size))
    px = img.load()
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2 * (size - 1))
            px[x, y] = tuple(round(C1[i] + (C2[i] - C1[i]) * t) for i in range(3))
    return img


def glyph_layer(size, scale):
    """Şeffaf katman üzerinde ortalanmış beyaz ₺ işareti."""
    S = size * 4  # süper örnekleme
    layer = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    font = ImageFont.truetype(FONT, int(S * scale))
    bbox = d.textbbox((0, 0), '₺', font=font)
    w, h = bbox[2] - bbox[0], bbox[3] - bbox[1]
    d.text(((S - w) / 2 - bbox[0], (S - h) / 2 - bbox[1]), '₺', font=font, fill=(255, 255, 255, 255))
    return layer.resize((size, size), Image.LANCZOS)


def save(img, folder, name):
    path = os.path.join(ROOT, folder)
    os.makedirs(path, exist_ok=True)
    img.save(os.path.join(path, name))


for dens, k in DENS.items():
    # Uyarlanabilir simge ön planı: 108dp, içerik ortadaki 66dp güvenli alanda
    fg = int(108 * k)
    save(glyph_layer(fg, 0.56), f'mipmap-{dens}', 'ic_launcher_foreground.png')

    # Eski cihazlar için tam simge (48dp)
    n = int(48 * k)
    S = n * 4
    bg = gradient(S).convert('RGBA')
    sq = Image.new('L', (S, S), 0)
    ImageDraw.Draw(sq).rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.23), fill=255)
    rd = Image.new('L', (S, S), 0)
    ImageDraw.Draw(rd).ellipse([0, 0, S - 1, S - 1], fill=255)
    g = glyph_layer(S, 0.78)
    for mask, name in ((sq, 'ic_launcher.png'), (rd, 'ic_launcher_round.png')):
        icon = Image.new('RGBA', (S, S), (0, 0, 0, 0))
        icon.paste(bg, (0, 0), mask)
        icon.alpha_composite(Image.composite(g, Image.new('RGBA', (S, S), (0, 0, 0, 0)), mask))
        save(icon.resize((n, n), Image.LANCZOS), f'mipmap-{dens}', name)

    # Bildirim çubuğu simgesi (24dp, şeffaf zemin üzerinde beyaz; Android tek renk gösterir)
    st = int(24 * k)
    save(glyph_layer(st, 0.92), f'drawable-{dens}', 'ic_stat_paytrack.png')

# Önizleme
prev = gradient(432).convert('RGBA')
prev.alpha_composite(glyph_layer(432, 0.56))
prev.save(os.environ.get('ICON_PREVIEW', '/tmp/paytrack-icon-preview.png'))
print('ok')
