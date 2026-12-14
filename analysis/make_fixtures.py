"""Generate JSON fixtures from the SciPy reference. Run: .venv/bin/python make_fixtures.py"""
import json
from pathlib import Path
import numpy as np
import tremor_ref as r

FS = 64
N = 60 * FS
T = np.arange(N) / FS
OUT = Path(__file__).resolve().parent.parent / "fixtures" / "reference"
rng = np.random.default_rng(20261205)


def rnd(a):
    return [float(f"{v:.12g}") for v in np.asarray(a, dtype=float)]


def mix(freqs_amps, drift=0.0, noise=0.1):
    x = sum(a * np.sin(2 * np.pi * f * T + rng.uniform(0, 2 * np.pi)) for f, a in freqs_amps)
    x = x + drift * np.sin(2 * np.pi * 0.3 * T + rng.uniform(0, 2 * np.pi))
    return x + noise * rng.standard_normal(N)


def dump(name, obj):
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / name).write_text(json.dumps(obj, separators=(",", ":")))


base = mix([(5.0, 1.0)], drift=2.0, noise=0.2)
cases = []
for nm, kind, lo, hi, fn in [
    ("band_2_20", "band", 2, 20, lambda x: r.bandpass(x, FS, 2, 20)),
    ("band_2_13.5", "band", 2, 13.5, lambda x: r.bandpass(x, FS, 2, 13.5)),
    ("low_1", "low", None, 1, lambda x: r.lowpass(x, FS, 1)),
]:
    cases.append({"name": nm, "fs": FS, "lo": lo, "hi": hi, "kind": kind,
                  "input": rnd(base), "output": rnd(fn(base))})
dump("filter.json", {"cases": cases})

w_in = {
    "mix_5_9": mix([(5.0, 1.0), (9.0, 0.5)], noise=0.3),
    "mix_4p3_7p7_12": mix([(4.3, 1.0), (7.7, 0.7), (12.0, 0.3)], drift=0.5, noise=0.2),
}
wc = []
for nm, x in w_in.items():
    for nfft in (256, 1024):
        f, p = r.psd(x, FS, nfft=nfft)
        wc.append({"name": f"{nm}_nfft{nfft}", "fs": FS, "nfft": nfft,
                   "input": rnd(x), "f": rnd(f), "p": rnd(p)})
dump("welch.json", {"cases": wc})


def metric_case(name, x, lo, hi, other=None):
    x = np.array(rnd(x))
    f, p = r.psd(x, FS, nfft=1024)
    pk = r.peak_hz(x, FS, lo, hi)
    c = {"name": name, "fs": FS, "lo": lo, "hi": hi, "input": rnd(x), "peakHz": pk,
         "regularity": r.regularity(f, p, pk, lo, hi),
         "spectralEntropy": r.spectral_entropy(f, p, lo, hi),
         "jitterRms": r.jitter_rms(f, p, pk, lo, hi)}
    if other is not None:
        o = np.array(rnd(other))
        c["coherenceWith"] = rnd(o)
        c["coherence"] = r.coherence_at(x, o, FS, pk)
    return c


s5 = mix([(5.0, 1.0)], noise=0.05)
common = np.sin(2 * np.pi * 6.0 * T)
mc = [
    metric_case("sine5_clean", s5, 2, 20),
    metric_case("sine7p3_noisy", mix([(7.3, 1.0)], noise=0.5), 2, 20),
    metric_case("white_noise", rng.standard_normal(N), 2, 20),
    metric_case("two_tones_band_2_13.5", mix([(5.0, 1.0), (9.0, 0.6)], noise=0.2), 2, 13.5),
    metric_case("coherent_pair", common + 0.3 * rng.standard_normal(N), 2, 20,
                other=common + 0.3 * rng.standard_normal(N)),
    metric_case("incoherent_pair", mix([(5.0, 1.0)], noise=0.3), 2, 20,
                other=mix([(9.0, 1.0)], noise=1.0)),
]
dump("metrics.json", {"cases": mc})

# T9 fix b: a 6 Hz tremor along one direction, a ten times larger slow drift along another, noise on both
a = np.pi / 5
trem = 0.01 * np.sin(2 * np.pi * 6.0 * T)
drift = 0.1 * np.sin(2 * np.pi * 0.3 * T)
ax_x = np.array(rnd(trem * np.cos(a) + drift + 0.002 * rng.standard_normal(N)))
ax_y = np.array(rnd(trem * np.sin(a) + 0.002 * rng.standard_normal(N)))
dump("axis.json", {"cases": [{"name": "tremor_vs_drift", "fs": FS, "lo": 2, "hi": 20, "x": rnd(ax_x), "y": rnd(ax_y),
                               "output": rnd(r.along_tremor_axis(ax_x, ax_y, FS, 2, 20))}]})
# a tremor with a strong second harmonic: the harmonic is not counted as jitter
dump("harmonic.json", {"cases": [metric_case("sine3_with_harmonic", mix([(3.0, 1.0), (6.0, 0.4), (9.0, 0.3)], noise=0.05), 2, 20)]})
for c in mc:
    print(c["name"], c["peakHz"], c["regularity"], c["spectralEntropy"], c.get("coherence"))
