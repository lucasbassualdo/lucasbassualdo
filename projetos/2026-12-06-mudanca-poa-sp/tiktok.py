"""TikTok 1:20: montagem de b-roll cortada no compasso da música + uma frase central fixa.

Uso (da pasta do projeto): ../../.venv/bin/python tiktok.py
Gera media/trilha_tiktok.wav, graphics/tk_frase.png e edl_tiktok.json.
Depois: pipeline/06_render.py ... --edl edl_tiktok.json e a frase é aplicada por cima (ver main).
"""
import json, subprocess, sys
from pathlib import Path
from montagem import CLIPS, face_center, PROJ, ROOT, WORK

BPM = 92
BAR = 60 / BPM * 4          # 2,609 s: um corte por compasso
TOTAL = 80.0
FRASE = 'Em 5 dias,<br>vendemos tudo.<br><span style="color:#C9A27A">O resto foi fé ✦</span>'

# (clipe, entrada, cx manual quando não há rosto) — ordem da história
SHOTS = [
    ("GX010103", 0.8, 0.35),   # café da manhã em Porto Alegre
    ("GX010104", 2.5, None),
    ("GX010111", 2.0, 0.5),    # rua pela janela do carro
    ("GX010106", 1.0, None),   # selfie no sol
    ("GX010106", 15.0, 0.45),  # Jay no portão
    ("GX010107", 2.0, None),
    ("GX010111", 7.5, 0.5),
    ("GX010114", 1.0, None),
    ("GX010112", 13.0, 0.5),   # culto de 4 anos
    ("GX010113", 3.0, 0.4),
    ("GX010105", 24.3, None),
    ("GX010114", 4.5, None),
    ("GX010113", 9.0, 0.6),
    ("GX010106", 24.0, None),
    ("GH010116", 9.0, 0.5),    # casa sendo esvaziada
    ("GH010116", 13.0, 0.45),
    ("GX010123", 8.0, None),   # "recebi uma proposta"
    ("GX010120", 6.5, None),   # elevador em SP
    ("GX010120", 11.0, None),
    ("GX010120", 16.5, None),
    ("GX010123", 20.0, None),
    ("GH010125", 3.0, None),   # Barueri
    ("GX010121", 15.0, 0.4),
    ("GX010122", 3.0, None),
    ("GX010121", 26.0, 0.5),
    ("GX010122", 10.0, None),
    ("GH010125", 6.5, None),
    ("GX010123", 36.0, None),
    ("GX010120", 26.0, None),
    ("GX010123", 43.5, None),  # tchau: último plano segura até o fim
]


def main():
    W, H = 1080, 1920
    segs = []
    for i, (clip, tin, cx_manual) in enumerate(SHOTS):
        dur = BAR if i < len(SHOTS) - 1 else TOTAL - BAR * (len(SHOTS) - 1)
        tout = round(min(tin + dur, CLIPS[clip]["duration"] - 0.05), 3)
        cx, cy, n = face_center(clip, tin, tout)
        if not n:
            cx = cx_manual if cx_manual is not None else 0.5
        segs.append({"id": f"t{i + 1:02d}", "src": CLIPS[clip]["src"], "in": tin, "out": tout,
                     "frame": {"scale": 1.0, "cx": round(cx, 3), "cy": 0.5}, "mute": True,
                     "note": "rosto" if n else "b-roll"})
    music = "media/trilha_tiktok.wav"
    raw = WORK / "trilha_tiktok_raw.wav"
    subprocess.run([sys.executable, str(ROOT / "pipeline" / "music_bed.py"), str(raw), str(TOTAL + 0.5), str(BPM), "0.8"], check=True)
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", str(raw), "-af", "loudnorm=I=-16:TP=-2",
                    "-ar", "48000", str(PROJ / music)], check=True)
    spec = [{"out": str(PROJ / "graphics" / "tk_frase.png"), "template": "center_phrase", "W": W, "H": H,
             "data": {"text": FRASE, "top": 0.42, "size": 0.092}}]
    sp = WORK / "tk_specs.json"
    sp.write_text(json.dumps(spec, ensure_ascii=False))
    subprocess.run(["node", str(ROOT / "graphics" / "render.js"), str(sp)], check=True)
    edl = {"project": PROJ.name, "preset": "notas_cozy", "fps": 30, "resolution": [W, H],
           "segments": segs, "overlays": [],
           "global_overlay": {"png": "graphics/tk_frase.png", "fade_in_at": 0.4},
           "audio": {"loudness_lufs": -14, "music": music, "music_db": 0}}
    (PROJ / "edl_tiktok.json").write_text(json.dumps(edl, ensure_ascii=False, indent=2))
    print(f"TikTok: {len(segs)} cenas, {sum(s['out'] - s['in'] for s in segs):.1f} s")


if __name__ == "__main__":
    main()
