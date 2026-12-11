# Globo e guias por município — 11/12/2026

Base: `910ae11a67f7163bc8b6b767c9c30724df6ab315`, versão de produção identificada na Vercel.

- Rede conectada com 53 municípios e 52 arestas: Itajaí → sedes estaduais → cidades locais. Altitudes ampliadas; removidos recortes circulares dos arcos. A sequência de revelação é normalizada pelo total de arestas, sem atrasos inalcançáveis.
- 53 guias com resumos editoriais próprios, contexto histórico, referências locais, fotos ampliáveis, vídeos sob demanda e navegação entre municípios próximos.
- 114 imagens e oito vídeos em `public/cities`, identificados por município. Catálogo em `src/content/city-guides.json` registra página de origem, URL original, crédito, dimensões e SHA-256. Datas e referências históricas não representam disponibilidade em tempo real.
- 52 municípios têm mídia identificada. Matinhos tem guia e mapa localizado, sem atribuição de foto genérica. Não há vídeo identificado para as outras 45 cidades.
- Fotos da JET vêm das páginas oficiais; acervo complementar de cobertura local inclui prefeituras e veículos citados nos próprios guias. As fontes e os créditos acompanham as imagens.
- Conteúdo editorial local em português, sinalizado nos demais idiomas. Navegação, acessibilidade e orientações gerais preservam os nove idiomas existentes.

Validação: build de produção e 26 testes unitários aprovados, incluindo conectividade e renderização dos 53 pontos/52 arcos no enquadramento do Brasil e integridade de todos os arquivos do catálogo. Testes E2E específicos adicionados para desktop/mobile. A execução local ficou bloqueada: download do Chromium recebeu 403 e o executável do sistema é apenas um lançador sem o binário instalado. Não são falhas de asserção da aplicação.
