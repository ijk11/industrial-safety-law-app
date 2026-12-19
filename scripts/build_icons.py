# -*- coding: utf-8 -*-
"""제공된 앱 아이콘 원본에서 기기별 파일을 만든다.

    python scripts/build_icons.py

원본 그림을 유지한다. maskable 파일은 전체 그림이 안전 영역에 들어가도록 배치한다.
산출물: web/icons/*.png
"""
import os
from PIL import Image, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "web", "icons")
SOURCE = os.path.join(ROOT, "assets", "app-icon.png")

def icon(size, maskable=False):
    with Image.open(SOURCE) as source:
        original = source.convert("RGB")
    if original.width != original.height:
        raise ValueError("앱 아이콘 원본은 정사각형이어야 합니다.")
    if not maskable:
        return original.resize((size, size), Image.Resampling.LANCZOS)
    # 한 변 56%의 정사각형은 대각선까지 반지름 40%의 원 안에 들어간다.
    tile = ImageOps.contain(original, (int(size * .56), int(size * .56)), Image.Resampling.LANCZOS)
    image = Image.new("RGB", (size, size), original.getpixel((0, 0)))
    image.paste(tile, ((size - tile.width) // 2, (size - tile.height) // 2))
    return image


def main():
    os.makedirs(OUT, exist_ok=True)
    plan = [
        ("icon-32.png", 32, False),
        ("icon-180.png", 180, False),
        ("icon-192.png", 192, False),
        ("icon-512.png", 512, False),
        ("icon-maskable-512.png", 512, True),
    ]
    for name, size, maskable in plan:
        p = os.path.join(OUT, name)
        icon(size, maskable).save(p, "PNG", optimize=True)
        print("  %-24s %3dpx  %dKB" % (name, size, os.path.getsize(p) // 1024))


if __name__ == "__main__":
    main()
