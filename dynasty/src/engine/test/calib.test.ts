import { test } from 'vitest';
import { Rng } from '../../core/rng';
import { TEAMS } from '../../data/teams';
import { input, makeSide } from './fixture';
import { measure } from './measure';
const show = (n: string, s: object) => console.log(n, Object.entries(s).map(([k, v]) => `${k} ${(v as number).toFixed(k === 'g' ? 0 : 3)}`).join(' | '));
// Prints the averages the bands in engine.test.ts check: CALIB=1 npx vitest run --disable-console-intercept src/engine/test/calib.test.ts
test.runIf(process.env.CALIB)('calibration print', () => {
  const r = Rng.fromSeed(7);
  const sch = () => r.pick(TEAMS).offense;
  let logs: string[] = [];
  let t = performance.now(); const even = Array.from({ length: 24 }, () => makeSide(78, r, { scheme: sch() }));
  const ru: number[] = [], co: number[] = [], th: Record<number, [number, number]> = {}, fg: Record<number, [number, number]> = {}, kinds: Record<string, number> = {};
  measure(() => input(r.pick(even.slice(0, 12)), r.pick(even.slice(12)), { log: true }), 600, r, 'both', (_, g) => {
    if (!logs.length) logs = g.log.map((l) => `Q${l.q} ${l.clock} s${l.side} ${l.down}&${l.dist}@${l.ytg} ${l.text} ${l.home}-${l.away}`);
    for (const l of g.log) {
      const m = / (-?\d+) y(ar)?d/.exec(l.text), y = m ? +m[1]! : 0; kinds[l.kind] = (kinds[l.kind] ?? 0) + 1;
      if (l.kind === 'run') ru.push(y); if (l.kind === 'pass') co.push(y);
      if (l.down === 3 && ['run', 'pass', 'incomplete', 'sack', 'int', 'fumble'].includes(l.kind)) { const q = (th[Math.min(15, l.dist)] ??= [0, 0]); q[1]++; if (y >= l.dist && (l.kind === 'run' || l.kind === 'pass')) q[0]++; }
      if (l.kind === 'fg') { const q = (fg[Math.floor((l.ytg + 17) / 5) * 5] ??= [0, 0]); q[1]++; if (/is GOOD/.test(l.text)) q[0]++; }
    }
  });
  const pc = (v: number[]) => { v.sort((a, b) => a - b); return [0.01, 0.05, 0.1, 0.25, 0.5, 0.75, 0.9, 0.95, 0.99].map((p) => v[Math.floor(v.length * p)]).join(' ') + ` mean ${(v.reduce((a, b) => a + b, 0) / v.length).toFixed(2)}`; };
  console.log('RUN', pc(ru), '\nCMP', pc(co), '\n3RD', Object.entries(th).map(([k, v]) => `${k}:${(v[0] / v[1]).toFixed(2)}`).join(' '), '\nFG', Object.entries(fg).map(([k, v]) => `${k}:${(v[0] / v[1]).toFixed(2)}(${v[1]})`).join(' '), '\n', JSON.stringify(kinds));
  t = performance.now();
  show('EVEN', measure(() => input(r.pick(even.slice(0, 12)), r.pick(even.slice(12))), 3000, r)); console.log('ms/game', (performance.now() - t) / 3000);
  const slate = TEAMS.map((x) => makeSide(x.ovr, r, { scheme: x.offense }));
  show('SLATE', measure(() => { const a = r.pick(TEAMS), same = TEAMS.filter((q) => q !== a && (r.chance(0.3) || q.conf === a.conf)); return input(slate[a.id]!, slate[r.pick(same).id]!, { neutral: false, homeEdge: 0.6 }); }, 3000, r));
  for (const g of [0, 5, 10, 18]) { const A = Array.from({ length: 8 }, () => makeSide(78 + g / 2, r)), B = Array.from({ length: 8 }, () => makeSide(78 - g / 2, r)); const s = measure(() => input(r.pick(A), r.pick(B)), 1200, r); console.log('gap', g, 'win', s.win.toFixed(3), 'margin', s.margin.toFixed(1), 'sd', s.sd.toFixed(1)); }
  const h = measure(() => input(r.pick(even), r.pick(even), { neutral: false, homeEdge: 0.6 }), 1500, r); console.log('home', h.win, h.margin);
  if (process.env.SHOW) console.log(logs.join('\n'));
});
