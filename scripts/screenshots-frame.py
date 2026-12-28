#!/usr/bin/env python3
"""Compose captioned App Store marketing screenshots.

Usage: frame.py <shots-dir> <out-dir> <font-bold.ttf> <font-regular.ttf>

Output is 1320x2868 (iPhone 6.9"), the same size App Store Connect accepts
for raw screenshots, so either set can be uploaded.
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

SHOTS, OUT, FONT_BOLD, FONT_REG = sys.argv[1:5]
W, H = 1320, 2868
LIGHT_BG = (248, 247, 242)
DARK_BG = (15, 15, 13)
LIGHT_INK = (21, 20, 15)
DARK_INK = (242, 241, 236)
LIGHT_MUTED = (107, 107, 98)
DARK_MUTED = (155, 155, 146)

# name, headline, subline, dark
PLAN = [
    ('01-today', 'Your whole day,\nat a glance', 'Calories, macros, water. One screen.', False),
    ('08-onboarding', 'Log meals\nfrom photos', 'Check the estimate before you log.', False),
    ('02-insights', 'Two weeks\nof trends', 'See the pattern, not just the number.', False),
    ('03-history', 'Every day\nyou logged', 'Tap any day to see what you ate.', False),
    ('04-day', 'Drill into\nany day', 'Macros, water, and eight micronutrients.', False),
    ('07-achievements', 'Streaks that\nrespect you', 'No nagging. Just your own progress.', False),
    ('09-today-dark', 'Easy on\nthe eyes', 'Dark mode, same precision.', True),
    ('11-appearance-dark', 'Make it\nyours', 'Eight accents. Your pick everywhere.', True),
    ('05-settings', 'Goals you\ncontrol', 'Set them by hand or from your body metrics.', False),
    ('10-insights-dark', 'Trends,\nafter dark', 'Review calories, protein, and water.', True),
]


def rounded(img, radius):
    mask = Image.new('L', (img.width * 2, img.height * 2), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, img.width * 2 - 1, img.height * 2 - 1], radius=radius * 2, fill=255)
    mask = mask.resize(img.size, Image.LANCZOS)
    out = img.convert('RGBA')
    out.putalpha(mask)
    return out


def compose(name, headline, subline, dark):
    src = Image.open(os.path.join(SHOTS, f'{name}.png')).convert('RGB')
    bg = DARK_BG if dark else LIGHT_BG
    ink = DARK_INK if dark else LIGHT_INK
    muted = DARK_MUTED if dark else LIGHT_MUTED

    canvas = Image.new('RGB', (W, H), bg)
    draw = ImageDraw.Draw(canvas)

    head_font = ImageFont.truetype(FONT_BOLD, 112)
    sub_font = ImageFont.truetype(FONT_REG, 46)

    y = 200
    for line in headline.split('\n'):
        bbox = draw.textbbox((0, 0), line, font=head_font)
        draw.text(((W - (bbox[2] - bbox[0])) / 2 - bbox[0], y), line, font=head_font, fill=ink)
        y += 122
    y += 26
    bbox = draw.textbbox((0, 0), subline, font=sub_font)
    draw.text(((W - (bbox[2] - bbox[0])) / 2 - bbox[0], y), subline, font=sub_font, fill=muted)

    # Device: scaled screenshot with rounded corners and a soft shadow, bleeding off the bottom.
    scale = 0.86
    sw, sh = int(src.width * scale), int(src.height * scale)
    shot = rounded(src.resize((sw, sh), Image.LANCZOS), radius=120)
    x = (W - sw) // 2
    top = 700

    shadow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle([x, top + 24, x + sw, top + sh], radius=120, fill=(0, 0, 0, 90 if dark else 60))
    shadow = shadow.filter(ImageFilter.GaussianBlur(48))
    canvas = Image.alpha_composite(canvas.convert('RGBA'), shadow)

    # thin bezel
    bezel = Image.new('RGBA', (sw + 24, sh + 24), (0, 0, 0, 0))
    ImageDraw.Draw(bezel).rounded_rectangle([0, 0, sw + 23, sh + 23], radius=132, fill=(28, 28, 26, 255) if not dark else (60, 60, 56, 255))
    canvas.alpha_composite(bezel, (x - 12, top - 12))
    canvas.alpha_composite(shot, (x, top))

    canvas = canvas.crop((0, 0, W, H)).convert('RGB')
    out = os.path.join(OUT, f'{name}.png')
    canvas.save(out, optimize=True)
    print('framed', out)


os.makedirs(OUT, exist_ok=True)
for item in PLAN:
    compose(*item)
