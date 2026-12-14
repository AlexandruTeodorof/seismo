"""Builds the Seismo brand kit. Run: python3 brand/build/build_kit.py

Needs Python 3 with Pillow, Google Chrome (headless) and Ghostscript.
"""
import json, math, pathlib, subprocess, sys
from PIL import Image

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from shapes import *          # noqa: F401,F403
import render as R
import brandbook

KIT = R.KIT
TMP = R.TMP


def write(path, text):
    p = KIT / path
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(text, encoding="utf-8")
    return p


def sized(svg, w, h):
    return svg.replace("<svg ", f'<svg width="{w:g}" height="{h:g}" ', 1)


# ------------------------------------------------------------------ 01 logo
LOGOS = {  # name: (ink, accent)
    "white-mint": (C["white"], C["mint"]),
    "night-mint": (C["night"], C["deep-mint"]),
    "white": (C["white"], C["white"]),
    "night": (C["night"], C["night"]),
}
_, _, BW, BH = wordmark_box()


def logos():
    for name, (ink, acc) in LOGOS.items():
        svg = wordmark_svg(ink, acc)
        write(f"01_Logo/SVG/seismo-logo_{name}.svg", sized(svg, round(BW), round(BH)))
        R.queue_svg(svg, TMP / f"logo_{name}.png", 4096, round(4096 * BH / BW))
    for name, bgname in (("white-mint", "night"), ("night-mint", "mist"), ("night", "mint"), ("night-mint", "white")):
        ink, acc = LOGOS[name]
        w = 1400; h = w * BH / BW
        x, y, vw, vh = wordmark_box()
        svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2048 1024"><rect width="2048" height="1024" fill="{C[bgname]}"/>'
               f'<svg x="{(2048-w)/2:g}" y="{(1024-h)/2:g}" width="{w}" height="{h:g}" viewBox="{x:g} {y:g} {vw:g} {vh:g}">{wordmark_inner(ink, acc)}</svg></svg>')
        R.queue_svg(svg, KIT / f"01_Logo/PNG_background/seismo-logo_{name}_on-{bgname}_2048x1024.png", 2048, 1024)
    for name in ("white-mint", "night-mint"):
        ink, acc = LOGOS[name]
        for lang, line in (("en", "Tremor, measured."), ("ro", "Tremor, măsurat.")):
            body = (f"<div class='l'>{wordmark_svg(ink, acc, pad=0)}<p>{line}</p></div>")
            css = (f".l{{width:2048px;height:800px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:76px}}"
                   f".l svg{{width:1500px}}.l p{{font:500 58px/1 'JetBrains Mono',monospace;letter-spacing:.42em;margin-right:-.42em;"
                   f"text-transform:uppercase;color:{ink};opacity:.82}}")
            R.queue(R.page(body, 2048, 800, css), KIT / f"01_Logo/PNG_tagline_lockup/seismo-logo-tagline_{name}_{lang}.png", 2048, 800)


def logos_post():
    for name in LOGOS:
        for w in (4096, 2048, 1024, 512):
            R.resized(TMP / f"logo_{name}.png", KIT / f"01_Logo/PNG_transparent/seismo-logo_{name}_{w}px.png", w)


# ------------------------------------------------------------------ 02 symbol
SYMS = {"mint": C["mint"], "white": C["white"], "night": C["night"], "deep-mint": C["deep-mint"]}


def symbols():
    for name, col in SYMS.items():
        write(f"02_Symbol/SVG/seismo-symbol_{name}.svg", sized(symbol_svg(col), 100, 100))
        R.queue_svg(symbol_svg(col), TMP / f"sym_{name}.png", 2048, 2048)
        if name != "deep-mint":
            write(f"02_Symbol/SVG/seismo-symbol-small_{name}.svg", sized(symbol_svg(col, small=True), 100, 100))
            R.queue_svg(symbol_svg(col, small=True), TMP / f"symsmall_{name}.png", 768, 768)
    for fg, bg in (("mint", "night"), ("night", "mint"), ("deep-mint", "mist")):
        R.queue_svg(appicon_svg(C[bg], C[fg], scale=0.56), KIT / f"02_Symbol/PNG_background/seismo-symbol_{fg}_on-{bg}_1024px.png", 1024, 1024)


def symbols_post():
    for name in SYMS:
        for w in (2048, 1024, 512, 256, 128):
            R.resized(TMP / f"sym_{name}.png", KIT / f"02_Symbol/PNG_transparent/seismo-symbol_{name}_{w}px.png", w)
        if name != "deep-mint":
            for w in (48, 32, 24, 16):
                R.resized(TMP / f"symsmall_{name}.png", KIT / f"02_Symbol/PNG_transparent/seismo-symbol-small_{name}_{w}px.png", w)


# ------------------------------------------------------------------ 03 app icon
ICONSETS = {"night": (C["night"], C["mint"]), "mint": (C["mint"], C["night"]), "light": (C["mist"], C["night"])}


def appicons():
    for name, (bg, fg) in ICONSETS.items():
        write(f"03_App_Icon/master/seismo-appicon_{name}.svg", sized(appicon_svg(bg, fg), 1024, 1024))
        R.queue_svg(appicon_svg(bg, fg), KIT / f"03_App_Icon/master/seismo-appicon_{name}_1024px.png", 1024, 1024)
        R.queue_svg(appicon_svg(bg, fg, rounded=True), KIT / f"03_App_Icon/rounded_preview/seismo-appicon_{name}_rounded_512px.png", 512, 512)
    bg, fg = ICONSETS["night"]
    R.queue_svg(appicon_svg(bg, fg, scale=0.50), TMP / "maskable.png", 1024, 1024)
    fav = appicon_svg(bg, fg, small=True, scale=0.72, rounded=True, size=64)
    write("03_App_Icon/web/favicon.svg", sized(fav, 64, 64))
    R.queue_svg(fav, TMP / "favicon.png", 768, 768)
    R.queue_svg(appicon_svg(bg, fg, small=True, scale=0.66), TMP / "small_square.png", 768, 768)
    write("03_App_Icon/web/manifest-snippet.json", json.dumps({
        "name": "Seismo", "short_name": "Seismo", "theme_color": C["night"], "background_color": C["night"], "display": "standalone",
        "icons": [
            {"src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png"},
            {"src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png"},
            {"src": "/icons/icon-maskable-192.png", "sizes": "192x192", "type": "image/png", "purpose": "maskable"},
            {"src": "/icons/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"}]}, indent=2) + "\n")
    write("03_App_Icon/web/head-snippet.html",
          '<link rel="icon" href="/icons/favicon.svg" type="image/svg+xml">\n'
          '<link rel="icon" href="/icons/favicon.ico" sizes="48x48">\n'
          '<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">\n'
          '<link rel="manifest" href="/manifest.webmanifest">\n'
          f'<meta name="theme-color" content="{C["night"]}">\n')


def appicons_post():
    web = KIT / "03_App_Icon/web"
    master = KIT / "03_App_Icon/master/seismo-appicon_night_1024px.png"
    for w in (512, 192):
        R.resized(master, web / f"icon-{w}.png", w)
        R.resized(TMP / "maskable.png", web / f"icon-maskable-{w}.png", w)
    R.resized(master, web / "apple-touch-icon.png", 180)
    Image.open(web / "apple-touch-icon.png").convert("RGB").save(web / "apple-touch-icon.png", optimize=True)
    for w in (48, 32, 16):
        R.resized(TMP / "favicon.png", web / f"favicon-{w}.png", w)
    Image.open(web / "favicon-48.png").save(web / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])


# ------------------------------------------------------------------ 04 colours
def colours():
    sw = KIT / "04_Colors/swatches"
    sw.mkdir(parents=True, exist_ok=True)
    for key, _, hexv, _, _ in COLORS:
        Image.new("RGB", (600, 600), rgb(hexv)).save(sw / f"{key}_{hexv[1:]}.png")
    css = [f"/* Seismo design tokens v{VERSION}. Generated by brand/build/build_kit.py: edit shapes.py, not this file. */", ":root {"]
    css += [f"  --sm-{k}: {h};" for k, _, h, _, _ in COLORS]
    css += ["", "  /* roles, dark theme (default) */",
            "  --sm-bg: var(--sm-night);", "  --sm-card: var(--sm-surface);", "  --sm-border: var(--sm-line);",
            "  --sm-text: var(--sm-white);", "  --sm-text-2: var(--sm-mute);", "  --sm-accent: var(--sm-mint);",
            "  --sm-on-accent: var(--sm-night);", "  --sm-right: var(--sm-mint);", "  --sm-left: var(--sm-ice);",
            "  --sm-flag: var(--sm-amber);", "  --sm-error: var(--sm-coral);", "",
            "  --sm-font: 'Inter', system-ui, sans-serif;", "  --sm-font-mono: 'JetBrains Mono', ui-monospace, monospace;",
            "  --sm-radius: 14px;", "  --sm-radius-card: 20px;", "}", "",
            "/* light theme: print, PDF, export pages */", "[data-theme='light'] {",
            "  --sm-bg: var(--sm-mist);", "  --sm-card: #FFFFFF;", "  --sm-border: #D9E1DF;",
            "  --sm-text: var(--sm-night);", "  --sm-text-2: var(--sm-slate);", "  --sm-accent: var(--sm-deep-mint);",
            "  --sm-on-accent: #FFFFFF;", "  --sm-right: var(--sm-deep-mint);", "  --sm-left: var(--sm-deep-ice);",
            "  --sm-flag: var(--sm-deep-amber);", "  --sm-error: #B3261E;", "}", ""]
    write("04_Colors/tokens.css", "\n".join(css))
    write("04_Colors/tokens.json", json.dumps({
        "version": VERSION,
        "colors": {k: {"name": n, "hex": h, "rgb": list(rgb(h)), "use": u, "group": g} for k, n, h, u, g in COLORS},
        "series": {"dark": {"right": C["mint"], "left": C["ice"]}, "light": {"right": C["deep-mint"], "left": C["deep-ice"]}},
        "fonts": {"text": "Inter", "mono": "JetBrains Mono"}}, indent=2) + "\n")
    cells = "".join(
        f"<div class='s' style='background:{h};color:{C['night'] if luminance(h) > 0.3 else '#fff'};"
        f"{'border:1px solid ' + C['line'] if luminance(h) < 0.02 else ''}'><b>{n}</b><code>{h}</code><span>{u}</span></div>"
        for _, n, h, u, _ in COLORS)
    css = (f"body{{background:{C['night']};font-family:'Inter';padding:56px;color:#fff}}"
           f"h1{{font:800 30px/1 'Inter';letter-spacing:.02em;text-transform:uppercase;margin-bottom:8px}}"
           f"p{{color:{C['mute']};font:500 12px/1 'JetBrains Mono';letter-spacing:.14em;text-transform:uppercase;margin-bottom:36px}}"
           ".g{display:grid;grid-template-columns:repeat(7,1fr);gap:16px}"
           ".s{height:370px;border-radius:20px;padding:18px;display:flex;flex-direction:column;justify-content:flex-end;gap:5px}"
           ".s b{font:700 17px/1.15 'Inter'}.s code{font:500 13px/1 'JetBrains Mono'}.s span{font-size:11.5px;line-height:1.35;opacity:.8}")
    R.queue(R.page(f"<h1>Seismo palette</h1><p>v{VERSION} · right hand mint · left hand ice · amber flags a recording, never a result</p><div class='g'>{cells}</div>",
                   1600, 1000, css, C["night"]), KIT / "04_Colors/seismo-palette_3200x2000.png", 1600, 1000, scale=2)


# ------------------------------------------------------------------ 05 UI elements
UI_CSS = (f"body{{display:flex;align-items:center;justify-content:center}}"
          f".btn{{font:600 16px/1 'Inter';height:52px;padding:0 26px;border-radius:14px;display:inline-flex;align-items:center;gap:10px;white-space:nowrap}}"
          f".btn svg{{width:20px;height:20px}}"
          f".primary{{background:{C['mint']};color:{C['night']}}}"
          f".secondary{{background:{C['surface']};color:#fff;box-shadow:inset 0 0 0 1px {C['line']}}}"
          f".ghost{{color:{C['mint']};padding:0 14px}}"
          f".disabled{{background:{C['line']};color:{C['mute']}}}"
          f".small{{height:38px;font-size:14px;padding:0 16px;border-radius:11px}}"
          f".rec{{width:76px;height:76px;border-radius:50%;box-shadow:inset 0 0 0 4px #fff;display:flex;align-items:center;justify-content:center}}"
          f".rec i{{width:58px;height:58px;border-radius:50%;background:{C['mint']}}}"
          f".rec.on i{{width:28px;height:28px;border-radius:7px}}"
          f".badge{{font:600 11px/1 'JetBrains Mono';letter-spacing:.12em;text-transform:uppercase;height:28px;padding:0 12px;border-radius:14px;"
          f"display:inline-flex;align-items:center;gap:7px;white-space:nowrap;background:{C['surface']};box-shadow:inset 0 0 0 1px {C['line']};color:#fff}}"
          f".badge i{{width:7px;height:7px;border-radius:50%;background:currentColor}}.badge svg{{width:13px;height:13px}}")
ICON = {k: b for k, _, b in ICONS}
BUTTONS = [
    ("btn-primary", f"<span class='btn primary'>Start scan</span>"),
    ("btn-primary-icon", f"<span class='btn primary'>{icon_svg(ICON['scan'])}Start scan</span>"),
    ("btn-primary-small", "<span class='btn primary small'>Save</span>"),
    ("btn-secondary", "<span class='btn secondary'>Record again</span>"),
    ("btn-ghost", "<span class='btn ghost'>Skip this pose</span>"),
    ("btn-disabled", "<span class='btn disabled'>Start scan</span>"),
    ("btn-record", "<span class='rec'><i></i></span>"),
    ("btn-record-stop", "<span class='rec on'><i></i></span>"),
]
BADGES = [
    ("badge-recording", f"<span class='badge' style='color:{C['mint']}'><i></i>REC 00:12</span>"),
    ("badge-measured", f"<span class='badge'>{icon_svg(ICON['check'], C['mint'])}Measured</span>"),
    ("badge-flagged", f"<span class='badge' style='color:{C['amber']}'>{icon_svg(ICON['flag'])}Gaps · not measured</span>"),
    ("badge-saved", f"<span class='badge' style='color:{C['mute']}'>Saved on this device</span>"),
    ("badge-right", f"<span class='badge' style='color:{C['mint']}'><i></i>Right hand</span>"),
    ("badge-left", f"<span class='badge' style='color:{C['ice']}'><i></i>Left hand</span>"),
    ("badge-sample", f"<span class='badge' style='color:{C['mute']}'>Sample data</span>"),
]


def chart_svg(theme):
    dark = theme == "dark"
    card = C["surface"] if dark else "#FFFFFF"
    grid = C["line"] if dark else "#D9E1DF"
    text = "#FFFFFF" if dark else C["night"]
    sub = C["mute"] if dark else C["slate"]
    right = C["mint"] if dark else C["deep-mint"]
    left = C["ice"] if dark else C["deep-ice"]
    W, Hh = 1200, 520
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {Hh}" width="{W}" height="{Hh}" font-family="JetBrains Mono" font-size="12" fill="{sub}">',
         f'<rect width="{W}" height="{Hh}" rx="20" fill="{card}" stroke="{grid}"/>']
    # --- trace, 4 seconds
    x0, x1, yc, amp = 48, 640, 280, 120
    o.append(f'<text x="{x0}" y="52" fill="{text}" font-family="Inter" font-size="18" font-weight="700">Fingertip movement</text>')
    o.append(f'<text x="{x0}" y="76" letter-spacing="1.6">4 S WINDOW · SAMPLE DATA, NOT A RECORDING</text>')
    for s in range(5):
        x = x0 + (x1 - x0) * s / 4
        o.append(f'<path d="M{x:g},130 V430" stroke="{grid}"/><text x="{x:g}" y="456" text-anchor="middle">{s} s</text>')
    o.append(f'<path d="M{x0},{yc} H{x1}" stroke="{grid}"/>')
    def series(fn, col, wdt):
        pts = []
        for i in range(601):
            t = 4 * i / 600
            pts.append(f"{x0 + (x1-x0)*i/600:.1f},{yc - amp*fn(t):.1f}")
        return f'<polyline points="{" ".join(pts)}" fill="none" stroke="{col}" stroke-width="{wdt}" stroke-linejoin="round" stroke-linecap="round"/>'
    o.append(series(lambda t: 0.07*math.sin(2*math.pi*7.1*t) + 0.04*math.sin(2*math.pi*3.3*t + 1), left, 2))
    o.append(series(lambda t: (0.62 + 0.3*math.sin(2*math.pi*0.4*t)) * math.sin(2*math.pi*5.8*t), right, 2.5))
    # --- spectrum, 2 to 12 Hz
    sx0, sx1, sy0, sy1 = 720, 1152, 430, 150
    o.append(f'<text x="{sx0}" y="52" fill="{text}" font-family="Inter" font-size="18" font-weight="700">Spectrum</text>')
    o.append(f'<text x="{sx0}" y="76" letter-spacing="1.6">2 TO 12 HZ</text>')
    fx = lambda f: sx0 + (sx1 - sx0) * (f - 2) / 10
    for f in (2, 4, 6, 8, 10, 12):
        o.append(f'<path d="M{fx(f):g},{sy1-20} V{sy0}" stroke="{grid}"/><text x="{fx(f):g}" y="456" text-anchor="middle">{f}</text>')
    o.append(f'<text x="{sx1}" y="478" text-anchor="end">Hz</text>')
    def spec(fn, col, fill_op):
        pts = [(fx(2 + 10*i/300), sy0 - (sy0 - sy1) * fn(2 + 10*i/300)) for i in range(301)]
        line = " ".join(f"{x:.1f},{y:.1f}" for x, y in pts)
        return (f'<polygon points="{sx0},{sy0} {line} {sx1},{sy0}" fill="{col}" opacity="{fill_op}"/>'
                f'<polyline points="{line}" fill="none" stroke="{col}" stroke-width="2.5" stroke-linejoin="round"/>')
    g = lambda f, m, s: math.exp(-((f - m) / s) ** 2)
    o.append(spec(lambda f: 0.03 + 0.07*g(f, 7.1, 0.5) + 0.04*g(f, 3.3, 0.6), left, 0.10))
    o.append(spec(lambda f: 0.03 + 0.95*g(f, 5.8, 0.42) + 0.10*g(f, 11.6, 0.5), right, 0.14))
    px, py = fx(5.8), sy0 - (sy0 - sy1) * 0.98
    o.append(f'<circle cx="{px:g}" cy="{py:g}" r="5" fill="{right}"/>'
             f'<text x="{px+14:g}" y="{py+6:g}" fill="{text}" font-size="22" font-weight="600">5.8<tspan font-size="13" fill="{sub}"> Hz</tspan></text>')
    # --- legend
    o.append(f'<circle cx="{x0+5}" cy="492" r="5" fill="{right}"/><text x="{x0+18}" y="496" fill="{text}" letter-spacing="1.4">RIGHT HAND</text>'
             f'<circle cx="{x0+150}" cy="492" r="5" fill="{left}"/><text x="{x0+163}" y="496" fill="{text}" letter-spacing="1.4">LEFT HAND</text>')
    o.append("</svg>")
    return "".join(o)


def ui():
    for name, html in BUTTONS:
        R.queue(R.page(html, 600, 400, UI_CSS), TMP / f"ui_buttons_{name}.png", 600, 400, scale=3)
    for name, html in BADGES:
        R.queue(R.page(html, 600, 400, UI_CSS), TMP / f"ui_badges_{name}.png", 600, 400, scale=3)
    for key, _, body in ICONS:
        write(f"05_UI_Elements/icons/svg/{key}.svg", sized(icon_svg(body), 24, 24))
        for cname in ("white", "mint"):
            R.queue_svg(icon_svg(body, C[cname]), TMP / f"icon_{key}_{cname}.png", 384, 384)
    for theme in ("dark", "light"):
        bg = C["night"] if theme == "dark" else C["mist"]
        R.queue(R.page(f"<div style='padding:40px'>{chart_svg(theme)}</div>", 1280, 600, "", bg),
                KIT / f"05_UI_Elements/charts/chart-style_{theme}@2x.png", 1280, 600, scale=2)


def ui_post():
    for group, items in (("buttons", BUTTONS), ("badges", BADGES)):
        for name, _ in items:
            im = Image.open(TMP / f"ui_{group}_{name}.png").convert("RGBA")
            out = KIT / f"05_UI_Elements/{group}/{name}@3x.png"
            out.parent.mkdir(parents=True, exist_ok=True)
            im.crop(im.getbbox()).save(out, optimize=True)
    for key, _, _ in ICONS:
        for cname in ("white", "mint"):
            R.resized(TMP / f"icon_{key}_{cname}.png", KIT / f"05_UI_Elements/icons/png_{cname}/{key}_96px.png", 96)


# ------------------------------------------------------------------ fonts, readme
def fonts_and_readme():
    write("07_Fonts/fonts.css", "/* Serve these files from the app's own origin. No CDN. */\n" + R.fonts_css("./") + "\n")
    write("README.md", f"""# Seismo brand kit v{VERSION}

Generated by `brand/build/build_kit.py`. To change anything, edit `brand/build/shapes.py` and run the script again.

| Folder | What is in it |
|---|---|
| `01_Logo` | The wordmark: SVG, transparent PNG (512 to 4096 px), on-background PNG, tagline lockups in English and Romanian |
| `02_Symbol` | The echo symbol: SVG and PNG, plus the simplified cut for 16 to 48 px |
| `03_App_Icon` | Square masters, rounded previews, and `web/`: the favicon and PWA icon set with manifest and head snippets |
| `04_Colors` | Palette sheet, swatches, `tokens.css`, `tokens.json` |
| `05_UI_Elements` | Buttons, badges, {len(ICONS)} line icons (SVG uses `currentColor`), chart style in dark and light |
| `06_Brandbook_Pages` | The brandbook as PNG pages |
| `07_Fonts` | Inter and JetBrains Mono (SIL Open Font License), with `fonts.css` |
| `Seismo_Brandbook.pdf` | The guidelines |

## The rules that matter most

- Right hand is always mint, left hand is always ice, in every chart and both themes.
- No colour says a measurement is good or bad. Amber flags a problem with a recording (gaps, low frame rate), never with a result.
- The I and its echoes are the only coloured part of the wordmark. Do not redraw, stretch or recolour the logo.
- Below 48 px use the `symbol-small` cut.
- Fonts are served from the app's own origin. No CDN, no third-party requests.
- Sample numbers in this kit are invented. No real recordings were used.
""")


def main():
    if "--book" in sys.argv:  # only the brandbook, from the assets already built
        brandbook.build(chart_svg, BUTTONS, BADGES, UI_CSS)
        return
    for f in (logos, symbols, appicons, colours, ui):
        f()
    print("rendered", R.flush(), "images")
    for f in (logos_post, symbols_post, appicons_post, ui_post):
        f()
    fonts_and_readme()
    brandbook.build(chart_svg, BUTTONS, BADGES, UI_CSS)
    print("files:", sum(1 for p in KIT.rglob("*") if p.is_file()))


if __name__ == "__main__":
    main()
