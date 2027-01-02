/** Bonecos da partida. Desenho próprio, em canvas. CT: capacete com viseira e colete. TR: gorro, lenço e mochila. */
export type Gun = 'long' | 'rifle' | 'short';
export interface Mini { side: 'T' | 'CT'; /** para onde olha, em radianos na tela */ face: number; /** passo, em voltas; parado = 0 */ step: number; gun: Gun; bomb: boolean; /** 0 em pé, 1 no chão */ fall: number; scale: number }
const INK = '#0f2f3d';
const LOOK = {
  T: { main: '#ffc14a', dark: '#a8720a', leg: '#6b4a1c', skin: '#e9b48a', gear: '#7a3f1d' },
  CT: { main: '#6db8ff', dark: '#1d5ca3', leg: '#17365c', skin: '#e9b48a', gear: '#123a66' },
} as const;
const LEN: Record<Gun, number> = { long: 21, rifle: 15, short: 9 };
type C = CanvasRenderingContext2D;
const box = (c: C, x: number, y: number, w: number, h: number, r: number, f: string, line = 1.6) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); if (line) { c.strokeStyle = INK; c.lineWidth = line; c.stroke(); } };
const rod = (c: C, x: number, y: number, X: number, Y: number, w: number, f: string) => { c.lineCap = 'round'; c.strokeStyle = f; c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.lineTo(X, Y); c.stroke(); };

/** Em pé na visão semi 3D. (x, y) é o chão; o boneco tem uns 32 px de altura. */
export function stand(c: C, x: number, y: number, m: Mini): void {
  const k = LOOK[m.side], dx = Math.cos(m.face), dy = Math.sin(m.face), flip = dx < 0 ? -1 : 1, back = dy < -.45, s = Math.sin(m.step * 6.283), bob = m.step ? Math.abs(s) * 1.2 : 0;
  c.save(); c.translate(x, y); c.scale(m.scale, m.scale);
  c.fillStyle = '#0006'; c.beginPath(); c.ellipse(2, 0, 10, 4.5, 0, 0, 7); c.fill();
  if (m.fall) { c.globalAlpha = 1 - m.fall * .35; c.translate(0, -3 * m.fall); c.rotate(flip * -1.45 * m.fall); }
  const gun = () => { const gx = dx * 3, gy = -15 - bob, L = LEN[m.gun], X = gx + dx * L, Y = gy + dy * L * .6; rod(c, gx - dx * 4, gy - dy * 2.4, X, Y, 4.6, INK); rod(c, gx - dx * 3, gy - dy * 1.8, X - dx, Y - dy * .6, 1.8, '#9fb3bd'); c.fillStyle = k.skin; c.beginPath(); c.arc(gx + dx * 5, gy + dy * 3, 2, 0, 7); c.fill(); };
  const pack = () => { if (m.side === 'T' || m.bomb) box(c, back ? -5 : -flip * 4 - 5 - flip * 3, -20 - bob, 10, 10, 3, m.bomb ? '#ff4d2e' : k.gear); };
  // pernas: cada uma num tempo do passo
  rod(c, -2.6, -9 - bob, -3 + s * 3.2, -1.5, 6.4, INK); rod(c, 2.6, -9 - bob, 3 - s * 3.2, -1.5, 6.4, INK);
  rod(c, -2.6, -9 - bob, -3 + s * 3.2, -1.5, 3.8, k.leg); rod(c, 2.6, -9 - bob, 3 - s * 3.2, -1.5, 3.8, k.leg);
  if (back && !m.fall) gun(); if (!back) pack();
  box(c, -6, -21 - bob, 12, 13, 4, k.main);
  if (m.side === 'CT') { box(c, -4.6, -18.5 - bob, 9.2, 8, 2, k.dark, 0); c.fillStyle = '#fff9'; c.fillRect(-3.2, -17 - bob, back ? 6.4 : 3, 1.8); } else { c.strokeStyle = k.dark; c.lineWidth = 2; c.beginPath(); c.moveTo(-4, -19 - bob); c.lineTo(4, -10 - bob); c.stroke(); }
  if (back) pack();
  // cabeça
  const hy = -25.5 - bob; c.lineWidth = 1.6; c.strokeStyle = INK;
  c.fillStyle = back ? k.dark : k.skin; c.beginPath(); c.arc(0, hy, 5.6, 0, 7); c.fill(); c.stroke();
  if (m.side === 'CT') {
    c.fillStyle = k.dark; c.beginPath(); c.arc(0, hy - .6, 6.6, Math.PI, 0); c.lineTo(6.6, hy + (back ? 3 : .6)); c.lineTo(-6.6, hy + (back ? 3 : .6)); c.closePath(); c.fill(); c.stroke();
    if (!back) box(c, dx * 2.4 - 4, hy - .4, 8, 3.2, 1.5, '#d8f0ff', 1);
  } else {
    c.fillStyle = k.gear; c.beginPath(); c.arc(0, hy - .8, 6, Math.PI, 0); c.closePath(); c.fill(); c.stroke();
    if (!back) { c.fillStyle = k.main; c.beginPath(); c.moveTo(-5, hy + 1.6); c.lineTo(5, hy + 1.6); c.lineTo(dx * 2, hy + 7); c.closePath(); c.fill(); c.stroke(); c.fillStyle = INK; c.fillRect(dx * 2.2 - 2.8, hy - .2, 1.7, 1.7); c.fillRect(dx * 2.2 + 1.1, hy - .2, 1.7, 1.7); } else { c.fillStyle = k.main; c.fillRect(-1.6, hy + 2, 3.2, 5); }
  }
  if (!back && !m.fall) gun();
  c.restore();
}

/** De cima, na visão tática: ombros, cabeça e arma apontada. */
export function top(c: C, x: number, y: number, m: Mini): void {
  const k = LOOK[m.side], s = Math.sin(m.step * 6.283) * 2;
  c.save(); c.translate(x, y); c.scale(m.scale, m.scale); c.rotate(m.face); if (m.fall) c.globalAlpha = 1 - m.fall * .5;
  c.fillStyle = '#0005'; c.beginPath(); c.ellipse(1, 2, 9, 11, 0, 0, 7); c.fill();
  if (!m.fall && m.step) { rod(c, 0, -4, s * 2, -4, 5, INK); rod(c, 0, 4, -s * 2, 4, 5, INK); }
  if (m.side === 'T' || m.bomb) box(c, -11, -5, 8, 10, 3, m.bomb ? '#ff4d2e' : k.gear);
  if (!m.fall) { rod(c, 2, 4, 5 + LEN[m.gun], 2, 4.8, INK); rod(c, 3, 4, 4 + LEN[m.gun], 2, 1.8, '#9fb3bd'); }
  box(c, -5, -10, 10, 20, 5, k.main, 1.8);
  if (m.side === 'CT') box(c, -3, -6, 6, 12, 2, k.dark, 0);
  c.strokeStyle = INK; c.lineWidth = 1.8; c.fillStyle = m.side === 'CT' ? k.dark : k.gear; c.beginPath(); c.arc(0, 0, 5.6, 0, 7); c.fill(); c.stroke();
  if (m.side === 'CT') box(c, 2, -3.4, 3.2, 6.8, 1.5, '#d8f0ff', 1); else { c.fillStyle = k.main; c.beginPath(); c.arc(0, 0, 5, -.7, .7); c.lineTo(1.5, 0); c.closePath(); c.fill(); }
  c.restore();
}
