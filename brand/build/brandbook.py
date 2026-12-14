"""The Seismo brandbook: A4 landscape pages as HTML, printed to PDF, then to PNG pages."""
import subprocess
from shapes import *          # noqa: F401,F403
import render as R

DATE = "December 2026"
N, S, L, M = C["night"], C["surface"], C["line"], C["mint"]

CSS = f"""
@page{{size:1122px 793px;margin:0}}
*{{box-sizing:border-box;margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}}
body{{background:{N};font-family:'Inter',sans-serif;color:#fff}}
.page{{position:relative;width:1122px;height:793px;padding:40px 56px 62px;display:flex;flex-direction:column;overflow:hidden;page-break-after:always;background:{N}}}
.mono,.top,.foot,.kick,.cap,th{{font-family:'JetBrains Mono',monospace;text-transform:uppercase;letter-spacing:.15em}}
.top,.foot{{display:flex;justify-content:space-between;align-items:center;font-size:9px;font-weight:500;color:{C['mute']}}}
.top span:first-child{{display:flex;align-items:center;gap:8px}} .top svg{{width:13px;height:13px}}
.foot{{position:absolute;left:56px;right:56px;bottom:28px}}
.kick{{font-size:10px;font-weight:600;color:{M};margin-top:24px}}
h1{{font:800 33px/1.04 'Inter';letter-spacing:-.005em;text-transform:uppercase;margin:7px 0 10px}}
.lead{{font-size:13px;line-height:1.5;color:#C5CFD2;max-width:660px}}
.body{{flex:1;min-height:0;margin-top:16px;display:grid;gap:14px}}
.card{{background:{S};border:1px solid {L};border-radius:18px;padding:20px;position:relative;overflow:hidden}}
.center{{display:flex;align-items:center;justify-content:center}}
.cap{{font-size:8.5px;font-weight:500;color:{C['mute']}}}
.card>.cap.b{{position:absolute;left:18px;bottom:14px}}
h3{{font:800 13px/1.2 'Inter';text-transform:uppercase;letter-spacing:.03em;margin-bottom:5px}}
p{{font-size:11.5px;line-height:1.5;color:#C5CFD2}} p b,li b{{color:#fff}}
.mint{{color:{M}}} .mute{{color:{C['mute']}}}
table{{border-collapse:collapse;width:100%}} th{{font-size:8px;font-weight:500;color:{C['mute']};text-align:left;padding:0 8px 7px 0}}
td{{font-size:11px;line-height:1.35;padding:7px 8px 7px 0;border-top:1px solid {L};color:#C5CFD2;vertical-align:middle}} td b{{color:#fff}}
.num{{display:inline-flex;width:19px;height:19px;border-radius:50%;background:{M};color:{N};font:700 10px/19px 'JetBrains Mono';justify-content:center;flex:none}}
.pts{{display:grid;grid-template-columns:repeat(4,1fr);gap:18px}} .pts div{{display:flex;gap:9px}}
.sw{{border-radius:14px;padding:13px;display:flex;flex-direction:column;justify-content:flex-end;gap:3px}}
.sw b{{font:800 12px/1.15 'Inter';text-transform:uppercase;letter-spacing:.02em}} .sw code{{font:600 10.5px/1.2 'JetBrains Mono'}}
.sw small{{font:400 8.5px/1.3 'JetBrains Mono';opacity:.8}} .sw span{{font-size:9.5px;line-height:1.3;opacity:.85;margin-top:2px}}
.chartbox svg{{width:100%;height:auto;display:block}}
.pill{{display:inline-block;font:600 9px/1 'JetBrains Mono';letter-spacing:.1em;padding:5px 8px;border-radius:6px}}
"""


def page(n, section, kicker, title, lead, body, grid=""):
    return f"""<section class="page">
<div class="top"><span>{symbol_svg(M, small=True)}Seismo · Brand guidelines</span><span>{section}</span></div>
<div class="kick">{kicker}</div><h1>{title}</h1><p class="lead">{lead}</p>
<div class="body" style="{grid}">{body}</div>
<div class="foot"><span>v{VERSION} · {DATE}</span><span>{n:02d}</span></div></section>"""


def hsl(hexv):
    import colorsys
    r, g, b = (v / 255 for v in rgb(hexv))
    h, l, s = colorsys.rgb_to_hls(r, g, b)
    return f"HSL {round(h*360)}, {round(s*100)}%, {round(l*100)}%"


def swatch(key, height="100%"):
    _, name, hexv, use, _ = next(c for c in COLORS if c[0] == key)
    fg = N if luminance(hexv) > 0.3 else "#fff"
    border = f"border:1px solid {L};" if luminance(hexv) < 0.02 else ""
    r, g, b = rgb(hexv)
    return (f"<div class='sw' style='background:{hexv};color:{fg};height:{height};{border}'><b>{name}</b><code>{hexv}</code>"
            f"<small>RGB {r}, {g}, {b}<br>{hsl(hexv)}</small><span>{use}</span></div>")


def grade(r):
    if r >= 7: return f"<b style='color:{M}'>AAA</b>"
    if r >= 4.5: return f"<b style='color:{M}'>AA</b>"
    if r >= 3: return f"<b style='color:{C['amber']}'>AA large only</b>"
    return f"<b style='color:{C['coral']}'>Not for text</b>"


def build(chart_svg, BUTTONS, BADGES, UI_CSS):
    ui_css = UI_CSS.split("}", 1)[1]
    parts, ix, ww = wordmark_layout()
    wm = lambda ink=C["white"], acc=M, pad=0, style="": wordmark_svg(ink, acc, pad=pad, attrs=f'style="{style}"')
    P = []

    # 1 cover
    P.append(f"""<section class="page" style="display:block">
<div class="top"><span>Brand guidelines</span><span>v{VERSION} · {DATE}</span></div>
<div style="position:absolute;right:-70px;bottom:-150px;width:620px;opacity:.07">{symbol_svg('#fff')}</div>
<div style="position:absolute;left:0;right:0;top:268px;text-align:center">{wm(style='width:640px')}
<div class="mono" style="font-size:13px;font-weight:500;letter-spacing:.42em;margin-top:44px;color:#DDE4E6">Tremor, measured.</div></div>
<div style="position:absolute;left:56px;bottom:44px;font:800 22px/1 'Inter';text-transform:uppercase">Brand<br>guidelines</div>
<div class="cap" style="position:absolute;right:56px;bottom:46px;text-align:right;line-height:1.7">Logo · Symbol · App icon · Colour<br>Type · Icons · UI · Voice</div></section>""")

    # 2 idea
    traits = [("Measured", "Numbers and traces, with their units and limits."), ("Plain", "Says what was recorded. Never interprets it."),
              ("Private", "Everything stays on the device. The look is quiet to match."), ("Calm", "Dark, flat, one colour. No alarm, no reward.")]
    body = f"""<div style="display:grid;grid-template-rows:auto auto 1fr;gap:14px">
<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
<div class="card"><h3 class="mint">Seismo</h3><p>From the Greek <b>seismos</b>, a shaking: the root of every instrument that writes movement down.</p></div>
<div class="card"><h3 class="mint">Echo</h3><p>A finger that moves leaves fainter outlines either side, like a long exposure. That is the symbol.</p></div></div>
<div class="card"><div class="cap">Tagline</div><div style="font:800 21px/1.2 'Inter';text-transform:uppercase;margin:8px 0 5px">Tremor, measured. <span class="mute">/ Tremor, măsurat.</span></div>
<p>Used under the logo in the lockup files. Not a promise and not a claim: a description.</p></div>
<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:14px">{''.join(f"<div class='card' style='padding:16px'><h3>{a}</h3><p style='font-size:10.5px'>{b}</p></div>" for a, b in traits)}</div></div>
<div class="card center">{symbol_svg(M, attrs='style="width:250px"')}</div>"""
    P.append(page(2, "01 · Brand idea", "01 · The idea", "A small movement,<br>shown plainly.",
                  "Seismo measures finger tremor with a phone camera and shows the result as it is. It is a measurement tool, not a medical device, and the identity never suggests a diagnosis.",
                  body, "grid-template-columns:1.72fr 1fr"))

    # 3 wordmark construction
    x0, x1 = -40, ww + 40
    ann = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-95 -52 {ww+175:g} 196" style="width:100%">'
           f'<g stroke="{C["mute"]}" stroke-width=".7" stroke-dasharray="4 4"><path d="M{x0},3.5 H{x1}"/><path d="M{x0},96.5 H{x1}"/></g>'
           f'<g font-family="JetBrains Mono" font-size="7.5" letter-spacing="1.2" fill="{C["mute"]}"><text x="-92" y="6">CAP</text><text x="-92" y="99">BASE</text></g>'
           f'{wordmark_inner("#fff", M)}'
           f'<g stroke="#fff" stroke-width=".9"><path d="M{x1+14},3.5 V96.5 M{x1+9},3.5 h10 M{x1+9},96.5 h10"/>'
           f'<path d="M-7.5,118 h15 M-7.5,113 v10 M7.5,113 v10"/></g>'
           f'<g font-family="JetBrains Mono" font-size="8" font-weight="600" fill="#fff"><text x="{x1+24}" y="53">H</text><text x="14" y="121">0.16 H</text></g>'
           + "".join(f'<circle cx="{cx:g}" cy="{cy}" r="9" fill="{M}"/><text x="{cx:g}" y="{cy+3}" text-anchor="middle" font-family="JetBrains Mono" font-size="9" font-weight="700" fill="{N}">{k}</text>'
                     for k, cx, cy in ((1, 23.5, -30), (2, ix, -30), (3, ix + 30, 122), (4, ww - 39, -30)))
           + '</svg>')
    pts = [("Monoline", "One stroke weight throughout: 16% of the cap height (H), with round ends and joins."),
           ("The I", "The I is the finger. It is mint and the only coloured letter."),
           ("Echoes", "Two strokes each side: thinner, shorter and fainter as they move out."),
           ("True circle", "The O is a circle and the two S share one curve. Nothing is stretched.")]
    body = (f"<div class='card center' style='padding:10px 40px'>{ann}</div><div class='pts'>"
            + "".join(f"<div><span class='num'>{i+1}</span><span><h3>{a}</h3><p>{b}</p></span></div>" for i, (a, b) in enumerate(pts)) + "</div>")
    P.append(page(3, "02 · Logo", "02 · Primary logo", "The wordmark",
                  "Custom-drawn, rounded, single-weight capitals. It is artwork, not a typeface: always use the supplied files.",
                  body, "grid-template-rows:1fr auto"))

    # 4 clear space
    bx, by, bw, bh = wordmark_box()
    X = CLEAR
    xs = "".join(f'<rect x="{x:g}" y="{y:g}" width="{X}" height="{X}" fill="{M}" fill-opacity=".16" stroke="{M}" stroke-width=".8"/>'
                 f'<text x="{x+X/2:g}" y="{y+X/2+4:g}" text-anchor="middle" font-family="Inter" font-weight="800" font-size="12" fill="{M}">X</text>'
                 for x, y in ((bx, 50 - X / 2), (bx + bw - X, 50 - X / 2), (ww / 2 - X / 2, by), (ww / 2 - X / 2, by + bh - X)))
    clear = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{bx-6:g} {by-6:g} {bw+12:g} {bh+12:g}" style="width:100%">'
             f'<rect x="{bx:g}" y="{by:g}" width="{bw:g}" height="{bh:g}" fill="none" stroke="{M}" stroke-width=".9" stroke-dasharray="5 4"/>{xs}{wordmark_inner("#fff", M)}</svg>')
    body = f"""<div class="card center" style="padding:30px 40px 44px">{clear}<span class="cap b">X = ½ cap height · every supplied logo file already includes this margin</span></div>
<div style="display:grid;grid-template-rows:1fr 1fr 1fr;gap:14px">
<div class="card"><div class="cap">Minimum size · wordmark</div>{wm(style='width:120px;margin:14px 0 8px;display:block')}<p><b>120 px</b> wide on screen · <b>30 mm</b> in print</p></div>
<div class="card"><div class="cap">Minimum size · symbol</div><div style="display:flex;gap:14px;align-items:flex-end;margin:12px 0 8px">{symbol_svg(M, attrs='style="width:48px"')}{symbol_svg(M, small=True, attrs='style="width:24px"')}</div>
<p><b>48 px</b> for the full symbol. From 16 to 47 px use the <b>small cut</b> (one echo per side). <b>8 mm</b> in print.</p></div>
<div class="card"><div class="cap">Placement</div><p style="margin-top:10px">Top-left or centred. Never run text, icons or edges into the clear space. Below 120 px of width, use the symbol alone.</p></div></div>"""
    P.append(page(4, "02 · Logo", "02 · Primary logo", "Clear space and minimum size",
                  "Give the logo room. The clear space is X on every side, where X is half the cap height.", body, "grid-template-columns:2.1fr 1fr"))

    # 5 colour versions
    def ver(bg, ink, acc, label, file, capcol, extra=""):
        return (f"<div class='card center' style='background:{bg};{extra}'>{wm(ink, acc, style='width:74%')}"
                f"<span class='cap b' style='color:{capcol}'><b>{label}</b> · {file}</span></div>")
    body = (ver(N, "#fff", M, "Primary", "logo_white-mint", C["mute"], "grid-row:span 2") +
            ver(C["mist"], N, C["deep-mint"], "Light", "logo_night-mint", C["slate"], "border-color:transparent") +
            ver(M, N, N, "On mint", "logo_night", "#0A3D30", "border-color:transparent") +
            ver(S, "#fff", "#fff", "Mono white", "logo_white", C["mute"]) +
            ver("#fff", N, N, "Mono night", "logo_night", C["slate"], "border-color:transparent"))
    P.append(page(5, "02 · Logo", "02 · Primary logo", "Colour versions",
                  "Four files cover every background. The mint I appears only where it keeps its contrast: on light surfaces it becomes Deep mint, on mint the logo goes one colour.",
                  body, "grid-template-columns:1.25fr 1fr 1fr;grid-template-rows:1fr 1fr"))

    # 6 symbol
    cons = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-14 -6 128 112" style="width:78%">'
            f'<path d="M50,2 V98" stroke="{C["mute"]}" stroke-width=".4" stroke-dasharray="2 2"/>'
            f'<path d="M-6,86 H106" stroke="{C["mute"]}" stroke-width=".4" stroke-dasharray="2 2"/>{symbol_inner(M)}'
            f'<g stroke="#fff" stroke-width=".5"><path d="M37,94 H63 M37,92 v4 M63,92 v4"/><path d="M104,16 V86 M102,16 h4 M102,86 h4"/></g>'
            f'<g font-family="JetBrains Mono" font-size="4" font-weight="600" fill="#fff"><text x="50" y="101" text-anchor="middle">26</text><text x="107" y="52">70</text></g></svg>')
    small = "".join(f"<div style='text-align:center'>{symbol_svg(M, small=True, attrs=f'style=\"width:{s}px;display:block;margin:0 auto 8px\"')}<span class='cap'>{s}</span></div>" for s in (48, 32, 24, 16))
    body = f"""<div class="card center" style="grid-row:span 2;flex-direction:column;gap:6px">{cons}<span class="cap b">100 unit grid · echoes at 62% and 36% opacity</span></div>
<div class="card center">{symbol_svg(M, attrs='style="width:120px"')}<span class="cap b">Mint · default</span></div>
<div class="card center">{symbol_svg('#fff', attrs='style="width:120px"')}<span class="cap b">White · mono</span></div>
<div class="card center" style="background:{M};border-color:transparent">{symbol_svg(N, attrs='style="width:120px"')}<span class="cap b" style="color:#0A3D30">Night on mint</span></div>
<div class="card center" style="gap:26px;align-items:flex-end;padding-bottom:44px">{small}<span class="cap b">Small cut · 16 to 47 px</span></div>"""
    P.append(page(6, "03 · Symbol", "03 · Symbol", "The echo",
                  "One fingertip and the fainter outlines of where it has just been. Use it wherever the name is already present or space is tight: app icon, favicon, loader, watermark.",
                  body, "grid-template-columns:1.3fr 1fr 1fr;grid-template-rows:1fr 1fr"))

    # 7 app icon
    def ic(bg, fg, size, small=False, scale=0.62):
        return appicon_svg(bg, fg, small=small, scale=scale, rounded=True, attrs=f'style="width:{size}px;height:{size}px;flex:none;border-radius:22.5%;box-shadow:0 0 0 1px {L}"')
    rows = [("Web / PWA", "icon-192 · icon-512 · icon-maskable-192 · icon-maskable-512", "192 · 512"),
            ("iOS Home Screen", "apple-touch-icon (square, opaque: iOS rounds it)", "180"),
            ("Browser tab", "favicon.svg · favicon.ico · favicon-16/32/48 (small cut)", "16 · 32 · 48"),
            ("Snippets", "manifest-snippet.json · head-snippet.html", "")]
    body = f"""<div class="card"><div style="display:flex;gap:22px;align-items:flex-end">
<div>{ic(N, M, 132)}<div class="cap" style="margin-top:9px">Primary</div></div>
<div>{ic(M, N, 96)}<div class="cap" style="margin-top:9px">Alternate · mint</div></div>
<div>{ic(C['mist'], N, 96)}<div class="cap" style="margin-top:9px">Flat · light</div></div>
<div style="display:flex;gap:12px;align-items:flex-end;margin-left:14px;padding-bottom:20px">{ic(N, M, 64)}{ic(N, M, 48, True, 0.72)}{ic(N, M, 32, True, 0.72)}{ic(N, M, 16, True, 0.72)}</div></div>
<table style="margin-top:22px"><tr><th>Where</th><th>Files in 03_App_Icon/web</th><th>Sizes (px)</th></tr>
{''.join(f"<tr><td><b>{a}</b></td><td>{b}</td><td>{c}</td></tr>" for a, b, c in rows)}</table>
<p style="margin-top:14px">The outline around the dark icon on this page is only there so it shows against the card: the files have none. Do not add the wordmark, text or effects to the icon, and never round the corners of a master file yourself.</p></div>
<div class="card"><div class="cap">Safe zone</div><div class="center" style="margin:16px 0 14px"><div style="position:relative;width:190px;height:190px">
{appicon_svg(N, M, scale=0.50, attrs='style="width:190px;height:190px;border-radius:8px;outline:1px solid ' + L + '"')}
<div style="position:absolute;inset:19px;border:1.5px dashed #fff;border-radius:50%"></div></div></div>
<p><b>Maskable:</b> the symbol sits inside the central 80% circle, so Android can cut any shape (icon-maskable-*.png).</p>
<p style="margin-top:8px"><b>Seismo is a PWA.</b> There are no native iOS or Android icon folders in this kit.</p></div>"""
    P.append(page(7, "04 · App icon", "04 · App icon", "App icon",
                  "The mint echo on Night, flat. Ship the square master: each platform applies its own mask.", body, "grid-template-columns:2.3fr 1fr"))

    # 8 palette
    core = "".join(swatch(k) for k in ("night", "surface", "line", "mint", "ice", "white", "mute"))
    rest = "".join(swatch(k) for k in ("amber", "coral", "mist", "deep-mint", "deep-ice", "deep-amber", "slate"))
    bar = [("Night 64%", N, "#fff", 64), ("White 16%", "#fff", N, 16), ("Mint 10%", M, N, 10), ("Ice 6%", C["ice"], N, 6), ("", C["amber"], N, 4)]
    body = f"""<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:10px">{core}</div>
<div><div style="display:flex;gap:10px;margin-bottom:7px"><span class="cap" style="flex:2">Functional</span><span class="cap" style="flex:5;padding-left:4px">Light theme · print and PDF</span></div>
<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:10px;height:calc(100% - 20px)">{rest}</div></div>
<div><div class="cap" style="margin-bottom:7px">Suggested proportion on a screen</div><div style="display:flex;height:28px;border-radius:8px;overflow:hidden;border:1px solid {L}">
{''.join(f"<div class='mono' style='width:{w}%;background:{bg};color:{fg};font-size:8.5px;font-weight:700;display:flex;align-items:center;padding-left:9px'>{t}</div>" for t, bg, fg, w in bar)}</div></div>"""
    P.append(page(8, "05 · Colour", "05 · Colour", "Palette",
                  "A night canvas, one mint signal and a cool blue for the other hand. Mint is the brand: keep it for the symbol, the primary action and the right-hand series.",
                  body, "grid-template-rows:1.15fr 1fr auto"))

    # 9 contrast and meaning
    pairs = [("White on Night", "#fff", N), ("Signal mint on Night", M, N), ("Ice on Night", C["ice"], N), ("Mute on Night", C["mute"], N),
             ("Mute on Surface", C["mute"], S), ("Amber on Night", C["amber"], N), ("Coral on Night", C["coral"], N), ("Night on Signal mint", N, M),
             ("Night on Mist", N, C["mist"]), ("Deep mint on Mist", C["deep-mint"], C["mist"]), ("Deep ice on Mist", C["deep-ice"], C["mist"]),
             ("Deep amber on Mist", C["deep-amber"], C["mist"]), ("Slate on Mist", C["slate"], C["mist"]), ("Signal mint on Mist", M, C["mist"])]
    trs = "".join(f"<tr><td style='padding:4px 8px 4px 0'><span class='pill' style='background:{bg};color:{fg};border:1px solid {L}'>Aa</span></td>"
                  f"<td style='padding:4px 8px 4px 0'>{name}</td><td style='padding:4px 8px 4px 0'><b>{contrast(fg, bg):.1f} : 1</b></td><td style='padding:4px 0'>{grade(contrast(fg, bg))}</td></tr>"
                  for name, fg, bg in pairs)
    def chip(col, txt, fg=N):
        return f"<span class='pill' style='background:{col};color:{fg};font-size:10px;padding:8px 11px;border-radius:8px'>{txt}</span>"
    body = f"""<div style="display:grid;grid-template-rows:auto 1fr;gap:14px">
<div class="card"><div class="cap">Hands</div><h3 style="margin-top:9px">Right is mint. Left is ice. Always.</h3>
<p>In every chart, badge and table, in both themes. A reader learns it once.</p>
<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">{chip(M, 'Right')}{chip(C['ice'], 'Left')}
<span style="background:{C['mist']};padding:4px;border-radius:10px;display:inline-flex;gap:6px">{chip(C['deep-mint'], 'Right', '#fff')}{chip(C['deep-ice'], 'Left', '#fff')}</span></div></div>
<div class="card"><div class="cap">Meaning</div><h3 style="margin-top:9px">No colour judges a result.</h3>
<p><b style="color:{C['amber']}">Amber</b> flags a problem with a <b>recording</b>: gaps, a low frame rate, a step that could not be measured.</p>
<p style="margin-top:7px"><b style="color:{C['coral']}">Coral</b> is for the <b>app</b> failing: camera refused, save failed.</p>
<p style="margin-top:7px">Neither is ever used to say a tremor is larger, worse or abnormal. There is no green for "good" and no red for "bad".</p></div></div>
<div class="card"><div class="cap" style="margin-bottom:10px">Contrast (WCAG 2.1) · measured from the tokens</div><table><tr><th></th><th>Pair</th><th>Ratio</th><th>Grade</th></tr>{trs}</table>
<p style="margin-top:9px;font-size:10.5px">Signal mint fails on light surfaces: use Deep mint for text and lines there, and keep Signal mint for dark screens.</p></div>"""
    P.append(page(9, "05 · Colour", "05 · Colour", "Meaning and contrast",
                  "Two rules protect the patient and the clinician from reading something the data does not say. Text colours come only from pairs that pass WCAG AA.",
                  body, "grid-template-columns:1fr 1.5fr"))

    # 10 type
    styles = [("Title", "<span style='font:700 26px/1.1 Inter'>Ține mâna nemișcată</span>", "Inter Bold 700 · 28 / 32"),
              ("Heading", "<span style='font:600 18px/1.2 Inter'>Right hand, fingers up</span>", "Inter SemiBold 600 · 20 / 26"),
              ("Body", "<span style='font:400 14px/1.4 Inter;color:#fff'>Hold still for 30 seconds. The phone stays where it is.</span>", "Inter Regular 400 · 16 / 24"),
              ("Small", f"<span style='font:400 12px/1.4 Inter;color:{C['mute']}'>Saved on this device. Nothing is sent anywhere.</span>", "Inter Regular 400 · 14 / 20 · Mute"),
              ("Label", f"<span class='mono' style='font-size:10.5px;font-weight:600;color:{M}'>Mâna dreaptă · degete în sus</span>", "JetBrains Mono 600 · 11 / 16 · +12% · caps"),
              ("Numeric", f"<span style=\"font:600 34px/1 'JetBrains Mono';letter-spacing:-.03em\">5.8<span style='font-size:15px;color:{C['mute']}'> Hz</span></span>", "JetBrains Mono 600 · tabular · unit in Mute"),
              ("Display", "<span style='font:800 24px/1.05 Inter;text-transform:uppercase'>Brand use only</span>", "Inter ExtraBold 800 · caps · not in the app")]
    body = f"""<div style="display:grid;grid-template-rows:1.2fr 1fr;gap:14px">
<div class="card"><div style="font:800 92px/0.9 Inter;letter-spacing:-.03em">Aa</div><h3 style="margin-top:12px">Inter</h3><p class="cap" style="margin-bottom:9px">Variable · weight 100 to 900</p>
<p style="font-size:12px;color:#fff;line-height:1.55">ABCDEFGHIJKLMNOPQRSTUVWXYZ<br>abcdefghijklmnopqrstuvwxyz<br><b>0123456789 ăâîșț ĂÂÎȘȚ</b></p></div>
<div class="card"><div style="font:600 46px/1 'JetBrains Mono';letter-spacing:-.03em">0.42</div><h3 style="margin-top:10px">JetBrains Mono</h3>
<p class="cap" style="margin-bottom:7px">Numbers, units, labels</p><p style="font:500 11.5px/1.5 'JetBrains Mono';color:#fff">0123456789 Hz fps s % ± ăâîșț</p></div></div>
<div class="card"><table><tr><th>Style</th><th>Sample</th><th>Specification (mobile)</th></tr>
{''.join(f"<tr><td><b>{a}</b></td><td style='padding:9px 8px 9px 0;color:#fff'>{b}</td><td style='font-size:10px'>{c}</td></tr>" for a, b, c in styles)}</table>
<p style="margin-top:12px">Sentence case everywhere in the app. Every number carries its unit. Both families are open source (SIL OFL), include Romanian diacritics, and ship in <b>07_Fonts</b> to be served from the app's own origin: no CDN.</p></div>"""
    P.append(page(10, "06 · Typography", "06 · Typography", "Inter and JetBrains Mono",
                  "Inter reads calmly at small sizes on a phone. JetBrains Mono sets every measured number, so digits line up and a result never looks like prose.",
                  body, "grid-template-columns:1fr 2.15fr"))

    # 11 icons
    cells = "".join(f"<div style='text-align:center'>{icon_svg(b, '#fff', 'style=\"width:34px;height:34px\"')}<div class='cap' style='margin-top:8px;font-size:7.5px;letter-spacing:.1em'>{n}</div></div>" for _, n, b in ICONS)
    def st(bg, col):
        return f"<span style='display:inline-flex;width:42px;height:42px;border-radius:11px;background:{bg};align-items:center;justify-content:center'>{icon_svg(ICONS[0][2], col, 'style=\"width:22px\"')}</span>"
    grid = (f'<svg viewBox="0 0 24 24" style="width:112px;height:112px;background:{N};border-radius:10px;flex:none">'
            + "".join(f'<path d="M{i},0V24M0,{i}H24" stroke="{L}" stroke-width=".06"/>' for i in range(1, 24))
            + f'<rect x="2" y="2" width="20" height="20" fill="none" stroke="{M}" stroke-width=".1" stroke-dasharray=".5 .5"/>'
            + f'<g fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">{ICONS[0][2]}</g></svg>')
    body = f"""<div class="card" style="display:grid;grid-template-columns:repeat(5,1fr);align-items:center;padding:14px 20px">{cells}</div>
<div style="display:grid;grid-template-rows:auto auto 1fr;gap:14px">
<div class="card" style="display:flex;gap:16px;align-items:center">{grid}<p><b>24 px grid</b><br>2 px stroke<br>Round ends and joins<br>2 px safe margin<br>No fills</p></div>
<div class="card"><div class="cap">States</div><div style="display:flex;gap:8px;margin:10px 0">{st(S, C['mute'])}{st(S, M)}{st(M, N)}{st(C['mist'], N)}</div>
<p>Inactive: Mute · Active: mint · On mint or light: Night.</p></div>
<div class="card"><div class="cap">Files</div><p style="margin-top:8px">{len(ICONS)} icons as SVG (stroke = currentColor) and 96 px PNG in white and mint: <b>05_UI_Elements/icons</b>. The four pose icons are first drafts, to be redrawn with the scan screens.</p></div></div>"""
    P.append(page(11, "07 · Iconography", "07 · Iconography", "Icons",
                  "Icons share the wordmark's construction: one rounded line, no fills. Each names a thing or an action, never a judgement.", body, "grid-template-columns:2.1fr 1fr"))

    # 12 UI and charts
    body = f"""<style>{ui_css}</style><div style="display:grid;grid-template-rows:auto auto 1fr;gap:14px">
<div class="card"><div class="cap" style="margin-bottom:12px">Buttons</div><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;zoom:.8">{''.join(h for _, h in BUTTONS)}</div></div>
<div class="card"><div class="cap" style="margin-bottom:12px">Badges</div><div style="display:flex;gap:8px;flex-wrap:wrap;zoom:.9">{''.join(h for _, h in BADGES)}</div></div>
<div class="card"><div class="cap">Rules</div><p style="margin-top:8px">One primary button per screen, in mint. The record button sits over the camera view. Radius 14 px on controls, 20 px on cards. A badge states a fact about a recording: it never grades one.</p></div></div>
<div style="display:grid;grid-template-rows:auto 1fr;gap:14px"><div class="chartbox">{chart_svg('dark')}</div>
<div style="display:grid;grid-template-columns:1.25fr 1fr;gap:14px"><div class="chartbox" style="background:{C['mist']};border-radius:14px;padding:10px;align-self:start">{chart_svg('light')}</div>
<div class="card"><div class="cap">Charts</div><p style="margin-top:8px">Lines 2 to 2.5 px, round joins. Grid in Line. Axis text in JetBrains Mono. The peak carries its number and unit. Light theme for print. Sample data is always labelled.</p></div></div></div>"""
    P.append(page(12, "08 · UI and charts", "08 · UI and charts", "Controls and charts",
                  "The pieces the scan, history and export screens are built from. All values here are invented samples.", body, "grid-template-columns:1fr 1.55fr"))

    # 13 voice
    princ = [("Say what was measured", "Number, unit, hand, pose, date. Nothing more."), ("Say what to do next", "One clear instruction at a time, shown as well as told."),
             ("Flag, never guess", "If a recording has gaps, say so and offer to redo it."), ("No verdicts", "The neurologist interprets. Seismo does not.")]
    say = [("Hold your hand still for 30 seconds.", "Ține mâna nemișcată 30 de secunde."),
           ("Right hand, fingers up: 5.8 Hz.", "Mâna dreaptă, degete în sus: 5,8 Hz."),
           ("This recording has gaps, so it was not measured. Record it again?", "Înregistrarea are goluri, așa că nu a fost măsurată. O reiei?"),
           ("Saved on this device. Nothing is sent anywhere.", "Salvat pe acest dispozitiv. Nimic nu este trimis nicăieri.")]
    dont = ["Your tremor is worse today.", "Great job! Your score improved.", "Result: abnormal.", "You may have essential tremor."]
    avoid = "diagnosis · normal / abnormal · score · good / bad · better / worse · healthy · severe · congratulations"
    body = f"""<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:14px">{''.join(f"<div class='card' style='padding:16px'><h3>{a}</h3><p>{b}</p></div>" for a, b in princ)}</div>
<div style="display:grid;grid-template-columns:1.9fr 1fr;gap:14px">
<div class="card"><table><tr><th style="color:{M}">Say · English</th><th style="color:{M}">Spune · Română</th></tr>
{''.join(f"<tr><td style='color:#fff;width:50%;font-size:13.5px;padding:15px 14px 15px 0'>{a}</td><td style='color:#fff;font-size:13.5px;padding:15px 0'>{b}</td></tr>" for a, b in say)}</table></div>
<div class="card"><table><tr><th style="color:{C['coral']}">Never</th></tr>{''.join(f"<tr><td style='font-size:13px;padding:13px 0'><s style='text-decoration-color:{C['coral']}'>{d}</s></td></tr>" for d in dont)}</table>
<div class="cap" style="margin-top:12px">Words to avoid</div><p style="margin-top:5px;font-size:10.5px">{avoid}</p></div></div>"""
    P.append(page(13, "09 · Voice", "09 · Voice", "Plain, short, measured",
                  "Seismo is not a medical device and gives no diagnosis. The words follow the same rule as the colours: describe the measurement, never judge it. Romanian and English from day one.",
                  body, "grid-template-rows:auto 1fr"))

    html = (f"<!DOCTYPE html><html lang='en'><head><meta charset='utf-8'><title>Seismo brand guidelines v{VERSION}</title>"
            f"<style>{R.fonts_css(R.FONTS.as_uri() + '/')}{CSS}</style></head><body>{''.join(P)}</body></html>")
    src = R.TMP / "brandbook.html"
    src.write_text(html, encoding="utf-8")
    out = R.KIT / "Seismo_Brandbook.pdf"
    R.pdf(src, out)
    pages = R.KIT / "06_Brandbook_Pages"
    pages.mkdir(exist_ok=True)
    for old in pages.glob("*.png"):
        old.unlink()
    subprocess.run(["gs", "-q", "-dNOPAUSE", "-dBATCH", "-sDEVICE=png16m", "-r192", "-dDownScaleFactor=1", "-dTextAlphaBits=4",
                    "-dGraphicsAlphaBits=4", f"-sOutputFile={pages}/seismo-brandbook_%02d.png", str(out)], check=True)
    print("brandbook pages:", len(list(pages.glob('*.png'))))
