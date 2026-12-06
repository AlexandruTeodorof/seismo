import numpy as np
import tremor_ref as r

FS = 64
T = np.arange(60 * FS) / FS


def test_peak_5hz():
    assert abs(r.peak_hz(np.sin(2 * np.pi * 5.0 * T), FS, 2, 20) - 5.0) < 0.02


def test_peak_7_3hz():
    assert abs(r.peak_hz(np.sin(2 * np.pi * 7.3 * T), FS, 2, 20) - 7.3) < 0.05


def test_regularity_sine_vs_noise():
    f, p = r.psd(np.sin(2 * np.pi * 5.0 * T), FS, nfft=1024)
    assert r.regularity(f, p, 5.0, 2, 20) > 0.9
    x = np.random.default_rng(1).standard_normal(len(T))
    f, p = r.psd(x, FS, nfft=1024)
    assert r.regularity(f, p, r.peak_hz(x, FS, 2, 20), 2, 20) < 0.3


def test_coherence_noisy_copies():
    rng = np.random.default_rng(2)
    s = np.sin(2 * np.pi * 5.0 * T)
    a = s + 0.3 * rng.standard_normal(len(T))
    b = s + 0.3 * rng.standard_normal(len(T))
    assert r.coherence_at(a, b, FS, 5.0) > 0.9
