import { expect, it, describe } from 'vitest';
import { toDay } from '../core/date';
import { auto } from './auto';
import { newWorld } from './index';
describe('mundo', () => {
  it('um ano inteiro com a FURIA', () => {
    const w = newWorld({ seed: 11, manager: 'x', team: 'FURIA' }); auto(w, (x) => x.year === 2028 && !x.off && x.day > toDay('2028-01-12'));
    const b = w.books.at(-1)!; expect(b.year).toBe(2027); expect(b.top20).toHaveLength(20); expect(b.majors).toHaveLength(2); expect(w.goals.length).toBeGreaterThan(0); expect(w.fired).toBe(false);
    expect(w.year).toBe(2028); const ev = w.events.filter((e) => e.year === 2027); expect(ev.every((e) => e.status === 'done' && e.champion)).toBe(true); expect(w.pool.log.filter((x) => x.day < toDay('2028-01-01'))).toHaveLength(1);
    const P = Object.values(w.players); for (const p of P) { expect(p.ovr).toBeGreaterThan(20); expect(p.ovr).toBeLessThanOrEqual(99); } const kb = JSON.stringify(w).length / 1024; expect(kb).toBeLessThan(6000);
    const top = P.filter((p) => (p.history.at(-1)?.maps ?? 0) >= 15).sort((a, b) => b.history.at(-1)!.rating - a.history.at(-1)!.rating).slice(0, 8).map((p) => `${p.nick} ${p.history.at(-1)!.rating.toFixed(2)}`);
    const pts0 = Object.values(w.teams).filter((t) => t.points === 0).length; expect(pts0).toBeLessThan(10);
    const mine = ev.flatMap((e) => e.series.filter((s) => s.a === w.userTeam || s.b === w.userTeam).map((s) => s.day)).sort((a, b) => a - b), gap = Math.max(...mine.slice(1).map((d, i) => d - mine[i]!)); expect(gap).toBeLessThan(80);
    console.log('livro', b.top20.slice(0, 5).map((x) => `${x.nick} ${x.rating.toFixed(2)}`), b.rookie, b.majors, b.user, 'técnico', w.coach.level, w.coach.points, w.coach.trust);
    console.log('zerados', pts0, 'maior pausa', gap, 'save KB', kb | 0, 'top', top, 'rank', Object.values(w.teams).sort((a, b) => a.rank - b.rank).slice(0, 10).map((t) => t.name), 'campeões', ev.map((e) => w.teams[e.champion!]!.tag).join(' '), 'caixa', w.teams[w.userTeam]!.money | 0);
  }, 240_000);
});
