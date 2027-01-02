import { useEffect, useRef } from 'react';
import type { MapData, RoundResult } from '../core/types';
import { FLOORS, isLow, mapSrc, px } from './bits';
import { stand, top, type Gun } from './mini';
import { WEAPONS } from '../engine';
const INK = '#0f2f3d';
const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
interface Props { m: MapData; r: RoundResult; flat: boolean; speed: number; paused: boolean; names: Record<number, string>; /** ids do lado T */ tSide: number[]; mine: number[]; time: { current: number }; onTick: (t: number) => void; onEnd: () => void; label: string }
/** Desenha o replay no mapa real. O relógio fica em time.current para trocar de visão sem voltar o round. */
export function LiveMap(p: Props) {
  const ref = useRef<HTMLCanvasElement>(null), live = useRef(p); live.current = p;
  const { m, flat, r } = p;
  useEffect(() => {
    const cv = ref.current!, ctx = cv.getContext('2d')!, img = new Image(); img.src = mapSrc(m.id, flat);
    const rep = r.replay!, F = rep.frames, end = F.at(-1)!.t, v = flat ? m.img2 : m.img3, tail = 1.2;
    const unit = Math.hypot(v.m[0][0]!, v.m[1][0]!); // px da imagem por unidade do jogo
    const grow = v.low ? Math.hypot(v.low.m[0][0]!, v.low.m[1][0]!) / unit : 1; // o andar de baixo sai ampliado
    const gun = (id: number): Gun => { const g = r.load[id]; const w = g ? g.weapon || g.pistol : ''; const c = WEAPONS[w]?.cat; return c === 'sniper' ? 'long' : c === 'rifle' || c === 'heavy' ? 'rifle' : 'short'; };
    const walked = rep.ids.map(() => 0), was: (number[] | undefined)[] = rep.ids.map(() => undefined), look = rep.ids.map(() => 0);
    let raf = 0, last = 0, told = -1, ended = false, cam: { x: number; y: number; k: number } | null = null, W = 0, H = 0;
    const size = () => { const b = cv.getBoundingClientRect(), d = Math.min(3, devicePixelRatio || 1); W = b.width; H = b.height; cv.width = Math.round(W * d); cv.height = Math.round(H * d); ctx.setTransform(d, 0, 0, d, 0, 0); };
    size(); const ro = new ResizeObserver(size); ro.observe(cv);
    const kills = r.events.filter((e) => e.type === 'kill'), nades = r.events.filter((e) => e.type === 'nade'), plant = r.events.find((e) => e.type === 'plant'), over = r.events.find((e) => e.type === 'explode' || e.type === 'defuse');
    const deadAt = new Map(kills.map((k) => [k.victim, k.t]));
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const P = live.current, dt = Math.min(.1, (now - (last || now)) / 1000); last = now;
      if (!P.paused) P.time.current = Math.min(end + tail * P.speed, P.time.current + dt * P.speed);
      const t = P.time.current, ft = Math.min(t, end);
      if (Math.floor(t * 4) !== told) { told = Math.floor(t * 4); P.onTick(ft); }
      let i = Math.min(F.length - 1, Math.max(0, Math.floor(ft * 2))); while (i > 0 && F[i]!.t > ft) i--; while (i < F.length - 1 && F[i + 1]!.t <= ft) i++;
      const a = F[i]!, b = F[Math.min(F.length - 1, i + 1)]!, u = b.t > a.t ? Math.min(1, (ft - a.t) / (b.t - a.t)) : 0;
      const pos = (j: number): number[] => [0, 1, 2].map((c) => a.pos[j * 3 + c]! + (b.pos[j * 3 + c]! - a.pos[j * 3 + c]!) * u), at = rep.ids.map((_, j) => pos(j)), scr = at.map((q) => px(m, flat, q));
      const dead = (j: number) => { const d = deadAt.get(rep.ids[j]!); return d !== undefined ? d <= ft : a.hp[j]! <= 0; };
      // câmera: enquadra os vivos; na tática, o mapa inteiro ou só o andar onde há gente
      const fit = Math.min(W / v.w, H / v.h) * .97; let want = { x: v.w / 2, y: v.h / 2, k: fit };
      if (flat && v.low) { const on = at.filter((_, j) => !dead(j)).map((q) => isLow(v, q)); if (on.length && on.every((q) => q === on[0])) { const [x, y, w, h] = on[0] ? v.low.box : v.low.up; want = { x: x! + w! / 2, y: y! + h! / 2, k: Math.min(W / w!, H / h!) * .97 }; } }
      if (!flat) { const L = scr.filter((_, j) => !dead(j)); if (L.length) { const X = L.map((q) => q[0]), Y = L.map((q) => q[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y); want = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 - 10, k: Math.max(fit, Math.min(1.05, W / (x1 - x0 + 190), H / (y1 - y0 + 220))) }; } }
      if (!cam) cam = want; else { const g = 1 - Math.exp(-dt * 2.2); cam = { x: cam.x + (want.x - cam.x) * g, y: cam.y + (want.y - cam.y) * g, k: cam.k + (want.k - cam.k) * g }; }
      const k = cam.k, S = (q: readonly number[]): [number, number] => [(q[0]! - cam!.x) * k + W / 2, (q[1]! - cam!.y) * k + H / 2], R = unit * k;
      ctx.clearRect(0, 0, W, H); if (img.complete && img.naturalWidth) { const [x, y] = S([0, 0]); ctx.drawImage(img, x, y, v.w * k, v.h * k); }
      const sq = flat ? 1 : .72, big = (q: readonly number[]) => R * (isLow(v, q) ? grow : 1);
      if (v.low) { ctx.fillStyle = '#fff'; ctx.font = '700 15px "Familjen Grotesk"'; for (const [f, s] of FLOORS) { const q = f === 'up' ? v.low.up : v.low.box, [x, y] = S([q[0]! + (f === 'up' ? 20 : q[2]! - 20), q[1]! + (f === 'up' ? 40 : q[3]! - 20)]); ctx.textAlign = f === 'up' ? 'left' : 'right'; ctx.fillText(s, x, y); } }
      for (const s of ['A', 'B'] as const) { const [x, y] = S(px(m, flat, m.nodes[m.site[s]]!)); ctx.fillStyle = '#b5331dcc'; ctx.font = `700 ${Math.max(15, 60 * R)}px "Familjen Grotesk"`; ctx.textAlign = 'center'; ctx.fillText(s, x, y + 6); }
      // granadas: fogo no chão; fumaça por cima
      const act = nades.filter((e) => e.t <= ft && ft <= e.t + Math.max(.5, e.dur));
      for (const e of act) { const [x, y] = S(px(m, flat, e.pos)), age = ft - e.t, R = big(e.pos);
        if (e.nade === 'fire') { const q = 125 * R * Math.min(1, age * 3); ctx.fillStyle = '#f2662bd0'; ctx.beginPath(); ctx.ellipse(x, y, q, q * sq, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#ffc14ac0'; for (let c = 0; c < 6; c++) { ctx.beginPath(); ctx.arc(x + Math.cos(c * 1.9) * q * .55, y + Math.sin(c * 2.7) * q * sq * .5, q * (.1 + .05 * Math.sin(ft * 9 + c)), 0, 7); ctx.fill(); } }
        else if (e.nade === 'he' || e.nade === 'flash') { const q = Math.min(1, age / .5); ctx.strokeStyle = e.nade === 'he' ? '#ff8a5c' : '#fff'; ctx.globalAlpha = 1 - q; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(x, y, (30 + 190 * q) * R, (30 + 190 * q) * R * sq, 0, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; } }
      // bonecos: andando olham para onde vão; parados, para o inimigo mais perto; atirando, para o alvo
      const size = Math.max(.8, Math.min(1.3, k * 1.25)), side = (j: number) => (P.tSide.includes(rep.ids[j]!) ? 'T' : 'CT'), draw1 = flat ? top : stand;
      const mini = (j: number) => {
        const id = rep.ids[j]!, q = at[j]!, old = was[j] ?? q, go = Math.hypot(b.pos[j * 3]! - a.pos[j * 3]!, b.pos[j * 3 + 1]! - a.pos[j * 3 + 1]!), d = deadAt.get(id), out = dead(j); was[j] = q;
        let aim: number[] | undefined; const hit = kills.find((e) => e.killer === id && ft >= e.t - .4 && ft < e.t + .7);
        if (hit) aim = hit.pos; else if (go > 12) aim = [b.pos[j * 3]!, b.pos[j * 3 + 1]!, q[2]!]; else if (!out) { let far = 1e9; at.forEach((o, i) => { if (side(i) === side(j) || dead(i)) return; const g = Math.hypot(o[0]! - q[0]!, o[1]! - q[1]!) + Math.abs(o[2]! - q[2]!) * 4; if (g < far) { far = g; aim = o; } }); }
        if (aim && !out) { const o = px(m, flat, [aim[0]!, aim[1]!, q[2]!]), c = scr[j]!; if (Math.hypot(o[0] - c[0], o[1] - c[1]) > .5) { const w = Math.atan2(o[1] - c[1], o[0] - c[0]), g = Math.atan2(Math.sin(w - look[j]!), Math.cos(w - look[j]!)); look[j] = look[j]! + g * (calm || !was[j] ? 1 : 1 - Math.exp(-dt * 14)); } }
        walked[j] = walked[j]! + Math.min(60, Math.hypot(q[0]! - old[0]!, q[1]! - old[1]!)) / 110;
        const [x, y] = S(scr[j]!); draw1(ctx, x, y, { side: side(j), face: look[j]!, step: !out && go > 12 && !calm ? walked[j]! % 1 || .01 : 0, gun: gun(id), bomb: !out && a.bomb === id, fall: out ? (calm || d === undefined ? 1 : Math.min(1, (ft - d) / .5 + .05)) : 0, scale: size });
      };
      rep.ids.forEach((_, j) => { if (dead(j)) mini(j); });
      if (plant && plant.t <= ft) { const [x, y] = S(px(m, flat, plant.pos)), on = over && over.t <= ft, R = big(plant.pos); ctx.fillStyle = on && over!.type === 'explode' ? '#ff8a5c' : Math.floor(ft * 2) % 2 && !on ? '#ff4d2e' : INK; if (on && over!.type === 'explode') { const q = Math.min(1, (t - over!.t) / 1.2); ctx.globalAlpha = .75 * (1 - q * .6); ctx.beginPath(); ctx.ellipse(x, y, 520 * R * q, 520 * R * q * sq, 0, 0, 7); ctx.fill(); ctx.globalAlpha = 1; } ctx.beginPath(); ctx.roundRect(x - 8, y - 6, 16, 12, 3); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke(); }
      const order = rep.ids.map((_, j) => j).filter((j) => !dead(j)).sort((x, y) => scr[x]![1] - scr[y]![1]), h = flat ? 0 : 17 * size, box: number[][] = [];
      for (const j of order) mini(j);
      for (const e of act) if (e.nade === 'smoke') { const [x, y] = S(px(m, flat, e.pos)), q = 135 * big(e.pos) * Math.min(1, (ft - e.t) * 2.2), fade = Math.min(1, (e.t + e.dur - ft) / 1.5); ctx.globalAlpha = .9 * fade; ctx.fillStyle = '#cfd6d6'; for (const [dx, dy, s] of [[-.45, .1, .72], [.45, .12, .7]] as const) { ctx.beginPath(); ctx.arc(x + dx * q, y + dy * q - (flat ? 0 : q * .3), q * s, 0, 7); ctx.fill(); } ctx.fillStyle = '#f6f6f2'; ctx.beginPath(); ctx.arc(x, y - (flat ? .2 : .55) * q, q * .78, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
      for (const e of kills) if (e.t <= ft && ft - e.t < .7) { const s = rep.ids.indexOf(e.killer), d = rep.ids.indexOf(e.victim); if (s < 0 || d < 0 || isLow(v, at[s]!) !== isLow(v, e.pos)) continue; const [x, y] = S(scr[s]!), [X, Y] = S(px(m, flat, e.pos)); ctx.globalAlpha = 1 - (ft - e.t) / .7; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(X, Y - h); ctx.stroke(); ctx.globalAlpha = 1; }
      const tall = (flat ? 11 : 32) * size; ctx.font = '600 12.5px "Familjen Grotesk"'; ctx.textAlign = 'left';
      for (const j of order) { const id = rep.ids[j]!, [x, y] = S(scr[j]!), s = P.names[id] ?? '', w = ctx.measureText(s).width + 10, me = P.mine.includes(id);
        const spots = [[x - w / 2, y - tall - 20], [x - w / 2, y + 7 + (flat ? 6 : 0)], [x + 15, y - h - 9], [x - w - 15, y - h - 9]]; let g = spots.find(([X, Y]) => X! > 0 && X! + w < W && Y! > 0 && !box.some((o) => X! < o[0]! + o[2]! + 2 && X! + w + 2 > o[0]! && Y! < o[1]! + 19 && Y! + 19 > o[1]!)) ?? null; if (!g) { if (!me) continue; g = spots[0]!; }
        box.push([g[0]!, g[1]!, w]); ctx.fillStyle = me ? '#fff' : INK; ctx.beginPath(); ctx.roundRect(g[0]!, g[1]!, w, 18, 6); ctx.fill(); ctx.fillStyle = me ? INK : P.tSide.includes(id) ? '#ffdf9c' : '#cfe6ff'; ctx.fillText(s, g[0]! + 5, g[1]! + 13.5); }
      if (!ended && t >= end + tail * P.speed - .001) { ended = true; P.onEnd(); }
    };
    raf = requestAnimationFrame(draw); return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [m, flat, r]);
  return <canvas ref={ref} role="img" aria-label={p.label} />;
}
