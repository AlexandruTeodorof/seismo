"""Rasterising with headless Chrome (the only renderer this kit needs) and Pillow."""
import os, pathlib, shutil, signal, subprocess, tempfile
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

CHROME = shutil.which("google-chrome") or shutil.which("chromium") or shutil.which("chromium-browser")
KIT = pathlib.Path(__file__).resolve().parent.parent / "Seismo_Brand_Kit_v1.0"
FONTS = KIT / "07_Fonts"
TMP = pathlib.Path(tempfile.mkdtemp(prefix="seismo-kit-"))

LATIN = ("U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,"
         "U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD")
LATIN_EXT = ("U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,"
             "U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF")


def fonts_css(base):
    """@font-face rules; base is the URL prefix of the font files."""
    out = []
    for fam, stem in (("Inter", "inter"), ("JetBrains Mono", "jetbrains-mono")):
        for sub, rng in (("latin-ext", LATIN_EXT), ("latin", LATIN)):
            out.append(f"@font-face{{font-family:'{fam}';font-style:normal;font-weight:100 900;font-display:swap;"
                       f"src:url('{base}{stem}-{sub}-wght-normal.woff2') format('woff2');unicode-range:{rng}}}")
    return "\n".join(out)


_jobs = []


def page(body, w, h, css="", bg="transparent"):
    return (f"<!DOCTYPE html><html><head><meta charset='utf-8'><style>{fonts_css(FONTS.as_uri() + '/')}"
            f"*{{box-sizing:border-box;margin:0}}html,body{{width:{w}px;height:{h}px;overflow:hidden;background:{bg}}}"
            f"{css}</style></head><body>{body}</body></html>")


def queue(html, out, w, h, scale=1):
    """Screenshot an HTML string to out (PNG) at w x h CSS px."""
    src = TMP / f"job{len(_jobs)}.html"
    src.write_text(html, encoding="utf-8")
    out = pathlib.Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    _jobs.append((src, out, w, h, scale))


def queue_svg(svg, out, w, h):
    queue(page(f"<div style='width:{w}px;height:{h}px'>{svg}</div>", w, h, "svg{display:block;width:100%;height:100%}"), out, w, h)


def _run(i_job):
    i, (src, out, w, h, scale) = i_job
    err = ""
    for attempt in range(4):  # headless Chrome sometimes hangs: time it out and try again
        prof = TMP / f"p{i}_{attempt}"
        cmd = [CHROME, "--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars",
               "--allow-file-access-from-files", f"--user-data-dir={prof}",
               "--default-background-color=00000000", f"--force-device-scale-factor={scale}",
               f"--window-size={w},{h}", "--virtual-time-budget=1500", f"--screenshot={out}", src.as_uri()]
        out.unlink(missing_ok=True)
        proc = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True, start_new_session=True)
        try:
            err = proc.communicate(timeout=45)[1]
        except subprocess.TimeoutExpired:
            os.killpg(proc.pid, signal.SIGKILL)
            proc.communicate()
            err = "timed out"
        shutil.rmtree(prof, ignore_errors=True)
        if out.exists() and out.stat().st_size > 0:
            return
    raise RuntimeError(f"render failed: {out}\n{err[-400:]}")


def flush():
    with ThreadPoolExecutor(6) as ex:
        list(ex.map(_run, enumerate(_jobs)))
    n = len(_jobs)
    _jobs.clear()
    return n


def resized(src, out, w, h=None):
    """High-quality downscale that keeps transparent edges clean."""
    im = Image.open(src).convert("RGBA")
    h = h or round(im.height * w / im.width)
    out = pathlib.Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    im.convert("RGBa").resize((w, h), Image.LANCZOS).convert("RGBA").save(out, optimize=True)


def pdf(html_path, out):
    cmd = [CHROME, "--headless=new", "--no-sandbox", "--disable-gpu", "--allow-file-access-from-files",
           f"--user-data-dir={TMP / 'pdfprof'}", "--no-pdf-header-footer", "--virtual-time-budget=3000",
           f"--print-to-pdf={out}", pathlib.Path(html_path).as_uri()]
    subprocess.run(cmd, capture_output=True, text=True, check=True)
