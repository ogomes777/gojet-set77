# Primeira corrida (#regras): capítulo cinematográfico

Este capítulo substitui a antiga grade de regras dentro da mesma seção `#regras`. Não é uma nova landing. Hero, globo, cidades, produto 3D, HowTo, preços, ajuda e final ficam intactos. O pacote de origem é `GOJET_PRIMEIRA_CORRIDA_CLAUDE_CODE` (PROMPT_MESTRE). A base é o HEAD `8164548`, avançado sem reset a partir de `origin/set77/cities-glass-theme`.

## Roteiro (progresso p do palco sticky, reversível) — v2, enxuta
| p | Cena |
|---|---|
| entrada | "Primeira corrida." já começa a surgir **durante a transição** do Como usar (o título é guiado pela entrada do runway na tela, não pelo p), e está inteiro quando o palco gruda. |
| 0–.135 | "Primeira corrida." na noite, com uma varredura azul curta (.02–.075) e "Seis coisas para guardar na cabeça.". Header em tom escuro. Sem números de capítulo. |
| .115–.3 | **Mergulho na palavra**, uma vez só, com impulso: enquanto o ponto final vem até a câmera e cobre a tela inteira, a câmera também avança no cérebro; só depois recua até o busto. O busto é escalado por tamanho (não por `scale`) no mergulho, então vídeo e still são desenhados nítidos em todo quadro. |
| (detalhe) |  A capa noturna (`mix-blend-mode: darken`) transforma as letras brancas em janelas. A *fonte* cresce (nítida, não bitmap) a partir do ponto mais espesso do ponto final de "corrida.", medido por transformada de distância. |
| .165–.31 | **Saída de dentro do cérebro.** A câmera recua do cérebro até o busto inteiro; sem segundo zoom. O tom do header vira claro. |
| .25–.36 | Corpo vivo: respira; o rosto gira com o cursor (x) e olha para cima/baixo (y). No toque, o arrasto horizontal gira o rosto, e a própria rolagem vertical inclina a cabeça (com mola de volta), sem capturar o scroll. O cérebro não emite luz. **Sem movimento sozinho**: nada de balanço ocioso; a cabeça só gira/inclina com cursor, toque ou rolagem, e fica travada de frente durante o mergulho. |
| .38–.885 | **Galeria lateral, 7 painéis**: Idade, CNH, Velocidade (20 km/h em destaque), Pessoas, Álcool, Fim da corrida e **Antes de sair** (nota do capacete + os cinco guias com uma linha de contexto cada). Cada painel pousa no centro. Visual, texto e palavra-fantasma (contorno quase invisível) são camadas separadas, cada uma com paralaxe própria ao cursor. A copy principal ("18 anos ou mais", "Não é preciso", "Até 20 km/h"…) **sobe palavra a palavra de dentro de uma máscara** enquanto o painel chega (`copyIn`, `--copy`), junto com a montagem da cena, e desce na volta. Uma faixa de luz azul atravessa a copy palavra a palavra devagar enquanto o painel está pousado, com halo desfocado fixo (só a opacidade varia). |
| .895–1 | **Saída.** A câmera desce e um degradê branco (papel do Preço) sobe e engole o corpo, sem borda, barra ou recorte. O próximo bloco já é o Preço (cupons). |

O modo reduzido (sistema ou menu GOJET) mostra título, pôster e os seis fatos em coluna, sem pin, zoom ou deslocamento. O modo lite usa o pôster estático no lugar do vídeo.

## Código
- `src/components/sections/Rules.tsx`: markup semântico (h2, lista `ol` com `h3` por fato; o último `li` traz a nota do capacete e os links `guideHref`).
- `src/components/first-ride/timeline.ts`: matemática pura (estado = f(p)), mais `cardDepth`, `copyGlow`, `breath` e `panelProgress`.
- `src/components/first-ride/useFirstRide.ts`: um único rAF.
  - Roda contínuo só quando o capítulo está na tela; nos demais casos só responde ao scroll.
  - O seek é por quadro, com o vídeo all-intra sempre pausado, e não acontece durante outro seek.
  - O vídeo carrega apenas a 1,5 tela de distância. No iOS há um prime (`play`/`pause`) no primeiro toque.
  - Foco do teclado num link do painel de guias leva a galeria até ele.
  - As imagens dos episódios passam a `eager` quando o capítulo se aproxima (nada de pipocar).
  - Faz a limpeza ao desmontar.
- `src/styles/first-ride.css`: camadas e modos reduzido/lite. Inclui também a saída do HowTo: o vídeo segue opaco e sobe, o texto passa a cor clara e o header acompanha (não há mais véu).
- `tests/unit/first-ride.test.ts` e `tests/e2e/first-ride.spec.ts`.
- Os títulos agora são "Primeira corrida." nos 9 idiomas, mais as dicas `hintPointer`/`hintTouch`. O `MetricText` saiu deste capítulo: os valores são texto estável, revelados por máscara, e a velocidade usa `PRODUCT.limitKmh` (20).

## Mídia (`public/first-ride`, conferida por `npm run validate:media`)
| Arquivo | Origem | Processo |
|---|---|---|
| `first-ride-bust-{2160,1440,1080}.mp4`, `-poster.webp`, `.json` | Vídeo 4K (3840×2160, 24 fps, 97 quadros) da URL CloudFront que o usuário colou no prompt MotionSites (sha256 do original `a12a8587…f44f`). **Licença a confirmar (B-06).** | `scripts/first-ride/build_media.py`: corta os 6 quadros iniciais de fade, rastreia o crânio quadro a quadro e compõe um cérebro de vidro procedural (render three.js por quadro no yaw da cabeça, paleta da landing) em *screen* mascarado. Composição em **4K nativo**, num recorte quadrado de 2160×2160 no busto (o resto do quadro é fundo liso); o cérebro é renderizado a 1536 px. Gera 2160² (telas densas), 1440² e 1080². H.264 all-intra (`-g 1`), sem áudio, 91 quadros, 3,79 s. Nada foi ampliado. O runtime escolhe a menor fonte que entrega 1 px de vídeo por px de tela (no celular, até 1440²). |
| `first-ride-dive-brain.webp` (3040×2240) | Mesmo quadro de frente (30) da fonte 4K | `scripts/first-ride/build_dive.py`: no mergulho a câmera chega a ~3,7× sobre o busto, o que ampliava o vídeo muito além do nativo (cérebro borrado). Este still recompõe só a região do cérebro em 2× do recorte 4K, com o cérebro renderizado nativo a 3072 px e a mesma fórmula de composição. A página o sobrepõe alinhado ao vídeo (bordas dissolvidas) só quando o quadro de frente já foi apresentado, e o dissolve na saída do mergulho. A fonte foi recortada/reamostrada a partir do 4K; o cérebro é render nativo. |
| `parts/rule-0N-*--<peça>.webp` + `parts/rule-parts.json` | Mesmos renders, separados em peças (3–6 por cena + chão) por um passe de ID | **Cenas que se montam**: as peças, somadas (`plus-lighter`, grupo isolado), reproduzem o quadro final (0/255 nos masters sem perda). Na página, cada peça entra de uma direção e profundidade próprias, escalonada, acelerando até encaixar quando o painel chega ao centro; desmonta na volta. Montada, a cena troca para o quadro único idêntico (sem costura, menos camadas). Manifesto copiado em `src/content/ruleParts.json`; `validate:media` confere peças, bytes e orçamento. |
| `rule-0N-*.webp` (1600×1200 e 800×600, alfa) | Renders 3D originais (v3: 18+ em vidro azul-marinho escuro com filete ciano, da mesma família do busto; CNH genérica em laca azul que se desfaz em partículas finas, sem texto/brasão; 20 km/h aceso no display do próprio JET com projeção até um cartão de vidro; manequim refeito com proporções humanas, apoiado no guidão; long-neck âmbar e copo de uísque com gelo, com uma linha de luz fina e discreta centrada entre bebida e patinete; 06 inalterada): `scripts/first-ride/rules/render.mjs` (reprodutível; o patinete vem de `public/product/jet-rig.glb`) | Detalhes, bytes e sha256 em `scripts/first-ride/rules/README.md` |

O cérebro é arte procedural (SDF, `scripts/first-ride/build_brain.py`), não um exame nem um modelo anatômico, e não usa linguagem de diagnóstico.

Os códigos do AURA (`references/source/aura`) foram usados só como referência de raciocínio (palco sticky, track medido, cards como planos). Nenhum JS baixado foi executado e nenhum ativo imobiliário foi usado.

## QA (Chromium headless + SwiftShader)
- Pontos capturados no desktop (1440×900) e no mobile (390×844) na ida e na volta. A rolagem horizontal fica sempre em `scrollWidth == innerWidth`.
- `typecheck`, `vitest`, `build`, `validate:media` e `e2e` estão no LOGBOOK.
- **Não medido:** fps em aparelho real, Safari/iOS real e Android real. Só houve emulação; a verificação real fica pendente (P-08).

## Bloqueios e pendências
- **B-06: licença do vídeo do busto.** A fonte é um vídeo de demonstração de terceiros (MotionSites/CloudFront) indicado pelo usuário. Ele está auto-hospedado como derivado transcodificado, sem hotlink. Antes de produção, é preciso confirmar o direito de uso ou trocar por um render próprio com a mesma pipeline (`build_media.py` aceita qualquer vídeo de busto girando).
- **P-08:** testar em iPhone e Android reais (inline, seek por toque, reduced motion) e medir fps.
- **P-09 (resolvido):** 18+ só com os algarismos, CNH limpa, 20 km/h em destaque e manequim esculpido (SDF, `mannequin.py`) em Pessoas. Restam detalhes do 04 (brilho do verniz um pouco agitado, vincos leves no torso).
