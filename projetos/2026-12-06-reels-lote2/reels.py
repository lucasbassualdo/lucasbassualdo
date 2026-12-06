"""Lote 2 de Shorts/Reels (8 vídeos da "Pasta do Claude"), no padrão que performou:
casal/família real, 6–8 s, frase curta de 2 linhas centralizada, legenda "Ninguém…" + CTA.

Uso (da raiz do repositório): .venv/bin/python projetos/2026-12-06-reels-lote2/reels.py [id ...]
Gera out/<id>.mp4 (1080×1920) e reels.json (textos, títulos e horários para o agendamento).
Agendados no Metricool só no YouTube Shorts: os mesmos 8 clipes já estavam agendados no IG/FB (11–12/12).
"""
import json, subprocess, sys
from pathlib import Path

PROJ = Path(__file__).resolve().parent
ROOT = PROJ.parent.parent
W, H = 1080, 1920

# id, arquivo, entrada, saída, cx (só p/ vídeo deitado), mudo, frase na tela, horário, áudio IG
REELS = [
    dict(id="r1_corredor", src="IMG_9706.mov", tin=2.5, tout=9.7,
         text="Teve oração que hoje<br>corre pelo corredor de casa.",
         slot="2026-12-08T09:00:00", audio="729748085198808",
         title="Teve oração que hoje corre pelo corredor de casa 🙏 #fé #oração #família",
         caption="Ninguém vê os pedidos que a gente fez de joelhos. Hoje eles correm pelo corredor de casa.\n\nSe você ainda espera o seu, comenta \"eu creio\" e a gente ora com você.\n\n#oração #fé #maternidade #famíliacristã"),
    dict(id="r2_elevador", src="IMG_0244.mov", tin=1.5, tout=8.5, cx=0.47, mute=True,
         text="Cidade nova, elevador novo<br>e a mesma bagunça de sempre.",
         slot="2026-12-08T20:30:00", audio="25690914663934417",
         title="Cidade nova, a mesma bagunça de sempre 😂 #recomeço #família #mudança",
         caption="Ninguém muda de cidade sozinho. A gente trouxe tudo: a fé, a bagunça e essa turma.\n\nComenta \"recomeço\" se a sua família também está começando de novo.\n\n#recomeço #mudança #família #famíliacristã"),
    dict(id="r3_chocolate", src="IMG_0227.mov", tin=0.0, tout=4.6,
         text="Regra número 1 do casamento:<br>o chocolate dela é sagrado.",
         slot="2026-12-09T17:00:00", audio="208984828106588",
         title="Regra número 1 do casamento 🍫😂 #casamento #casal #humor",
         caption="Ninguém te conta as regras não escritas do casamento. A primeira aqui em casa: o chocolate dela é sagrado.\n\nMarca quem nunca divide a sobremesa com você.\n\n#casamento #casal #humorcristão #amor"),
    dict(id="r4_pulapula", src="IMG_9346.mov", tin=0.5, tout=8.5,
         text="Cansada da semana,<br>mas nunca cansada de viver.",
         slot="2026-12-10T09:00:00", audio="523555746053862",
         title="Cansada da semana, mas nunca cansada de viver 💛 #mãe #alegria #maternidade",
         caption="Ninguém imagina o quanto uma mãe carrega. Por isso, quando ela ri desse jeito, a gente para tudo pra ver.\n\nManda pra uma mãe que merece um dia leve.\n\n#mãe #maternidade #alegria #famíliacristã"),
    dict(id="r5_mesa", src="IMG_9776.mov", tin=4.0, tout=11.0,
         text="Mesa melada de massinha<br>e o coração no lugar certo.",
         slot="2026-12-10T11:30:00", audio="40266856722962071",
         title="Mesa melada e o coração no lugar certo ❤️ #maternidade #filhos #família",
         caption="Ninguém posta a mesa melada de massinha. Mas é ali que a infância acontece.\n\nComenta \"mesa cheia\" se aí também é assim.\n\n#maternidade #filhos #família #famíliacristã"),
    dict(id="r6_danca", src="IMG_8008.mov", tin=4.0, tout=12.2,
         text="Caixa ainda fechada, conta pra pagar<br>e a gente dançando na sala.",
         slot="2026-12-10T20:30:00", audio="1674174456612187",
         title="Apê novo, caixa fechada e a gente dançando na sala 💃 #casal #recomeço #casamento",
         caption="Ninguém conta que o primeiro móvel de um lar é a alegria. Caixa ainda fechada, conta pra pagar, e a gente dançando na sala.\n\nComenta \"nosso lar\" se você também está recomeçando.\n\n#recomeço #casamento #casal #famíliacristã"),
    dict(id="r7_escorregador", src="IMG_0232.mov", tin=6.5, tout=13.5, cx=0.5,
         text="Ele não vai lembrar do presente.<br>Vai lembrar de quem desceu junto.",
         slot="2026-12-12T11:30:00", audio="1802713910310069",
         title="Ele vai lembrar de quem desceu junto 🎄 #pai #natal #paternidade",
         caption="Ninguém lembra do brinquedo que ganhou no Natal. Lembra de quem estava junto na descida.\n\nManda pra um pai que precisa ver isso.\n\n#paternidade #pai #natal #família"),
    dict(id="r8_pelucia", src="IMG_0240.mov", tin=14.5, tout=21.9,
         text="O prêmio nunca foi a pelúcia.<br>Foi essa risada.",
         slot="2026-12-12T20:30:00", audio="1665337807253508",
         title="O prêmio nunca foi a pelúcia 🧸 #pai #filhos #paternidade",
         caption="Ninguém ganha de primeira na máquina de pelúcia. Mas a gente volta toda vez, porque o prêmio de verdade é essa risada.\n\nComenta quantas fichas você já perdeu nessa máquina 😂\n\n#paternidade #pai #filhos #família"),
]


def render(r):
    src = PROJ / "raw" / r["src"]
    png = PROJ / "graphics" / f"{r['id']}.png"
    out = PROJ / "out" / f"{r['id']}.mp4"
    dur = r["tout"] - r["tin"]
    if "cx" in r:  # vídeo deitado: recorte 9:16 centrado nas pessoas
        v = f"crop=ih*9/16:ih:(iw-ih*9/16)*{r['cx']}:0,scale={W}:{H}:flags=lanczos"
    else:
        v = f"scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos,crop={W}:{H}"
    fade_out = max(dur - 0.25, 0)
    music = f"[2:a]atrim=20:{20 + dur},asetpts=PTS-STARTPTS,volume=-16dB,afade=in:d=0.3,afade=out:st={fade_out}:d=0.25[m]"
    if r.get("mute"):
        a = f"{music};[m]volume=10dB,loudnorm=I=-14:TP=-1.5[a]"
    else:
        a = (f"[0:a]atrim={r['tin']}:{r['tout']},asetpts=PTS-STARTPTS,highpass=f=80,"
             f"afade=in:d=0.1,afade=out:st={fade_out}:d=0.25[o];{music};"
             f"[o][m]amix=inputs=2:normalize=0,loudnorm=I=-14:TP=-1.5[a]")
    fc = (f"[0:v]trim={r['tin']}:{r['tout']},setpts=PTS-STARTPTS,{v},fps=30,setsar=1[bg];"
          f"[1:v]format=rgba,fade=in:st=0.2:d=0.3:alpha=1[t];[bg][t]overlay=0:0:shortest=1,format=yuv420p[v];{a}")
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", str(src), "-loop", "1", "-t", str(dur), "-i", str(png),
                    "-i", str(PROJ / "raw" / "trilha.wav"), "-filter_complex", fc, "-map", "[v]", "-map", "[a]",
                    "-c:v", "libx264", "-crf", "20", "-preset", "medium", "-c:a", "aac", "-b:a", "160k",
                    "-movflags", "+faststart", "-t", str(dur), str(out)], check=True)
    print("ok", out.name, f"{dur:.1f}s")


def main():
    sel = set(sys.argv[1:])
    rs = [r for r in REELS if not sel or r["id"] in sel]
    specs = [{"out": str(PROJ / "graphics" / f"{r['id']}.png"), "template": "reel_text", "W": W, "H": H,
              "data": {"text": r["text"], "top": r.get("top", 0.66)}} for r in rs]
    sp = PROJ / "graphics" / "specs.json"
    sp.write_text(json.dumps(specs, ensure_ascii=False))
    subprocess.run(["node", str(ROOT / "graphics" / "render.js"), str(sp)], check=True)
    for r in rs:
        render(r)
    (PROJ / "reels.json").write_text(json.dumps(REELS, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
