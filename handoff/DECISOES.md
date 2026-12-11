# DECISÕES

| # | Decisão | Por quê | Alternativa descartada |
|---|---|---|---|
| D-01 | Construir sobre a engine SimFly portada + conteúdo oficial JET | GOJET existente bloqueado (401). Pacote proíbe substituição genérica e proíbe inventar copy | Inventar copy/rotas “prováveis” da GOJET |
| D-02 | Vídeo do hero em `autoplay muted loop playsInline`, sem `currentTime` ligado ao scroll | Exigência V8 explícita (P0-03). A SimFly fazia scrub; aqui o scroll só move marca/patinete/cópias | Scrub de vídeo herdado da SimFly |
| D-03 | Fonte do hero por dispositivo: 720p (telas < 900 px / economia de dados), 1080p (desktop), `hero-2160` só em tela muito densa com 4g ≥ 20 Mbps | Docs 05: “use 1080p/720p conforme dispositivo e rede; 4K opcional”. Nunca no first paint (pôster de 72 KB primeiro) | Servir 2160 a todos |
| D-04 | Rig 3D real (three.js) com rodas girando em torno do eixo medido: ângulo = distância ÷ raio | Docs 05: “não disfarçar deslize como roda funcionando”. O GLB V5 não tinha eixos independentes → segmentação geométrica offline (componentes conexos + contenção radial no eixo) | Girar o PNG inteiro / sprite deslizando |
| D-05 | Um único contexto WebGL movido entre hosts | Orçamento de GPU/memória e z-order correto no hero (texto sólido < patinete < contorno) | Um renderer por seção |
| D-06 | Câmera em unidades de pixel (FOV 16°) e `groundYaw = π − atan2(sin h / sin pitch, cos h)` | A pose do 3D usa o mesmo contrato do caminho SVG/Hermite da SimFly; hotspots do produto são projetados com a mesma matemática | Ortográfica sem perspectiva |
| D-07 | Descanso recolhido (rotação de 118° na articulação) em todo deslocamento; aberto só na inspeção do produto | Docs: “kickstand retracted” na travessia | — |
| D-08 | Fallback 2D (PNG 68°/90° e foto do produto) quando modo leve, sem WebGL ou movimento reduzido | P0-11; o PNG é guia/fallback, não simulação de giro | — |
| D-09 | Globo: pontos na **sede** de cada município (IBGE + kelvins/municipios-brasileiros), conferidos contra o mapa SVG oficial da JET (mediana 0,24 px) | Pacote trazia coordenadas nulas; não inventar | Geocodificação aproximada |
| D-10 | Arcos do globo partem de Itajaí (primeira cidade, dez/2023) para a sede de cada UF, rotulados como **ilustrativos** | Docs: arcos não são rotas de aluguel | Arcos sugerindo rotas |
| D-11 | Mapa ao vivo, QR, pagamento e disponibilidade **não simulados**: sempre link para o app/página oficial | P0-09 | Simular desbloqueio |
| D-12 | Cupom renderizado só até `PROMO.reviewBy` (31/12/2026); depois, link para a página oficial | Promoções mudam; evita promessa vencida | Cupom fixo |
| D-13 | Preço: “a partir de R$ 0,49/min (ref. nov/2026)” + explicação de que varia por cidade/categoria | Não existe tarifa nacional | Tabela de preço única |
| D-14 | Vídeo de regras: controles nativos após o primeiro play, som só por clique; alternativa em texto = 10 passos oficiais, com aviso de que a transcrição literal **não foi revisada** | Docs 05 exigem transcrição validada contra o áudio; não foi possível validar → não publicar transcrição não revisada | Publicar transcrição automática |
| D-15 | Sem formulário de contato | Não há backend; o pacote proíbe sucesso falso. Canais reais (WhatsApp/e-mail/Telegram/app) | Form com “enviado!” falso |
| D-16 | Instrumentação local (`window.__gjEvents`) sem envio externo e sem PII | Privacidade; nenhum serviço de analytics aprovado | GA/terceiros |
| D-17 | `robots: noindex` | Conceito em preview; não publicar sem aprovação | — |
| D-18 | Traduções EN/ES/IT/FR/DE/JA/ZH/KO completas, mesmas chaves e placeholders do PT; rótulos reais do app brasileiro mantidos em PT entre aspas com tradução | Exigência de 9 idiomas completos; o app só existe em PT-BR | Traduzir rótulos do app (enganaria o usuário) |
| D-19 | Céu urbano (prédios procedurais em SVG) no lugar das nuvens da SkyFinale | “sem resíduo de aviação”; ponte urbana | Reaproveitar nuvens SimFly |
| D-20 | Roda em SVG original no JetFinale (pneu, aro azul 5 raios duplos, disco) | Substitui a turbina sem asset de terceiros | — |
