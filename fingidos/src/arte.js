// Arte própria em SVG, linguagem de xilogravura de cordel: massa preta com cortes na cor do papel.
// Cada pessoa tem um papel colorido E um carimbo, para a cor nunca ser a única pista.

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
export const marca = (i) => CARIMBOS[i][1]; // só o miolo, para usar dentro de outro SVG
export const nomeCarimbo = (i) => CARIMBOS[i][0];
export const carimbo = (i, cls = '') => `<svg class="carimbo ${cls}" viewBox="0 0 100 100" aria-hidden="true" style="--c:var(--p)">${CARIMBOS[i][1]}</svg>`;

// Capas: o mesmo rosto de dois lados, contado de quatro jeitos
const svg = (d, corte = 'xMidYMid') => `<svg class="capa" viewBox="0 0 400 330" preserveAspectRatio="${corte} slice" aria-hidden="true">${d}</svg>`;
const rep = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const CAPAS = {
  cordel: () => svg(`
<g fill="#f5c842">${Array.from({ length: 30 }, (_, i) => { const a = (i / 30) * 2 * Math.PI, p = (r, d) => `${(200 + r * Math.cos(a + d)).toFixed(1)} ${(138 + r * Math.sin(a + d)).toFixed(1)}`; return `<path d="M${p(112, -0.05)}L${p(i % 2 ? 150 : 178, 0)}L${p(112, 0.05)}Z"/>`; }).join('')}</g>
<path d="M200 36C130 36 104 70 104 122C104 190 150 238 200 246Z" fill="#f28ba8"/><path d="M200 36C270 36 296 70 296 122C296 190 250 238 200 246Z" fill="#7db7e8"/>
<g fill="none" stroke="#17151c" stroke-linecap="round" stroke-width="7"><path d="M122 100Q146 76 178 98M222 88Q254 84 280 106"/><path d="M200 46V132Q184 154 200 160" stroke-width="5"/><path d="M200 196Q160 208 140 172M200 196Q232 176 256 204" stroke-width="9"/></g>
<path d="M126 124Q150 98 180 124Q150 142 126 124Z" fill="#17151c"/><path d="M220 118Q250 144 278 126Q250 102 220 118Z" fill="#17151c"/><circle cx="154" cy="121" r="6" fill="#f28ba8"/><circle cx="246" cy="123" r="6" fill="#7db7e8"/>
<g stroke="#17151c" stroke-width="3" stroke-linecap="round" fill="none"><path d="M116 146l22 6M118 158l18 5M122 170l12 3M284 148l-20 6M281 160l-18 6M276 172l-12 4M150 56l8 14M168 50l5 14M250 56l-8 14M232 50l-5 14"/><path d="M262 140v14M262 162v8" stroke-width="5"/></g>
<g fill="#7fc08a"><path d="M0 330V270L34 238L68 270V330Z"/><path d="M318 330V262L356 226L400 262V330Z"/></g><g fill="#f2935c"><path d="M62 330V286L102 254L142 286V330Z"/><path d="M250 330V290L288 258L326 290V330Z"/></g><path d="M136 330V296L196 262L256 296V330Z" fill="#e8776f"/>
<g fill="#17151c"><path d="M92 330v-28h20v28zM18 282h20v18H18zM278 330v-26h20v26zM348 270h22v20h-22zM184 330v-34h24v34zM152 300h18v16h-18zM222 300h18v16h-18z"/></g>
<g stroke="#17151c" stroke-width="3"><path d="M0 270L34 238L68 270M62 286L102 254L142 286M136 296L196 262L256 296M250 290L288 258L326 290M318 262L356 226L400 262" fill="none"/></g>`, 'xMidYMax'),
  // copo americano com o mesmo rosto, na mesa do bar
  boteco: () => svg(`<path d="M0 0H400V330H0Z" fill="#1c5a49"/>
${rep(40, (i) => { const x = (i % 8) * 50, y = 62 + Math.floor(i / 8) * 40; return `<path d="M${x + 2} ${y + 2}h46v36h-46Z" fill="${(i + Math.floor(i / 8)) % 2 ? '#25705b' : '#d8ecd9'}"/>${(i + Math.floor(i / 8)) % 2 ? '' : `<path d="M${x + 25} ${y + 6}l13 14-13 14-13-14Z" fill="#2f8a70"/>`}`; })}
${rep(10, (i) => `<path d="M${i * 40} 0h40v46a20 20 0 0 1-40 0Z" fill="${i % 2 ? '#fff6dc' : '#e2543c'}"/>`)}<path d="M0 0H400V10H0Z" fill="#0c2b24"/>
<path d="M0 262H400V330H0Z" fill="#8a4b2a"/><path d="M0 262H400V272H0Z" fill="#b56a3c"/><path d="M0 294H400M40 312H190M250 316H400" stroke="#6e381d" stroke-width="3"/>
<ellipse cx="206" cy="284" rx="92" ry="11" fill="#5a2c16"/>
<path d="M126 96L146 282H254L274 96Z" fill="#ffc72e"/><path d="M200 96H274L254 282H200Z" fill="#f0a21c"/>
<path d="M112 96Q104 66 134 66Q142 42 172 52Q200 30 226 52Q258 42 266 68Q296 68 288 98Q284 116 268 108Q264 132 246 116Q230 126 216 112Q196 124 178 112Q158 126 146 112Q118 122 112 96Z" fill="#fff6dc"/><path d="M200 40Q214 42 226 52Q258 42 266 68Q296 68 288 98Q284 116 268 108Q264 132 246 116Q230 126 216 112Q208 118 200 117Z" fill="#ecdcb0"/>
<path d="M140 128L156 270M260 128L244 270" stroke="#fff6dc" stroke-width="5" stroke-linecap="round" opacity=".6"/>
<g fill="none" stroke="#0c2b24" stroke-linecap="round" stroke-width="7"><path d="M154 146Q168 134 184 146M214 142Q234 138 246 150"/><path d="M160 210Q180 232 200 220T242 222"/><path d="M218 172Q232 180 244 172"/></g><circle cx="170" cy="170" r="9" fill="#0c2b24"/><circle cx="173" cy="167" r="3" fill="#fff6dc"/>
<g><ellipse cx="72" cy="286" rx="58" ry="12" fill="#fff6dc"/><ellipse cx="72" cy="283" rx="42" ry="7" fill="#d8c79c"/><path d="M34 280Q38 246 58 238Q66 226 72 240Q90 250 90 280Q62 290 34 280Z" fill="#d9822b"/><path d="M66 281Q74 246 92 242Q100 230 104 246Q116 260 112 280Q90 290 66 281Z" fill="#ee9d42"/><path d="M80 262l4 3M92 256l4 3M88 272l4 2M50 256l4 3M46 268l4 2" stroke="#a65a14" stroke-width="3" stroke-linecap="round"/></g>
<g><path d="M326 290V196Q326 180 336 168V126H362V168Q372 180 372 196V290Q349 298 326 290Z" fill="#7a3d18"/><path d="M349 126H362V168Q372 180 372 196V290Q362 294 349 294Z" fill="#5e2c10"/><path d="M332 116H366V130H332Z" fill="#e2543c"/><path d="M326 206H372V256H326Z" fill="#fff6dc"/><path d="M349 214l5 10 11 1-8 8 2 11-10-5-10 5 2-11-8-8 11-1Z" fill="#e2543c"/></g>`),
  // retrato preso no quadro, metade na sombra
  dossie: () => svg(`<path d="M0 0H400V330H0Z" fill="#a9794a"/>${rep(70, (i) => `<circle cx="${(i * 73) % 400}" cy="${(i * 47) % 330}" r="${1.5 + (i % 3)}" fill="${i % 2 ? '#8d6136' : '#c1925f'}"/>`)}
<path d="M-6 40L92 24L108 122L10 138Z" fill="#f2ead9"/><path d="M12 54l66-11M15 70l70-11M17 86l54-9M20 102l64-10" stroke="#8b8072" stroke-width="5"/>
<path d="M302 18L406 34L392 130L288 114Z" fill="#b9c9d6"/><path d="M312 34l78 12-7 46-78-12Z" fill="#4c5a66"/><path d="M318 74l16-20 14 14 12-10 20 26Z" fill="#7d8e9c"/>
<path d="M-10 214L88 200L104 320L4 336Z" fill="#e8c95f"/><path d="M12 232l60-8M15 250l62-9M18 268l40-6" stroke="#6b5717" stroke-width="5"/>
<path d="M300 214L402 204L412 324L310 330Z" fill="#f2ead9"/><path d="M356 236a24 24 0 1 0 .1 0M356 248a12 12 0 1 0 .1 0" fill="none" stroke="#211d1a" stroke-width="4"/><path d="M322 300l66-6" stroke="#8b8072" stroke-width="5"/>
<path d="M104 22H304V326H104Z" fill="#6b4726" transform="translate(6 7)"/><path d="M104 22H304V326H104Z" fill="#f2ead9"/><path d="M118 38H290V274H118Z" fill="#c9b594"/>
<path d="M118 274Q124 222 172 214H236Q284 222 290 274Z" fill="#4a5560"/><path d="M204 214H236Q284 222 290 274H204Z" fill="#211d1a"/><path d="M186 214L204 250L222 214Z" fill="#f2ead9"/><path d="M200 222h8l5 40-9 10-9-10Z" fill="#c33b2a"/>
<path d="M156 112H252V160Q250 212 204 222Q158 212 156 160Z" fill="#e2ab84"/><path d="M204 112H252V160Q250 212 204 222Z" fill="#5b3a2c"/>
<path d="M124 118Q160 100 204 100T284 118Q246 132 204 132T124 118Z" fill="#33383d"/><path d="M152 108Q154 54 180 52Q204 64 228 52Q254 54 256 108Q204 120 152 108Z" fill="#4a5560"/><path d="M204 60Q216 58 228 52Q254 54 256 108Q230 114 204 114Z" fill="#211d1a"/><path d="M152 96Q204 108 256 96V109Q204 121 152 109Z" fill="#c33b2a"/>
<g fill="none" stroke-linecap="round" stroke-width="6"><path d="M168 146Q178 138 192 146M172 192Q188 204 204 198" stroke="#211d1a"/><path d="M216 144Q230 138 242 148M204 198Q220 184 236 192" stroke="#e2ab84"/></g><circle cx="182" cy="158" r="6" fill="#211d1a"/><circle cx="228" cy="158" r="6" fill="#f2ead9"/><path d="M204 152V176H195" fill="none" stroke="#211d1a" stroke-width="4"/>
<path d="M128 296H214M128 310H180" stroke="#8b8072" stroke-width="5"/><g transform="rotate(-9 250 298)"><path d="M218 284H290V312H218Z" fill="none" stroke="#c33b2a" stroke-width="4"/><path d="M226 298H282" stroke="#c33b2a" stroke-width="8" stroke-dasharray="7 4"/></g>
<path d="M54 30L204 24L352 24M204 24L52 212M204 24L352 214" fill="none" stroke="#c33b2a" stroke-width="3"/>${[[54, 30], [204, 24], [352, 24], [52, 212], [352, 214]].map(([x, y]) => `<circle cx="${x + 2}" cy="${y + 3}" r="8" fill="#5a3b1d"/><circle cx="${x}" cy="${y}" r="8" fill="#c33b2a"/><circle cx="${x - 2}" cy="${y - 3}" r="2.5" fill="#f2ead9"/>`).join('')}`),
  // capacete: um lado gente, outro lado outra coisa
  estacao: () => svg(`<path d="M0 0H400V330H0Z" fill="#281c42"/>${rep(46, (i) => `<circle cx="${(i * 89 + 13) % 400}" cy="${(i * 53 + 7) % 250}" r="${1 + (i % 3) * 0.7}" fill="#eef4ff"/>`)}
<circle cx="346" cy="72" r="58" fill="#ff9d52"/><path d="M346 14A58 58 0 0 1 346 130A74 74 0 0 0 346 14Z" fill="#d96a35"/><path d="M294 52Q340 66 392 46M289 80Q344 96 402 78" stroke="#ffc48f" stroke-width="6" fill="none"/><path d="M262 92Q340 124 430 40" fill="none" stroke="#a8e0ff" stroke-width="7"/>
<g><path d="M20 82H86V104H20Z" fill="#7b69a8"/><path d="M42 66H64V120H42Z" fill="#cdb8ff"/><path d="M-16 74H18V112H-16ZM88 74H128V112H88Z" fill="#4f8fc4"/><path d="M100 74V112M114 74V112M4 74V112M88 93H128M-16 93H18" stroke="#281c42" stroke-width="3"/></g>
<path d="M58 330Q66 254 140 240H260Q334 254 342 330Z" fill="#eef4ff"/><path d="M200 240H260Q334 254 342 330H200Z" fill="#b6bfe0"/><path d="M150 284H250V330H150Z" fill="#66558f"/><path d="M162 296H190V312H162Z" fill="#ff9d52"/><circle cx="212" cy="304" r="7" fill="#b8f0c8"/><circle cx="234" cy="304" r="7" fill="#ff9aa8"/>
<path d="M88 260l22-10 14 60M312 260l-22-10-14 60" fill="none" stroke="#ff9d52" stroke-width="9"/>
<circle cx="200" cy="146" r="110" fill="#eef4ff"/><path d="M200 36A110 110 0 0 1 200 256Z" fill="#b6bfe0"/><path d="M76 122H98V174H76ZM302 122H324V174H302Z" fill="#ff9d52"/>
<path d="M200 66C134 66 112 100 112 148S146 228 200 228Z" fill="#ffd2ab"/><path d="M200 66C266 66 288 100 288 148S254 228 200 228Z" fill="#5fc7a4"/>
<path d="M200 66C134 66 112 100 112 148Q132 104 200 100Q268 104 288 148C288 100 266 66 200 66Z" fill="#4a2f22"/><path d="M200 66C266 66 288 100 288 148Q268 104 200 100Z" fill="#2e8a70"/>
<circle cx="160" cy="144" r="9" fill="#1d1430"/><circle cx="163" cy="141" r="3" fill="#fff"/><ellipse cx="240" cy="142" rx="24" ry="17" fill="#ffe27a"/><path d="M240 126Q250 142 240 158Q230 142 240 126Z" fill="#1d1430"/>
<g fill="none" stroke="#1d1430" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="M144 122Q160 112 176 122M152 188Q176 204 200 194"/><path d="M200 194L212 184L222 196L234 184L246 194L256 182" stroke-width="5"/></g><circle cx="262" cy="172" r="5" fill="#2e8a70"/><circle cx="222" cy="172" r="4" fill="#2e8a70"/><circle cx="248" cy="212" r="4" fill="#2e8a70"/>
<path d="M126 122Q136 92 164 82" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/>`),
};
export const capa = (tema = 'cordel') => CAPAS[tema]();
