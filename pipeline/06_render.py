"""Etapa 6: monta o vídeo a partir do edl.json (cortes → zoom/reenquadramento → overlays → áudio).

Uso: python pipeline/06_render.py <projeto> [--edl edl.json] [--out out/final.mp4] [--final]
        [--only s010,s011]   (preview de trechos)

Formato: o EDL define "resolution" ([1920,1080] para YouTube, [1080,1920] para Shorts).
Cada segmento: src, in, out, opcional "frame": {"scale":1.0,"cx":0.5,"cy":0.5} (centro do recorte
em fração do quadro original), "speed" (ex.: 1.0), "mute" (true para cenas sem fala),
"audio_gain_db". Overlays: {"id","png" (caminho relativo ao projeto), "seg": id, "at": s, "duration": s}
ou overlays em tela cheia "card" (inseridos entre segmentos com "before": id).
Áudio final: afftdn leve + compressor + loudnorm −14 LUFS; música opcional com ducking.
"""
import argparse, json, shutil, subprocess
from pathlib import Path
from common import project_dir, load_json, probe

FADE = 0.015


def seg_filter(seg, W, H, srcw, srch, fps):
    fr = seg.get("frame", {})
    scale = float(fr.get("scale", 1.0))
    cx, cy = float(fr.get("cx", 0.5)), float(fr.get("cy", 0.5))
    # recorte com a proporção de saída, o maior possível dentro da fonte, dividido pelo zoom
    out_ar = W / H
    if srcw / srch > out_ar:
        ch = srch / scale
        cw = ch * out_ar
    else:
        cw = srcw / scale
        ch = cw / out_ar
    cw, ch = int(cw) // 2 * 2, int(ch) // 2 * 2
    x = min(max(cx * srcw - cw / 2, 0), srcw - cw)
    y = min(max(cy * srch - ch / 2, 0), srch - ch)
    vf = f"crop={cw}:{ch}:{int(x)}:{int(y)},scale={W}:{H}:flags=lanczos,setsar=1,fps={fps}"
    if seg.get("speed", 1.0) != 1.0:
        vf += f",setpts=PTS/{seg['speed']}"
    return vf


def render_segment(proj, seg, W, H, fps, tmp, crf, preset, overlays):
    src = proj / seg["src"]
    info = probe(src)
    v = next(s for s in info["streams"] if s["codec_type"] == "video")
    srcw, srch = int(v["width"]), int(v["height"])
    rot = 0
    for sd in v.get("side_data_list", []):
        rot = abs(int(sd.get("rotation", 0) or 0))
    if rot in (90, 270):
        srcw, srch = srch, srcw
    has_audio = any(s["codec_type"] == "audio" for s in info["streams"])
    dur = (seg["out"] - seg["in"]) / seg.get("speed", 1.0)
    out = tmp / f'{seg["id"]}.mp4'
    vf = seg_filter(seg, W, H, srcw, srch, fps)
    inputs = ["-ss", f'{seg["in"]:.3f}', "-t", f'{seg["out"] - seg["in"]:.3f}', "-i", str(src)]
    chain = f"[0:v]{vf}[v0]"
    last = "v0"
    for i, ov in enumerate(overlays, start=1):
        inputs += ["-loop", "1", "-t", f"{dur:.3f}", "-i", str(proj / ov["png"])]
        st, d = ov["at"], ov["duration"]
        fi, fo = ov.get("fade_in", 0.25), ov.get("fade_out", 0.2)
        chain += (f";[{i}:v]format=rgba,scale={W}:{H},fade=in:st={st}:d={fi}:alpha=1,"
                  f"fade=out:st={st + d - fo}:d={fo}:alpha=1[o{i}]"
                  f";[{last}][o{i}]overlay=0:0:enable='between(t,{st},{st + d})'[v{i}]")
        last = f"v{i}"
    gain = seg.get("audio_gain_db", 0)
    if has_audio and not seg.get("mute"):
        a = f"[0:a]aresample=48000,volume={gain}dB"
        if seg.get("speed", 1.0) != 1.0:
            a += f",atempo={seg['speed']}"
        a += f",afade=in:d={FADE},afade=out:st={max(dur - FADE, 0):.3f}:d={FADE}[a]"
        chain += ";" + a
        amap = ["-map", "[a]"]
    else:
        inputs += ["-f", "lavfi", "-t", f"{dur:.3f}", "-i", "anullsrc=r=48000:cl=stereo"]
        amap = ["-map", f"{len(overlays) + 1}:a"]
    cmd = ["ffmpeg", "-v", "error", "-y", *inputs, "-filter_complex", chain, "-map", f"[{last}]", *amap,
           "-t", f"{dur:.3f}", "-c:v", "libx264", "-preset", preset, "-crf", str(crf), "-pix_fmt", "yuv420p",
           "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", str(out)]
    subprocess.run(cmd, check=True)
    return out


def render_card(proj, card, W, H, fps, tmp, crf, preset):
    out = tmp / f'{card["id"]}.mp4'
    d = card["duration"]
    cmd = ["ffmpeg", "-v", "error", "-y", "-loop", "1", "-t", f"{d}", "-i", str(proj / card["png"]),
           "-f", "lavfi", "-t", f"{d}", "-i", "anullsrc=r=48000:cl=stereo",
           "-vf", f"scale={W}:{H},format=yuv420p,fps={fps},fade=in:d=0.2,fade=out:st={d - 0.2}:d=0.2",
           "-c:v", "libx264", "-preset", preset, "-crf", str(crf), "-c:a", "aac", "-b:a", "192k",
           "-shortest", str(out)]
    subprocess.run(cmd, check=True)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("project")
    ap.add_argument("--edl", default="edl.json")
    ap.add_argument("--out", default=None)
    ap.add_argument("--final", action="store_true")
    ap.add_argument("--only", default=None)
    ap.add_argument("--remix", action="store_true", help="só refaz o áudio sobre o joined.mp4 já renderizado")
    a = ap.parse_args()
    proj = project_dir(a.project)
    edl = load_json(proj / a.edl)
    W, H = edl["resolution"]
    fps = edl.get("fps", 30)
    crf, preset = (18, "slow") if a.final else (20, "veryfast")
    only = set(a.only.split(",")) if a.only else None
    tmp = proj / "work" / "render" / Path(a.edl).stem
    tmp.mkdir(parents=True, exist_ok=True)
    overlays = [o for o in edl.get("overlays", []) if "seg" in o]
    cards = {c["before"]: c for c in edl.get("overlays", []) if c.get("type") == "card"}
    parts = []
    for seg in ([] if a.remix else edl["segments"]):
        if only and seg["id"] not in only:
            continue
        if seg["id"] in cards and not only:
            parts.append(render_card(proj, cards[seg["id"]], W, H, fps, tmp, crf, preset))
        ovs = [o for o in overlays if o["seg"] == seg["id"]]
        parts.append(render_segment(proj, seg, W, H, fps, tmp, crf, preset, ovs))
        print("ok", seg["id"], flush=True)
    if edl.get("end_card") and not only and not a.remix:
        parts.append(render_card(proj, {"id": "end", **edl["end_card"]}, W, H, fps, tmp, crf, preset))
    lst = tmp / "concat.txt"
    joined = tmp / "joined.mp4"
    if not a.remix:
      lst.write_text("".join(f"file '{p}'\n" for p in parts))
      subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(lst),
                    "-c", "copy", str(joined)], check=True)
    out = proj / (a.out or f"out/{Path(a.edl).stem}{'' if a.final else '_preview'}.mp4")
    out.parent.mkdir(parents=True, exist_ok=True)
    audio = edl.get("audio", {})
    lufs = audio.get("loudness_lufs", -14)
    voice = f"afftdn=nf=-25,dynaudnorm=f=200:g=11:m=12,acompressor=threshold=-18dB:ratio=3:attack=10:release=200,loudnorm=I={lufs}:TP=-1.5:LRA=11"
    music = audio.get("music")
    if music:
        mvol = audio.get("music_db", -26)
        fc = (f"[0:a]{voice},asplit=2[vo][sc];[1:a]aloop=loop=-1:size=2e9,volume={mvol}dB[m];"
              f"[m][sc]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=400[md];"
              f"[vo][md]amix=inputs=2:duration=first:normalize=0,loudnorm=I={lufs}:TP=-2:LRA=11[a]")
        cmd = ["ffmpeg", "-v", "error", "-y", "-i", str(joined), "-i", str(proj / music),
               "-filter_complex", fc, "-map", "0:v", "-map", "[a]"]
    else:
        cmd = ["ffmpeg", "-v", "error", "-y", "-i", str(joined), "-af", voice, "-map", "0:v", "-map", "0:a"]
    g = edl.get("global_overlay")
    if g:  # um PNG por cima do vídeo inteiro (ex.: frase central do TikTok), com fade de entrada
        n_in = cmd.count("-i")
        t0 = g.get("fade_in_at", 0.3)
        vf = (f"[{n_in}:v]format=rgba,fade=in:st={t0}:d=0.3:alpha=1[g];"
              f"[0:v][g]overlay=0:0:shortest=1,format=yuv420p[v]")
        cmd[cmd.index("-map") + 1] = "[v]"
        if "-filter_complex" in cmd:
            cmd[cmd.index("-filter_complex") + 1] += ";" + vf
        else:
            k = cmd.index("-af")
            a_f = cmd[k + 1]
            del cmd[k:k + 2]
            cmd[cmd.index("-map", cmd.index("-map") + 1) + 1] = "[a]"
            cmd += ["-filter_complex", f"[0:a]{a_f}[a];" + vf]
        mi = cmd.index("-filter_complex")
        cmd[mi:mi] = ["-loop", "1", "-i", str(proj / g["png"])]
        cmd += ["-c:v", "libx264", "-crf", str(crf), "-preset", preset, "-pix_fmt", "yuv420p"]
    else:
        cmd += ["-c:v", "copy"]
    cmd += ["-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", str(out)]
    subprocess.run(cmd, check=True)
    print("render:", out)


if __name__ == "__main__":
    main()
