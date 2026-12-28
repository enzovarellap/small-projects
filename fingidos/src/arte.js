// Arte própria em SVG, linguagem de xilogravura de cordel: massa preta com cortes na cor do papel.
// Cada pessoa tem um papel colorido E um carimbo, para a cor nunca ser a única pista.
export const PAPEL_COR = ['#f28ba8', '#f5c842', '#7fc08a', '#7db7e8', '#f2935c', '#b79ae8', '#79d1c3', '#e8776f', '#f0e2c0', '#c3d354', '#a9b9c9', '#cfa27a'];
export const NOME_COR = ['rosa', 'amarelo', 'verde', 'azul', 'laranja', 'lilás', 'menta', 'vermelho', 'palha', 'limão', 'cinza', 'barro'];

const raio = (n, r1, r2, w) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI, p = (r, d) => `${(50 + r * Math.cos(a + d)).toFixed(1)} ${(50 + r * Math.sin(a + d)).toFixed(1)}`; return `M${p(r1, -w)}L${p(r2, 0)}L${p(r1, w)}Z`; }).join('');
// k = preto, c = corte (cor do papel)
const k = (d) => `<path d="${d}" fill="var(--k)"/>`, c = (d) => `<path d="${d}" fill="none" stroke="var(--c)" stroke-width="3" stroke-linecap="round"/>`, cf = (d) => `<path d="${d}" fill="var(--c)"/>`;
const bola = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;

const CARIMBOS = [
  ['Sol', k(raio(14, 28, 46, 0.17) + bola(50, 50, 25)) + cf(bola(41, 46, 3.5) + bola(59, 46, 3.5)) + c('M38 58Q50 68 62 58')],
  ['Lua', k('M62 8A43 43 0 1 0 90 66A36 36 0 0 1 62 8Z') + c('M30 34Q22 50 30 68M40 26Q28 50 42 78') + cf(bola(74, 28, 0.1)) + k('M78 20l3 8 8 3-8 3-3 8-3-8-8-3 8-3Z')],
  ['Peixe', k('M8 50Q34 18 68 44L92 26Q86 50 92 74L68 56Q34 82 8 50Z') + cf(bola(26, 46, 4)) + c('M38 36Q46 50 38 64M48 36Q56 50 48 64M58 41Q63 50 58 59')],
  ['Cacto', k('M42 92V20Q42 8 50 8T58 20V48H70V34Q70 28 76 28T82 34V52Q82 60 74 60H58V92ZM42 66H28Q18 66 18 56V42Q18 36 24 36T30 42V54H42Z') + c('M50 18V84M24 44V56M76 36V50')],
  ['Galo', k('M22 30L8 36L20 40Q20 74 48 80V92H40M48 80H58V92H66M58 80Q86 72 90 22Q74 24 66 44Q50 46 42 34Q44 16 34 14L32 20L26 14L24 22Q20 24 22 30Z') + `<path d="M48 78V92H38M60 78V92H70" stroke="var(--k)" stroke-width="5" fill="none"/>` + cf(bola(31, 29, 3)) + c('M44 58Q56 66 68 54M50 68Q62 72 74 58M78 36Q76 46 70 52')],
  ['Viola', k('M58 34L82 8L92 18L66 42Q74 56 62 62Q60 84 40 90Q10 92 10 62Q14 40 38 38Q46 26 58 34Z') + cf(bola(42, 58, 8)) + c('M22 78L36 64M48 52L82 18')],
  ['Chapéu', k('M4 58Q14 74 50 74T96 58Q88 60 78 56Q76 24 62 24Q54 24 50 30Q46 24 38 24Q24 24 22 56Q12 60 4 58Z') + c('M24 52Q50 64 76 52') + cf('M50 36l3 6 7 1-5 4 1 7-6-3-6 3 1-7-5-4 7-1Z')],
  ['Coração', k('M50 90Q4 54 10 30Q16 10 34 14Q46 16 50 30Q54 16 66 14Q84 10 90 30Q96 54 50 90Z') + c('M22 32Q22 24 30 24M30 56L50 74M44 48L62 64M58 42L72 54')],
  ['Olho', k('M4 52Q26 22 50 22T96 52Q74 80 50 80T4 52Z') + cf(bola(50, 51, 20)) + k(bola(50, 51, 11)) + `<path d="M22 22L16 10M40 15L37 3M60 15L63 3M78 22L84 10" stroke="var(--k)" stroke-width="5"/>`],
  ['Cobra', `<path d="M18 86H70Q86 86 86 72T70 58H36Q20 58 20 44T36 30H62" fill="none" stroke="var(--k)" stroke-width="15" stroke-linecap="round"/>` + k('M58 18Q80 14 86 30Q80 44 58 42Z') + cf(bola(72, 27, 3)) + c('M30 86H34M46 86H50M62 86H66M66 58H62M50 58H46M36 58H34M36 30H40M50 30H53')],
  ['Flor', k(Array.from({ length: 6 }, (_, i) => bola(50 + 25 * Math.cos(i * 1.047), 40 + 25 * Math.sin(i * 1.047), 14)).join('') + 'M46 56H54V96H46Z' + 'M54 84Q70 66 80 76Q72 90 54 90Z') + cf(bola(50, 40, 11)) + k(bola(50, 40, 5))],
  ['Estrela', k('M50 4L61 36L96 37L68 58L78 92L50 72L22 92L32 58L4 37L39 36Z') + c('M50 20V48M50 50L78 42M50 50L66 76M50 50L34 76M50 50L22 42')],
];
export const nomeCarimbo = (i) => CARIMBOS[i][0];
export const carimbo = (i, cls = '') => `<svg class="carimbo ${cls}" viewBox="0 0 100 100" aria-hidden="true" style="--c:${PAPEL_COR[i]}">${CARIMBOS[i][1]}</svg>`;

// Capa: máscara de dois rostos sobre a vila à noite
export const capa = () => `<svg class="capa" viewBox="0 0 400 330" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
<g fill="#f5c842">${Array.from({ length: 30 }, (_, i) => { const a = (i / 30) * 2 * Math.PI, p = (r, d) => `${(200 + r * Math.cos(a + d)).toFixed(1)} ${(138 + r * Math.sin(a + d)).toFixed(1)}`; return `<path d="M${p(112, -0.05)}L${p(i % 2 ? 150 : 178, 0)}L${p(112, 0.05)}Z"/>`; }).join('')}</g>
<path d="M200 36C130 36 104 70 104 122C104 190 150 238 200 246Z" fill="#f28ba8"/><path d="M200 36C270 36 296 70 296 122C296 190 250 238 200 246Z" fill="#7db7e8"/>
<g fill="none" stroke="#17151c" stroke-linecap="round" stroke-width="7"><path d="M122 100Q146 76 178 98M222 88Q254 84 280 106"/><path d="M200 46V132Q184 154 200 160" stroke-width="5"/><path d="M200 196Q160 208 140 172M200 196Q232 176 256 204" stroke-width="9"/></g>
<path d="M126 124Q150 98 180 124Q150 142 126 124Z" fill="#17151c"/><path d="M220 118Q250 144 278 126Q250 102 220 118Z" fill="#17151c"/><circle cx="154" cy="121" r="6" fill="#f28ba8"/><circle cx="246" cy="123" r="6" fill="#7db7e8"/>
<g stroke="#17151c" stroke-width="3" stroke-linecap="round" fill="none"><path d="M116 146l22 6M118 158l18 5M122 170l12 3M284 148l-20 6M281 160l-18 6M276 172l-12 4M150 56l8 14M168 50l5 14M250 56l-8 14M232 50l-5 14"/><path d="M262 140v14M262 162v8" stroke-width="5"/></g>
<g fill="#7fc08a"><path d="M0 330V270L34 238L68 270V330Z"/><path d="M318 330V262L356 226L400 262V330Z"/></g><g fill="#f2935c"><path d="M62 330V286L102 254L142 286V330Z"/><path d="M250 330V290L288 258L326 290V330Z"/></g><path d="M136 330V296L196 262L256 296V330Z" fill="#e8776f"/>
<g fill="#17151c"><path d="M92 330v-28h20v28zM18 282h20v18H18zM278 330v-26h20v26zM348 270h22v20h-22zM184 330v-34h24v34zM152 300h18v16h-18zM222 300h18v16h-18z"/></g>
<g stroke="#17151c" stroke-width="3"><path d="M0 270L34 238L68 270M62 286L102 254L142 286M136 296L196 262L256 296M250 290L288 258L326 290M318 262L356 226L400 262" fill="none"/></g></svg>`;
