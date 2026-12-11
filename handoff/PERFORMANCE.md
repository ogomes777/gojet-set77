# PERFORMANCE

Medido em 2026-12-11 sobre o build de produção (`npm run build && npm start`), Chromium headless (Playwright 1.63, WebGL via SwiftShader). Valores brutos em `qa/perf.log`.

## Métricas de carregamento
| Perfil | LCP | CLS (carga) | CLS (após rolar a página toda) | TTFB | DOMContentLoaded |
|---|---|---|---|---|---|
| Desktop 1440×900 | 208 ms | 0 | 0 | 44 ms | 165 ms |
| Mobile 390×844, CPU 4× mais lenta, +150 ms de latência | 652 ms | 0 | 0 | 151 ms | 637 ms |

O LCP é o pôster WebP (72 KB) do hero; o vídeo entra depois, sem bloquear o first paint.

## Peso (gzip)
| Item | Peso | Meta | Status |
|---|---|---|---|
| JS inicial (8 arquivos) | 231,5 KB | ≤ 250 KB | ok |
| CSS | 12,9 KB | — | ok |
| HTML | 14,2 KB | — | ok |
| three.js + loaders (5 arquivos, carregados em `requestIdleCallback` só se houver WebGL e o modo não for leve/reduzido) | 206,1 KB | fora do caminho crítico | ok |
| GLB do patinete (meshopt) | 621 KB | lazy | ok |
| Vídeo hero 1080p | 19,94 MB | ≤ 15 MB | **acima (P-02)** |
| Vídeo hero 720p (mobile) | 9,91 MB | ≤ 6 MB | **acima (P-02)** |
| Vídeo de regras | 21,57 MB | só sob demanda (`preload="none"`, `src` só perto da tela) | ok |

Os vídeos do hero estão acima da meta porque o pacote manda usar **somente** os derivados V8 incluídos e não alterar a montagem. Não reencodei. Recomendação: o responsável aprovar um derivado 720p com CRF maior (~5 MB).

## Estratégias aplicadas
- Escolha de fonte de vídeo por dispositivo/rede: 720p (tela pequena ou `saveData`), 1080p (padrão), 2160p só com tela ≥ 3200 px físicos e 4g ≥ 20 Mbps.
- Vídeo pausado fora da tela (IntersectionObserver); sem autoplay no modo reduzido (`preload="none"`).
- Um único contexto WebGL movido entre seções; render só quando a pose muda (cache de chave).
- Variáveis CSS por `requestAnimationFrame`, sem listeners de scroll competindo.
- Fontes com `preload` só nas usadas acima da dobra; Bodoni sem preload.

## Limitações da medição
Headless com GPU emulada (SwiftShader) não representa um aparelho real. Repetir em Moto G / iPhone e com Lighthouse em rede real antes de produção (P-05).
