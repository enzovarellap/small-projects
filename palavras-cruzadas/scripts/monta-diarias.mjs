// Junta grades e pistas nas diretas do dia: node scripts/monta-diarias.mjs <grades.json> <pistas.txt> [--do-zero]
// grades.json sai de generate-duelos.mjs --diarias. Em pistas.txt, cada edicao comeca com "@<posicao em grades.json, a partir de 1> palavra, palavra" (as do banco, com acento)
// e segue com uma linha por resposta: RESPOSTA|pista|BR ou GL. A ordem do texto vira a ordem das edicoes, sempre depois das que ja existem.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { casaPistas, slotsDe } from './generate-puzzles.mjs'
import { TETO_PALAVRA, TETO_PISTA, normaliza, numera } from './validate-puzzles.mjs'

const DADOS = path.join(path.dirname(fileURLToPath(import.meta.url)), '../src/data')
const ler = (f, d) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : d)
const [gradesP, pistasP] = process.argv.slice(2), zero = process.argv.includes('--do-zero')
const SAI = path.join(DADOS, 'diarias.json'), BANCO = path.join(DADOS, 'banco-diarias.json')
const grades = ler(gradesP), diarias = zero ? [] : ler(SAI, []), banco = zero ? {} : ler(BANCO, {}), erros = []
const so = (s) => normaliza(s).replace(/[^A-Z]/g, '')

// Pista igual a uma ja publicada em qualquer lugar nao vale.
const vistas = new Map(), ver = (q, onde) => { for (const p of [...q.pistas.h, ...q.pistas.v]) vistas.set(so(p.p), onde) }
for (const f of fs.readdirSync(path.join(DADOS, 'puzzles'))) ver(ler(path.join(DADOS, 'puzzles', f)), f)
ler(path.join(DADOS, 'duelos.json')).forEach((q, i) => ver(q, `duelo ${i + 1}`))
diarias.forEach((q, i) => ver(q, `diaria ${i + 1}`))

for (const bloco of fs.readFileSync(pistasP, 'utf8').split(/^@/m).slice(1)) {
  const [cabeca, ...linhas] = bloco.split('\n').filter((l) => l.trim()), [, pos, dificeis] = /^(\d+)\s*(.*)$/.exec(cabeca)
  const { grade } = grades[pos - 1], n = 2001 + diarias.length, e = (m) => erros.push(`${n} (grade ${pos}): ${m}`), pistas = new Map()
  for (const l of linhas) {
    const [r, p, o] = l.split('|').map((x) => x.trim())
    if (pistas.has(r)) e(`${r} repetida`)
    if (o !== 'BR' && o !== 'GL') e(`${r}: origem ${o}`)
    if (!p || [...p].length > TETO_PISTA) e(`${r}: pista com ${[...(p ?? '')].length} caracteres: ${p}`)
    if ((p ?? '').split(/[^\p{L}\p{N}]+/u).some((w) => [...w].length > TETO_PALAVRA)) e(`${r}: palavra longa demais: ${p}`)
    if (normaliza(p ?? '').split(/[^A-Z]+/).some((w) => w === r || (r.length > 4 && w.startsWith(r.slice(0, -1))))) e(`${r}: a pista entrega a resposta: ${p}`)
    if (vistas.has(so(p ?? ''))) e(`${r}: pista igual em ${vistas.get(so(p))}: ${p}`)
    vistas.set(so(p ?? ''), n)
    pistas.set(r, { p, o })
  }
  const C = grade[0].length, g = Uint8Array.from(grade.join(''), (c) => +(c === '#')), s = slotsDe(g, C), k = casaPistas(g, C, s)
  const casa = new Map(s.map((x, i) => [`${x.d}:${x.cel[0]}`, k.casas[i]])), num = numera(grade, true)
  const monta = (ps, d) => ps.map(({ n, r, l, c }) => {
    if (!pistas.has(r)) e(`falta ${r}`)
    return { n, r, ...pistas.get(r), ...casa.get(`${d}:${l * C + c}`) }
  })
  const q = { grade, pistas: { h: monta(num.h, 0), v: monta(num.v, 1) } }, respostas = new Set([...num.h, ...num.v].map((x) => x.r))
  for (const r of pistas.keys()) if (!respostas.has(r)) e(`sobra ${r}`)
  const lista = dificeis.split(',').map((x) => x.trim()).filter(Boolean).sort((a, b) => so(a).length - so(b).length || so(a).localeCompare(so(b)))
  for (const p of lista) if (!respostas.has(so(p))) e(`banco: ${p} nao esta na grade`)
  if (lista.length < 2 || lista.length > 9) e(`banco com ${lista.length} palavras`)
  diarias.push(q)
  banco[n] = lista
}
if (erros.length) { console.log(erros.join('\n')); process.exit(1) }
const L = JSON.stringify, P = (ps) => ps.map(L).join(',\n')
fs.writeFileSync(SAI, `[\n${diarias.map((q) => `{"grade":${L(q.grade)},"pistas":{\n"h":[\n${P(q.pistas.h)}],\n"v":[\n${P(q.pistas.v)}]}}`).join(',\n')}\n]\n`)
fs.writeFileSync(BANCO, `{\n${Object.entries(banco).map(([id, x]) => `"${id}": ${L(x)}`).join(',\n')}\n}\n`)
const todas = diarias.flatMap((q) => [...q.pistas.h, ...q.pistas.v])
console.log(`${diarias.length} diretas do dia, ${todas.length} pistas, ${Math.round((100 * todas.filter((p) => p.o === 'BR').length) / todas.length)}% BR`)
