"""Utilidades compartilhadas do pipeline."""
import json, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def project_dir(arg: str) -> Path:
    p = Path(arg)
    if not p.is_absolute():
        p = (ROOT / "projetos" / arg) if not (ROOT / arg).exists() else ROOT / arg
    if not p.exists():
        sys.exit(f"Projeto não encontrado: {p}")
    return p


def run(cmd, **kw):
    return subprocess.run(cmd, check=True, **kw)


def probe(path: Path) -> dict:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-print_format", "json", "-show_format", "-show_streams", str(path)],
        check=True, capture_output=True, text=True).stdout
    return json.loads(out)


def load_json(p: Path, default=None):
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else default


def save_json(p: Path, data):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
