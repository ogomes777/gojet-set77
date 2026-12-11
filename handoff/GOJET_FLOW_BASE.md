# GOJET FLOW — base de continuidade
Atualizado em 11/12/2026. Conceito SET77 Labs, não oficial. Nome de trabalho: GOJET FLOW.

## Objetivo
Transformar o contato com a marca em uma experiência jogável: descobrir a GOJET → jogar um rolê curto → criar recorde → voltar para tentar superar → compartilhar. A landing continua institucional. O jogo roda numa rota própria, aberta pelo capítulo FLOW e pelo menu, sem carregar a cidade 3D junto do hero.

Esta base foi criada sobre a versão de produção `910ae11a67f7163bc8b6b767c9c30724df6ab315`, branch `set77/solar-header-hero-gate`. Incorpora também a atualização dos guias/globo em `7beabfabc4a8e9300083344c95ba11dec2c34e53`. Trabalho novo: `set77/gojet-flow-mvp`. Preservar os capítulos, conteúdo, temas, idiomas, globo, rig do produto, hero e funcionalidades anteriores.

## O que funciona nesta versão

| Parte | Implementação |
|---|---|
| Entrada | Capítulo GOJET FLOW na landing e link no menu; /play abre o circuito |
| Tipografia | Inter nos textos e Barlow Condensed nos títulos, auto-hospedadas |
| Patinete | Mesmo /product/jet-rig.glb; rodas giram nos pivôs e descanso fica recolhido |
| Riders | Lia, Kai e Ravi originais, procedurais, com capacete e detalhes visuais distintos |
| Personalização | Escolha de rider, seis cores de roupa e cinco tons de pele |
| Corrida | Três faixas, aceleração gradual até 20 km/h, troca interpolada de faixa |
| Ações | Esquerda/direita, salto, abaixar; colisão, invulnerabilidade breve e perda de ritmo |
| Mobile | Gestos por Pointer Events e botões grandes; sem joystick obrigatório |
| Desktop | WASD, setas, espaço, P/Escape; controles visuais também acionáveis |
| Cidade | Trechos urbanos repetidos sem esgotar o mapa, prédios instanciados, árvores e placas |
| Progressão | Novos distritos a cada 250 m; paleta dia/pôr do sol/noite a cada 500 m |
| Objetos | Moedas, baterias, ímã de oito segundos, barreiras baixas, portais e vans |
| Pressão | Onda estática abstrata se aproxima nas batidas e recua com bom desempenho |
| Pausa | Botão, teclado, perda de foco ou aba oculta; relógio da simulação também para |
| Perfil | Apelido, aparência, melhor marca, moedas e últimas dez partidas no navegador |
| Ranking | Banco persistente, classificação global, últimos sete dias e desafio diário |
| Desafio diário | Mesma seed para todos; reinício à meia-noite UTC, separado do rolê comum |
| Resultado | Pontos, metros, moedas, batidas, sequência, conquistas e compartilhamento |
| Falha de rede | Treino local identificado; resultados locais não se passam por ranking |
| Falha de WebGL | Mensagem acionável e volta ao site |
| Som | Efeitos sintetizados após interação; começa desligado |

Os riders têm os mesmos atributos e hitbox. Escolher um personagem não dá vantagem no ranking.

## Arquitetura para evoluir sem recomeçar

| Arquivo | Responsabilidade |
|---|---|
| src/game/engine.ts | Regras determinísticas, geração, física arcade, colisão, pontuação e replay |
| src/game/scene.ts | Cidade e personagens Three.js, modelo GLB, câmera, iluminação e descarte |
| src/game/riders.ts | Catálogo original e aparência |
| src/game/profile.ts | Persistência local e histórico |
| src/game/copy.ts | Textos do jogo; PT/EN completos, núcleo de controles em mais sete idiomas |
| src/components/game/FlowGame.tsx | Estado da tela, teclado/gestos, HUD, sessão, áudio e resultado |
| src/components/game/GameSection.tsx | Apresentação do jogo na landing |
| src/game/server.ts | Assinaturas HMAC, identidade anônima, seed diária e conexão |
| src/app/api/game/session/route.ts | Abre uma partida e entrega ticket assinado |
| src/app/api/game/score/route.ts | Reproduz a partida no servidor e grava resultado validado |
| src/app/api/game/leaderboard/route.ts | Busca classificação com uma melhor marca por identidade |
| db/001-flow.sql | Migração aditiva de tabela e índices |
| tests/unit/flow.test.ts | Determinismo, limites, colisões e geração justa |
| src/styles/institutional.css | Troca tipográfica sem apagar componentes antigos |
| src/styles/game.css | Landing CTA e interface adaptada ao mobile |

O motor usa 60 passos fixos por segundo. O render pode variar de frequência sem mudar a pontuação. A cidade não conhece nem decide o score. A API não recebe um número de score para confiar nele: recebe seed/ticket, ticks e a sequência de comandos.

### Fluxo de uma partida ranqueada
1. Jogador escolhe apelido e aparência.
2. POST /api/game/session cria a sessão no banco.
3. Servidor assina id, identidade, seed, modo, data, versão e horário.
4. Cliente simula e registra apenas ações aceitas pelo motor.
5. Ao terminar, POST /api/game/score envia ticket + comandos + duração.
6. Servidor verifica origem, cookie, assinatura, tempo, formato, versão e unicidade.
7. Servidor reproduz a simulação e exige estado final de partida encerrada.
8. Apenas o resultado calculado no servidor entra na classificação.
9. Um UPDATE condicionado a submitted_at IS NULL impede duplicação de resultado.

O cookie anônimo é HttpOnly, SameSite=Lax, Secure em produção. O banco não recebe IP bruto: guarda hash diário para limitar abertura de sessões. O limite inicial é 30 partidas novas por hora por bucket de endereço. Perfis no mesmo navegador usam a mesma identidade anônima. Trocar o apelido não cria outro lugar no ranking. Apagar cookies ou mudar de aparelho cria uma identidade nova. Login e conta entre dispositivos são próximos passos.

### Contrato HTTP
- POST /api/game/session: `{mode:"flow"|"daily"}`; retorna ticket, seed, id, mode, day e version.
- POST /api/game/score: `{ticket,ticks,inputs:[{tick,action}],name,rider}`; retorna accepted e o resultado refeito.
- GET /api/game/leaderboard?mode=flow&period=all: top 20 e a própria posição, quando há cookie.
- period=week seleciona os últimos sete dias; mode=daily usa o desafio do dia UTC.
- 503 indica ranking indisponível/configuração ausente; cliente oferece treino local.
- 403 bloqueia origem/identidade incorreta; 400 bloqueia replay inválido; 409 indica resultado já recebido.

A validação reduz adulteração trivial, envio de score inventado e repetição de ticket. Não impede bots que executem comandos válidos. Não é sistema antifraude pronto para distribuir prêmios.

## Mecânica e decisões

### Rolê e dificuldade
Acelera de forma gradual de aproximadamente 11 km/h até o teto de 20 km/h. A dificuldade cresce com espaçamento das fileiras e diversidade de obstáculos, sem ultrapassar o limite de referência. Uma colisão reduz a velocidade temporariamente, tira bateria e aumenta a pressão da onda.

Todas as fileiras possuem uma faixa completamente aberta. A barreira também pode ser saltada. O portal pode ser atravessado abaixado. A van exige troca de faixa. Há intervalo de invulnerabilidade para não contar duas colisões sobrepostas como duas falhas inevitáveis.

A posição lateral real é interpolada e participa da colisão; não se trata de teletransporte entre três números. A altura do salto é uma curva temporal e participa da colisão. O visual utiliza a mesma posição e altura do motor.

### Onda estática
É o antagonista de trabalho: uma interferência abstrata atrás do rider, reforçada por um medidor na interface. Sem policial, perseguição criminal ou incentivo a conflitos na rua. Bater aproxima a onda; coletar moedas e passar obstáculos afasta. A arte atual é procedural simples. Uma futura direção de arte pode transformá-la em névoa, túnel de pixels ou rastro de sinal, mantendo a variável pressure do motor.

### Moedas, bateria e ímã
Moedas contam pontos e acumulam num saldo visual local. Bateria é recurso de continuidade, recuperado por pickups. Ímã amplia a distância lateral de coleta por oito segundos. Esses itens não mudam o limite operacional do patinete.

A fórmula atual é floor(distância × 10) + moedas × 25 + obstáculos limpos × 15. Mudar a fórmula, obstáculos, movimento ou gerador exige incrementar RULESET. O ranking filtra pela versão, preservando resultados antigos no banco sem comparar regras diferentes.

### Mapa infinito e limite técnico
A pista e os objetos são gerados continuamente, sem arquivo finito de fases. Uma sessão ranqueada do MVP tem teto técnico de 20 minutos (MAX_TICKS), para limitar replay e payload; ao atingir o teto, encerra como circuito concluído. Esse teto deve aparecer no tutorial antes de uma campanha pública. Para liberar sessões mais longas, projetar checkpoints validados no servidor, em vez de aumentar o replay sem limite.

## O que vem da realidade e o que é arcade

Fontes consultadas:
- https://jetshr.com.br/app/
- https://jetshr.com.br/como-funciona/
- https://jetshr.com.br/patinete-eletrico/
- https://jetshr.com.br/regras-patinete-eletrico/

O site oficial informa modelo Segway-Ninebot KickScooter L60L, até 25 km/h de fábrica e limitação operacional JET em 20 km/h, podendo ser menor conforme a área. O MVP usa 20 km/h como referência geral. O uso real é para maiores de 18 anos.

Pivôs e raios usados na animação são medidas do GLB reconstruído do projeto, não medidas certificadas pelo fabricante: roda dianteira 0,1425 unidade, traseira 0,1185, eixo local Z, frente do modelo em -X. Não vender o jogo como simulador mecânico homologado. A aceleração, salto, invulnerabilidade e consumo de bateria são escolhas de gameplay.

A pista é um circuito virtual fechado. Obstáculos e saltos pertencem ao jogo. Não há integração para desbloquear um patinete real, acionar motor ou recuperar dados de viagem.

## Rodar e verificar
```bash
git clone --branch set77/gojet-flow-mvp https://github.com/ogomes777/gojet-set77.git
cd gojet-set77
npm ci
npm run dev
npm run typecheck
npm test
npm run build
npm run start
```

Copiar .env.example para .env.local e preencher:
- GAME_DATABASE_URL: conexão PostgreSQL exclusiva do ranking.
- GAME_SESSION_SECRET: segredo aleatório longo, apenas no servidor.

Executar db/001-flow.sql uma vez no banco. Não colocar credenciais em NEXT_PUBLIC_* ou no repositório. Sem essas variáveis, o jogo continua em treino local e a API responde indisponível.

Infraestrutura criada para esta base: projeto Neon gojet-flow-mvp, banco gojet, branch development. Os valores secretos estão nas variáveis de ambiente da prévia da branch set77/gojet-flow-mvp, na Vercel. Não foram adicionados à configuração de produção da landing.

### Validação desta entrega
- TypeScript passou.
- 34 testes unitários passaram, incluindo oito testes do jogo.
- Build Next.js passou.
- Navegador: partida real, resultado validado e exibido no ranking.
- Navegador: pausa, retomada, comandos, personalização e classificação.
- Layout examinado em tamanho mobile de 390 × 844 CSS px.
- Sessão HTTP da mesma origem aceita; origem externa rejeitada com 403.
- Esta inspeção não substitui medição em Android intermediário e iPhone físicos.

## Próxima evolução visual
P0: tornar o primeiro minuto mais legível. Tutorial contextual de barreira, portal e van. Melhorar antecipação dos obstáculos e feedback ao coletar/bater. Testar polegares, área de gestos e visibilidade do patinete em telas pequenas.
P1: personagens com malha e rig artístico autoral, mantendo interfaces Look e RIDERS. Produzir animações de direção, salto, postura baixa e reação. Não acoplar hitbox ao tamanho visual de cada influencer.
P1: fachadas, janelas, varandas, sinalização, asfalto e parallax de cidade. Trocar o tema por distritos brasileiros autorais. A cidade atual é fictícia; não anunciar réplica de Uberlândia.
P1: carros de ambientação em vias laterais e obstáculos móveis com simulação determinística. As vans colidíveis atuais estão estacionadas.
P1: desenhar uma onda estática reconhecível, com intensidade visual ligada à mesma pressure.
P2: trilha original, áudio espacial leve e partículas em pool, com limite de draw calls.
P2: PWA instalável e cache explícito do modo treino; depois avaliar aplicativo independente.

## Embaixadores
Os três riders atuais são originais provisórios, sem identidade de artistas reais. Reservar três slots editoriais para futuros embaixadores. A escolha depende de aprovação da GOJET e acordo com cada criador. Definir nome, referência visual autorizada, voz/trilha, período da campanha, aprovação dos assets e uso nas redes antes de ativar um rosto real.

O caso citado de DJ JapaNK em Uberlândia é uma pista de campanha fornecida por Masson, ainda sem verificação independente nesta entrega. Não há parceria anunciada nem material de artista aplicado no MVP.

A integração deve ser orientada por catálogo: id estável, slug, retrato, GLB, animações, cores e material de campanha. A personagem não pode ter velocidade/hitbox que favoreça quem joga com um embaixador.

## Recompensas reais: desenho para fase contratada
Nunca converter o saldo local de moedas em minutos reais. O MVP deixa explícito que o saldo é virtual e não existe resgate.

Para uma campanha validada:
1. Conta autenticada e elegibilidade de idade/região.
2. Ledger de conquistas e recompensas exclusivamente no servidor.
3. Eventos únicos, limites por pessoa/período e prevenção a repetição.
4. Regras comerciais: orçamento, quantidade total, cidades, validade e teto por conta.
5. Emissão por API oficial da GOJET ou lote autorizado de códigos únicos.
6. Resgate idempotente, trilha de auditoria e conciliação com códigos utilizados.
7. Testar emissão, expiração, reenvio, falha e esgotamento de campanha em ambiente separado.

A integração depende de acesso e aceite da GOJET; não existe API pública de premiação conectada aqui. Não prometer horas ou minutos na apresentação comercial como se já estivessem disponíveis.

## Métricas de validação recomendadas
A base atual conserva a instrumentação local anterior e não envia analytics novo a terceiros.
Próxima etapa: medir, com política de dados definida, abertura do capítulo, entrada no jogo, início de partida, conclusão, duração ativa, retorno, compartilhamento e saída para baixar o app de mobilidade. Separar treino local de rodada validada. Medir primeiro replay voluntário e tempo de resposta aos controles; não contar abertura de tela como retenção.

## Checklist de evolução no Claude
1. Ler AGENTS.md e os docs locais da versão instalada do Next.
2. Ler este documento, o motor e os testes antes de trocar bibliotecas.
3. Trabalhar na branch da base; não sobrescrever a produção como ponto de partida.
4. Preservar o contrato de replay e ampliar testes para toda nova ação/obstáculo.
5. Fazer mudanças de arte na cena sem inventar resultados no ranking.
6. Incrementar RULESET quando uma regra afeta pontuação ou trajetória.
7. Completar todos os textos dos idiomas adicionais; hoje PT/EN são completos.
8. Validar toque em aparelhos físicos, 60/120 Hz, DPR alto, troca de aba, rede lenta, áudio desligado e perda de WebGL.
9. Revisar o novo link FLOW no menu de telas curtas e o peso das fontes no carregamento.
10. Só ativar recompensas reais após integração, orçamento, regras e antifraude aprovados.
