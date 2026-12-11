/**
 * Dados oficiais da JET Brasil usados pela landing GOJET.
 * Toda informação mutável é centralizada aqui, com fonte (`sourceUrl`), data de conferência (`checkedAt`),
 * estado (`status`), locale e `featureId` — nada de preço, promo ou contato escrito direto no JSX.
 * Conferido em 11/12/2026 contra https://jetshr.com.br/ (HTTP 200 em todos os destinos listados).
 */
export type Status = 'verified' | 'needs_review' | 'blocked';
export interface Sourced { featureId: string; sourceUrl: string; checkedAt: string; status: Status; locale: 'pt-BR' }

export const CHECKED_AT = '2026-12-11';
export const SITE = 'https://jetshr.com.br';
const src = (featureId: string, path = '/', status: Status = 'verified'): Sourced => ({ featureId, sourceUrl: SITE + path, checkedAt: CHECKED_AT, status, locale: 'pt-BR' });

/** Marca, app e empresa: não confundir. */
export const IDENTITY = {
  ...src('empresa', '/sobre-jet/'),
  brand: 'JET', app: 'Go JET', company: 'JETSHR LTDA', cnpj: '54.012.434/0001-30', hq: 'Serra (ES)',
  firstCity: 'Itajaí (SC)', since: '2023-12', instagram: 'https://www.instagram.com/jet.azul/', linkedin: 'https://www.linkedin.com/company/jetazul/', global: 'https://jetshr.com/',
};

/** Download do app — páginas oficiais validadas (sem simular desbloqueio, mapa ou pagamento). */
export const APP = {
  ...src('app', '/app/'),
  page: SITE + '/app/',
  ios: 'https://apps.apple.com/br/app/id6747077366',
  android: 'https://play.google.com/store/apps/details?id=com.gojet.app',
  ratings: { ios: 4.88, android: 4.84, asOf: '2026-11', iosCount: 24594, androidCount: 36483, sourceUrl: SITE + '/avaliacoes/' },
};

export const SUPPORT = {
  ...src('ajuda', '/ajuda/'),
  help: SITE + '/ajuda/',
  email: 'brsupport@jetshr.com',
  whatsapp: '5511915416915',
  whatsappLabel: '+55 11 91541-6915',
  telegram: 'https://t.me/jetbr_apoio_bot',
  telegramLabel: '@jetbr_apoio_bot',
  phone: null, // a JET informa que não tem linha telefônica: suporte por escrito
};

/** Promoção expirável: renderizada só até `reviewBy`; depois a landing manda para a página oficial do cupom. */
export const PROMO = {
  ...src('cupom', '/cupom-jet/'),
  code: 'GOJET503S', percent: 50, rides: 3, capBRL: 20, days: 21, activations: 10000,
  reviewBy: '2026-12-31',
  page: SITE + '/cupom-jet/',
};
export const promoActive = (now = new Date()) => now <= new Date(PROMO.reviewBy + 'T23:59:59-03:00');

/** Preço: não existe tarifa nacional. Referência pública datada; o valor da cidade aparece no app. */
export const PRICE = { ...src('preco', '/precos/'), fromPerMinute: 0.49, asOf: '2026-11', page: SITE + '/precos/', plus: SITE + '/go-jet-plus/' };

/** Ficha do patinete no Brasil — não extrapolar para outros países. */
export const PRODUCT = { ...src('produto', '/patinete-eletrico/'), model: 'Segway-Ninebot KickScooter L60L', factoryKmh: 25, limitKmh: 20, maxKg: 100, page: SITE + '/patinete-eletrico/' };

export const NUMBERS = { ...src('cidades', '/cidades/'), cities: 53, states: 14, asOf: '2026-12-07', latest: { city: 'São Bernardo do Campo', uf: 'SP', date: '2026-12-06' } };

/** Outros serviços do app — só onde a JET confirma. */
export const EXTRAS = {
  bike: { ...src('outros', '/bicicleta-eletrica/'), cities: ['Maceió', 'Florianópolis', 'Campo Grande', 'Aracaju', 'Ilhéus', 'Vila Velha', 'Praia Grande', 'Guarapari'] },
  powerbank: { ...src('outros', '/carregador-portatil/') },
};

/** Grupos de cidades exibidos pela JET na home (07/12/2026). */
export const CITY_GROUPS = {
  ...src('cidades', '/'),
  popular: ['Uberlândia', 'Ubatuba', 'Praia Grande', 'Balneário Camboriú', 'Maceió', 'Osasco'],
  beach: ['Bertioga', 'Guarapari', 'Matinhos', 'Guarujá', 'Guaratuba'],
  recent: ['São Bernardo do Campo', 'Xangri-lá', 'Capão da Canoa', 'Tramandaí', 'Uberlândia', 'Osasco'],
};

/** Documentos e páginas oficiais (o resumo da landing nunca substitui o contrato). */
export const LINKS = {
  howItWorks: SITE + '/como-funciona/',
  rent: SITE + '/aluguel-de-patinete-eletrico/',
  cities: SITE + '/cidades/',
  city: (slug: string) => `${SITE}/cidades/${slug}/`,
  rules: SITE + '/regras-patinete-eletrico/',
  parking: SITE + '/onde-estacionar/',
  safety: SITE + '/seguranca/',
  insurance: SITE + '/seguro/',
  school: SITE + '/escola-de-direcao-segura/',
  tourists: SITE + '/guia-turistas/',
  terms: SITE + '/termos-de-uso/',
  privacy: SITE + '/politica-de-privacidade/',
  news: SITE + '/noticias/',
  about: SITE + '/sobre-jet/',
  jobs: SITE + '/trabalhe-conosco/',
  partners: SITE + '/parcerias/',
  contact: SITE + '/contato/',
  data: SITE + '/dados/',
  english: SITE + '/en/',
};

export const waLink = (text?: string) => `https://wa.me/${SUPPORT.whatsapp}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
