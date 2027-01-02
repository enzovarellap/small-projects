import { describe, expect, it } from 'vitest';
import { MAP_IDS, type MapId, type MapState, type Orders } from '../core/types';
import { Rng } from '../core/rng';
import { MAPS } from '../data';
import * as api from './index';
import { WEAPONS, addLine, buyPreview, callPause, emptyLine, finishMap, forecast, lossBonus, newMap, playRound, predict, rating, sideOf, toResult, veto } from './index';
import { teamReward } from './economy';
import { testTeam } from './testteam';

const fresh = (seed = 1, map: MapId = 'de_mirage', a = 80, b = 80): MapState => newMap(testTeam(1, a), testTeam(2, b), map, seed, 'T');
const json = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const score = (s: MapState, a: number, b: number): void => { s.score = [a, b]; };

describe('regras', () => {
  it('exporta o contrato', () => { expect(Object.keys(api).sort()).toEqual(['WEAPONS', 'addLine', 'buyPreview', 'callPause', 'clutchOf', 'emptyLine', 'finishMap', 'forecast', 'goalOf', 'lossBonus', 'momentOf', 'newMap', 'playRound', 'predict', 'rating', 'readHist', 'readOf', 'sideOf', 'toResult', 'veto', 'vetoApply', 'vetoChoice', 'vetoRank', 'vetoTurn', 'worthSeeing']); });
  it('preços e prêmios reais', () => { expect([WEAPONS.ak47, WEAPONS.awp, WEAPONS.m4a1_silencer, WEAPONS.mac10].map((w) => [w!.name, w!.price, w!.award])).toEqual([['AK-47', 2700, 300], ['AWP', 4750, 100], ['M4A1-S', 2900, 300], ['MAC-10', 1050, 600]]); });
  it('dinheiro de fim de round', () => {
    expect(teamReward(true, 'T', 'elim', false, 1, true)).toBe(3250); expect(teamReward(true, 'CT', 'time', false, 1, true)).toBe(3250);
    expect(teamReward(true, 'T', 'bomb', true, 1, true)).toBe(3500); expect(teamReward(true, 'CT', 'defuse', true, 1, true)).toBe(3500);
    expect([0, 1, 2, 3, 4, 7].map((c) => teamReward(false, 'CT', 'elim', false, c, false))).toEqual([1400, 1900, 2400, 2900, 3400, 3400]);
    expect(teamReward(false, 'T', 'defuse', true, 1, false)).toBe(2500); expect(teamReward(false, 'T', 'time', false, 3, true)).toBe(0); expect(teamReward(false, 'T', 'time', false, 3, false)).toBe(2900);
  });
  it('lados: troca no 13, no meio de cada prorrogação, e não entre prorrogações', () => {
    const s = fresh(), at = (n: number) => sideOf(s, 0, n);
    expect([1, 12, 13, 24, 25, 27, 28, 30, 31, 33, 34, 36, 37].map(at)).toEqual(['T', 'T', 'CT', 'CT', 'CT', 'CT', 'T', 'T', 'T', 'T', 'CT', 'CT', 'CT']);
    expect(sideOf(s, 1, 1)).toBe('CT'); expect(sideOf(s, 0)).toBe('T');
  });
  it('contas de dinheiro, derrotas e armas batem em mapas inteiros', () => {
    for (let q = 0; q < 24; q++) {
      const s = fresh(q, MAP_IDS[q % 8]); expect(lossBonus(s, 0)).toBe(1900); for (const p of s.teams[0].players) expect(s.econ[p.id]!.money).toBe(800);
      while (s.winner === null) {
        const loss = [...s.loss], bonus = [lossBonus(s, 0), lossBonus(s, 1)], r = playRound(s), end = s.winner !== null || [13].includes(r.n + 1) || (r.n >= 24 && (r.n - 24) % 3 === 0);
        const kills = r.events.filter((e) => e.type === 'kill'), dead = new Set(kills.map((e) => e.victim)), T = s.teams[r.side0 === 'T' ? 0 : 1], deadT = T.players.filter((p) => dead.has(p.id)).length;
        for (const t of [0, 1] as const) for (const p of s.teams[t].players) {
          const g = r.load[p.id]!, e = s.econ[p.id]!, side = t === 0 ? r.side0 : r.side0 === 'T' ? 'CT' : 'T', won = r.winner === t, alive = !dead.has(p.id);
          expect(g.money).toBeGreaterThanOrEqual(0); expect(g.nades.length).toBeLessThanOrEqual(4);
          if (end) continue;
          let m = g.money + kills.filter((k) => k.killer === p.id).reduce((a, k) => a + WEAPONS[k.weapon]!.award, 0) + r.events.filter((x) => (x.type === 'plant' || x.type === 'defuse') && x.by === p.id).length * 300 + (side === 'CT' ? 50 * deadT : 0);
          m += won ? (r.how === 'bomb' || r.how === 'defuse' ? 3500 : 3250) : r.how === 'time' && side === 'T' && alive ? 0 : bonus[t]! + (side === 'T' && r.plant ? 600 : 0);
          expect(e.money).toBe(Math.min(16000, m));
          if (!alive) expect([e.armor, e.nades.length, e.weapon]).toEqual([0, 0, side === 'T' ? 'glock' : 'usp_silencer']); else expect(e.armor).toBe(g.armor);
        }
        if (!end) { expect(s.loss[r.winner]).toBe(Math.max(0, loss[r.winner]! - 1)); const l = r.winner ? 0 : 1; expect(s.loss[l]).toBe(Math.min(4, loss[l]! + 1)); } else if (s.winner === null) expect(s.loss).toEqual([1, 1]);
      }
      const [a, b] = s.score, hi = Math.max(a, b), lo = Math.min(a, b);
      if (lo < 12) expect(hi).toBe(13); else { expect((hi - 13) % 3).toBe(0); expect(hi - lo).toBeGreaterThanOrEqual(2); expect(hi - lo).toBeLessThanOrEqual(4); }
      expect(s.half.reduce((x, h) => x + h[0] + h[1], 0)).toBe(a + b); expect(s.rounds).toHaveLength(a + b); expect(s.rounds.every((r) => r.replay === undefined)).toBe(true);
      const L = Object.values(s.stats), sum = (k: 'k' | 'd' | 'ok' | 'od') => L.reduce((x, l) => x + l[k], 0); expect(L).toHaveLength(10); expect(sum('k')).toBe(sum('d')); expect(sum('ok')).toBe(sum('od')); expect(L.every((l) => l.rounds === a + b && l.maps === 1 && l.kast <= l.rounds)).toBe(true);
      expect(Math.abs(L.reduce((x, l) => x + l.swing, 0))).toBeLessThan(1e-6);
    }
  });
  it('prorrogação: começa no 12 a 12 com 12.500, repete no empate e acaba com 4 vitórias', () => {
    const s = fresh(3); while (s.score[0] + s.score[1] < 23) playRound(s), (s.winner = null);
    score(s, 12, 11); s.half = [[6, 6], [6, 5]]; let r = playRound(s); for (let k = 0; r.winner !== 1 && k < 50; k++) { s.winner = null; score(s, 12, 11); r = playRound(s); }
    expect(s.score).toEqual([12, 12]); expect(s.winner).toBeNull(); expect(Object.values(s.econ).every((e) => e.money === 12500 && e.armor === 0)).toBe(true);
    finishMap(s); const hi = Math.max(...s.score); expect(hi).toBeGreaterThanOrEqual(16); expect((hi - 16) % 3).toBe(0);
    expect(() => playRound(s)).toThrow();
  });
  it('compra: prévia igual à compra real, sem gastar o que não tem', () => {
    const s = fresh(9); for (let i = 0; i < 9 && s.winner === null; i++) {
      for (const buy of ['full', 'force', 'eco'] as const) { const c = json(s), pv = buyPreview(c, 0, buy); expect(c).toEqual(s); const r = playRound(c, [{ buy }, undefined]); for (const p of s.teams[0].players) { const v = pv[p.id]!, l = r.load[p.id]!; expect([l.weapon, l.armor, l.nades, l.money]).toEqual([v.weapon, v.armor, v.nades, v.left]); expect(v.left + v.cost).toBe(s.econ[p.id]!.money); } }
      playRound(s);
    }
    for (const p of s.teams[0].players) s.econ[p.id] = { money: 0, weapon: 'glock', pistol: 'glock', armor: 0, kit: false, nades: [] };
    for (const buy of ['full', 'force', 'eco'] as const) expect(Object.values(buyPreview(s, 0, buy)).every((v) => v.cost === 0 && v.left === 0)).toBe(true);
    expect(playRound(s, [{ buy: 'eco' }, undefined]).buys[0]).toBe('eco');
  });
  it('quem tem sobra arma o colega sem dinheiro', () => {
    const s = fresh(2); playRound(s); const ps = s.teams[0].players; ps.forEach((p, i) => { s.econ[p.id] = { money: i === 4 ? 200 : 9000, weapon: 'glock', pistol: 'glock', armor: 0, kit: false, nades: [] }; });
    const v = buyPreview(s, 0, 'full'); expect(v[ps[4]!.id]!.weapon).toBe('ak47'); expect(v[ps[0]!.id]!.weapon).toBe('awp');
  });
  it('pausa: quatro por mapa, uma por round, maior depois de derrotas', () => {
    const s = fresh(5); expect(callPause(s, 0)).toBe(true); expect(callPause(s, 0)).toBe(false); const b = s.boost[0]; playRound(s); expect(s.boost).toEqual([0, 0]);
    for (let i = 0; i < 3; i++) { expect(callPause(s, 0)).toBe(true); playRound(s); } expect(callPause(s, 0)).toBe(false); expect(s.pauses).toEqual([0, 4]);
    const z = fresh(6, 'de_nuke', 60, 90); while (z.rounds.slice(-2).filter((r) => r.winner === 1).length < 2) playRound(z); callPause(z, 0); expect(z.boost[0]).toBeGreaterThan(b);
  });
});

describe('determinismo', () => {
  it('mesma semente, salvar no meio e replay não mudam nada', () => {
    for (const map of MAP_IDS) {
      for (let seed = 11; seed < 17; seed++) {
      const a = finishMap(fresh(seed, map)), b = fresh(seed, map); for (let i = 0; i < seed - 5; i++) playRound(b, undefined, { replay: i % 2 === 0 });
      const c = json(b); expect(c).toEqual(b); finishMap(b); while (c.winner === null) playRound(c, undefined, { replay: true });
      expect(json(b)).toEqual(json(a)); expect(json(c)).toEqual(json(a)); expect(toResult(c, 1)).toEqual(toResult(a, 1));
      }
    }
  });
  it('usa as ordens dadas', () => {
    const s = fresh(4, 'de_dust2'), o: [Orders, Orders] = [{ buy: 'full', tactic: { kind: 'rush', route: 'tunel' } }, { tactic: { kind: 'stackA' } }], r = playRound(s, o);
    expect(r.tactic).toEqual({ T: { kind: 'rush', route: 'tunel' }, CT: { kind: 'stackA' } }); expect(r.plant === null || r.plant === 'B').toBe(true);
  });
  it('previsão fica entre 0 e 1 e não muda o estado', () => {
    const s = fresh(8, 'de_inferno'); for (let i = 0; i < 4; i++) playRound(s); const before = json(s), v = forecast(s, 0, { buy: 'full', tactic: { kind: 'exec' } });
    expect(v).toBeGreaterThan(0); expect(v).toBeLessThan(1); expect(s).toEqual(before); expect(forecast(s, 0, { buy: 'full', tactic: { kind: 'exec' } })).toBe(v);
    const strong = fresh(8, 'de_inferno', 95, 60), weak = fresh(8, 'de_inferno', 60, 95); expect(forecast(strong, 0, {})).toBeGreaterThan(forecast(weak, 0, {}));
  });
});

describe('replay', () => {
  it.each(MAP_IDS)('%s: contínuo, em cima da malha e de acordo com os eventos', (map) => {
    const d = MAPS[map], seg: number[][] = []; for (let i = 0; i < d.edges.length; i += 2) seg.push([...d.nodes[d.edges[i]!]!.slice(0, 2), ...d.nodes[d.edges[i + 1]!]!.slice(0, 2)]);
    const off = (x: number, y: number): number => { let b = 1e9; for (const [ax, ay, bx, by] of seg as [number, number, number, number][]) { const ux = bx - ax, uy = by - ay, L = ux * ux + uy * uy, t = L ? Math.max(0, Math.min(1, ((x - ax) * ux + (y - ay) * uy) / L)) : 0; b = Math.min(b, Math.hypot(ax + ux * t - x, ay + uy * t - y)); } return b; };
    const s = fresh(21, map);
    for (let n = 0; n < 16 && s.winner === null; n++) {
      const r = playRound(s, undefined, { replay: true }), { ids, frames } = r.replay!; expect(ids).toHaveLength(10); expect(frames.at(-1)!.t).toBe(r.duration); expect(frames.at(-1)!.wp).toBe(r.winnerSide === 'T' ? 1 : 0);
      const f0 = frames[0]!; for (let i = 0; i < 10; i++) for (let j = i + 1; j < 10; j++) expect(Math.hypot(f0.pos[i * 3]! - f0.pos[j * 3]!, f0.pos[i * 3 + 1]! - f0.pos[j * 3 + 1]!)).toBeGreaterThan(20);
      const died = new Map<number, number>(); for (const e of r.events) if (e.type === 'kill') { if (e.weapon !== 'he' && e.weapon !== 'fire') expect(died.has(e.killer)).toBe(false); died.set(e.victim, e.t); expect(e.wp.every((v) => v >= 0 && v <= 1)).toBe(true); }
      let last = -1; for (const e of r.events) { expect(e.t).toBeGreaterThanOrEqual(last); last = e.t; } expect(r.events.at(-1)!.type).toBe('end');
      for (let k = 0; k < frames.length; k++) {
        const f = frames[k]!, p = frames[k - 1]; if (k < frames.length - 1) expect(f.t).toBe(k / 2);
        for (let i = 0; i < 10; i++) {
          const x = f.pos[i * 3]!, y = f.pos[i * 3 + 1]!, t = died.get(ids[i]!); if (k % 9 === 0 && f.hp[i]! > 0) expect(off(x, y)).toBeLessThan(30);
          if (t === undefined || f.t < t) expect(f.hp[i]).toBeGreaterThan(0); else if (f.t > t) expect(f.hp[i]).toBe(0);
          if (!p) continue; const mv = Math.hypot(x - p.pos[i * 3]!, y - p.pos[i * 3 + 1]!); expect(mv).toBeLessThanOrEqual(p.hp[i]! > 0 ? 160 : 0);
        }
      }
    }
  }, 60_000);
});

describe('veto, rating e chance', () => {
  const skills = (f: (i: number) => number) => ({ skills: Object.fromEntries(MAP_IDS.map((m, i) => [m, f(i)])) as Record<MapId, number> }), pool = MAP_IDS.slice(0, 7) as MapId[];
  it.each([[1, 'ban ban ban ban ban ban decider'], [3, 'ban ban pick pick ban ban decider'], [5, 'ban ban pick pick pick pick decider']] as const)('BO%i', (bo, want) => {
    const v = veto(skills((i) => 40 + i * 8), skills((i) => 90 - i * 8), pool, bo, Rng.fromSeed(1)); expect(v.map((x) => x.act).join(' ')).toBe(want); expect(new Set(v.map((x) => x.map)).size).toBe(7); expect(v.map((x) => x.team)).toEqual([0, 1, 0, 1, 0, 1, null]);
    if (bo > 1) { expect(v[2]!.act === 'pick' && MAP_IDS.indexOf(v[2]!.map)).toBeGreaterThan(2); expect(MAP_IDS.indexOf(v[3]!.map)).toBeLessThan(4); }
  });
  it('linhas somam', () => { const a = emptyLine(); expect(rating(a)).toBe(0); const s = finishMap(fresh(1)), l = s.stats[10]!; addLine(a, l); addLine(a, l); expect(a.k).toBe(l.k * 2); expect(rating(a)).toBeCloseTo(rating(l)); });
  it('chance fechada é simétrica', () => { const a = testTeam(1, 85), b = testTeam(2, 80); expect(predict(a, b) + predict(b, a)).toBeCloseTo(1); expect(predict(a, b)).toBeGreaterThan(0.64); expect(predict(a, b)).toBeLessThan(0.74); });
});
