// Cena animada do bilhete. Regra de segredo: a cena nasce SÓ do texto que a pessoa já lê.
// Este arquivo nunca recebe o estado da partida. Assim o bilhete falso do Louco gera a mesma cena de um verdadeiro.
import { marca } from './arte.js';

// ---------- 1. texto -> descrição ----------
// Primeira linha que casar vence. a, b = nomes; n = quantidade; x, y = nomes de papel.
const LEITURAS = [
  [/^Você foi atacar (?<a>.+) e caiu numa armadilha/, 'cai'],
  [/^Você foi até a casa de (?<a>.+) e caiu numa armadilha/, 'cai'],
  [/^Você atacou (?<a>.+), mas a pessoa escapou\.$/, 'escapou'],
  [/^Você atacou (?<a>.+)\.$/, 'ataque'],
  [/^A Polícia trancou você/, 'preso'],
  [/^Você não usou (seu poder|colete)\.$|^Seu poder já acabou|^A noite passou sem novidade/, 'parado'],
  [/^A primeira noite é calma/, 'calma'],
  [/^Você cuidou de (?<a>.+), mas não adiantou\.$/, 'perdeu'],
  [/^Você cuidou de (?<a>.+)\. A noite foi tranquila\.$/, 'cuidou'],
  [/^Atacaram (?<a>.+)\. Você salvou a pessoa\.$/, 'salvou'],
  [/^Você trancou (?<a>.+) em casa\.$/, 'trancou'],
  [/^Você dedurou (?<a>.+)\.$/, 'dedurou'],
  [/^Você espalhou fofoca sobre (?<a>.+)\.$/, 'fofoca'],
  [/^Você apagou o rastro de (?<a>.+)\.$/, 'limpou'],
  [/^(?<a>.+) não morreu\. Nada para limpar\.$/, 'nadaLimpar'],
  [/^Se (?<a>.+) sair hoje, vai parecer Impostor\.$/, 'culpou'],
  [/^Você vestiu o colete\. Ele parou um ataque\./, 'coleteSalvou'],
  [/^Você vestiu o colete\./, 'colete'],
  [/^Você detonou tudo\.$/, 'explodiu'],
  [/^Dinamite plantada na casa de (?<a>.+)\. Total: (?<n>\d+)\.$/, 'dinamite'],
  [/^A vela está na casa de (?<a>.+)\.$/, 'vela'],
  [/^Você segurou o raio\.$/, 'segurou'],
  [/^O raio acertou (?<a>.+)\. Acertos: /, 'raio'],
  [/^Você roubou a vida de (?<a>.+)\. Agora você é /, 'roubou'],
  [/^Ninguém visitou (?<a>.+)\.$/, 'visitas', 0],
  [/^Uma pessoa visitou (?<a>.+)\.$/, 'visitas', 1],
  [/^(?<n>\d+) pessoas visitaram (?<a>.+)\.$/, 'visitas'],
  [/^Sua armadilha na casa de (?<a>.+) ficou vazia\.$/, 'armadilha', 0],
  [/^Sua armadilha na casa de (?<a>.+) pegou alguém\.$/, 'armadilha', 1],
  [/^Sua armadilha na casa de (?<a>.+) pegou (?<n>\d+) pessoas\.$/, 'armadilha'],
  [/^(?<a>.+) não saiu de casa\.$/, 'ficou'],
  [/^(?<a>.+) foi até a casa de (?<b>.+)\.$/, 'andou'],
  [/^(?<a>.+) é (?<x>.+) ou (?<y>.+)\.$/, 'papeis'],
];
export function lerCena(texto, nomes) {
  for (const [re, tipo, fixo] of LEITURAS) {
    const m = texto.match(re); if (!m) continue;
    const g = m.groups || {}, a = g.a === undefined ? null : nomes.indexOf(g.a), b = g.b === undefined ? null : nomes.indexOf(g.b);
    if (a === -1 || b === -1) continue; // nome esquisito: melhor cena genérica que cena errada
    return { tipo, a, b, n: fixo ?? (g.n ? +g.n : null), x: g.x ?? null, y: g.y ?? null };
  }
  return { tipo: 'carta', a: null, b: null, n: null, x: null, y: null };
}

// ---------- 2. peças (palco de 320 x 170, chão em 146) ----------
const CHAO = 146;
// g de fora posiciona, g de dentro anima: assim o CSS não apaga a posição. d = atraso em segundos.
const poe = (x, y, d, miolo) => `<g transform="translate(${x} ${y})">${d ? `<g class="${d[0]}" style="--d:${d[1]}s${d[2] ? `;${d[2]}` : ''}">${miolo}</g>` : miolo}</g>`;
const LUGARES = {
  cordel: '<path d="M-44 0V-52L0-88L44-52V0Z" fill="var(--linha)"/><path d="M-54-48L0-92L54-48" fill="none" stroke="var(--fraco)" stroke-width="8" stroke-linejoin="round"/><path d="M-12 0V-34H12V0Z" fill="var(--k)"/><path d="M-34-44H-20V-30H-34ZM20-44H34V-30H20Z" fill="var(--acento)"/>',
  boteco: '<path d="M-6 0V-46H6V0ZM-26 0Q0-14 26 0Z" fill="var(--fraco)"/><path d="M-52-54H52V-42Q39-30 26-42Q13-30 0-42Q-13-30-26-42Q-39-30-52-42Z" fill="var(--linha)"/><path d="M-52-58H52V-50H-52Z" fill="var(--fraco)"/><path d="M-14-88H10L7-58H-11Z" fill="var(--acento)"/><path d="M-17-86Q-14-98-3-94Q8-100 13-86Z" fill="var(--ink)"/>',
  dossie: '<path d="M-34 0V-92H34V0Z" fill="var(--fraco)"/><path d="M-27 0V-85H27V0Z" fill="var(--linha)"/><path d="M-19-77H19V-47H-19Z" fill="var(--acento)"/><path d="M-10-62H10" stroke="var(--k)" stroke-width="4"/><circle cx="18" cy="-32" r="4" fill="var(--ink)"/>',
  estacao: '<path d="M-50 0V-44Q-50-90 0-90T50-44V0Z" fill="var(--linha)"/><path d="M-50-20H50V-10H-50Z" fill="var(--fraco)"/><circle cy="-54" r="21" fill="var(--k)"/><circle cy="-54" r="15" fill="var(--acento)"/><path d="M0-90V-104" stroke="var(--fraco)" stroke-width="4"/><circle cy="-106" r="5" fill="var(--acento)"/>',
};
const PEDRA = { // desenhadas em volta do 0,0
  faca: '<path d="M-6-4L38-10Q48-6 42 4L-6 6Z" fill="var(--ink)"/><path d="M-30-6H-4V8H-30Q-36 1-30-6Z" fill="var(--acento)"/><path d="M-6-9V11" stroke="var(--fraco)" stroke-width="5" stroke-linecap="round"/>',
  escudo: '<path d="M0-40Q18-28 36-28Q38 20 0 40Q-38 20-36-28Q-18-28 0-40Z" fill="none" stroke="var(--acento)" stroke-width="6" stroke-linejoin="round"/>',
  cruz: '<circle r="13" fill="var(--ink)"/><path d="M0-8V8M-8 0H8" stroke="var(--k)" stroke-width="5"/>',
  cadeado: '<path d="M-11-4V-14A11 11 0 0 1 11-14V-4" fill="none" stroke="var(--fraco)" stroke-width="6"/><path d="M-19-4H19V24H-19Z" fill="var(--acento)"/><circle cy="7" r="4" fill="var(--k)"/><path d="M0 8V16" stroke="var(--k)" stroke-width="4"/>',
  lua: '<path d="M6-20A20 20 0 1 0 20 8A17 17 0 0 1 6-20Z" fill="var(--ink)"/>',
  estrelas: '<path d="M0-6L2-2L6 0L2 2L0 6L-2 2L-6 0L-2-2Z" fill="var(--ink)"/><path d="M60 18l2 3 3 2-3 2-2 3-2-3-3-2 3-2ZM-70 26l2 3 3 2-3 2-2 3-2-3-3-2 3-2Z" fill="var(--fraco)"/>',
  megafone: '<path d="M-22-7H-6L22-20V20L-6 7H-22Z" fill="var(--acento)"/><path d="M-14 7L-10 22H-2L-6 7Z" fill="var(--fraco)"/>',
  onda: '<path d="M0-16Q12 0 0 16M12-24Q30 0 12 24" fill="none" stroke="var(--ink)" stroke-width="5" stroke-linecap="round"/>',
  balao: '<path d="M-26-18H26V12H-4L-14 24L-14 12H-26Z" fill="var(--ink)"/><path d="M-15-3h.1M0-3h.1M15-3h.1" stroke="var(--k)" stroke-width="8" stroke-linecap="round"/>',
  vassoura: '<path d="M0-60V8" stroke="var(--fraco)" stroke-width="6" stroke-linecap="round"/><path d="M-12 6H12L20 34H-20Z" fill="var(--acento)"/><path d="M-8 16L-11 34M0 14V34M8 16L11 34" stroke="var(--k)" stroke-width="3"/>',
  mascara: '<path d="M-26-14Q0-24 26-14Q28 16 0 26Q-28 16-26-14Z" fill="var(--ink)"/><path d="M-17-3Q-10-10-4-1Q-11 4-17-3ZM17-3Q10-10 4-1Q11 4 17-3Z" fill="var(--k)"/><path d="M-10 13Q0 6 10 13" fill="none" stroke="var(--k)" stroke-width="4" stroke-linecap="round"/>',
  colete: '<path d="M-22-26L-11-30L0-8L11-30L22-26Q15-10 28 0V26H-28V0Q-15-10-22-26Z" fill="var(--fraco)" stroke="var(--k)" stroke-width="3" stroke-linejoin="round"/><path d="M0-8V26" stroke="var(--k)" stroke-width="3"/><path d="M-20 8H-8V17H-20ZM8 8H20V17H8Z" fill="var(--k)"/>',
  dinamite: '<path d="M-20-10H-8V22H-20ZM-6-10H6V22H-6ZM8-10H20V22H8Z" fill="var(--acento)"/><path d="M-22 3H22V10H-22Z" fill="var(--k)"/><path d="M0-10Q2-26 16-24" fill="none" stroke="var(--fraco)" stroke-width="4"/>',
  faisca: '<path d="M0-10L3-3L10 0L3 3L0 10L-3 3L-10 0L-3-3Z" fill="var(--ink)"/>',
  estouro: '<path d="M0-58L13-27L42-42L31-12L62 0L31 12L42 42L13 27L0 58L-13 27L-42 42L-31 12L-62 0L-31-12L-42-42L-13-27Z" fill="var(--acento)"/><path d="M0-28L7-11L24-18L15 0L24 18L7 11L0 28L-7 11L-24 18L-15 0L-24-18L-7-11Z" fill="var(--ink)"/>',
  vela: '<path d="M-9-8H9V26H-9Z" fill="var(--ink)"/><path d="M-20 24H20V31H-20Z" fill="var(--fraco)"/>',
  chama: '<path d="M0-18Q12-2 0 6Q-12-2 0-18Z" fill="var(--acento)"/>',
  raio: '<path d="M10-62L-20 6H0L-10 54L24-14H4L20-62Z" fill="var(--acento)"/>',
  nuvem: '<path d="M-44 16Q-58-8-32-12Q-24-34 0-26Q24-38 32-12Q56-10 44 16Z" fill="var(--fraco)"/>',
  lupa: '<circle r="22" fill="none" stroke="var(--acento)" stroke-width="7"/><path d="M16 16L36 36" stroke="var(--acento)" stroke-width="9" stroke-linecap="round"/>',
  sombra: '<path d="M-21 24Q-23-26 0-28T21 24Z" fill="var(--fraco)"/><path d="M-10-5Q0-20 10-5Q8 8 0 8T-10-5Z" fill="var(--k)"/>',
  pe: '<path d="M-8-5Q0-9 5-4T0 4T-8 3Z" fill="var(--ink)"/>',
  corte: '<path d="M-26-26L26 26" stroke="var(--ink)" stroke-width="6" stroke-linecap="round"/>',
  poeira: '<path d="M-22 4a7 7 0 1 0 .1 0M-4-4a9 9 0 1 0 .1 0M16 5a6 6 0 1 0 .1 0" fill="var(--fraco)"/>',
  envelope: '<path d="M-44-26H44V30H-44Z" fill="var(--ink)"/><path d="M-44-26L0 8L44-26" fill="none" stroke="var(--k)" stroke-width="4"/>',
  dentesE: '<path d="M0 0H-30Q-30-26-14-28L-16-18L-6-24L-8-13L0-16Z" fill="var(--acento)" stroke="var(--k)" stroke-width="3"/>',
  dentesD: '<path d="M0 0H30Q30-26 14-28L16-18L6-24L8-13L0-16Z" fill="var(--acento)" stroke="var(--k)" stroke-width="3"/>',
};
// armadilha aberta que fecha no tempo d, ou fica aberta (d = null)
const armadilha = (x, d) => poe(x, CHAO, null, `<g transform="scale(.78)"><g class="${d === null ? 'denteAberto' : 'dente'}" style="--d:${d ?? 0}s;--g:42deg">${PEDRA.dentesE}</g><g class="${d === null ? 'denteAberto' : 'dente'}" style="--d:${d ?? 0}s;--g:-42deg">${PEDRA.dentesD}</g><path d="M-32 0H32" stroke="var(--fraco)" stroke-width="6" stroke-linecap="round"/></g>`);

// Névoa em toda cena, sempre 2,4 s: quem está do lado vê o mesmo tempo de movimento em qualquer bilhete
const NEVOA = poe(0, CHAO - 4, ['nevoa', 0], '<path d="M-60 10Q-40-8-10 2Q20-12 50 0Q80-10 100 10ZM170 12Q190-4 220 4Q250-10 290 12Z" fill="var(--linha)" opacity=".7"/>');

// ---------- 3. cenas ----------
// eu = índice de quem lê; cores = cor de papel de cada pessoa; tema = chave do tema
export function cena(c, { eu, cores, tema }) {
  const R = 25, casa = (x) => poe(x, CHAO, null, LUGARES[tema] || LUGARES.cordel);
  const ficha = (i) => `<circle r="${R}" fill="${cores[i]}"/><g transform="translate(-19 -19) scale(.38)" style="--c:${cores[i]}">${marca(i)}</g>`;
  const pessoa = (i, x, anim) => poe(x, CHAO - R, anim, ficha(i));
  const p = (nome, x, y, ...anim) => poe(x, y, anim.length ? anim : null, PEDRA[nome]);
  const rep = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
  const placa = (t, x, d) => poe(x, 60, ['surge', d], `<path d="M-62-19H62V19H-62Z" fill="var(--chao)" stroke="var(--linha)" stroke-width="3"/><text y="6" text-anchor="middle" font-size="17" font-weight="700" fill="var(--ink)">${t}</text>`);
  const a = c.a, n = c.n ?? 0, vao = (max) => Math.min(max, 140 / Math.max(1, n - 1)); // sombras se apertam, mas a conta é sempre a do texto
  const CENAS = {
    ataque: () => casa(236) + pessoa(a, 176, ['tomba', 1.1]) + pessoa(eu, 60, ['chega', 0, '--x:-70px']) + p('faca', 112, 116, 'golpe', 0.6) + p('corte', 176, 121, 'risca', 1.05),
    escapou: () => casa(236) + pessoa(a, 170, ['foge', 0.9, '--x:118px']) + pessoa(eu, 60, ['chega', 0, '--x:-70px']) + p('faca', 112, 116, 'golpe', 0.6) + p('poeira', 170, 134, 'surge', 1.2),
    cai: () => casa(248) + pessoa(a, 248) + pessoa(eu, 146, ['tropeca', 0, '--x:-130px']) + armadilha(146, 1),
    preso: () => casa(160) + pessoa(eu, 160, ['treme', 1.4]) + p('cadeado', 160, 56, 'cai', 0.6),
    trancou: () => casa(196) + pessoa(a, 196, ['treme', 1.4]) + pessoa(eu, 84, ['chega', 0, '--x:-90px']) + p('cadeado', 196, 62, 'cai', 0.6),
    parado: () => p('lua', 60, 48, 'surge', 0) + casa(230) + pessoa(eu, 140),
    calma: () => p('lua', 70, 50, 'surge', 0) + p('estrelas', 180, 26, 'surge', 0.4) + casa(210) + pessoa(eu, 130),
    cuidou: () => p('lua', 40, 42, 'surge', 0) + casa(236) + pessoa(a, 160) + pessoa(eu, 84, ['chega', 0, '--x:-100px']) + p('escudo', 160, 119, 'surge', 0.8) + p('cruz', 186, 90, 'surge', 1.2),
    salvou: () => casa(256) + pessoa(a, 180) + p('escudo', 180, 119, 'surge', 0.3) + p('faca', 96, 116, 'rebate', 0.8) + p('faisca', 142, 110, 'surge', 1.15) + p('cruz', 206, 90, 'surge', 1.5),
    perdeu: () => casa(250) + pessoa(a, 170, ['tomba', 1.2]) + pessoa(eu, 80, ['chega', 0, '--x:-100px']) + p('escudo', 170, 119, 'some', 1),
    visitas: () => casa(244) + pessoa(a, 244) + (n ? rep(n, (i) => p('sombra', 176 - i * vao(44), CHAO - 24, 'chega', 0.3 + i * Math.min(0.35, 1.2 / n), '--x:-190px')) : p('lua', 60, 46, 'surge', 0) + p('estrelas', 130, 60, 'surge', 0.5)),
    papeis: () => pessoa(a, 160) + p('lupa', 164, 116, 'procura', 0) + placa(c.x, 88, 1) + placa(c.y, 232, 1.35),
    ficou: () => casa(190) + pessoa(a, 190) + p('lua', 60, 46, 'surge', 0) + p('estrelas', 100, 60, 'surge', 0.5),
    andou: () => casa(256) + pessoa(c.b, 256) + rep(5, (i) => p('pe', 96 + i * 26, CHAO - 6 - (i % 2) * 9, 'surge', 0.3 + i * 0.25)) + pessoa(a, 52),
    armadilha: () => casa(256) + pessoa(a, 256) + (n ? rep(n, (i) => p('sombra', 170 - i * vao(46), CHAO - 24, 'tropeca', i * Math.min(0.15, 0.6 / n), '--x:-190px')) + armadilha(170, 1) : armadilha(160, null) + p('lua', 50, 46, 'surge', 0)),
    dedurou: () => pessoa(eu, 60) + p('megafone', 114, 104, 'surge', 0.3) + p('onda', 146, 104, 'surge', 0.8) + pessoa(a, 240, ['treme', 1.2]),
    fofoca: () => pessoa(a, 160) + p('balao', 74, 90, 'surge', 0.3) + p('balao', 160, 50, 'surge', 0.8) + p('balao', 250, 86, 'surge', 1.3),
    limpou: () => casa(250) + pessoa(a, 160, ['some', 1]) + p('vassoura', 160, 110, 'varre', 0.3) + p('poeira', 110, 132, 'surge', 1.3),
    nadaLimpar: () => casa(250) + pessoa(a, 180) + p('vassoura', 90, 110, 'surge', 0.4),
    culpou: () => casa(250) + pessoa(a, 160) + p('mascara', 160, 120, 'cai', 0.7),
    colete: () => p('lua', 60, 46, 'surge', 0) + casa(240) + pessoa(eu, 160) + p('colete', 160, 128, 'cai', 0.6),
    coleteSalvou: () => casa(250) + pessoa(eu, 180) + p('colete', 180, 128, 'cai', 0.2) + p('faca', 96, 122, 'rebate', 1) + p('faisca', 146, 116, 'surge', 1.35),
    dinamite: () => casa(210) + pessoa(a, 210) + pessoa(eu, 60, ['chega', 0, '--x:-90px']) + p('dinamite', 134, 124, 'cai', 0.7) + p('faisca', 150, 100, 'pisca', 1.2),
    explodiu: () => pessoa(eu, 52) + casa(210) + poe(210, 100, ['surge', 0.9], `<g transform="scale(.65)">${PEDRA.estouro}</g>`) + p('dinamite', 108, 124, 'some', 0.7),
    vela: () => casa(220) + pessoa(a, 220) + p('vela', 124, 115, 'surge', 0.2) + p('chama', 124, 100, 'pisca', 0.8),
    segurou: () => pessoa(eu, 160) + p('nuvem', 160, 44, 'surge', 0) + p('raio', 160, 84, 'some', 0.8),
    raio: () => casa(250) + pessoa(a, 160, ['tomba', 1.1]) + p('nuvem', 160, 30, 'surge', 0) + p('raio', 162, 84, 'cai', 0.8),
    roubou: () => casa(236) + pessoa(a, 160, ['some', 0.9]) + pessoa(eu, 160, ['chega', 0.5, '--x:-140px']) + p('mascara', 160, 122, 'cai', 1.4),
    carta: () => p('envelope', 160, 92, 'cai', 0.1),
  };
  return `<svg class="cena" viewBox="0 0 320 170" aria-hidden="true"><path d="M0 0H320V170H0Z" fill="var(--k)"/><path d="M0 ${CHAO}H320V170H0Z" fill="var(--chao)"/><path d="M0 ${CHAO}H320" stroke="var(--linha)" stroke-width="3"/>${CENAS[c.tipo]()}${NEVOA}</svg>`;
}

// ---------- 4. manhã, na mesa: o carimbo de quem saiu ou foi dedurado ----------
const CAUSAS = {
  ataque: [['corte', 50, 50, 'risca', 0.5]],
  'explosão': [['estouro', 50, 50, 'estoura', 0.4]],
  raio: [['raio', 50, 46, 'cai', 0.4]],
  'maldição': [['vela', 50, 56, 'surge', 0.2], ['chama', 50, 40, 'some', 0.9]],
  dedo: [['megafone', 30, 72, 'surge', 0.4], ['onda', 58, 72, 'surge', 0.8]],
};
export const cenaManha = (causa, id, ordem) => `<svg class="cena mini" viewBox="0 0 100 100" aria-hidden="true" style="--c:var(--p)"><g class="${causa === 'dedo' ? 'treme' : 'tomba'}" style="--d:${0.6 + ordem * 0.5}s">${marca(id)}</g>${(CAUSAS[causa] || []).map(([q, x, y, an, d]) => poe(x, y, [an, d + ordem * 0.5], PEDRA[q])).join('')}</svg>`;
