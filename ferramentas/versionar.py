#!/usr/bin/env python3
"""Carimba ?v=<versão> em todos os imports de JS e links de CSS/JS do site.

A versão é um hash do conteúdo dos arquivos: muda sozinha quando qualquer
JS ou CSS muda, e rodar de novo sem mudanças não altera nada.
Uso: python3 ferramentas/versionar.py   (rode antes de cada commit do site/)
"""
import hashlib, pathlib, re, sys

SITE = pathlib.Path(__file__).resolve().parent.parent / "site"
VER_RE = r"(?:\?v=[0-9a-f]+)?"
IMPORT = re.compile(r'''(from\s+["']|import\(\s*["'])(\./[\w\-/]+\.js)''' + VER_RE + r'''(["'])''')
HTML = re.compile(r'''((?:href|src)=["'])([\w\-/]+\.(?:js|css))''' + VER_RE + r'''(["'])''')

def sem_versao(texto):
    return re.sub(r"\?v=[0-9a-f]+", "", texto)

arquivos = sorted(SITE.glob("*.js")) + sorted(SITE.glob("*.css"))
h = hashlib.sha256()
for f in arquivos:
    h.update(f.name.encode()); h.update(sem_versao(f.read_text(encoding="utf-8")).encode())
versao = h.hexdigest()[:10]

mudou = []
for f in sorted(SITE.glob("*.js")) + sorted(SITE.glob("*.html")):
    antes = f.read_text(encoding="utf-8")
    padrao = IMPORT if f.suffix == ".js" else HTML
    depois = padrao.sub(lambda m: f"{m.group(1)}{m.group(2)}?v={versao}{m.group(3)}", antes)
    if depois != antes:
        f.write_text(depois, encoding="utf-8"); mudou.append(f.name)

print(f"versão {versao}: " + (", ".join(mudou) if mudou else "nada mudou"))
if "--checar" in sys.argv and mudou:
    sys.exit(1)
