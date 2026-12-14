"""SciPy reference implementation (independent of the TypeScript DSP)."""
import numpy as np
from scipy import signal


def bandpass(x, fs, lo, hi):
    sos = signal.butter(4, [lo, hi], "band", fs=fs, output="sos")
    return signal.sosfiltfilt(sos, x)


def lowpass(x, fs, fc):
    sos = signal.butter(4, fc, "low", fs=fs, output="sos")
    return signal.sosfiltfilt(sos, x)


def psd(x, fs, nfft=256):
    return signal.welch(x, fs, window="hann", nperseg=4 * fs, noverlap=2 * fs,
                        nfft=nfft, detrend="constant", scaling="density")


def _band(f, lo, hi):
    return (f >= lo) & (f <= hi)


def peak_hz(x, fs, lo, hi):
    f, p = psd(x, fs, nfft=1024)
    idx = np.flatnonzero(_band(f, lo, hi))
    k = idx[np.argmax(p[idx])]
    if k == 0 or k == len(p) - 1:
        return float(f[k])
    a, b, c = p[k - 1], p[k], p[k + 1]
    den = a - 2 * b + c
    delta = 0.0 if den == 0 else 0.5 * (a - c) / den
    return float(f[k] + delta * (f[1] - f[0]))


def regularity(f, p, fp, lo=2.0, hi=20.0):
    """Power of band bins within 1 Hz of fp over total band-bin power."""
    m = _band(f, lo, hi)
    tot = p[m].sum()
    if tot <= 0:
        return 0.0
    near = m & (np.abs(f - fp) <= 1.0)
    return float(p[near].sum() / tot)


def spectral_entropy(f, p, lo, hi):
    m = _band(f, lo, hi)
    q = p[m]
    n = len(q)
    tot = q.sum()
    if n < 2 or tot <= 0:
        return 0.0
    q = q / tot
    q = q[q > 0]
    return float(-(q * np.log(q)).sum() / np.log(n))


def jitter_rms(f, p, fp, lo, hi):
    """Jitter RMS: median PSD of the fast bins (6.5 Hz to hi - 0.5, not within 1 Hz of fp, 2 fp or 3 fp) over the whole band."""
    fast = _band(f, 6.5, hi - 0.5)
    for k in (1, 2, 3):
        fast &= np.abs(f - k * fp) > 1.0
    if not fast.any():
        return None
    return float(np.sqrt(np.median(p[fast]) * (hi - lo)))


def along_tremor_axis(x, y, fs, lo, hi):
    """Raw x, y (mean removed) projected on the principal axis of the band-passed x, y (T9 fix b)."""
    fx, fy = bandpass(x, fs, lo, hi), bandpass(y, fs, lo, hi)
    w, v = np.linalg.eigh(np.cov(np.vstack([fx, fy])))
    u = v[:, np.argmax(w)]
    return (x - x.mean()) * u[0] + (y - y.mean()) * u[1]


def coherence_at(x, y, fs, f0):
    f, c = signal.coherence(x, y, fs, window="hann", nperseg=256, noverlap=128)
    return float(c[np.argmin(np.abs(f - f0))])
