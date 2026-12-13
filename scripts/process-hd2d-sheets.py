from collections import deque
import math
from pathlib import Path
from PIL import Image

OUT_DIR = Path(r"D:\Test Game Develop\public\assets\pixel")
OUT_DIR.mkdir(parents=True, exist_ok=True)

SHEETS = [
    (r"C:\Users\acklo\.gemini\antigravity\brain\273be41c-5db6-4488-9087-d67a8c1a5e78\vanguard_knight_spritesheet_v2_1797154158468.jpg", "player_vanguard_sheet.png", 72, 96),
    (r"C:\Users\acklo\.gemini\antigravity\brain\273be41c-5db6-4488-9087-d67a8c1a5e78\arcanist_battle_mage_spritesheet_v2_1797154122613.jpg", "player_arcanist_sheet.png", 72, 96),
    (r"C:\Users\acklo\.gemini\antigravity\brain\273be41c-5db6-4488-9087-d67a8c1a5e78\ranger_archer_spritesheet_v3_1797154161068.jpg", "player_ranger_sheet.png", 72, 96),
    (r"C:\Users\acklo\.gemini\antigravity\brain\273be41c-5db6-4488-9087-d67a8c1a5e78\ashen_skeleton_spritesheet_v3_1797154292615.jpg", "enemy_grunt_sheet.png", 64, 84),
    (r"C:\Users\acklo\.gemini\antigravity\brain\273be41c-5db6-4488-9087-d67a8c1a5e78\horned_black_knight_spritesheet_1797154197474.jpg", "enemy_elite_sheet.png", 84, 104),
    (r"C:\Users\acklo\.gemini\antigravity\brain\273be41c-5db6-4488-9087-d67a8c1a5e78\hollow_guardian_boss_spritesheet_1797154190531.jpg", "enemy_boss_sheet.png", 136, 160),
    (r"C:\Users\acklo\.gemini\antigravity\brain\273be41c-5db6-4488-9087-d67a8c1a5e78\vanguard_knight_staff_spritesheet_1797160826603.jpg", "player_vanguard_magic_sheet.png", 72, 96),
    (r"C:\Users\acklo\.gemini\antigravity\brain\273be41c-5db6-4488-9087-d67a8c1a5e78\vanguard_bow_spritesheet_1797160816890.jpg", "player_vanguard_bow_sheet.png", 72, 96),
]

def chroma_key_rgba(img: Image.Image) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    corners = [px[0,0], px[w-1,0], px[0,h-1], px[w-1,h-1]]
    bg_r = sum(c[0] for c in corners)//4
    bg_g = sum(c[1] for c in corners)//4
    bg_b = sum(c[2] for c in corners)//4
    is_mag = bg_r > 180 and bg_b > 180 and bg_g < 90
    is_grn = bg_g > 180 and bg_r < 90 and bg_b < 90

    def dist(r,g,b): return math.sqrt((r-bg_r)**2 + (g-bg_g)**2 + (b-bg_b)**2)
    def match(r,g,b):
        return dist(r,g,b) <= 78 or (is_mag and r>180 and b>180 and g<90) or (is_grn and g>180 and r<90 and b<90)

    rem = [[False]*w for _ in range(h)]
    q = deque()
    for y in range(h):
        for x in (0,w-1):
            r,g,b,a = px[x,y]
            if a and match(r,g,b): rem[y][x]=True; q.append((x,y))
    for x in range(w):
        for y in (0,h-1):
            r,g,b,a = px[x,y]
            if a and not rem[y][x] and match(r,g,b): rem[y][x]=True; q.append((x,y))

    while q:
        x,y = q.popleft()
        for nx,ny in ((x+1,y),(x-1,y),(x,y+1),(x,y-1)):
            if 0<=nx<w and 0<=ny<h and not rem[ny][nx]:
                r,g,b,a = px[nx,ny]
                if a and match(r,g,b): rem[ny][nx]=True; q.append((nx,ny))

    for y in range(h):
        for x in range(w):
            if not rem[y][x]:
                r,g,b,a = px[x,y]
                if a and (dist(r,g,b)<=95 or (is_mag and r>200 and b>200 and g<80) or (is_grn and g>200 and r<80 and b<80)):
                    rem[y][x]=True

    rim = deque()
    for y in range(h):
        for x in range(w):
            if rem[y][x]:
                for nx,ny in ((x+1,y),(x-1,y),(x,y+1),(x,y-1)):
                    if 0<=nx<w and 0<=ny<h and not rem[ny][nx]: rim.append((nx,ny))
    while rim:
        x,y = rim.popleft()
        if not rem[y][x]:
            r,g,b,a = px[x,y]
            if a and (dist(r,g,b)<=98 or (is_mag and r>190 and b>190 and g<85) or (is_grn and g>190 and r<85 and b<85)):
                rem[y][x]=True

    for y in range(h):
        for x in range(w):
            if not rem[y][x]:
                if any(0<=nx<w and 0<=ny<h and rem[ny][nx] for nx,ny in ((x+1,y),(x-1,y),(x,y+1),(x,y-1))):
                    r,g,b,a = px[x,y]
                    if is_grn and g > max(r,b) + 12:
                        px[x,y] = (r, max(r,b) + 8, b, a)
                    elif is_mag and r > g + 20 and b > g + 20:
                        px[x,y] = (min(r, g + 16), g, min(b, g + 16), a)

    for y in range(h):
        for x in range(w):
            if rem[y][x]: px[x,y]=(0,0,0,0)
    return rgba

def segment_frames(rgba: Image.Image) -> list[Image.Image]:
    w, h = rgba.size
    px = rgba.load()

    # 1. Alpha mask (alpha > 20)
    mask = [[px[x, y][3] > 20 for x in range(w)] for y in range(h)]

    # 2. Find all 8-connected components via BFS
    comp_id = [[-1] * w for _ in range(h)]
    comps = []  # each: (count, min_x, min_y, max_x, max_y, cx, cy)
    dirs8 = [(1,0), (-1,0), (0,1), (0,-1), (1,1), (1,-1), (-1,1), (-1,-1)]
    from collections import deque

    for y in range(h):
        for x in range(w):
            if mask[y][x] and comp_id[y][x] == -1:
                cid = len(comps)
                q = deque([(x, y)])
                comp_id[y][x] = cid
                count = 0
                min_x = max_x = x
                min_y = max_y = y
                sum_x = 0
                sum_y = 0

                while q:
                    cx, cy = q.popleft()
                    count += 1
                    sum_x += cx
                    sum_y += cy
                    if cx < min_x: min_x = cx
                    if cx > max_x: max_x = cx
                    if cy < min_y: min_y = cy
                    if cy > max_y: max_y = cy
                    for dx, dy in dirs8:
                        nx, ny = cx + dx, cy + dy
                        if 0 <= nx < w and 0 <= ny < h and mask[ny][nx] and comp_id[ny][nx] == -1:
                            comp_id[ny][nx] = cid
                            q.append((nx, ny))

                cx = sum_x / count
                cy = sum_y / count
                comps.append((count, min_x, min_y, max_x, max_y, cx, cy))

    # 3. Separate major character bodies (count >= 2500)
    bodies = [(i, c) for i, c in enumerate(comps) if c[0] >= 2500]
    bodies.sort(key=lambda t: t[1][5])  # sort by cx left-to-right

    if len(bodies) > 4:
        # Keep 4 largest by count, then sort by cx
        bodies = sorted(bodies, key=lambda t: t[1][0], reverse=True)[:4]
        bodies.sort(key=lambda t: t[1][5])

    # 4. If exactly 4 bodies, assign fragments and extract frames
    if len(bodies) == 4:
        # Assign smaller components (10 <= count < 2500) to nearest body
        body_indices = [bi for bi, _ in bodies]
        assigned = set(body_indices)

        for i, c in enumerate(comps):
            count = c[0]
            if 10 <= count < 2500 and i not in assigned:
                cx, cy = c[5], c[6]
                best_bi = -1
                best_dist2 = float('inf')
                for bi, (_, bmin_x, bmin_y, bmax_x, bmax_y, _, _) in bodies:
                    # Squared distance from component center to clamped bbox point
                    clamped_x = max(bmin_x, min(cx, bmax_x))
                    clamped_y = max(bmin_y, min(cy, bmax_y))
                    dx = cx - clamped_x
                    dy = cy - clamped_y
                    dist2 = dx*dx + dy*dy
                    if dist2 < best_dist2:
                        best_dist2 = dist2
                        best_bi = bi
                if best_bi != -1:
                    assigned.add(i)
                    # Reassign comp_id pixels to best_bi for extraction
                    for y in range(h):
                        for x in range(w):
                            if comp_id[y][x] == i:
                                comp_id[y][x] = best_bi

        # Extract 4 frames
        frames = []
        for bi, _ in bodies:
            # Create fresh RGBA image with only this body's pixels
            frame = Image.new("RGBA", (w, h), (0, 0, 0, 0))
            fpx = frame.load()
            for y in range(h):
                for x in range(w):
                    if comp_id[y][x] == bi:
                        fpx[x, y] = px[x, y]
            if (bbox := frame.getbbox()):
                frames.append(frame.crop(bbox))
            else:
                frames.append(frame)
        return frames

    # 5. Fallback: existing valley-slicing
    col_cnt = [sum(1 for y in range(h) if px[x, y][3] > 20) for x in range(w)]
    active = [c > 0 for c in col_cnt]

    islands = []
    x = 0
    while x < w:
        if active[x]:
            x0 = x
            while x < w and (active[x] or any(active[x+1:min(w, x+5)])): x += 1
            x1 = x - 1
            if x1 - x0 + 1 >= 25: islands.append((x0, x1))
        else: x += 1

    if len(islands) > 4:
        islands = sorted(islands, key=lambda r: r[1]-r[0], reverse=True)[:4]
        islands.sort(key=lambda r: r[0])

    frames = []
    if len(islands) == 4:
        for x0, x1 in islands:
            c = rgba.crop((x0, 0, x1+1, h))
            if (b := c.getbbox()): frames.append(c.crop(b))

    if len(frames) != 4:
        bbox = rgba.getbbox() or (0, 0, w, h)
        f = rgba.crop(bbox)
        fw, fh = f.size
        fpx = f.load()
        f_col_cnt = [sum(1 for y in range(fh) if fpx[x, y][3] > 20) for x in range(fw)]

        cuts = []
        for k in (1, 2, 3):
            center = int(fw * (k * 0.25))
            lo = max(0, int(fw * (k * 0.25 - 0.12)))
            hi = min(fw - 1, int(fw * (k * 0.25 + 0.12)))
            best_cut = center
            best_val = f_col_cnt[center] if center < fw else 0

            zero_run_start = -1
            for x in range(lo, hi + 1):
                v = f_col_cnt[x]
                if v == 0:
                    if zero_run_start == -1:
                        zero_run_start = x
                else:
                    if zero_run_start != -1:
                        run_mid = (zero_run_start + x - 1) // 2
                        if abs(run_mid - center) < abs(best_cut - center):
                            best_cut = run_mid
                        zero_run_start = -1
                    if v < best_val:
                        best_val = v
                        best_cut = x
            if zero_run_start != -1:
                run_mid = (zero_run_start + hi) // 2
                if abs(run_mid - center) < abs(best_cut - center):
                    best_cut = run_mid

            cuts.append(best_cut)

        cuts.sort()
        slice_x = [0] + cuts + [fw]
        for i in range(4):
            x0 = slice_x[i]
            x1 = slice_x[i+1]
            c = f.crop((x0, 0, x1, fh))
            if (b := c.getbbox()): frames.append(c.crop(b))
            else: frames.append(c)

    return frames

def main():
    for src, name, fw, fh in SHEETS:
        img = Image.open(src)
        rgba = chroma_key_rgba(img)
        frames = segment_frames(rgba)
        base = (fh-4) / max(f.height for f in frames)
        canvas = Image.new("RGBA", (fw*4, fh), (0,0,0,0))
        for i, f in enumerate(frames):
            s = min(base, (fw-2)/f.width)
            r = f.resize((max(1,round(f.width*s)), max(1,round(f.height*s))), Image.LANCZOS)
            rp = r.load()
            for y in range(r.height):
                for x in range(r.width):
                    if rp[x,y][3] < 36: rp[x,y]=(0,0,0,0)
            x = i*fw + (fw-r.width)//2
            y = fh - r.height - 1
            canvas.paste(r, (x,y), r)
        canvas.save(OUT_DIR/name)
        print(f"{name}: {fw*4}x{fh}")

if __name__ == "__main__":
    main()