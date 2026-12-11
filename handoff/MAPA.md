# MAPA — capítulos, âncoras, componentes e origem SimFly

Ordem da página (`src/app/page.tsx`). Um único motor de rolagem (nativo), um rAF por palco visível, nenhum `setState` por quadro.

| # | Âncora | Altura | Componente GOJET | Origem SimFly @e7ebe46 | O que muda |
|---|---|---|---|---|---|
| 0 | header fixo | — | `components/SiteHeader.tsx`, `styles/header.css` | `SiteHeader.tsx`, `v7.css` (V7–V9.9) | marca GOJET; tema claro/escuro; 9 idiomas; botão de suporte WhatsApp; “Baixar o app”; menu com silhueta do patinete (`MenuIdentity`) no lugar da asa |
| 1 | `#top` | 520svh (440 mobile) | `hero/GoJetHero.tsx` | `SimFlyHero.tsx` | vídeo V8 **autoplay/mudo/loop/inline, nunca ligado ao scroll**; GO branco + JET azul (mesmos glifos/timings); patinete 3D pequeno vista 68° cruza ←→ com máscara local do contorno; rastros no contato; ponte óptica urbana (sem nuvens) |
| 2 | `#portal` | 345svh (300) | `continuum/Continuum.tsx` | `SimFlyJourney.tsx` (stage fixo único) | papel claro; patinete entra e curva pelo caminho Hermite (keys idênticas); cópias “O patinete azul…” / “Do app à próxima parada.” |
| 3 | `#rotas-preview` | 255svh (240) | `continuum/globe.ts`, `CityExplorer.tsx` | globo Canvas 2D da SimFly | 53 cidades verificadas (IBGE); arcos **ilustrativos** desde Itajaí; arrastar 360° (pan-y preservado no toque); zoom; clique centraliza e abre a página oficial; busca sem acento + filtro UF; handoff: patinete aproxima, acende farol/display, gira rodas e sai; pérola funde com o capítulo seguinte |
| 4 | `#produto` | auto | `sections/Product.tsx` | `AnatomyPanel` (conceito) | mesmo rig 3D em inspeção: arrastar/teclado giram; 6 hotspots projetados de pontos reais do modelo; ficha L60L oficial |
| 5 | `#como-usar` | auto | `sections/HowTo.tsx`, `VideoPlayer.tsx` | — | 4 passos + vídeo de regras JET em seção própria: sem autoplay, `preload=none`, pôster, som só por ação, controles nativos, alternativa em texto (10 passos oficiais) |
| 6 | `#regras` | auto | `sections/Rules.tsx` | — | idade, CNH (CONTRAN 996/2023), velocidade, 1 pessoa, álcool, zona E; links oficiais |
| 7 | `#preco` / `#cupom` | auto | `sections/Price.tsx` | — | sem preço nacional fixo; referência datada; cupom expira sozinho em `PROMO.reviewBy`; copiar com confirmação real |
| 8 | `#ajuda` | auto | `sections/Help.tsx` | — | canais reais (app, WhatsApp, e-mail, Telegram, central), FAQ, identidade JET / Go JET / JETSHR LTDA |
| 9 | `#cidades` | 300svh | `finale/Parks.tsx` + `UrbanSky.tsx` | `WantedFlight.tsx` + `SkyFinale.tsx` | três patinetes (vista 90°) fazem a curva e **estacionam** no slot “E” de cada card (mais procuradas / praia / recentes); céu urbano em paralaxe no lugar das nuvens |
| 10 | `#contato` | 420svh (400) | `finale/JetFinale.tsx` | `JetFinale.tsx` | **roda** (SVG original) no lugar da turbina; patinete frontal no lugar do nariz; varredura de brilho nos glifos da assinatura; rodapé real: documentos, serviço, empresa, CNPJ, créditos, aviso de conceito |

## Navegação (menu)
`produto → #produto`, `uso → #como-usar`, `cidades → #rotas-preview (42% do capítulo)`, `preco → #preco`, `ajuda → #ajuda`, `contato → #contato` (`components/navigation.ts`). O foco vai para o título do destino.

## Dados
- `src/content/jet.ts` — identidade, app, suporte, promoção, preço, produto, números, extras, grupos de cidades, links (todos com `featureId`, `sourceUrl`, `checkedAt`, `status`, `locale`).
- `src/content/cities.json` — 53 cidades {nome, UF, código IBGE, lat/lon da sede, capital, slug oficial}; `asOf 2026-12-07`.
- `src/content/globe-dots.json`, `brazil-outline.json` — gerados em build-time por `scripts/build-globe-dots.mjs` (Natural Earth via world-atlas).

## 3D
`src/experience/scooter/rig.ts` — um único contexto WebGL; o canvas é movido entre hosts por prioridade (continuum 20 > hero 10 > produto 5). GLB `public/product/jet-rig.glb` segmentado offline por `scripts/rig/glb_rig.py` (rodas por eixo real, descanso por articulação), comprimido com meshopt (636 KB, normais preservadas).
