"""Etapa 1: inventário, proxy 720p e áudio 16 kHz para análise.

Uso: python pipeline/01_ingest.py <projeto>
Gera work/clips.json (ordem cronológica pela data de gravação), work/proxy/*.mp4 e work/audio/*.wav.
O raw/ nunca é alterado.
"""
import sys
from concurrent.futures import ThreadPoolExecutor
from common import project_dir, probe, run, save_json

VIDEO_EXT = {".mp4", ".mov", ".m4v"}


def ingest(clip, work):
    name = clip.stem
    proxy = work / "proxy" / f"{name}.mp4"
    wav = work / "audio" / f"{name}.wav"
    info = probe(clip)
    v = next(s for s in info["streams"] if s["codec_type"] == "video")
    has_audio = any(s["codec_type"] == "audio" for s in info["streams"])
    fps_n, fps_d = v["r_frame_rate"].split("/")
    rot = 0
    for sd in v.get("side_data_list", []):
        rot = int(sd.get("rotation", 0) or 0)
    tags = {**info["format"].get("tags", {}), **v.get("tags", {})}
    if not proxy.exists():
        run(["ffmpeg", "-v", "error", "-y", "-i", str(clip), "-map", "0:v:0", "-map", "0:a:0?",
             "-vf", "scale=-2:720", "-c:v", "libx264", "-preset", "veryfast", "-crf", "26",
             "-c:a", "aac", "-b:a", "128k", str(proxy)])
    if has_audio and not wav.exists():
        run(["ffmpeg", "-v", "error", "-y", "-i", str(clip), "-map", "0:a:0", "-ac", "1", "-ar", "16000", str(wav)])
    return {
        "name": name, "src": f"raw/{clip.name}",
        "duration": float(info["format"]["duration"]),
        "width": int(v["width"]), "height": int(v["height"]),
        "fps": round(int(fps_n) / int(fps_d), 3), "rotation": rot,
        "has_audio": has_audio, "created": tags.get("creation_time", ""),
    }


def main():
    proj = project_dir(sys.argv[1])
    work = proj / "work"
    (work / "proxy").mkdir(parents=True, exist_ok=True)
    (work / "audio").mkdir(parents=True, exist_ok=True)
    clips = sorted(p for p in (proj / "raw").iterdir() if p.suffix.lower() in VIDEO_EXT)
    with ThreadPoolExecutor(max_workers=2) as ex:
        items = list(ex.map(lambda c: ingest(c, work), clips))
    items.sort(key=lambda c: (c["created"], c["name"]))
    save_json(work / "clips.json", items)
    total = sum(c["duration"] for c in items)
    for c in items:
        print(f'{c["name"]:10} {c["created"][:19]:19} {c["duration"]:7.1f}s {c["width"]}x{c["height"]} {c["fps"]}fps')
    print(f"{len(items)} clipes, {total/60:.1f} min de material bruto")


if __name__ == "__main__":
    main()
