/** Editorial summaries of official chapters; legal documents and live operations remain at source. */
export interface Guide {slug:string;title:string;intro:string;sections:{title:string;text:string}[];source:string;checkedAt:string}
const make=(slug:string,title:string,intro:string,rows:[string,string][]):Guide=>({slug,title,intro,sections:rows.map(([title,text])=>({title,text})),source:`https://jetshr.com.br/${slug}/`,checkedAt:'2026-12-11'});
export const GUIDES:Guide[]=[
 make('cidades','A próxima cidade é sua.','Explore os 53 municípios do índice JET, com guias e acervo identificado por cidade.',[['Planeje com o aplicativo','As páginas contam a presença histórica da JET em cada município. Veículos, zonas autorizadas e preços atuais são informados no mapa do Go JET.']]),
 make('app','Seu próximo caminho começa aqui.','Go JET é o aplicativo da JET no Brasil, disponível gratuitamente para iOS e Android.',[
 ['Conta e pagamento','O cadastro começa pelo número de celular e o serviço exige 18 anos. Adicione sua forma de pagamento antes de sair: o app aceita cartão, Pix, Apple Pay, Google Pay e saldo da carteira.'],
 ['Do JET para o Go JET','A transferência da conta antiga é voluntária. Saldo e assinatura podem acompanhar a conta; os pacotes de minutos permanecem no aplicativo anterior.'],
 ['Antes de desbloquear','Veja no mapa o veículo, a bateria, a tarifa e as áreas permitidas. A disponibilidade atual depende da cidade e aparece no aplicativo.']]),
 make('como-funciona','Do primeiro impulso à próxima parada.','Uma viagem conectada pelo aplicativo, do cadastro ao estacionamento.',[
 ['Prepare a viagem','Instale o Go JET, cadastre seu celular e configure o pagamento. Escolha um veículo disponível no mapa.'],
 ['Desbloqueie e siga','Escaneie o QR code no guidão, confira veículo, bateria e tarifa. Depois do desbloqueio, dê dois impulsos e pressione Go perto de 3 km/h.'],
 ['Finalize de verdade','Encontre uma zona E, estacione corretamente e encerre no aplicativo. Envie a foto solicitada e confira a confirmação de término.']]),
 make('aluguel-de-patinete-eletrico','Alugue uma nova forma de chegar.','O aluguel é feito por corrida no Go JET, para maiores de 18 anos.',[
 ['Encontre perto de você','Abra o mapa na cidade em que pretende andar. A presença de um guia de cidade não garante veículos disponíveis naquele momento.'],
 ['Confira antes de confirmar','A tarifa e possíveis taxas aparecem na tela do veículo. Compare as opções e confirme a forma de pagamento antes de desbloquear.'],
 ['Cuide do trajeto','Use as áreas autorizadas e termine numa zona de estacionamento permitida no mapa. O aluguel não se encerra apenas ao parar de andar.']]),
 make('precos','Cada caminho tem seu valor.','A referência publicada é de R$ 0,49 por minuto, em novembro de 2026; o valor válido é o apresentado no aplicativo.',[
 ['Preço antes da partida','A cidade, a categoria do usuário e a procura podem alterar a tarifa. Toque no veículo e confira também eventual taxa de desbloqueio.'],
 ['Pacotes e pausa','Compare os pacotes disponíveis na hora de usar. Minutos podem ser consumidos durante a pausa; esgotar um pacote não encerra a corrida.'],
 ['Desconto Morador','A JET anunciou o benefício em 14 cidades turísticas em novembro de 2026. O reconhecimento e as condições devem ser conferidos no app ou com o suporte.']]),
 make('go-jet-plus','Mais caminhos com PLUS.','PLUS é a assinatura mensal do Go JET, com renovação automática.',[
 ['O que está incluído','A oferta reúne desbloqueio gratuito, descontos em pacotes e minutos gratuitos. Preço e condições aparecem no aplicativo; a assinatura não é uma forma de pagamento da corrida.'],
 ['Antes de assinar','Confira o valor e a cobrança recorrente no Menu, em PLUS. As condições disponíveis no aplicativo prevalecem para sua contratação.'],
 ['Como cancelar','No aplicativo, abra Menu → PLUS → Cancelar Assinatura. O cancelamento interrompe a renovação; os benefícios seguem até o fim do período pago.']]),
 make('cupom-jet','Uma primeira viagem com benefício.','O código GOJET503S foi divulgado para novos usuários, sujeito à disponibilidade e vigência da promoção.',[
 ['Como ativar','Abra o Menu do Go JET, entre em Códigos promocionais e informe GOJET503S. Confira a aceitação do código antes da viagem.'],
 ['Condições divulgadas','50% de desconto em até 3 viagens, limitado a R$ 20 no total. O prazo informado é de 21 dias após a ativação e a campanha prevê até 10.000 ativações.'],
 ['Atenção ao limite','O teto do desconto é compartilhado pelas viagens elegíveis. Uma viagem pode consumir todo o benefício. Confira a condição atual no aplicativo.']]),
 make('onde-estacionar','O destino termina na zona E.','A viagem precisa ser encerrada no aplicativo, numa área de estacionamento autorizada.',[
 ['Leia o mapa','Ative a camada Estacionamentos e procure a letra E. Um símbolo de E proibido indica restrição. Algumas cidades operam com estações específicas.'],
 ['Estacione com cuidado','Deixe passagem livre e preserve acessos, rampas e circulação de pedestres. Siga as instruções do local e do aplicativo.'],
 ['Confirme o encerramento','Estacione, acione a trava quando indicado, finalize a corrida e envie a foto pedida. Confira a confirmação: fora da zona permitida, o tempo pode continuar contando.']]),
 make('regras-patinete-eletrico','Uma boa viagem respeita a cidade.','As regras combinam orientações da JET, regulamentação municipal e a Resolução CONTRAN nº 996/2023.',[
 ['Quem pode usar','O serviço JET exige 18 anos. A categoria de equipamento autopropelido dispensa CNH, registro e placa, dentro dos limites previstos na norma.'],
 ['Como circular','O sistema JET limita a 20 km/h e pode reduzir conforme a área. Onde circular e limites locais dependem da autoridade da via: consulte o mapa e a sinalização.'],
 ['Cuidado compartilhado','Uma pessoa por patinete, sem álcool. Use capacete; exigências locais podem torná-lo obrigatório. Não leve passageiros nem empreste a conta a menores.']]),
 make('seguranca','O cuidado acompanha você.','Inspecione o patinete e escolha um trajeto compatível com as regras locais.',[
 ['Antes do impulso','Confira freios, guidão, rodas e bateria. Prefira capacete e velocidade baixa para se familiarizar com o veículo.'],
 ['Durante a viagem','Mantenha as duas mãos no guidão, observe pedestres e evite distrações. Reduza em cruzamentos e respeite as zonas do mapa.'],
 ['Se algo acontecer','Pare em segurança e procure o suporte para problemas com veículo ou corrida. Em emergência, priorize o atendimento de urgência local.']]),
 make('seguro','Proteção com informação clara.','A JET publica seguros de acidentes pessoais e de responsabilidade civil, com coberturas e condições próprias.',[
 ['Usuário e terceiros','Acidentes pessoais protegem o usuário conforme a apólice. Responsabilidade civil trata de danos a terceiros; são coberturas diferentes.'],
 ['Planos e condições','A documentação descreve planos compulsório e estendido. Confira franquias, exclusões, limites e vigência nos documentos oficiais antes de contratar uma extensão.'],
 ['Acionamento','O canal divulgado para acidentes pessoais é da Darwin Seguros: (11) 3512-7210. Questões sobre corrida ou cobrança são atendidas pelo suporte JET.']]),
 make('escola-de-direcao-segura','Confiança começa com prática.','A Escola de Direção Segura é uma ação educativa gratuita da JET.',[
 ['Aprender na rua','As atividades práticas orientam sobre condução, equilíbrio e regras. Edições anteriores contaram com colaboração de órgãos municipais.'],
 ['Encontre uma edição','Não existe agenda fixa. Consulte o chat do Go JET para saber se há uma ação prevista na sua cidade. Datas históricas não são uma agenda atual.']]),
 make('guia-turistas','Conheça a cidade em outro ritmo.','Planeje a viagem antes de chegar e descubra as zonas permitidas no Go JET.',[
 ['Antes da viagem','Instale o aplicativo, cadastre o telefone e configure o pagamento. Confira se o serviço está disponível no destino e quais são as regras locais.'],
 ['Orla, centro e novos caminhos','Use o guia da cidade como referência e o mapa do app para o trajeto real. Não circule na areia nem em áreas sem autorização.'],
 ['Na hora de voltar','Planeje o estacionamento antes de partir. A zona E e a confirmação no aplicativo fazem parte do fim da viagem.']]),
 make('ajuda','Encontre sua resposta.','Conta, pagamento, viagem ou estacionamento: escolha o tema e consulte os guias.',[
 ['Conta e aplicativo','Problemas de cadastro ou acesso devem ser tratados pelo suporte, com os dados solicitados pelo canal oficial. Não compartilhe códigos de autenticação.'],
 ['Cobrança e viagem','Guarde o histórico e o número da corrida. Consulte o mapa e a confirmação de encerramento; para contestação, envie as informações ao suporte.'],
 ['Fale com a JET','Atendimento por escrito no chat do app, WhatsApp +55 11 91541-6915, brsupport@jetshr.com e Telegram @jetbr_apoio_bot.']]),
 make('contato','Vamos encontrar o caminho.','Os canais da JET atendem por escrito; não há linha telefônica de suporte da operação.',[
 ['Canais oficiais','Use o chat do app, WhatsApp +55 11 91541-6915, e-mail brsupport@jetshr.com ou Telegram @jetbr_apoio_bot.'],
 ['Separe as informações','Para problemas de conta ou cobrança, tenha o número da corrida e descreva o que aconteceu. Envie dados pessoais apenas nos canais oficiais.']]),
 make('sobre-jet','A cidade se move com pessoas.','JET é a marca; Go JET é o aplicativo; JETSHR LTDA é a empresa responsável no Brasil.',[
 ['A operação brasileira','A sede informada fica em Serra, Espírito Santo. O CNPJ da JETSHR LTDA é 54.012.434/0001-30. Há empresas operadoras específicas em algumas cidades.'],
 ['O começo e a expansão','Itajaí recebeu a primeira operação em dezembro de 2023. O índice de 7 de dezembro de 2026 registra 53 cidades em 14 estados.']]),
 make('dados','Movimento em números.','Os indicadores têm período e fonte: são registros históricos, não disponibilidade em tempo real.',[
 ['Presença no Brasil','53 cidades e 14 estados no índice de 7 de dezembro de 2026. A primeira cidade foi Itajaí, em dezembro de 2023.'],
 ['Avaliações do aplicativo','Referência de novembro de 2026: 4,88 na App Store e 4,84 no Google Play. As notas atuais devem ser consultadas nas lojas.']]),
 make('noticias','Novos caminhos pelo Brasil.','Acompanhe os capítulos da expansão e as mudanças do Go JET.',[
 ['Chegadas recentes','São Bernardo do Campo entrou no índice em 6 de dezembro de 2026; Uberlândia, em 27 de novembro; Osasco, em 13 de novembro. Explore seus guias para ver o contexto local.'],
 ['Mudanças no aplicativo','As notícias de dezembro de 2026 incluem vinculação de cartão na tela do veículo e renovação do PLUS com Pix Automático. Confira a funcionalidade na versão atual do app.']]),
 make('trabalhe-conosco','Faça parte do movimento.','As candidaturas são realizadas no portal oficial de carreiras da JET.',[
 ['Vagas por cidade','Áreas e posições mudam com a operação. Consulte o portal de carreiras para filtrar a cidade e verificar os requisitos atuais.'],
 ['Sua candidatura','O envio acontece diretamente em careers.jetshr.com.br. Esta experiência não coleta currículos nem confirma oportunidades de trabalho.']]),
 make('parcerias','Mais conexões para ir além.','A JET divulga integrações e benefícios com parceiros de diferentes serviços.',[
 ['Benefícios de parceiros','Cupons, elegibilidade e limites variam conforme o parceiro e o período. Confira as condições antes de ativar um benefício no Go JET.'],
 ['Integrações','Serviços de pagamento, transporte e estacionamento podem integrar a jornada. Consulte os canais oficiais sobre disponibilidade e propostas comerciais.']]),
 make('patinete-eletrico','Feito para o caminho urbano.','O patinete combina base, guidão, motor e bateria para deslocamentos individuais.',[
 ['O modelo da JET','A ficha apresentada nesta experiência é do Segway-Ninebot KickScooter L60L. A configuração de fábrica e o limite aplicado pelo serviço são informações distintas.'],
 ['Condução individual','O aluguel exige 18 anos e respeito às áreas autorizadas. Observe freios, luzes, campainha e condições do equipamento antes de partir.']]),
 make('bicicleta-eletrica','Outro jeito de seguir de JET.','As bicicletas elétricas são alugadas pelo mesmo aplicativo, conforme disponibilidade local.',[
 ['Cidades informadas','Em dezembro de 2026, a lista reúne Maceió, Florianópolis, Campo Grande, Aracaju, Ilhéus, Vila Velha, Praia Grande e Guarapari.'],
 ['Como usar','Escolha a bicicleta no mapa, confira tarifa e instruções de desbloqueio. Ao terminar, use a zona E e envie a foto se solicitada.']]),
 make('carregador-portatil','Energia para continuar.','O Go JET também mostra estações de power bank onde o serviço está disponível.',[
 ['Encontre uma estação','No filtro do mapa, escolha Carregador portátil. Em dezembro de 2026, o serviço foi informado em São Paulo, Guarujá e Balneário Camboriú.'],
 ['Retire e devolva','Confira preço e disponibilidade antes de confirmar. A devolução deve ocorrer numa estação Go JET com espaço livre, dentro do horário do estabelecimento.']]),
 make('termos-de-uso','As condições da sua viagem.','O contrato oficial descreve os direitos e obrigações da locação no Go JET.',[
 ['Antes de contratar','Consulte a versão integral do contrato e do EULA publicados pela empresa. Esta página é apenas uma orientação e não registra aceite nem substitui os documentos.'],
 ['O que consultar','Regras de uso, conta, pagamento, créditos, assinaturas, encerramento da corrida e responsabilidades estão definidos nos documentos oficiais.']]),
 make('politica-de-privacidade','Seus dados, com clareza.','A política da JETSHR LTDA explica o tratamento de dados no contexto do aplicativo e do serviço.',[
 ['Entenda o tratamento','A política aborda cadastro, autenticação, localização, pagamentos, suporte e comunicações. Consulte a versão integral para finalidades, bases legais e compartilhamentos.'],
 ['Seus direitos','Use os canais indicados no documento oficial para solicitações relacionadas a dados pessoais. Esta experiência não administra sua conta do aplicativo.']])
];
/** Links are local even when opened in another tab or copied from the menu. */
export function guideHref(url:string){const slug=url.replace(/^https:\/\/jetshr\.com\.br\//,'').replace(/\/$/,'');return GUIDES.some(g=>g.slug===slug)?`#guia/${slug}`:url;}
