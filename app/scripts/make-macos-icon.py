#!/usr/bin/env python3
"""Build the ZNotes macOS icon.

macOS 26 maps a full-bleed 1024 px icon onto its 824 px tile and clips it with its own squircle. The icon is
therefore full-bleed paper, and the scribbled black edge follows that squircle (measured from the system's
rendering, in source pixels) so the Dock shows the black edge exactly on the icon's outline.
"""
import math
import os
import random
import subprocess
import sys
import tempfile

from PIL import Image, ImageDraw

KIT = os.path.expanduser("~/Documents/Github/Zippy/branding/apps/znotes/png/znotes-icon-macos-1024.png")
OUT = sys.argv[1]      # .icns
PREVIEW = sys.argv[2]  # 1024 px PNG

SS = 4
N = 1024 * SS
INK = (17, 17, 17, 255)

# 系统 squircle 左上四分之一轮廓（源图 1024 px 坐标）：(到左边的距离, 到上边的距离)
CORNER = [(344.2, 0.0), (240.0, 8.0), (180.0, 16.0), (144.2, 31.1), (116.0, 46.0), (95.7, 62.1), (79.0, 78.0),
          (65.9, 93.2), (53.0, 109.0), (42.3, 124.3), (33.5, 140.0), (26.1, 155.3), (20.5, 171.0), (16.2, 186.4),
          (12.0, 202.0), (8.7, 217.5), (6.5, 233.0), (5.0, 248.5), (3.5, 264.0), (2.5, 279.6), (1.6, 300.0),
          (1.0, 320.0), (0.5, 344.2)]


def corner_curve():
    # 按对角线对称化，避免测量误差导致左右不对称
    pts = sorted(CORNER + [(y, x) for x, y in CORNER], key=lambda p: math.atan2(p[1] - 512, p[0] - 512))
    return pts


def outline(inset=0.0, jitter=0.0, seed=0, steps=900):
    """Squircle outline (source px) as a closed polygon in supersampled px, optionally inset and wobbled."""
    q = sorted(set(corner_curve()), key=lambda p: -p[0] + p[1])  # 从上边走到左边
    tl = [(x, y) for x, y in q]
    quad = [(512, 0)] + [(x, y) for x, y in sorted(tl, key=lambda p: -p[0])] + [(0, 512)]
    # 四个象限：左上 → 左下 → 右下 → 右上
    pts = []
    pts += [(x, y) for x, y in quad]
    pts += [(x, 1024 - y) for x, y in reversed(quad)]
    pts += [(1024 - x, 1024 - y) for x, y in quad]
    pts += [(1024 - x, y) for x, y in reversed(quad)]
    rnd = random.Random(seed)
    phase = rnd.random() * math.tau
    out = []
    for i, (x, y) in enumerate(pts):
        dx, dy = 512 - x, 512 - y
        d = math.hypot(dx, dy) or 1
        t = math.tau * i / len(pts)
        wob = jitter * (0.6 * math.sin(5 * t + phase) + 0.4 * math.sin(11 * t + 2 * phase))
        s = inset + wob
        out.append(((x + dx / d * s) * SS, (y + dy / d * s) * SS))
    return out


def main():
    kit = Image.open(KIT).convert("RGBA")
    paper = kit.getpixel((200, 500))[:3] + (255,)

    img = Image.new("RGBA", (N, N), paper)

    # Z 字形：截取原图中央的 Z 区域（纸面 + Z），按系统缩放（824/1024）补偿后居中
    box = (250, 250, 790, 810)
    z = kit.crop(box)
    scale = SS * 1.28
    zw, zh = int((box[2] - box[0]) * scale), int((box[3] - box[1]) * scale)
    z = z.resize((zw, zh), Image.LANCZOS)
    img.alpha_composite(z, ((N - zw) // 2, (N - zh) // 2 + int(8 * SS)))

    # 手绘描边：沿系统 squircle 的粗黑线，外侧一半会被系统裁掉；内侧再叠两条抖动细线
    edge = Image.new("L", (N, N), 0)
    d = ImageDraw.Draw(edge)
    base = outline()
    d.line(base + base[:1], fill=255, width=int(56 * SS), joint="curve")
    for inset, width, jitter, seed in ((22, 10, 4, 2), (26, 6, 6, 3)):
        pts = outline(inset, jitter, seed)
        d.line(pts + pts[:1], fill=255, width=int(width * SS), joint="curve")
    img = Image.composite(Image.new("RGBA", (N, N), INK), img, edge)

    # 图标必须完全不透明，系统才会按 squircle 裁剪而不是放进灰色底板；squircle 外的角落填黑色
    mask = Image.new("L", (N, N), 0)
    ImageDraw.Draw(mask).polygon(base, fill=255)
    out = Image.new("RGBA", (N, N), INK)
    out.paste(img, (0, 0), mask)
    out = out.resize((1024, 1024), Image.LANCZOS)
    out.save(PREVIEW)

    with tempfile.TemporaryDirectory() as tmp:
        iconset = os.path.join(tmp, "ZNotes.iconset")
        os.mkdir(iconset)
        for s in (16, 32, 128, 256, 512):
            out.resize((s, s), Image.LANCZOS).save(os.path.join(iconset, f"icon_{s}x{s}.png"))
            out.resize((s * 2, s * 2), Image.LANCZOS).save(os.path.join(iconset, f"icon_{s}x{s}@2x.png"))
        subprocess.run(["iconutil", "-c", "icns", iconset, "-o", OUT], check=True)


if __name__ == "__main__":
    main()
