"""Seismo brand shapes and tokens. Everything in the kit is drawn from this file."""

VERSION = "1.0"

# ---------------------------------------------------------------- colour
COLORS = [
    # key, name, hex, use, group
    ("night", "Night", "#0A0F12", "Primary canvas", "core"),
    ("surface", "Surface", "#10181C", "Cards, sheets", "core"),
    ("line", "Line", "#1D282D", "Separators, borders", "core"),
    ("mint", "Signal mint", "#49E2B4", "Brand colour, primary action, right hand", "core"),
    ("ice", "Ice", "#9CCBFF", "Left hand, secondary accent", "core"),
    ("white", "White", "#FFFFFF", "Text on dark", "core"),
    ("mute", "Mute", "#8A979C", "Secondary text on dark", "core"),
    ("amber", "Amber", "#F2B84B", "Flagged recording: gaps, low frame rate", "functional"),
    ("coral", "Coral", "#FF7A6B", "App errors: camera refused, save failed", "functional"),
    ("mist", "Mist", "#F2F6F5", "Light canvas: print, PDF", "light"),
    ("deep-mint", "Deep mint", "#087A5C", "Mint on light surfaces", "light"),
    ("deep-ice", "Deep ice", "#2C6FB7", "Left hand on light surfaces", "light"),
    ("deep-amber", "Deep amber", "#8A5A00", "Flag text on light surfaces", "light"),
    ("slate", "Slate", "#55636A", "Secondary text on light", "light"),
]
C = {k: h for k, _, h, _, _ in COLORS}


def _lin(c):
    c /= 255
    return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4


def _full(hexv):
    return "#" + "".join(ch * 2 for ch in hexv[1:]) if len(hexv) == 4 else hexv


def luminance(hexv):
    r, g, b = rgb(hexv)
    return 0.2126 * _lin(r) + 0.7152 * _lin(g) + 0.0722 * _lin(b)


def contrast(a, b):
    la, lb = sorted((luminance(a), luminance(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


def rgb(hexv):
    hexv = _full(hexv)
    return tuple(int(hexv[i:i + 2], 16) for i in (1, 3, 5))


# ---------------------------------------------------------------- wordmark
# Centre lines: cap line y=11, baseline y=89, stroke 15. Outer cap height H = 93.
SW = 15
CAP_TOP, BASE = 11, 89
H_OUTER = BASE - CAP_TOP + SW          # 93
CLEAR = H_OUTER / 2                    # clear space X = half the cap height
GAP = 34                               # centre-line gap between letters
ECHO = [(17, 22, 78, 0.42, 0.62), (30, 32, 68, 0.24, 0.36)]  # dx, top, bottom, weight, opacity


def _S(c):
    return (f"M{c+20},11 H{c-4} A19.5,19.5 0 0 0 {c-4},50 H{c+4} "
            f"A19.5,19.5 0 0 1 {c+4},89 H{c-20}")


def _E(x):
    return f"M{x+38},11 H{x} V89 H{x+38} M{x},50 H{x+31}"


def _M(x):
    return f"M{x},89 V11 L{x+39},62 L{x+78},11 V89"


def _O(cx):
    return f"M{cx+39},50 A39,39 0 1 1 {cx-39},50 A39,39 0 1 1 {cx+39},50 Z"


def wordmark_layout():
    """Returns letter paths, the x of the I, and the centre-line width."""
    parts, x = [], 0.0
    parts.append(_S(x + 23.5)); x += 47 + GAP
    parts.append(_E(x)); x += 38 + GAP
    x += 22; ix = x; x += 22 + GAP
    parts.append(_S(x + 23.5)); x += 47 + GAP
    parts.append(_M(x)); x += 78 + GAP
    parts.append(_O(x + 39)); x += 78
    return parts, ix, x


def wordmark_inner(ink, accent):
    parts, ix, _ = wordmark_layout()
    echoes = "".join(
        f'<path d="M{ix-dx},{t} V{b} M{ix+dx},{t} V{b}" stroke="{accent}" '
        f'stroke-width="{SW*w:.2f}" opacity="{o}"/>' for dx, t, b, w, o in ECHO)
    return (f'<g fill="none" stroke="{ink}" stroke-width="{SW}" stroke-linecap="round" stroke-linejoin="round">'
            f'<path d="{" ".join(parts)}"/><path d="M{ix},11 V89" stroke="{accent}"/>{echoes}</g>')


def wordmark_box(pad=None):
    """viewBox (x, y, w, h) including the clear space."""
    _, _, w = wordmark_layout()
    p = (CLEAR if pad is None else pad) + SW / 2
    return (-p, CAP_TOP - p, w + 2 * p, (BASE - CAP_TOP) + 2 * p)


def wordmark_svg(ink, accent, pad=None, attrs=""):
    x, y, w, h = wordmark_box(pad)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x:g} {y:g} {w:g} {h:g}" {attrs}>'
            f'{wordmark_inner(ink, accent)}</svg>')


# ---------------------------------------------------------------- symbol (100 x 100)
def symbol_inner(fg, small=False):
    if small:  # for 16 to 32 px: heavier, one echo per side
        return (f'<g fill="none" stroke="{fg}" stroke-linecap="round" stroke-linejoin="round">'
                f'<path d="M36,86 V32 A14,14 0 0 1 64,32 V86" stroke-width="11"/>'
                f'<path d="M17,72 V42 A14,14 0 0 1 20,33 M83,72 V42 A14,14 0 0 0 80,33" stroke-width="7.5" opacity=".62"/>'
                f'</g>')
    return (f'<g fill="none" stroke="{fg}" stroke-linecap="round" stroke-linejoin="round">'
            f'<path d="M37,86 V29 A13,13 0 0 1 63,29 V86" stroke-width="8"/>'
            f'<path d="M22,74 V40 A13,13 0 0 1 28,29 M78,74 V40 A13,13 0 0 0 72,29" stroke-width="4.5" opacity=".62"/>'
            f'<path d="M9,64 V46 A13,13 0 0 1 12,38 M91,64 V46 A13,13 0 0 0 88,38" stroke-width="3" opacity=".36"/>'
            f'</g>')


def symbol_svg(fg, small=False, attrs="", pad=0):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{-pad} {-pad} {100+2*pad} {100+2*pad}" {attrs}>'
            f'{symbol_inner(fg, small)}</svg>')


def appicon_svg(bg, fg, small=False, scale=0.62, rounded=False, size=1024, attrs=""):
    """Square app icon. scale = symbol box as a share of the icon side."""
    s = size * scale
    o = (size - s) / 2
    rx = f' rx="{size*0.225:g}"' if rounded else ""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" {attrs}>'
            f'<rect width="{size}" height="{size}" fill="{bg}"{rx}/>'
            f'<svg x="{o:g}" y="{o - size*0.01:g}" width="{s:g}" height="{s:g}" viewBox="0 0 100 100">{symbol_inner(fg, small)}</svg>'
            f'</svg>')


# ---------------------------------------------------------------- icons (24 grid, 2 px stroke)
_HAND = ("M8 13V6a1.5 1.5 0 0 1 3 0v5M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V6a1.5 1.5 0 0 1 3 0v8"
         "M8 13v-2.5a1.5 1.5 0 0 0-3 0V15a6 6 0 0 0 6 6h1a6 6 0 0 0 5.2-3l2.5-4.6a1.5 1.5 0 0 0-2.6-1.5L17 14")
ICONS = [
    ("scan", "Scan", '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M10 16v-5a2 2 0 0 1 4 0v5"/>'),
    ("history", "History", '<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1M3.5 4v4.5H8M12 7.5V12l3 2"/>'),
    ("trend", "Trend", '<path d="M4 20h16M4 15l4-4 3 3 5-7 4 3"/>'),
    ("hand-right", "Right hand", f'<g transform="translate(24 0) scale(-1 1)"><path d="{_HAND}"/></g>'),
    ("hand-left", "Left hand", f'<path d="{_HAND}"/>'),
    ("camera", "Camera", '<path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="3.5"/>'),
    ("timer", "Timer", '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 2M9.5 3h5"/>'),
    ("export", "Export", '<path d="M12 15V3M7.5 7.5 12 3l4.5 4.5M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7"/>'),
    ("backup", "Backup", '<path d="M12 3v11M7.5 9.5 12 14l4.5-4.5M4 17v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2"/>'),
    ("settings", "Settings", '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
    ("language", "Language", '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>'),
    ("info", "Info", '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/>'),
    ("check", "Measured", '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.8 2.8L16 9.5"/>'),
    ("flag", "Flagged", '<path d="M5 21V4M5 4h12l-2.5 4 2.5 4H5"/>'),
    ("arrow", "Next", '<path d="M4 12h16M14 6l6 6-6 6"/>'),
    ("close", "Close", '<path d="M6 6l12 12M18 6 6 18"/>'),
    ("pose-fingers-up", "Fingers up", '<path d="M7 21v-8M7 13V7a1.5 1.5 0 0 1 3 0v5M10 12V4.5a1.5 1.5 0 0 1 3 0V12M13 12V6a1.5 1.5 0 0 1 3 0v15M3 21h18"/>'),
    ("pose-arm-out", "Arm out", '<path d="M2.5 10.5H9M2.5 14.5H9M9 9h9.5a3 3 0 0 1 0 6H9ZM13 9v3M16.5 9v3"/>'),
    ("pose-rest", "Rest", '<path d="M3 19h18M5 15.5a4 4 0 0 1 4-4h8a2 2 0 0 1 0 4Z"/>'),
    ("pose-fingers-pointing", "Fingers pointing", '<path d="M3 10h6a2 2 0 0 1 0 4H3M21 10h-6a2 2 0 0 0 0 4h6"/>'),
]


def icon_svg(body, color="currentColor", attrs=""):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="{color}" '
            f'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" {attrs}>{body}</svg>')
