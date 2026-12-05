# Estúdio do Canal

Espaço de criação dos vídeos do canal no YouTube: das ideias soltas até o plano de edição no CapCut e a embalagem (título + thumbnail).

Abra uma sessão do Claude Code nesta pasta e ele assume o papel de **Editor-Chefe** (veja `CLAUDE.md`).

## Dois modos de edição
- **CapCut (manual):** o Editor-Chefe entrega roteiro e plano de edição cena a cena; você executa no CapCut.
- **Pipeline (automático):** coloque a gravação bruta em `projetos/<slug>/raw/` e o Claude edita por código (FFmpeg + faster-whisper + gráficos), com todas as decisões num `edl.json` revisável. Ainda a implementar (veja a seção 9 do `CLAUDE.md`).

Os dois seguem o mesmo DNA de estilo, tirado das 3 referências (`canal/referencias.md`), e os mesmos presets visuais em `brand/`:
`carol_bold` (números e bastidores) · `notas_cozy` (lições e listas) · `minimal_clean` (narrativa longa).

## Comandos

| Comando | Para quê |
|---|---|
| `/ideia <texto livre>` | Despejar um pensamento; o editor organiza e guarda no banco de ideias |
| `/novo-video <tema>` | Cria a pasta do projeto e o briefing |
| `/roteiro <projeto>` | Escreve o roteiro em duas colunas (fala × tela) |
| `/plano-edicao <projeto>` | Gera o passo a passo de edição no CapCut |
| `/embalagem <projeto>` | Títulos, conceitos de thumbnail, descrição e capítulos |
| `/revisar <projeto ou roteiro>` | Crítica de retenção e ritmo, sem dó |
| `/analisar-referencia <link ou descrição>` | Desmonta um vídeo de referência e registra o que copiar |

## Comece por aqui

1. Preencha `canal/identidade.md` (nicho, público, tom).
2. Leia a análise das referências em `canal/referencias.md` e escolha o preset base.
3. Rode `/ideia` com o que estiver na cabeça.
