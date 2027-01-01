import { usd } from '../core/money';
import type { Rng } from '../core/rng';
import { ATTRS, MAP_IDS, ROLES, type Attr, type Choice, type Decision, type MapId, type Player, type Role, type World } from '../core/types';
import { MAP_NAME } from '../data';
import { ageOn, attrLabel, computeOvr, roleLabel, wageOf } from '../players';
import { academyOf, clamp, isLocked, LOCKED, MAX_MAIN, pay, rosterOf, round2 } from './base';
import { bestOffer, canRenew, canSell, promote, renew, renewWage, sellTo } from './market';

// Cada efeito é "op:args". O mesmo texto gera o rótulo e a ação, então a tela não pode prometer outra coisa.
//   money:n  sponsor:n  fans:n  map:id:n  energy|morale|form:quem:n  xp:quem:attr:n
//   focus:id:attr  role:id:role  salary:id:n  promote:id  sell:id:time:n  renew:id:anos
// quem = all (principal), kids (academy) ou o id do jogador.
const sign = (n: number): string => `${n < 0 ? '-' : '+'}${String(Math.abs(n)).replace('.', ',')}`;
const cash = (n: number): string => (n < 0 ? usd(n) : `+${usd(n)}`);
const STAT = { energy: 'energia', morale: 'moral', form: 'forma' } as const;
const who = (w: World, t: string): Player[] => (t === 'all' ? rosterOf(w, w.userTeam) : t === 'kids' ? academyOf(w, w.userTeam) : w.players[+t]?.teamId === w.userTeam ? [w.players[+t]!] : []);
const tail = (w: World, t: string): string => (t === 'all' ? '' : t === 'kids' ? ' na academy' : ` (${w.players[+t]?.nick ?? '?'})`);

function label(w: World, fx: string): string {
  const [op, a = '', b = '', c = ''] = fx.split(':'), p = w.players[+a], nick = p?.nick ?? '';
  switch (op) {
    case 'money': return cash(+a);
    case 'sponsor': return `${cash(+a)} por mês`;
    case 'fans': return `${sign(+a)} torcida`;
    case 'map': return `${sign(+b)} ${MAP_NAME[a as MapId]}`;
    case 'energy': case 'morale': case 'form': return `${sign(+b)} ${STAT[op]}${tail(w, a)}`;
    case 'xp': return `${sign(+c)} treino de ${attrLabel[b as Attr]}${tail(w, a)}`;
    case 'focus': return `Foco em ${attrLabel[b as Attr]} (${nick})`;
    case 'role': return `${nick} vira ${roleLabel[b as Role]}, OVR ${p!.ovr} para ${computeOvr(b as Role, p!.attrs)}`;
    case 'salary': return `Salário de ${nick}: ${usd(+b)}`;
    case 'promote': return `${nick} sobe, salário ${usd(Math.max(p!.salary, wageOf({ ...p!, squad: 'main' })))}`;
    case 'sell': return `+${usd(+c)}, ${nick} sai`;
    case 'renew': return `+${b} ${b === '1' ? 'ano' : 'anos'}, salário ${usd(renewWage(w, p!, +b))}`;
    default: return '';
  }
}
/** Devolve o motivo se o efeito não cabe mais. */
function run(w: World, fx: string, title: string): string | undefined {
  const [op, a = '', b = '', c = ''] = fx.split(':'), t = w.teams[w.userTeam]!, p = w.players[+a];
  switch (op) {
    case 'money': pay(w, t.id, +a, title); return;
    case 'sponsor': t.sponsor = Math.max(0, t.sponsor + +a); return;
    case 'fans': t.fans = clamp(t.fans + +a, 0, 100); return;
    case 'map': t.maps[a as MapId] = clamp(t.maps[a as MapId] + +b, 0, 99); return;
    case 'energy': case 'morale': for (const x of who(w, a)) x[op] = clamp(x[op] + +b, 0, 100); return;
    case 'form': for (const x of who(w, a)) x.form = clamp(x.form + +b, -5, 5); return;
    case 'xp': for (const x of who(w, a)) x.xp[b as Attr] = (x.xp[b as Attr] ?? 0) + +c; return;
    case 'focus': for (const x of who(w, a)) x.focus = b as Attr; return;
    case 'role': for (const x of who(w, a)) { x.role = b as Role; x.ovr = computeOvr(x.role, x.attrs); x.pot = Math.max(x.pot, x.ovr); } return;
    case 'salary': for (const x of who(w, a)) x.salary = +b; return;
    case 'promote': { const r = promote(w, +a); return r.ok ? undefined : r.why; }
    case 'sell': { const r = p ? sellTo(w, p, +b, +c) : undefined; return !r ? 'Jogador não encontrado' : r.ok ? undefined : r.why; }
    case 'renew': { const r = renew(w, +a, +b as 1 | 2 | 3); return r.ok ? undefined : r.why; }
  }
  return;
}

// ---------- tipos de decisão ----------
/** [rótulo, detalhe, efeitos, frase depois de escolher] */
type Opt = [string, string, string[], string];
interface Draft { title: string; opts: Opt[]; data?: Record<string, number | string> }
interface Ctx { w: World; rng: Rng; five: Player[]; kids: Player[]; /** unidade de dinheiro do tamanho do clube */ u: number; rich: (n: number) => boolean; weak: MapId; staff: number }

/** Próximo adversário já marcado. */
function rival(w: World): { id: number; name: string; days: number } | null {
  let best: { id: number; name: string; days: number } | null = null;
  for (const e of w.events) if (e.status !== 'done') for (const s of e.series) {
    if (s.winner !== undefined || s.day < w.day || (s.a !== w.userTeam && s.b !== w.userTeam)) continue;
    const id = s.a === w.userTeam ? s.b : s.a, t = w.teams[id];
    if (t && (!best || s.day - w.day < best.days)) best = { id, name: t.name, days: s.day - w.day };
  }
  return best;
}
const mean = (p: Player[], k: 'energy' | 'morale'): number => p.reduce((s, x) => s + x[k], 0) / Math.max(1, p.length);
const weakest = (p: Player): Attr => ATTRS.filter((k) => k !== 'awp' || p.role === 'AWP').sort((a, b) => p.attrs[a] - p.attrs[b])[0]!;

const KINDS = {
  prep: { every: 3, w: (c: Ctx) => { const r = rival(c.w); return r ? (r.days <= 5 ? 12 : 4) : 0; }, make: ({ w, rng, staff, weak }: Ctx): Draft | null => {
    const r = rival(w); if (!r) return null;
    const his = w.teams[r.id]!.maps, best = [...w.pool.active].sort((a, b) => his[b] - his[a])[0]!, map = rng.chance(0.6) ? best : weak, n = 2 + staff;
    return { title: `Como preparar o jogo contra ${r.name}?`, data: { map, rival: r.id }, opts: [
      [`Treinar ${MAP_NAME[map]}`, map === best ? `É o mapa mais forte de ${r.name}.` : 'É o seu mapa mais fraco.', [`map:${map}:${n}`, 'energy:all:-8'], `O time passou o dia em ${MAP_NAME[map]}.`],
      ['Estudar os jogos', `Ver rounds antigos de ${r.name}, sem servidor.`, [`map:${map}:${Math.ceil(n / 2)}`, 'xp:all:util:0.1'], `O time estudou ${r.name} e anotou os hábitos.`],
      ['Chegar descansado', 'Dia livre antes do jogo.', ['energy:all:12', 'morale:all:3'], 'O time tirou o dia para descansar.'],
    ] };
  } },
  rest: { every: 7, w: (c: Ctx) => (mean(c.five, 'energy') < 75 ? 8 : 2), make: ({ five }: Ctx): Draft => ({ title: mean(five, 'energy') < 75 ? 'O time está cansado. O que fazer hoje?' : 'O dia está livre. O que fazer?', opts: [
    ['Folga geral', 'Ninguém liga o PC.', ['energy:all:15', 'morale:all:3', 'form:all:-0.3'], 'Folga dada. O time volta mais leve.'],
    ['Treino leve', 'Mira e conversa.', ['energy:all:4', 'xp:all:fire:0.1'], 'Treino curto e bem feito.'],
    ['Treino pesado', 'Dez horas de servidor.', ['energy:all:-14', 'xp:all:fire:0.3', 'xp:all:trade:0.2'], 'Treino longo. O time sentiu, mas evoluiu.'],
  ] }) },
  roles: { every: 40, w: () => 4, make: ({ five, rng, weak }: Ctx): Draft | null => {
    const pairs = five.flatMap((a, i) => five.slice(i + 1).filter((b) => b.role === a.role).map((b) => [a, b] as const)); if (!pairs.length) return null;
    const [a, b] = rng.pick(pairs), to = ROLES.filter((r) => r !== a.role && r !== 'AWP' && r !== 'IGL').sort((x, y) => computeOvr(y, b.attrs) - computeOvr(x, b.attrs))[0]!;
    return { title: `${a.nick} e ${b.nick} jogam na mesma função. Como resolver?`, data: { player: a.id, other: b.id }, opts: [
      [`Prioridade para ${a.nick}`, `${b.nick} cede espaço no mapa.`, [`morale:${a.id}:8`, `morale:${b.id}:-8`], `${a.nick} fica com as posições principais.`],
      [`${b.nick} muda de função`, `Passa a jogar de ${roleLabel[to]}.`, [`role:${b.id}:${to}`, `morale:${b.id}:-3`], `${b.nick} agora joga de ${roleLabel[to]}.`],
      ['Dividir por mapa', 'Cada um manda em alguns mapas. Dá trabalho.', [`map:${weak}:-2`, `morale:${a.id}:2`, `morale:${b.id}:2`], 'Os dois vão revezar a função.'],
    ] };
  } },
  kid: { every: 30, w: (c: Ctx) => (c.kids.length ? 5 : 0), make: ({ w, kids, five }: Ctx): Draft | null => {
    const k = kids[0]; if (!k) return null;
    const up = !isLocked(w, w.userTeam) && rosterOf(w, w.userTeam).length < MAX_MAIN, low = five.at(-1);
    return { title: `${k.nick}, ${ageOn(k, w.day)} anos, pede uma chance. E agora?`, data: { player: k.id }, opts: [
      ...(up ? [['Subir para o principal', low ? `OVR ${k.ovr}. O pior do time hoje tem ${low.ovr}.` : `OVR ${k.ovr}.`, [`promote:${k.id}`, ...(low ? [`morale:${low.id}:-5`] : [])], `${k.nick} sobe para o time principal.`] as Opt] : []),
      ['Treinar com o time', 'Uma semana junto com o principal.', [`xp:${k.id}:fire:0.5`, `xp:${k.id}:util:0.5`, 'energy:all:-3'], `${k.nick} treinou com o time principal.`],
      ['Pedir calma', 'Ainda é cedo.', [`morale:${k.id}:-8`, `energy:${k.id}:5`], `${k.nick} segue na academy.`],
    ] };
  } },
  offer: { every: 25, w: () => 2, make: ({ w, rng, five }: Ctx): Draft | null => {
    const all = rosterOf(w, w.userTeam).filter((p) => canSell(w, p).ok && five.length >= 5), p = all.length ? rng.pick(all) : undefined, o = p && bestOffer(w, p); if (!p || !o) return null;
    const price = round2(Math.min(o.price * rng.range(1, 1.2), w.teams[o.team]!.money)), raise = round2(Math.max(p.salary, wageOf(p)) * 1.2);
    return { title: `${w.teams[o.team]!.name} oferece ${usd(price)} por ${p.nick}. Vende?`, data: { player: p.id, team: o.team, price }, opts: [
      ['Vender', `OVR ${p.ovr}. O dinheiro entra hoje.`, [`sell:${p.id}:${o.team}:${price}`], `${p.nick} vai para ${w.teams[o.team]!.name}.`],
      ['Recusar com aumento', 'Mostra que o time conta com o jogador.', [`salary:${p.id}:${raise}`, `morale:${p.id}:10`], `${p.nick} fica, com salário maior.`],
      ['Só recusar', 'Nada muda no contrato.', [`morale:${p.id}:-6`], `Proposta recusada. ${p.nick} fica.`],
    ] };
  } },
  sponsor: { every: 60, w: () => 3, make: ({ u }: Ctx): Draft => ({ title: 'Uma marca quer entrar na camisa. Qual acordo?', opts: [
    ['Dinheiro agora', 'Muitas gravações esta semana.', [`money:${u * 4}`, 'energy:all:-8'], 'Acordo fechado. O dinheiro já entrou.'],
    ['Valor por mês', 'Menos agora, mais no longo prazo.', [`sponsor:${round2(u * 0.4)}`, 'energy:all:-4'], 'A marca entra no patrocínio mensal.'],
    ['Recusar', 'A torcida não gosta dessa marca.', ['fans:2'], 'Você recusou a marca, e a torcida gostou.'],
  ] }) },
  fans: { every: 21, w: () => 3, make: ({ u }: Ctx): Draft => ({ title: 'A torcida pede um encontro com o time. Faz?', opts: [
    ['Evento grande', 'Aluguel, palco e um dia inteiro.', [`money:${-u}`, 'fans:3', 'energy:all:-8'], 'Casa cheia. A torcida cresceu.'],
    ['Encontro pequeno', 'Duas horas na sede.', ['fans:1', 'energy:all:-3'], 'Encontro simples, e a torcida gostou.'],
    ['Deixar para depois', 'O time treina em paz.', ['fans:-1', 'energy:all:3'], 'O encontro ficou para outro dia.'],
  ] }) },
  psych: { every: 21, w: (c: Ctx) => (mean(c.five, 'morale') < 55 ? 7 : 2), make: ({ u }: Ctx): Draft => ({ title: 'A comissão sugere apoio de psicologia do esporte. Contrata?', opts: [
    ['Semana completa', 'Conversa em grupo e individual.', [`money:${-u}`, 'morale:all:12'], 'Semana feita. O clima melhorou.'],
    ['Uma sessão em grupo', 'Mais barato, efeito menor.', [`money:${-round2(u * 0.4)}`, 'morale:all:5'], 'A sessão em grupo ajudou.'],
    ['Usar o dia no servidor', 'Guarda o dinheiro e treina.', ['xp:all:trade:0.2', 'morale:all:-3'], 'O dia foi de treino.'],
  ] }) },
  bootcamp: { every: 45, w: (c: Ctx) => (c.rich(c.u * 3) ? 3 : 0), make: ({ u, weak, staff }: Ctx): Draft => ({ title: 'Fazer um bootcamp antes dos próximos jogos?', data: { map: weak }, opts: [
    ['Bootcamp completo', `Foco em ${MAP_NAME[weak]} e jogadas de time.`, [`money:${-u * 3}`, `map:${weak}:${5 + staff}`, 'xp:all:util:0.4', 'energy:all:-15'], 'Bootcamp pesado. O time sai mais pronto.'],
    ['Versão curta', 'Três dias na sede.', [`money:${-u}`, `map:${weak}:3`, 'energy:all:-6'], `Três dias bem usados em ${MAP_NAME[weak]}.`],
    ['Cada um em casa', 'Sem gasto e com descanso.', ['energy:all:8', 'morale:all:2'], 'O time ficou em casa e descansou.'],
  ] }) },
  media: { every: 14, w: () => 3, make: ({ u, five, rng }: Ctx): Draft | null => {
    const p = five.length ? rng.pick(five.slice(0, 3)) : undefined; if (!p) return null;
    return { title: `Um canal quer gravar o dia a dia com ${p.nick}. Libera?`, data: { player: p.id }, opts: [
      ['Gravar com o time todo', 'Rende mais e cansa todo mundo.', [`money:${u}`, 'fans:2', 'energy:all:-7'], 'Gravação feita com o time todo.'],
      [`Só com ${p.nick}`, 'O resto treina.', ['fans:1', `energy:${p.id}:-8`], `${p.nick} gravou, e o resto treinou.`],
      ['Dizer não', 'Foco no jogo.', ['form:all:0.3', 'fans:-1'], 'Nada de câmera hoje. Foco no jogo.'],
    ] };
  } },
  contract: { every: 10, w: () => 9, make: ({ w }: Ctx): Draft | null => {
    const p = rosterOf(w, w.userTeam).filter((x) => x.contractEnd - w.day <= 120 && canRenew(w, x).ok).sort((a, b) => a.contractEnd - b.contractEnd)[0]; if (!p) return null;
    const left = Math.max(0, p.contractEnd - w.day);
    return { title: `O contrato de ${p.nick} acaba em ${left} ${left === 1 ? 'dia' : 'dias'}. Renova?`, data: { player: p.id }, opts: [
      ['Renovar por 1 ano', 'Salário maior, menos risco.', [`renew:${p.id}:1`], `${p.nick} renova por um ano.`],
      ['Renovar por 3 anos', 'Salário menor, compromisso longo.', [`renew:${p.id}:3`], `${p.nick} renova por três anos.`],
      ['Esperar', 'Pode sair de graça no fim.', [`morale:${p.id}:-5`], `A conversa com ${p.nick} ficou para depois.`],
    ] };
  } },
  gear: { every: 60, w: (c: Ctx) => (c.rich(c.u * 2) ? 2 : 0), make: ({ u }: Ctx): Draft => ({ title: 'Os PCs da sede estão velhos. Troca?', opts: [
    ['Trocar tudo', 'Máquinas novas para os cinco.', [`money:${-u * 2}`, 'form:all:0.8', 'morale:all:5'], 'PCs novos na sede.'],
    ['Trocar só os monitores', 'Resolve o pior.', [`money:${-round2(u * 0.7)}`, 'form:all:0.3'], 'Monitores novos na sede.'],
    ['Aguentar mais um pouco', 'O dinheiro fica no caixa.', ['morale:all:-4'], 'Os PCs antigos ficam por mais um tempo.'],
  ] }) },
  scrim: { every: 9, w: () => 5, make: ({ w, rng }: Ctx): Draft | null => {
    const me = w.teams[w.userTeam]!, c = Object.values(w.teams).filter((t) => t.id !== me.id && t.rank < me.rank + 15 && t.rank >= me.rank - 30); if (!c.length) return null;
    const t = rng.pick(c), map = rng.pick(w.pool.active);
    return { title: `${t.name} chama para um treino em ${MAP_NAME[map]}. Aceita?`, data: { map, team: t.id }, opts: [
      ['Jogar sério', 'Mostra suas jogadas e aprende mais.', [`map:${map}:3`, 'xp:all:trade:0.2', 'energy:all:-7'], `Treino forte contra ${t.name}.`],
      ['Testar jogadas novas', 'Menos mapa, mais utilitária.', [`map:${map}:1`, 'xp:all:util:0.3', 'energy:all:-5'], `O time testou jogadas contra ${t.name}.`],
      ['Recusar', 'Treino fechado e mais calmo.', ['energy:all:4'], `O treino com ${t.name} não aconteceu.`],
    ] };
  } },
  showmatch: { every: 30, w: () => 2, make: ({ u }: Ctx): Draft => ({ title: 'Convite para um jogo de exibição. Vai?', opts: [
    ['Ir pelo cachê', 'Viagem rápida.', [`money:${u * 2}`, 'energy:all:-10'], 'Jogo feito e cachê no caixa.'],
    ['Doar o cachê', 'Mesma viagem, outra imagem.', ['fans:3', 'morale:all:4', 'energy:all:-10'], 'O cachê foi doado, e a torcida aplaudiu.'],
    ['Ficar em casa', 'Dia normal.', ['energy:all:3'], 'O time ficou em casa.'],
  ] }) },
  stream: { every: 21, w: () => 2, make: ({ u }: Ctx): Draft => ({ title: 'O time quer fazer mais lives. Qual é a regra?', opts: [
    ['Live liberada', 'Mais público e menos sono.', [`money:${round2(u * 0.6)}`, 'fans:2', 'energy:all:-6', 'form:all:-0.3'], 'Lives liberadas esta semana.'],
    ['Um dia por semana', 'Meio-termo.', ['fans:1', 'energy:all:-2'], 'Live só uma vez por semana.'],
    ['Sem live', 'Só treino até o próximo jogo.', ['form:all:0.4', 'morale:all:-4'], 'Sem live por enquanto.'],
  ] }) },
  drill: { every: 10, w: () => 4, make: ({ five, rng }: Ctx): Draft | null => {
    const p = five.length ? rng.pick(five) : undefined; if (!p) return null; const a = weakest(p);
    return { title: `Onde focar o treino individual de ${p.nick}?`, data: { player: p.id }, opts: [
      [`Corrigir ${attrLabel[a]}`, `Hoje está em ${p.attrs[a]}, o ponto mais fraco.`, [`focus:${p.id}:${a}`, `xp:${p.id}:${a}:0.4`, `energy:${p.id}:-5`], `${p.nick} vai focar em ${attrLabel[a]}.`],
      ['Afiar a mira', `Poder de fogo está em ${p.attrs.fire}.`, [`focus:${p.id}:fire`, `xp:${p.id}:fire:0.3`, `energy:${p.id}:-5`], `${p.nick} vai focar em poder de fogo.`],
      ['Treinar com o grupo', 'Sem foco individual hoje.', [`morale:${p.id}:3`, 'xp:all:trade:0.1'], `${p.nick} treinou com o grupo.`],
    ] };
  } },
  travel: { every: 14, w: (c: Ctx) => (c.w.events.some((e) => e.status !== 'done' && e.start - c.w.day <= 10 && e.teams.includes(c.w.userTeam)) ? 7 : 0), make: ({ w, u }: Ctx): Draft | null => {
    const e = w.events.find((x) => x.status !== 'done' && x.start - w.day <= 10 && x.teams.includes(w.userTeam)); if (!e) return null;
    return { title: `Como cuidar da logística de ${e.cal.name}?`, opts: [
      ['Chegar antes', 'Mais dias para dormir e treinar no local.', [`money:${-u}`, 'energy:all:10', 'form:all:0.3'], 'O time se instalou com folga.'],
      ['Plano normal', 'Chega na véspera.', [`money:${-round2(u * 0.3)}`, 'energy:all:3'], 'Tudo dentro do plano.'],
      ['O mais barato', 'Conexão longa e quarto dividido.', ['energy:all:-6', 'morale:all:-3'], 'Saiu barato, mas cansou.'],
    ] };
  } },
  talk: { every: 12, w: (c: Ctx) => (c.five.some((p) => p.morale < 50) ? 7 : 0), make: ({ five }: Ctx): Draft | null => {
    const p = [...five].sort((a, b) => a.morale - b.morale)[0]; if (!p || p.morale >= 50) return null; const raise = round2(p.salary * 1.1);
    return { title: `${p.nick} está com a moral em ${Math.round(p.morale)}. Como agir?`, data: { player: p.id }, opts: [
      ['Conversar a sós', 'Ouvir e ajustar o papel no time.', [`morale:${p.id}:10`, 'energy:all:-2'], `A conversa com ${p.nick} foi boa.`],
      ['Dar aumento', 'Custa todo mês.', [`salary:${p.id}:${raise}`, `morale:${p.id}:18`], `${p.nick} recebe aumento.`],
      ['Cobrar resultado', 'Pode acordar ou afundar.', [`form:${p.id}:0.8`, `morale:${p.id}:-6`], `${p.nick} ouviu a cobrança.`],
    ] };
  } },
  camp: { every: 30, w: (c: Ctx) => (c.kids.length ? 3 : 0), make: ({ u }: Ctx): Draft => ({ title: 'A academy pede mais atenção este mês. Investe?', opts: [
    ['Torneio de base', 'Jogos de verdade para a base.', [`money:${-u}`, 'xp:kids:fire:0.6', 'xp:kids:open:0.5', 'morale:kids:5'], 'A base jogou um torneio e aprendeu.'],
    ['Aula com o principal', 'O time ajuda a base por dois dias.', ['xp:kids:util:0.5', 'energy:all:-5'], 'O time principal deu aula para a base.'],
    ['Manter o plano', 'Nada muda na rotina.', ['morale:kids:-3'], 'A academy segue o plano normal.'],
  ] }) },
  merch: { every: 60, w: (c: Ctx) => (c.w.teams[c.w.userTeam]!.fans >= 3 ? 2 : 0), make: ({ u }: Ctx): Draft => ({ title: 'Chegou a proposta da camisa nova. Qual modelo?', opts: [
    ['Edição limitada', 'Preço alto, estoque pequeno.', [`money:${round2(u * 1.5)}`, 'fans:-2'], 'A edição limitada acabou rápido.'],
    ['Preço popular', 'Quase sem lucro, mais camisa na rua.', [`money:${round2(u * 0.3)}`, 'fans:2'], 'Muita gente comprou a camisa nova.'],
  ] }) },
  pool: { every: 20, w: () => 4, make: ({ w, weak, staff }: Ctx): Draft | null => {
    const maps = w.teams[w.userTeam]!.maps, top = [...w.pool.active].sort((a, b) => maps[b] - maps[a])[0]!; if (top === weak) return null;
    return { title: 'Qual mapa puxar nos treinos da semana?', data: { map: weak, top }, opts: [
      [`Levantar ${MAP_NAME[weak]}`, `Hoje está em ${Math.round(maps[weak])}, o pior.`, [`map:${weak}:${3 + staff}`, `map:${top}:-1`], `A semana foi de ${MAP_NAME[weak]}.`],
      [`Afiar ${MAP_NAME[top]}`, `Hoje está em ${Math.round(maps[top])}, o melhor.`, [`map:${top}:${1 + staff}`, `map:${weak}:-1`], `A semana foi de ${MAP_NAME[top]}.`],
    ] };
  } },
} satisfies Record<string, { every: number; w: (c: Ctx) => number; make: (c: Ctx) => Draft | null }>;
export type DecisionKind = keyof typeof KINDS;
export const DECISION_KINDS = Object.keys(KINDS) as DecisionKind[];

function ctxOf(w: World, rng: Rng): Ctx {
  const t = w.teams[w.userTeam]!, maps = w.pool.active.length ? w.pool.active : MAP_IDS;
  return { w, rng, five: rosterOf(w, t.id).slice(0, 5), kids: academyOf(w, t.id), u: Math.max(1500, round2(t.sponsor * 0.1)), rich: (n) => t.money > n * 2, weak: [...maps].sort((a, b) => t.maps[a] - t.maps[b])[0]!, staff: t.facilities.staff };
}
/** Monta um tipo certo de decisão, ou null se ele não cabe agora. Não entra em w.decisions. */
export function buildDecision(w: World, kind: DecisionKind, rng: Rng): Decision | null {
  if (!w.teams[w.userTeam]) return null;
  const d = KINDS[kind].make(ctxOf(w, rng)); if (!d) return null;
  const data: Decision['data'] = { kind, ...d.data };
  const choices = d.opts.map(([text, detail, fx, say], i): Choice => { const id = 'abc'[i]!; data[`fx.${id}`] = fx.join(';'); data[`say.${id}`] = say; return { id, label: text, detail, effect: fx.map((f) => label(w, f)).join(', ') }; });
  w.flags[`dec.${kind}`] = w.day;
  return { id: `d${w.nextId++}`, day: w.day, title: d.title, choices, data };
}
/** Sorteia a decisão do dia. Quem chama põe em w.decisions. */
export function makeDecision(w: World, rng: Rng): Decision | null {
  if (!w.teams[w.userTeam]) return null;
  const c = ctxOf(w, rng), open = new Set(w.decisions.map((d) => d.data.kind));
  let left = DECISION_KINDS.filter((k) => !open.has(k) && w.day - Number(w.flags[`dec.${k}`] ?? -999) >= KINDS[k].every && KINDS[k].w(c) > 0);
  while (left.length) { const k = rng.weighted(left, (x) => KINDS[x].w(c)), d = buildDecision(w, k, rng); if (d) return d; left = left.filter((x) => x !== k); }
  return null;
}
/** Faz o que o rótulo prometeu. Se um negócio não cabe mais, nada muda. */
export function applyDecision(w: World, decisionId: string, choiceId: string, _rng?: Rng): string {
  const i = w.decisions.findIndex((d) => d.id === decisionId), d = w.decisions[i]; if (!d) return 'Essa decisão já passou.';
  const fx = d.data[`fx.${choiceId}`]; if (fx === undefined) return 'Essa opção não existe.';
  w.decisions.splice(i, 1);
  const all = String(fx).split(';').filter(Boolean), about = d.data.player;
  if (about !== undefined && w.players[+about]?.teamId !== w.userTeam) return 'O jogador já saiu do time, então nada mudou.';
  // O passo que pode falhar vem primeiro na lista.
  for (const f of all) { const why = run(w, f, d.title.replace(/[.?].*$/, '')); if (why) return why === LOCKED ? 'O elenco travou, então nada mudou.' : `Nada mudou. ${why}.`; }
  return String(d.data[`say.${choiceId}`]);
}
