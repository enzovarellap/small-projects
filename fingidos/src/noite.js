// Resolução da noite. Ordem fixa: trancar > armar > visitar > atacar > proteger > morrer > roubar > informar.
import { PAPEIS, ids } from './dados.js';

export const nomePapel = (p) => PAPEIS[p].nome;

// O que a mesa vê quando o papel de alguém é revelado. Louco aparece como o papel que achava ter.
export function exibicao(s, p, { oculto = false } = {}) {
  if (oculto) return null;
  if (s.culpados[p.id]) return { papel: s.culpados[p.id], time: 'impostor' };
  return { papel: p.papel, time: p.time };
}

export function resolverNoite(s, rng) {
  const P = s.jogadores, vivos = P.filter((p) => p.vivo), nome = (id) => P[id].nome;
  const calma = s.noite === 1 && s.cfg.noiteCalma;
  const log = [], notas = {}, visitas = {}; // visitas[id] = casa visitada
  const nota = (id, t) => (notas[id] ||= []).push(t);
  const alvoDe = (p) => s.acoes[p.id]?.poder ?? null;
  const temUso = (p) => p.usos === null || p.usos > 0;
  const quer = (p) => alvoDe(p) !== null && temUso(p);
  s.culpados = {}; s.votosExtra = {};

  // 1. Polícia tranca. Polícia não é trancada nem cai em armadilha, para não criar paradoxo.
  const presos = new Set();
  for (const p of vivos) if (p.papel === 'policia' && !p.louco && quer(p)) presos.add(alvoDe(p));
  const trancado = (p) => presos.has(p.id) && p.papel !== 'policia';

  // 2. Armadilhas
  const armadas = new Set();
  for (const p of vivos) if (p.papel === 'armadilheiro' && !p.louco && quer(p) && !trancado(p)) armadas.add(alvoDe(p));

  // 3. Visitas. Impostor usa o poder de longe. O Louco sai de casa como qualquer um.
  for (const p of vivos) {
    const r = PAPEIS[p.papel];
    if (p.time !== 'impostor' && r.visita && quer(p) && !trancado(p) && alvoDe(p) !== p.id && !(calma && r.ataca)) visitas[p.id] = alvoDe(p);
  }

  // 4. Impostores: maioria decide a vítima. Empate: vale a última escolha. Só um deles sai para atacar.
  let vitima = null, matador = null;
  if (!calma) {
    const votos = {};
    for (const p of vivos) {
      const m = s.acoes[p.id]?.mira ?? null;
      if (p.time !== 'impostor' || trancado(p) || m === null) continue;
      votos[m] = (votos[m] || 0) + 1;
      if (vitima === null || votos[m] >= votos[vitima]) vitima = m;
    }
    if (vitima !== null) {
      matador = vivos.filter((p) => p.time === 'impostor' && !trancado(p) && s.acoes[p.id]?.mira === vitima).at(-1);
      visitas[matador.id] = vitima;
    }
  }
  const pego = (p) => visitas[p.id] !== undefined && armadas.has(visitas[p.id]) && !['policia', 'armadilheiro'].includes(p.papel);
  // matador com papel de Armadilheiro/Polícia também cai: a imunidade é do ofício, não da faca
  const facaPresa = (p) => armadas.has(visitas[p.id]);

  // funcionou = o poder teve efeito real
  const livre = (p) => quer(p) && !trancado(p) && (p.time === 'impostor' || !pego(p));
  const funcionou = (p) => livre(p) && !p.louco;

  // 5. Ataques e proteções
  const facas = []; // {de, alvo}
  if (matador && !facaPresa(matador)) facas.push({ de: matador.id, alvo: vitima });
  for (const p of vivos) if (!calma && PAPEIS[p.papel].ataca && funcionou(p)) facas.push({ de: p.id, alvo: alvoDe(p) });
  const curados = new Set(vivos.filter((p) => p.papel === 'medico' && funcionou(p)).map(alvoDe));
  const coletes = new Set(vivos.filter((p) => p.papel === 'sobrevivente' && funcionou(p) && alvoDe(p) === p.id).map((p) => p.id));

  const mortes = new Map(); // id -> causa
  for (const f of facas) if (!curados.has(f.alvo) && !coletes.has(f.alvo)) mortes.set(f.alvo, 'ataque');
  for (const p of vivos) {
    if (p.papel === 'bombardeiro' && funcionou(p)) {
      if (alvoDe(p) !== p.id) { if (!s.bombas.includes(alvoDe(p))) s.bombas.push(alvoDe(p)); }
      else if (!calma) { for (const b of s.bombas) if (P[b].vivo) mortes.set(b, 'explosão'); log.push(`${p.nome} detonou ${s.bombas.length} dinamite(s).`); s.bombas = []; }
    }
    if (p.papel === 'feiticeiro' && funcionou(p) && !calma && s.acoes[p.id].palpite) {
      const a = P[alvoDe(p)], chute = s.acoes[p.id].palpite;
      if (chute === a.papel || (chute === 'louco' && a.louco)) { mortes.set(a.id, 'raio'); p.acertos++; log.push(`${p.nome} acertou o papel de ${a.nome}.`); }
      else { mortes.set(p.id, 'raio'); log.push(`${p.nome} errou o papel de ${a.nome} e o raio voltou.`); }
    }
    if (p.papel === 'assombrador' && funcionou(p)) p.vela = alvoDe(p);
  }
  if (s.maldicao !== null && P[s.maldicao].vivo) mortes.set(s.maldicao, 'maldição');
  s.maldicao = null;

  // 6. Faxineiro e Culpador mexem no que a mesa vai ver
  const ocultos = new Set();
  for (const p of vivos) {
    if (p.papel === 'faxineiro' && funcionou(p)) ocultos.add(alvoDe(p));
    if (p.papel === 'culpador' && funcionou(p)) s.culpados[alvoDe(p)] = rng.escolher(ids('impostor'));
  }

  // 7. Bilhetes. Os do Louco são sorteados às cegas: podem até acertar, então nem ele nem a mesa podem só inverter.
  const outros = (p) => vivos.filter((o) => o.id !== p.id);
  for (const p of vivos) {
    const r = p.papel, a = alvoDe(p), A = a === null ? null : nome(a);
    if (p === matador) {
      if (facaPresa(p)) nota(p.id, `Você foi atacar ${nome(vitima)} e caiu numa armadilha. O ataque falhou.`);
      else if (!mortes.has(vitima)) nota(p.id, `Você atacou ${nome(vitima)}, mas a pessoa escapou.`);
      else nota(p.id, `Você atacou ${nome(vitima)}.`);
    }
    if (trancado(p)) { nota(p.id, 'A Polícia trancou você em casa. Nada do que você tentou funcionou.'); continue; }
    if (a === null) { nota(p.id, 'Você não usou seu poder.'); continue; }
    if (!temUso(p)) { nota(p.id, 'Seu poder já acabou. Ninguém percebeu.'); continue; }
    if (p.time !== 'impostor' && pego(p)) { nota(p.id, `Você foi até a casa de ${A} e caiu numa armadilha. Seu poder não funcionou.`); continue; }
    const L = p.louco;
    if (r === 'vigia') {
      const n = L ? rng.escolher([0, 1, 1, 2]) : Object.entries(visitas).filter(([id, c]) => c === a && +id !== p.id).length;
      nota(p.id, n === 0 ? `Ninguém visitou ${A}.` : n === 1 ? `Uma pessoa visitou ${A}.` : `${n} pessoas visitaram ${A}.`);
    } else if (r === 'investigador') {
      const ino = ids('inocente').filter((x) => s.cfg.papeis.includes(x)), mau = [...ids('impostor'), ...(s.cfg.neutros ? ids('neutro').filter((x) => s.cfg.papeis.includes(x)) : [])];
      const real = L ? rng.escolher(rng.chance(0.5) ? ino : mau) : P[a].papel;
      const falso = rng.escolher(ids('inocente').includes(real) ? mau : ino);
      nota(p.id, `${A} é ${rng.embaralhar([real, falso]).map(nomePapel).join(' ou ')}.`);
    } else if (r === 'rastreador') {
      const casa = L ? rng.escolher([null, ...outros(p).filter((o) => o.id !== a).map((o) => o.id)]) : visitas[a] ?? null;
      nota(p.id, casa === null ? `${A} não saiu de casa.` : `${A} foi até a casa de ${nome(casa)}.`);
    } else if (r === 'armadilheiro') {
      const n = L ? (rng.chance(0.3) ? 1 : 0) : Object.entries(visitas).filter(([id, c]) => c === a && +id !== p.id && (P[id] === matador ? facaPresa(P[id]) : pego(P[id]))).length;
      nota(p.id, n ? `Sua armadilha na casa de ${A} pegou ${n === 1 ? 'alguém' : n + ' pessoas'}.` : `Sua armadilha na casa de ${A} ficou vazia.`);
    } else if (r === 'medico') {
      nota(p.id, mortes.has(a) ? `Você cuidou de ${A}, mas não adiantou.` : !L && facas.some((f) => f.alvo === a) ? `Atacaram ${A}. Você salvou a pessoa.` : `Você cuidou de ${A}. A noite foi tranquila.`);
    } else if (r === 'policia') nota(p.id, `Você trancou ${A} em casa.`);
    else if (r === 'dedoduro') { nota(p.id, `Você dedurou ${A}.`); }
    else if (r === 'provocador') { nota(p.id, `Você espalhou fofoca sobre ${A}.`); if (!L) s.votosExtra[a] = (s.votosExtra[a] || 0) + 2; }
    else if (r === 'faxineiro') nota(p.id, mortes.has(a) ? `Você apagou o rastro de ${A}.` : `${A} não morreu. Nada para limpar.`);
    else if (r === 'culpador') nota(p.id, `Se ${A} sair hoje, vai parecer Impostor.`);
    else if (r === 'sobrevivente') nota(p.id, a !== p.id ? 'Você não usou colete.' : `Você vestiu o colete.${facas.some((f) => f.alvo === p.id) ? ' Ele parou um ataque.' : ''} Restam ${p.usos - 1}.`);
    else if (PAPEIS[r].ataca) nota(p.id, calma ? 'A primeira noite é calma. Ninguém ataca.' : mortes.has(a) ? `Você atacou ${A}.` : `Você atacou ${A}, mas a pessoa escapou.`);
    else if (r === 'bombardeiro') nota(p.id, a === p.id ? (calma ? 'A primeira noite é calma. Nada explode.' : 'Você detonou tudo.') : `Dinamite plantada na casa de ${A}. Total: ${s.bombas.length}.`);
    else if (r === 'assombrador') nota(p.id, `A vela está na casa de ${A}.`);
    else if (r === 'feiticeiro') nota(p.id, !s.acoes[p.id].palpite ? 'Você segurou o raio.' : calma ? 'A primeira noite é calma. O raio não caiu.' : `O raio acertou ${A}. Acertos: ${p.acertos} de 2.`);
  }

  // 8. História para o fim da partida
  for (const p of vivos) {
    if (visitas[p.id] !== undefined && p !== matador) log.push(`${p.nome} (${p.louco ? 'Louco' : nomePapel(p.papel)}) visitou ${nome(visitas[p.id])}.`);
    else if (p.time === 'impostor' && quer(p)) log.push(`${p.nome} (Impostor) usou ${nomePapel(p.papel)} em ${nome(alvoDe(p))}.`);
    if (trancado(p)) log.push(`${p.nome} ficou trancado em casa.`);
    if (p.papel === 'sobrevivente' && quer(p) && alvoDe(p) === p.id) log.push(`${p.nome} vestiu um colete.`);
    const m = s.acoes[p.id]?.mira ?? null;
    if (p.time !== 'impostor' && m !== null) { p.palpites++; if (P[m].time !== 'inocente') p.faro++; }
  }
  if (matador) log.push(`${matador.nome} (Impostor) foi atacar ${nome(vitima)}.`);

  // 9. Dedo-duro fala antes das mortes valerem, com o papel que a mesa enxerga
  const noticias = [];
  for (const p of vivos) if (p.papel === 'dedoduro' && funcionou(p) && !mortes.has(alvoDe(p))) {
    const a = P[alvoDe(p)];
    noticias.push({ tipo: 'dedo', id: a.id, papel: a.papel, time: a.time });
  }

  // 10. Gasta usos (o Louco também gasta, senão perceberia)
  for (const p of vivos) if (p.usos !== null && livre(p) && !(p.papel === 'sobrevivente' && alvoDe(p) !== p.id)) p.usos--;

  // 11. Mortes e roubo
  const roubos = facas.filter((f) => P[f.de].papel === 'ladrao' && mortes.get(f.alvo) === 'ataque' && !mortes.has(f.de) && P[f.alvo].papel !== 'ladrao');
  const roubados = new Set(roubos.map((f) => f.alvo));
  for (const [id, causa] of mortes) {
    const p = P[id];
    p.vivo = false; p.saiu = { quando: `noite ${s.noite}`, causa };
    p.exibido = exibicao(s, p, { oculto: ocultos.has(id) || roubados.has(id) });
    noticias.unshift({ tipo: 'morte', id, causa, ...(p.exibido || { papel: null }) });
    log.push(`${p.nome} morreu (${causa}).`);
  }
  for (const f of roubos) {
    const l = P[f.de], v = P[f.alvo];
    log.push(`${l.nome} era Ladrão e tomou o lugar de ${v.nome} (${v.louco ? 'Louco' : nomePapel(v.papel)}).`);
    Object.assign(l, { papel: v.papel, time: v.time, louco: v.louco, usos: PAPEIS[v.papel].usos ?? null, roubou: v.nome, vela: null });
    notas[l.id] = [`Você roubou a vida de ${v.nome}. Agora você é ${nomePapel(v.papel)}, time dos ${v.time === 'inocente' ? 'Inocentes' : v.time === 'impostor' ? 'Impostores' : 'Neutros'}.`];
  }
  s.bombas = s.bombas.filter((b) => P[b].vivo);
  s.notas = notas; s.noticias = noticias;
  s.historia.push({ titulo: `Noite ${s.noite}`, linhas: log });
}
