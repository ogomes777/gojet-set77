# PROVENIÊNCIA E LICENÇAS DE ASSETS

Conferido em 2026-12-11. Todos os hashes são SHA-256 dos arquivos servidos em `public/`. `npm run validate:media` repete a conferência das mídias (hash, resolução, FPS, duração).

## Vídeo — hero V8 (somente derivados web aprovados, sem reencode)
| Arquivo servido | Origem no pacote | SHA-256 | Probe | Uso |
|---|---|---|---|---|
| `media/hero-720.mp4` | `assets/media/hero-720.mp4` | `7adf4781…6c78bc92` (igual ao manifest) | 1280×720, 60 fps, 27,633 s, 9,91 MB | celulares, `saveData`, rede lenta |
| `media/hero-1080.mp4` | `assets/media/hero-1080.mp4` | `dd376a76…39b5f811` (igual ao manifest) | 1920×1080, 60 fps, 27,633 s, 19,94 MB | padrão desktop |
| `media/hero-2160.mp4` | `assets/media/hero-2160.mp4` | `3914fb9f…ae68750f` (igual a `hero-2160-manifest.json`) | 3840×2160, 60 fps, 27,633 s, 25,33 MB | **opcional**: só com tela ≥ 3200 px físicos e 4g ≥ 20 Mbps; nunca no first paint. Versão web **comprimida** de 2160p — a interface não afirma “4K nativo” |
| `media/hero-poster.webp` | `assets/media/hero-poster.webp` | `0ff4ef38…727fb356` | 72 KB | first paint / reduzido |

Hashes completos em `scripts/validate-media.mjs` e `handoff/hashes.sha256`.

Masters `GOJET_HERO_V8_FINAL_4K_60FPS.mp4` (`d8066f71…390983ce`) e `GOJET_HERO_V8_FINAL_1080P_60FPS.mp4` (`baa32649…88993`) **não estão no pacote** (só manifestos) → não recalculados (B-02).

## Vídeo — regras de uso da JET
| Arquivo | SHA-256 | Probe | Observação |
|---|---|---|---|
| `media/jet-como-usar-1080.mp4` | `ea6df84c…424f3e07` | 1920×1080, 30 fps, 119,165 s, 21,57 MB, com áudio | Vídeo público da JET fornecido pelo responsável. **Autorização de publicação não documentada (B-03)**. Seção própria, `preload="none"`, sem autoplay, áudio só por ação do usuário, controles nativos |
| `media/jet-como-usar-poster.webp` | `376a78c2…f0c012ac` | 146 KB | quadro do próprio vídeo |

Transcrição não validada contra o áudio (B-04): a alternativa em texto é o guia oficial de 10 passos, marcada como não-literal.

## Produto (V5)
| Arquivo servido | Derivado de (pacote) | SHA-256 do servido | Transformação |
|---|---|---|---|
| `product/jet-rig.glb` (621 KB) | `JET_GIRO_CORRIGIDO_V5.glb` (`a1a5dbbb…b1e07`) | `620afcc1…f7308313` | segmentação offline por `scripts/rig/glb_rig.py` (rodas por eixo real, descanso articulado; pivôs em `scripts/rig/rig-report.json`) + compressão meshopt. Materiais preservados; meshopt quantiza vértices (perda visual imperceptível). **Reconstrução visual, não CAD do fabricante** (aviso na seção produto) |
| `product/jet-scooter.webp` | `JET_PATINETE_TRANSPARENTE.png` (`35314a37…b77`) | `83ec9f1e…9038bd34` | redimensionado 481×799, WebP com alpha — fallback do produto |
| `product/jet-top-68.webp` | `JET_V5_VISTA_SUPERIOR_68_TRANSPARENTE.png` (`15583981…2ced`) | `1cda46cf…8da13962` | WebP com alpha — fallback 2D da travessia (sem simular giro) |
| `product/jet-top-90.webp` | `JET_V5_VISTA_ZENITAL_90_TRANSPARENTE.png` (`02d67525…d2`) | `17eb8bc4…af10ef68` | WebP com alpha — patinetes estacionando no finale |

## Tipografia (todas SIL OFL 1.1, sem fontes de terceiros sem licença)
- Manrope Variable e Bodoni Moda Variable — `@fontsource-variable/*` 5.3.0 (OFL), servidas pelo `next/font/local`.
- Archivo (Expanded 400/500, Variable 700–900) — `public/fonts/*.woff2`, copiadas por `scripts/copy-fonts.mjs`; licença em `public/fonts/archivo-OFL.txt`.

## Dados
| Arquivo | Fonte | Licença |
|---|---|---|
| `content/cities.json` (53 cidades, 14 UF) | `dados/cidades-brasil.json` do pacote (snapshot de jetshr.com.br/cidades); coordenadas IBGE | dados públicos; slugs conferidos 53/53 contra os links oficiais |
| `content/globe-dots.json`, `brazil-outline.json` | Natural Earth via `world-atlas` (gerado por `scripts/build-globe-dots.mjs`) | Natural Earth: domínio público; world-atlas: ISC |

## Código de referência
SimFly (`ogomes777/777-labs-aviation` @ `e7ebe46`) clonada somente leitura; nenhum commit nela. Componentes portados/adaptados estão mapeados em `handoff/MAPA.md`.

## Marcas
JET, Go JET e Segway-Ninebot pertencem aos respectivos titulares. A landing é um **conceito SET77 Labs** e diz isso no rodapé (P-07).

## Primeira corrida (#regras)
Mídia em `public/first-ride/`: origem, processo e licença em `handoff/PRIMEIRA_CORRIDA.md`; hashes em `scripts/validate-media.mjs`. Vídeo do busto: derivado do 4K indicado pelo usuário (licença pendente, B-06) + cérebro procedural próprio. Seis visuais das regras: renders 3D originais (`scripts/first-ride/rules/`).
