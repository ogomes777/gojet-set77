# GOJET × SimFly — SET77 Execution Pack V8

Landing cinematográfica conceitual da mobilidade JET no Brasil, construída sobre a engine de scroll da SimFly (SET77 Labs).
**Conceito SET77 Labs, não é o site oficial da JET.** Destinos de ação apontam para jetshr.com.br e canais oficiais.

## Rodar
Requer Node ≥ 20 e `ffprobe` (opcional, só para `validate:media`).

```bash
npm install --legacy-peer-deps
```
```bash
npm run build
```
```bash
npm start
```
Abra http://localhost:3000.

## Verificar
```bash
npm run typecheck
```
```bash
npm test
```
```bash
npm run e2e
```
```bash
npm run validate:media
```
O e2e sobe `next start` na porta 3200 e roda os projetos desktop-1440 e mobile-390. Logs da última execução em `qa/`.

## Estrutura
- `src/app` — página única e layout (fontes, metadados).
- `src/components` — header/menu, hero, continuum + globo, seções de conteúdo, finale.
- `src/experience` — preferências de movimento, rig 3D (three.js lazy) e poses do patinete.
- `src/content` — cidades (53), dados oficiais da JET, globo.
- `src/i18n` — 9 idiomas (pt, en, es, it, fr, de, ja, zh, ko).
- `handoff/` — baseline, mapa SimFly→GOJET, decisões, bloqueios, logbook, proveniência, performance, paridade, aceite.
- `qa/` — capturas e logs de build/testes/performance.

## Modos
Cinema (padrão), Leve (sem 3D/vídeo pesado) e Reduzido (respeita `prefers-reduced-motion`), escolhidos no menu e persistidos. Sem WebGL, o modo Leve entra sozinho.

## Rollback
Branch `claude/keen-brahmagupta-br6vsn`. O repositório estava vazio, então não há versão anterior a restaurar; para desfazer uma mudança, `git revert <sha>` no commit em questão. A SimFly de referência nunca foi modificada. Produção: https://gojet-set77.vercel.app (Vercel, deploy automático a cada push neste branch). Para voltar atrás no ar, use o Instant Rollback da Vercel.
