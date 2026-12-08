"""
Generates the placeholder 360° panoramas used by the example tour.

Each panorama is a room drawn as the six faces of a cube (front, right, back, left,
ceiling, floor), then projected to a 2:1 equirectangular JPEG — the same format a
real 360° camera produces, so the viewer treats them exactly like real photos.

The art is deliberately simple and original: flat shapes and labels that make it
obvious which way you're facing. None of it is taken from the show.

Usage:  .venv/bin/python tools/generate-panoramas.py [output_dir]
"""

import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

FACE = 1536            # cube face size in pixels
OUT_W, OUT_H = 4096, 2048   # 4096 wide is the safe maximum for most phones

# ---------------------------------------------------------------------------------------------
# Palette: an LCARS-inspired set of soft panel colors on dark bulkheads.
PEACH, LILAC, BLUE, GOLD, RUST, TEAL = "#F2A65A", "#B48EAD", "#7AA7D6", "#EDB80D", "#C8553D", "#5FB3B3"
HULL, HULL_DARK, CARPET = "#4A4F57", "#2C3036", "#3B2F45"


def font(size):
    for name in ("/System/Library/Fonts/Supplemental/Arial Narrow Bold.ttf",
                 "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
                 "/Library/Fonts/Arial Bold.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default(size)


def face(color):
    img = Image.new("RGB", (FACE, FACE), color)
    return img, ImageDraw.Draw(img)


def label(d, xy, text, size=64, fill="#FFFFFF", anchor="mm"):
    d.text(xy, text, font=font(size), fill=fill, anchor=anchor)


def pill(d, box, fill):
    x0, y0, x1, y1 = box
    d.rounded_rectangle(box, radius=min(x1 - x0, y1 - y0) // 2, fill=fill)


def lcars_band(d, y, colors, h=70, gap=14, x0=60, x1=FACE - 60):
    """A row of rounded console panels across a wall."""
    n = len(colors)
    w = (x1 - x0 - gap * (n - 1)) / n
    for i, c in enumerate(colors):
        a = x0 + i * (w + gap)
        pill(d, (a, y, a + w, y + h), c)


def stars(d, box, n=260, seed=1):
    rng = np.random.default_rng(seed)
    x0, y0, x1, y1 = box
    for _ in range(n):
        x, y = rng.uniform(x0, x1), rng.uniform(y0, y1)
        r = rng.choice([1, 1, 1.5, 2, 3])
        v = int(rng.uniform(150, 255))
        d.ellipse((x - r, y - r, x + r, y + r), fill=(v, v, min(255, v + 20)))


def door(d, cx, text, color=PEACH):
    d.rectangle((cx - 190, 430, cx + 190, FACE), fill=HULL_DARK)
    d.rectangle((cx - 6, 430, cx + 6, FACE), fill="#1B1E22")
    pill(d, (cx - 230, 360, cx + 230, 420), color)
    label(d, (cx, 390), text, 44, "#111111")


def floor_ring(color, ring, inner=None):
    img, d = face(color)
    c = FACE // 2
    d.ellipse((c - ring, c - ring, c + ring, c + ring), outline="#6B5A7A", width=26)
    if inner:
        d.ellipse((c - inner, c - inner, c + inner, c + inner), fill="#2A2233")
    return img


def ceiling_dome(base, glow):
    img, d = face(base)
    c = FACE // 2
    for i, r in enumerate(range(620, 120, -100)):
        d.ellipse((c - r, c - r, c + r, c + r), outline=glow if i % 2 == 0 else "#5C6670", width=18)
    return img


# ---------------------------------------------------------------------------------------------
# Rooms. Each returns faces in the order: front, right, back, left, up, down.
# "Front" is the starting view (yaw 0). Right is a 90° turn to the right, and so on.

def bridge_command():
    f, d = face(HULL)
    d.rectangle((140, 180, FACE - 140, 1000), fill="#05070C")
    stars(d, (150, 190, FACE - 150, 990), 320, seed=7)
    d.rectangle((140, 180, FACE - 140, 1000), outline="#8C96A0", width=16)
    label(d, (FACE // 2, 1080), "MAIN VIEWSCREEN", 72, GOLD)
    lcars_band(d, 1220, [PEACH, LILAC, BLUE, PEACH])
    label(d, (FACE // 2 - 330, 1350), "CONN", 56); label(d, (FACE // 2 + 330, 1350), "OPS", 56)

    r, d = face(HULL)
    door(d, 520, "READY ROOM", LILAC)
    lcars_band(d, 1180, [BLUE, PEACH], x0=820)
    label(d, (1120, 1320), "SCIENCE I", 52)

    b, d = face(HULL)
    pill(d, (120, 760, FACE - 120, 900), RUST)
    label(d, (FACE // 2, 830), "TACTICAL", 70, "#111111")
    lcars_band(d, 260, [LILAC, PEACH, BLUE, LILAC, PEACH], h=120)
    label(d, (FACE // 2, 1100), "AFT STATIONS", 56, "#C9CED4")

    l, d = face(HULL)
    door(d, 1016, "TURBOLIFT", PEACH)
    lcars_band(d, 1180, [PEACH, BLUE], x1=720)
    label(d, (400, 1320), "ENGINEERING II", 52)

    return f, r, b, l, ceiling_dome("#3A4048", "#C9B98A"), floor_ring(CARPET, 520, 300)


def bridge_ready_room():
    f, d = face("#5A4E46")
    d.rectangle((120, 160, FACE - 120, 860), fill="#04060B")
    stars(d, (130, 170, FACE - 130, 850), 240, seed=11)
    for x in range(120, FACE - 119, 216):
        d.rectangle((x - 8, 160, x + 8, 860), fill="#8C96A0")
    label(d, (FACE // 2, 940), "OBSERVATION WINDOW", 60, GOLD)
    d.rectangle((420, 1080, 1116, 1180), fill="#2B2420")
    label(d, (FACE // 2, 1250), "DESK", 52, "#D8C9B8")

    r, d = face("#5A4E46")
    d.rectangle((360, 420, 1180, 980), fill="#0C3C52", outline="#9AB", width=14)
    for i, (x, y) in enumerate([(620, 640), (880, 760), (760, 560)]):
        d.polygon([(x, y), (x + 120, y - 40), (x + 120, y + 40)], fill=RUST if i != 1 else PEACH)
        d.ellipse((x - 70, y - 40, x + 20, y + 40), fill=RUST if i != 1 else PEACH)
    label(d, (770, 1060), "AQUARIUM", 60, BLUE)

    b, d = face("#5A4E46")
    door(d, FACE // 2, "TO THE BRIDGE", PEACH)

    l, d = face("#5A4E46")
    for i, y in enumerate([380, 620, 860]):
        d.rectangle((260, y, 1276, y + 26), fill="#3A302A")
        for k in range(6):
            x = 300 + k * 160
            d.rectangle((x, y - 120 + (k % 3) * 20, x + 90, y), fill=[GOLD, LILAC, BLUE, PEACH, TEAL, RUST][(k + i) % 6])
    label(d, (FACE // 2, 1060), "BOOKSHELF", 60, "#D8C9B8")

    up, d = face("#4A403A")
    d.rectangle((300, 300, FACE - 300, FACE - 300), outline="#D8C9B8", width=20)
    down, d = face("#4E3B33")
    d.rectangle((260, 260, FACE - 260, FACE - 260), fill="#5E483D")
    return f, r, b, l, up, down


def observation_lounge():
    f, d = face("#4F5560")
    d.polygon([(100, 140), (FACE - 100, 140), (FACE - 160, 900), (160, 900)], fill="#04060B")
    stars(d, (170, 150, FACE - 170, 890), 300, seed=17)
    for x in (512, 1024):
        d.line((x, 140, x - (x - FACE // 2) // 8, 900), fill="#8C96A0", width=18)
    label(d, (FACE // 2, 980), "AFT WINDOWS", 60, GOLD)
    d.rounded_rectangle((200, 1120, FACE - 200, 1300), radius=90, fill="#2C2420")
    label(d, (FACE // 2, 1210), "CONFERENCE TABLE", 52, "#D8C9B8")

    r, d = face("#4F5560")
    for i, y in enumerate([300, 620, 940]):
        d.rectangle((300, y, 1236, y + 220), fill="#1A1D22", outline="#8C96A0", width=6)
        cx = FACE // 2
        d.ellipse((cx - 150, y + 60, cx + 150, y + 140), outline=[GOLD, BLUE, LILAC][i], width=10)
        d.rectangle((cx - 260, y + 90, cx - 150, y + 110), fill=[GOLD, BLUE, LILAC][i])
    label(d, (FACE // 2, 1260), "SHIP MODELS", 60, GOLD)

    b, d = face("#4F5560")
    door(d, FACE // 2, "TO THE BRIDGE", LILAC)
    l, d = face("#4F5560")
    d.rectangle((260, 360, 1276, 1000), fill="#0B0F14", outline="#8C96A0", width=12)
    lcars_band(d, 420, [PEACH, LILAC], h=60, x0=300, x1=1236)
    label(d, (FACE // 2, 760), "BRIEFING DISPLAY", 64, BLUE)
    up, d = face("#3A4048")
    for x in range(200, FACE, 280):
        d.line((x, 0, x, FACE), fill="#5C6670", width=12)
    down, _ = face("#3B3346")
    return f, r, b, l, up, down


def ten_forward_bar():
    base = "#3E3A45"
    f, d = face(base)
    d.rectangle((80, 860, FACE - 80, 1100), fill="#22201F")
    d.rectangle((80, 840, FACE - 80, 880), fill="#C9B98A")
    for k in range(9):
        x = 180 + k * 140
        d.rectangle((x, 520, x + 50, 760), fill=[TEAL, GOLD, RUST, LILAC, BLUE][k % 5])
    d.rectangle((120, 780, FACE - 120, 800), fill="#8C96A0")
    label(d, (FACE // 2, 300), "TEN FORWARD", 110, GOLD)
    label(d, (FACE // 2, 1220), "THE BAR", 60, "#E8DCC8")

    r, d = face(base)
    d.polygon([(0, 260), (FACE, 160), (FACE, 980), (0, 900)], fill="#04060B")
    stars(d, (20, 270, FACE - 20, 890), 260, seed=23)
    l, d = face(base)
    d.polygon([(0, 160), (FACE, 260), (FACE, 900), (0, 980)], fill="#04060B")
    stars(d, (20, 270, FACE - 20, 890), 260, seed=29)
    for img in (r, l):
        label(ImageDraw.Draw(img), (FACE // 2, 1100), "FORWARD WINDOWS", 56, BLUE)

    b, d = face(base)
    door(d, FACE // 2, "DECK 10 CORRIDOR", PEACH)

    up, d = face("#2E2B33")
    for x in range(0, FACE, 192):
        d.line((x, 0, x, FACE), fill="#4A4552", width=10)
    down, d = face("#5B4A3C")
    for (x, y) in [(400, 400), (1100, 420), (760, 1000), (360, 1150), (1180, 1100)]:
        d.ellipse((x - 120, y - 120, x + 120, y + 120), fill="#2A2522", outline="#C9B98A", width=8)
    return f, r, b, l, up, down


def ten_forward_windows():
    f, r, b, l, up, down = ten_forward_bar()
    # Same room, standing at the windows: the starboard window wall becomes the front view.
    return r, b, l, f, up.rotate(90), down.rotate(90)


def engineering_core():
    f, d = face("#3D434B")
    cx = FACE // 2
    d.rectangle((cx - 170, 0, cx + 170, FACE), fill="#0E1A2A")
    for y in range(0, FACE, 96):
        d.rectangle((cx - 150, y + 10, cx + 150, y + 70), fill="#4FA3FF")
        d.rectangle((cx - 90, y + 24, cx + 90, y + 56), fill="#CFE6FF")
    pill(d, (cx - 420, 1260, cx + 420, 1340), PEACH)
    label(d, (cx, 1300), "WARP CORE", 56, "#111111")

    r, d = face("#3D434B")
    d.rectangle((140, 300, FACE - 140, 1000), fill="#0B0F14", outline="#8C96A0", width=12)
    d.ellipse((300, 440, 860, 700), outline=BLUE, width=12)                 # saucer
    d.polygon([(760, 640), (1100, 600), (1120, 720), (780, 760)], outline=BLUE, width=10)  # hull
    d.rectangle((980, 470, 1360, 520), outline=PEACH, width=10)             # nacelles
    d.rectangle((980, 820, 1360, 870), outline=PEACH, width=10)
    label(d, (FACE // 2, 1080), "MASTER SYSTEMS DISPLAY", 58, GOLD)

    b, d = face("#3D434B")
    door(d, 460, "CORRIDOR", LILAC)
    lcars_band(d, 1150, [BLUE, PEACH, LILAC], x0=760)
    label(d, (1100, 1300), "CHIEF ENGINEER", 46)

    l, d = face("#3D434B")
    d.rectangle((260, 300, 1276, 1060), fill="#20252B", outline="#8C96A0", width=10)
    d.ellipse((560, 420, 980, 840), outline=PEACH, width=16)
    label(d, (FACE // 2, 1140), "ACCESS TO JEFFERIES TUBE", 52, PEACH)

    up, d = face("#2E3238")
    d.ellipse((cx - 240, cx - 240, cx + 240, cx + 240), fill="#4FA3FF")
    down, d = face("#2A2E33")
    d.ellipse((cx - 300, cx - 300, cx + 300, cx + 300), outline="#4FA3FF", width=30)
    return f, r, b, l, up, down


def jefferies_tube():
    wall = "#6B4F2A"
    faces = []
    for name in ("front", "right", "back", "left"):
        img, d = face(wall)
        if name in ("front", "back"):
            d.ellipse((268, 268, FACE - 268, FACE - 268), fill="#14110D")
            d.ellipse((268, 268, FACE - 268, FACE - 268), outline=GOLD, width=22)
            label(d, (FACE // 2, FACE // 2), "JUNCTION 25" if name == "front" else "ENGINEERING", 64, GOLD)
        else:
            for y in range(160, FACE, 180):
                d.rectangle((200, y, FACE - 200, y + 26), fill="#A88B5E")
            for x in (360, 1176):
                lcars_band(d, 700, [PEACH, LILAC], h=60, x0=x - 120, x1=x + 120)
        faces.append(img)
    up, d = face(wall)
    d.rectangle((640, 0, 896, FACE), fill="#F2E2B8")
    down, d = face("#4A3820")
    for y in range(80, FACE, 140):
        d.rectangle((0, y, FACE, y + 30), fill="#5E4828")
    return (*faces, up, down)


def holodeck():
    def grid(color="#000000"):
        img, d = face(color)
        for k in range(0, FACE + 1, 192):
            d.line((k, 0, k, FACE), fill=GOLD, width=8)
            d.line((0, k, FACE, k), fill=GOLD, width=8)
        return img, d

    f, _ = grid()
    r, _ = grid()
    l, _ = grid()
    b, d = grid()
    d.rectangle((420, 300, 1116, FACE), fill="#1B1E22")
    d.rectangle((420, 300, 1116, FACE), outline=GOLD, width=26)
    lcars_band(d, 520, [PEACH, LILAC, BLUE], h=80, x0=520, x1=1016)
    label(d, (FACE // 2, 760), "ARCH", 120, GOLD)
    label(d, (FACE // 2, 900), "PROGRAM: NONE", 52, "#C9CED4")
    up, _ = grid()
    down, _ = grid()
    return f, r, b, l, up, down


def transporter_room():
    f, d = face("#474C55")
    d.rectangle((160, 260, FACE - 160, FACE), fill="#2A2E35")
    for row, y in enumerate((760, 1000)):
        for k in range(3 - row % 2 + row):
            n = 3 - row % 2 + row
            x = FACE // 2 + (k - (n - 1) / 2) * 300
            d.ellipse((x - 110, y - 50, x + 110, y + 50), fill="#9FD3FF", outline="#E6F4FF", width=8)
    label(d, (FACE // 2, 380), "TRANSPORTER PAD", 72, GOLD)

    r, d = face("#474C55")
    door(d, FACE // 2, "CORRIDOR", PEACH)

    b, d = face("#474C55")
    d.polygon([(380, 1060), (1156, 1060), (1080, 1200), (456, 1200)], fill="#2A2E35")
    lcars_band(d, 1080, [PEACH, LILAC, BLUE], h=60, x0=470, x1=1066)
    label(d, (FACE // 2, 960), "TRANSPORTER CONTROLS", 56, GOLD)

    l, d = face("#474C55")
    lcars_band(d, 500, [BLUE, LILAC, PEACH, BLUE], h=100)
    label(d, (FACE // 2, 700), "TRANSPORTER ROOM 3", 72, GOLD)

    up, d = face("#3A3F47")
    for (x, y) in [(560, 600), (976, 600), (768, 900), (560, 1200), (976, 1200)]:
        d.ellipse((x - 120, y - 120, x + 120, y + 120), fill="#9FD3FF")
    down, _ = face("#30343B")
    return f, r, b, l, up, down


ROOMS = {
    "bridge-command": bridge_command,
    "bridge-ready-room": bridge_ready_room,
    "bridge-observation-lounge": observation_lounge,
    "ten-forward-bar": ten_forward_bar,
    "ten-forward-windows": ten_forward_windows,
    "engineering-warp-core": engineering_core,
    "engineering-jefferies-tube": jefferies_tube,
    "holodeck-3": holodeck,
    "transporter-room-3": transporter_room,
}


# ---------------------------------------------------------------------------------------------
def cube_to_equirect(faces):
    """Project six cube faces (front, right, back, left, up, down) to an equirectangular image."""
    arrs = [np.asarray(f.convert("RGB")) for f in faces]
    j, i = np.mgrid[0:OUT_H, 0:OUT_W].astype(np.float64)
    lon = ((i + 0.5) / OUT_W - 0.5) * 2 * math.pi      # 0 at the image center = straight ahead
    lat = (0.5 - (j + 0.5) / OUT_H) * math.pi
    x = np.cos(lat) * np.sin(lon)                      # +x is to the right
    y = np.sin(lat)                                    # +y is up
    z = np.cos(lat) * np.cos(lon)                      # +z is straight ahead
    ax, ay, az = np.abs(x), np.abs(y), np.abs(z)

    out = np.zeros((OUT_H, OUT_W, 3), dtype=np.uint8)
    # (face index, mask, u, v) with u to the viewer's right and v downward, both in [-1, 1]
    cases = [
        (0, (az >= ax) & (az >= ay) & (z > 0),  x / az, -y / az),
        (1, (ax >= ay) & (ax >= az) & (x > 0), -z / ax, -y / ax),
        (2, (az >= ax) & (az >= ay) & (z < 0), -x / az, -y / az),
        (3, (ax >= ay) & (ax >= az) & (x < 0),  z / ax, -y / ax),
        (4, (ay >= ax) & (ay >= az) & (y > 0),  x / ay,  z / ay),
        (5, (ay >= ax) & (ay >= az) & (y < 0),  x / ay, -z / ay),
    ]
    for idx, mask, u, v in cases:
        px = np.clip(((u[mask] + 1) / 2 * (FACE - 1)).round().astype(int), 0, FACE - 1)
        py = np.clip(((v[mask] + 1) / 2 * (FACE - 1)).round().astype(int), 0, FACE - 1)
        out[mask] = arrs[idx][py, px]
    return Image.fromarray(out)


def main():
    out_dir = Path(sys.argv[1] if len(sys.argv) > 1 else "content/panoramas")
    out_dir.mkdir(parents=True, exist_ok=True)
    for name, build in ROOMS.items():
        path = out_dir / f"{name}.jpg"
        cube_to_equirect(build()).save(path, quality=85, optimize=True, progressive=True)
        print(f"{path}  {path.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
