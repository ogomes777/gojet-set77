/**
 * Catálogo pt-BR — fonte de todas as chaves. Copy derivada do site oficial https://jetshr.com.br/ (conferido em 11/12/2026);
 * a copy da landing GOJET existente não pôde ser lida (destino protegido por login, ver handoff/BLOQUEIOS.md).
 * Placeholders: {n} cidades, {u} estados, {code}, {pct}, {rides}, {cap}, {days}, {acts}, {date}, {kmh}, {kg}, {price}.
 */
const pt = {
  meta: {
    title: 'GOJET — patinete elétrico JET pelo app Go JET',
    description: 'Experiência conceitual da SET77 Labs sobre o patinete elétrico compartilhado JET: como alugar pelo app Go JET, regras, preço no app e as cidades do Brasil.',
    skip: 'Pular para o conteúdo',
    home: 'GOJET — início',
    concept: 'Conceito SET77 Labs — não é o site oficial da JET. Informações conferidas em jetshr.com.br em {date}.',
  },
  header: {
    theme: 'Tema', themeLight: 'Tema claro', themeDark: 'Tema escuro', language: 'Idioma', more: 'Mais idiomas',
    menu: 'Menu', close: 'Fechar menu', nav: 'Capítulos', motionPrefs: 'Movimento', download: 'Baixar o app', support: 'Suporte JET no WhatsApp',
    modes: { cinematic: 'Cinema', lite: 'Leve', reduced: 'Reduzido', cinematicHint: 'Experiência completa com 3D', liteHint: 'Sem 3D, animações leves', reducedHint: 'Sem animações de rolagem', webglOff: 'WebGL indisponível neste aparelho' },
  },
  nav: { produto: 'O patinete', uso: 'Como usar', cidades: 'Cidades', preco: 'Preço e cupom', ajuda: 'Ajuda', contato: 'Contato' },
  hero: {
    c1a: 'Menos distância.', c1b: 'Mais cidade.',
    c2a: 'Cadastre-se, escaneie', c2b: 'e siga seu caminho.',
    c3a: '{n} cidades,', c3b: 'um só app.',
    film: 'Filme GOJET: patinetes JET azuis nas ruas, ciclovias e orlas do Brasil (vídeo sem som, em loop).',
  },
  about: {
    a1: 'O patinete azul', a2: 'já faz parte', a3: 'da cidade.',
    ap: 'Um só modelo no Brasil: Segway-Ninebot KickScooter L60L. Sai de fábrica com {factory} km/h e o sistema da JET limita a {kmh} km/h.',
    b1: 'Do app', b2: 'à próxima', b3: 'parada.',
    bp: 'Cadastro com o celular, QR code no guidão, dois impulsos e o botão “Go”. A corrida termina na zona E, com foto do patinete.',
  },
  routes: {
    t1: 'Presente em', t2: '{n} cidades', t3: 'de {u} estados.',
    p: 'Capitais, interior e litoral. Arraste o globo, busque sua cidade e abra o guia oficial.',
    globe: 'Globo interativo com as {n} cidades da JET no Brasil. Use a lista de cidades para navegar pelo teclado.',
    search: 'Buscar cidade', searchPh: 'Digite uma cidade', allUf: 'Todos os estados', results: '{a} de {n} cidades', none: 'Não encontramos essa cidade na lista da JET.',
    open: 'Abrir guia oficial de {city}', bike: 'Bicicleta elétrica também', capital: 'Capital',
    zoomIn: 'Aproximar', zoomOut: 'Afastar', reset: 'Ver o Brasil inteiro', toggle: 'Buscar cidades', hideList: 'Fechar busca',
    note: "Pontos: municípios (IBGE). Arcos ilustrativos, não trajetos de aluguel. {date}.",
    live: 'Disponibilidade em tempo real, zonas e preços só no app Go JET.',
  },
  product: {
    t1: 'Feito para', t2: 'a rua.',
    lede: 'Arraste para girar o patinete. Toque nos pontos para ver o que importa antes de sair.',
    model: 'Segway-Ninebot KickScooter L60L', spec1: 'km/h de fábrica', spec2: 'km/h no sistema JET', spec3: 'kg de condutor, no máximo',
    disclaimer: 'Modelo 3D é uma reconstrução visual, não o CAD do fabricante. Ficha conforme jetshr.com.br.',
    drag: 'Arraste para girar', fallback: 'Imagem do patinete JET azul',
    spots: {
      bar: { t: 'Guidão e QR code', d: 'Escaneie o QR code no guidão pelo app Go JET. Prenda o celular no suporte antes de sair.' },
      brake: { t: 'Freio na alavanca esquerda', d: 'Teste o acelerador e os freios antes de sair. Freie com a alavanca esquerda.' },
      speed: { t: 'Até {kmh} km/h', d: 'O sistema da JET limita a velocidade. Em algumas áreas, e para novos usuários em algumas cidades, o limite é menor.' },
      deck: { t: 'Uma pessoa por patinete', d: 'Base para um condutor de até {kg} kg. Andar em duas pessoas é proibido.' },
      stand: { t: 'Descanso', d: 'Levante com o pé antes de sair. Para estacionar, abaixe e empurre o patinete para trás até ficar firme.' },
      wheel: { t: 'Rodas', d: 'Dê dois impulsos com o pé e, perto de 3 km/h, aperte “Go” para ligar o motor.' },
    },
  },
  howto: {
    t1: 'Como alugar', t2: 'em 4 passos.',
    lede: 'Os dois primeiros você resolve em casa, longe do patinete.',
    steps: [
      { t: 'Baixe o Go JET', d: 'Cadastre-se com o número de celular. A conta fica pronta em menos de um minuto.' },
      { t: 'Forma de pagamento', d: 'Cartão, Pix, Apple Pay, Google Pay ou saldo da carteira.' },
      { t: 'Escaneie e dê impulso', d: 'QR code no guidão. Dois impulsos com o pé e, perto de 3 km/h, o botão “Go”.' },
      { t: 'Zona E e foto', d: 'Estacione na zona E, finalize no app e fotografe o patinete.' },
    ],
    video: {
      t: 'Regras de uso, no vídeo da JET',
      play: 'Assistir com som', pause: 'Pausar', resume: 'Continuar', mute: 'Sem som', unmute: 'Com som', full: 'Tela cheia', seek: 'Posição do vídeo',
      duration: '2 min', label: 'Vídeo: como funcionam as regras de uso JET', note: 'Vídeo fornecido pelo responsável do projeto. Começa só quando você toca em reproduzir.',
      transcript: 'Ler o passo a passo', transcriptClose: 'Ocultar o passo a passo',
      transcriptNote: 'Alternativa em texto: passo a passo oficial publicado em jetshr.com.br. A transcrição literal da fala ainda não foi revisada.',
    },
    ten: [
      'Baixe o Go JET e entre com o celular. Código por SMS. Na “Carteira”, adicione um cartão ou recarregue com Pix.',
      'Antes de tudo, as regras: só maiores de 18 anos. Um patinete, uma pessoa. Bebeu? Não ande.',
      'Encontre um patinete no mapa. No “Filtro”, ligue “Estacionamentos” para ver onde estacionar.',
      'Toque em “Escanear código”, escaneie o QR code no guidão e confira o número do patinete.',
      'Prenda o celular no suporte do guidão. Tem capacete? Coloque e afivele.',
      'Levante o descanso com o pé. Antes de sair, teste o acelerador e os freios.',
      'Dê dois impulsos e, perto de 3 km/h, aperte “Go”. Freie com a alavanca esquerda.',
      'Na faixa, desça do patinete e atravesse levando-o ao seu lado.',
      'Estacione na zona E do mapa: abaixe o descanso e empurre o patinete para trás até ficar firme.',
      'Tire a foto do patinete estacionado: o app pede a foto para encerrar a corrida.',
    ],
    more: 'Guia completo de aluguel',
  },
  rules: {
    t1: 'Primeira', t2: 'corrida.', kicker: 'Seis coisas para guardar na cabeça.', guidesTitle: 'Antes de sair.', guides: { rules: 'Tudo o que vale na rua, com detalhes.', parking: 'Zona E, foto e como deixar o patinete firme.', safety: 'Frenagem, equipamentos e convivência no trânsito.', insurance: 'Como funciona a cobertura durante a corrida.', school: 'Aprenda a pilotar com calma e segurança.' }, hintPointer: 'Mova o cursor: ele vira o rosto.', hintTouch: 'Arraste para os lados: ele vira o rosto.',
    rows: [
      { k: 'Idade', v: '18 anos ou mais', d: 'Menores não podem andar nem com autorização dos pais.' },
      { k: 'CNH', v: 'Não é preciso', d: 'A Resolução CONTRAN nº 996/2023 dispensa habilitação, registro e placa.' },
      { k: 'Velocidade', v: 'Até {kmh} km/h', d: 'Limite do sistema; menor em algumas áreas.' },
      { k: 'Pessoas', v: 'Uma por patinete', d: 'Uma conta aluga até 5 patinetes, mas cada um é de uma pessoa.' },
      { k: 'Álcool', v: 'Bebeu? Não ande.', d: 'As regras da JET proíbem andar depois de beber.' },
      { k: 'Fim da corrida', v: 'Só na zona E, com foto', d: 'Fora da zona E o tempo segue contando.' },
    ],
    helmet: 'Recomendamos o capacete, mas a norma federal não obriga. Onde andar, calçada ou ciclovia, depende da cidade.',
    links: { rules: 'Regras do patinete elétrico', parking: 'Onde estacionar', safety: 'Segurança', insurance: 'Seguro', school: 'Escola de Direção Segura' },
  },
  price: {
    t1: 'Preço', t2: 'no app.',
    from: 'A partir de {price} por minuto',
    fromNote: 'Referência de {date}, mais a taxa de desbloqueio quando houver.',
    p: 'Não existe preço único: o valor muda com a cidade e com a categoria do usuário. Toque em qualquer patinete no mapa do app para ver o valor antes de escanear.',
    packages: 'Pacote de minutos: pelos termos do Go JET, a corrida não termina quando o pacote acaba.',
    plus: 'Assinatura Go JET Plus', page: 'Como a JET cobra a corrida',
  },
  promo: {
    badge: '{pct}% OFF para novos usuários',
    t: 'Cupom de boas-vindas',
    terms: 'Use o código {code} no app Go JET e ganhe {pct}% de desconto em até {rides} viagens, com limite total de R$ {cap} de desconto. Depois de ativar, você tem {days} dias. Promoção limitada a {acts} ativações.',
    how: 'No app, cole o código no Menu, em “Códigos promocionais”.',
    copy: 'Copiar código', copied: 'Código copiado — cole no app', copyFail: 'Não foi possível copiar. Selecione o código e copie manualmente.',
    checked: 'Condições conferidas em {date}. Confira a vigência no app.', ended: 'Promoções mudam. Veja o cupom vigente na página oficial.', page: 'Página oficial do cupom',
  },
  help: {
    t1: 'Como podemos', t2: 'ajudar?',
    lede: 'A JET não tem linha telefônica: o suporte atende por escrito.',
    channels: { app: 'Chat no app Go JET', whatsapp: 'WhatsApp', email: 'E-mail', telegram: 'Telegram', center: 'Central de ajuda' },
    faq: [
      { q: 'JET e Go JET são a mesma coisa?', a: 'Sim. JET é a marca do patinete elétrico, Go JET é o app em que você aluga e a JETSHR LTDA é a empresa responsável, com sede em Serra (ES).' },
      { q: 'Preciso de CNH?', a: 'Não. O serviço é só para maiores de 18 anos; menores não podem usar nem com autorização dos pais.' },
      { q: 'Quanto custa?', a: 'O preço muda por cidade e categoria de usuário e aparece no app antes de você escanear o QR code.' },
      { q: 'Onde termino a corrida?', a: 'Só numa zona E, marcada no mapa do app. Desligar o patinete não finaliza a corrida; o app pede a foto do patinete estacionado.' },
      { q: 'Fui cobrado errado. E agora?', a: 'Pelos termos do Go JET, o pedido é analisado em até 2 dias úteis. Se a cobrança for indevida, a devolução sai em até 72 horas depois da resposta.' },
      { q: 'A JET tem bicicleta elétrica?', a: 'Sim, em 8 cidades: Maceió, Florianópolis, Campo Grande, Aracaju, Ilhéus, Vila Velha, Praia Grande e Guarapari. O app também aluga power bank.' },
    ],
    company: 'JET é a marca; Go JET é o app; JETSHR LTDA (CNPJ {cnpj}) é a empresa responsável, com sede em Serra (ES). A primeira cidade foi Itajaí (SC), em dezembro de 2023.',
  },
  parks: {
    t1: 'Estacione', t2: 'na sua cidade.',
    lede: 'Cada patinete termina a corrida numa zona E. Escolha uma lista e abra o guia oficial da cidade.',
    cards: {
      popular: { kind: 'Mais procuradas', line: 'As cidades mais buscadas no site da JET.' },
      beach: { kind: 'Cidades de praia', line: 'Orla, calçadão e ciclovia à beira-mar.' },
      recent: { kind: 'Mais recentes', line: 'Mais recente: São Bernardo do Campo (SP), em {date}.' },
    },
    cta: 'Ver todas as cidades',
  },
  contact: {
    t1: 'Seu próximo caminho,', t2: 'de JET.',
    lede: 'Encontre um patinete e confira a área de uso no app.',
    ios: 'App Store', android: 'Google Play', app: 'Baixar o Go JET', whatsapp: 'WhatsApp do suporte', email: 'brsupport@jetshr.com', telegram: 'Telegram',
    ratings: 'Nota {ios} na App Store e {android} no Google Play ({date}).',
  },
  footer: {
    tagline: 'Menos distância. Mais cidade.',
    text: 'Patinetes elétricos compartilhados, pelo app Go JET.',
    docs: 'Documentos', service: 'Serviço', company: 'Empresa',
    terms: 'Termos e condições', privacy: 'Política de privacidade', insurance: 'Seguro', news: 'Notícias', about: 'Sobre a JET', jobs: 'Trabalhe conosco', partners: 'Parcerias', contact: 'Contato', data: 'JET em números', official: 'Site oficial jetshr.com.br',
    rights: '© 2026 JET · JETSHR LTDA · CNPJ {cnpj}. Marcas JET e Go JET pertencem aos seus titulares.',
    credits: 'Conceito e experiência: SET77 Labs. Mapa: Natural Earth (domínio público) via world-atlas. Coordenadas: IBGE. Tipografia: Manrope, Bodoni Moda e Archivo (SIL OFL).',
  },
};

type Widen<T> = T extends string ? string : T extends readonly (infer U)[] ? Widen<U>[] : { [K in keyof T]: Widen<T[K]> };
export type Messages = Widen<typeof pt>;
const messages: Messages = pt;
export default messages;
