"""Etapa 2: transcrição com timestamps por palavra (faster-whisper).

Uso: python pipeline/02_transcribe.py <projeto> [modelo]
Gera work/transcripts/<clipe>.json e work/transcript.txt (legível, com [clipe mm:ss]).
"""
import sys, wave
import numpy as np
from faster_whisper import WhisperModel
from common import project_dir, load_json, save_json


def fmt(t):
    return f"{int(t//60):02d}:{t%60:04.1f}"


def main():
    proj = project_dir(sys.argv[1])
    model_name = sys.argv[2] if len(sys.argv) > 2 else "large-v3-turbo"
    work = proj / "work"
    clips = load_json(work / "clips.json")
    if clips is None:  # ingestão ainda rodando: transcreve os áudios já extraídos
        clips = [{"name": w.stem, "has_audio": True, "created": "", "duration": 0}
                 for w in sorted((work / "audio").glob("*.wav"))]
    model = WhisperModel(model_name, device="cpu", compute_type="int8",
                         download_root="/home/user/.cache/whisper", cpu_threads=4)
    lines = []
    for c in clips:
        out = work / "transcripts" / f'{c["name"]}.json'
        if not c["has_audio"]:
            continue
        data = load_json(out)
        if data is None:
            with wave.open(str(work / "audio" / f'{c["name"]}.wav')) as wf:  # wav mono 16 kHz
                audio = np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16).astype(np.float32) / 32768
            segs, info = model.transcribe(audio, language="pt",
                                          word_timestamps=True, vad_filter=True,
                                          vad_parameters={"min_silence_duration_ms": 300})
            data = {"clip": c["name"], "segments": []}
            for s in segs:
                data["segments"].append({
                    "start": round(s.start, 2), "end": round(s.end, 2), "text": s.text.strip(),
                    "no_speech_prob": round(s.no_speech_prob, 3), "avg_logprob": round(s.avg_logprob, 3),
                    "words": [{"w": w.word.strip(), "s": round(w.start, 2), "e": round(w.end, 2),
                               "p": round(w.probability, 2)} for w in (s.words or [])],
                })
            save_json(out, data)
            print(f'{c["name"]}: {len(data["segments"])} trechos', flush=True)
        lines.append(f'\n## {c["name"]} ({c["created"][:16]}, {c["duration"]:.0f}s)')
        for s in data["segments"]:
            lines.append(f'[{c["name"]} {fmt(s["start"])}-{fmt(s["end"])}] {s["text"]}')
    (work / "transcript.txt").write_text("\n".join(lines), encoding="utf-8")


if __name__ == "__main__":
    main()
