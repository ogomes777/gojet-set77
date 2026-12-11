# LOGBOOK

## 2026-12-11 — Execução do pacote V8 (sessão única)
**Referência:** SimFly (`ogomes777/777-labs-aviation` @ `e7ebe46`, somente leitura) · https://777-labs-aviation.vercel.app/ · pacote GOJET V8 (5 ZIPs).
**Branch:** `claude/keen-brahmagupta-br6vsn` (repositório `ogomes777/gojet-set77` estava vazio).

### Decisões (detalhe em `DECISOES.md`)
- Port da engine SimFly (progresso por seção, portais fixos, Hermite com as mesmas keys, globo Canvas 2D, tom do header por zona).
- Hero V8 em loop mudo, nunca ligado ao scroll; GO/JET com máscara local; patinete 3D pequeno em vista superior cruzando ←→ com rodas nos eixos reais.
- Rig 3D próprio a partir do GLB V5 (segmentação offline), um contexto WebGL compartilhado; fallback 2D com as vistas PNG.
- Vídeo de regras em seção própria, sem autoplay, áudio só por ação do usuário.
- 9 idiomas, tema claro/escuro, modos Cinema/Leve/Reduzido.

### Alterações
Toda a aplicação Next.js 16 (ver `MAPA.md`): `src/app`, `src/components/**`, `src/experience/**`, `src/content/**`, `src/i18n/**`, `src/styles/**`, `public/{media,product,fonts}`, `scripts/**`, `tests/**`.

### Correções feitas durante o QA
| Problema encontrado | Correção |
|---|---|
| Patinete 3D pálido/lavado | NeutralToneMapping, environmentIntensity 0,55, luzes ajustadas |
| Header não mudava de tom (lia o próprio `data-tone`) | consulta a `main [data-tone]`; `#contato` ganhou `data-tone="light"` |
| “JET” do logo com pouco contraste no tema escuro | cor #6fb0ff |
| Vídeo tocava em movimento reduzido (atributo `autoPlay`) | autoplay só por JS e fora do modo reduzido |
| Patinete cobria a cópia do `#portal` | caminho mais baixo, pitch inicial 52°, largura máx. 0,24W/440 px |
| Fonte do canvas do globo com variável CSS inválida | fonte resolvida por `getComputedStyle` |
| vitest sem `vite` | `vite@8.4.2` como devDependency; config `.mts` |

### Resultados
- `tsc --noEmit`: ok · `next build`: ok (rota `/` estática) · vitest 19/19 · Playwright 28/28 (desktop-1440 + mobile-390) · `validate:media`: 6/6 ok.
- Performance em `PERFORMANCE.md`; capturas em `qa/captures/` (20).

### Bloqueios (detalhe em `BLOQUEIOS.md`)
B-01 GOJET existente 401 · B-02 masters fora do pacote · B-03 autorização do vídeo de regras · B-04 transcrição não validada · B-05 preview aguardando aprovação.

## 2026-12-11 — Deploy em produção (autorizado pelo usuário)
- Projeto Vercel `gojet-set77` criado no time “ogomes77's projects”, ligado a `ogomes777/gojet-set77`; install `npm install --legacy-peer-deps`, build `npm run build`.
- Deploy `dpl_FJrXtm3t2cG5WsqkoAkjU8waMf79` do commit `51a3f2f`, target produção → **https://gojet-set77.vercel.app** (público, HTTP 200). As URLs por deployment ficam atrás do login da Vercel (proteção padrão).
- Teste no ar: vídeo do hero toca (1080p desktop / 720p mobile), 3D do produto carrega, nenhum erro de página nem requisição falha.
- Pendentes ainda abertos com o site público: B-03 (autorização do vídeo de regras), P-07 (uso de marca JET).
- Rollback: na Vercel, *Instant Rollback* para o deployment anterior, ou `git revert` + push no branch de produção.

## 2026-12-11 — Primeira corrida (#regras), pacote GOJET_PRIMEIRA_CORRIDA
- Base: HEAD `8164548` (avançado sem reset a partir de `origin/set77/cities-glass-theme`); snapshot do pacote idêntico ao HEAD local.
- O capítulo #regras virou "Primeira corrida." Detalhes, mídia e licença estão em `PRIMEIRA_CORRIDA.md`.
  - Título com varredura azul.
  - Mergulho no ponto final, com o cérebro em close dentro dele, e saída de dentro do cérebro.
  - Busto 4K vivo: respira, pulsa e responde ao cursor e ao toque.
  - Galeria com seis episódios renderizados.
  - Saída em degradê para o papel do Preço.
- Saída do HowTo corrigida: sem véu, vídeo opaco subindo, texto e header acompanham a noite.
- QA: `typecheck` ok; `vitest` 40/40; `build` ok; `validate:media` ok.
- e2e: 57 aprovados (inclui os 8 novos de `first-ride.spec.ts`, desktop e mobile); as cinco falhas de `city-guides` (globo e navbar) e de `header Solar` no mobile **também falham no commit base** (rodado num worktree limpo), então não são regressão deste capítulo.
- Pendências: B-06 (licença do vídeo do busto), P-08 (aparelhos reais), P-09 (manequim dos renders 01/04).
- Publicação: o pacote pedia só preview, mas o usuário escolheu produção nesta execução. Deploy `dpl_Bzv1gcriY895jQm8qhyoTdi3biij` (commit `f7e8813`) no ar em https://gojet-set77.vercel.app. Conferido no site público: desktop serve o busto 2160², mobile o 1440², sem erro de página nem requisição falha. Rollback: Instant Rollback para `dpl_8heV9AzNDDDfPoGu36UBeG8paM9U`.
