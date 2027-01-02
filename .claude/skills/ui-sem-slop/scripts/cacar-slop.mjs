#!/usr/bin/env node
// Procura sinais mecânicos de interface com cara de IA. Sem dependência.
// Uso: node cacar-slop.mjs <pasta ou arquivo>... [--json] [--estrito]
// Saída 0: nada forte. 1: há sinal forte (com --estrito, qualquer sinal). 2: erro de uso.
// Para aceitar um caso com motivo, escreva "slop-ok: motivo" na mesma linha ou na de cima.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative } from 'node:path';

const args = process.argv.slice(2), flags = args.filter((a) => a.startsWith('--')), alvos = args.filter((a) => !a.startsWith('--'));
const estranha = flags.find((f) => !['--json', '--estrito'].includes(f));
if (!alvos.length || estranha) { console.error((estranha ? `Opção desconhecida: ${estranha}\n` : '') + 'Uso: node cacar-slop.mjs <pasta ou arquivo>... [--json] [--estrito]'); process.exit(2); }

const EXT = new Set(['.html', '.htm', '.css', '.scss', '.js', '.jsx', '.ts', '.tsx', '.vue', '.svelte', '.astro', '.mdx']);
const PULA = /^(node_modules|dist|build|out|coverage|cobertura|vendor|e2e|tests?|__tests__|\..+)$/, TESTE = /\.(test|spec|min|d)\.[^.]+$/;

const arquivos = [];
const anda = (p, raiz) => {
  const s = statSync(p);
  if (s.isDirectory()) { for (const n of readdirSync(p).sort()) if (!PULA.test(n)) anda(join(p, n), false); }
  else if (raiz || (EXT.has(extname(p)) && !TESTE.test(p) && s.size < 2e6)) arquivos.push(p);
};
try { for (const a of alvos) anda(a, true); } catch (e) { console.error(`Não consegui ler: ${e.message}`); process.exit(2); }
if (!arquivos.length) { console.error('Nenhum arquivo de interface encontrado.'); process.exit(2); }

// Apaga comentários sem mudar a contagem de linhas. "//" só conta depois de espaço ou início de linha, para não cortar URL.
const branco = (s) => s.replace(/[^\n]/g, ' ');
const limpa = (t, ext) => {
  t = t.replace(/<!--[\s\S]*?-->/g, branco).replace(/(^|[\s{;,(])\/\*[\s\S]*?\*\//g, branco);
  return /\.(css|html?)$/.test(ext) ? t : t.replace(/(^|\s)\/\/.*$/gm, branco);
};

// Cor escrita no código -> matiz, saturação, luz. Devolve null para var(), oklch() e afins.
const NOMES = { purple: [300, 100, 25], violet: [300, 76, 72], indigo: [275, 100, 25], blueviolet: [271, 76, 53], rebeccapurple: [270, 50, 40], magenta: [300, 100, 50], fuchsia: [300, 100, 50], blue: [240, 100, 50] };
const rgbHsl = (r, g, b) => {
  r /= 255; g /= 255; b /= 255; const M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m, l = (M + m) / 2;
  const h = !d ? 0 : M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d ? d / (1 - Math.abs(2 * l - 1)) * 100 : 0, l * 100];
};
const cor = (s) => {
  let m;
  if ((m = /^#([0-9a-f]{3,8})$/i.exec(s))) { let x = m[1]; if (x.length < 6) x = [...x].map((c) => c + c).join(''); return rgbHsl(...[0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16))); }
  if ((m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(s))) return rgbHsl(+m[1], +m[2], +m[3]);
  if ((m = /^hsla?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%/i.exec(s))) return [+m[1], +m[2], +m[3]];
  return NOMES[s.toLowerCase()] ?? null;
};
const CORES = /#[0-9a-f]{3,8}\b|(?:rgba?|hsla?)\([^)]*\)|\b(?:purple|violet|indigo|blueviolet|rebeccapurple|magenta|fuchsia|blue)\b/gi;
const viva = (c) => c && c[1] > 35 && c[2] > 18 && c[2] < 88;
const roxa = (c) => viva(c) && c[0] >= 238 && c[0] <= 320;

const achados = [];
let texto, arq, ok;
const linhaDe = (i) => texto.slice(0, i).split('\n').length;
const nota = (i, nivel, regra, msg, conserto) => { const l = linhaDe(i); if (!ok.has(l)) achados.push({ arquivo: arq, linha: l, nivel, regra, msg, conserto }); };
const todas = (re) => [...texto.matchAll(re)];
/** Um aviso só quando o sinal se repete: uma ocorrência é escolha, várias são hábito. */
const repete = (L, min, nivel, regra, msg, conserto) => { const v = L.filter((m) => !ok.has(linhaDe(m.index))); if (v.length >= min) nota(v[0].index, nivel, regra, `${msg} (${v.length} vezes, linhas ${[...new Set(v.map((m) => linhaDe(m.index)))].slice(0, 6).join(', ')})`, conserto); };
// Lê parênteses equilibrados a partir da posição do "(".
const dentro = (i) => { let n = 0; for (let j = i; j < texto.length && j < i + 900; j++) { if (texto[j] === '(') n++; else if (texto[j] === ')' && !--n) return texto.slice(i + 1, j); } return ''; };

const FRASES = [
  /\brevolucion(?:e|a|ar|ando|ária|ário)\b/i, /(?:ao|para o|a um novo) (?:próximo|novo) nível|a outro patamar/i, /\bo poder d[aeo]s?\b/i, /desbloque(?:ie|ar) (?:o|seu|todo)/i, /\bsoluç(?:ão|ões) (?:completas?|inteligentes?|inovador(?:a|as))/i,
  /\bplataforma (?:completa|tudo[- ]em[- ]um|definitiva)/i, /tecnologia de (?:ponta|última geração)/i, /insights poderosos/i, /simples, rápid[oa] e/i, /tudo (?:o )?que você precisa,? (?:em um só|num só)/i, /experiência (?:única|incrível|perfeita|sem igual)/i, /feito com (?:❤️?|amor)/i,
  /\b(?:unlock|unleash) (?:the (?:full |true )?(?:power|potential)|your (?:full |true )?(?:potential|creativity|productivity|business|team))\b/i, /\bsupercharge\b/i, /to the next level/i, /\bseamless(?:ly)?\b/i, /\brevolutioni[sz]e/i, /\bcutting[- ]edge\b/i, /all[- ]in[- ]one (?:platform|solution)/i, /\bgame[- ]chang(?:er|ing)\b/i, /build faster\b.*\bship/i, /trusted by (?:thousands|\d+[k,.]?\d*\+)/i, /\blorem ipsum\b/i,
];
// Bandeira fica de fora: costuma ser dado (país), e não enfeite.
const EMOJI = /(?:(?!\p{Regional_Indicator})\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F)/u;

const mov = [], semMov = [], outline = [], focoVis = [];
for (const f of arquivos) {
  const bruto = readFileSync(f, 'utf8'), ext = extname(f); arq = relative(process.cwd(), f); if (!arq || arq.startsWith('..')) arq = f;
  ok = new Set(); bruto.split('\n').forEach((l, i) => { if (/slop-ok:\s*\S/.test(l)) { ok.add(i + 1); ok.add(i + 2); } });
  texto = limpa(bruto, ext);
  const css = ext === '.css' || ext === '.scss', marca = !css;

  // 1. gradiente roxo com azul ou rosa
  for (const m of todas(/(?:linear|radial|conic)-gradient\(/gi)) {
    const c = (dentro(m.index + m[0].length - 1).match(CORES) ?? []).map(cor).filter(viva);
    if (c.length > 1 && c.some(roxa) && c.every((x) => x[0] >= 195 && x[0] <= 345)) nota(m.index, 'forte', 'gradiente-roxo', 'gradiente entre roxo, azul e rosa', 'Use uma cor chapada tirada do assunto do produto. Se precisar de profundidade, dois tons vizinhos da mesma cor.');
  }
  for (const m of todas(/\b(?:from|via)-(?:purple|violet|indigo|fuchsia)-\d+[^"'`\n]*\b(?:via|to)-(?:purple|violet|indigo|fuchsia|blue|pink|sky|cyan)-\d+|\bfrom-(?:blue|pink|sky|cyan)-\d+[^"'`\n]*\b(?:via|to)-(?:purple|violet|indigo|fuchsia)-\d+/g)) nota(m.index, 'forte', 'gradiente-roxo', 'classes Tailwind de gradiente roxo', 'Use uma cor chapada tirada do assunto do produto, declarada no tema.');

  // 2. texto em gradiente
  for (const m of todas(/(?<!-webkit-)background-clip:\s*text|backgroundClip:\s*['"]text|\bbg-clip-text\b/g)) nota(m.index, 'forte', 'texto-gradiente', 'texto preenchido com gradiente', 'Título em uma cor só. Ganhe força no tamanho, no peso e na fonte.');

  // 3. emoji no lugar de ícone
  if (marca) {
    const em = [...todas(/>\s*([^<>{}\n]{1,12}?)\s*</gu).filter((m) => EMOJI.test(m[1]) && !/[\p{L}\p{N}]/u.test(m[1])),
      ...todas(/<(?:h[1-6]|button|a|b|span|strong|summary|th)\b[^>]*>\s*([^<>{}\n]{1,4})/gu).filter((m) => EMOJI.test(m[1])),
      ...todas(/\b(?:icon|icone|ícone|emoji)\s*[:=]\s*\{?\s*(['"`])([^'"`\n]{1,8})\1/giu).filter((m) => EMOJI.test(m[2]))];
    const L = new Set(); for (const m of em) { const l = linhaDe(m.index + m[0].search(EMOJI)); if (!L.has(l)) { L.add(l); nota(m.index + m[0].search(EMOJI), 'forte', 'emoji-icone', `emoji usado como ícone: ${m[0].match(EMOJI)[0]}`, 'Troque por SVG de um único conjunto de ícones, ou tire: se o texto já diz, o ícone sobra.'); } }
  }

  // 4. vidro, brilho, mancha borrada, raio grande
  repete(todas(/(?<!-webkit-)backdrop-filter:\s*[^;]*blur|backdropFilter:|\bbackdrop-blur(?:-\w+)?\b/g), 3, 'forte', 'vidro', 'vidro fosco repetido', 'Deixe no máximo um, onde há conteúdo passando por trás. Nos outros, fundo sólido.');
  const brilho = [...todas(/(?:box|text)-shadow:\s*([^;}]+)/g), ...todas(/(?:boxShadow|textShadow):\s*['"`]([^'"`]+)/g)].filter((m) => [...m[1].matchAll(/(?:^|[\s,])0(?:px)?\s+0(?:px)?\s+(\d+)px[^,]*?(#[0-9a-f]{3,8}|rgba?\([^)]*\)|hsla?\([^)]*\))/gi)].some((x) => +x[1] >= 16 && viva(cor(x[2]))));
  repete([...brilho, ...todas(/\bshadow-\[0_0_\d{2,}px|\bshadow-(?:purple|violet|indigo|fuchsia|blue|cyan|pink)-\d+\/\d+/g)], 2, 'forte', 'brilho', 'sombra colorida de brilho', 'Guarde o brilho para um estado que signifique algo. No resto, borda ou diferença de tom.');
  for (const m of [...todas(/(?<!backdrop-)filter:\s*blur\((\d+)px\)/g).filter((m) => +m[1] >= 40), ...todas(/\bblur-(?:3xl|\[\d{2,}px\])/g)]) nota(m.index, 'forte', 'mancha-borrada', 'mancha de cor borrada no fundo', 'Tire. No lugar, um plano de cor, uma foto ou um desenho do assunto. Borrão grande também pesa em celular barato.');
  const raios = todas(/border-radius:\s*([\d.]+)(px|rem)\s*[;}\n]/g), px = (m) => +m[1] * (m[2] === 'rem' ? 16 : 1), grandes = raios.filter((m) => px(m) >= 16 && px(m) < 99);
  if (raios.length >= 3 && grandes.length / raios.length >= .6) repete(grandes, 3, 'fraco', 'tudo-arredondado', 'raio de 16px ou mais na maioria das caixas', 'Diferencie: raio só no que se toca ou se arrasta. Separe conteúdo com espaço, linha ou tom.');
  repete(todas(/\brounded-(?:2xl|3xl)\b/g), 6, 'fraco', 'tudo-arredondado', 'rounded-2xl ou maior em quase tudo', 'Diferencie: raio só no que se toca ou se arrasta. Separe conteúdo com espaço, linha ou tom.');

  // 5. três cartões iguais
  for (const m of todas(/(?:<(div|article|li)\b[^>]*class(?:Name)?="([^"]+)"[^>]*>(?:(?!<\/?\1\b)[\s\S]|<\1\b[^>]*>(?:(?!<\/?\1\b)[\s\S])*<\/\1>){0,1500}?<h[2-4][\s\S]{0,300}?<p\b[\s\S]{0,500}?<\/\1>\s*)(?:<\1\b[^>]*class(?:Name)?="\2"[\s\S]{0,1500}?<h[2-4][\s\S]{0,300}?<p\b[\s\S]{0,500}?<\/\1>\s*){2}/g)) nota(m.index, 'forte', 'cartoes-iguais', 'três ou mais cartões iguais de título e frase', 'Escolha o recurso principal e mostre funcionando, grande, com dado real. Os outros viram lista curta ou somem.');
  const obj = todas(/\{[^{}]*\bicon\s*:[^{}]*\b(?:title|titulo|título)\s*:[^{}]*\b(?:desc|description|descricao|descrição|text|texto)\s*:[^{}]*\}/g);
  repete(obj, 3, 'forte', 'cartoes-iguais', 'lista de recursos com ícone, título e descrição', 'Escolha o recurso principal e mostre funcionando, grande, com dado real. Os outros viram lista curta ou somem.');

  // 6. movimento
  repete([...todas(/\bwhileInView\b/g), ...todas(/\bdata-aos=/g), ...(marca ? todas(/class(?:Name)?="[^"]*\b(?:fade-in(?:-up)?|fade-up|reveal|animate-on-scroll|scroll-reveal)\b[^"]*"/g) : []), ...todas(/<(?:BlurFade|FadeContent|AnimatedContent|ScrollReveal)\b/g)], 4, 'forte', 'fade-em-tudo', 'entrada animada em quase toda seção', 'Deixe o conteúdo visível ao carregar. Anime no máximo um momento, o que conta a história da tela.');
  repete([...todas(/transition:\s*all\b/g), ...todas(/\btransition-all\b/g)], 3, 'fraco', 'transition-all', 'transition: all', 'Liste as propriedades (transform, opacity, background-color). "all" anima layout sem querer.');
  repete([...todas(/:hover[^{}]*\{[^}]*transform:[^;}]*(?:translateY\(-|scale\(1\.)/g), ...todas(/\bhover:(?:-translate-y-\d|scale-1\d\d)/g)], 3, 'fraco', 'hover-sobe', 'cartões que sobem ou crescem no hover', 'Só mova o que é clicável, e responda com cor ou borda. Em toque o hover não existe.');
  if (/@keyframes|\banimation:|from ['"](?:motion|framer-motion|gsap)|\bwhileInView\b|requestAnimationFrame\(/.test(texto)) mov.push([arq, linhaDe(texto.search(/@keyframes|\banimation:|from ['"](?:motion|framer-motion|gsap)|\bwhileInView\b|requestAnimationFrame\(/))]);
  if (/prefers-reduced-motion|motion-reduce:|motion-safe:|useReducedMotion|reducedMotion/.test(texto)) semMov.push(arq);

  // 7. foco, rótulos e barra lateral
  for (const m of todas(/outline:\s*(?:none|0)\b|\b(?:focus:)?outline-none\b/g)) outline.push([arq, linhaDe(m.index)]);
  if (/focus-visible|:focus\b[^{]*\{[^}]*(?:box-shadow|border|outline:\s*[1-9])|focus:ring/.test(texto)) focoVis.push(arq);
  repete([...todas(/\{[^{}]*text-transform:\s*uppercase[^{}]*\}/g).filter((m) => /letter-spacing:\s*0?\.(?:0[5-9]|[1-9])\d*em|letter-spacing:\s*[1-9]/.test(m[0])), ...todas(/"[^"\n]*\buppercase\b[^"\n]*\btracking-(?:wide|wider|widest|\[)[^"\n]*"/g)], 3, 'fraco', 'rotulo-espacado', 'rótulos em maiúscula com letras espaçadas', 'Caixa normal. Se o título já explica a seção, apague o rótulo.');
  repete([...todas(/\{[^{}]*border-left:\s*[3-6]px solid[^{}]*\}/g).filter((m) => /border-radius/.test(m[0])), ...todas(/"[^"\n]*\bborder-l-4\b[^"\n]*\brounded[^"\n]*"/g)], 2, 'fraco', 'barra-lateral', 'cartão com barra colorida na lateral', 'Marque o estado com ícone, palavra ou fundo inteiro. Cor sozinha não informa.');

  // 8. texto pronto
  if (marca) {
    for (const re of FRASES) for (const m of todas(new RegExp(re.source, re.flags + 'g'))) nota(m.index, 'forte', 'texto-generico', `frase que serve a qualquer produto: "${m[0].trim().slice(0, 50)}"`, 'Diga o que a pessoa faz aqui, com o nome da coisa e um número real.');
    for (const m of todas(/>\s*(\d+[kKmM]?\+|99[.,]9+%|24\/7)\s*</g)) nota(m.index, 'fraco', 'numero-vitrine', `número de vitrine: ${m[1]}`, 'Confirme a fonte. Se não houver dado real, apague.');
    for (const m of todas(/\b(?:John|Jane) Doe\b|\bSarah Chen\b|\bAcme(?: Inc| Corp)?\b/g)) nota(m.index, 'fraco', 'pessoa-inventada', `nome de exemplo: ${m[0]}`, 'Use dado real, ou marque na tela que é exemplo. Depoimento inventado sai.');
  }

  // 9. tema padrão do shadcn e fonte de sempre
  const prim = texto.match(/--primary:\s*(?:222\.2 47\.4% 11\.2%|240 5\.9% 10%|oklch\(0?\.205 0 0\)|oklch\(0?\.21 0?\.006 285\.885\))/);
  if (prim && /--radius:\s*(?:0?\.5rem|0?\.625rem)/.test(texto)) nota(prim.index, 'forte', 'shadcn-padrao', 'tema do shadcn como veio de fábrica', 'Defina cor, raio e fonte a partir da direção escolhida antes de somar componentes.');
  const fonte = todas(/(?:^|[}\s,>])(?:html|body|:root|\*)\s*(?:,[^{]*)?\{[^}]*font-family:\s*['"]?(Inter|Poppins|Space Grotesk|Geist)\b/g)[0] ?? todas(/--font-(?:sans|head|heading|display|body):\s*['"]?(Inter|Poppins|Space Grotesk|Geist)\b/g)[0];
  if (fonte) nota(fonte.index + fonte[0].length - 1, 'fraco', 'fonte-de-sempre', `fonte ${fonte[1]} como voz principal`, 'Serve para texto corrido. Dê ao título uma fonte com parentesco com o assunto.');
}
// Estes dois olham o conjunto: a regra de redução costuma morar num arquivo só.
if (mov.length && !semMov.length) achados.push({ arquivo: mov[0][0], linha: mov[0][1], nivel: 'forte', regra: 'sem-reduced-motion', msg: `há movimento em ${mov.length} arquivo(s) e nenhum trata prefers-reduced-motion`, conserto: 'Adicione @media (prefers-reduced-motion: reduce) no CSS e a mesma checagem no JS que anima.' });
if (outline.length && !focoVis.length) achados.push({ arquivo: outline[0][0], linha: outline[0][1], nivel: 'forte', regra: 'foco-apagado', msg: 'outline removido e nenhum estilo de foco no lugar', conserto: 'Use :focus-visible { outline: 3px solid <cor>; outline-offset: 2px }.' });

achados.sort((a, b) => (a.nivel > b.nivel) - (a.nivel < b.nivel) || a.arquivo.localeCompare(b.arquivo) || a.linha - b.linha);
const unicos = achados.filter((a, i) => achados.findIndex((b) => b.arquivo === a.arquivo && b.linha === a.linha && b.regra === a.regra && b.msg === a.msg) === i);
const fortes = unicos.filter((a) => a.nivel === 'forte').length;
if (flags.includes('--json')) console.log(JSON.stringify(unicos, null, 2));
else {
  for (const regra of new Set(unicos.map((a) => a.regra))) {
    const L = unicos.filter((a) => a.regra === regra);
    for (const a of L) console.log(`${a.arquivo}:${a.linha}  [${a.nivel}] ${a.regra}: ${a.msg}`);
    console.log(`    conserto: ${L[0].conserto}`);
  }
  console.log(`${arquivos.length} arquivo(s) lidos. ${fortes} sinal(is) forte(s), ${unicos.length - fortes} fraco(s).`);
}
process.exitCode = fortes || (flags.includes('--estrito') && unicos.length) ? 1 : 0;
