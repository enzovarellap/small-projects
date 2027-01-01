import type { GameInput, GameResult, PlayLog, Pos, ScoreEvent, TeamBox } from '../core/types';
import type { Rng } from '../core/rng';
import { clamp } from '../core/util';
import { convertChance, Pause, type Ask, type Beat, type Calls } from './calls';
import { at, best, bump, front, shortName as nm, Squad, type Body } from './lineup';
import { GOAL_LINE, SCHEMES, type Pers } from './strategy';
import { T } from './tune';

const sig = (x: number) => 1 / (1 + Math.exp(-x));
const logit = (p: number) => Math.log(p / (1 - p));
const newBox = (): TeamBox => ({ points: 0, q: [0, 0, 0, 0], plays: 0, yards: 0, passYds: 0, rushYds: 0, passAtt: 0, passCmp: 0, rushAtt: 0, firstDowns: 0, third: [0, 0], fourth: [0, 0], redzone: [0, 0], penalties: 0, penYds: 0, ints: 0, fumLost: 0, sacks: 0, top: 0, drives: 0 });
const OL: Pos[] = ['LT', 'LG', 'C', 'RG', 'RT'];
const DLPOS = new Set<Pos>(['LE', 'RE', 'DT']), LBPOS = new Set<Pos>(['LOLB', 'MLB', 'ROLB']);
/** target share by role (WR1..4, TE1, TE2, HB, FB) at each depth */
const SHARE = { WR: [[0.32, 0.31, 0.4], [0.24, 0.27, 0.32], [0.18, 0.18, 0.19], [0.13, 0.13, 0.12]], TE: [[0.25, 0.26, 0.12], [0.07, 0.08, 0.03]], HB: [0.24, 0.07, 0.008], FB: [0.07, 0.03, 0.002] } as const;
const INJURIES: readonly (readonly [string, number, number, number])[] = [['Ankle sprain', 1, 3, 0.26], ['Hamstring strain', 1, 4, 0.2], ['Concussion', 1, 2, 0.16], ['Shoulder sprain', 1, 4, 0.14], ['Knee sprain', 2, 6, 0.12], ['Broken hand', 3, 6, 0.05], ['High ankle sprain', 4, 8, 0.04], ['Torn ACL', 30, 40, 0.02], ['Broken leg', 16, 26, 0.01]];

interface Outcome { yards: number; stop: boolean; /** change of possession: their yards to go */ lost?: number; scored?: 'off' | 'def'; kind: string; ball: Body }

export class Sim {
  sq: [Squad, Squad]; box: [TeamBox, TeamBox] = [newBox(), newBox()];
  q = 1; clock = 900; poss: 0 | 1 = 0; down = 1; dist = 10; ytg = 75; to = [3, 3]; ot = 0; n = 0;
  running = false; rz = false; flagRate: [number, number];
  scoring: ScoreEvent[] = []; log: PlayLog[] = []; injuries: GameResult['injuries'] = [];
  wet: number; wind: number; cold: number; over = false;
  /** scores and answered calls, in order */ beats: Beat[] = [];
  asked = 0; early = [0, 0]; late = 0; stops = 0; owed = '';
  constructor(public g: GameInput, public r: Rng, public calls?: Calls) {
    // halftime and single-snap calls change the plan for this game only
    if (calls) this.g = g = { ...g, home: { ...g.home, strategy: { ...g.home.strategy } }, away: { ...g.away, strategy: { ...g.away.strategy } } };
    const crowd = g.neutral ? 0 : g.homeEdge * T.crowd;
    this.sq = [new Squad(g.home, 0, crowd + r.normal(0, T.day)), new Squad(g.away, 1, r.normal(0, T.day))];
    const w = g.weather, dome = w.kind === 'dome';
    this.wet = dome ? 0 : w.kind === 'storm' ? 1 : w.kind === 'snow' ? 0.8 : w.kind === 'rain' ? 0.55 : 0;
    this.wind = dome ? 0 : Math.max(0, w.wind - 8) / 10; this.cold = dome ? 0 : Math.max(0, 35 - w.temp) / 25;
    this.flagRate = [0, 1].map((i) => {
      const l = this.sq[i]!.all; let a = 0; for (const b of l) a += b.p.attrs.awr;
      return T.flag * 0.5 * Math.exp(-0.015 * (a / l.length - 70)) * (i === 1 ? 1 + crowd * 0.04 : 1);
    }) as [number, number];
  }
  exp(m: number) { return -Math.log(1 - this.r.next()) * m; }
  get diff() { return this.box[this.poss].points - this.box[this.poss ? 0 : 1].points; }

  run(): GameResult {
    this.starters();
    const first: 0 | 1 = this.r.chance(0.5) ? 0 : 1;
    this.kickoff(first ? 0 : 1);
    while (!this.over) this.step(first);
    return {
      box: this.box, scoring: this.scoring, log: this.log, ot: this.ot, injuries: this.injuries,
      players: Object.fromEntries(this.sq.flatMap((s) => s.all.filter((b) => b.s.gp).map((b) => [b.p.id, b.s]))),
    };
  }
  starters() {
    const off: Pos[] = ['QB', 'HB', 'WR', 'WR', 'WR', 'TE', ...OL];
    for (const s of this.sq) for (const p of [...off, ...front(s.t.strategy.defense, 3)]) { const b = s.take(p, this.n, this.r, false); b.s.gs = 1; b.s.snaps = 0; }
    for (const s of this.sq) for (const b of s.all) b.energy = 1;
    this.n++;
  }

  /* ---------- the coach's calls ---------- */
  /** The answer, or null when nobody is asking and the staff decides. */
  ask(a: Pick<Ask, 'kind' | 'title' | 'text' | 'options' | 'staff'>): number | null {
    const c = this.calls; if (!c || this.asked >= 7) return null;
    const over = c.answers.indexOf(-1); if (over >= 0 && over <= this.asked) return null;
    const v = c.answers[this.asked];
    if (v === undefined) { if (!c.live) return null; throw new Pause({ ...a, q: this.ot ? 4 + this.ot : this.q, clock: Math.max(0, Math.round(this.clock)), home: this.box[0].points, away: this.box[1].points, poss: this.poss, down: this.down, dist: this.dist, ytg: this.ytg }); }
    this.asked++; return clamp(v, 0, a.options.length - 1);
  }
  beat(side: 0 | 1, text: string) { this.beats.push({ side, text, q: this.ot ? 4 + this.ot : this.q, clock: this.ot ? 0 : Math.max(0, Math.round(this.clock)), home: this.box[0].points, away: this.box[1].points, ...(this.owed ? { did: this.owed } : {}) }); this.owed = ''; }
  /** Fourth downs worth your time: a real choice, or a close game late. */
  fourthCall(staff: 'go' | 'punt' | 'fg', second: boolean): 'go' | 'punt' | 'fg' {
    const d = this.dist, y = this.ytg, diff = this.diff, half = this.q < 3 ? 0 : 1, close = !!this.ot || (this.q === 4 && this.clock < 420 && Math.abs(diff) <= 8), fg = this.fgProb(this.kicker(), y + 17), go = convertChance(d);
    if (this.calls?.side !== this.poss || (this.ot && (d > 4 || (second && diff < -3)))) return staff;
    const need = y > 65 ? 0.95 : y > 50 ? 0.72 : y > 38 ? 0.5 : fg > 0.55 ? 0.58 : 0.42;
    if (close ? this.late >= 3 || (d > 12 && diff >= 0) : this.early[half]! >= 1 || y > 60 || Math.abs(go - need) > 0.15) return staff;
    const kinds: ('go' | 'punt' | 'fg')[] = ['go']; if (y <= 43 && fg > 0.08) kinds.push('fg'); if (y >= 34 && !this.ot) kinds.push('punt');
    if (kinds.length < 2 || !kinds.includes(staff)) return staff;
    const pct = (v: number) => `About ${Math.round(v * 20) * 5}%`;
    const a = this.ask({ kind: 'fourth', title: `Fourth and ${y <= d ? 'goal' : d}`, text: diff === 0 ? 'The game is tied.' : `You ${diff > 0 ? 'lead' : 'trail'} by ${Math.abs(diff)}.`, staff: kinds.indexOf(staff),
      options: kinds.map((k) => k === 'go' ? { label: 'Go for it', note: `${pct(go)} to convert`, did: 'You went for it' } : k === 'fg' ? { label: `Kick the ${Math.round(y + 17)} yarder`, note: `${pct(fg)} to make it`, did: 'You sent out the kicker' } : { label: 'Punt', note: y < 45 ? 'Pin them deep' : 'Play for field position', did: 'You punted' }) });
    if (a === null) return staff; if (close) this.late++; else this.early[half]!++;
    const k = kinds[a]!; this.owed = k === 'go' ? 'You went for it' : k === 'fg' ? 'You sent out the kicker' : 'You punted'; return k;
  }
  halftime() {
    const c = this.calls; if (!c) return; const s = this.sq[c.side].t.strategy, me = this.box[c.side], it = this.box[c.side ? 0 : 1], per = (a: number, b: number) => (b ? (a / b).toFixed(1) : '0.0'), d = me.points - it.points;
    const a = this.ask({ kind: 'half', title: 'Halftime', text: d === 0 ? `Tied at ${me.points}.` : `You ${d > 0 ? 'lead' : 'trail'} ${me.points}-${it.points}.`, staff: 0, options: [
      { label: 'Stay with the plan', note: '', did: '' }, { label: 'Throw more', note: `You average ${per(me.passYds, me.passAtt)} a pass`, did: '' }, { label: 'Run more', note: `You average ${per(me.rushYds, me.rushAtt)} a carry`, did: '' },
      { label: 'Stop the run', note: `They average ${per(it.rushYds, it.rushAtt)} a carry`, did: '' }, { label: 'Stop the pass', note: `They average ${per(it.passYds, it.passAtt)} a pass`, did: '' }] });
    if (a === 1 || a === 2) s.passLean = clamp(s.passLean + (a === 1 ? 25 : -25), 0, 100); if (a === 3 || a === 4) s.boxFocus = clamp(s.boxFocus + (a === 3 ? 30 : -30), 0, 100);
  }
  /** One defensive call on a snap that can decide the game. Returns what puts the plan back. */
  stopCall(): (() => void) | null {
    const c = this.calls, d = this.diff; if (!c || c.side === this.poss || this.ot || this.q !== 4 || this.clock > 300 || this.down < 3 || this.dist < 2 || Math.abs(d) > 8 || this.stops >= 2) return null;
    const a = this.ask({ kind: 'stop', title: 'Get a stop', text: `They need ${this.dist}. ${d === 0 ? 'The game is tied.' : `You ${d < 0 ? 'lead' : 'trail'} by ${Math.abs(d)}.`}`, staff: 3, options: [
      { label: 'Bring the house', note: 'More sacks, more open grass', did: 'You blitzed' }, { label: 'Drop into coverage', note: 'Hard to throw on, softer up front', did: 'You dropped back' }, { label: 'Load the box', note: 'Stuffs the run, leaves corners alone', did: 'You loaded the box' }, { label: 'Play it straight', note: 'Your normal defense', did: 'You played it straight' }] });
    if (a === null) return null; this.stops++; const s = this.sq[c.side].t.strategy, { blitz, boxFocus } = s;
    if (a === 0) s.blitz = 200; if (a === 1) { s.blitz = 0; s.boxFocus = 10; } if (a === 2) s.boxFocus = 95; this.owed = ['You blitzed', 'You dropped back', 'You loaded the box', 'You played it straight'][a]!;
    return () => { s.blitz = blitz; s.boxFocus = boxFocus; };
  }

  /* ---------- clock and possession ---------- */
  tick(sec: number) { const t = Math.min(sec, Math.max(0, this.clock)); this.clock -= sec; this.box[this.poss].top += t; }
  step(firstReceiver: 0 | 1) {
    if (this.ot) return this.overtime();
    if (this.clock <= 0) {
      this.clock = 900; this.q++;
      if (this.q === 3) { this.to = [3, 3]; this.halftime(); this.kickoff(firstReceiver); return; }
      if (this.q === 5) { this.q = 4; this.clock = 0; if (this.box[0].points !== this.box[1].points) { this.over = true; return; } this.startOvertime(); return; }
    }
    const before = this.clock; this.snap();
    if (!this.running || this.clock <= 0) return;
    // time between snaps
    const s = this.sq[this.poss].t.strategy, left = this.clock, d = this.diff;
    let run = T.runoff - (s.tempo - 50) * 0.2;
    const endHalf = this.q === 2 && left < 120, endGame = this.q === 4;
    if (endHalf && this.ytg < 80) run = 14;
    if (endGame && d < 0 && left < 120 + Math.min(300, -d * 16)) run = 13;
    else if (endGame && d > 0 && left < 360) run = 36;
    else if (endGame && d > 16) run = 34;
    const off = this.poss, def = (off ? 0 : 1) as 0 | 1;
    if (this.moved) { run -= 8; this.moved = false; }
    if (before > 0) {
      if (endGame && d > 0 && d <= 16 && left < 150 && this.to[def]! > 0) { this.to[def]!--; return; }
      if (((endGame && d <= 0 && left < 75) || (endHalf && left < 50 && this.ytg < 65)) && this.to[off]! > 0) { this.to[off]!--; return; }
    }
    this.tick(run);
  }
  possess(side: 0 | 1, ytg: number) {
    this.poss = side; this.ytg = clamp(Math.round(ytg), 1, 99); this.down = 1; this.dist = Math.min(10, this.ytg); this.running = false; this.rz = false;
    this.n += 5;
    if (this.clock <= 0 && !this.ot && (this.q === 2 || this.q === 4)) return;
    this.box[side].drives++; this.redzone();
  }
  redzone() { if (!this.rz && this.ytg <= 20) { this.rz = true; this.box[this.poss].redzone[1]++; } }
  score(side: 0 | 1, pts: number) { const b = this.box[side]; b.points += pts; const i = this.ot ? 4 : this.q - 1; b.q[i] = (b.q[i] ?? 0) + pts; }
  event(side: 0 | 1, kind: ScoreEvent['kind'], text: string) { this.scoring.push({ q: this.ot ? 4 + this.ot : this.q, clock: this.ot ? 0 : Math.max(0, Math.round(this.clock)), side, kind, text, home: this.box[0].points, away: this.box[1].points }); if (this.calls) this.beat(side, text); }
  say(kind: string, text: string, at0?: { down: number; dist: number; ytg: number; side: 0 | 1 }) {
    if (this.owed) this.beat(at0?.side ?? this.poss, text);
    const s = at0 ?? { down: this.down, dist: this.dist, ytg: this.ytg, side: this.poss };
    this.log.push({ q: this.ot ? 4 + this.ot : this.q, clock: this.ot ? 0 : Math.max(0, Math.round(this.clock)), ...s, text, home: this.box[0].points, away: this.box[1].points, kind });
  }

  /* ---------- special teams ---------- */
  tackler(side: 0 | 1): Body { const s = this.sq[side]; const b = s.take(this.r.pick(['LOLB', 'ROLB', 'SS', 'FS', 'CB', 'WR'] as const), this.n, this.r); bump(b, 'tkl'); return b; }
  kickoff(to: 0 | 1, fromSafety = false) {
    if (this.clock <= 0 && !this.ot && (this.q === 2 || this.q === 4)) { this.running = false; return; }
    const by = (to ? 0 : 1) as 0 | 1, r = this.r; this.n++;
    const k = this.sq[by].take(fromSafety ? 'P' : 'K', this.n, r);
    const d = this.box[by].points - this.box[to].points;
    let onside = !fromSafety && this.q === 4 && d < 0 && d >= -16 && this.clock < 130 && this.clock > 0;
    if (!fromSafety && !this.ot && this.calls?.side === by && this.q === 4 && d < 0 && d >= -16 && this.clock < 300 && this.clock > 0) {
      const a = this.ask({ kind: 'onside', title: 'Onside kick?', text: `You trail by ${-d} with ${this.to[by]} timeouts left.`, staff: onside ? 1 : 0, options: [{ label: 'Kick it deep', note: 'Trust your defense', did: 'You kicked deep' }, { label: 'Onside kick', note: 'About 10% to get it back', did: 'You tried the onside kick' }] });
      if (a !== null) { onside = a === 1; this.owed = a ? 'You tried the onside kick' : 'You kicked deep'; }
    }
    if (onside) {
      this.tick(4);
      const got = r.chance(0.1);
      if (this.g.log) this.say('kick', `${nm(k)} onside kick, recovered by ${this.sq[got ? by : to].t.abbr}`, { down: 0, dist: 0, ytg: 65, side: by });
      return this.possess(got ? by : to, got ? 54 : 47);
    }
    const base = fromSafety ? 62 : 75;
    if (r.chance(clamp(0.56 + (k.p.attrs.kpw - 75) * 0.012 - this.wind * 0.06 - (fromSafety ? 0.4 : 0), 0.05, 0.92))) {
      if (this.g.log) this.say('kick', `${nm(k)} kicks off, touchback`, { down: 0, dist: 0, ytg: 65, side: by });
      return this.possess(to, base);
    }
    const ret = this.sq[to].returner, b = ret.out ? this.sq[to].take('WR', this.n, r) : this.onField(ret);
    let y = Math.max(5, Math.round(r.normal(21 + (at(b, 'spd') - 90) * 0.25, 6) + (r.chance(0.07) ? this.exp(18) : 0)));
    const from = fromSafety ? 82 : r.int(95, 100), td = y >= from || r.chance(0.004 * Math.exp((at(b, 'spd') - 90) * 0.06));
    if (td) y = from;
    bump(b, 'kr'); bump(b, 'krYds', y); this.tick(6);
    if (td) { bump(b, 'krTD'); this.poss = to; this.touchdown(to, `${nm(b)} ${y} yd kickoff return`, 'kick'); return; }
    const t = this.tackler(by);
    if (this.g.log) this.say('kick', `${nm(k)} kicks off, ${nm(b)} returns it ${y} yards (${nm(t)})`, { down: 0, dist: 0, ytg: 65, side: by });
    this.possess(to, from - y);
  }
  onField(b: Body): Body { b.mod = b.base; if (b.mark !== this.n) { b.mark = this.n; b.last = this.n; bump(b, 'snaps'); b.s.gp = 1; } return b; }
  punt() {
    const r = this.r, off = this.poss, def = (off ? 0 : 1) as 0 | 1; this.n++;
    const p = this.sq[off].take('P', this.n, r), from = this.ytg, s0 = { down: this.down, dist: this.dist, ytg: from, side: off };
    this.tick(7); this.running = false;
    if (r.chance(0.008)) {
      bump(p, 'punts'); const b = this.tackler(def); b.s.tkl!--;
      if (this.g.log) this.say('punt', `${nm(p)} punt blocked by ${nm(b)}`, s0);
      return this.possess(def, 100 - Math.min(99, from + 8));
    }
    let y = Math.round(r.normal(43.5 + (p.p.attrs.kpw - 75) * 0.22 - this.wind * 1.6 - this.wet, 6.5)); y = clamp(y, 15, 75);
    let spot = from - y, tb = false; // spot = yards from the returner's goal line
    if (spot < 8) { const pin = sig((p.p.attrs.kac - 72) * 0.05); if (r.chance(0.35 + pin * 0.4)) spot = r.int(3, 13); else if (spot <= 0) tb = true; }
    if (tb) spot = 20;
    bump(p, 'punts'); bump(p, 'puntYds', from - (tb ? 0 : spot));
    let text = `${nm(p)} punts ${from - (tb ? 0 : spot)} yards`;
    if (!tb && spot > 9 && r.chance(0.42)) {
      const ret = this.sq[def].returner, b = ret.out ? this.sq[def].take('WR', this.n, r) : this.onField(ret);
      let back = Math.max(0, Math.round(r.normal(5 + (at(b, 'elu') - 82) * 0.12, 5) + (r.chance(0.08) ? this.exp(20) : 0)));
      const td = back >= 100 - spot || r.chance(0.005); if (td) back = 100 - spot;
      bump(b, 'pr'); bump(b, 'prYds', back);
      if (td) { bump(b, 'prTD'); if (this.g.log) this.say('punt', text, s0); this.poss = def; this.touchdown(def, `${nm(b)} ${back} yd punt return`, 'punt'); return; }
      const t = this.tackler(off); text += `, ${nm(b)} returns it ${back} (${nm(t)})`; spot += back;
    } else text += tb ? ', touchback' : ', fair catch';
    if (!tb && spot <= 20) bump(p, 'puntIn20');
    if (this.g.log) this.say('punt', text, s0);
    this.possess(def, 100 - spot);
  }
  fgProb(k: Body, d: number) { const a = k.p.attrs; return sig(2.95 - 0.095 * (d - 22) + 0.045 * (a.kac - 76) + 0.045 * (a.kpw - 76) * clamp((d - 38) / 12, 0, 1.5) - this.wind * (0.24 + Math.max(0, d - 30) * 0.022) - this.wet * 0.25 - this.cold * 0.15 - (d > 58 ? (d - 58) * 0.35 : 0)); }
  kicker() { return this.sq[this.poss].lists['K']?.find((b) => !b.out) ?? this.sq[this.poss].take('K', this.n, this.r); }
  fieldGoal(): boolean {
    const r = this.r, off = this.poss, def = (off ? 0 : 1) as 0 | 1, d = Math.round(this.ytg + 17), s0 = { down: this.down, dist: this.dist, ytg: this.ytg, side: off };
    this.n++; const k = this.sq[off].take('K', this.n, r), good = r.chance(this.fgProb(k, d));
    this.tick(5); this.running = false; bump(k, 'fga');
    if (good) {
      bump(k, 'fgm'); best(k, 'fgLong', d); this.score(off, 3); if (this.rz) this.box[off].redzone[0]++;
      this.event(off, 'FG', `${nm(k)} ${d} yd field goal`);
      if (this.g.log) this.say('fg', `${nm(k)} ${d} yard field goal is GOOD`, s0);
      if (!this.ot) this.kickoff(def);
    } else {
      if (this.g.log) this.say('fg', `${nm(k)} ${d} yard field goal is NO GOOD`, s0);
      if (!this.ot) this.possess(def, Math.min(80, 100 - this.ytg - 7));
    }
    return good;
  }
  touchdown(side: 0 | 1, text: string, kind: string, s0?: { down: number; dist: number; ytg: number; side: 0 | 1 }) {
    const r = this.r, other = (side ? 0 : 1) as 0 | 1; this.running = false;
    this.score(side, 6);
    const lead = this.box[side].points - this.box[other].points;
    if (this.q === 4 && this.clock <= 0 && !this.ot && lead > 2) { this.event(side, 'TD', text); if (this.g.log) this.say(kind, `${text}, TOUCHDOWN`, s0); return; }
    let asked = false; const late = this.q === 4 && !this.ot; let two = this.ot >= 2 || (late && [-2, -5, -10, 1, 5].includes(lead) && (lead < 0 || this.clock < 420)) || (this.q >= 3 && !this.ot && [-2, -10, -16, -18].includes(lead));
    if (this.calls?.side === side && late && this.clock < 600 && [-5, -2, -1, 1, 5].includes(lead) && !(this.clock <= 0 && lead > 0)) {
      const a = this.ask({ kind: 'pat', title: 'Kick or go for two?', text: `${text}, touchdown. You ${lead > 0 ? 'lead' : 'trail'} by ${Math.abs(lead)}.`, staff: two ? 1 : 0, options: [{ label: 'Kick the extra point', note: 'About 95%', did: '' }, { label: 'Go for two', note: 'About 45%', did: 'You went for two' }] });
      if (a !== null) { two = a === 1; asked = two; }
    }
    if (two) {
      this.event(side, 'TD', text);
      if (this.g.log) this.say(kind, `${text}, TOUCHDOWN`, s0);
      if (asked) this.owed = 'You went for two';
      this.twoPoint(side);
    } else {
      this.n++; const k = this.sq[side].take('K', this.n, r), good = r.chance(clamp(0.965 + (k.p.attrs.kac - 76) * 0.002 - this.wind * 0.01 - this.wet * 0.01, 0.6, 0.995));
      bump(k, 'xpa'); if (good) { bump(k, 'xpm'); this.score(side, 1); }
      const t = `${text} (${nm(k)} kick${good ? '' : ' failed'})`;
      this.event(side, 'TD', t); if (this.g.log) this.say(kind, `${text}, TOUCHDOWN${good ? '' : ', kick no good'}`, s0);
    }
    if (!this.ot) this.kickoff(other);
  }
  twoPoint(side: 0 | 1): boolean {
    this.n++;
    const o = this.sq[side], d = this.sq[side ? 0 : 1], r = this.r;
    const q = o.take('QB', this.n, r), w = o.take('WR', this.n, r), l = o.take('C', this.n, r), c = d.take('CB', this.n, r), t = d.take('DT', this.n, r);
    const good = r.chance(sig(-0.22 + T.sens * 0.02 * (at(q, 'sac') + at(w, 'rte') + at(l, 'rbk') - at(c, 'mcv') - at(t, 'bsh') - at(d.take('MLB', this.n, r), 'prc'))));
    if (good) { this.score(side, 2); this.event(side, '2PT', `${nm(q)} two-point conversion`); }
    if (this.g.log) this.say('2pt', `Two-point try by ${nm(q)} ${good ? 'is GOOD' : 'fails'}`, { down: 0, dist: 0, ytg: 3, side });
    return good;
  }

  /* ---------- overtime ---------- */
  startOvertime() { this.ot = 1; this.box[0].q[4] = 0; this.box[1].q[4] = 0; this.clock = 0; this.running = false; }
  otFirst: 0 | 1 = 0;
  overtime() {
    const first: 0 | 1 = this.otFirst = this.ot === 1 ? (this.r.chance(0.5) ? 0 : 1) : this.otFirst ? 0 : 1; // coin toss, then teams trade who goes first
    for (const side of [first, (first ? 0 : 1) as 0 | 1]) {
      if (this.ot >= 3) { this.poss = side; this.twoPoint(side); continue; }
      const mine = this.box[side].points, theirs = this.box[side ? 0 : 1].points;
      this.possess(side, 25);
      const drives = this.box[side].drives;
      let guard = 0;
      while (guard++ < 60 && this.poss === side && this.box[side].drives === drives && this.box[side].points === mine && this.box[side ? 0 : 1].points === theirs && !this.dead) this.snap(side !== first);
      this.dead = false;
      if (this.box[side ? 0 : 1].points !== theirs) { this.over = true; return; } // defensive score ends it
    }
    if (this.box[0].points !== this.box[1].points) this.over = true; else this.ot++;
  }
  /** overtime possession ended without a score */ dead = false;

  /* ---------- play calling ---------- */
  garbageTime() {
    const m = Math.abs(this.diff), left = (4 - this.q) * 900 + this.clock;
    const g = this.ot ? 0 : this.q === 4 && m >= 17 && left < m * 22 - 250 ? (m >= 24 || left < 200 ? 2 : 1) : this.q === 3 && m >= 38 ? 2 : 0;
    this.sq[0].garbage = this.sq[1].garbage = g;
  }
  passLogit(): number {
    const s = this.sq[this.poss].t.strategy, p = SCHEMES[s.offense], d = this.dist, diff = this.diff;
    let l = logit(p.pass) + (s.passLean - 50) * 0.03;
    if (this.down === 1) l -= 0.2;
    else if (this.down === 2) l += d >= 8 ? 0.3 : d <= 3 ? -0.5 : 0;
    else l += d >= 7 ? 2.3 : d >= 4 ? 1.6 : d >= 2 ? 0.3 : -0.9;
    if (this.ytg <= 3) l -= 0.6;
    if (!this.ot) {
      const left = (4 - this.q) * 900 + this.clock;
      if (this.q >= 3) l += diff < 0 ? Math.min(2.2, (-diff / 10) * Math.max(0, 1 - left / 1900) * 1.5) : -Math.min(1.9, (diff / 10) * Math.max(0, 1 - left / 2100) * 1.5);
      if (this.q === 4 && diff < 0 && this.clock < 150) l += 1.3;
      if (this.q === 2 && this.clock < 100 && this.ytg < 85) l += 1;
    }
    return clamp(l, -3.5, 3.5);
  }
  fourth(second: boolean): 'go' | 'punt' | 'fg' {
    const s = this.sq[this.poss].t.strategy, d = this.dist, y = this.ytg, diff = this.diff, left = this.clock;
    const fg = this.fgProb(this.kicker(), y + 17);
    if (this.ot) return second ? (diff < -3 ? 'go' : 'fg') : d <= 1 && s.aggression > 60 && y > 2 ? 'go' : 'fg';
    if (this.q === 4 && left < 300 && diff < 0) {
      if (diff >= -3 && fg > 0.42 && (left < 120 || d > 3)) return 'fg';
      if (left < 200 || (diff < -8 && left < 420)) return diff >= -11 && diff < -8 && fg > 0.7 && d > 4 && left > 30 ? 'fg' : 'go';
    }
    if (this.q === 4 && left < 420 && diff > 0 && diff <= 8 && y > 45) return 'punt';
    if (this.q === 2 && left < 25 && fg > 0.25) return 'fg';
    // chance to convert against the value of kicking
    const conv = clamp(0.68 - 0.045 * (d - 1), 0.1, 0.7);
    let need = y > 65 ? 0.95 : y > 50 ? 0.72 : y > 38 ? 0.5 : fg > 0.55 ? 0.58 : 0.42;
    need -= (s.aggression - 50) * 0.0045; if (this.q >= 3 && diff < -10) need -= 0.14; if (y <= 2) need -= 0.08;
    if (conv + this.r.range(-0.1, 0.1) > need) return 'go';
    return fg > 0.5 || (y <= 36 && fg > 0.36) ? 'fg' : 'punt';
  }
  snap(second = false) {
    this.garbageTime(); this.n++;
    const r = this.r, off = this.poss, def = (off ? 0 : 1) as 0 | 1, diff = this.diff, box = this.box[off];
    if (!this.ot) {
      // victory formation: can the snaps left drain the clock?
      const drain = (4 - this.down) * 38 - this.to[def]! * 36 + 2;
      if (this.q === 4 && diff > 0 && this.clock <= Math.max(0, drain) && this.ytg < 97) return this.kneel();
      if (this.q === 2 && this.clock < 28 && this.ytg > 65) return this.kneel();
      if (this.clock < 9 && this.ytg <= 40 && ((this.q === 4 && diff <= 0 && diff >= -3) || this.q === 2)) { this.fieldGoal(); return; }
    }
    if (this.flag()) return;
    if (this.down === 4) {
      const c = this.fourthCall(this.fourth(second), second);
      if (c === 'punt') return this.punt();
      if (c === 'fg') { if (!this.fieldGoal() && this.ot) this.dead = true; return; }
    }
    const s0 = { down: this.down, dist: this.dist, ytg: this.ytg, side: off };
    const reset = this.stopCall(), l = this.passLogit(), pass = r.chance(sig(l)), o = pass ? this.pass(sig(l)) : this.rush(sig(l)); reset?.();
    box.plays++;
    this.tick(pass && o.stop ? r.int(4, 7) : r.int(5, 7)); this.running = !o.stop;
    const conv = o.scored === 'off' || (o.lost === undefined && o.scored !== 'def' && o.yards >= this.dist);
    if (this.down === 3) { box.third[1]++; if (conv) box.third[0]++; }
    if (this.down === 4) { box.fourth[1]++; if (conv) box.fourth[0]++; }
    if (conv) box.firstDowns++;
    this.hurt(off, def);
    if (o.scored === 'off') { if (!this.rz && this.ytg <= 20) this.redzone(); if (this.rz) box.redzone[0]++; this.touchdown(off, this.last, o.kind, s0); return; }
    if (o.scored === 'def') { this.touchdown(def, this.last, o.kind, s0); return; }
    if (this.g.log) this.say(o.kind, this.last, s0);
    if (o.lost !== undefined) { if (this.ot) { this.dead = true; return; } return this.possess(def, o.lost); }
    this.ytg -= o.yards;
    if (this.ytg >= 100) { // safety
      this.score(def, 2); bump(o.ball, 'safeties'); this.event(def, 'SAF', `${nm(o.ball)} safety`);
      if (this.g.log) this.say('safety', `Safety by ${nm(o.ball)}`, s0);
      if (this.ot) { this.dead = true; return; }
      return this.kickoff(def, true);
    }
    if (conv) { this.down = 1; this.dist = Math.min(10, this.ytg); this.redzone(); if (this.clock < 120 && (this.q === 2 || this.q === 4) && this.running) this.moved = true; return; }
    this.dist -= o.yards; this.down++; this.redzone();
    if (this.down > 4) { if (this.ot) this.dead = true; else this.possess(def, 100 - this.ytg); }
  }
  /** first down inside two minutes: the clock holds while the chains move */ moved = false;
  /** text of the last play, built for the log and for scoring summaries */ last = '';
  kneel() {
    const q = this.sq[this.poss].take('QB', this.n, this.r), b = this.box[this.poss];
    bump(q, 'rushAtt'); bump(q, 'rushYds', -1); b.rushAtt++; b.rushYds--; b.yards--; b.plays++;
    if (this.down === 3) b.third[1]++;
    if (this.down === 4) b.fourth[1]++;
    this.last = `${nm(q)} takes a knee`; if (this.g.log) this.say('kneel', this.last);
    this.tick(2); this.running = true; this.ytg = Math.min(99, this.ytg + 1); this.dist++; this.down++;
    if (this.down > 4) return this.possess(this.poss ? 0 : 1, 100 - this.ytg);
    const def = this.poss ? 0 : 1;
    if (this.q === 4 && this.to[def]! > 0) { this.to[def]!--; this.running = false; }
  }
  /** Flags wipe the snap out: no stats, just yards. Returns true when one was thrown. */
  flag(): boolean {
    const r = this.r, off = this.poss, def = (off ? 0 : 1) as 0 | 1, x = r.next(), fo = this.flagRate[off], fd = this.flagRate[def];
    if (x >= fo + fd) return false;
    const mine = x < fo, side = mine ? off : def, y = r.next();
    let name: string, yds: number, auto = false;
    if (mine) [name, yds] = y < 0.42 ? ['False start', 5] : y < 0.5 ? ['Delay of game', 5] : y < 0.9 ? ['Offensive holding', 10] : ['Unsportsmanlike conduct', 15];
    else [name, yds, auto] = y < 0.34 ? ['Offside', 5, false] : y < 0.5 ? ['Defensive holding', 10, true] : y < 0.76 ? ['Pass interference', Math.min(15, Math.max(1, this.ytg - 2)), true] : ['Personal foul', 15, true];
    const room = mine ? 99 - this.ytg : this.ytg; yds = Math.min(yds, Math.floor(room / 2)); // half the distance, and never onto the goal line
    if (yds === 0 && !auto) return false;
    const b = this.box[side]; b.penalties++; b.penYds += yds;
    if (this.g.log) this.say('flag', `Penalty ${this.sq[side].t.abbr}: ${name}, ${yds} yards`);
    this.running = false;
    if (mine) { this.ytg += yds; this.dist += yds; } else {
      this.ytg -= yds; this.dist -= yds;
      if (auto || this.dist <= 0) { this.down = 1; this.dist = Math.min(10, this.ytg); this.box[off].firstDowns++; }
      this.redzone();
    }
    if (!this.ot && (mine || this.clock > 3)) this.tick(3); // a half cannot end on a defensive foul
    return true;
  }
  hurt(off: 0 | 1, def: 0 | 1) {
    const r = this.r; if (!r.chance(T.injury)) return;
    const on = [...this.sq[off].all, ...this.sq[def].all].filter((b) => b.mark === this.n && !b.out);
    if (!on.length) return;
    const b = r.weighted(on, (v) => Math.exp((75 - v.p.attrs.tgh) * 0.03 + (100 - v.p.health) * 0.015));
    const i = r.weighted(INJURIES, (v) => v[3]); b.out = true;
    this.injuries.push({ playerId: b.p.id, name: i[0], weeks: r.int(i[1], i[2]) });
    if (this.g.log) this.say('injury', `${nm(b)} (${this.sq[b.side].t.abbr}) is hurt: ${i[0].toLowerCase()}`);
  }

  /* ---------- plays from scrimmage ---------- */
  personnel(): { hb: Body[]; fb: Body[]; te: Body[]; wr: Body[]; qb: Body; ol: Body[]; d: Body[] } {
    const o = this.sq[this.poss], dq = this.sq[this.poss ? 0 : 1], r = this.r, n = this.n;
    const pers: Pers = this.ytg <= 3 && this.dist <= 3 && o.t.strategy.offense !== 'flexbone' ? GOAL_LINE : r.weighted(SCHEMES[o.t.strategy.offense].pers, (x) => x[1])[0];
    const many = (s: Squad, p: Pos, c: number) => { const a: Body[] = []; for (let i = 0; i < c; i++) a.push(s.take(p, n, r)); return a; };
    return { qb: o.take('QB', n, r), ol: OL.map((p) => o.take(p, n, r)), hb: many(o, 'HB', pers[0]), fb: many(o, 'FB', pers[1]), te: many(o, 'TE', pers[2]), wr: many(o, 'WR', pers[3]), d: front(dq.t.strategy.defense, pers[3]).map((p) => dq.take(p, n, r)) };
  }
  /** who brings the carrier down, by distance past the line */
  stopper(d: Body[], y: number): Body {
    const b = this.r.weighted(d, (v) => {
      const k = v.p.pos, w = DLPOS.has(k) ? (y <= 1 ? 4 : y <= 4 ? 1.4 : 0.15) : LBPOS.has(k) ? (y <= 1 ? 2.2 : y <= 8 ? 3.4 : 1.4) : k === 'CB' ? (y <= 4 ? 0.7 : 1.8) : (y <= 4 ? 1.1 : 3);
      return w * Math.exp((at(v, 'tak') + at(v, 'prc') - 150) * 0.015);
    });
    bump(b, 'tkl'); if (this.r.chance(0.42)) { const a = this.r.pick(d); if (a !== b) bump(a, 'tkl'); }
    return b;
  }
  /** loose ball: returns what happens to possession, if anything */
  fumble(c: Body, p: number, spot: number, d: Body[], by: Body): { lost?: number; scored?: 'def'; text: string } | null {
    const r = this.r;
    if (!r.chance(p * Math.exp((76 - at(c, 'car')) * 0.03) * (1 + this.wet * 0.5))) return null;
    bump(c, 'fum'); bump(by, 'ff');
    if (!r.chance(T.fumLost)) return { text: ', FUMBLE recovered by the offense' };
    bump(c, 'fumLost'); this.box[this.poss].fumLost++;
    const f = r.pick(d); bump(f, 'fr');
    const back = r.chance(0.3) ? Math.round(this.exp(9)) : 0;
    if (100 - spot - back <= 0 || (r.chance(0.05))) { bump(f, 'defTD'); return { scored: 'def', text: `${nm(f)} ${Math.max(0, 100 - spot)} yd fumble return` }; }
    return { lost: 100 - spot - back, text: `, FUMBLE recovered by ${nm(f)}` };
  }
  rush(pPass: number): Outcome {
    const r = this.r, f = this.personnel(), o = this.sq[this.poss].t.strategy, ds = this.sq[this.poss ? 0 : 1].t.strategy, sch = SCHEMES[o.offense];
    const mob = clamp((at(f.qb, 'spd') - 62) / 20, 0.15, 1.5), x = r.next(), qk = sch.qbRun * mob;
    const option = qk > 0.2, c = x < qk ? f.qb : f.fb.length && x < qk + sch.fbRun ? f.fb[0]! : f.wr.length && x > 1 - sch.jet ? r.pick(f.wr) : f.hb.length ? r.pick(f.hb) : f.qb;
    const box = f.d.filter((b) => DLPOS.has(b.p.pos) || LBPOS.has(b.p.pos));
    const blk = [...f.ol, ...f.te, ...f.fb.filter((b) => b !== c)];
    let wins = 0, tak = 0;
    for (let i = 0; i < blk.length; i++) {
      const b = blk[i]!, v = box[i % box.length] ?? f.d[i]!;
      const a = at(b, 'rbk') * 0.75 + at(b, 'str') * 0.25, dl = DLPOS.has(v.p.pos);
      const e = dl ? at(v, 'bsh') * 0.55 + at(v, 'str') * 0.3 + at(v, 'prc') * 0.15 : at(v, 'bsh') * 0.3 + at(v, 'prc') * 0.35 + at(v, 'tak') * 0.35;
      bump(b, 'rbSnaps');
      if (r.next() < sig(T.sens * T.blockK * (a - e - (i >= 5 ? -6 : 0)))) { wins++; bump(b, 'rbWins'); }
    }
    for (const b of f.d) tak += at(b, 'tak'); tak /= f.d.length;
    const push = (wins / blk.length - 0.5) * 2, blitz = r.chance(ds.blitz * 0.005), read = (Math.max(pPass, sch.fbRun > 0.2 ? T.optionRead : 0) - 0.5) * T.expectRun - (ds.boxFocus - 50) * 0.011 - (this.ytg <= 5 ? 0.25 : 0);
    const vis = (at(c, 'bcv') - tak) * T.sens, power = (at(c, 'btk') * 0.5 + at(c, 'elu') * 0.5 - tak) * T.sens;
    let y: number;
    if (r.next() < sig(T.stuff + T.stuffPush * push - 0.022 * vis - read * 0.8 + (blitz ? 0.3 : 0) - (option ? 0.1 : 0))) y = r.weighted([0, -1, -2, -3, -4, -6], (_, i) => [34, 25, 19, 12, 7, 3][i]!);
    else {
      y = 1 + Math.floor(this.exp(T.gain * Math.exp(T.gainPush * push + 0.016 * power + read * 0.3)));
      if (r.next() < T.breakTackle * Math.exp(0.035 * power + 0.5 * push + read * 0.3 + (blitz ? 0.3 : 0))) {
        y += 3 + Math.floor(this.exp(6.5));
        if (r.next() < T.breakaway * Math.exp((at(c, 'spd') - 89) * 0.05)) y += Math.floor(this.exp(26));
      }
    }
    const td = y >= this.ytg; if (td) y = this.ytg; if (y < this.ytg - 100) y = this.ytg - 100;
    bump(c, 'rushAtt'); bump(c, 'rushYds', y); best(c, 'rushLong', y);
    const bx = this.box[this.poss]; bx.rushAtt++; bx.rushYds += y; bx.yards += y;
    c.energy = Math.max(0, c.energy - 0.05);
    if (td) { bump(c, 'rushTD'); this.last = `${nm(c)} ${y} yd run`; return { yards: y, stop: true, scored: 'off', kind: 'run', ball: c }; }
    const t = this.stopper(f.d, y); if (y < 0) bump(t, 'tfl');
    const safe = this.ytg - y >= 100, fb = safe ? null : this.fumble(c, T.fumRush, this.ytg - y, f.d, t);
    this.last = `${nm(c)} runs for ${y === 0 ? 'no gain' : `${y} yards`} (${nm(t)})`;
    if (fb) { this.last = fb.scored ? fb.text : this.last + fb.text; if (fb.lost !== undefined || fb.scored) return { yards: y, stop: true, ...pick(fb), kind: 'fumble', ball: t }; }
    return { yards: y, stop: false, kind: 'run', ball: t };
  }
  pass(pPass: number): Outcome {
    const r = this.r, f = this.personnel(), os = this.sq[this.poss].t.strategy, ds = this.sq[this.poss ? 0 : 1].t.strategy, sch = SCHEMES[os.offense], bx = this.box[this.poss], qb = f.qb;
    const edge = (pPass - 0.5) * T.expectPass, blitz = r.chance(ds.blitz * 0.0058), man = r.chance(ds.coverage * 0.01);
    // route depth wanted
    const hail = !this.ot && this.clock < 8 && this.ytg > 20, rt = sch.routes, room = this.ytg;
    const deepK = Math.exp((os.aggression - 50) * 0.012 + (blitz ? 0.2 : 0));
    const need = this.down >= 3 && this.dist >= 7;
    let dep = hail ? 3 : r.weighted([0, 1, 2, 3], (_, i) => rt[i]! * (i === 3 ? (room < 22 ? 0 : deepK) : i === 2 ? (room < 11 ? 0 : need ? 1.9 : 1) : i === 1 && need ? 0.8 : 1));
    // protection: each rusher against a named blocker
    const dl = f.d.filter((b) => DLPOS.has(b.p.pos)), lbs = f.d.filter((b) => LBPOS.has(b.p.pos)), rush = dl.slice();
    if (rush.length < 4 && lbs[0]) rush.push(lbs[0]);
    let extra: Body | null = null;
    if (blitz) { const c = lbs.filter((b) => !rush.includes(b)); extra = c.length ? r.pick(c) : f.d[f.d.length - 1]!; rush.push(extra); }
    let sum = 0; const w: number[] = [], who: Body[] = [];
    for (let i = 0; i < rush.length; i++) {
      const v = rush[i]!, b = f.ol[i === 3 && rush.length < 5 && r.chance(0.4) ? 2 : RUSH_MAP[i % 5]!]!; // centers pick up a tackle too
      const a = at(v, 'pmv') * 0.7 + (v.p.pos === 'DT' ? at(v, 'str') : at(v, 'acc')) * 0.3, e = at(b, 'pbk') * 0.8 + at(b, 'str') * 0.1 + at(b, 'awr') * 0.1;
      const z = T.sens * (a - e); sum += z; w.push(Math.exp(z * 0.06) * (v.p.pos === 'DT' ? 0.62 : v === extra ? 0.8 : 1)); who.push(b);
    }
    for (const b of f.ol) bump(b, 'pbSnaps');
    const pr = r.next() < sig(T.pressure + T.pressureK * 1.6 * (sum / rush.length) + (blitz ? T.blitzPressure : 0) + (dep === 3 ? 0.3 : dep === 0 ? -1.3 : 0) + edge * 0.4);
    const legs = (at(qb, 'spd') + at(qb, 'elu')) / 2;
    if (pr) {
      let z = r.next() * w.reduce((a, b) => a + b, 0), i = 0; while (i < w.length - 1 && (z -= w[i]!) > 0) i++;
      const v = rush[i]!, b = who[i]!; bump(v, 'pressures'); bump(b, 'pressuresAllowed');
      if (r.next() < sig(T.sack + T.sens * T.sackK * ((at(v, 'pmv') + at(v, 'acc')) / 2 - (at(qb, 'awr') + at(qb, 'tup')) / 2) - (legs - 70) * 0.018)) {
        let y = -clamp(Math.round(r.normal(6.3, 3)), 1, 16); if (y < this.ytg - 100) y = this.ytg - 100;
        bump(v, 'sacks'); bump(v, 'tkl'); bump(v, 'tfl'); bump(b, 'sacksAllowed');
        bump(qb, 'sacked'); bump(qb, 'sackYds', -y); bump(qb, 'rushAtt'); bump(qb, 'rushYds', y);
        bx.rushAtt++; bx.rushYds += y; bx.yards += y; this.box[this.poss ? 0 : 1].sacks++;
        this.last = `${nm(qb)} sacked by ${nm(v)} for ${y} yards`;
        const fb = this.ytg - y >= 100 ? null : this.fumble(qb, T.fumSack, this.ytg - y, f.d, v);
        if (fb) { this.last = fb.scored ? fb.text : this.last + fb.text; if (fb.scored || fb.lost !== undefined) return { yards: y, stop: true, ...pick(fb), kind: 'fumble', ball: v }; }
        return { yards: y, stop: false, kind: 'sack', ball: v };
      }
    }
    if (!hail && r.next() < (pr ? 0.13 : 0.028) * Math.exp((legs - 70) * 0.045 + (man ? 0.25 : 0))) { // scramble
      let y = Math.floor(this.exp(6.5 + (legs - 70) * 0.06)) + (pr ? -1 : 1);
      if (r.chance(0.06)) y += Math.floor(this.exp(14));
      const td = y >= this.ytg; if (td) y = this.ytg;
      y = Math.max(y, this.ytg - 99);
      bump(qb, 'rushAtt'); bump(qb, 'rushYds', y); best(qb, 'rushLong', y); bx.rushAtt++; bx.rushYds += y; bx.yards += y;
      if (td) { bump(qb, 'rushTD'); this.last = `${nm(qb)} ${y} yd run`; return { yards: y, stop: true, scored: 'off', kind: 'run', ball: qb }; }
      const t = this.stopper(f.d, y); if (y < 0) bump(t, 'tfl'); this.last = `${nm(qb)} scrambles for ${y} yards (${nm(t)})`;
      return { yards: y, stop: r.chance(0.3), kind: 'run', ball: t };
    }
    if (pr && dep >= 2 && !hail && r.chance(0.4)) dep = 1; // hot throw
    // matchups: receivers against named defenders
    const cb: Body[] = [], lb: Body[] = []; let fs: Body = f.d[0]!, ss: Body = f.d[0]!, zone = 0, zn = 0;
    for (const b of f.d) {
      const k = b.p.pos; if (k === 'CB') cb.push(b); else if (k === 'FS') fs = b; else if (k === 'SS') ss = b; else if (LBPOS.has(k) && b !== extra) lb.push(b); else continue;
      zone += at(b, 'zcv') * (LBPOS.has(k) ? 0.4 : 1); zn += LBPOS.has(k) ? 0.4 : 1;
    }
    zone = zn ? zone / zn : 60; cb.sort((a, b) => b.p.ovr - a.p.ovr);
    const si = Math.max(0, dep - 1), q = 0.02 + Math.max(0, at(qb, 'awr') - 50) * 0.0007;
    let tw = 0; const cand: { b: Body; v: Body; open: number; cov: number; w: number }[] = [];
    const add = (b: Body, v: Body, share: number) => {
      const deep = dep === 3, recv = at(b, 'rte') * (deep ? 0.35 : 0.5) + at(b, 'cth') * 0.2 + at(b, 'rls') * 0.1 + at(b, 'spd') * (deep ? 0.35 : 0.2);
      const one = at(v, 'mcv') * 0.55 + at(v, 'prs') * 0.1 + at(v, 'spd') * (deep ? 0.35 : 0.25) + at(v, 'awr') * (deep ? 0 : 0.1);
      const zc = (at(v, 'zcv') * 0.5 + zone * 0.5) * 0.75 + at(v, 'spd') * 0.15 + at(v, 'prc') * 0.1;
      let cov = man ? one : zc; if (deep) cov = cov * 0.75 + at(fs, 'zcv') * 0.25;
      const open = T.sens * clamp(recv - cov, -30, 30) + r.normal(0, 9), ww = share * Math.exp(q * open); tw += ww; cand.push({ b, v, open, cov, w: ww });
    };
    const scr = dep === 0;
    f.wr.forEach((b, i) => add(b, cb[i] ?? lb[i - cb.length] ?? ss, (scr ? [0.26, 0.22, 0.2, 0.15] : SHARE.WR[i]!)[scr ? i : si]!));
    f.te.forEach((b, i) => add(b, i ? (lb[1] ?? fs) : ss, scr ? 0.07 : SHARE.TE[i]![si]!));
    f.hb.forEach((b) => add(b, lb[0] ?? ss, scr ? 0.36 : SHARE.HB[si]!)); f.fb.forEach((b) => add(b, lb[0] ?? ss, scr ? 0.07 : SHARE.FB[si]!));
    let z = r.next() * tw, ti = 0; while (ti < cand.length - 1 && (z -= cand[ti]!.w) > 0) ti++;
    const tg = cand[ti]!, rc = tg.b, cv = tg.v;
    // throw
    bump(qb, 'passAtt'); bx.passAtt++;
    if (pr && r.chance(0.13)) { this.last = `${nm(qb)} throws it away`; return { yards: 0, stop: true, kind: 'incomplete', ball: qb }; }
    bump(rc, 'tgt');
    let acc = dep <= 1 ? at(qb, 'sac') : dep === 2 ? at(qb, 'mac') : at(qb, 'dac') * 0.75 + at(qb, 'thp') * 0.25;
    if (pr) acc = acc * 0.6 + at(qb, 'tup') * 0.4;
    const box = (ds.boxFocus - 50) * 0.006, bl = blitz ? 0.24 : 0, tight = this.ytg <= 12 ? -0.28 : 0;
    const air = Math.min(room, scr ? r.int(-3, 1) : dep === 1 ? r.int(2, 9) : dep === 2 ? r.int(10, 18) : hail ? Math.min(room, 55) : 20 + Math.floor(this.exp(8.5)));
    const cl = (hail ? -2.6 : T.comp[dep]!) + T.sens * T.compQb * (acc - tg.cov) * (scr ? 0.5 : 1) + T.compOpen * tg.open * (scr ? 0.5 : 1) + (pr ? T.compPressure : 0) + box + bl + tight - edge - this.wind * (dep >= 2 ? 0.14 : 0.05) - this.wet * 0.16 + (man ? -0.05 : dep === 1 ? 0.08 : 0);
    const qn = `${nm(qb)}`;
    const pi = T.int[dep]! * (hail ? 3 : 1) * Math.exp(T.sens * T.intQb * (acc - tg.cov) + T.intOpen * tg.open + (pr ? 0.45 : 0) + (man ? -0.15 : 0.1) + edge * 0.3 + this.wet * 0.1);
    const u = r.next();
    if (u < pi) {
      const v = r.chance(0.68) ? cv : r.chance(0.6) ? fs : r.pick(f.d); bump(qb, 'passInt'); bump(v, 'int'); bump(v, 'pd'); bx.ints++;
      const spot = this.ytg - air; // yards behind the defender's own goal line
      if (spot <= 0) { bump(v, 'intYds', 0); this.last = `${qn} INTERCEPTED by ${nm(v)} in the end zone`; return { yards: 0, stop: true, lost: 80, kind: 'int', ball: v }; }
      let back = r.chance(0.35) ? 0 : Math.round(this.exp(15)); const pick6 = back >= 100 - spot || r.chance(0.055); if (pick6) back = 100 - spot;
      bump(v, 'intYds', back);
      if (pick6) { bump(v, 'defTD'); this.last = `${nm(v)} ${back} yd interception return`; return { yards: 0, stop: true, scored: 'def', kind: 'int', ball: v }; }
      const t = r.pick(f.ol); bump(t, 'tkl'); this.last = `${qn} INTERCEPTED by ${nm(v)}, returned ${back} yards`;
      return { yards: 0, stop: true, lost: 100 - spot - back, kind: 'int', ball: v };
    }
    if (r.next() >= sig(cl)) {
      const y = r.next(), drop = 0.1 * Math.exp((76 - at(rc, 'cth')) * 0.04) * (1 + this.wet * 0.4);
      if (y < drop) { bump(rc, 'drops'); this.last = `${qn} pass dropped by ${nm(rc)}`; }
      else if (y < drop + 0.25 * Math.exp((tg.cov - 77) * 0.02)) { bump(cv, 'pd'); this.last = `${qn} pass to ${nm(rc)} broken up by ${nm(cv)}`; }
      else this.last = `${qn} incomplete to ${nm(rc)}`;
      return { yards: 0, stop: true, kind: 'incomplete', ball: cv };
    }
    const run = (at(rc, 'elu') * 0.4 + at(rc, 'btk') * 0.2 + at(rc, 'spd') * 0.4 - at(cv, 'tak') - 8) * T.sens;
    let yac = Math.floor(this.exp(T.yac[dep]! * Math.exp(T.yacK * run + tg.open * 0.008 + (blitz ? 0.18 : 0) + (this.ytg < 15 ? -0.3 : 0))));
    if (scr && r.chance(0.12)) yac = 0;
    if (r.next() < T.yacBreak * Math.exp(0.03 * run + (blitz ? 0.3 : 0))) yac += 5 + Math.floor(this.exp(18));
    let y = air + yac; const td = y >= this.ytg; if (td) y = this.ytg; y = Math.max(y, this.ytg - 99);
    bump(qb, 'passCmp'); bump(qb, 'passYds', y); best(qb, 'passLong', y); bump(rc, 'rec'); bump(rc, 'recYds', y); best(rc, 'recLong', y);
    bx.passCmp++; bx.passYds += y; bx.yards += y;
    if (td) { bump(qb, 'passTD'); bump(rc, 'recTD'); this.last = `${nm(rc)} ${y} yd pass from ${qn}`; return { yards: y, stop: true, scored: 'off', kind: 'pass', ball: rc }; }
    let t: Body; if (r.chance(cv.p.pos === 'CB' ? 0.34 : 0.55) && cv.p.pos !== 'LE') { t = cv; bump(t, 'tkl'); } else t = this.stopper(f.d, y);
    if (y < 0) bump(t, 'tfl');
    this.last = `${qn} pass to ${nm(rc)} for ${y} yards (${nm(t)})`;
    const fb = this.fumble(rc, T.fumRec, this.ytg - y, f.d, t);
    if (fb) { this.last = fb.scored ? fb.text : this.last + fb.text; if (fb.scored || fb.lost !== undefined) return { yards: y, stop: true, ...pick(fb), kind: 'fumble', ball: t }; }
    return { yards: y, stop: r.chance(0.12) && this.clock < 120, kind: 'pass', ball: t };
  }
}
/** LE, RE, DT, DT, blitzer -> the lineman each one meets */
const RUSH_MAP = [4, 0, 1, 3, 2];
const pick = (f: { lost?: number; scored?: 'def' }): { lost?: number; scored?: 'def' } => (f.scored ? { scored: f.scored } : { lost: f.lost! });
