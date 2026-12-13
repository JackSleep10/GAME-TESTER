import colorsys
from pathlib import Path
from PIL import Image, ImageDraw

PIXEL_DIR = Path(r"D:\Test Game Develop\public\assets\pixel")


def recolor_sheet(img: Image.Image, mode: str) -> Image.Image:
    out = img.convert("RGBA").copy()
    px = out.load()
    w, h = out.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a < 10:
                continue
            rf, gf, bf = r / 255.0, g / 255.0, b / 255.0
            hue, sat, val = colorsys.rgb_to_hsv(rf, gf, bf)
            if mode == "to_arcanist":
                # Forest-green Ranger hood/cloak -> Arcanist cobalt blue
                if 0.18 <= hue <= 0.45 and sat >= 0.14 and val >= 0.08:
                    nr, ng, nb = colorsys.hsv_to_rgb(0.61, min(1.0, sat * 1.15), min(1.0, val * 0.94))
                    px[x, y] = (int(nr * 255), int(ng * 255), int(nb * 255), a)
            elif mode == "to_ranger":
                # Deep cobalt Arcanist robe/hood -> Ranger forest green (preserve cyan/gold blade accents)
                if 0.55 <= hue <= 0.72 and sat >= 0.15 and val >= 0.08:
                    nr, ng, nb = colorsys.hsv_to_rgb(0.34, max(0.26, min(0.85, sat * 0.88)), min(1.0, val * 0.96))
                    px[x, y] = (int(nr * 255), int(ng * 255), int(nb * 255), a)
    return out


def pt_seg_dist(px: int, py: int, x1: float, y1: float, x2: float, y2: float) -> float:
    dx, dy = x2 - x1, y2 - y1
    l2 = dx * dx + dy * dy
    if l2 == 0:
        return ((px - x1) ** 2 + (py - y1) ** 2) ** 0.5
    t = max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / l2))
    proj_x, proj_y = x1 + t * dx, y1 + t * dy
    return ((px - proj_x) ** 2 + (py - proj_y) ** 2) ** 0.5


def strip_staff_from_arcanist_frame(frame: Image.Image, idx: int) -> Image.Image:
    out = frame.copy()
    px = out.load()
    w, h = out.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            is_cobalt = b > g + 8 and b > r + 12
            is_warm = r > g + 6 and r > b + 6
            is_shaft_tone = (not is_cobalt) and (not is_warm)

            if idx == 0:
                if x >= 53:
                    px[x, y] = (0, 0, 0, 0)
            elif idx == 1:
                # Upper staff/crystal + lower vertical staff pole below hand (55,55)->(49,83)
                if (x >= 58 and y <= 63) or (pt_seg_dist(x, y, 55, 55, 49, 83) <= 2.3 and (is_shaft_tone or (57 <= y <= 75 and x >= 51))):
                    px[x, y] = (0, 0, 0, 0)
            elif idx == 2:
                # Remove staff tail (left of cloak x <= 21) & front crystal/shaft (x >= 46), keeping cobalt cloak untouched
                if x >= 59 or (x <= 21 and pt_seg_dist(x, y, 4, 53, 59, 72) <= 2.4 and (not is_cobalt) and (not is_warm)) or (x >= 46 and 63 <= y <= 76 and pt_seg_dist(x, y, 4, 53, 59, 72) <= 2.6):
                    px[x, y] = (0, 0, 0, 0)
            elif idx == 3:
                if x >= 58 or (x <= 24 and y >= 58 and pt_seg_dist(x, y, 10, 67, 58, 48) <= 2.4 and (not is_cobalt) and (not is_warm)) or (47 <= x <= 57 and y >= 50 and pt_seg_dist(x, y, 10, 67, 58, 48) <= 2.5):
                    px[x, y] = (0, 0, 0, 0)
    return out


def draw_sword(frame: Image.Image, hx: int, hy: int, angle_deg: float, length: int, slash_arc: bool = False) -> Image.Image:
    patch = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
    d = ImageDraw.Draw(patch)
    cx, cy = 64, 64
    scale = 2
    L = length * scale

    # Pommel + leather hilt
    d.rectangle([cx - 3, cy + 4, cx + 3, cy + 16], fill=(93, 64, 55, 255), outline=(21, 24, 32, 255))
    d.ellipse([cx - 4, cy + 14, cx + 4, cy + 21], fill=(218, 172, 74, 255), outline=(21, 24, 32, 255))

    # Brass crossguard
    d.rectangle([cx - 11, cy - 2, cx + 11, cy + 4], fill=(218, 172, 74, 255), outline=(21, 24, 32, 255))

    # Steel broadsword pointing UP (-Y)
    tip_y = cy - L
    blade_poly = [(cx - 5, cy - 2), (cx - 4, tip_y + 10), (cx, tip_y), (cx + 4, tip_y + 10), (cx + 5, cy - 2)]
    d.polygon(blade_poly, fill=(168, 182, 198, 255), outline=(21, 24, 32, 255))
    d.polygon([(cx - 3, cy - 3), (cx - 2, tip_y + 10), (cx, tip_y + 2), (cx, cy - 3)], fill=(238, 244, 250, 255))
    d.line([(cx + 1, cy - 4), (cx + 1, tip_y + 12)], fill=(104, 116, 134, 255), width=2)

    if slash_arc:
        d.arc([cx - 24, tip_y - 8, cx + 24, cy + 8], start=210, end=330, fill=(255, 243, 176, 210), width=4)

    rot = patch.rotate(-angle_deg, resample=Image.Resampling.BICUBIC)
    small = rot.resize((64, 64), resample=Image.Resampling.LANCZOS)

    layer = Image.new("RGBA", frame.size, (0, 0, 0, 0))
    layer.paste(small, (hx - 32, hy - 32), small)
    return Image.alpha_composite(frame, layer)


def build_melee_from_mage_base(base_sheet: Image.Image) -> Image.Image:
    out = Image.new("RGBA", (288, 96), (0, 0, 0, 0))
    specs = [
        (52, 42, 18, 26, False),   # Idle: broadsword held upright/angled forward
        (56, 52, 36, 24, False),   # Run L: angled forward-up
        (46, 60, 52, 23, False),   # Run R: angled forward
        (55, 48, 48, 21, False),   # Attack: crisp forward diagonal thrust/slash in fist
    ]
    for i, (hx, hy, ang, length, gleam) in enumerate(specs):
        frame = base_sheet.crop((i * 72, 0, (i + 1) * 72, 96))
        cleaned = strip_staff_from_arcanist_frame(frame, i)
        armed = draw_sword(cleaned, hx, hy, ang, length, slash_arc=gleam)
        out.paste(armed, (i * 72, 0))
    return out


def main():
    ranger = Image.open(PIXEL_DIR / "player_ranger_sheet.png").convert("RGBA")
    arcanist = Image.open(PIXEL_DIR / "player_arcanist_sheet.png").convert("RGBA")

    arcanist_bow = recolor_sheet(ranger, "to_arcanist")
    arcanist_bow.save(PIXEL_DIR / "player_arcanist_bow_sheet.png", "PNG")

    ranger_magic = recolor_sheet(arcanist, "to_ranger")
    ranger_magic.save(PIXEL_DIR / "player_ranger_magic_sheet.png", "PNG")

    # Strip staff from arcanist FIRST (clean base for both melee sheets)
    stripped_arcanist = Image.new("RGBA", (288, 96), (0, 0, 0, 0))
    for i in range(4):
        frame = arcanist.crop((i * 72, 0, (i + 1) * 72, 96))
        cleaned = strip_staff_from_arcanist_frame(frame, i)
        stripped_arcanist.paste(cleaned, (i * 72, 0))

    # Arcanist melee: draw swords on stripped arcanist
    arcanist_melee = build_melee_from_mage_base(stripped_arcanist)
    arcanist_melee.save(PIXEL_DIR / "player_arcanist_melee_sheet.png", "PNG")

    # Ranger melee: recolor stripped arcanist -> draw swords (guarantees clean cloak + pure silver sword)
    stripped_ranger = recolor_sheet(stripped_arcanist, "to_ranger")
    ranger_melee = build_melee_from_mage_base(stripped_ranger)
    ranger_melee.save(PIXEL_DIR / "player_ranger_melee_sheet.png", "PNG")

    print("Built all 4 derived cross-weapon sprite sheets.")


if __name__ == "__main__":
    main()