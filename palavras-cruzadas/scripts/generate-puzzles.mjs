// Gerador das grades: node scripts/generate-puzzles.mjs <lexico.json> <estado.json> [ids...] [--tempo=segundos] [--vezes=1] [--semente=1] [--proc=3] [--max3=fracao de entradas de 3 letras] [--so-melhora] [--mantem] [--varia] [--fila] [--polir=0.4] [--calor=0]
// Lexico comum: python scripts/build-lexicon.py (hunspell pt-BR + wordfreq + scripts/curadoria); nomes: scripts/lexico-tematico.json.
// Busca: padrao simetrico aleatorio -> backtracking (bitsets por posicao/letra, MRV, forward checking/AC, reinicios) -> refino LNS por custo.
// Custo favorece palavras familiares e nomes conhecidos; pune verbo conjugado, plural, palavra ja usada em outro quadro e cruzamento de 2 nomes dificeis.
// O estado guarda a melhor grade por id (--mantem: mesmo padrao, so troca as palavras banidas e fracas; com --varia, tambem as que repetem em outros quadros); export-puzzles.mjs transforma o estado em src/data/puzzles/NN.json.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { fileURLToPath } from 'node:url'
import { faixaDoId, levaDoId, modeloDoId, TOTAL } from './validate-puzzles.mjs'

const AQUI = path.dirname(fileURLToPath(import.meta.url))

// n = lado, pretas = fracao alvo [min,max], maxLen = maior palavra nao tematica
export const PLANO = {
  1: { n: 5, padrao: '#...#...............#...#' }, 2: { n: 5, padrao: '#.......................#' }, 3: { n: 5, padrao: '....#...............#....' },
  4: { n: 6, padrao: '#....##......................##....#' }, 5: { n: 6, pretas: [0.1, 0.2], maxLen: 6 },
  6: { n: 7, pretas: [0.12, 0.205], maxLen: 7 }, 7: { n: 7, pretas: [0.12, 0.205], maxLen: 7 },
  8: { n: 8, pretas: [0.14, 0.205], maxLen: 8 }, 9: { n: 8, pretas: [0.14, 0.205], maxLen: 8 }, 10: { n: 8, pretas: [0.14, 0.205], maxLen: 8 },
  11: { n: 9, pretas: [0.16, 0.23], maxLen: 9 }, 12: { n: 9, pretas: [0.16, 0.23], maxLen: 9 },
  13: { n: 10, pretas: [0.16, 0.22], maxLen: 10 }, 14: { n: 10, pretas: [0.16, 0.22], maxLen: 10 }, 15: { n: 10, pretas: [0.16, 0.22], maxLen: 10 },
  16: { n: 11, pretas: [0.16, 0.225], maxLen: 9 }, 17: { n: 11, pretas: [0.16, 0.22], maxLen: 9 },
  21: { n: 13, pretas: [0.16, 0.225], maxLen: 9 }, 22: { n: 13, pretas: [0.16, 0.225], maxLen: 9 }, 23: { n: 14, pretas: [0.18, 0.24], maxLen: 9 },
  24: { n: 14, pretas: [0.18, 0.24], maxLen: 9 }, 25: { n: 15, pretas: [0.185, 0.24], maxLen: 9 },
  // superdiretas: n colunas x m linhas, '#' = casa de pista
  26: { n: 9, m: 11, direta: 1, pretas: [0.22, 0.27], maxLen: 9 }, 27: { n: 9, m: 12, direta: 1, pretas: [0.22, 0.27], maxLen: 9 },
  28: { n: 10, m: 13, direta: 1, pretas: [0.215, 0.265], maxLen: 9 }, 29: { n: 10, m: 14, direta: 1, pretas: [0.215, 0.265], maxLen: 9 }, 30: { n: 11, m: 15, direta: 1, pretas: [0.21, 0.26], maxLen: 9 },
  18: { n: 12, pretas: [0.16, 0.225], maxLen: 9 }, 19: { n: 13, pretas: [0.17, 0.225], maxLen: 9 }, 20: { n: 13, pretas: [0.17, 0.225], maxLen: 9 },
}
// segunda leva: mesmas dimensoes, minis com desenhos novos
for (let id = 31; id <= TOTAL; id++) PLANO[id] = { ...PLANO[modeloDoId(id)] }
// da 3a leva em diante, lados ate 8 sorteiam entre todos os desenhos validos ainda ineditos
for (let id = 61; id <= TOTAL; id++) if (PLANO[id].n < 9) { delete PLANO[id].padrao; PLANO[id].sorteia = true }
PLANO[31].padrao = '##...#.............#...##'
PLANO[32].padrao = '#...#...............##...'
PLANO[33].padrao = '##...#..................#'
PLANO[34].padrao = ['###...', '#.....', '......', '......', '.....#', '...###'].join('')
PLANO[36].padrao = ['##...##', '#.....#', '.......', '...#...', '.......', '#.....#', '##...##'].join('')
export const faixaDe = faixaDoId
/** Lexico tematico: todos os lexico-tematico*.json somados (o primeiro vence em repeticao). */
export function leTematico() {
  const T = { entradas: [], temas: [] }, tem = new Set()
  for (const a of fs.readdirSync(AQUI).filter((f) => /^lexico-tematico.*\.json$/.test(f)).sort((a, b) => a.length - b.length)) {
    const t = JSON.parse(fs.readFileSync(path.join(AQUI, a)))
    for (const e of t.entradas || []) if (!tem.has(e.r)) { tem.add(e.r); T.entradas.push({ ...e, est: +(e.t === 'nome' && e.o === 'GL' && e.q < 5) }) }
    T.temas.push(...(t.temas || []))
  }
  return T
}

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

// Assinatura do desenho a menos de rotacao e espelho, para nao repetir padrao entre quadros
export function assina(linhas) {
  let g = linhas.map((l) => l.replace(/[^#]/g, '.')), v = []
  for (let k = 0; k < 4; k++) { v.push(g.join('/'), g.map((l) => [...l].reverse().join('')).join('/')); g = Array.from({ length: g[0].length }, (_, j) => g.map((l) => l[j]).reverse().join('')) }
  return v.sort()[0]
}
const emLinhas = (g, n) => Array.from({ length: g.length / n }, (_, i) => Array.from(g.slice(i * n, i * n + n), (x) => (x ? '#' : '.')).join(''))
// Todos os desenhos n x n validos (sequencias de 3+): livres ate 6, com simetria rotacional em 7 e 8
function desenhos(n, evita) {
  const linhas = [], anda = (l) => { if (l.length === n) { if (l.split('#').every((r) => !r || r.length >= 3) && l.includes('.')) linhas.push(l); return } anda(l + '.'); anda(l + '#') }
  anda('')
  const sai = [], vistos = new Set(evita), meio = Math.ceil(n / 2), rev = (l) => [...l].reverse().join('')
  const fecha = (G) => {
    const g = Uint8Array.from(G.join(''), (c) => +(c === '#')), k = g.reduce((a, b) => a + b, 0)
    if (k < (n < 7 ? 1 : n * n * 0.12) || k > n * n * (n < 7 ? 0.25 : 0.225) || !runsOk(g, n, n, new Set()) || !conexo(g, n)) return
    if (G.some((l) => !l.includes('.')) || G[0].split('').some((_, c) => G.every((l) => l[c] === '#'))) return // borda toda preta = grade menor
    if (n > 6 && curtas(g, n) > 0.45) return // palavras de 3 letras demais
    const a = assina(G); if (vistos.has(a)) return
    vistos.add(a); sai.push({ g, nota: curtas(g, n) + aglom(g, n) * 0.03 + (n > 6 ? slotsDe(g, n).filter((s) => s.cel.length === n).length * 0.04 : 0) })
  }
  const desce = (G) => {
    if (G.length > 1) for (let c = 0; c < n; c++) { let k = 0; for (let i = 0; i < G.length; i++) { if (G[i][c] === '#') { if (k === 1 || k === 2) return; k = 0 } else k++ } }
    if (n < 7) { if (G.length === n) return fecha(G) } else if (G.length === meio) { if (n % 2 && G[meio - 1] !== rev(G[meio - 1])) return; return fecha([...G, ...G.slice(0, n - meio).reverse().map(rev)]) }
    for (const l of linhas) desce([...G, l])
  }
  desce([])
  return sai.sort((a, b) => a.nota - b.nota).slice(0, Math.max(40, Math.ceil(sai.length * 0.5))).map((x) => x.g)
}
function runsOk(g, n, maxLen, livre) { // toda sequencia branca com 3..maxLen (tematicas isentas)
  for (let d = 0; d < 2; d++) for (let i = 0; i < n; i++) for (let j = 0, k = 0; j <= n; j++) {
    const c = j === n ? 1 : d ? g[j * n + i] : g[i * n + j]
    if (c === 1) { if (k && (k < 3 || (k > maxLen && !livre.has(`${d}:${i}:${j - k}`)))) return false; k = 0 } else k++
  }
  return true
}
function conexo(g, n) {
  const N = g.length, s = g.indexOf(0), v = new Uint8Array(N), q = [s]; v[s] = 1; let c = 1
  while (q.length) { const x = q.pop(), l = x % n
    for (const y of [l ? x - 1 : -1, l < n - 1 ? x + 1 : -1, x - n, x + n]) if (y >= 0 && y < N && !g[y] && !v[y]) { v[y] = 1; c++; q.push(y) } }
  return c === g.reduce((a, x) => a + !x, 0)
}
// Padrao aleatorio com simetria rotacional; tematicas = [{r, linha, col}] ficam delimitadas por pretas
function padrao(n, cfg, temas, R) {
  const N = n * n, base = new Uint8Array(N), fixo = new Uint8Array(N), livre = new Set()
  let k0 = 0, ok = true
  const poe = (g, x) => { const y = N - 1 - x; if (fixo[x] || fixo[y] || g[x]) return 0; g[x] = g[y] = 1; return x === y ? 1 : 2 }
  for (const { r, linha, col } of temas) { for (let j = 0; j < r.length; j++) fixo[linha * n + col + j] = 1; livre.add(`0:${linha}:${col}`) }
  for (const { r, linha, col } of temas) { // vao menor que 4 ao lado da tematica vira todo preto
    const e = col, d = n - col - r.length
    const lado = (x) => { if (!base[x]) { const k = poe(base, x); k0 += k; ok &&= k > 0 } }
    for (let j = 0; j < (e < 4 ? e : 1); j++) lado(linha * n + col - 1 - j)
    for (let j = 0; j < (d < 4 ? d : 1); j++) lado(linha * n + col + r.length + j)
  }
  if (!ok) return null
  const min = cfg.pretas[0] * N, max = Math.floor(cfg.pretas[1] * N), alvo = Math.round(min + R() * (max - min))
  for (let t = 0; t < 30; t++) {
    const g = base.slice(); let k = k0
    for (let i = 0; i < 500 && k < max; i++) {
      if (k >= alvo && i % 4 === 0 && runsOk(g, n, cfg.maxLen, livre)) break
      const x = Math.floor(R() * N), a = poe(g, x); if (!a) continue
      if (curta(g, n, x) && (t % 3 || i > 60)) { g[x] = g[N - 1 - x] = 0; continue } // so tolera sequencia curta no comeco
      k += a
    }
    if (k <= max && k >= min && runsOk(g, n, cfg.maxLen, livre) && conexo(g, n)) return g
  }
  return null
}
// fracao de entradas de 3 letras (picotam a grade); fica com o melhor de varios padroes
const curtas = (g, n) => { const s = slotsDe(g, n); return s.filter((e) => e.cel.length === 3).length / s.length }
// pares de pretas vizinhas: blocos grandes deixam a grade feia
const aglom = (g, n) => g.reduce((a, x, i) => a + (x && i % n < n - 1 && g[i + 1] ? 1 : 0) + (x && i + n < n * n && g[i + n] ? 1 : 0), 0)
// entradas de 4 letras: o estoque de inéditas e o que acaba primeiro
const quatro = (g, n) => { const s = slotsDe(g, n); return s.filter((e) => e.cel.length === 4).length / s.length }
function padraoBom(n, cfg, temas, R) {
  let b = null, bc = 9
  for (let i = 0; i < (n < 7 ? 1 : n > 8 ? 60 : 16); i++) { const g = padrao(n, cfg, temas, R); if (!g) break; const c = curtas(g, n) + (n > 8 ? 1.2 * quatro(g, n) : 0) + aglom(g, n) * 0.02 + R() * 0.1; if (c < bc) { b = g; bc = c } }
  return b && (n < 9 || curtas(b, n) <= cfg.max3) ? b : null
}
function curta(g, n, x) {
  const l = Math.floor(x / n), c = x % n
  for (let d = 0; d < 2; d++) for (let j = 0, k = 0; j <= n; j++) { const v = j === n ? 1 : d ? g[j * n + c] : g[l * n + j]; if (v) { if (k === 1 || k === 2) return true; k = 0 } else k++ }
  return false
}
export function slotsDe(g, n) { // n = colunas; linhas = g.length / n
  const s = [], m = g.length / n
  for (let d = 0; d < 2; d++) for (let i = 0; i < (d ? n : m); i++) for (let j = 0, ini = -1, T = d ? m : n; j <= T; j++) {
    const x = d ? j * n + i : i * n + j, b = j < T && !g[x]
    if (b && ini < 0) ini = j
    if (!b && ini >= 0) { if (j - ini > 1) { const cel = []; for (let k = ini; k < j; k++) cel.push(d ? k * n + i : i * n + k); s.push({ d, cel }) } ini = -1 }
  }
  return s
}
// Direta: emparelha palavra -> casa de pista (reta ou com seta dobrada). Toda casa com 1 ou 2 pistas.
// 1o cobre cada casa com uma palavra; depois aloca o resto por caminhos aumentantes (nao descobrem casa ja coberta).
export function casaPistas(g, n, slots = slotsDe(g, n)) {
  const cand = slots.map(({ d, cel: [x] }) => {
    const esq = x % n && g[x - 1] ? x - 1 : -1, cima = x >= n && g[x - n] ? x - n : -1
    return (d ? [[cima, 'b'], [esq, 'db']] : [[esq, 'd'], [cima, 'bd']]).filter(([c]) => c >= 0)
  })
  const porCasa = new Map(); g.forEach((v, x) => { if (v) porCasa.set(x, []) })
  cand.forEach((cs, i) => cs.forEach(([c]) => porCasa.get(c).push(i)))
  const casa = new Array(slots.length).fill(-1), carga = new Map([...porCasa.keys()].map((c) => [c, 0]))
  let vazias = 0, sobram = 0
  const cobre = (c, v) => { for (const i of porCasa.get(c).sort((a, b) => cand[a].length - cand[b].length)) if (!v.has(i)) { v.add(i); if (casa[i] < 0 || cobre(casa[i], v)) { casa[i] = c; return true } } return false }
  for (const c of porCasa.keys()) if (cobre(c, new Set())) carga.set(c, 1); else vazias++
  const aloca = (i, v) => { for (const [c] of cand[i]) if (!v.has(c)) { v.add(c)
    if (carga.get(c) < 2) { carga.set(c, carga.get(c) + 1); casa[i] = c; return true }
    for (let k = 0; k < casa.length; k++) if (casa[k] === c && k !== i && aloca(k, v)) { casa[i] = c; return true } } return false }
  for (let i = 0; i < slots.length; i++) if (casa[i] < 0 && !aloca(i, new Set())) sobram++
  return { vazias, sobram, casas: slots.map((_, i) => casa[i] < 0 ? null : { c: [Math.floor(casa[i] / n), casa[i] % n], s: cand[i].find(([c]) => c === casa[i])[1] }) }
}
// Padrao de direta por recozimento: borda de cima e da esquerda alternam casa/letra, miolo com casas espalhadas
function padraoDireta(cfg, R) {
  const { n, m } = cfg, N = n * m, g = new Uint8Array(N)
  for (let c = 0; c < n; c += 2) g[c] = 1
  for (let l = 0; l < m; l += 2) g[l * n] = 1
  const alvo = Math.round(N * (cfg.pretas[0] + R() * (cfg.pretas[1] - cfg.pretas[0])))
  let k = g.reduce((a, b) => a + b, 0)
  while (k < alvo) { const x = Math.floor(R() * N); if (x >= n && x % n && !g[x]) { g[x] = 1; k++ } }
  const pena = () => {
    const s = slotsDe(g, n), H = new Uint8Array(N); let p = 0, d2 = 0, d3 = 0
    for (const { d, cel } of s) { const L = cel.length; if (L === 2) d2++; if (L === 3) d3++; if (L > cfg.maxLen) p += 4 * (L - cfg.maxLen); if (L > 7) p += 0.4 * (L - 7); for (const x of cel) H[x] |= d ? 2 : 1 }
    let so1 = 0; for (let x = 0; x < N; x++) if (!g[x]) { if (!H[x]) p += 8; else if (H[x] !== 3) so1++ }
    p += 6 * Math.max(0, d2 - 4) + 0.5 * d2 + 0.3 * d3 + 3 * Math.max(0, so1 / (N - k) - 0.13) * 100 + 0.4 * so1
    p += 1.2 * g.reduce((a, x, i) => a + (x && i % n < n - 1 && g[i + 1] ? 1 : 0) + (x && i + n < N && g[i + n] ? 1 : 0), 0)
    const e = casaPistas(g, n, s)
    if (!conexo(g, n)) p += 15
    return p + 5 * (e.vazias + e.sobram)
  }
  let cur = pena(); const iter = 1500
  for (let i = 0; i < iter; i++) {
    const T = 3 * (1 - i / iter) ** 2 + 0.02
    const a = Math.floor(R() * N); if (!a || !g[a]) continue
    const b = R() < 0.6 ? a + [1, -1, n, -n][Math.floor(R() * 4)] : Math.floor(R() * N)
    if (b < 0 || b >= N || g[b]) continue
    g[a] = 0; g[b] = 1
    const nv = pena()
    if (nv <= cur || R() < Math.exp((cur - nv) / T)) cur = nv; else { g[a] = 1; g[b] = 0 }
  }
  const s = slotsDe(g, n), e = casaPistas(g, n, s), v = new Map(); for (const { cel } of s) for (const x of cel) v.set(x, (v.get(x) || 0) + 1)
  const br = N - k, cruz = [...v.values()].filter((x) => x === 2).length
  if (e.vazias || e.sobram || !conexo(g, n) || v.size !== br || cruz / br < 0.85 || s.some((x) => x.cel.length > cfg.maxLen) || s.filter((x) => x.cel.length === 2).length > 6) return null
  return g
}

const pop = (x) => { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24 }

// Indice por comprimento, palavras em ordem crescente de custo: 1o bit ligado = melhor candidata
function indexa(lex, R, ruido, usa) {
  const por = {}
  for (const e of lex) if (!usa || usa.has(e.r.length)) (por[e.r.length] ||= []).push({ ...e, k: e.c * (1 + ruido * R()) + ruido * 6 * R() })
  for (const L in por) {
    const ws = por[L].sort((a, b) => a.k - b.k), W = (ws.length + 31) >> 5, bits = new Int32Array(L * 26 * W)
    const let_ = new Uint8Array(ws.length * L)
    ws.forEach((e, i) => { for (let p = 0; p < L; p++) { const c = e.r.charCodeAt(p) - 65; let_[i * L + p] = c; bits[(p * 26 + c) * W + (i >> 5)] |= 1 << (i & 31) } })
    const velha = new Int32Array(W); ws.forEach((e, i) => { if (e.u && R() > 0.08) velha[i >> 5] |= 1 << (i & 31) }) // ja usadas em outro quadro
    por[L] = { ws, W, velha, bits, let: let_, id: new Map(ws.map((e, i) => [e.r, i])) }
  }
  return por
}

class Busca {
  constructor(slots, idx) {
    this.S = slots; this.idx = idx; const dono = {}
    slots.forEach((s, i) => s.cel.forEach((c, p) => (dono[c] ||= []).push([i, p])))
    this.x = slots.map((s, i) => s.cel.map((c) => { const o = dono[c].find(([j]) => j !== i); return o || null }))
    this.I = slots.map((s) => idx[s.cel.length]); this.peso = new Float64Array(slots.length).fill(1)
  }
  // fixas: Map slot->palavra. Retorna atribuicao (indices) com custo < teto, ou null
  resolve(fixas, teto, limite, fim, soNovas = false) {
    const { S, I, x } = this, N = S.length
    if (I.some((i) => !i)) return null
    let dom = I.map((i) => { const d = new Int32Array(i.W).fill(-1), r = i.ws.length & 31; if (r) d[i.W - 1] = (1 << r) - 1; if (soNovas) for (let k = 0; k < i.W; k++) d[k] &= ~i.velha[k]; return d })
    const val = new Int32Array(N).fill(-1)
    this.nos = 0; this.limite = limite; this.fim = fim; this.melhor = null; this.teto = teto
    const fila = []
    for (const [s, w] of fixas) { const i = I[s].id.get(w); if (i === undefined) return null; dom[s] = new Int32Array(I[s].W); dom[s][i >> 5] = 1 << (i & 31); val[s] = i; fila.push(s) }
    if (!this.propaga(dom, fila.length ? fila : S.map((_, i) => i), val)) return null
    for (const [s] of fixas) this.semRepetir(dom, s, val)
    this.dfs(dom, val, N - fixas.size)
    return this.melhor
  }
  semRepetir(dom, s, val) { const L = this.S[s].cel.length, i = val[s]; for (let t = 0; t < this.S.length; t++) if (t !== s && val[t] < 0 && this.S[t].cel.length === L) { dom[t] = dom[t].slice(); dom[t][i >> 5] &= ~(1 << (i & 31)) } }
  // mascara de letras possiveis por posicao, calculada uma vez por dominio (dominios sao imutaveis)
  masc(d, s) {
    if (d.m) return d.m
    const { W, bits, let: lt } = this.I[s], L = this.S[s].cel.length, m = new Int32Array(L)
    let cont = 0; for (let i = 0; i < W; i++) if (d[i]) cont += pop(d[i])
    if (cont < 60) { for (let i = 0; i < W; i++) { let b = d[i]; while (b) { const k = (i << 5) + 31 - Math.clz32(b & -b); b &= b - 1; for (let p = 0; p < L; p++) m[p] |= 1 << lt[k * L + p] } } }
    else for (let p = 0; p < L; p++) for (let c = 0; c < 26; c++) { const o = (p * 26 + c) * W; for (let i = 0; i < W; i++) if (d[i] & bits[o + i]) { m[p] |= 1 << c; break } }
    d.cont = cont; d.m = m
    return m
  }
  propaga(dom, fila, val) { // copia-na-escrita: dom[s] so e trocado, nunca mutado
    const na = new Uint8Array(this.S.length); for (const s of fila) na[s] = 1
    for (let h = 0; h < fila.length; h++) {
      const s = fila[h]; na[s] = 0
      const L = this.S[s].cel.length, ms = this.masc(dom[s], s)
      if (!dom[s].cont) return false
      for (let p = 0; p < L; p++) {
        const o = this.x[s][p]; if (!o) continue
        const [t, q] = o, dt = dom[t], tira = this.masc(dt, t)[q] & ~ms[p]
        if (!tira) continue
        const { W, bits } = this.I[t], nd = dt.slice()
        let algum = 0
        for (let r = tira; r; r &= r - 1) { const of = (q * 26 + 31 - Math.clz32(r & -r)) * W; for (let i = 0; i < W; i++) nd[i] &= ~bits[of + i] }
        for (let i = 0; i < W; i++) algum |= nd[i]
        if (!algum) { this.peso[t]++; this.peso[s]++; return false } // dom/wdeg: conflito pesa na escolha do proximo slot
        dom[t] = nd; if (!na[t]) { na[t] = 1; fila.push(t) }
      }
    }
    return true
  }
  dfs(dom, val, falta) {
    if (this.nos++ > this.limite || ((this.nos & 31) === 0 && Date.now() > this.fim)) { this.estourou = true; return true }
    let lb = 0, ms = -1, mc = 1e9
    for (let s = 0; s < this.S.length; s++) {
      if (val[s] >= 0) { lb += this.I[s].ws[val[s]].k; continue }
      const d = dom[s]; let c = 0, pr = -1
      for (let i = 0; i < d.length; i++) if (d[i]) { if (pr < 0) pr = (i << 5) + 31 - Math.clz32(d[i] & -d[i]); c += pop(d[i]) }
      if (pr < 0) return false
      lb += this.I[s].ws[pr].k
      const nota = c === 1 ? 0 : c / this.peso[s]; if (nota < mc) { mc = nota; ms = s }
    }
    if (lb >= this.teto) return false
    if (ms < 0) { this.melhor = Array.from(val, (v, s) => this.I[s].ws[v]); this.teto = lb; return true }
    const d = dom[ms]; let tent = 0
    for (let i = 0; i < d.length; i++) { let b = d[i]; while (b) {
      const k = (i << 5) + 31 - Math.clz32(b & -b); b &= b - 1
      const nd = dom.slice(), L = this.S[ms].cel.length; nd[ms] = new Int32Array(d.length); nd[ms][i] = 1 << (k & 31)
      val[ms] = k; let bom = true
      for (let t = 0; t < this.S.length; t++) if (t !== ms && this.S[t].cel.length === L && (nd[t][i] & (1 << (k & 31)))) { if (val[t] >= 0) { bom = false; break } nd[t] = nd[t].slice(); nd[t][i] &= ~(1 << (k & 31)) }
      if (bom && this.propaga(nd, [ms], val) && this.dfs(nd, val, falta - 1)) return true
      val[ms] = -1
      if (++tent > 24) return false // largura limitada: melhor reiniciar do que insistir
    } }
    return false
  }
}

// custo real de um preenchimento (sem ruido), com penalidades do quadro inteiro
export { padraoBom, Busca, indexa, escolheTemas }
export function avalia(slots, sol, fixasN = 0) {
  let c = 0, V = 0, P = 0, B = 0, N = 0; const dono = {}
  sol.forEach((e, s) => { c += (e.tema ? 0 : e.c) + (e.r.length === 3 ? 5 : e.r.length === 2 ? 9 : 0); if (e.t === 'V') V++; if (e.t === 'P') P++; if (e.t === 'B') B++; if (e.t === 'N') N++; for (const x of slots[s].cel) (dono[x] ||= []).push(e) })
  for (const x in dono) { const [a, b] = dono[x]; if (b && a.t === 'N' && b.t === 'N') { if (a.est && b.est) c += 90; const q = Math.min(a.q, b.q), Q = Math.max(a.q, b.q); if (Q <= 3) c += 70; else if (Q <= 4) c += 30; else if (q <= 3) c += 15 } }
  const n = sol.length
  c += 200 * Math.max(0, sol.filter((e) => e.reg).length - 1)
  c += 40 * Math.max(0, V - Math.floor(n * 0.1)) + 25 * Math.max(0, P - Math.floor(n * 0.15)) + 12 * Math.max(0, B - Math.floor(n * 0.2))
  // desduplica raiz trivial (GATO/GATOS, GATO/GATA)
  const rs = new Set(sol.map((e) => e.r)); for (const e of sol) { if (rs.has(e.r + 'S')) c += 200; if (e.r.endsWith('O') && rs.has(e.r.slice(0, -1) + 'A') && e.r.length > 3) c += 150 }
  const raiz = new Set(); for (const e of sol) if (e.r.length > 4 && !e.tema) { const k = e.r.slice(0, e.r.length > 5 ? 5 : 4); if (raiz.has(k)) c += 45; raiz.add(k) } // mesma familia de palavras
  return c / n
}

function escolheTemas(n, grupos, R) { // devolve posicoes simetricas para 2..4 tematicas do mesmo tema
  const g = grupos[Math.floor(R() * grupos.length)], porL = {}
  for (const r of g.itens) if (r.length <= n) (porL[r.length] ||= []).push(r)
  const pares = Object.values(porL).filter((a) => a.length > 1), tira = (a) => a.splice(Math.floor(R() * a.length), 1)[0]
  if (!pares.length) return null
  const T = [], usa = (a, linha, lado) => { const L = a[0].length, col = lado ? n - L : 0; const [p, q] = [tira(a), tira(a)]; T.push({ r: p, linha, col }, { r: q, linha: n - 1 - linha, col: n - L - col }) }
  const A = pares[Math.floor(R() * pares.length)], meio = (n - 1) / 2
  const l1 = 2 + Math.floor(R() * (Math.floor(n / 2) - 3))
  usa(A, l1, R() < 0.5)
  const resto = Object.values(porL).filter((a) => a.length > 1)
  if (g.quatro !== false && resto.length && R() < 0.3 && l1 + 3 < n / 2 - 0.5) usa(resto[Math.floor(R() * resto.length)], l1 + 3 , R() < 0.5)
  else if (n % 2) { const c = Object.values(porL).filter((a) => a.length && a[0].length % 2 ); if (c.length && R() < 0.5) { const a = c[Math.floor(R() * c.length)], L = a[0].length, col = (n - L) / 2; T.push({ r: tira(a), linha: meio, col }) } }
  return { nome: g.nome, T }
}

// Vizinho do desenho: inverte 1 par simetrico (ou troca um par de lugar). Devolve null se quebrar as regras do padrao.
function mutaPadrao(g, n, cfg, slots, cur, fx, R, evita) {
  const N = n * n, g2 = Uint8Array.from(g), pres = new Set(); for (const i of fx.keys()) for (const c of slots[i].cel) { pres.add(c) }
  const vira = (x) => { if (pres.has(x) || pres.has(N - 1 - x)) return false; g2[x] ^= 1; if (x !== N - 1 - x) g2[N - 1 - x] ^= 1; return true }
  const a = Math.floor(R() * N); if (!vira(a)) return null
  if (R() < 0.6) { const b = a + [1, -1, n, -n][Math.floor(R() * 4)]; if (b < 0 || b >= N || g[b] === g[a] || !vira(b)) return null }
  const S2 = slotsDe(g2, n), k = g2.reduce((x, y) => x + y, 0), cob = new Uint8Array(N), velho = new Map(slots.map((s, i) => [s.d + ':' + s.cel, i]))
  const fx2 = new Map(), fixas = new Map(), mud = new Set()
  if (k / N > 0.24 || !conexo(g2, n)) return null
  S2.forEach((s, i) => { for (const c of s.cel) cob[c]++; const v = velho.get(s.d + ':' + s.cel); if (v === undefined) for (const c of s.cel) mud.add(c); else if (fx.has(v)) fx2.set(i, fx.get(v)) })
  if (fx2.size !== fx.size || S2.some((s, i) => s.cel.length < 3 || (s.cel.length > cfg.maxLen && !fx2.has(i))) || g2.some((v, c) => !v && cob[c] !== 2)) return null
  if (S2.filter((s) => s.cel.length === 3).length / S2.length > cfg.max3 + 0.02) return null
  if (evita.has(assina(emLinhas(g2, n)))) return null
  S2.forEach((s, i) => { const v = velho.get(s.d + ':' + s.cel); if (v === undefined) return; if (fx2.has(i)) fixas.set(i, fx2.get(i)); else if (R() > (s.cel.some((c) => mud.has(c)) ? 0.75 : 0.12)) fixas.set(i, cur[v].r) })
  return { g: g2, slots: S2, fx: fx2, fixas }
}

export function trabalha({ calor = 0, evita = new Set(), opt3, id, lex, grupos, seed, tempo, maxLen, fixo }) {
  const cfg = { max3: opt3 || (faixaDe(id) >= 4 ? 0.36 : 0.36), ...PLANO[id] }, n = cfg.n, R = rng(seed), fim = Date.now() + tempo * 1000
  let melhor = null, tent = 0, cheias = 0
  const banco = cfg.sorteia && !fixo ? desenhos(n, evita) : null
  const lexTema = (T) => { const s = new Set(T.map((t) => t.r)); return [...lex.filter((e) => !s.has(e.r)), ...T.map((t) => ({ r: t.r, c: 0, t: 'N', q: 5, tema: 1 }))] }
  while (Date.now() < fim) {
    tent++
    let te = null
    if (grupos && !fixo) { te = escolheTemas(n, grupos, R); if (!te) continue }
    const g = fixo ? fixo.g : banco ? banco[Math.floor(R() * banco.length)] : cfg.padrao ? cfg.padrao.split('').map((c) => (c === '#' ? 1 : 0)) : cfg.direta ? padraoDireta(cfg, R) : padraoBom(n, cfg, te ? te.T : [], R); if (!g || (!fixo && evita.has(assina(emLinhas(g, n))))) continue
    if (fixo?.T) te = { nome: fixo.nome, T: fixo.T }
    let slots = slotsDe(g, n), fx = new Map()
    const L = te ? lexTema(te.T) : lex
    if (te) for (const t of te.T) fx.set(slots.findIndex((s) => !s.d && s.cel.map((c) => (fixo ? fixo.letras[c] : '')).join('') === (fixo ? t.r : '') && (fixo || s.cel[0] === t.linha * n + t.col)), t.r)
    let sol = fixo ? slots.map((s) => { const r = s.cel.map((c) => fixo.letras[c]).join(''); return L.find((e) => e.r === r) }) : null
    const lens = new Set(slots.map((s) => s.cel.length)); if (fixo) for (let k = 3; k <= cfg.maxLen; k++) lens.add(k)
    let peso = null // pesos de conflito (dom/wdeg) sobrevivem aos reinicios no mesmo padrao
    for (let k = 0; k < (te ? 8 : 4) && !sol; k++) { const b = new Busca(slots, indexa(L, R, 0.5, lens)); if (peso) b.peso = peso; sol = b.resolve(fx, 1e9, 200, Math.min(fim, Date.now() + 2500)); peso = b.peso; if (!sol && !b.nos) break }
    if (!sol) continue
    cheias++
    const base = new Map(L.map((e) => [e.r, e])), real = (s) => s.map((e) => base.get(e.r))
    let cur = real(sol), cc = avalia(slots, cur), best = cur, bc = cc, sem = 0, it = 0, bs = slots, gAt = g
    // refino longo: esfria devagar do comeco ao fim do tempo, sem reiniciar
    const quente = fixo && calor, t0 = Date.now(), temp = () => (quente ? 0.2 + calor * Math.max(0, 1 - (Date.now() - t0) / (fim - t0)) ** 2 : 0.35)
    const pac = quente ? Infinity : fixo ? 600 : grupos ? 260 : 300
    let ix = null
    while (sem < pac && Date.now() < fim) { // LNS: solta uma vizinhanca e refaz mais barato
      if (fixo && !cfg.direta && n > 8 && R() < 0.4) { // muda o desenho: liga ou desliga um par simetrico de pretas e refaz em volta
        const m = mutaPadrao(gAt, n, cfg, slots, cur, fx, R, evita); if (!m) continue
        sem++
        if (sem % 12 === 0 || !ix) ix = indexa(L, R, 0.4 * R(), lens)
        const r = new Busca(m.slots, ix).resolve(m.fixas, 1e9, 120, fim, R() < 0.7); if (!r) continue
        const nv = real(r), nc = avalia(m.slots, nv)
        if (nc < cc || R() < Math.exp((cc - nc) / temp())) { cur = nv; cc = nc; slots = m.slots; gAt = m.g; fx = m.fx }
        if (nc < bc - 1e-9) { best = nv; bc = nc; bs = m.slots; sem = 0 }
        continue
      }
      // comeca de uma palavra ruim (sorteio por custo) e cresce pelos cruzamentos
      const novas = R() < 0.6 && cur.some((e, i) => e.u && !fx.has(i)) // conserto: solta em volta de uma repetida e refaz so com ineditas
      const pesos = cur.map((e, i) => (fx.has(i) ? 0 : novas ? (e.u ? 1 : 0) : e.c + 3)); let z = R() * pesos.reduce((a, b) => a + b, 0), s0 = 0
      while ((z -= pesos[s0]) > 0 && s0 < pesos.length - 1) s0++
      const solta = new Set([s0]), tam = Math.min(slots.length * 0.7, 5 + Math.floor(R() * (novas ? 24 : 14))); if (sem % 12 === 0 || !ix) ix = indexa(L, R, 0.4 * R(), lens)
      const b = new Busca(slots, ix)
      for (let g2 = 0; solta.size < tam && g2 < 200; g2++) { const a = [...solta][Math.floor(R() * solta.size)], v = b.x[a][Math.floor(R() * b.x[a].length)]; if (v && !fx.has(v[0])) solta.add(v[0]) }
      const f = new Map(); cur.forEach((e, i) => { if (!solta.has(i)) f.set(i, e.r) })
      const r = b.resolve(f, 1e9, novas ? 120 : 60, fim, novas)
      sem++; it++
      if (!r) continue
      const nv = real(r), nc = avalia(slots, nv)
      if (nc < cc || R() < Math.exp((cc - nc) / temp())) { cur = nv; cc = nc }
      if (nc < bc - 1e-9) { best = nv; bc = nc; bs = slots; sem = 0 }
      if (melhor && !fixo && ((it > 120 && bc > melhor.c * 1.35) || (it > 400 && bc > melhor.c * 1.15) || (it > 900 && bc > melhor.c * 1.06))) break // corrida: larga cedo o padrao que nao promete
      if (melhor && !quente && sem > (fixo ? 300 : 50) && bc > melhor.c + (fixo ? 5 : 3)) break
    }
    if (!melhor || bc < melhor.c) {
      const G = new Array(n * (g.length / n)).fill('#'); bs.forEach((s, i) => s.cel.forEach((c, p) => (G[c] = best[i].r[p])))
      melhor = { c: bc, grade: Array.from({ length: g.length / n }, (_, i) => G.slice(i * n, i * n + n).join('')), tema: te?.nome || null, tematicas: te ? te.T.map((t) => t.r) : [] }
      if (fixo) fixo = { ...fixo, letras: G, g: G.map((c) => (c === '#' ? 1 : 0)) } // recomeca do melhor desenho
    }
  }
  return { melhor, tent, cheias }
}

if (!isMainThread && workerData?.lex) {
  const d = workerData
  let r = trabalha(d.polir ? { ...d, tempo: d.tempo * (1 - d.polir) } : d)
  if (d.polir && r.melhor) { // segunda fase: refina o melhor achado, agora podendo mexer no desenho
    const m = r.melhor, letras = m.grade.join('').split('')
    const p = trabalha({ ...d, tempo: d.tempo * d.polir, seed: d.seed + 1, fixo: { letras, g: letras.map((c) => (c === '#' ? 1 : 0)), nome: m.tema, T: m.tematicas.length ? m.tematicas.map((x) => ({ r: x })) : null } })
    if (p.melhor && p.melhor.c <= m.c) r = { ...r, melhor: p.melhor }
  }
  parentPort.postMessage(r)
}

// varia: Set das respostas atuais do quadro. Pune sem teto a curta batida e segura as atuais que ainda sao unicas, para mexer so no que repete.
export function lexicoPara(id, comum, tematico, banidas, usadas, mesma = new Set(), varia = null) {
  const f = faixaDe(id), m = new Map()
  const zmin = { 1: 3.5, 2: 3.0, 3: 2.75, 4: 2.7, 5: 2.6, 6: 2.85 }[f]
  for (const [r, [g, z, t]] of Object.entries(comum)) {
    if (banidas.has(r)) continue
    if (z < (r.length <= 4 ? zmin - 0.4 : zmin)) continue
    let c = { A: 10, B: 28, V: 42, P: 30 }[t] + 9 * Math.max(0, 4.1 - z) ** 1.5
    if (f === 1 && t !== 'A') c += 10
    if (f === 5) c += { A: 0, B: 8, V: 15, P: 0 }[t]
    if (/[AEI]R$/.test(r) && r.length > 4) c += 6
    if (r.length >= 7) c -= 3
    m.set(r, { r, c, t })
  }
  for (const e of tematico) {
    if (f < 3 && e.est) continue // estrangeiro menos obvio fica fora das faixas faceis
    if (f < 4 && REGIONAIS.has(e.r)) continue
    if (banidas.has(e.r) || !/^[A-Z]{3,13}$/.test(e.r)) continue
    if (e.q < { 1: 5, 2: 4, 3: 2, 4: 3, 5: 3, 6: 3 }[f]) continue
    const c = ({ 5: 4, 4: 9, 3: 22, 2: 42 }[e.q] ?? 60) + (f === 1 ? 18 : f === 3 || f === 6 ? -4 : 0) + (r3(e.r) ? 6 : 0)
    if (!m.has(e.r) || m.get(e.r).c > c) m.set(e.r, { r: e.r, c: Math.max(0, c), t: e.t === 'comum' ? 'A' : 'N', q: e.q, est: e.est, reg: +REGIONAIS.has(e.r) }) // palavra comum nao conta como nome no cruzamento
  }
  if (f === 6) for (const r in duas) m.set(r, { r, c: 8, t: 'A' })
  for (const e of m.values()) {
    const k = usadas.get(e.r) || 0, L = e.r.length
    if (k && L > 3) e.u = 1
    if (varia?.has(e.r) && (!k || (L === 3 && k < 4))) e.c = Math.max(0, e.c - 14)
    if (varia && L === 3) e.c += 8 * k
    else if (L === 3) e.c += GASTAS.has(e.r) ? 60 : [0, 5, 10, 18, 26, 36][Math.min(k, 5)]
    else if (k) e.c += L > 3 ? (mesma.has(e.r) ? 900 : 250) + 40 * k : 5 * k
    if (L === 3 && (e.t === 'B' || e.t === 'V')) e.c += 30 // funcional curta: a queixa da leva anterior
  }
  return [...m.values()]
}
const GASTAS = new Set('ASA OLA MAR SOL EGO ELO EMA ABA ALI PAI ION ALA AMA ERA ALO CEP STF APP MEL RAS ARO OCA ILE EBO UAI ORC ANA SAC SOS OMA ETA CRO MAM ZAS EPA TAL'.split(' ')) // curingas ja batidos
const duas = JSON.parse(fs.readFileSync(path.join(AQUI, 'curadoria/duas-letras.json'))) // so para diretas
const REGIONAIS = new Set('ALUA CAGAITA EMBIRA QUIBEBE MATULA JIRAU TARECO GUABIROBA PAINA MANDI OITI SAPE PEBA ABIU EIRA MOCO FUA PITU PUBA'.split(' ')) // no maximo 1 por quadro, so nas faixas 4 a 6
const r3 = (r) => r.length === 3

const TEMPO = { 1: 10, 2: 30, 3: 40, 4: 100, 5: 130, 6: 40 } // segundos por quadro, por faixa
async function principal() {
  const args = process.argv.slice(2), opt = (k, d) => Number(args.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d)
  const [lexP, estP, ...ids] = args.filter((a) => !a.startsWith('--'))
  const comum = JSON.parse(fs.readFileSync(lexP)), tem = leTematico()
  const banidas = new Set(fs.readFileSync(path.join(AQUI, 'curadoria/banidas-grade.txt'), 'utf8').split(/\s+/).filter(Boolean))
  const est = fs.existsSync(estP) ? JSON.parse(fs.readFileSync(estP)) : {}
  const lista = ids.length ? ids.map(Number) : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 16, 17, 18, 19, 20, 11, 12, 13, 14, 15]
  const temaCfg = JSON.parse(fs.readFileSync(path.join(AQUI, 'curadoria/temas-grade.json')))
  const pz = path.join(AQUI, '../src/data/puzzles'), pub = {} // quadros ja publicados contam como usados
  for (const f of fs.existsSync(pz) ? fs.readdirSync(pz) : []) if (/^\d+\.json$/.test(f)) { const q = JSON.parse(fs.readFileSync(path.join(pz, f))); pub[q.id] = q.grade }
  const faz = async (id) => {
    const usadas = new Map(), mesma = new Set(), evita = new Set(), todas = { ...pub }
    for (const k in est) todas[k] = est[k].grade
    for (const k in todas) if (+k !== id) {
      const irma = levaDoId(+k) === levaDoId(id) && faixaDe(+k) === faixaDe(id)
      for (const w of respostas(todas[k])) { usadas.set(w, (usadas.get(w) || 0) + 1); if (irma) mesma.add(w) }
      evita.add(assina(todas[k]))
    }
    const lex = lexicoPara(id, comum, normalizaTematico(tem), banidas, usadas, mesma, args.includes('--varia') && est[id] ? new Set(respostas(est[id].grade)) : null)
    let fixo = null
    if (args.includes('--mantem') && est[id]) { // palavras banidas voltam com custo altissimo: o LNS as expulsa
      const letras = est[id].grade.join('').split(''), tem_ = new Set(lex.map((e) => e.r))
      for (const r of respostas(est[id].grade)) if (!tem_.has(r) && !est[id].tematicas.includes(r)) { lex.push({ r, c: 400, t: 'A' }); tem_.add(r) }
      fixo = { letras, g: letras.map((c) => (c === '#' ? 1 : 0)), nome: est[id].tema, T: est[id].tematicas.length ? est[id].tematicas.map((r) => ({ r })) : null }
    }
    const grupos = faixaDe(id) === 4 || faixaDe(id) === 5 ? temaCfg[id] : null
    const res = await Promise.all(Array.from({ length: args.includes('--fila') ? 1 : proc }, (_, k) => new Promise((ok, no) => {
      const w = new Worker(fileURLToPath(import.meta.url), { workerData: { calor: opt('calor', 0), evita, polir: fixo ? 0 : opt('polir', 0), opt3: opt('max3', 0), id, lex, grupos, fixo, seed: opt('semente', 1) * 7919 + id * 104729 + k * 31, tempo: opt('tempo', TEMPO[faixaDe(id)] * opt('vezes', 1)) } })
      w.on('message', ok); w.on('error', no)
    })))
    const b = res.map((r) => r.melhor).filter(Boolean).sort((a, z) => a.c - z.c)[0]
    console.log(`#${id} tentativas ${res.map((r) => r.tent + '/' + r.cheias)} custo ${res.map((r) => r.melhor?.c.toFixed(1))}`)
    if (!b) return console.log('  sem solucao')
    if (args.includes('--so-melhora') && est[id] && est[id].c <= b.c) return
    est[id] = b; fs.writeFileSync(estP, JSON.stringify(est, null, 1)); if (!args.includes('--fila')) mostra(id, b, new Map(lex.map((e) => [e.r, e])))
  }
  const proc = opt('proc', Math.max(1, os.cpus().length - 1)), fila = [...lista]
  // --fila: um processo por quadro, varios quadros ao mesmo tempo
  await Promise.all(Array.from({ length: args.includes('--fila') ? proc : 1 }, async () => { while (fila.length) await faz(fila.shift()) }))
}
export function normalizaTematico(t) {
  return (t.palavras || t.entradas || (Array.isArray(t) ? t : [])).map((e) => ({ r: e.r, q: e.q, o: e.o, t: e.t, est: e.est }))
}
export function respostas(grade) {
  const n = grade[0].length, tr = Array.from({ length: n }, (_, j) => grade.map((l) => l[j]).join(''))
  return [...grade, ...tr].flatMap((l) => l.split('#')).filter((w) => w.length > 1)
}
export function mostra(id, b, m) {
  console.log(`== ${id} c=${b.c.toFixed(1)} ${b.tema || ''} ${b.tematicas}`); console.log(b.grade.map((l) => '  ' + l.split('').join(' ')).join('\n'))
  console.log('  ' + respostas(b.grade).map((r) => { const e = m.get(r); return r + (e ? (e.t === 'A' ? '' : e.t === 'N' ? '*' : e.t) + (e.c > 25 ? Math.round(e.c) : '') : '?') }).join(' '))
}
if (isMainThread && process.argv[1] === fileURLToPath(import.meta.url)) await principal()
