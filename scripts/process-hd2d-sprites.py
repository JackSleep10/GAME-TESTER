from collections import deque
import math
from pathlib import Path
from PIL import Image

OUT_DIR = Path(r"D:\Test Game Develop\public\assets\pixel")

SPRITES = [
    (r"C:\Users\acklo\.gemini\antigravity\brain\273be41c-5db6-4488-9087-d67a8c1a5e78\armored_vanguard_sprite_1797057531660.jpg", "player_vanguard.png", 72, 96),
    (r"C:\Users\acklo\.gemini\antigravity\brain\273be41c-5db6-4488-9087-d67a8c1a5e78\arcanist_battlemage_sprite_1797057530711.jpg", "player_arcanist.png", 72, 96),
    (r"C:\Users\acklo\.gemini\antigravity\brain\273be41c-5db6-4488-9087-d67a8c1a5e78\ranger_archer_sprite_1797057530044.jpg", "player_ranger.png", 72, 96),
    (r"C:\Users\acklo\.gemini\antigravity\brain\273be41c-5db6-4488-9087-d67a8c1a5e78\ashen_skeleton_warrior_sprite_1797057533303.jpg", "enemy_grunt.png", 64, 84),
    (r"C:\Users\acklo\.gemini\antigravity\brain\273be41c-5db6-4488-9087-d67a8c1a5e78\horned_black_knight_sprite_1797057532509.jpg", "enemy_elite.png", 84, 104),
    (r"C:\Users\acklo\.gemini\antigravity\brain\273be41c-5db6-4488-9087-d67a8c1a5e78\hollow_guardian_sprite_1797057565163.jpg", "enemy_boss.png", 136, 160),
    (r"C:\Users\acklo\.gemini\antigravity\brain\273be41c-5db6-4488-9087-d67a8c1a5e78\orin_blacksmith_sprite_1797057565689.jpg", "npc_orin.png", 72, 96),
    (r"C:\Users\acklo\.gemini\antigravity\brain\273be41c-5db6-4488-9087-d67a8c1a5e78\vael_ash_merchant_sprite_clean_1797057582541.jpg", "npc_vael.png", 72, 96),
    (r"C:\Users\acklo\.gemini\antigravity\brain\273be41c-5db6-4488-9087-d67a8c1a5e78\oswald_chronicler_sprite_1797057564817.jpg", "npc_oswald.png", 72, 96),
    (r"C:\Users\acklo\.gemini\antigravity\brain\273be41c-5db6-4488-9087-d67a8c1a5e78\soulslike_bonfire_sprite_1797057581983.jpg", "prop_bonfire.png", 88, 88),
    (r"C:\Users\acklo\.gemini\antigravity\brain\273be41c-5db6-4488-9087-d67a8c1a5e78\gothic_warp_portal_sprite_1797057577393.jpg", "portal_exit.png", 112, 140),
    (r"C:\Users\acklo\.gemini\antigravity\brain\273be41c-5db6-4488-9087-d67a8c1a5e78\cursed_bloodstone_shrine_sprite_1797057580059.jpg", "prop_shrine.png", 80, 104),
    (r"C:\Users\acklo\.gemini\antigravity\brain\273be41c-5db6-4488-9087-d67a8c1a5e78\ashen_treasure_chest_sprite_1797057579986.jpg", "prop_chest.png", 56, 56),
]


def process_sprite(src_path: str, out_filename: str, target_w: int, target_h: int) -> None:
    src = Path(src_path)
    if not src.exists():
        print(f"[skip] missing: {src}")
        return

    img = Image.open(src).convert("RGBA")
    pixels = img.load()
    w, h = img.size

    # Sample 4 corners for background color
    corners = [
        pixels[0, 0][:3],
        pixels[w - 1, 0][:3],
        pixels[0, h - 1][:3],
        pixels[w - 1, h - 1][:3],
    ]
    bg_r = sum(c[0] for c in corners) // 4
    bg_g = sum(c[1] for c in corners) // 4
    bg_b = sum(c[2] for c in corners) // 4

    is_magenta = (bg_r > 180 and bg_b > 180 and bg_g < 90)
    is_green = (bg_g > 180 and bg_r < 90 and bg_b < 90)

    def is_bg(r: int, g: int, b: int) -> bool:
        dist = math.sqrt((r - bg_r) ** 2 + (g - bg_g) ** 2 + (b - bg_b) ** 2)
        if dist <= 78:
            return True
        if is_green and g >= 170 and r <= g - 55 and b <= g - 55:
            return True
        if is_magenta and r >= 170 and b >= 170 and g <= min(r, b) - 55:
            return True
        return False

    # Edge-seeded BFS flood-fill
    visited = [[False] * w for _ in range(h)]
    removed = [[False] * w for _ in range(h)]
    q = deque()

    # Seed all perimeter pixels
    for x in range(w):
        q.append((x, 0))
        q.append((x, h - 1))
    for y in range(h):
        q.append((0, y))
        q.append((w - 1, y))

    while q:
        x, y = q.popleft()
        if visited[y][x]:
            continue
        visited[y][x] = True
        r, g, b, a = pixels[x, y]
        if a == 0 or is_bg(r, g, b):
            removed[y][x] = True
            pixels[x, y] = (r, g, b, 0)
            for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                    q.append((nx, ny))

    # Second pass: remove enclosed interior chroma-key pockets
    interior_removed = []
    for y in range(h):
        for x in range(w):
            if removed[y][x]:
                continue
            r, g, b, a = pixels[x, y]
            if a == 0:
                continue
            dist = math.sqrt((r - bg_r) ** 2 + (g - bg_g) ** 2 + (b - bg_b) ** 2)
            if is_green:
                if dist <= 95 or (g >= 175 and r <= g - 85 and b <= g - 85):
                    removed[y][x] = True
                    pixels[x, y] = (r, g, b, 0)
                    interior_removed.append((x, y))
            elif is_magenta:
                if dist <= 98 or (r >= 165 and b >= 165 and g <= min(r, b) - 65):
                    removed[y][x] = True
                    pixels[x, y] = (r, g, b, 0)
                    interior_removed.append((x, y))

    # Expand 1 step outward from newly removed interior pocket pixels
    # using is_bg (BFS seeded from removed interior pixels)
    if interior_removed:
        q = deque(interior_removed)
        while q:
            x, y = q.popleft()
            for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if 0 <= nx < w and 0 <= ny < h and not removed[ny][nx]:
                    r, g, b, a = pixels[nx, ny]
                    if a != 0 and is_bg(r, g, b):
                        removed[ny][nx] = True
                        pixels[nx, ny] = (r, g, b, 0)
                        q.append((nx, ny))

    # 1-pass edge spill suppression
    for y in range(h):
        for x in range(w):
            r, g, b, a = pixels[x, y]
            if a == 0:
                continue
            # Check 4-neighbors for removed background
            has_removed_neighbor = False
            for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if 0 <= nx < w and 0 <= ny < h and removed[ny][nx]:
                    has_removed_neighbor = True
                    break
            if not has_removed_neighbor:
                continue

            if is_green and g > max(r, b) + 12:
                new_g = max(r, b) + 8
                if (g - max(r, b)) > 60 and max(r, b) < 80:
                    a = 180
                pixels[x, y] = (r, new_g, b, a)
            elif is_magenta and r > g + 20 and b > g + 20:
                new_r = min(r, g + 16)
                new_b = min(b, g + 16)
                pixels[x, y] = (new_r, g, new_b, a)

    # Auto-crop
    bbox = img.getbbox()
    if bbox:
        cropped = img.crop(bbox)
    else:
        cropped = img

    # Scale to fit with 1px padding
    scale = min((target_w - 2) / cropped.width, (target_h - 2) / cropped.height)
    rw = max(1, round(cropped.width * scale))
    rh = max(1, round(cropped.height * scale))
    resized = cropped.resize((rw, rh), Image.Resampling.LANCZOS)

    # Clean faint alpha
    resized_pixels = resized.load()
    for y in range(rh):
        for x in range(rw):
            r, g, b, a = resized_pixels[x, y]
            if a < 36:
                resized_pixels[x, y] = (r, g, b, 0)

    # Create canvas and paste (centered horizontally, bottom-aligned)
    canvas = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    x = (target_w - rw) // 2
    y = target_h - rh - 1
    if y < 0:
        y = 0
    canvas.paste(resized, (x, y), resized)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = OUT_DIR / out_filename
    canvas.save(out_path, "PNG")
    size = out_path.stat().st_size
    print(f"{out_filename}: {target_w}x{target_h} bytes={size}")


if __name__ == "__main__":
    for src_path, out_filename, tw, th in SPRITES:
        process_sprite(src_path, out_filename, tw, th)