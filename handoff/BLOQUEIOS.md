# BLOQUEIOS E PENDÊNCIAS REAIS

## Bloqueios
| ID | Bloqueio | Impacto | Como destravar |
|---|---|---|---|
| B-01 | `https://gojet-set77-experience.pedromasson-7.chatgpt.site/` responde **401 “Sign in required”** (site protegido por login ChatGPT). Não houve tentativa de contornar o login | Sem inventário da GOJET existente (rotas, copy, CTAs, SEO, assets). P0-01 fica **bloqueado** | Responsável exporta o código/projeto da GOJET ou libera acesso de leitura; então comparar com `MAPA.md` e migrar o que faltar |
| B-02 | Masters `GOJET_HERO_V8_FINAL_4K_60FPS.mp4` e `..._1080P_60FPS.mp4` ficam no HEROS.zip do responsável (pacote traz só manifestos) | Hash dos **masters** não pôde ser recalculado aqui; hashes dos **derivados** web foram conferidos | Conferir `sha256` dos masters contra `dados/media-v8-provenance.json` no arquivo original |
| B-03 | **Atenção: o site já está público com este vídeo.** Autorização de publicação do vídeo de regras da JET (origem: vídeo público da JET baixado pelo responsável) não documentada | Sem liberação para produção | Obter autorização da JET/titular antes do deploy público |
| B-04 | Transcrição/legenda do vídeo de regras não validada contra o áudio | P0-14 parcial: a alternativa em texto é o guia oficial de 10 passos, marcada como não-literal | Transcrever e revisar o áudio (119 s) e adicionar `<track kind="captions">` |
| B-05 | ~~Deploy não executado~~ **Resolvido em 2026-12-11**: o usuário autorizou produção. Projeto Vercel `gojet-set77` (time ogomes77's projects), ligado ao GitHub; URL pública https://gojet-set77.vercel.app | — | Pushes no branch de produção (`claude/keen-brahmagupta-br6vsn`, default do repositório) agora fazem deploy automático em produção |

## Pendências (não bloqueiam o preview)
| ID | Pendência |
|---|---|
| P-01 | Comparar com a GOJET existente quando B-01 for destravado (rotas, SEO, CTAs) |
| P-02 | Orçamento de vídeo: `hero-1080.mp4` = 19,9 MB e `hero-720.mp4` = 9,9 MB excedem a meta (≤ 15 MB desktop / ≤ 6 MB mobile). O pacote manda usar **somente** esses derivados e não alterar a V8 → não reencodei. Recomendo um derivado 720p com CRF maior (~5 MB) aprovado pelo responsável |
| P-03 | Revisar `PROMO.reviewBy` (31/12/2026) e a referência de preço (nov/2026) a cada atualização do site oficial |
| P-04 | Traduções feitas sem revisão nativa humana; revisar antes de produção |
| P-05 | Medições de performance feitas em Chromium headless (SwiftShader) — repetir em aparelho real (Moto G / iPhone) e com Lighthouse em rede real |
| P-06 | Modelo 3D é reconstrução visual (V5), não CAD do fabricante — aviso exibido na seção produto |
| P-07 | Marcas JET / Go JET pertencem aos titulares; landing é conceito SET77 Labs (aviso no rodapé). Validar uso de marca antes de publicar |
| B-06 | Vídeo do busto da "Primeira corrida" deriva de um vídeo de demonstração de terceiros (URL CloudFront do prompt MotionSites enviado pelo usuário) | Licença de uso não documentada. **Já está público em produção** por escolha do usuário em 2026-12-11 | Confirmar direito de uso ou renderizar busto próprio e rodar `scripts/first-ride/build_media.py` (detalhes em `PRIMEIRA_CORRIDA.md`) |
