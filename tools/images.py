"""Kelime Avı görselleri: simge (512x512), kapak (1200x630) ve varsayılan profil resmi (256x256).
Çalıştırma: python tools/images.py   (Pillow gerekir; yazı tipi DejaVu Sans Bold ya da Liberation Sans Bold)"""
import os, random
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets')
BG, BG2 = (10, 13, 20), (17, 24, 39)
TILE, TILE2 = (26, 36, 56), (20, 28, 44)
TEAL, TEAL2, RED, AMBER, VIOLET = (20, 184, 166), (14, 116, 144), (220, 38, 38), (245, 158, 11), (139, 92, 246)
TEXT, MUTED = (232, 236, 243), (120, 134, 156)
SS = 3  # süper örnekleme

def font(size):
    for p in ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
              'C:/Windows/Fonts/segoeuib.ttf', 'C:/Windows/Fonts/arialbd.ttf']:
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()

def font_regular(size):
    for p in ['/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf',
              'C:/Windows/Fonts/segoeui.ttf', 'C:/Windows/Fonts/arial.ttf']:
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()

def backdrop(w, h):
    img = Image.new('RGB', (w, h), BG)
    px = img.load()
    for y in range(h):
        for x in range(w):
            t = (x / w * .4 + y / h * .6)
            px[x, y] = tuple(int(BG[i] + (BG2[i] - BG[i]) * t) for i in range(3))
    glow = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    g = ImageDraw.Draw(glow)
    g.ellipse([int(w * .55), int(-h * .5), int(w * 1.4), int(h * .9)], fill=TEAL2 + (110,))
    g.ellipse([int(-w * .35), int(h * .45), int(w * .45), int(h * 1.6)], fill=(90, 18, 24, 120))
    glow = glow.filter(ImageFilter.GaussianBlur(min(w, h) // 5))
    img.paste(glow, (0, 0), glow)
    return img

def centered(d, cx, cy, text, f, fill):
    b = d.textbbox((0, 0), text, font=f)
    d.text((cx - (b[0] + b[2]) / 2, cy - (b[1] + b[3]) / 2), text, font=f, fill=fill)

def draw_grid(img, x0, y0, cell, letters, n, caps, angle=0):
    """letters: n*n harf; caps: [(hücreler, renk)]"""
    S = cell * n
    layer = Image.new('RGBA', (S * SS, S * SS), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    c = cell * SS
    hit = {}
    for cells, color in caps:
        for i in cells:
            hit[i] = color
        a, b = cells[0], cells[-1]
        ax, ay = (a % n + .5) * c, (a // n + .5) * c
        bx, by = (b % n + .5) * c, (b // n + .5) * c
        w = int(c * .8)
        d.line([ax, ay, bx, by], fill=color + (235,), width=w)
        r = w // 2
        d.ellipse([ax - r, ay - r, ax + r, ay + r], fill=color + (235,))
        d.ellipse([bx - r, by - r, bx + r, by + r], fill=color + (235,))
    f = font(int(c * .46))
    for i, ch in enumerate(letters):
        x, y = (i % n) * c, (i // n) * c
        if i not in hit:
            pad = c * .09
            d.rounded_rectangle([x + pad, y + pad, x + c - pad, y + c - pad], radius=c * .24, fill=TILE + (255,), outline=(255, 255, 255, 22), width=max(1, SS))
        centered(d, x + c / 2, y + c / 2 + c * .02, ch, f, (255, 255, 255) if i in hit else TEXT)
    layer = layer.resize((S, S), Image.LANCZOS)
    if angle:
        layer = layer.rotate(angle, resample=Image.BICUBIC, expand=True)
    shadow = Image.new('RGBA', layer.size, (0, 0, 0, 0))
    shadow.paste((0, 0, 0, 120), (0, 0), layer.split()[3])
    shadow = shadow.filter(ImageFilter.GaussianBlur(18))
    img.paste(shadow, (x0 + 10, y0 + 18), shadow)
    img.paste(layer, (x0, y0), layer)

def fill_grid(n, words, seed):
    rnd = random.Random(seed)
    grid = [''] * (n * n)
    caps = []
    for word, r, c, dr, dc, color in words:
        cells = []
        for k, ch in enumerate(word):
            i = (r + dr * k) * n + (c + dc * k)
            assert grid[i] in ('', ch), (word, k)
            grid[i] = ch
            cells.append(i)
        caps.append((cells, color))
    alphabet = 'AABCÇDEEFGHIİKLLMNNOÖPRRSŞTUÜVYZ'
    for i in range(n * n):
        if not grid[i]:
            grid[i] = rnd.choice(alphabet)
    return grid, caps

def icon():
    S = 512
    img = backdrop(S, S)
    n = 4
    grid, caps = fill_grid(n, [('AVLA', 0, 0, 1, 1, TEAL), ('KUŞ', 0, 3, 1, 0, RED)], 7)
    cell = 104
    draw_grid(img, (S - cell * n) // 2, (S - cell * n) // 2, cell, grid, n, caps)
    # köşeleri yuvarla
    mask = Image.new('L', (S * SS, S * SS), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, S * SS, S * SS], radius=112 * SS, fill=255)
    mask = mask.resize((S, S), Image.LANCZOS)
    out = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    out.paste(img, (0, 0), mask)
    out.save(os.path.join(OUT, 'icon.png'))

def cover():
    W, H = 1200, 630
    img = backdrop(W, H).convert('RGBA')
    n = 7
    grid, caps = fill_grid(n, [
        ('KELİME', 1, 0, 0, 1, TEAL),
        ('WORD', 2, 6, 1, 0, RED),
        ('AVCI', 3, 0, 1, 1, AMBER),
        ('OYUN', 6, 6, -1, -1, VIOLET),
    ], 3)
    draw_grid(img, 742, 88, 58, grid, n, caps, angle=-7)
    d = ImageDraw.Draw(img)
    # Başlık
    d.text((70, 150), 'Kelime Avı', font=font(96), fill=(255, 255, 255))
    d.text((74, 262), 'Word Hunt', font=font(48), fill=TEAL)
    d.text((74, 336), 'Harflerin arasına saklanmış kelimeleri avla.', font=font_regular(27), fill=(200, 208, 222))
    d.text((74, 372), 'Hunt the words hiding between the letters.', font=font_regular(27), fill=MUTED)
    # etiketler
    x = 74
    for label, color in [('Türkçe · English', TEAL), ('Çok oyunculu', RED), ('Günün bulmacası', AMBER)]:
        f = font(19)
        b = d.textbbox((0, 0), label, font=f)
        w = b[2] - b[0] + 30
        d.rounded_rectangle([x, 440, x + w, 482], radius=21, fill=tuple(int(c * .25 + 20) for c in color), outline=color, width=2)
        d.text((x + 15, 449), label, font=f, fill=(255, 255, 255))
        x += w + 10
    d.text((74, 548), 'game.cayadev.com', font=font(24), fill=MUTED)
    img.convert('RGB').save(os.path.join(OUT, 'cover.png'), optimize=True)

def avatar():
    S = 256
    big = Image.new('RGBA', (S * SS, S * SS), (0, 0, 0, 0))
    d = ImageDraw.Draw(big)
    for r in range(S * SS // 2, 0, -1):
        t = r / (S * SS / 2)
        col = tuple(int(TEAL[i] * (1 - t) + TEAL2[i] * t) for i in range(3))
        d.ellipse([S * SS / 2 - r, S * SS / 2 - r, S * SS / 2 + r, S * SS / 2 + r], fill=col + (255,))
    # büyüteç
    cx, cy, r = S * SS * .44, S * SS * .42, S * SS * .2
    w = int(S * SS * .07)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(255, 255, 255, 255), width=w)
    d.line([cx + r * .72, cy + r * .72, cx + r * 1.75, cy + r * 1.75], fill=(255, 255, 255, 255), width=int(w * 1.3))
    centered(d, cx, cy + S * SS * .01, 'A', font(int(S * SS * .2)), (255, 255, 255, 255))
    big.resize((S, S), Image.LANCZOS).save(os.path.join(OUT, 'avatar.png'))

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    icon(); cover(); avatar()
    print('ok')
