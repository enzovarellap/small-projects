import { describe, expect, it } from 'vitest';
import { toDay, toIso, weekday } from '../core/date';
import { Rng } from '../core/rng';
import type { EventFormat, EventTier, GameEvent, World } from '../core/types';
import { USER, fakeWorld, play, runYear, skills, tick } from './fake';
import { applySeries, bracket, dueSeries, formatLabel, initialPool, invite, nextEventFor, nextSeriesOf, poolOf, rotatePool, seasonEvents, standings, startEvent, tierLabel, updateRanking } from './index';

const count = <T,>(a: T[], f: (t: T) => boolean) => a.filter(f).length;
const copy = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

function runEvent(id: string, seed: number, edit?: (ev: GameEvent) => void): { ev: GameEvent; w: World } {
  const w = fakeWorld(seed), rng = new Rng(w.rng), ev = w.events.find((e) => e.id === id)!, sk = skills();
  edit?.(ev);
  w.day = ev.start;
  startEvent(ev, w, rng);
  for (; w.day <= ev.end; w.day++) for (const s of dueSeries(ev, w.day)) { play(s, ev, w, sk, rng); applySeries(ev, s, w, rng); }
  return { ev, w };
}

function checkEvent(ev: GameEvent, w: World): void {
  const size = { single8: 8, single32: 32, swiss16: 16, groups16: 16, major32: 32 }[ev.cal.format];
  const total = { single8: 7, single32: 31, swiss16: 40, groups16: 27, major32: 106 }[ev.cal.format];
  expect(ev.status).toBe('done');
  expect(new Set(ev.teams).size).toBe(size);
  expect(ev.series).toHaveLength(total);
  expect(new Set(ev.series.map((s) => s.id)).size).toBe(total);
  for (const s of ev.series) { expect(s.day).toBeGreaterThanOrEqual(ev.start); expect(s.day).toBeLessThanOrEqual(ev.end); expect(s.a).not.toBe(s.b); }
  const slots = ev.series.flatMap((s) => [`${s.day}:${s.a}`, `${s.day}:${s.b}`]);
  expect(new Set(slots).size).toBe(slots.length);
  const final = ev.series.at(-1)!;
  expect(final.stage).toBe('Final');
  expect(final.day).toBe(ev.end);
  expect(final.bo).toBe(ev.cal.tier === 'S' || ev.cal.tier === 'Major' ? 5 : 3);
  expect(ev.champion).toBe(final.winner);
  expect(ev.mvp).toBe(ev.champion! * 10);
  expect(ev.placing.flatMap((p) => p.teams).sort((a, b) => a - b)).toEqual([...ev.teams].sort((a, b) => a - b));
  expect(ev.placing.reduce((x, p) => x + p.prize * p.teams.length, 0)).toBe(ev.cal.prize);
  for (let i = 1; i < ev.placing.length; i++) expect(ev.placing[i]!.prize).toBeLessThanOrEqual(ev.placing[i - 1]!.prize);
  expect(w.teams[ev.champion!]!.trophies.some((t) => t.event === ev.cal.name && t.day === ev.end)).toBe(true);
}

function checkSwiss(ev: GameEvent): void {
  for (const { stage, rows } of standings(ev)) {
    const rec = (w: number, l: number) => count(rows, (r) => r.w === w && r.l === l);
    expect([rec(3, 0), rec(3, 1), rec(3, 2), rec(2, 3), rec(1, 3), rec(0, 3)]).toEqual([2, 3, 3, 3, 3, 2]);
    expect(rows.slice(0, 8).every((r) => r.status === 'through')).toBe(true);
    const mine = ev.series.filter((s) => s.stage === stage);
    expect(mine).toHaveLength(33);
    expect(new Set(mine.map((s) => [s.a, s.b].sort().join())).size).toBe(33);
    for (const s of mine) {
      const before = (t: number) => { const g = mine.filter((x) => x.round < s.round && (x.a === t || x.b === t)); const w = count(g, (x) => x.winner === t); return [w, g.length - w]; };
      expect(before(s.a)).toEqual(before(s.b));
      expect(s.bo).toBe(ev.cal.tier === 'S' || before(s.a).includes(2) ? 3 : 1);
    }
  }
}

describe('formatos', () => {
  const ids: [EventFormat, string][] = [['single8', 'blast-rivals'], ['single32', 'blast-bounty-w'], ['swiss16', 'iem-krakow'], ['swiss16', 'cct-1'], ['groups16', 'iem-usa'], ['groups16', 'challenger-1'], ['major32', 'major-1']];
  it.each(ids)('%s (%s) fecha certo com 25 sementes', (format, id) => {
    for (let seed = 1; seed <= 25; seed++) {
      const { ev, w } = runEvent(id, seed);
      checkEvent(ev, w);
      if (format === 'swiss16' || format === 'major32') checkSwiss(ev);
    }
  });

  it('Major: oito sobem por fase e os melhores entram depois', () => {
    const { ev } = runEvent('major-1', 3), [p1, p2, p3] = standings(ev);
    const top = (x: typeof p1) => x!.rows.slice(0, 8).map((r) => r.team).sort();
    expect(standings(ev).map((s) => s.stage)).toEqual(['Fase 1', 'Fase 2', 'Fase 3']);
    expect(p1!.rows.map((r) => r.team).sort()).toEqual(ev.teams.slice(16).sort());
    expect(p2!.rows.map((r) => r.team).sort()).toEqual([...ev.teams.slice(8, 16), ...top(p1)].sort());
    expect(p3!.rows.map((r) => r.team).sort()).toEqual([...ev.teams.slice(0, 8), ...top(p2)].sort());
    expect(bracket(ev).map((r) => [r.round, r.series.length])).toEqual([['Quartas', 4], ['Semifinal', 2], ['Final', 1]]);
    expect(bracket(ev)[0]!.series.flatMap((s) => [s.a, s.b]).sort()).toEqual(top(p3));
    expect(ev.placing.map((p) => p.place)).toEqual(['1º', '2º', '3º-4º', '5º-8º', '9º-11º', '12º-14º', '15º-16º', '17º-19º', '20º-22º', '23º-24º', '25º-27º', '28º-30º', '31º-32º']);
  });

  it('grupos: dois passam e só se reencontram na final', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const { ev } = runEvent('iem-rio', seed), groups = standings(ev);
      expect(groups).toHaveLength(4);
      for (const g of groups) {
        expect(g.rows.map((r) => `${r.w}${r.l}${r.status}`)).toEqual(['20through', '21through', '12out', '02out']);
        const pair = g.rows.slice(0, 2).map((r) => r.team);
        for (const s of ev.series) if (s.stage === 'Quartas' || s.stage === 'Semifinal') expect(pair.includes(s.a) && pair.includes(s.b)).toBe(false);
      }
    }
  });

  it('mata-mata de 32 começa com o 1º contra o 32º', () => {
    const { ev } = runEvent('blast-bounty-w', 1);
    expect([ev.series[0]!.a, ev.series[0]!.b]).toEqual([ev.teams[0], ev.teams[31]]);
    expect(standings(ev)).toEqual([]);
    expect(bracket(ev).map((r) => r.round)).toEqual(['16 avos', 'Oitavas', 'Quartas', 'Semifinal', 'Final']);
  });

  it('evento só avança com a rodada inteira jogada, e repetir a chamada não muda nada', () => {
    const w = fakeWorld(4), rng = new Rng(w.rng), ev = w.events.find((e) => e.id === 'iem-krakow')!;
    w.day = ev.start; startEvent(ev, w, rng); startEvent(ev, w, rng);
    expect(ev.series).toHaveLength(8);
    const [first, ...rest] = dueSeries(ev, w.day);
    expect(applySeries(ev, first!, w, rng)).toEqual({ finished: false });
    play(first!, ev, w, skills(), rng); applySeries(ev, first!, w, rng); applySeries(ev, first!, w, rng);
    expect(ev.series).toHaveLength(8);
    for (const s of rest) { play(s, ev, w, skills(), rng); applySeries(ev, s, w, rng); }
    expect(ev.series).toHaveLength(16);
    expect(dueSeries(ev, w.day)).toEqual([]);
  });
});

describe('calendário', () => {
  it('2027 é o original e os outros anos guardam o dia da semana', () => {
    const base = seasonEvents(2027);
    expect(base[0]!.id).toBe('blast-bounty-w');
    for (let y = 2028; y <= 2045; y++) {
      const evs = seasonEvents(y);
      expect(evs).toHaveLength(base.length);
      evs.forEach((e, i) => {
        const b = base[i]!;
        if (y <= 2032) expect(e.start - b.start).toBe(364 * (y - 2027));
        expect((e.start - b.start) % 7).toBe(0);
        expect(e.end - e.start).toBe(b.end - b.start);
        expect(toIso(e.start).slice(0, 4)).toBe(String(y));
        expect(toIso(e.end).slice(0, 4)).toBe(String(y));
        expect(e.cal.start).toBe(toIso(e.start));
        expect(e.id).toBe(`${b.id}-${y}`);
        expect(e.cal.dates).toBe('suposta');
      });
      const majors = evs.filter((e) => e.cal.tier === 'Major');
      expect(new Set(majors.map((m) => m.cal.city)).size).toBe(2);
    }
    expect(seasonEvents(2028).find((e) => e.cal.tier === 'Major')!.cal.name).not.toBe(seasonEvents(2029).find((e) => e.cal.tier === 'Major')!.cal.name);
  });
  it('rótulos', () => {
    expect((['Major', 'S', 'A', 'B'] as EventTier[]).map(tierLabel)).toEqual(['Major', 'Elite', 'Desafiante', 'Acesso']);
    expect(formatLabel('swiss16')).toContain('Suíço');
  });
});

describe('convites', () => {
  it('cotas do Major por região, completadas quando falta time', () => {
    const regions = (w: World, ev: GameEvent) => (['europe', 'americas', 'asia'] as const).map((r) => count(ev.teams, (t) => w.teams[t]!.region === r));
    const a = fakeWorld(1), ev = a.events.find((e) => e.cal.tier === 'Major')!;
    invite(ev, a, new Rng(a.rng));
    expect(regions(a, ev)).toEqual([16, 10, 6]);
    expect(ev.teams).toEqual([...ev.teams].sort((x, y) => a.teams[x]!.rank - a.teams[y]!.rank));
    const b = fakeWorld(1), ev2 = b.events.find((e) => e.cal.tier === 'Major')!;
    for (const t of Object.values(b.teams).filter((x) => x.region === 'asia').slice(2)) delete b.teams[t.id];
    invite(ev2, b, new Rng(b.rng));
    expect(ev2.teams).toHaveLength(32);
    expect(regions(b, ev2)[2]).toBe(2);
  });
  it('org nova entra no Acesso; próximo evento bate com o ranking', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const w = fakeWorld(seed), ev = w.events.find((e) => e.id === 'cct-1')!;
      invite(ev, w, new Rng(w.rng));
      expect(ev.teams).toContain(USER);
    }
    const w = fakeWorld(1);
    expect(nextEventFor(w, USER)!.id).toBe('cct-1');
    expect(nextEventFor(w, 1)!.id).toBe('blast-bounty-w');
    expect(nextEventFor(w, 999)).toBeNull();
    startEvent(w.events[0]!, w, new Rng(w.rng));
    const s = nextSeriesOf(w, 1)!;
    expect(s.ev.id).toBe('blast-bounty-w'); expect(s.s.a).toBe(1);
    expect(nextEventFor(w, 1)!.id).toBe('iem-krakow');
  });
  it('Elite: os melhores mais 1 a 3 vindos de baixo', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const w = fakeWorld(seed), ev = w.events.find((e) => e.id === 'pgl-cluj')!;
      invite(ev, w, new Rng(w.rng));
      expect(ev.teams.slice(0, 13)).toEqual(Array.from({ length: 13 }, (_, i) => i + 1));
    }
  });
});

describe('ranking', () => {
  it('pontos caem em linha reta até zero em 365 dias', () => {
    const w = fakeWorld(1);
    updateRanking(w);
    const before = Object.values(w.teams).map((t) => t.rank);
    expect(before).toEqual(Object.values(w.teams).map((t) => t.id));
    expect(w.teams[2]!.points).toBe(575);
    const start = w.day;
    w.day += 73; w.teams[50]!.results.push({ day: w.day, pts: 1000 }); updateRanking(w);
    expect(w.teams[50]!.rank).toBe(1);
    expect(w.teams[50]!.points).toBe(1000);
    expect(w.teams[1]!.points).toBe(Math.round(800 / (1000 + 62 * 0.8) * 1000));
    w.day = start + 365; updateRanking(w);
    expect(w.teams[1]!.points).toBe(0);
    expect(w.teams[1]!.rank).toBe(2);
  });
});

describe('rotação de mapas', () => {
  it('troca na data, nunca tira o que acabou de entrar', () => {
    const w = fakeWorld(9), rng = new Rng(w.rng);
    w.events = [];
    expect(w.pool).toEqual(initialPool());
    w.day = w.pool.nextChange - 1;
    expect(rotatePool(w, rng)).toBeNull();
    let prev = '';
    for (let i = 0; i < 30; i++) {
      w.day = w.pool.nextChange;
      expect(weekday(w.day)).toBe(1);
      const r = rotatePool(w, rng)!;
      expect(r.out).not.toBe(prev);
      expect(w.pool.active).toContain(r.in); expect(w.pool.active).not.toContain(r.out); expect(w.pool.reserve).toContain(r.out); expect(w.pool.reserve).toHaveLength(3);
      expect(new Set(w.pool.active).size).toBe(7);
      expect(w.pool.log.at(-1)).toEqual({ day: w.day, ...r });
      expect(w.pool.nextChange - w.day).toBe(182);
      prev = r.in;
    }
  });
  it('espera o evento de Elite acabar; evento menor não segura, mas guarda os mapas dele', () => {
    const w = fakeWorld(2), rng = new Rng(w.rng), big = w.events.find((e) => e.id === 'iem-krakow')!;
    w.day = big.start; startEvent(big, w, rng); w.pool.nextChange = w.day + 2; w.day += 2;
    expect(rotatePool(w, rng)).toBeNull();
    expect(w.pool.nextChange).toBe(big.end + 1);
    big.status = 'done';
    const small = w.events.find((e) => e.id === 'challenger-1')!;
    w.day = small.start; startEvent(small, w, rng);
    const before = [...w.pool.active];
    expect(rotatePool(w, rng)).not.toBeNull();
    expect(w.pool.active).not.toEqual(before);
    expect(poolOf(small, w)).toEqual(before);
    expect(poolOf(w.events.find((e) => e.id === 'epl-25')!, w)).toEqual(w.pool.active);
  });
});

describe('ano inteiro', () => {
  const top = (w: World, n: number) => Object.values(w.teams).filter((t) => t.rank <= n);
  function spearman(w: World): number {
    const sk = skills(), ts = Object.values(w.teams).filter((t) => t.id !== USER).sort((a, b) => sk[b.id]! - sk[a.id]!);
    const pos = [...ts].sort((a, b) => a.rank - b.rank).map((t) => t.id), n = ts.length;
    return 1 - (6 * ts.reduce((s, t, i) => s + (i - pos.indexOf(t.id)) ** 2, 0)) / (n * (n * n - 1));
  }
  function checkWorld(w: World): void {
    const n = Object.keys(w.teams).length;
    expect(Object.values(w.teams).map((t) => t.rank).sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i + 1));
    expect(top(w, 1)[0]!.points).toBe(1000);
    for (const a of w.events) {
      checkEvent(a, w);
      for (const b of w.events) if (a.id < b.id && a.start <= b.end && b.start <= a.end) expect(a.teams.filter((t) => b.teams.includes(t))).toEqual([]);
    }
  }

  it('três anos seguidos, com fortes no topo', () => {
    const w = fakeWorld(11);
    for (const y of [2027, 2028, 2029]) {
      runYear(w, y, skills());
      checkWorld(w);
      expect(spearman(w)).toBeGreaterThan(0.7);
      expect(count(top(w, 10), (t) => t.id <= 15)).toBeGreaterThanOrEqual(7);
    }
    expect(w.events).toHaveLength(105);
    expect(w.pool.log.length).toBeGreaterThanOrEqual(4);
  });

  it('org nova forte sobe ao top 50 em um ano; fraca não', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const good = fakeWorld(seed), bad = fakeWorld(seed);
      runYear(good, 2027, skills(75)); runYear(bad, 2027, skills(40));
      expect(good.teams[USER]!.rank).toBeLessThanOrEqual(50);
      expect(bad.teams[USER]!.rank).toBeGreaterThan(50);
      checkWorld(good);
    }
  });

  it('salvar e abrir a cada dia dá o mesmo resultado', () => {
    const a = fakeWorld(5); let b = copy(a);
    const end = toDay('2027-06-25');
    while (a.day <= end) { tick(a, skills()); tick(b, skills()); b = copy(b); }
    expect(copy(a)).toEqual(b);
  });
});
