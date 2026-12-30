// Interface. Lê o estado, desenha a tela do nó atual e só muda o jogo chamando ir(evento).
import { PAPEIS, LOUCO, TIMES, PALAVRAS, ids } from './dados.js';
import { grafoDe } from './grafo.js';
import { criar, enviar, eu, vivos, parceiros, pedePalpite, cfgPadrao, problemaCfg, LIMITES } from './motor.js';
import { TEMAS } from './temas.js';
import { PASSOS, FICHAS } from './guia.js';
import { lerCena, cena, cenaManha } from './cenas.js';
import { carimbo, nomeCarimbo, capa } from './arte.js';

const CHAVE = 'fingidos:v1';
const app = document.getElementById('app'), dlg = document.getElementById('dlg');
const h = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const tema = () => TEMAS[ui.tema] || TEMAS.cordel;
// troca "casa" e "vila" pelo lugar do tema
const fala = (t) => { const { casa, vila } = tema(); return casa === 'casa' ? t : t.replace(/\bem casa\b/g, `na ${casa}`).replace(/\bde casa\b/g, `da ${casa}`).replace(/\bcasa\b/g, casa).replace(/\bvila\b/g, vila); };
function vesteTema() {
  const t = tema(), e = document.documentElement;
  e.dataset.tema = TEMAS[ui.tema] ? ui.tema : 'cordel';
  for (const k of ['k', 'bg', 'chao', 'linha', 'ink', 'fraco', 'acento']) e.style.setProperty(`--${k}`, t[k]);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t.bg);
}
const pl = (n, um, mais) => `${n} ${n === 1 ? um : mais}`;

// ui = tudo que não é o jogo: tela de fora, nomes digitados, votos ainda não enviados
let ui = { tela: 'inicio', tema: 'cordel', modo: 'noite', nomes: ['', '', '', '', ''], cfg: {}, toque: false };
let jogo = null, erro = '', votos = {}, fantasmas = [], alvo, traco = [], relogio = null, ocioso = null, trava = null;

const MODOS = {
  noite: { nome: 'Noite', cor: 0, txt: 'Papéis secretos, ataques e um Louco que não sabe que é louco.' },
  palavra: { nome: 'Palavra', cor: 1, txt: 'Todos sabem a palavra, menos o Impostor.' },
  desenho: { nome: 'Desenho', cor: 3, txt: 'Um desenho só, um traço por vez. Alguém está fingindo.' },
};

function salvar() {
  if (jogo?.recentes) ui.recentes = jogo.recentes; // passa de uma partida para a outra, em qualquer modo
  const d = { ui, jogo };
  try { localStorage.setItem(CHAVE, JSON.stringify(d)); } catch { /* sem armazenamento: o jogo segue */ }
}
function carregar(d) {
  try { d = d?.ui ? d : JSON.parse(localStorage.getItem(CHAVE)); } catch { d = null; }
  if (d?.ui) ui = { ...ui, ...d.ui };
  if (d?.jogo?.v === 1) { jogo = d.jogo; cobrir(); } // reabriu no meio de um segredo: volta para a cobertura
}
const tipoNo = () => jogo && grafoDe(jogo.modo).nos[jogo.no].tipo;
function cobrir() {
  if (!jogo || tipoNo() !== 'privado') return false;
  jogo = enviar(jogo, 'COBRIR').estado; alvo = undefined; erro = ''; return true;
}
function vibrar(ms) { try { navigator.vibrate?.(ms); } catch { /* iPhone não tem */ } }

function ir(evento, dados) {
  const antes = jogo.no, r = enviar(jogo, evento, dados);
  erro = r.erro || '';
  if (!r.erro) {
    jogo = r.estado; alvo = undefined; traco = [];
    if (jogo.no !== antes) { votos = {}; fantasmas = []; }
    if (evento === 'REVELAR') vibrar(20);
  }
  desenhar();
}

// ---------- pedaços ----------
const maior = (t) => Math.max(5, ...t.split(/\s+/).map((x) => x.length));
const pes = (id) => jogo.jogadores[id];
const tag = (p) => p.vivo ? `<span class="tag" style="--p:${tema().papeis[p.id]}">${carimbo(p.id)}${h(p.nome)}</span>` : `<span class="tag fora">${h(p.nome)}</span>`;
const bt = (a, t, x = '') => `<button class="bt" data-a="${a}" ${x}>${t}</button>`;
const bts = (a, t, x = '') => `<button class="bt s" data-a="${a}" ${x}>${t}</button>`;
const fim = (x) => `<div class="fim">${x}</div>`;
const topo = (t) => `<div class="topo"><button class="lk" data-a="sair">Sair</button><span class="fraco">${t}</span><button class="lk" data-a="ajuda">Regras</button></div>`;
const nomeExib = (e) => !e || !e.papel ? null : e.time === 'impostor' ? `Impostor (${PAPEIS[e.papel].nome})` : PAPEIS[e.papel].nome;
const cobertura = (p, sobre, sub) => `<div class="papel" style="--p:${tema().papeis[p.id]};flex:1;display:flex"><main><p>${sobre}</p>${carimbo(p.id)}<h1 style="--n:${maior(p.nome)}">${h(p.nome)}</h1><p>${sub}</p>
  <div class="fim">${ui.toque ? `<button class="segure" data-a="abrir"><span>Sou eu. Abrir</span></button>` : `<button class="segure" id="segure"><i></i><span>Segure para abrir</span></button>`}<button class="lk" data-a="toque">${ui.toque ? 'Voltar a segurar para abrir' : 'Prefiro só tocar'}</button></div></main></div>`;
const grade = (lista) => `<div class="grade">${lista.map((p) => `<button data-a="alvo" data-v="${p.id}" aria-pressed="${alvo === p.id}">${carimbo(p.id)}<span>${h(p.nome)}${p.id === jogo.vez ? '<br>(você)' : ''}</span></button>`).join('')}</div>`;

// ---------- telas dos nós ----------
// Um cartão e um palco para todos. Quem atacou tem 2 textos: dois palcos entregariam o Impostor, então "ver de novo" alterna as cenas.
let vezCena = 0;
const bilhetes = () => jogo.notas[jogo.vez] || ['A noite passou sem novidade.'];
function cenaBilhete(i) { vezCena = i; const b = bilhetes(); return cena(lerCena(b[i % b.length], jogo.jogadores.map((p) => p.nome)), { eu: jogo.vez, cores: tema().papeis, tema: ui.tema }); }
const NOS = {
  passar: () => cobertura(eu(jogo), jogo.modo === 'noite' ? `Noite ${jogo.noite}. Passe o celular para` : `Rodada ${jogo.rodada}. Passe o celular para`, 'Ninguém mais olha a tela.'),
  bilhete_passar: () => cobertura(eu(jogo), 'Seu bilhete da manhã. Passe para', 'Ninguém mais olha a tela.'),
  urna_passar: () => { const p = eu(jogo); return cobertura(p, p.vivo ? 'Hora de votar. Passe para' : 'Voto de fantasma. Passe para', 'Ninguém mais olha a tela.'); },
  cartao: () => {
    const p = eu(jogo), r = PAPEIS[p.papel], par = parceiros(jogo);
    const uso = p.usos === null ? 'Funciona toda noite.' : p.usos ? `Usos restantes: ${p.usos}.` : 'Seu poder acabou. Finja que ainda usa.';
    return `<main><p class="fraco">${h(p.nome)}, você é</p><div class="carta"><h2>${r.nome}</h2><p><b>Time:</b> ${TIMES[p.time].um}</p><hr><p>${fala(r.resumo)}</p><p>${uso}</p>${p.time === 'impostor' ? `<p><b>Seu time ataca uma pessoa por noite.</b> ${par.length ? `Com você: ${par.map((x) => `${h(x.nome)}${jogo.acoes[x.id]?.mira != null ? `, que marcou ${h(pes(jogo.acoes[x.id].mira).nome)}` : ''}`).join('; ')}.` : 'Você está só.'}</p>` : p.time === 'inocente' ? `<p>${TIMES.inocente.meta}</p>` : ''}</div>${fim(bt('SEGUIR', 'Continuar'))}</main>`;
  },
  poder: () => `<main><p class="fraco">1 de 2. Seu poder</p><h2>${fala(PAPEIS[eu(jogo).papel].pergunta)}</h2>${grade(vivos(jogo))}<p class="erro" role="alert">${h(erro)}</p>${fim(bt('escolher', 'Confirmar', alvo === undefined ? 'disabled' : '') + bts('pular', 'Não usar hoje'))}</main>`,
  mira: () => {
    if (pedePalpite(jogo)) return `<main><p class="fraco">2 de 2</p><h2>Qual é o papel de ${h(pes(jogo.acoes[jogo.vez].poder).nome)}?</h2><div class="grade txt">${[...jogo.cfg.papeis, 'louco'].map((x) => `<button data-a="alvo" data-v="${x}" aria-pressed="${alvo === x}">${x === 'louco' ? 'Louco' : PAPEIS[x].nome}</button>`).join('')}</div><p class="erro" role="alert">${h(erro)}</p>${fim(bt('escolher', 'Confirmar', alvo === undefined ? 'disabled' : '') + bts('pular', 'Desistir do raio'))}</main>`;
    const imp = eu(jogo).time === 'impostor', calma = jogo.noite === 1 && jogo.cfg.noiteCalma;
    return `<main><p class="fraco">2 de 2. ${imp ? 'Seu time' : 'Seu palpite'}</p><h2>${imp ? 'Quem o time ataca?' : 'De quem você desconfia?'}</h2><p class="fraco">${imp ? (calma ? 'Hoje ninguém morre. Escolha qualquer um para disfarçar.' : 'Vale a maioria. No empate, a última escolha.') : 'Fica secreto. No fim, mostra quem tem bom faro.'}</p>${grade(vivos(jogo))}<p class="erro" role="alert">${h(erro)}</p>${fim(bt('escolher', 'Confirmar', alvo === undefined ? 'disabled' : '') + bts('pular', 'Ninguém'))}</main>`;
  },
  mesa: () => `<main style="justify-content:center;text-align:center;gap:22px"><div class="fila" style="justify-content:center">${jogo.jogadores.map(tag).join('')}</div><h1>${jogo.modo === 'noite' ? tema().manha : 'Todos viram'}</h1><p>Ponha o celular no centro da mesa. Agora todo mundo pode olhar.</p>${fim(bt('SEGUIR', jogo.modo === 'noite' ? 'Ver as notícias' : 'Começar'))}</main>`,
  noticias: () => {
    const n = jogo.noticias, m = n.filter((x) => x.tipo === 'morte');
    return `<main>${topo(`Dia ${jogo.noite}`)}<h1>${m.length ? pl(m.length, 'pessoa morreu', 'pessoas morreram') : 'Ninguém morreu'}</h1><div class="pilha">${n.map((x, i) => { const p = pes(x.id), e = nomeExib(x); return `<div class="not" style="--p:${tema().papeis[x.id]}">${cenaManha(x.tipo === 'dedo' ? 'dedo' : x.causa, x.id, i)}<div><div class="t">${h(p.nome)}</div>${x.tipo === 'dedo' ? `<p>Alguém dedurou: o papel é <b>${e}</b>.</p>` : `<p>Causa: ${x.causa}.</p><p>${e ? `Era <b>${e}</b>.` : '<b>Papel desconhecido.</b>'}</p>`}</div></div>`; }).join('')}</div>${fim(bt('SEGUIR', 'Passar os bilhetes'))}</main>`;
  },
  bilhete: () => `<main><p class="fraco">${h(eu(jogo).nome)}, seu bilhete</p><div class="carta comcena">${cenaBilhete(0)}${bilhetes().map((x) => `<p>${h(fala(x))}</p>`).join('')}</div><p class="fraco">Guarde na cabeça. O bilhete não volta.</p>${fim(bt('SEGUIR', 'Já li') + bts('rever', 'Ver a cena de novo'))}</main>`,
  debate: () => `<main>${topo(jogo.modo === 'noite' ? `Dia ${jogo.noite}` : `Rodada ${jogo.rodada}`)}<h1>${jogo.modo === 'noite' ? tema().debate : 'Quem não sabia?'}</h1><div class="rel" id="rel" role="timer"></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${bts('pausa', 'Pausar', 'id="pausa"')}${bts('mais', 'Mais 1 minuto')}</div>${jogo.modo === 'noite' ? `<p>${resumoMesa()}</p>${Object.keys(jogo.votosExtra).map((id) => `<p><b>${h(pes(id).nome)}</b> começa a votação com ${jogo.votosExtra[id]} votos.</p>`).join('')}` : jogo.modo === 'desenho' ? '<canvas class="tela" id="tela" role="img" aria-label="Desenho da rodada"></canvas>' : `<p>Categoria: <b>${h(jogo.categoria)}</b></p>`}<div class="fila">${jogo.jogadores.map(tag).join('')}</div>${fim(bt('SEGUIR', 'Votar'))}</main>`,
  votacao: () => {
    const v = vivos(jogo), total = v.length + fantasmas.length, usados = Object.values(votos).reduce((a, b) => a + b, 0), fs = jogo.jogadores.filter((p) => !p.vivo && p.fantasma);
    return `<main>${topo(`Dia ${jogo.noite}`)}<h2>No três, todo mundo aponta</h2><p>Conte os dedos. ${usados} de ${total} votos. Empate não tira ninguém.</p><div class="pilha">${v.map((p) => `<div class="voto" style="--p:${tema().papeis[p.id]}">${carimbo(p.id)}<span>${h(p.nome)}${jogo.votosExtra[p.id] ? `<small>+${jogo.votosExtra[p.id]} da fofoca</small>` : ''}</span><button data-a="menos" data-v="${p.id}" aria-label="Tirar voto de ${h(p.nome)}">−</button><b>${(votos[p.id] || 0) + (jogo.votosExtra[p.id] || 0)}</b><button data-a="maisv" data-v="${p.id}" aria-label="Dar voto a ${h(p.nome)}">+</button></div>`).join('')}</div>${fs.length ? `<div><p>Voto de fantasma, 1 por partida:</p><div class="grade txt">${fs.map((p) => `<button data-a="fant" data-v="${p.id}" aria-pressed="${fantasmas.includes(p.id)}">${h(p.nome)} vota</button>`).join('')}</div></div>` : ''}<p class="erro" role="alert">${h(erro)}</p>${fim(bt('votar', usados ? 'Encerrar votação' : 'Não tirar ninguém') + bts('VOLTAR', 'Voltar ao debate'))}</main>`;
  },
  urna: () => {
    const p = eu(jogo), noite = jogo.modo === 'noite';
    return `<main><p class="fraco">${h(p.nome)}, seu voto</p><h2>${p.vivo ? (noite ? 'Quem deve sair?' : 'Quem é o Impostor?') : 'Usar seu único voto de fantasma?'}</h2><p class="fraco">${jogo.cfg.voto === 'secreto' ? 'Ninguém vai saber em quem você votou.' : 'Depois da contagem, a mesa vê em quem você votou.'}</p>${grade(vivos(jogo))}<p class="erro" role="alert">${h(erro)}</p>${fim(bt('escolher', 'Votar', alvo === undefined ? 'disabled' : '') + bts('pular', p.vivo ? 'Votar em branco' : 'Guardar o voto'))}</main>`;
  },
  urna_mesa: () => `<main style="justify-content:center;text-align:center;gap:22px"><h1>Urna fechada</h1><p>Ponha o celular no centro da mesa. O resultado sai no próximo toque.</p>${fim(bt('SEGUIR', 'Abrir a urna'))}</main>`,
  veredito: () => {
    const v = jogo.veredito, p = v.id === null ? null : pes(v.id);
    return p ? `<div class="papel" style="--p:${tema().papeis[p.id]};flex:1;display:flex"><main><p>${fala('A vila decidiu').replace('A vila', `A ${tema().vila}`)}</p>${carimbo(p.id)}<h1 style="--n:${maior(p.nome)}">${h(p.nome)} saiu</h1><p style="font-size:21px">Era <b>${nomeExib(p.exibido)}</b>.</p>${contagem(v)}${v.maldicao ? '<p>Uma vela acesa vai levar mais alguém nesta noite.</p>' : ''}<div class="fim">${bt('SEGUIR', 'Continuar', 'style="background:var(--k);color:#fff"')}</div></main></div>` : `<main style="justify-content:center;text-align:center"><h1>Ninguém saiu</h1><p>${fala('Sem maioria, a vila segue como está.')}</p>${contagem(v)}${fim(bt('SEGUIR', 'Continuar'))}</main>`;
  },
  fim: () => {
    const r = jogo.resultado, titulo = { inocente: 'Os Inocentes venceram', impostor: 'Os Impostores venceram', solo: `${h(pes(r.id ?? 0).nome)} venceu sem ajuda`, ninguem: 'Ninguém venceu' }[r.time];
    const faro = [...jogo.jogadores].filter((p) => p.palpites >= 2 && p.faro).sort((a, b) => b.faro / b.palpites - a.faro / a.palpites)[0], louco = jogo.jogadores.find((p) => p.inicial.louco);
    return `<main><h1>${titulo}</h1>${louco ? `<div class="not" style="--p:${tema().papeis[louco.id]}">${carimbo(louco.id)}<div><div class="t">${h(louco.nome)} era Louco</div><p>Passou a partida achando que era ${PAPEIS[louco.inicial.papel].nome}.</p></div></div>` : ''}<div>${jogo.jogadores.map((p) => `<div class="papelzinho" style="--p:${tema().papeis[p.id]}"><div>${carimbo(p.id)}</div><div><b>${h(p.nome)}</b><small>${papelFinal(p)}${p.saiu ? `. Saiu: ${p.saiu.quando}, ${p.saiu.causa}` : '. Ficou até o fim'}</small></div>${p.venceu ? '<span class="ok">Venceu</span>' : ''}</div>`).join('')}</div>${faro ? `<p>Melhor faro: <b>${h(faro.nome)}</b>, ${faro.faro} de ${pl(faro.palpites, 'palpite certo', 'palpites certos')}.</p>` : ''}<details><summary>O que aconteceu de verdade</summary>${jogo.historia.map((x) => `<h3 style="margin-top:12px">${x.titulo}</h3>${x.linhas.map((l) => `<p>${h(fala(l))}</p>`).join('') || '<p>Nada.</p>'}`).join('')}</details>${fim(bt('denovo', 'Jogar de novo') + `<div class="dupla">${bts('copiar', 'Copiar resumo')}${bts('menu', 'Início')}</div>`)}</main>`;
  },
  palavra: () => {
    const p = eu(jogo);
    return `<main><p class="fraco">${h(p.nome)}. Categoria: ${h(jogo.categoria)}</p><div class="carta">${p.carta === null ? '<h2>Impostor</h2><hr><p>Você não tem palavra. Finja que tem.</p>' : `<h2>${h(p.carta)}</h2><hr><p>Essa é a palavra. Não entregue fácil demais.</p>`}</div>${fim(bt('SEGUIR', 'Já vi'))}</main>`;
  },
  dicas: () => {
    const n = jogo.jogadores.length, ordem = Array.from({ length: n }, (_, i) => pes((jogo.comeca + i) % n));
    return `<main>${topo(`Rodada ${jogo.rodada}`)}<h1>Uma palavra cada</h1><p>Categoria: <b>${h(jogo.categoria)}</b>. Façam ${pl(jogo.cfg.voltas, 'volta', 'voltas')} nesta ordem:</p><div class="pilha">${ordem.map((p) => `<div class="tag" style="--p:${tema().papeis[p.id]};min-height:48px;font-size:19px">${carimbo(p.id)}${h(p.nome)}</div>`).join('')}</div>${fim(bt('SEGUIR', 'Debater'))}</main>`;
  },
  desenhar: () => { const p = eu(jogo); return `<main>${topo(`Traço ${jogo.tracos.length + 1} de ${jogo.jogadores.length * jogo.cfg.voltas}`)}<div class="tag" style="--p:${tema().papeis[p.id]};font-size:22px;min-height:52px">${carimbo(p.id)}<span>${h(p.nome)}, um traço só</span></div><canvas class="tela" id="tela" aria-label="Área de desenho. Arraste o dedo para fazer um traço."></canvas><p class="erro" role="alert">${h(erro)}</p>${fim(bt('traco', 'Pronto, próxima pessoa', traco.length > 1 ? '' : 'disabled') + bts('refazer', 'Refazer', traco.length ? '' : 'disabled'))}</main>`; },
  acusar: () => `<main>${topo(`Rodada ${jogo.rodada}`)}<h2>No três, todo mundo aponta</h2><p>Toque em quem recebeu mais dedos.</p>${grade(jogo.jogadores).replace('<br>(você)', '')}${fim(bt('acusar', 'Revelar', alvo === undefined ? 'disabled' : '') + bts('empate', 'Deu empate') + bts('VOLTAR', 'Voltar ao debate'))}</main>`,
  chute: () => { const p = pes(jogo.acusado); return `<div class="papel" style="--p:${tema().papeis[p.id]};flex:1;display:flex"><main><p>Pegaram o Impostor</p>${carimbo(p.id)}<h1 style="--n:${maior(p.nome)}">${h(p.nome)}</h1><p>Última chance: diga em voz alta qual era a palavra. Depois, a mesa confere.</p><p>Palavra: <button class="lk" data-a="espiar" id="espiar"><b>toque para ver</b></button></p><div class="fim">${bt('errou', 'Errou', 'style="background:var(--k);color:#fff"')}${bts('acertou', 'Acertou', 'style="color:var(--k);box-shadow:inset 0 0 0 2px var(--k)"')}</div></main></div>`; },
  placar: () => {
    const r = jogo.resultado, imps = jogo.jogadores.filter((p) => p.time === 'impostor'), louco = jogo.jogadores.find((p) => p.louco);
    return `<main>${topo(`Rodada ${jogo.rodada}`)}<h1>${r.time === 'inocente' ? 'Ponto dos Inocentes' : r.pego ? 'Pego, mas acertou a palavra' : imps.length > 1 ? 'Os Impostores escaparam' : 'O Impostor escapou'}</h1><div class="carta"><p>A palavra era</p><h2>${h(jogo.palavra)}</h2><hr><p><b>${imps.length > 1 ? 'Impostores' : 'Impostor'}:</b> ${imps.map((p) => h(p.nome)).join(', ')}</p>${louco ? `<p><b>Louco:</b> ${h(louco.nome)}, que recebeu "${h(jogo.parecida)}"</p>` : ''}</div>${jogo.modo === 'desenho' ? '<canvas class="tela" id="tela" role="img" aria-label="Desenho final"></canvas>' : ''}${contagem(jogo.apuracao)}<div>${[...jogo.jogadores].sort((a, b) => b.pontos - a.pontos).map((p) => `<div class="papelzinho" style="--p:${tema().papeis[p.id]}"><div>${carimbo(p.id)}</div><b>${h(p.nome)}</b><b>${pl(p.pontos, 'ponto', 'pontos')}</b></div>`).join('')}</div>${fim(bt('REVANCHE', 'Próxima rodada') + `<div class="dupla">${bts('copiar', 'Copiar placar')}${bts('menu', 'Início')}</div>`)}</main>`;
  },
};
// Contagem dos votos. Na urna secreta só há números; na revelada, também os nomes.
function contagem(v) {
  if (!v?.placar || (!v.placar.length && !v.brancos)) return '';
  const quem = (id) => v.cedulas ? v.cedulas.filter((c) => c.para === id).map((c) => h(pes(c.de).nome)).join(', ') : '';
  return `<div class="placarv">${v.placar.map((x) => `<p><b>${h(pes(x.id).nome)}: ${pl(x.q, 'voto', 'votos')}</b>${quem(x.id) ? ` (${quem(x.id)})` : ''}</p>`).join('')}${v.brancos ? `<p>${pl(v.brancos, 'voto em branco', 'votos em branco')}</p>` : ''}</div>`;
}
const papelFinal = (p) => (p.inicial.louco ? `Louco (achava ser ${PAPEIS[p.inicial.papel].nome})` : p.inicial.time === 'impostor' ? `Impostor (${PAPEIS[p.inicial.papel].nome})` : PAPEIS[p.inicial.papel].nome) + (p.roubou ? `, roubou a vida de ${h(p.roubou)}` : '');
const resumoMesa = () => { const c = jogo.cfg; return `A partida começou com ${pl(c.impostores, 'Impostor', 'Impostores')}${c.neutros ? `, ${pl(c.neutros, 'Neutro', 'Neutros')}` : ''}${c.louco === 'sempre' ? ' e 1 Louco' : c.louco === 'talvez' ? ' e talvez 1 Louco' : ''}.`; };

// ---------- telas de fora ----------
const sorteiaSemente = () => { try { return crypto.getRandomValues(new Int32Array(1))[0]; } catch { return Date.now() | 0; } };
const cfgAtual = () => ({ ...cfgPadrao(ui.modo, ui.nomes.length), ...(ui.cfg[ui.modo] || {}) });
const nomeFinal = (n, i) => n.trim() || nomeCarimbo(i);
function problema() {
  const nomes = ui.nomes.map(nomeFinal).map((x) => x.toLowerCase());
  return new Set(nomes).size !== nomes.length ? 'Tem dois nomes iguais.' : problemaCfg(ui.modo, ui.nomes.length, cfgAtual());
}
const passo = (k, t, v) => `<div class="passo"><span>${t}</span><button data-a="passo" data-k="${k}" data-v="-1" aria-label="Menos: ${t}">−</button><b>${v}</b><button data-a="passo" data-k="${k}" data-v="1" aria-label="Mais: ${t}">+</button></div>`;
const escolha = (k, t, v, ops) => `<label class="lin" for="c-${k}">${t}<select id="c-${k}" data-c="${k}">${ops.map(([a, b]) => `<option value="${a}" ${a === v ? 'selected' : ''}>${b}</option>`).join('')}</select></label>`;
const TELAS = {
  inicio: () => `<main class="inicio">${capa(ui.tema)}<div><h1>Fingidos</h1><p>${tema().frase}</p><div class="temas" role="group" aria-label="Tema">${Object.entries(TEMAS).map(([k, x]) => `<button data-a="tema" data-v="${k}" aria-pressed="${x === tema()}" style="--b:${x.chao};--i:${x.ink}">${capa(k)}${x.nome}</button>`).join('')}</div>${jogo ? bt('continuar', `Continuar partida: ${MODOS[jogo.modo].nome}`) : ''}${Object.entries(MODOS).map(([k, m]) => `<button class="modo" data-a="modo" data-v="${k}" style="background:${tema().papeis[m.cor]}"><span class="t">${m.nome}</span><span>${LIMITES[k].join(' a ')} pessoas</span><small>${m.txt}</small></button>`).join('')}${bts('ajuda', 'Como jogar e funções')}</div></main>`,
  guia: () => `<main><div class="topo"><button class="lk" data-a="voltaguia">Voltar</button></div><h1>Como jogar</h1>${guia()}</main>`,
  mesa: () => {
    const c = cfgAtual(), pr = problema(), noite = ui.modo === 'noite', max = LIMITES[ui.modo][1];
    return `<main><div class="topo"><button class="lk" data-a="menu">Voltar</button><button class="lk" data-a="ajuda">Regras</button></div><h1>${MODOS[ui.modo].nome}</h1><p class="fraco">Sentem em roda e ponham os nomes na ordem da mesa. O celular segue essa ordem.</p>
    <ul class="gente">${ui.nomes.map((n, i) => `<li style="--p:${tema().papeis[i]}">${carimbo(i)}<input id="n-${i}" data-n="${i}" value="${h(n)}" maxlength="14" placeholder="${nomeCarimbo(i)}" aria-label="Nome da pessoa ${i + 1}, carimbo ${nomeCarimbo(i)}" autocomplete="off" autocapitalize="words" enterkeyhint="next"><button data-a="sobe" data-v="${i}" aria-label="Subir ${h(nomeFinal(n, i))}" ${i ? '' : 'disabled style="opacity:.3"'}>↑</button><button data-a="tira" data-v="${i}" aria-label="Tirar ${h(nomeFinal(n, i))}">×</button></li>`).join('')}</ul>
    ${ui.nomes.length < max ? bts('mais1', 'Mais uma pessoa') : ''}
    <div>${passo('impostores', 'Impostores', c.impostores)}${noite ? passo('neutros', 'Neutros', c.neutros) : ''}${escolha('louco', 'Louco', c.louco, [['sempre', 'Sempre tem'], ['talvez', 'Talvez tenha'], ['nunca', 'Sem Louco']])}
    ${escolha('voto', 'Votação', c.voto, [['secreto', 'Urna secreta'], ['revelado', 'Urna que revela'], ['aberto', 'Apontar o dedo']])}
    ${noite ? `<label class="lin" for="c-calma">Primeira noite sem mortes<input type="checkbox" id="c-calma" data-c="noiteCalma" ${c.noiteCalma ? 'checked' : ''}></label>` : passo('voltas', ui.modo === 'desenho' ? 'Traços por pessoa' : 'Voltas de dicas', c.voltas) + escolha('categoria', 'Categoria', c.categoria, [...(ui.modo === 'palavra' ? [['Todas', 'Sorteada']] : []), ...Object.keys(PALAVRAS).map((x) => [x, x])])}
    ${passo('minutos', 'Minutos de debate', c.minutos)}</div>
    ${noite ? `<details id="papeis"><summary>Papéis em jogo (${c.papeis.length} de ${Object.keys(PAPEIS).length})</summary>${['inocente', 'impostor', 'neutro'].map((t) => `<h3>${TIMES[t].nome}</h3>${ids(t).map((x) => `<label class="chk" for="p-${x}"><input type="checkbox" id="p-${x}" data-p="${x}" ${c.papeis.includes(x) ? 'checked' : ''}><span><b>${PAPEIS[x].nome}</b><br><small class="fraco">${fala(PAPEIS[x].resumo)}</small></span></label>`).join('')}`).join('')}</details>` : ''}
    ${ui.cfg[ui.modo] ? '<button class="lk" data-a="padrao">Voltar ao equilíbrio sugerido</button>' : ''}
    ${fim(`<p class="erro" role="alert">${pr || ''}</p>` + bt('comecar', 'Começar', pr ? 'disabled' : ''))}</main>`;
  },
};
// Guia: a mesma seção aparece como tela no início e como janela durante a partida
const ABAS = { noite: 'Noite', palavra: 'Palavra', desenho: 'Desenho', funcoes: 'Funções' };
let aba = 'noite';
const ficha = (id) => {
  const r = PAPEIS[id] || LOUCO, f = FICHAS[id];
  const uso = id === 'louco' ? 'Igual ao do papel que você acha que tem. Nunca funciona.' : r.usos ? `${pl(r.usos, 'vez', 'vezes')} por partida.` : id === 'ladrao' ? 'Toda noite, até roubar alguém.' : 'Toda noite.';
  return `<details class="ficha" id="f-${id}"><summary><h3>${r.nome}</h3><p>${fala(r.resumo)}</p></summary><dl><div><dt>Como funciona</dt><dd>${fala(f.como)}</dd></div><div><dt>Quando</dt><dd>${uso}</dd></div><div><dt>Bilhete da manhã</dt><dd>${fala(f.bilhete)}</dd></div><div><dt>Dica</dt><dd>${fala(f.dica)}</dd></div>${r.variante ? '<div><dd><small>Um Impostor também pode ter esse poder. Dizer o papel não prova inocência.</small></dd></div>' : ''}</dl></details>`;
};
function guia() {
  const g = PASSOS[aba];
  return `<div class="abas" role="group" aria-label="Assunto">${Object.entries(ABAS).map(([k, n]) => `<button data-a="aba" data-v="${k}" aria-pressed="${k === aba}">${n}</button>`).join('')}</div>${g
    ? `<p style="font-size:19px">${fala(g.meta)}</p><p class="fraco">${LIMITES[aba].join(' a ')} pessoas</p><ol class="passos">${g.passos.map(([a, b]) => `<li><h3>${a}</h3><p>${fala(b)}</p></li>`).join('')}</ol><h3>Bom saber</h3><ul class="saber">${g.saber.map((x) => `<li>${fala(x)}</li>`).join('')}</ul>${aba === 'noite' ? bts('aba', 'Ver as funções', 'data-v="funcoes"') : ''}`
    : `<p>São ${Object.keys(FICHAS).length} funções, todas do modo Noite. Toque em uma para abrir a ficha.</p>${['inocente', 'impostor', 'neutro'].map((t) => `<section><div class="time"><h2>${TIMES[t].nome}</h2><p class="fraco">${fala(TIMES[t].meta)}</p></div>${[...ids(t), ...(t === 'inocente' ? ['louco'] : [])].map(ficha).join('')}</section>`).join('')}`}`;
}
function ajuda() {
  if (ui.tela !== 'jogo') { voltaGuia = ui.tela === 'guia' ? voltaGuia : ui.tela; aba = ui.tela === 'mesa' ? ui.modo : 'noite'; ui.tela = 'guia'; desenhar(); return; }
  aba = jogo.modo; janelaGuia(); dlg.showModal();
}
let voltaGuia = 'inicio';
function janelaGuia() { dlg.innerHTML = `<div style="display:grid;gap:16px"><div class="topo" style="margin:0"><h2>Como jogar</h2><button class="lk" data-a="fecha">Fechar</button></div>${guia()}</div>`; dlg.scrollTop = 0; }
function perguntaSair() {
  dlg.innerHTML = `<h2>Sair da partida?</h2><p style="margin:12px 0 18px">Ela fica salva neste celular. Dá para continuar pelo início.</p><div class="pilha">${bt('menu', 'Sair e guardar')}${bts('encerra', 'Apagar a partida')}${bts('fecha', 'Ficar')}</div>`;
  dlg.showModal();
}

// ---------- relógio, tela acesa, desenho ----------
let resta = 0, pausado = false;
function ligaRelogio() {
  clearInterval(relogio); relogio = null;
  if (ui.tela !== 'jogo' || jogo?.no !== 'debate') return;
  resta = jogo.cfg.minutos * 60; pausado = false; pintaRelogio();
  relogio = setInterval(() => { if (pausado || dlg.open) return; if (resta > 0 && --resta === 0) vibrar([200, 100, 200]); pintaRelogio(); }, 1000);
}
function pintaRelogio() { const e = document.getElementById('rel'); if (e) { e.textContent = `${Math.floor(resta / 60)}:${String(resta % 60).padStart(2, '0')}`; e.classList.toggle('ja', resta <= 10); } }
async function telaAcesa() {
  try { if (ui.tela === 'jogo' && !trava && document.visibilityState === 'visible') { trava = await navigator.wakeLock.request('screen'); trava.addEventListener('release', () => { trava = null; }); } else if (ui.tela !== 'jogo') trava?.release(); } catch { /* sem suporte */ }
}
function pintaTela() {
  const cv = document.getElementById('tela'); if (!cv) return;
  const l = cv.clientWidth, d = Math.min(3, devicePixelRatio || 1); cv.width = cv.height = l * d;
  const x = cv.getContext('2d'); x.scale(d, d); x.lineCap = x.lineJoin = 'round';
  const risca = (pts, cor) => { for (const [w, c] of [[9, '#17151c'], [5, cor]]) { x.lineWidth = w; x.strokeStyle = c; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a * l, b * l) : x.moveTo(a * l, b * l))); x.stroke(); } };
  for (const t of jogo.tracos) risca(t.pontos, tema().papeis[t.id]);
  if (traco.length) risca(traco, tema().papeis[jogo.vez]);
}
function ligaCanvas() {
  const cv = document.getElementById('tela'); if (!cv) return; pintaTela();
  if (jogo.no !== 'desenhar') return;
  let dedo = null;
  const pt = (e) => { const r = cv.getBoundingClientRect(), f = (v) => Math.round(Math.min(1, Math.max(0, v)) * 1000) / 1000; return [f((e.clientX - r.left) / r.width), f((e.clientY - r.top) / r.height)]; };
  cv.onpointerdown = (e) => { if (dedo !== null || traco.length) return; dedo = e.pointerId; cv.setPointerCapture(dedo); traco = [pt(e)]; };
  cv.onpointermove = (e) => { if (e.pointerId !== dedo) return; const p = pt(e), u = traco.at(-1); if (Math.hypot(p[0] - u[0], p[1] - u[1]) > 0.006) { traco.push(p); pintaTela(); } };
  cv.onpointerup = cv.onpointercancel = (e) => { if (e.pointerId !== dedo) return; dedo = null; if (traco.length < 2) traco = []; app.querySelector('[data-a=traco]').disabled = traco.length < 2; app.querySelector('[data-a=refazer]').disabled = !traco.length; pintaTela(); };
}
function ligaSegure() {
  const b = document.getElementById('segure'); if (!b) return;
  let t = null;
  const on = (e) => { if (e.type === 'keydown' && (e.repeat || ![' ', 'Enter'].includes(e.key))) return; e.preventDefault(); b.classList.add('on'); clearTimeout(t); t = setTimeout(() => ir('REVELAR'), 700); };
  const off = () => { clearTimeout(t); b.classList.remove('on'); };
  b.addEventListener('pointerdown', on); b.addEventListener('keydown', on);
  for (const e of ['pointerup', 'pointerleave', 'pointercancel', 'keyup', 'blur']) b.addEventListener(e, off);
  b.addEventListener('contextmenu', (e) => e.preventDefault());
}
// Tela secreta esquecida aberta se fecha sozinha
function vigiaOcio() { clearTimeout(ocioso); if (tipoNo() === 'privado' && ui.tela === 'jogo') ocioso = setTimeout(() => { if (cobrir()) desenhar(); }, 45000); }

// Toque duplo na tela anterior não pode abrir a próxima: a cobertura nasce travada por meio segundo
function travaCobertura() {
  if (ui.tela !== 'jogo' || tipoNo() !== 'cobertura') return;
  for (const b of app.querySelectorAll('[data-a=abrir],[data-a=SEGUIR]')) { b.disabled = true; setTimeout(() => { b.disabled = false; }, 500); }
}
let anterior = '';
function desenhar() {
  const chave = ui.tela === 'jogo' && jogo ? `${jogo.no}/${jogo.vez}/${jogo.noite ?? jogo.rodada}/${jogo.tracos?.length ?? ''}` : ui.tela;
  const aberto = document.getElementById('papeis')?.open;
  app.innerHTML = ui.tela === 'jogo' && jogo ? NOS[jogo.no]() : (TELAS[ui.tela] || TELAS.inicio)();
  if (aberto && document.getElementById('papeis')) document.getElementById('papeis').open = true;
  const nova = chave !== anterior;
  if (nova) { scrollTo(0, 0); anterior = chave; ligaRelogio(); const t = app.querySelector('h1,h2'); if (t) { t.tabIndex = -1; t.style.outline = 'none'; t.focus({ preventScroll: true }); } } else if (jogo?.no === 'debate') pintaRelogio();
  if (nova) travaCobertura();
  ligaSegure(); ligaCanvas(); vigiaOcio(); telaAcesa(); salvar();
}
// redesenha mantendo o foco no mesmo controle
function repinta() {
  const f = document.activeElement, s = f?.id ? `#${f.id}` : f?.dataset?.a ? `[data-a="${f.dataset.a}"]${f.dataset.v !== undefined ? `[data-v="${f.dataset.v}"]` : ''}${f.dataset.k ? `[data-k="${f.dataset.k}"]` : ''}` : null;
  desenhar(); if (s) app.querySelector(s)?.focus({ preventScroll: true });
}

function mudaCfg(k, v) { ui.cfg[ui.modo] = { ...(ui.cfg[ui.modo] || {}), [k]: v }; }
async function copiar(b) {
  const t = jogo.modo === 'noite'
    ? [`Fingidos, modo Noite. ${app.querySelector('h1').textContent}.`, ...jogo.jogadores.map((p) => `${p.nome}: ${p.inicial.louco ? 'Louco, achava ser ' + PAPEIS[p.inicial.papel].nome : p.inicial.time === 'impostor' ? 'Impostor, ' + PAPEIS[p.inicial.papel].nome : PAPEIS[p.inicial.papel].nome}${p.venceu ? ' (venceu)' : ''}`), ...jogo.historia.flatMap((x) => ['', x.titulo, ...x.linhas.map(fala)])].join('\n')
    : [`Fingidos, modo ${MODOS[jogo.modo].nome}, rodada ${jogo.rodada}.`, `Palavra: ${jogo.palavra}`, ...[...jogo.jogadores].sort((a, b) => b.pontos - a.pontos).map((p) => `${p.nome}: ${p.pontos}`)].join('\n');
  try { await navigator.clipboard.writeText(t); b.textContent = 'Copiado'; } catch { dlg.innerHTML = `<h2>Copie daqui</h2><p style="white-space:pre-wrap;margin:14px 0;user-select:text;-webkit-user-select:text">${h(t)}</p>${bt('fecha', 'Fechar')}`; dlg.showModal(); }
}
const ACOES = {
  tema: (v) => { ui.tema = v; vesteTema(); repinta(); },
  modo: (v) => { ui.modo = v; ui.tela = 'mesa'; const [min, max] = LIMITES[v]; ui.nomes = ui.nomes.slice(0, max); while (ui.nomes.length < min) ui.nomes.push(''); desenhar(); },
  menu: () => { dlg.close(); cobrir(); ui.tela = 'inicio'; desenhar(); },
  continuar: () => { ui.tela = 'jogo'; desenhar(); },
  comecar: () => { if (problema()) return; jogo = criar(ui.modo, ui.nomes.map(nomeFinal), cfgAtual(), sorteiaSemente(), ui.recentes); ui.tela = 'jogo'; desenhar(); },
  denovo: () => { jogo = criar(jogo.modo, jogo.jogadores.map((p) => p.nome), jogo.cfg, sorteiaSemente(), ui.recentes); desenhar(); },
  mais1: () => { ui.nomes.push(''); desenhar(); document.getElementById(`n-${ui.nomes.length - 1}`)?.focus(); },
  tira: (v) => { ui.nomes.splice(+v, 1); repinta(); },
  sobe: (v) => { v = +v; [ui.nomes[v - 1], ui.nomes[v]] = [ui.nomes[v], ui.nomes[v - 1]]; repinta(); },
  passo: (v, b) => { const k = b.dataset.k, lim = { impostores: [1, 5], neutros: [0, 4], minutos: [1, 10], voltas: [1, 3] }[k]; mudaCfg(k, Math.min(lim[1], Math.max(lim[0], cfgAtual()[k] + +v))); repinta(); },
  padrao: () => { delete ui.cfg[ui.modo]; desenhar(); },
  aba: (v) => { aba = v; if (dlg.open) janelaGuia(); else { desenhar(); scrollTo(0, 0); } (dlg.open ? dlg : app).querySelector(`.abas [data-v=${v}]`)?.focus({ preventScroll: true }); },
  rever: () => { app.querySelector('.cena').outerHTML = cenaBilhete(++vezCena); },
  voltaguia: () => { ui.tela = voltaGuia; desenhar(); },
  ajuda, fecha: () => dlg.close(), sair: perguntaSair,
  encerra: () => { dlg.close(); jogo = null; ui.tela = 'inicio'; desenhar(); },
  toque: () => { ui.toque = !ui.toque; desenhar(); },
  abrir: () => ir('REVELAR'),
  alvo: (v) => { alvo = isNaN(v) ? v : +v; erro = ''; repinta(); },
  escolher: () => ir('ESCOLHER', jogo.no === 'mira' && pedePalpite(jogo) ? { palpite: alvo } : { alvo }),
  pular: () => ir('ESCOLHER', { alvo: null }),
  maisv: (v) => { const t = vivos(jogo).length + fantasmas.length; if (Object.values(votos).reduce((a, b) => a + b, 0) < t) votos[v] = (votos[v] || 0) + 1; repinta(); },
  menos: (v) => { if (votos[v]) votos[v]--; repinta(); },
  fant: (v) => { v = +v; fantasmas = fantasmas.includes(v) ? fantasmas.filter((x) => x !== v) : [...fantasmas, v]; repinta(); },
  votar: () => ir('VOTAR', { votos, fantasmas }),
  acusar: () => ir('ACUSAR', { alvo }), empate: () => ir('ACUSAR', { alvo: null }),
  errou: () => ir('CHUTE', { acertou: false }), acertou: () => ir('CHUTE', { acertou: true }),
  espiar: (_, b) => { b.innerHTML = `<b>${h(jogo.palavra)}</b>`; },
  traco: () => ir('TRACO', { pontos: traco }), refazer: () => { traco = []; desenhar(); },
  pausa: (_, b) => { pausado = !pausado; b.textContent = pausado ? 'Retomar' : 'Pausar'; },
  mais: () => { resta += 60; pintaRelogio(); },
  copiar: (_, b) => copiar(b),
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
  const a = b.dataset.a; vigiaOcio();
  if (ACOES[a]) ACOES[a](b.dataset.v, b); else ir(a);
});
document.addEventListener('input', (e) => {
  const d = e.target.dataset;
  if (d.n !== undefined) { ui.nomes[d.n] = e.target.value; salvar(); const p = problema(); app.querySelector('.erro').textContent = p || ''; app.querySelector('[data-a=comecar]').disabled = !!p; }
});
document.addEventListener('change', (e) => {
  const d = e.target.dataset, t = e.target;
  if (d.c) { mudaCfg(d.c, t.type === 'checkbox' ? t.checked : t.value); repinta(); }
  if (d.p) { const c = cfgAtual().papeis; mudaCfg('papeis', t.checked ? [...c, d.p] : c.filter((x) => x !== d.p)); repinta(); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset?.n !== undefined) { const n = document.getElementById(`n-${+e.target.dataset.n + 1}`); n ? n.focus() : e.target.blur(); } });
// Trocou de app ou apagou a tela no meio de um segredo: cobre na hora
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (cobrir()) desenhar(); } else telaAcesa(); });
addEventListener('resize', pintaTela);

const hot = globalThis.claude?.hot;
hot?.snapshot?.(() => ({ ui, jogo }));
const comeca = (d) => { carregar(d); if (ui.tela === 'jogo' && !jogo) ui.tela = 'inicio'; vesteTema(); desenhar(); };
hot?.ready ? hot.ready(comeca) : comeca(hot?.data);
if (globalThis.navigator?.serviceWorker && document.querySelector('link[rel=manifest]')) navigator.serviceWorker.register('sw.js').catch(() => {});
