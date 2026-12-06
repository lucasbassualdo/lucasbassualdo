"""Montagem do vlog "Mudança Porto Alegre → São Paulo".

Gera, a partir das decisões criativas abaixo:
  - graphics/*.png (cartões, etiquetas, legendas) via graphics/render.js
  - edl_youtube.json (16:9, ~3 min) e edl_shorts.json (9:16, < 60 s)
  - graphics/thumbnail.png

Uso: ../../.venv/bin/python montagem.py   (de dentro da pasta do projeto)
Depois: python pipeline/06_render.py <projeto> --edl edl_youtube.json  (e edl_shorts.json)

Regras do canal respeitadas: os pais (Lucas e Jay) são o foco; crianças em segundo plano.
"""
import json, re, statistics, subprocess
from pathlib import Path

PROJ = Path(__file__).resolve().parent
ROOT = PROJ.parent.parent
WORK = PROJ / "work"
GFX = PROJ / "graphics"

# Correções de transcrição usadas nas legendas (o Whisper errou estas palavras)
FIX = {"apagar o calção": "pagar o caução", "calção": "caução"}

# ---------------------------------------------------------------------------
# Decisões criativas: cada cena = (id, clipe, entrada, saída, tipo, extras)
#   tipo "fala": voz em primeiro plano, punch-in alternado no rosto, legenda se caption=True
#   tipo "broll": imagem de passagem com a música; áudio ambiente baixo ou mudo
# ---------------------------------------------------------------------------
YT = [
    # GANCHO (cold open): a decisão em 5 dias
    ("s01", "GX010123", 8.15, 15.95, "fala", {"caption": True}),
    ("s02", "GX010123", 18.05, 21.95, "fala", {"caption": True, "kinetic": ("vendemos tudo", "em menos de uma semana")}),
    # ABERTURA: chegada em São Paulo
    ("s03", "GX010120", 5.2, 9.65, "fala", {"caption": True}),
    ("s04", "GX010120", 12.25, 17.2, "fala", {"route": True}),
    ("s05", "GX010120", 25.6, 29.15, "fala", {}),
    # CAPÍTULO 1: a vida no Sul
    ("s06", "GX010103", 0.5, 5.0, "broll", {"card": ("1", "a vida no sul", "Porto Alegre · agosto"), "mute": True}),
    ("s07", "GX010104", 2.0, 6.1, "fala", {"tag": ("Porto Alegre, RS", "antes da mudança")}),
    ("s08", "GX010104", 10.1, 12.6, "fala", {}),
    ("s09", "GX010104", 28.2, 32.4, "fala", {}),
    ("s10", "GX010105", 24.3, 29.1, "fala", {"kinetic": ("a família aos olhos dos pais", None)}),
    ("s11", "GX010105", 29.05, 34.9, "fala", {}),
    ("s12", "GX010106", 8.05, 12.2, "fala", {}),
    ("s13", "GX010106", 18.6, 22.3, "fala", {}),
    ("s14", "GX010111", 0.5, 6.5, "broll", {"mute": True}),
    ("s15", "GX010112", 10.0, 16.0, "broll", {"gain": -8}),
    ("s16", "GX010113", 0.0, 9.6, "broll", {"gain": -2, "tag": ("culto de 4 anos", "igreja de amigos")}),
    ("s17", "GX010114", 0.9, 10.95, "fala", {}),
    ("s18", "GH010116", 1.5, 3.6, "broll", {"mute": True}),
    ("s18b", "GH010116", 11.5, 13.6, "broll", {"mute": True}),
    # CAPÍTULO 2: a proposta
    ("s19", "GX010123", 22.7, 28.9, "fala", {"card": ("2", "a proposta", "5 dias pra decidir tudo"), "kinetic": ("Barueri, SP", "nossa nova cidade")}),
    ("s20", "GX010123", 29.65, 37.85, "fala", {"caption": True}),
    # CAPÍTULO 3: recomeço em São Paulo
    ("s21", "GX010121", 17.0, 25.0, "broll", {"card": ("3", "recomeço em são paulo", "setembro"), "gain": -10}),
    ("s22", "GX010121", 52.0, 58.0, "broll", {"gain": -10}),
    ("s23", "GX010122", 0.9, 15.3, "fala", {}),
    ("s24", "GH010125", 2.0, 10.5, "broll", {"mute": True, "tag": ("Barueri, SP", "nosso lar temporário")}),
    ("s25", "GX010123", 38.3, 47.15, "fala", {"caption": True}),
]
YT_END = ("Deus nos trouxe até aqui ✦", "inscreva-se pra acompanhar o nosso recomeço")

SHORTS = [
    ("v01", "GX010123", 8.15, 15.95, "fala", {"caption": True}),
    ("v02", "GX010123", 18.05, 21.95, "fala", {"caption": True}),
    ("v03", "GX010120", 8.5, 11.0, "broll", {"gain": -4}),
    ("v04", "GX010120", 12.25, 17.2, "fala", {"caption": True}),
    ("v05", "GX010123", 22.7, 24.95, "fala", {"caption": True}),
    ("v06", "GX010123", 29.65, 35.55, "fala", {"caption": True}),
    ("v07", "GX010113", 2.0, 8.0, "broll", {"gain": -2, "caption": True}),
    ("v08", "GX010121", 17.0, 21.0, "broll", {"gain": -10}),
    ("v09", "GX010123", 38.3, 47.15, "fala", {"caption": True}),
    ("v10", "GX010120", 25.6, 29.15, "fala", {"caption": True, "cta": True}),
]


# ---------------------------------------------------------------------------
def load(p):
    return json.loads(Path(p).read_text(encoding="utf-8"))


CLIPS = {c["name"]: c for c in load(WORK / "clips.json")}


def face_center(clip, tin, tout):
    """Centro dos rostos (cx, cy) no trecho: média dos 2 maiores rostos, mediana no tempo."""
    p = WORK / "analysis" / f"{clip}.json"
    if not p.exists():
        return 0.5, 0.45, 0
    pts = []
    for s in load(p)["samples"]:
        if tin <= s["t"] <= tout:
            fs = sorted([f for f in s["faces"] if f["size"] >= 0.09], key=lambda f: -f["size"])[:2]
            if fs:
                pts.append((sum(f["cx"] for f in fs) / len(fs), sum(f["cy"] for f in fs) / len(fs)))
    if not pts:
        return 0.5, 0.45, 0
    return statistics.median(p[0] for p in pts), statistics.median(p[1] for p in pts), len(pts)


def words(clip, tin, tout):
    p = WORK / "transcripts" / f"{clip}.json"
    if not p.exists():
        return []
    return [w for s in load(p)["segments"] for w in s["words"] if w["s"] >= tin - 0.05 and w["e"] <= tout + 0.2]


def chunks(ws, max_words=4):
    """Agrupa palavras em blocos de legenda (quebra em pontuação ou a cada max_words)."""
    out, cur = [], []
    for w in ws:
        cur.append(w)
        if len(cur) >= max_words or re.search(r"[.,?!]$", w["w"]):
            out.append(cur)
            cur = []
    if cur:
        out.append(cur)
    return out


def fix_text(t):
    t = t.strip()
    for a, b in FIX.items():
        t = t.replace(a, b)
    return t


def build(cut, W, H, tag, vertical=False):
    specs, segs, overlays = [], [], []
    zoom_toggle = False
    for sid, clip, tin, tout, kind, ex in cut:
        c = CLIPS[clip]
        cx, cy, n = face_center(clip, tin, tout)
        seg = {"id": sid, "src": c["src"], "in": tin, "out": tout, "note": kind}
        if kind == "fala":
            zoom_toggle = not zoom_toggle
            scale = (1.12 if zoom_toggle else 1.0) if not vertical else (1.08 if zoom_toggle else 1.0)
            seg["frame"] = {"scale": scale, "cx": round(cx, 3), "cy": round(min(cy + 0.08, 0.6), 3)}
        else:
            seg["frame"] = {"scale": 1.0, "cx": round(cx if (vertical and n) else 0.5, 3), "cy": 0.5}
        if ex.get("mute"):
            seg["mute"] = True
        if "gain" in ex:
            seg["audio_gain_db"] = ex["gain"]
        segs.append(seg)
        dur = tout - tin

        def add(name, template, data, at, d, **kw):
            png = GFX / f"{tag}_{name}.png"
            specs.append({"out": str(png), "template": template, "W": W, "H": H, "data": data})
            overlays.append({"id": f"{tag}_{name}", "seg": sid, "png": str(png.relative_to(PROJ)),
                             "at": round(max(at, 0), 2), "duration": round(min(d, dur - max(at, 0)), 2), **kw})

        side = "left" if cx > 0.5 else "right"
        if "card" in ex:
            num, title, sub = ex["card"]
            png = GFX / f"{tag}_card{num}.png"
            specs.append({"out": str(png), "template": "chapter_card", "W": W, "H": H,
                          "data": {"number": num, "title": title, "subtitle": sub}})
            overlays.append({"id": f"{tag}_card{num}", "type": "card", "before": sid,
                             "png": str(png.relative_to(PROJ)), "duration": 2.0})
        if ex.get("route"):
            add(f"{sid}_route", "route_card", {"from": "Porto Alegre", "to": "São Paulo", "note": "mais de 1.100 km de estrada", "side": side}, 0.4, 4.2)
        if "tag" in ex:
            add(f"{sid}_tag", "location_tag", {"title": ex["tag"][0], "subtitle": ex["tag"][1], "side": "left"}, 0.3, min(3.8, dur - 0.3))
        if "kinetic" in ex and not vertical:
            big, small = ex["kinetic"]
            add(f"{sid}_kin", "kinetic_text", {"text": big, "small": small, "side": side, "width": 0.36, "size": 0.07}, max(dur - 3.6, 0.2), 3.4)
        if ex.get("caption"):
            ws = words(clip, tin, tout)
            for i, ch in enumerate(chunks(ws, 3 if vertical else 5)):
                start = ch[0]["s"] - tin
                nxt = chunks(ws, 3 if vertical else 5)
                end = (nxt[i + 1][0]["s"] - tin) if i + 1 < len(nxt) else (ch[-1]["e"] - tin + 0.25)
                text = fix_text(" ".join(w["w"] for w in ch))
                data = {"text": text}
                if vertical:
                    data["bottom"] = 0.27
                add(f"{sid}_cap{i:02d}", "hook_caption", data, start, max(end - start, 0.35), fade_in=0.06, fade_out=0.06)
        if ex.get("cta"):
            add(f"{sid}_cta", "kinetic_text", {"text": "Parte 1", "small": "vlog completo no canal ✦", "side": "left", "top": H * 0.1, "width": 0.8, "size": 0.05}, 0.2, dur - 0.2)
    return specs, segs, overlays


def main():
    GFX.mkdir(exist_ok=True)
    music = "assets_music.wav"
    # cópia da trilha provisória para dentro do projeto (o render lê caminhos relativos ao projeto)
    src_music = ROOT / "assets" / "music" / "recomeco_92bpm_norm.wav"
    (PROJ / "media").mkdir(exist_ok=True)
    dst_music = PROJ / "media" / "trilha_provisoria.wav"
    if not dst_music.exists():
        dst_music.write_bytes(src_music.read_bytes())

    specs_y, segs_y, ovs_y = build(YT, 1920, 1080, "yt")
    end_png = GFX / "yt_end.png"
    specs_y.append({"out": str(end_png), "template": "end_card", "W": 1920, "H": 1080,
                    "data": {"title": YT_END[0], "subtitle": YT_END[1]}})
    edl_y = {"project": PROJ.name, "preset": "notas_cozy", "fps": 30, "resolution": [1920, 1080],
             "segments": segs_y, "overlays": ovs_y, "end_card": {"png": str(end_png.relative_to(PROJ)), "duration": 5.0},
             "audio": {"loudness_lufs": -14, "music": "media/trilha_provisoria.wav", "music_db": -22},
             "pending_assets": []}

    specs_s, segs_s, ovs_s = build(SHORTS, 1080, 1920, "sh", vertical=True)
    edl_s = {"project": PROJ.name, "preset": "notas_cozy", "fps": 30, "resolution": [1080, 1920],
             "segments": segs_s, "overlays": ovs_s,
             "audio": {"loudness_lufs": -14, "music": "media/trilha_provisoria.wav", "music_db": -20},
             "pending_assets": []}

    # Thumbnail: casal + filho no elevador do prédio novo em São Paulo (quadro 4K)
    thumb_src = WORK / "thumb" / "thumb_bg.jpg"  # f_15.5.jpg recortado: casal à direita
    specs_t = [{"out": str(GFX / "thumbnail.png"), "template": "thumbnail", "W": 1280, "H": 720,
                "data": {"photo": str(thumb_src), "side": "left", "badge": "EM 5 DIAS",
                         "title": "VENDEMOS<br>TUDO", "route": "Porto Alegre → São Paulo"}}]

    (WORK / "gfx_specs.json").write_text(json.dumps(specs_y + specs_s + specs_t, ensure_ascii=False, indent=1))
    subprocess.run(["node", str(ROOT / "graphics" / "render.js"), str(WORK / "gfx_specs.json")], check=True,
                   stdout=subprocess.DEVNULL)
    (PROJ / "edl_youtube.json").write_text(json.dumps(edl_y, ensure_ascii=False, indent=2))
    (PROJ / "edl_shorts.json").write_text(json.dumps(edl_s, ensure_ascii=False, indent=2))
    ty = sum(s["out"] - s["in"] for s in segs_y) + 2.0 * sum(1 for o in ovs_y if o.get("type") == "card") + 5
    ts = sum(s["out"] - s["in"] for s in segs_s)
    print(f"YouTube: {len(segs_y)} cenas, ~{ty/60:.1f} min | Shorts: {len(segs_s)} cenas, {ts:.0f} s | {len(specs_y+specs_s+specs_t)} gráficos")


if __name__ == "__main__":
    main()
