# Cidades: narrativa e guias locais — 11/12/2026

- Aplicação compartilhada nas 53 cidades: título centralizado em Archivo, glow, foto de abertura, revelação de textos, fotos, legendas, links e contadores pelo scroll do próprio diálogo. O progresso é reversível; preferência de movimento reduzido mantém o conteúdo legível sem animação.
- Nenhum progresso por frame passa pelo estado React: listener passivo, rAF sob demanda, ResizeObserver para recompor a leitura quando imagens carregam. O efeito não acompanha o scroll da página atrás do diálogo.
- Botões genéricos Go JET abrem a loja correspondente em iOS/Android; no desktop, seletor acessível com links diretos às duas lojas. As fontes oficiais continuam explicitamente identificadas.
- 25 guias editoriais internos com base nas páginas oficiais consultadas, incluindo uso, preço, cupom, PLUS, estacionamento, segurança, seguro, escola, turismo, ajuda, empresa, carreiras, serviços e documentos. Resumos não substituem contratos; versões integrais e origem permanecem acessíveis. Conteúdo editorial dos guias em português, sinalizado nos outros idiomas.
- Diretório interno das 53 cidades e navegação de destinos próximos simplificada em links compactos. Guias abertos sobre uma cidade preservam o retorno à cidade.

Verificação: build de produção e 29 testes unitários aprovados. Cenário E2E adicionado para reversão, seletor de lojas e retorno de guia à cidade. A indisponibilidade do Chromium para Playwright neste ambiente já foi registrada em GLOBO_E_GUIAS_CIDADES.md; não foi declarada aprovação automatizada E2E.

Conferência visual na prévia: título centralizado, escolha de loja, revelação e reversão observadas; abertura do guia de estacionamento e Escape retornam à cidade. Revisão corrigiu o progresso no fim do diálogo, foco não move mais o botão ao clicar e troca de cidade usa scroll instantâneo.
