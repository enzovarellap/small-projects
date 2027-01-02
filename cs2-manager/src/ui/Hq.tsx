type P3 = [number, number, number];
const S = .262, A = -41 * Math.PI / 180, C = Math.cos(A), N = Math.sin(A);
const q = (x: number, y: number, z: number) => { const u = x - 500, v = y - 500; return [+(196 + S * (u * C - v * N)).toFixed(1), +(166 + S * ((u * N + v * C) * .66 - z)).toFixed(1)] as const; };
const Pg = ({ a, f }: { a: P3[]; f: string }) => <polygon points={a.map((p) => q(...p).join(',')).join(' ')} fill={f} />;
const rect = (x: number, y: number, X: number, Y: number): [number, number][] => [[x, y], [X, y], [X, Y], [x, Y]];
function Box({ r, z = 0, h, c }: { r: [number, number, number, number]; z?: number; h: number; c: [string, string, string] }) {
  const k = rect(...r), up = k.map(([x, y]) => q(x, y, z + h)), dn = k.map(([x, y]) => q(x, y, z));
  return <>{k.map((_, i) => { const j = (i + 1) % 4, dx = up[j]![0] - up[i]![0], dy = up[j]![1] - up[i]![1]; return dx < -.5 ? <polygon key={i} points={[up[i], up[j], dn[j], dn[i]].map((p) => p!.join(',')).join(' ')} fill={Math.abs(dy) > Math.abs(dx) ? c[2] : c[1]} /> : null; })}<polygon points={up.map((p) => p.join(',')).join(' ')} fill={c[0]} /></>;
}
const Room = ({ r: [x, y, X, Y], f, w1, w2, h = 170 }: { r: [number, number, number, number]; f: string; w1: string; w2: string; h?: number }) => <><Pg a={[[x, y, 0], [X, y, 0], [X, y, h], [x, y, h]]} f={w1} /><Pg a={[[X, y, 0], [X, Y, 0], [X, Y, h], [X, y, h]]} f={w2} /><Pg a={rect(x, y, X, Y).map(([a, b]) => [a, b, 0])} f={f} /></>;
const Desk = ({ x, y }: { x: number; y: number }) => <><Box r={[x, y + 20, x + 62, y + 46]} h={34} c={['#f0e3cf', '#8f7c64', '#ab967b']} /><Box r={[x + 8, y + 24, x + 54, y + 30]} z={34} h={34} c={['#0f2f3d', '#2e7f9c', '#0f2f3d']} /><Box r={[x + 18, y + 60, x + 46, y + 84]} h={36} c={['#d06a45', '#8a3d23', '#a94f31']} /></>;
export type Room4 = 'elenco' | 'academy' | 'caixa' | 'mercado' | 'tecnico';
/** A sede: cada sala leva a uma parte do clube */
export function Hq({ go, n, off }: { /** com o tempo correndo as salas não abrem */ off?: boolean; go: (r: Room4) => void; n: { team: number; kids: number } }) {
  const lab = (x: number, y: number, z: number, t: string, r: Room4) => { const [a, b] = q(x, y, z), W = t.length * 7.4 + 20; return <g key={r} role="button" tabIndex={off ? -1 : 0} aria-disabled={off} aria-label={`Ir para ${t}`} onClick={() => { if (!off) go(r); }} onKeyDown={(e) => { if (!off && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); go(r); } }}><rect x={a - W / 2 - 4} y={b - 27} width={W + 8} height={46} fill="transparent" style={{ fill: 'transparent' }} /><rect x={a - W / 2} y={b - 16} width={W} height="24" rx="8" fill="#0f2f3d" /><text x={a} y={b + 1} fontSize="14" fontWeight="600" textAnchor="middle" fill="#fff">{t}</text></g>; };
  const G: [string, string, string] = ['#ffc14a', '#a6720f', '#c98d22'], B: [string, string, string] = ['#2f7793', '#0f2f3d', '#1b4f63'];
  return <svg className="hq" viewBox="0 0 390 328" fill="none" role="group" aria-label="Sede do clube">
    <Pg a={[[-40, -10, -130], [1010, -10, -130], [1010, 1030, -130], [-40, 1030, -130]]} f="#153f50" /><Box r={[0, 0, 980, 980]} z={-120} h={120} c={['#c9cfc8', '#5f3a25', '#7a4c31']} />
    <Room r={[20, 20, 480, 460]} f="#e9b27c" w1="#f4dcc0" w2="#d9b892" /><Box r={[60, 24, 440, 30]} z={70} h={80} c={['#0f2f3d', '#17657f', '#0f2f3d']} />{Array.from({ length: Math.min(5, n.team) }, (_, i) => <Desk key={i} x={40 + i * 84} y={130} />)}<Box r={[150, 310, 350, 400]} h={30} c={['#8c5a3c', '#53321f', '#6b4229']} />
    <Room r={[500, 20, 960, 460]} f="#9cc3c9" w1="#dcecee" w2="#a9c6cb" />{Array.from({ length: Math.min(5, n.kids) }, (_, i) => <Desk key={i} x={520 + i * 84} y={90} />)}<Box r={[560, 300, 660, 380]} h={30} c={G} /><Box r={[760, 300, 900, 380]} h={30} c={G} />
    <Room r={[20, 490, 480, 960]} f="#c98d6a" w1="#eccfb9" w2="#c39b7f" h={110} /><Box r={[120, 620, 360, 800]} h={38} c={['#6b3f28', '#3e2214', '#53301d']} /><Box r={[160, 650, 210, 690]} z={38} h={8} c={['#fff', '#ccc', '#ddd']} /><Box r={[250, 720, 300, 760]} z={38} h={8} c={['#fff', '#ccc', '#ddd']} />{[[70, 640], [70, 730], [390, 640], [390, 730]].map(([x, y]) => <Box key={`${x}${y}`} r={[x!, y!, x! + 34, y! + 34]} h={44} c={B} />)}
    <Room r={[500, 490, 960, 960]} f="#8fa88f" w1="#dbe4d4" w2="#a7b9a4" h={110} /><Box r={[560, 620, 600, 860]} h={90} c={G} /><Box r={[680, 600, 900, 640]} h={60} c={['#e8ede5', '#8b9890', '#a3b0a7']} /><Box r={[720, 740, 860, 850]} h={26} c={B} />
    {lab(270, 20, 215, 'Time principal', 'elenco')}{lab(740, 20, 205, 'Academy', 'academy')}{lab(200, 720, 140, 'Diretoria', 'caixa')}{lab(760, 760, 140, 'Mercado', 'mercado')}
  </svg>;
}
