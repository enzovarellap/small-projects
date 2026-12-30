// Motor puro: recebe estado + evento, devolve estado novo. Não conhece tela, relógio nem armazenamento.
import { PAPEIS, PALAVRAS, ids, sugestao } from './dados.js';
import { grafoDe } from './grafo.js';
import { resolverNoite, exibicao } from './noite.js';

// Sorteio com semente (mulberry32): mesma semente + mesmas jogadas = mesma partida. Bom para teste e para achar bug.
function sorteio(s) {
  const num = () => {
    s.semente = (s.semente + 0x6d2b79f5) | 0;
    let t = Math.imul(s.semente ^ (s.semente >>> 15), 1 | s.semente);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const r = {
    num,
    chance: (p) => num() < p,
    escolher: (a) => a[Math.floor(num() * a.length)],
    embaralhar: (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(num() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
  };
  return r;
}

export const LIMITES = { noite: [4, 12], palavra: [3, 12], desenho: [3, 12] };
export const cfgPadrao = (modo, n) => modo === 'noite'
  ? { ...sugestao(n), louco: 'sempre', noiteCalma: true, voto: 'secreto', minutos: 3, papeis: Object.keys(PAPEIS) }
  : { impostores: n >= 7 ? 2 : 1, louco: n >= 5 ? 'sempre' : 'nunca', minutos: 2, voltas: 2, voto: 'aberto', categoria: modo === 'desenho' ? 'Desenháveis' : 'Todas' };

export function problemaCfg(modo, n, cfg) {
  const [min, max] = LIMITES[modo];
  if (n < min) return `Faltam ${min - n} ${min - n === 1 ? 'pessoa' : 'pessoas'} para jogar.`;
  if (n > max) return `O máximo é ${max} pessoas.`;
  if (cfg.impostores * 2 >= n) return 'Tem Impostor demais para essa mesa.';
  if (modo === 'noite') {
    if (cfg.impostores + cfg.neutros + 2 > n) return 'Precisa de pelo menos 2 Inocentes.';
    if (!ids('inocente').some((x) => cfg.papeis.includes(x))) return 'Deixe pelo menos 1 papel Inocente ligado.';
    if (cfg.neutros > ids('neutro').filter((x) => cfg.papeis.includes(x)).length) return 'Faltam papéis Neutros ligados.';
  }
  return null;
}

// Memória do sorteio: quem foi Impostor ou Louco há pouco tem menos chance, mas nunca zero.
// Se fosse zero, a mesa saberia que a pessoa é inocente. Só a última partida conta, por nome: com 2, quem ficou de fora das duas virava suspeito certo.
const PESOS = [0.35];
const chaveNome = (nome) => nome.trim().toLowerCase();
function sortearEspeciais(s, rng, quantos) {
  const resto = s.jogadores.map((p) => {
    const i = s.recentes.findIndex((r) => r.includes(chaveNome(p.nome)));
    return { id: p.id, peso: i < 0 ? 1 : PESOS[i] };
  });
  const saiu = [];
  while (saiu.length < quantos) {
    let t = rng.num() * resto.reduce((a, x) => a + x.peso, 0), i = 0;
    while (i < resto.length - 1 && (t -= resto[i].peso) >= 0) i++;
    saiu.push(resto.splice(i, 1)[0].id);
  }
  return rng.embaralhar(saiu); // ordem livre: ser Impostor ou Louco não depende de quem saiu primeiro
}
const lembrar = (s) => { s.recentes = [s.jogadores.filter((p) => p.time === 'impostor' || p.louco).map((p) => chaveNome(p.nome)), ...s.recentes].slice(0, PESOS.length); };

export function criar(modo, nomes, cfg = {}, semente = 1, recentes = []) {
  const n = nomes.length;
  cfg = { ...cfgPadrao(modo, n), ...cfg };
  const erro = problemaCfg(modo, n, cfg);
  if (erro) throw new Error(erro);
  const s = {
    v: 1, modo, no: grafoDe(modo).inicio, semente: semente | 0, cfg, vez: 0, recentes: recentes.slice(0, PESOS.length),
    jogadores: nomes.map((nome, id) => ({ id, nome, vivo: true, pontos: 0 })),
  };
  const rng = sorteio(s);
  if (modo === 'noite') distribuirPapeis(s, rng); else distribuirPalavra(s, rng);
  return s;
}

function distribuirPapeis(s, rng) {
  const { cfg } = s, n = s.jogadores.length, on = (x) => cfg.papeis.includes(x);
  const inoc = ids('inocente').filter(on);
  const so = ids('impostor').filter(on), poolImp = [...so, ...so, ...inoc.filter((x) => PAPEIS[x].variante)];
  const mao = [];
  const usados = new Set();
  for (let i = 0; i < cfg.impostores; i++) {
    const livres = poolImp.filter((x) => !usados.has(x));
    const papel = rng.escolher(livres.length ? livres : poolImp.length ? poolImp : ['faxineiro']);
    usados.add(papel); mao.push({ papel, time: 'impostor' });
  }
  for (const papel of rng.embaralhar(ids('neutro').filter(on)).slice(0, cfg.neutros)) mao.push({ papel, time: 'neutro' });
  const temLouco = cfg.louco === 'sempre' || (cfg.louco === 'talvez' && rng.chance(0.5));
  if (temLouco) mao.push({ papel: rng.escolher(inoc), time: 'inocente', louco: true });
  let monte = [];
  while (mao.length < n) { if (!monte.length) monte = rng.embaralhar(inoc); mao.push({ papel: monte.pop(), time: 'inocente' }); }
  const especial = (c) => c.time === 'impostor' || c.louco, esp = mao.filter(especial), comuns = rng.embaralhar(mao.filter((c) => !especial(c)));
  const lugar = sortearEspeciais(s, rng, esp.length), cartas = s.jogadores.map((p) => (lugar.includes(p.id) ? esp[lugar.indexOf(p.id)] : comuns.pop()));
  s.jogadores.forEach((p, i) => Object.assign(p, {
    louco: false, ...cartas[i], usos: PAPEIS[cartas[i].papel].usos ?? null, inicial: { ...cartas[i] },
    vela: null, acertos: 0, faro: 0, palpites: 0, fantasma: true, exibido: null, saiu: null, venceu: false,
  }));
  lembrar(s);
  Object.assign(s, { noite: 1, acoes: {}, notas: {}, noticias: [], culpados: {}, votosExtra: {}, bombas: [], maldicao: null, historia: [], veredito: null, resultado: null });
}

function distribuirPalavra(s, rng) {
  const cats = Object.keys(PALAVRAS), cat = PALAVRAS[s.cfg.categoria] ? s.cfg.categoria : rng.escolher(cats.filter((c) => c !== 'Desenháveis'));
  s.usadas ||= [];
  let pares = PALAVRAS[cat].filter((p) => !s.usadas.includes(p[0]));
  if (!pares.length) { s.usadas = s.usadas.filter((u) => !PALAVRAS[cat].some((p) => p[0] === u)); pares = PALAVRAS[cat]; }
  const par = rng.escolher(pares);
  s.usadas.push(par[0]);
  // às vezes troca palavra e parecida, para quem decorou a lista não levar vantagem
  const [palavra, parecida] = rng.chance(0.5) ? par : [par[1], par[0]];
  const ordem = rng.embaralhar(s.jogadores.map((p) => p.id));
  s.recentes = (s.recentes || []).slice(0, PESOS.length); // partida salva antes desta versão
  const temLouco = s.cfg.louco === 'sempre' || (s.cfg.louco === 'talvez' && rng.chance(0.5));
  const esp = sortearEspeciais(s, rng, s.cfg.impostores + (temLouco ? 1 : 0)), imp = esp.slice(0, s.cfg.impostores);
  const louco = temLouco ? esp[s.cfg.impostores] : null;
  for (const p of s.jogadores) {
    p.time = imp.includes(p.id) ? 'impostor' : 'inocente';
    p.louco = p.id === louco;
    p.carta = p.time === 'impostor' ? null : p.louco ? parecida : palavra;
  }
  lembrar(s);
  Object.assign(s, { rodada: (s.rodada || 0) + 1, categoria: cat, palavra, parecida: louco === null ? null : parecida, comeca: rng.escolher(ordem), tracos: [], acusado: null, apuracao: null, resultado: null, vez: 0 });
}

export const eu = (s) => s.jogadores[s.vez];
export const vivos = (s) => s.jogadores.filter((p) => p.vivo);
export const parceiros = (s) => vivos(s).filter((p) => p.time === 'impostor' && p.id !== s.vez);
const proximo = (s) => s.jogadores.find((p) => p.vivo && p.id > s.vez);

// Vota quem está vivo e quem saiu mas ainda guarda o voto de fantasma
const votante = (s, depois) => s.jogadores.find((p) => p.id > depois && (p.vivo || p.fantasma));

// Quem venceu agora? null = segue o jogo
export function vencedor(s) {
  const v = vivos(s), imp = v.filter((p) => p.time === 'impostor').length;
  const solos = v.filter((p) => p.time === 'neutro' && ['serial', 'bombardeiro'].includes(p.papel));
  if (!v.length) return { time: 'ninguem' };
  if (!imp && !solos.length) return { time: 'inocente' };
  if (solos.length === 1 && v.length <= 2) return { time: 'solo', id: solos[0].id };
  if (!solos.length && imp * 2 >= v.length) return { time: 'impostor' };
  if (s.noite >= 20) return { time: 'ninguem' }; // trava contra partida infinita
  return null;
}

const GUARDAS = {
  temProximo: (s) => !!proximo(s),
  acabou: (s) => !!vencedor(s),
  votoSecreto: (s) => ['secreto', 'revelado'].includes(s.cfg.voto),
  temVotante: (s) => !!votante(s, s.vez),
  ehDesenho: (s) => s.modo === 'desenho',
  faltaTraco: (s) => s.tracos.length < s.jogadores.length * s.cfg.voltas,
  pegouImpostor: (s) => s.acusado !== null && s.jogadores[s.acusado].time === 'impostor',
};

const existeVivo = (s, id) => Number.isInteger(id) && s.jogadores[id]?.vivo;
const VALIDAS = {
  poderValido(s, { alvo }) {
    if (alvo === null) return null; // "não usar" sempre pode
    const p = eu(s), r = PAPEIS[p.papel];
    if (!existeVivo(s, alvo)) return 'Escolha alguém vivo.';
    if (alvo === p.id && !r.proprio) return 'Você não pode escolher você.';
    return null;
  },
  miraValida(s, { alvo, palpite }) {
    if (pedePalpite(s)) return palpite == null || PAPEIS[palpite] || palpite === 'louco' ? null : 'Escolha um papel.';
    if (alvo === null) return null;
    if (!existeVivo(s, alvo)) return 'Escolha alguém vivo.';
    if (alvo === s.vez) return 'Você não pode escolher você.';
    if (eu(s).time === 'impostor' && s.jogadores[alvo].time === 'impostor') return 'Essa pessoa é do seu time.';
    return null;
  },
  votosValidos(s, { votos, fantasmas = [] }) {
    if (fantasmas.some((f) => s.jogadores[f]?.vivo !== false || !s.jogadores[f].fantasma) || new Set(fantasmas).size !== fantasmas.length) return 'Voto de fantasma inválido.';
    const total = Object.values(votos).reduce((a, b) => a + b, 0);
    if (Object.entries(votos).some(([id, q]) => !existeVivo(s, +id) || q < 0)) return 'Voto em alguém que já saiu.';
    if (total > vivos(s).length + fantasmas.length) return 'Tem mais voto do que gente.';
    return null;
  },
  votoValido(s, { alvo }) {
    if (alvo === null) return null;
    if (!existeVivo(s, alvo)) return 'Escolha alguém vivo.';
    return alvo === s.vez ? 'Você não pode votar em você.' : null;
  },
  acusadoValido: (s, { alvo }) => (alvo === null || s.jogadores[alvo] ? null : 'Escolha uma pessoa.'),
  tracoValido: (s, { pontos }) => (pontos?.length >= 2 ? null : 'Faça um traço primeiro.'),
};

const FAZ = {
  guardarPoder: (s, { alvo }) => { s.acoes[s.vez] = { poder: alvo, mira: null, palpite: null }; },
  guardarMira: (s, { alvo = null, palpite = null }) => { Object.assign(s.acoes[s.vez], { mira: alvo, palpite }); },
  avancarVez: (s) => { s.vez = proximo(s).id; },
  primeiraVez: (s) => { s.vez = vivos(s)[0].id; },
  abrirUrna: (s) => { s.urna = {}; s.vez = votante(s, -1).id; },
  avancarVotante: (s) => { s.vez = votante(s, s.vez).id; },
  guardarVoto: (s, { alvo }) => { s.urna[s.vez] = alvo; },
  apurarUrna(s) {
    const votos = {}, deu = Object.entries(s.urna).filter(([, a]) => a !== null).map(([de, para]) => ({ de: +de, para }));
    for (const v of deu) votos[v.para] = (votos[v.para] || 0) + 1;
    // Urna secreta: quem votou em quem é apagado aqui e não volta nem no fim da partida.
    const cedulas = s.cfg.voto === 'revelado' ? deu : null, brancos = Object.entries(s.urna).filter(([id, a]) => a === null && s.jogadores[id].vivo).length;
    delete s.urna;
    if (s.modo === 'noite') {
      const fantasmas = deu.map((v) => v.de).filter((id) => !s.jogadores[id].vivo);
      FAZ.apurarVotos(s, { votos, fantasmas });
      Object.assign(s.veredito, { cedulas, brancos });
    } else {
      const placar = Object.entries(votos).map(([id, q]) => ({ id: +id, q })).sort((a, b) => b.q - a.q);
      s.acusado = placar.length && placar[0].q > (placar[1]?.q || 0) ? placar[0].id : null;
      s.apuracao = { placar, cedulas, brancos };
    }
  },
  resolverNoite: (s, _, rng) => resolverNoite(s, rng),
  apurarVotos(s, { votos, fantasmas = [] }) {
    for (const f of fantasmas) s.jogadores[f].fantasma = false;
    const placar = vivos(s).map((p) => ({ id: p.id, q: (votos[p.id] || 0) + (s.votosExtra[p.id] || 0) })).filter((x) => x.q).sort((a, b) => b.q - a.q);
    const saiu = placar.length && placar[0].q > (placar[1]?.q || 0) ? s.jogadores[placar[0].id] : null;
    s.veredito = { placar, id: saiu ? saiu.id : null };
    const linhas = placar.map((x) => `${s.jogadores[x.id].nome}: ${x.q} voto(s).`);
    if (saiu) {
      saiu.vivo = false; saiu.saiu = { quando: `dia ${s.noite}`, causa: 'voto' }; saiu.exibido = exibicao(s, saiu);
      linhas.push(`${saiu.nome} saiu no voto.`);
      if (saiu.papel === 'assombrador' && saiu.time === 'neutro') { saiu.assombrou = true; s.maldicao = saiu.vela; s.veredito.maldicao = saiu.vela !== null && !s.culpados[saiu.id]; } // culpado: avisar da vela entregaria o papel real
    } else linhas.push('Ninguém saiu.');
    s.historia.push({ titulo: `Dia ${s.noite}`, linhas });
  },
  novaNoite: (s) => { s.noite++; s.acoes = {}; s.notas = {}; s.noticias = []; s.veredito = null; s.vez = vivos(s)[0].id; },
  encerrar(s) {
    const r = (s.resultado = vencedor(s));
    for (const p of s.jogadores) {
      p.venceu = r.time === p.time || (r.time === 'solo' && r.id === p.id)
        || (p.papel === 'sobrevivente' && p.vivo) || !!p.assombrou || (p.papel === 'feiticeiro' && p.time === 'neutro' && p.acertos >= 2);
    }
  },
  vezDeQuemComeca: (s) => { s.vez = s.comeca; },
  guardarTraco(s, { pontos }) { s.tracos.push({ id: s.vez, pontos }); s.vez = (s.vez + 1) % s.jogadores.length; },
  guardarAcusado: (s, { alvo }) => { s.acusado = alvo; },
  pontuar(s, { acertou = false }) {
    const pego = GUARDAS.pegouImpostor(s), ganhou = pego && !acertou ? 'inocente' : 'impostor';
    s.resultado = { time: ganhou, pego, acertou };
    for (const p of s.jogadores) if (p.time === ganhou) p.pontos += ganhou === 'impostor' ? 2 : 1;
  },
  novaRodada: (s, _, rng) => distribuirPalavra(s, rng),
};

export const pedePalpite = (s) => eu(s).papel === 'feiticeiro' && (s.acoes[s.vez]?.poder ?? null) !== null;

// Única porta de entrada para mudar o jogo.
export function enviar(estado, evento, dados = {}) {
  const g = grafoDe(estado.modo), s = structuredClone(estado);
  let ev = evento;
  for (let i = 0; i < 20; i++) {
    const a = g.arestas.find((x) => x.de === s.no && x.evento === ev && (!x.se || GUARDAS[x.se](s)));
    if (!a) return { estado, erro: `Evento ${ev} não existe em ${s.no}.` };
    const erro = a.valida && VALIDAS[a.valida](s, dados);
    if (erro) return { estado, erro };
    if (a.faz) FAZ[a.faz](s, dados, sorteio(s));
    s.no = a.para;
    if (g.nos[s.no].tipo !== 'sistema') return { estado: s, erro: null };
    ev = 'AUTO';
  }
  throw new Error('Grafo em laço infinito');
}
export const _interno = { GUARDAS, VALIDAS, FAZ };
