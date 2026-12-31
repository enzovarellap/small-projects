// Gera as diretas curtas do duelo: node scripts/generate-duelos.mjs <lexico.json> <saida.json> [--total=48] [--tempo=35] [--proc=3] [--dificeis] [--diarias]
// Mesmo motor das superdiretas. Palavra que ja saiu nos quadros da lista ou em outro duelo fica cara: o duelo deve ser novidade para os dois.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { PLANO, assina, leTematico, lexicoPara, normalizaTematico, respostas, trabalha } from './generate-puzzles.mjs'

const AQUI = path.dirname(fileURLToPath(import.meta.url))
// As dificeis sao maiores e evitam tambem as palavras das diretas que ja estao em src/data/duelos.json.
const DIFICEIS = isMainThread ? process.argv.includes('--dificeis') : workerData.dificeis
export const COLUNAS = DIFICEIS ? 9 : 8, LINHAS = DIFICEIS ? 12 : 10
PLANO[111] = { n: COLUNAS, m: LINHAS, direta: 1, pretas: [0.23, 0.28], maxLen: 8 } // o id so escolhe a faixa das superdiretas

if (!isMainThread) parentPort.postMessage(trabalha(workerData.duelo).melhor)
else {
  const args = process.argv.slice(2), opt = (k, d) => Number(args.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d)
  const [lexP, saida] = args.filter((a) => !a.startsWith('--')), total = opt('total', 48)
  const comum = JSON.parse(fs.readFileSync(lexP)), tem = normalizaTematico(leTematico())
  const banidas = new Set(fs.readFileSync(path.join(AQUI, 'curadoria/banidas-grade.txt'), 'utf8').split(/\s+/).filter(Boolean))
  const pz = path.join(AQUI, '../src/data/puzzles'), pub = fs.readdirSync(pz).map((f) => JSON.parse(fs.readFileSync(path.join(pz, f))).grade)
  if (DIFICEIS) pub.push(...JSON.parse(fs.readFileSync(path.join(AQUI, '../src/data/duelos.json'))).slice(0, 30).map((d) => d.grade))
  // A direta do dia evita tambem todas as do duelo e as edicoes ja escritas.
  if (args.includes('--diarias')) for (const f of ['duelos', 'diarias']) { const a = path.join(AQUI, `../src/data/${f}.json`); if (fs.existsSync(a)) pub.push(...JSON.parse(fs.readFileSync(a)).map((d) => d.grade)) }
  const est = fs.existsSync(saida) ? JSON.parse(fs.readFileSync(saida)) : []
  const faz = async () => {
    const usadas = new Map(), mesma = new Set(), evita = new Set()
    for (const g of pub) { evita.add(assina(g)); for (const w of respostas(g)) usadas.set(w, (usadas.get(w) || 0) + 1) }
    for (const { grade } of est) { evita.add(assina(grade)); for (const w of respostas(grade)) { usadas.set(w, (usadas.get(w) || 0) + 1); mesma.add(w) } }
    const lex = lexicoPara(111, comum, tem, banidas, usadas, mesma), seed = Date.now() % 1e9 + Math.floor(Math.random() * 1e6)
    const m = await new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { dificeis: DIFICEIS, duelo: { id: 111, lex, evita, grupos: null, seed, tempo: opt('tempo', 35), calor: 0 } } }); w.on('message', ok); w.on('error', no) })
    if (!m || est.length >= total) return
    const rep = respostas(m.grade).filter((r) => r.length > 3 && usadas.has(r))
    est.push({ grade: m.grade, c: m.c }); fs.writeFileSync(saida, JSON.stringify(est))
    console.log(est.length, m.c.toFixed(1), 'repetidas:', rep.join(' ') || '-')
  }
  await Promise.all(Array.from({ length: opt('proc', 3) }, async () => { while (est.length < total) await faz() }))
}
