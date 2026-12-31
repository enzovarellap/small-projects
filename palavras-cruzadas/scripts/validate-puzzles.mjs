#!/usr/bin/env node
// Valida os quadros de src/data/puzzles. Uso: node scripts/validate-puzzles.mjs [--sem-pistas] [--dir=<pasta>]
// Sem dependencias. Sai com codigo 1 se houver qualquer erro. --sem-pistas valida so a estrutura (antes do editorial).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const AQUI = path.dirname(fileURLToPath(import.meta.url))
export const FAIXAS = {
  1: { nivel: 'facil', nome: 'Fácil', lado: [5, 6], cruzadas: 100 },
  2: { nivel: 'medio', nome: 'Médio', lado: [7, 8], cruzadas: 100 },
  3: { nivel: 'medio-dificil', nome: 'Médio-Difícil', lado: [9, 10], cruzadas: 90 },
  4: { nivel: 'dificil', nome: 'Difícil', lado: [11, 13], cruzadas: 90 },
  5: { nivel: 'mestre', nome: 'Mestre', lado: [13, 15], cruzadas: 90 },
  6: { nivel: 'superdireta', nome: 'Superdireta', cruzadas: 85, duas: 6 },
}
/** Levas publicadas, em ordem. Nova expansao = uma linha aqui.
 * de: primeiro id; porFaixa: quadros por faixa, em blocos seguidos (faixa 1, 2...); tamanhos: quadros seguidos de cada modelo da 1a leva;
 * lote: ids com equilibrio BR/GL proprio; unicas: resposta de 4+ letras nao repete dentro da mesma faixa da leva. */
export const LEVAS = [
  { de: 1, porFaixa: 5, tamanhos: 1, lote: [21, 30] },
  { de: 31, porFaixa: 5, tamanhos: 1, lote: [31, 60] },
  { de: 61, porFaixa: 10, tamanhos: 2, lote: [61, 120], unicas: true },
]
const NF = 6
export const POR_FAIXA = LEVAS.reduce((a, x) => a + x.porFaixa, 0), TOTAL = POR_FAIXA * NF
export const levaDoId = (id) => LEVAS.findLast((x) => id >= x.de) ?? LEVAS[0]
export const faixaDoId = (id) => { const x = levaDoId(id); return Math.floor((id - x.de) / x.porFaixa) + 1 }
/** Quadro da 1a leva (1 a 30) que serve de modelo de dimensoes. */
export const modeloDoId = (id) => { const x = levaDoId(id); return (faixaDoId(id) - 1) * 5 + Math.floor(((id - x.de) % x.porFaixa) / x.tamanhos) + 1 }
export const nomeArquivo = (id) => `${String(id).padStart(2, '0')}.json`
// Superdiretas: [colunas, linhas] exatas por modelo
export const DIM_DIRETA = { 26: [9, 11], 27: [9, 12], 28: [10, 13], 29: [10, 14], 30: [11, 15] }
export const TETO_PISTA = 42, TETO_PALAVRA = 14
// Casa de pista relativa a 1a letra [dl, dc]. d/b apontam reto; bd/db dobram a seta
export const SETAS = { h: { d: [0, -1], bd: [-1, 0] }, v: { b: [-1, 0], db: [0, -1] } }
const TIPOS = new Set(['dicionario', 'nome', 'sigla', 'expressao'])

export const normaliza = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()

/** Numeracao NYT recalculada da matriz: { h: [{n, r}], v: [...] }, ja em ordem de n. pos=true inclui l e c da 1a letra. */
export function numera(grade, pos = false) {
  const br = (l, c) => l >= 0 && c >= 0 && l < grade.length && c < grade[l].length && grade[l][c] !== '#'
  const h = [], v = []
  let n = 0
  for (let l = 0; l < grade.length; l++) for (let c = 0; c < grade[l].length; c++) {
    if (!br(l, c)) continue
    const iniH = !br(l, c - 1) && br(l, c + 1), iniV = !br(l - 1, c) && br(l + 1, c)
    if (!iniH && !iniV) continue
    n++
    if (iniH) { let r = ''; for (let k = c; br(l, k); k++) r += grade[l][k]; h.push({ n, r, ...(pos && { l, c }) }) }
    if (iniV) { let r = ''; for (let k = l; br(k, c); k++) r += grade[k][c]; v.push({ n, r, ...(pos && { l, c }) }) }
  }
  return { h, v }
}

/** Valida a estrutura de um quadro. Devolve { erros, stats }. */
export function validaQuadro(q, registro, { semPistas = false } = {}) {
  const erros = [], e = (regra, msg) => erros.push({ regra, msg })
  const g = q?.grade
  if (!Array.isArray(g) || !g.length || g.some((l) => typeof l !== 'string')) { e('a', 'grade ausente ou malformada'); return { erros, stats: null } }
  const fx = FAIXAS[q.faixa], L = g.length, C = g[0].length

  // (a) larguras e dimensoes
  if (g.some((l) => l.length !== C)) { e('a', `linhas com larguras diferentes: ${g.map((l) => l.length).join(',')}`); return { erros, stats: null } }
  if (g.some((l) => /[^A-Z#]/.test(l))) e('e', 'grade tem caractere fora de [A-Z#]')
  if (fx?.lado && [L, C].some((x) => x < fx.lado[0] || x > fx.lado[1])) e('a', `dimensao ${L}x${C} fora da faixa ${q.faixa} (${fx.lado.join(' a ')})`)
  const direta = q.faixa === 6, dd = DIM_DIRETA[modeloDoId(q.id)]
  if (direta && dd && (C !== dd[0] || L !== dd[1])) e('a', `dimensao ${C}x${L} diferente da prevista para a superdireta ${q.id} (${dd.join('x')})`)
  if (direta !== (q.tipo === 'direta')) e('k', direta ? 'faixa 6 exige tipo "direta"' : `tipo "${q.tipo}" só é permitido na faixa 6`)
  if (typeof q.titulo !== 'string' || !q.titulo.trim()) e('f', 'título vazio')

  // (b) conexidade
  const brancas = []
  for (let l = 0; l < L; l++) for (let c = 0; c < C; c++) if (g[l][c] !== '#') brancas.push(l * C + c)
  const visto = new Set(brancas.slice(0, 1)), fila = [...visto]
  while (fila.length) {
    const x = fila.pop(), l = Math.floor(x / C), c = x % C
    for (const [a, b] of [[l - 1, c], [l + 1, c], [l, c - 1], [l, c + 1]]) {
      const y = a * C + b
      if (a >= 0 && b >= 0 && a < L && b < C && g[a][b] !== '#' && !visto.has(y)) { visto.add(y); fila.push(y) }
    }
  }
  if (!brancas.length) e('b', 'grade sem células brancas')
  if (visto.size !== brancas.length) e('b', `brancas em mais de um componente (${visto.size} de ${brancas.length} alcançadas)`)

  // (c) celulas orfas e cruzamento
  const viz = (l, c) => l >= 0 && c >= 0 && l < L && c < C && g[l][c] !== '#'
  let cruzadas = 0
  for (const x of brancas) {
    const l = Math.floor(x / C), c = x % C, H = viz(l, c - 1) || viz(l, c + 1), V = viz(l - 1, c) || viz(l + 1, c)
    if (!H && !V) e('c', `célula órfã em linha ${l + 1}, coluna ${c + 1}`)
    if (H && V) cruzadas++
  }
  const pct = brancas.length ? (100 * cruzadas) / brancas.length : 0
  if (fx && pct < fx.cruzadas) e('c', `só ${pct.toFixed(0)}% de células cruzadas (mínimo ${fx.cruzadas}%)`)

  // (c)(d)(e) pistas x matriz
  const calc = numera(g, true), todas = []
  for (const dir of ['h', 'v']) {
    const D = dir === 'h' ? 'horizontal' : 'vertical', ps = q.pistas?.[dir]
    if (!Array.isArray(ps)) { e('c', `pistas.${dir} ausente`); continue }
    for (let i = 1; i < ps.length; i++) if (!(ps[i].n > ps[i - 1].n)) { e('d', `lista ${D} fora de ordem perto de ${ps[i].n}`); break }
    const porN = new Map(ps.map((p) => [p.n, p]))
    for (const { n, r } of calc[dir]) {
      const p = porN.get(n)
      if (!p) { e(ps.some((x) => x.r === r) ? 'd' : 'c', `${n} ${D} (${r}) sem pista com esse número`); continue }
      if (p.r !== r) e('e', `${n} ${D}: resposta ${p.r} não bate com a matriz (${r})`)
      porN.delete(n)
    }
    for (const p of porN.values()) e('c', `pista sobrando: ${p.n} ${D} (${p.r})`)
    for (const p of ps) {
      const onde = `${p.n} ${D} (${p.r})`
      todas.push(p)
      if (typeof p.r !== 'string' || !/^[A-Z]{2,}$/.test(p.r)) { e('e', `${onde}: resposta fora de [A-Z]`); continue }
      const reg = Object.hasOwn(registro, p.r) ? registro[p.r] : null
      if (!reg) e('c', `${onde}: fora de palavras-validas.json`)
      else if (!TIPOS.has(reg.tipo) || normaliza(reg.grafia).replace(/[^A-Z]/g, '') !== p.r) e('c', `${onde}: registro inconsistente em palavras-validas.json`)
      if (p.o !== 'BR' && p.o !== 'GL') e('i', `${onde}: origem "${p.o}" inválida`)
      if (semPistas) continue
      if (typeof p.p !== 'string' || !p.p.trim()) { e('c', `${onde}: pista vazia`); continue }
      if (normaliza(p.p).split(/[^A-Z0-9]+/).includes(p.r)) e('h', `${onde}: a pista contém a própria resposta`)
    }
  }
  // (k) casas de pista das superdiretas
  if (direta) {
    const casas = new Map()
    for (const dir of ['h', 'v']) for (const p of Array.isArray(q.pistas?.[dir]) ? q.pistas[dir] : []) {
      const onde = `${p.n} ${dir === 'h' ? 'horizontal' : 'vertical'} (${p.r})`, ini = calc[dir].find((x) => x.n === p.n), seta = SETAS[dir][p.s]
      if (!seta) { e('k', `${onde}: seta "${p.s}" inválida para essa direção`); continue }
      if (!Array.isArray(p.c) || p.c.length !== 2 || !p.c.every(Number.isInteger)) { e('k', `${onde}: "c" deve ser [linha, coluna]`); continue }
      const [l, c] = p.c
      if (g[l]?.[c] !== '#') { e('k', `${onde}: [${p.c}] não é casa de pista`); continue }
      if (ini && (l !== ini.l + seta[0] || c !== ini.c + seta[1])) e('k', `${onde}: casa [${p.c}] não combina com a seta "${p.s}"`)
      casas.set(l * C + c, (casas.get(l * C + c) || 0) + 1)
      if (semPistas || typeof p.p !== 'string') continue
      if ([...p.p].length > TETO_PISTA) e('k', `${onde}: pista com ${[...p.p].length} caracteres (teto ${TETO_PISTA})`)
      if (p.p.split(/[^\p{L}\p{N}]+/u).some((w) => [...w].length > TETO_PALAVRA)) e('k', `${onde}: pista com palavra de mais de ${TETO_PALAVRA} letras`)
    }
    for (let l = 0; l < L; l++) for (let c = 0; c < C; c++) if (g[l][c] === '#') {
      const k = casas.get(l * C + c) || 0
      if (k < 1 || k > 2) e('k', `casa de pista [${l},${c}] com ${k} pistas (permitido 1 ou 2)`)
    }
  } else if (['h', 'v'].some((d) => q.pistas?.[d]?.some?.((p) => 'c' in p || 's' in p))) e('k', '"c" e "s" só existem nas superdiretas')

  const cont = new Map()
  for (const { r } of [...calc.h, ...calc.v]) cont.set(r, (cont.get(r) || 0) + 1)
  for (const [r, k] of cont) if (k > 1) e('e', `resposta repetida no quadro: ${r}`)
  const duas = [...cont.keys()].filter((r) => r.length === 2)
  const maxDuas = fx?.duas ?? 2
  if (duas.length > maxDuas) e('c', `${duas.length} entradas de 2 letras (máximo ${maxDuas}): ${duas.join(', ')}`)

  // (g) tematicas
  const tem = Array.isArray(q.tematicas) ? q.tematicas : null
  if (!tem) e('g', 'tematicas deve ser uma lista')
  else if (q.faixa === 4 || q.faixa === 5) {
    if (!semPistas && (typeof q.tema !== 'string' || !q.tema.trim())) e('g', `faixa ${q.faixa} exige tema`)
    if (tem.length < 2 || tem.length > 4 || new Set(tem).size !== tem.length) e('g', `faixa ${q.faixa} exige 2 a 4 temáticas distintas (tem ${tem.length})`)
    for (const t of tem) if (!cont.has(t)) e('g', `temática ${t} não está na grade`)
    for (const t of tem) if (t.length < 8) e('g', `temática ${t} é curta demais (mínimo 8)`)
  } else if (tem.length) e('g', 'temáticas só são permitidas nas faixas 4 e 5')

  return { erros, stats: { dim: direta ? `${C}x${L}` : `${L}x${C}`, palavras: calc.h.length + calc.v.length, pretas: (100 * (L * C - brancas.length)) / (L * C), cruzadas: pct, br: todas.filter((p) => p.o === 'BR').length, gl: todas.filter((p) => p.o === 'GL').length, respostas: [...cont.keys()] } }
}

/** Valida o conjunto inteiro. */
export function validaTudo(quadros, registro, opt = {}) {
  const erros = [], avisos = [], porQuadro = []
  const e = (id, regra, msg) => erros.push({ id, regra, msg })
  quadros.forEach((q, i) => {
    const r = validaQuadro(q, registro, opt)
    r.erros.forEach((x) => e(q?.id ?? `arquivo ${i + 1}`, x.regra, x.msg))
    porQuadro.push({ q, ...r })
  })
  // (f) quantidade, ids, faixas
  if (quadros.length !== TOTAL) e('conjunto', 'f', `esperados exatamente ${TOTAL} quadros, há ${quadros.length}`)
  const ids = quadros.map((q) => q?.id)
  for (let i = 1; i <= TOTAL; i++) if (ids.filter((x) => x === i).length !== 1) e('conjunto', 'f', `id ${i} aparece ${ids.filter((x) => x === i).length} vezes`)
  for (const [f, cfg] of Object.entries(FAIXAS)) {
    const k = quadros.filter((q) => q?.faixa === +f).length
    if (k !== POR_FAIXA) e('conjunto', 'f', `faixa ${f} tem ${k} quadros (esperados ${POR_FAIXA})`)
    for (const q of quadros) if (q?.faixa === +f) {
      if (q.nivel !== cfg.nivel) e(q.id, 'f', `nível "${q.nivel}" não corresponde à faixa ${f} ("${cfg.nivel}")`)
      if (faixaDoId(q.id) !== +f) e(q.id, 'f', `id ${q.id} não pertence à faixa ${f}`)
    }
  }
  for (const q of quadros) if (!FAIXAS[q?.faixa]) e(q?.id, 'f', `faixa "${q?.faixa}" inválida`)
  const grades = new Map()
  for (const q of quadros) { const k = q?.grade?.join('/'); if (k && grades.has(k)) e(q.id, 'f', `grade idêntica à do quadro ${grades.get(k)}`); grades.set(k, q?.id) }

  // (h) pistas identicas, (i) equilibrio, (j) repeticoes
  let br = 0, gl = 0
  const lotes = LEVAS.map(({ lote: [de, ate] }) => ({ de, ate, br: 0, gl: 0 }))
  const pistas = new Map(), onde = new Map()
  for (const { q, stats } of porQuadro) {
    if (!stats) continue
    br += stats.br; gl += stats.gl
    for (const x of lotes) if (q.id >= x.de && q.id <= x.ate) { x.br += stats.br; x.gl += stats.gl }
    for (const r of stats.respostas) onde.set(r, [...(onde.get(r) || []), q.id])
    if (!opt.semPistas) for (const d of ['h', 'v']) for (const p of q.pistas?.[d] || []) {
      const k = normaliza(p.p ?? '').replace(/[^A-Z0-9]+/g, ' ').trim()
      if (!k) continue
      if (pistas.has(k)) e(q.id, 'h', `pista idêntica à do quadro ${pistas.get(k)}: "${p.p}"`)
      else pistas.set(k, q.id)
    }
  }
  const pctBR = br + gl ? (100 * br) / (br + gl) : 0
  if (!opt.semPistas && (pctBR < 45 || pctBR > 55)) e('conjunto', 'i', `equilíbrio BR/GL fora de 45 a 55%: ${pctBR.toFixed(1)}% BR`)
  for (const x of lotes) {
    x.pct = x.br + x.gl ? (100 * x.br) / (x.br + x.gl) : 50
    if (!opt.semPistas && (x.pct < 45 || x.pct > 55)) e('conjunto', 'i', `equilíbrio BR/GL do lote ${x.de} a ${x.ate} fora de 45 a 55%: ${x.pct.toFixed(1)}% BR`)
  }
  for (const [r, v] of onde) if (r.length > 3 && v.length > 1) for (const x of LEVAS) if (x.unicas) for (let f = 1; f <= NF; f++) {
    const m = v.filter((id) => levaDoId(id) === x && faixaDoId(id) === f)
    if (m.length > 1) e(m.at(-1), 'j', `resposta ${r} repetida na mesma faixa da leva (quadros ${m.join(', ')})`)
  }
  const repetidas = [...onde].filter(([, v]) => v.length > 1).sort((a, b) => b[0].length - a[0].length || a[0].localeCompare(b[0]))
  if (repetidas.length) avisos.push(`${repetidas.length} respostas repetidas entre quadros: ` + repetidas.map(([r, v]) => `${r} (${v.join(', ')})`).join('; '))
  return { erros, avisos, porQuadro, br, gl, pctBR, lotes }
}

function principal() {
  const args = process.argv.slice(2), semPistas = args.includes('--sem-pistas')
  const dir = args.find((a) => a.startsWith('--dir='))?.slice(6) ?? path.join(AQUI, '../src/data/puzzles')
  const quadros = [], leitura = []
  const arqs = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : []
  for (const f of arqs) {
    try {
      const q = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))
      quadros.push(q)
      if (f !== nomeArquivo(q.id)) leitura.push({ id: q.id, regra: 'f', msg: `arquivo ${f} não corresponde ao id ${q.id}` })
    } catch (x) { leitura.push({ id: f, regra: 'f', msg: `JSON inválido: ${x.message}` }) }
  }
  const registro = JSON.parse(fs.readFileSync(path.join(AQUI, 'palavras-validas.json'), 'utf8'))
  const R = validaTudo(quadros, registro, { semPistas })
  R.erros.unshift(...leitura)

  console.log(`Validação de ${quadros.length} quadros${semPistas ? ' (só estrutura, --sem-pistas)' : ''}\n`)
  console.log('  #  Título                        Nível          Grade  Palavras  Pretas  Cruzadas  BR/GL   Status')
  let total = 0
  for (const { q, stats: s } of [...R.porQuadro].sort((a, b) => a.q.id - b.q.id)) {
    const n = R.erros.filter((x) => x.id === q.id).length
    total += s?.palavras ?? 0
    console.log(`${String(q.id).padStart(3)}  ${String(q.titulo).slice(0, 28).padEnd(28)}  ${(FAIXAS[q.faixa]?.nome ?? '?').padEnd(13)}  ${(s?.dim ?? '?').padEnd(5)}  ${String(s?.palavras ?? '?').padStart(8)}  ${(s?.pretas.toFixed(0) ?? '?').padStart(5)}%  ${(s?.cruzadas.toFixed(0) ?? '?').padStart(7)}%  ${`${s?.br ?? 0}/${s?.gl ?? 0}`.padStart(5)}   ${n ? `${n} erro(s)` : 'ok'}`)
  }
  console.log(`\nTotal: ${total} palavras, BR ${R.br} (${R.pctBR.toFixed(1)}%) / GL ${R.gl} (${(100 - R.pctBR).toFixed(1)}%)`)
  for (const x of R.lotes) console.log(`Lote ${x.de} a ${x.ate}: ${x.pct.toFixed(1)}% BR`)
  for (const a of R.avisos) console.log(`\nAviso: ${a}`)
  if (R.erros.length) { console.log('\nErros:'); for (const x of R.erros) console.log(`  [${x.regra}] ${x.id === 'conjunto' ? 'conjunto' : `quadro ${x.id}`}: ${x.msg}`) }
  console.log(`\nResultado: ${R.erros.length} erro(s), ${R.avisos.length} aviso(s)`)
  process.exitCode = R.erros.length ? 1 : 0
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) principal()
