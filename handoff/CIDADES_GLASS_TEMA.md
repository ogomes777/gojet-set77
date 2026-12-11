# Cidades: superfície Solar, vidro e tema — 11/12/2026

Aplicação compartilhada nas 53 cidades e guias internos:

- Header usa a barra Solar real e a assinatura raster da landing. Sem faixa de fundo fixa e sem X: retorno à esquerda; controle de tema à direita. O tema permanece sincronizado com o site.
- Retirada a frase genérica de mobilidade da abertura. Tipografia Manrope leve e Bodoni itálica, com Words/TextReact já presentes no projeto. Revelação escalonada de palavras, foco da fotografia e entrada do CTA; a abertura reinicia ao trocar de cidade.
- Botão Go JET e seletor das lojas com transparência, reflexos, blur do fundo e sombras de profundidade; marcas vetoriais de App Store e Google Play e URLs diretas preservadas. Retorno do seletor por botão Voltar ou Escape.
- Paleta de cidades, galerias, vídeos, guias, lightbox e download herda tokens claro/escuro. Removida a antiga implementação de estilos de cidade em sections.css para evitar sobreposição de temas.
- Fotos e vídeos revelam uma abertura óptica controlada pelo scroll, com glint sutil e mídia íntegra ao concluir. O progresso continua reversível e completa no fim do diálogo. Preferência de movimento reduzido mostra conteúdo estático.

Validação: build/TypeScript e 29 testes unitários aprovados. Cenário E2E de navbar, tema e lojas adicionado. Playwright continua sem Chromium disponível no ambiente; não foi declarada execução E2E aprovada. A revisão visual é feita na prévia Vercel antes da publicação.

Conferência da prévia: tema claro/escuro muda o portal e o controle global; título e botão ficam nítidos ao concluir a entrada; seletor apresenta dois ícones e URLs corretas. Revisão adicionou desfoco da cena real atrás do seletor para preservar legibilidade em renderizadores sem backdrop-filter, suavizou a lavagem clara da foto e direcionou o foco inicial ao título para manter a navbar transparente em repouso.
