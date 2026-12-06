"""Etapa 3: análise visual e sonora de cada clipe.

Uso: python pipeline/03_analyze.py <projeto>
Para cada segundo de cada clipe (a partir do proxy): rostos (quantidade, centro, tamanho),
nitidez (variância do Laplaciano), brilho, movimento e volume. Gera work/analysis/<clipe>.json
e folhas de quadros em work/sheets/<clipe>.jpg (1 quadro a cada N s, com timestamp).
"""
import sys
from concurrent.futures import ProcessPoolExecutor
import cv2
import numpy as np
from common import project_dir, load_json, save_json, run

SAMPLE_FPS = 2


def detector():
    base = cv2.data.haarcascades
    return (cv2.CascadeClassifier(base + "haarcascade_frontalface_default.xml"),
            cv2.CascadeClassifier(base + "haarcascade_profileface.xml"))


def faces_in(gray, front, prof):
    h, w = gray.shape
    min_side = int(h * 0.07)
    boxes = list(front.detectMultiScale(gray, 1.15, 6, minSize=(min_side, min_side)))
    if not boxes:
        boxes = list(prof.detectMultiScale(gray, 1.15, 6, minSize=(min_side, min_side)))
        if not boxes:
            flipped = cv2.flip(gray, 1)
            boxes = [(w - x - bw, y, bw, bh) for x, y, bw, bh in prof.detectMultiScale(flipped, 1.15, 6, minSize=(min_side, min_side))]
    return [{"cx": round((x + bw / 2) / w, 3), "cy": round((y + bh / 2) / h, 3), "size": round(bh / h, 3)}
            for x, y, bw, bh in boxes]


def rms_per_second(wav_path, duration):
    import wave
    try:
        with wave.open(str(wav_path)) as wf:
            sr = wf.getframerate()
            data = np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16).astype(np.float32) / 32768
    except FileNotFoundError:
        return [None] * int(duration + 1)
    out = []
    for i in range(int(duration + 1)):
        seg = data[i * sr:(i + 1) * sr]
        out.append(round(float(20 * np.log10(np.sqrt(np.mean(seg ** 2)) + 1e-9)), 1) if len(seg) else None)
    return out


def analyze(args):
    proj, clip = args
    work = proj / "work"
    out = work / "analysis" / f'{clip["name"]}.json'
    if out.exists():
        return clip["name"], "cached"
    front, prof = detector()
    cap = cv2.VideoCapture(str(work / "proxy" / f'{clip["name"]}.mp4'))
    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    step = max(1, int(round(fps / SAMPLE_FPS)))
    samples, prev, idx = [], None, 0
    while True:
        ok = cap.grab()
        if not ok:
            break
        if idx % step == 0:
            ok, frame = cap.retrieve()
            if not ok:
                break
            small = cv2.resize(frame, (640, 360))
            gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
            motion = float(np.mean(cv2.absdiff(gray, prev))) if prev is not None else 0.0
            prev = gray
            samples.append({
                "t": round(idx / fps, 2),
                "faces": faces_in(gray, front, prof),
                "sharp": round(float(cv2.Laplacian(gray, cv2.CV_64F).var()), 1),
                "bright": round(float(gray.mean()), 1),
                "motion": round(motion, 1),
            })
        idx += 1
    cap.release()
    rms = rms_per_second(work / "audio" / f'{clip["name"]}.wav', clip["duration"])
    save_json(out, {"clip": clip["name"], "sample_fps": SAMPLE_FPS, "samples": samples, "rms_db": rms})
    return clip["name"], f"{len(samples)} amostras"


def sheet(proj, clip):
    work = proj / "work"
    dst = work / "sheets" / f'{clip["name"]}.jpg'
    if dst.exists():
        return
    dst.parent.mkdir(parents=True, exist_ok=True)
    every = max(2, round(clip["duration"] / 24))
    run(["ffmpeg", "-v", "error", "-y", "-i", str(work / "proxy" / f'{clip["name"]}.mp4'),
         "-vf", f"fps=1/{every},scale=320:-2,drawtext=text='%{{pts\\:hms}}':x=6:y=6:fontsize=20:fontcolor=yellow:box=1:boxcolor=black@0.6,tile=6x4",
         "-frames:v", "1", str(dst)])


def main():
    proj = project_dir(sys.argv[1])
    clips = load_json(proj / "work" / "clips.json")
    for c in clips:
        sheet(proj, c)
    with ProcessPoolExecutor(max_workers=3) as ex:
        for name, msg in ex.map(analyze, [(proj, c) for c in clips]):
            print(name, msg, flush=True)


if __name__ == "__main__":
    main()
