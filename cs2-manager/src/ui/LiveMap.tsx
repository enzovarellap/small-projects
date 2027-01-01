import { useEffect, useRef } from 'react';
import type { MapData, RoundResult } from '../core/types';
import { mapSrc, px } from './bits';
const INK = '#0f2f3d', T = '#ffc14a', CT = '#6db8ff';
interface Props { m: MapData; r: RoundResult; flat: boolean; speed: number; paused: boolean; names: Record<number, string>; /** ids do lado T */ tSide: number[]; mine: number[]; time: { current: number }; onTick: (t: number) => void; onEnd: () => void; label: string }
/** Desenha o replay no mapa real. O relógio fica em time.current para trocar de visão sem voltar o round. */
export function LiveMap(p: Props) {
  const ref = useRef<HTMLCanvasElement>(null), live = useRef(p); live.current = p;
  const { m, flat, r } = p;
  useEffect(() => {
    const cv = ref.current!, ctx = cv.getContext('2d')!, img = new Image(); img.src = mapSrc(m.id, flat);
    const rep = r.replay!, F = rep.frames, end = F.at(-1)!.t, v = flat ? m.img2 : m.img3, tail = 1.2;
    const unit = Math.hypot(v.m[0][0]!, v.m[1][0]!); // px da imagem por unidade do jogo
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
      // câmera: enquadra os vivos; na tática, o mapa inteiro
      const fit = Math.min(W / v.w, H / v.h) * .97; let want = { x: v.w / 2, y: v.h / 2, k: fit };
      if (!flat) { const L = scr.filter((_, j) => !dead(j)); if (L.length) { const X = L.map((q) => q[0]), Y = L.map((q) => q[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y); want = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 - 10, k: Math.max(fit, Math.min(1.05, W / (x1 - x0 + 190), H / (y1 - y0 + 220))) }; } }
      if (!cam) cam = want; else { const g = 1 - Math.exp(-dt * 2.2); cam = { x: cam.x + (want.x - cam.x) * g, y: cam.y + (want.y - cam.y) * g, k: cam.k + (want.k - cam.k) * g }; }
      const k = cam.k, S = (q: readonly number[]): [number, number] => [(q[0]! - cam!.x) * k + W / 2, (q[1]! - cam!.y) * k + H / 2], R = unit * k;
      ctx.clearRect(0, 0, W, H); if (img.complete && img.naturalWidth) { const [x, y] = S([0, 0]); ctx.drawImage(img, x, y, v.w * k, v.h * k); }
      const sq = flat ? 1 : .72;
      for (const s of ['A', 'B'] as const) { const [x, y] = S(px(m, flat, m.nodes[m.site[s]]!)); ctx.fillStyle = '#b5331dcc'; ctx.font = `700 ${Math.max(15, 60 * R)}px "Familjen Grotesk"`; ctx.textAlign = 'center'; ctx.fillText(s, x, y + 6); }
      // granadas: fogo no chão; fumaça por cima
      const act = nades.filter((e) => e.t <= ft && ft <= e.t + Math.max(.5, e.dur));
      for (const e of act) { const [x, y] = S(px(m, flat, e.pos)), age = ft - e.t;
        if (e.nade === 'fire') { const q = 125 * R * Math.min(1, age * 3); ctx.fillStyle = '#f2662bd0'; ctx.beginPath(); ctx.ellipse(x, y, q, q * sq, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#ffc14ac0'; for (let c = 0; c < 6; c++) { ctx.beginPath(); ctx.arc(x + Math.cos(c * 1.9) * q * .55, y + Math.sin(c * 2.7) * q * sq * .5, q * (.1 + .05 * Math.sin(ft * 9 + c)), 0, 7); ctx.fill(); } }
        else if (e.nade === 'he' || e.nade === 'flash') { const q = Math.min(1, age / .5); ctx.strokeStyle = e.nade === 'he' ? '#ff8a5c' : '#fff'; ctx.globalAlpha = 1 - q; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(x, y, (30 + 190 * q) * R, (30 + 190 * q) * R * sq, 0, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; } }
      rep.ids.forEach((id, j) => { if (!dead(j)) return; const [x, y] = S(scr[j]!), c = P.tSide.includes(id) ? T : CT; for (const [w, s] of [[6, INK], [2.6, c]] as const) { ctx.strokeStyle = s; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x - 4, y - 4); ctx.lineTo(x + 4, y + 4); ctx.moveTo(x + 4, y - 4); ctx.lineTo(x - 4, y + 4); ctx.stroke(); } });
      if (plant && plant.t <= ft) { const [x, y] = S(px(m, flat, plant.pos)), on = over && over.t <= ft; ctx.fillStyle = on && over!.type === 'explode' ? '#ff8a5c' : Math.floor(ft * 2) % 2 && !on ? '#ff4d2e' : INK; if (on && over!.type === 'explode') { const q = Math.min(1, (t - over!.t) / 1.2); ctx.globalAlpha = .75 * (1 - q * .6); ctx.beginPath(); ctx.ellipse(x, y, 520 * R * q, 520 * R * q * sq, 0, 0, 7); ctx.fill(); ctx.globalAlpha = 1; } ctx.beginPath(); ctx.roundRect(x - 8, y - 6, 16, 12, 3); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke(); }
      const order = rep.ids.map((_, j) => j).filter((j) => !dead(j)).sort((x, y) => scr[x]![1] - scr[y]![1]), h = flat ? 0 : 17, box: number[][] = [];
      for (const j of order) { const [x, y] = S(scr[j]!), c = P.tSide.includes(rep.ids[j]!) ? [T, '#a8720a'] : [CT, '#1d5ca3'];
        if (h) { ctx.fillStyle = '#0005'; ctx.beginPath(); ctx.ellipse(x + 3, y + 2, 8, 4.5, 0, 0, 7); ctx.fill(); ctx.fillStyle = c[1]!; ctx.beginPath(); ctx.roundRect(x - 5.5, y - h, 11, h + 1, 4); ctx.fill(); }
        ctx.fillStyle = c[0]!; ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(x, y - h, 7.5, 0, 7); ctx.fill(); ctx.stroke();
        if (a.bomb === rep.ids[j]) { ctx.fillStyle = '#ff4d2e'; ctx.beginPath(); ctx.roundRect(x + 5, y - h + 2, 9, 8, 2); ctx.fill(); ctx.stroke(); } }
      for (const e of act) if (e.nade === 'smoke') { const [x, y] = S(px(m, flat, e.pos)), q = 135 * R * Math.min(1, (ft - e.t) * 2.2), fade = Math.min(1, (e.t + e.dur - ft) / 1.5); ctx.globalAlpha = .9 * fade; ctx.fillStyle = '#cfd6d6'; for (const [dx, dy, s] of [[-.45, .1, .72], [.45, .12, .7]] as const) { ctx.beginPath(); ctx.arc(x + dx * q, y + dy * q - (flat ? 0 : q * .3), q * s, 0, 7); ctx.fill(); } ctx.fillStyle = '#f6f6f2'; ctx.beginPath(); ctx.arc(x, y - (flat ? .2 : .55) * q, q * .78, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
      for (const e of kills) if (e.t <= ft && ft - e.t < .7) { const s = rep.ids.indexOf(e.killer), d = rep.ids.indexOf(e.victim); if (s < 0 || d < 0) continue; const [x, y] = S(scr[s]!), [X, Y] = S(px(m, flat, e.pos)); ctx.globalAlpha = 1 - (ft - e.t) / .7; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(X, Y - h); ctx.stroke(); ctx.globalAlpha = 1; }
      ctx.font = '600 12.5px "Familjen Grotesk"'; ctx.textAlign = 'left';
      for (const j of order) { const id = rep.ids[j]!, [x, y] = S(scr[j]!), s = P.names[id] ?? '', w = ctx.measureText(s).width + 10, me = P.mine.includes(id);
        const spots = [[x - w / 2, y - h - 28], [x - w / 2, y + 7], [x + 12, y - h - 9], [x - w - 12, y - h - 9]]; let g = spots.find(([X, Y]) => X! > 0 && X! + w < W && Y! > 0 && !box.some((o) => X! < o[0]! + o[2]! + 2 && X! + w + 2 > o[0]! && Y! < o[1]! + 19 && Y! + 19 > o[1]!)) ?? null; if (!g) { if (!me) continue; g = spots[0]!; }
        box.push([g[0]!, g[1]!, w]); ctx.fillStyle = me ? '#fff' : INK; ctx.beginPath(); ctx.roundRect(g[0]!, g[1]!, w, 18, 6); ctx.fill(); ctx.fillStyle = me ? INK : P.tSide.includes(id) ? '#ffdf9c' : '#cfe6ff'; ctx.fillText(s, g[0]! + 5, g[1]! + 13.5); }
      if (!ended && t >= end + tail * P.speed - .001) { ended = true; P.onEnd(); }
    };
    raf = requestAnimationFrame(draw); return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [m, flat, r]);
  return <canvas ref={ref} role="img" aria-label={p.label} />;
}
