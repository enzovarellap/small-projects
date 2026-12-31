// Lista as casas em que outra letra tambem forma palavra, para ler as pistas uma a uma: node scripts/casas-soltas.mjs <lexico.json> [arquivo=src/data/diarias.json]
// SOLTA: nenhuma palavra cruza a casa. DUPLA: a troca vale nas duas direcoes ao mesmo tempo.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { leTematico, normalizaTematico } from './generate-puzzles.mjs'
import { numera } from './validate-puzzles.mjs'

const AQUI = path.dirname(fileURLToPath(import.meta.url))
const [lexP, arq = path.join(AQUI, '../src/data/diarias.json')] = process.argv.slice(2)
const tem = normalizaTematico(leTematico()), curtas = ['curtas-a.txt', 'curtas-b.txt', 'funcionais.txt'].flatMap((f) => fs.readFileSync(path.join(AQUI, 'curadoria', f), 'utf8').toUpperCase().split(/[^A-Z]+/))
const vale = new Set([...Object.keys(JSON.parse(fs.readFileSync(lexP))), ...Object.keys(JSON.parse(fs.readFileSync(path.join(AQUI, 'palavras-validas.json')))), ...Object.keys(JSON.parse(fs.readFileSync(path.join(AQUI, 'curadoria/duas-letras.json')))), ...tem.map((x) => x.r), ...curtas])
JSON.parse(fs.readFileSync(arq)).forEach(({ grade, pistas }, i) => {
  const casas = new Map(), n = numera(grade, true)
  for (const d of ['h', 'v']) for (const w of n[d]) for (let k = 0; k < w.r.length; k++) {
    const c = d === 'h' ? `${w.l},${w.c + k}` : `${w.l + k},${w.c}`
    casas.set(c, [...(casas.get(c) ?? []), { r: w.r, k, p: pistas[d].find((x) => x.n === w.n).p }])
  }
  for (const ws of casas.values()) {
    const trocas = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].filter((l) => l !== ws[0].r[ws[0].k]).map((l) => ws.map(({ r, k }) => r.slice(0, k) + l + r.slice(k + 1))).filter((t) => t.every((x) => vale.has(x)))
    if (trocas.length) console.log(`${i + 1} ${ws.length > 1 ? 'DUPLA' : 'SOLTA'} ${ws.map((w) => `${w.r} (${w.p})`).join(' x ')}: ${trocas.map((t) => t.join('+')).join(' ')}`)
  }
})
