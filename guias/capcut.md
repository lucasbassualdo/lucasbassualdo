# Guia CapCut do Canal

Referência rápida para o plano de edição. Nomes de menu seguem o CapCut Desktop (PT-BR); no mobile os nomes são equivalentes.

## Configuração do projeto
- **Proporção:** 16:9 (vídeo longo) · 9:16 (Shorts)
- **Resolução/FPS:** 1080p ou 4K, mesmo FPS da gravação (30 ou 60). Nunca misturar sem necessidade.
- **Organização da timeline:**
  - Faixa principal: fala (A-roll)
  - Acima: b-roll, prints, gravações de tela
  - Acima: textos/motion
  - Abaixo: trilha, SFX (uma faixa para cada)

## Corte (a base de tudo)
1. Importar → arrastar A-roll para a timeline.
2. **Remover silêncios**: botão direito no clipe → *Remover pausas* (ou ferramenta de transcrição → *Remover palavras de preenchimento*). Revisar à mão depois: o automático corta respiração demais.
3. **Editar pelo texto**: *Texto > Legendas automáticas* gera a transcrição; apagar trechos no texto corta o vídeo.
4. Atalhos: `Ctrl+B` dividir · `Q`/`W` apagar à esquerda/direita do cursor · `Delete` com *ripple* ativado fecha o buraco.
5. Regra: se a frase não move a história ou a emoção, sai.

## Zooms de ênfase (punch-in)
- Dividir no início da frase importante → *Vídeo > Básico > Escala* 100% → 115–125%.
- Zoom seco (corte) para impacto; zoom animado com **keyframe** (0,3–0,5s, easing suave) para tensão.
- Alternar enquadramentos a cada 5–10s em trechos de fala longa.

## Keyframes
- Diamante ao lado de Posição/Escala/Rotação/Opacidade.
- Sempre aplicar easing: clique no keyframe → *Curva* → "Ease in/out". Movimento linear parece amador.

## Legendas
- *Texto > Legendas automáticas* → idioma Português → revisar erros.
- Estilo: definir uma vez e *Aplicar a todas*.
- Destaque: palavra-chave em cor de destaque da marca, levemente maior.
- Posição: terço inferior (16:9) ou centro-baixo (9:16), longe da UI do YouTube.

## Motion e texto
- *Texto > Adicionar texto* → *Animação*: Entrada (0,2–0,4s), Saída (0,2s). Evitar "Loop" exagerado.
- Salvar estilos prontos como **Predefinição** para manter consistência entre vídeos.
- Lower thirds e call-outs: ver `guias/motion-design.md`.

## Velocidade
- *Velocidade > Curva* (Rampa / "Montagem") para transições dinâmicas em b-roll.
- Velocidade normal 1,0–1,15× em fala acelerada só se a voz continuar natural.

## Máscara, chroma e recorte
- *Recorte inteligente / Remover fundo* para pessoa à frente de texto (efeito "texto atrás").
- *Máscara* (linear, circular) com difusão para revelar elementos.
- *Chroma key* para fundo verde.

## Cor e áudio
- Cor: *Ajustar* → equilibrar exposição/contraste/temperatura; criar ajuste em camada (*Ajuste*) para aplicar a tudo; LUT da marca se houver.
- Áudio: *Melhorar voz* / *Redução de ruído*; voz em torno de −6 dB de pico; trilha −20 a −25 dB atrás da fala; *Ducking* automático se disponível.
- SFX: whoosh em transições, pop em textos, impacto em revelações. Com moderação.

## Exportação
- 1080p/4K · mesmo FPS · taxa de bits "Recomendada" ou superior · H.264 · AAC.
- Exportar também uma versão sem legenda queimada se for subir SRT separado.

## Reproduzindo os presets do canal no CapCut
Os presets em `brand/` valem também para a edição manual. Monte cada um uma vez e salve como **Predefinição** (texto) ou **Modelo** (projeto).

### `carol_bold` (revelação e bastidores)
- **Texto de impacto:** Montserrat ExtraBold, branco, sombra (opacidade 45%, desfoque 18), alinhado à esquerda no lado livre. *Animação > Entrada > "Ampliar"* 0,3s.
- **Print com círculo vermelho:** print em *Sobreposição* → *Máscara > Retângulo* com cantos arredondados (16) → sombra. Círculo: figura/sticker de traço à mão em #E53935 com *Animação > Entrada > "Limpar"/"Escrever"* para parecer desenhado.
- **Punch-in:** a cada 2 cortes, escala 115–130%.

### `notas_cozy` (lições e listas)
- **Capítulo:** fundo sólido #7A2E35 em tela cheia (2s); número grande em Fraunces creme #F6EEDC + "✦" + subtítulo minúsculo. Whoosh suave na entrada.
- **Cartão Notas:** imagem PNG do cartão (creme, fita adesiva, "‹ Notas") no terço superior do lado livre; cada item é um texto separado que entra na palavra exata (*Entrada > "Deslizar para cima"* 0,25s).
- **Print com adesivo:** print rotacionado −3°; texto em Caveat sobre etiqueta caramelo #C9A27A.

### `minimal_clean` (narrativa longa)
- **Gancho legendado:** *Legendas automáticas* só nos primeiros 15–30s, branco sem caixa, centro, animação palavra a palavra; apagar o resto.
- **Logos flutuantes:** *Recortar > Remover fundo* em cada logo; entram um a um (4 frames de intervalo) ao redor do rosto.
- **Tela vertical com blur:** duplicar o clipe da tela → camada de baixo em escala 300% + *Efeitos > Desfoque* → camada de cima normal ao centro.
- **Punch-in:** sutil, 108–115%.
