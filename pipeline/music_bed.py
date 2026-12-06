"""Gera uma trilha instrumental provisória (livre de direitos, sintetizada aqui).

Uso: python pipeline/music_bed.py <saida.wav> <segundos> [bpm] [energia 0-1]
Piano em arpejo + pad quente + baixo, progressão I–V–vi–IV (Dó maior), com reverb simples.
Serve como cama de música até ser trocada por uma faixa da Biblioteca de Áudio do YouTube.
"""
import sys, wave
import numpy as np

SR = 44100


def note_freq(n):  # n = semitons a partir do Lá 440
    return 440.0 * 2 ** (n / 12)


def midi(m):
    return note_freq(m - 69)


def piano(f, dur, vel=0.5):
    t = np.arange(int(SR * dur)) / SR
    env = np.exp(-t * 3.2) * (1 - np.exp(-t * 300))
    tone = sum(a * np.sin(2 * np.pi * f * k * t + k) for k, a in [(1, 1), (2, .45), (3, .18), (4, .08), (5, .04)])
    return vel * env * tone


def pad(freqs, dur):
    t = np.arange(int(SR * dur)) / SR
    att = np.minimum(t / 0.8, 1) * np.minimum((dur - t) / 0.8, 1)
    sig = np.zeros_like(t)
    for f in freqs:
        for det in (-0.12, 0, 0.12):
            ff = f * 2 ** (det / 12)
            sig += np.sin(2 * np.pi * ff * t) + 0.3 * np.sin(2 * np.pi * 2 * ff * t)
    return att * sig / (len(freqs) * 3)


def bass(f, dur):
    t = np.arange(int(SR * dur)) / SR
    env = np.exp(-t * 1.5) * (1 - np.exp(-t * 200))
    return env * (np.sin(2 * np.pi * f * t) + 0.25 * np.sin(2 * np.pi * 2 * f * t))


def reverb(x, secs=2.2, mix=0.28, seed=1):
    rng = np.random.default_rng(seed)
    n = int(SR * secs)
    ir = rng.standard_normal(n) * np.exp(-np.arange(n) / SR * 3.0)
    ir[0] = 0
    wet = np.fft.irfft(np.fft.rfft(x, len(x) + n) * np.fft.rfft(ir, len(x) + n))[:len(x)]
    wet /= np.max(np.abs(wet)) + 1e-9
    return (1 - mix) * x / (np.max(np.abs(x)) + 1e-9) + mix * wet


def main():
    out, secs = sys.argv[1], float(sys.argv[2])
    bpm = float(sys.argv[3]) if len(sys.argv) > 3 else 92
    energy = float(sys.argv[4]) if len(sys.argv) > 4 else 0.6
    beat = 60 / bpm
    bar = beat * 4
    # I – V – vi – IV em Dó: acordes (MIDI) e baixo
    prog = [([60, 64, 67, 72], 48), ([59, 62, 67, 71], 43), ([57, 60, 64, 69], 45), ([57, 60, 65, 69], 41)]
    total = int(SR * (secs + 3))
    L = np.zeros(total)
    R = np.zeros(total)
    nbars = int(np.ceil(secs / bar))
    for b in range(nbars):
        chord, bnote = prog[b % 4]
        t0 = int(b * bar * SR)
        section = min(1.0, b / 8)  # entra crescendo nos primeiros compassos
        p = pad([midi(m - 12) for m in chord[:3]], bar + 0.8) * 0.35
        L[t0:t0 + len(p)] += p[:total - t0]
        R[t0:t0 + len(p)] += p[:total - t0]
        if b >= 2:
            bs = bass(midi(bnote - 12 + 12), bar) * 0.5 * section
            L[t0:t0 + len(bs)] += bs[:total - t0]
            R[t0:t0 + len(bs)] += bs[:total - t0]
        pattern = [0, 2, 1, 3, 2, 1, 3, 2] if energy > 0.5 else [0, 2, 1, 3]
        step = bar / len(pattern)
        for i, idx in enumerate(pattern):
            m = chord[idx] + (12 if (b % 8 >= 4 and i % 4 == 3) else 0)
            note = piano(midi(m), 1.6, vel=(0.32 if i % 2 else 0.42) * (0.7 + 0.3 * section))
            s = t0 + int(i * step * SR)
            pan = 0.35 + 0.3 * (idx / 3)
            L[s:s + len(note)] += note[:total - s] * (1 - pan) * 1.4
            R[s:s + len(note)] += note[:total - s] * pan * 1.4
        if energy > 0.5 and b >= 4:  # palmas suaves nos tempos 2 e 4
            rng = np.random.default_rng(b)
            for k in (1, 3):
                s = t0 + int(k * beat * SR)
                n = int(0.12 * SR)
                clap = rng.standard_normal(n) * np.exp(-np.arange(n) / SR * 40) * 0.12 * section
                L[s:s + n] += clap[:total - s]
                R[s:s + n] += clap[:total - s]
    L, R = reverb(L[:int(SR * secs)]), reverb(R[:int(SR * secs)], seed=2)
    fade = int(SR * 3)
    env = np.ones(len(L))
    env[-fade:] = np.linspace(1, 0, fade)
    env[:int(SR * 1.5)] = np.linspace(0, 1, int(SR * 1.5))
    st = np.stack([L * env, R * env], axis=1)
    st = st / np.max(np.abs(st)) * 0.85
    with wave.open(out, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes((st * 32767).astype(np.int16).tobytes())
    print("ok", out, f"{secs:.0f}s")


if __name__ == "__main__":
    main()
