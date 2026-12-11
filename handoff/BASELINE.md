# BASELINE — GOJET × SimFly · SET77 Execution Pack V8

Data: 11/12/2026 · Branch: `claude/keen-brahmagupta-br6vsn` · Repositório: `ogomes777/gojet-set77`

## 1. Estado de partida
| Item | Estado encontrado | Evidência |
|---|---|---|
| Repositório `ogomes777/gojet-set77` | **Vazio** (sem commits, sem branch default) | `git log` vazio no clone inicial |
| GOJET existente (`https://gojet-set77-experience.pedromasson-7.chatgpt.site/`) | **Inacessível**: HTTP 401 “Sign in required” (site ChatGPT protegido por login) | ver `BLOQUEIOS.md` B-01 |
| SimFly de referência (`ogomes777/777-labs-aviation`) | Clonado **somente leitura** em detached HEAD `e7ebe461a06fc05f9eee318eeb6de75cd4ba7703` | nenhum commit/push feito nele |
| Pacote V8 (5 ZIPs) | Extraído; `python3 -I scripts/validar_pacote.py` → **“22 assets verificados.”** | log da sessão |
| Site oficial JET (`https://jetshr.com.br`) | Lido em 11/12/2026; todas as URLs usadas responderam **HTTP 200** | `src/content/jet.ts` (sourceUrl/checkedAt) |

## 2. Hashes da SimFly (gate P0-02)
Os 9 blobs exigidos pelo pacote foram conferidos no commit `e7ebe46` — todos **iguais** ao esperado:
`SiteHeader.tsx`, `SimFlyHero.tsx`, `SimFlyJourney.tsx`, `JetFinale.tsx`, `SkyFinale.tsx`, `WantedFlight.tsx`, `MenuSky.tsx`, `src/app/page.tsx`, `package.json`.

## 3. Consequência do bloqueio B-01 (GOJET existente)
Como não havia código nem página GOJET legível, **não existia baseline funcional para preservar**. Em vez de inventar copy/rotas,
a landing foi construída sobre: (a) a engine/arquitetura SimFly portada (hero, continuum, header/menu/i18n, finale), e (b) conteúdo
funcional verificado no site oficial da JET (cidades, regras, preço, cupom, suporte, documentos). Toda informação mutável está
centralizada e datada em `src/content/jet.ts` e `src/content/cities.json`. Quando o destino GOJET for liberado, o inventário de
rotas/CTAs/SEO dele deve ser comparado com `MAPA.md` (pendência P-01 em `BLOQUEIOS.md`).

## 4. Rollback
- O branch só contém trabalho novo (o repositório estava vazio). Rollback total = não fazer merge / apagar o branch.
- Rollback parcial: cada commit é atômico; `git revert <sha>` reverte sem afetar a SimFly (nunca modificada).
- Nada foi publicado em produção; nenhum deploy foi feito.
