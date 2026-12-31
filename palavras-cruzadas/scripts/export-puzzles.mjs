// Estado do gerador -> src/data/puzzles/NN.json + scripts/palavras-validas.json.
// Uso: node scripts/export-puzzles.mjs <lexico.json> <estado.json> . So os ids do estado sao reescritos: confira antes que ninguem comecou a jogar esses quadros (o progresso e salvo por hash da grade). Preserva titulo, tema, p e o de respostas que nao mudaram.
// "dicionario" so quando a palavra esta no lexico comum (que build-lexicon.py ja filtrou pelo hunspell pt-BR).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { casaPistas, slotsDe, leTematico } from './generate-puzzles.mjs'
import { numera, normaliza, FAIXAS, faixaDoId, nomeArquivo } from './validate-puzzles.mjs'

const AQUI = path.dirname(fileURLToPath(import.meta.url)), DIR = path.join(AQUI, '../src/data/puzzles')
const [lexP, estP] = process.argv.slice(2)
const lex = JSON.parse(fs.readFileSync(lexP)), est = JSON.parse(fs.readFileSync(estP)), T = leTematico()
const tem = new Map()
for (const t of T.temas) for (const e of t.entradas) tem.set(e.r, { ...e, t: e.t ?? 'expressao' })
for (const e of T.entradas) tem.set(e.r, e)
// quando a grafia mais frequente nao e o sentido que da boa pista
const GRAFIA = { COCAR: ['cocar', 'dicionario'], POE: ['Poe', 'nome'], MARIA: ['Maria', 'nome'], ANGOLA: ['Angola', 'nome'], MANAUS: ['Manaus', 'nome'], ATALANTA: ['Atalanta', 'nome'], SUMATRA: ['Sumatra', 'nome'], HAVANA: ['Havana', 'nome'], SIRIA: ['Síria', 'nome'], IMA: ['ímã', 'dicionario'], TREX: ['T-Rex', 'nome'], ALOHA: ['aloha', 'expressao'], NUNES: ['Nunes', 'nome'], CRATO: ['Crato', 'nome'], BAHIA: ['Bahia', 'nome'], HATER: ['hater', 'expressao'], JEDI: ['jedi', 'expressao'], POST: ['post', 'expressao'], BRAGA: ['Braga', 'nome'], NAVARRA: ['Navarra', 'nome'], LOPES: ['Lopes', 'nome'], MILES: ['Miles', 'nome'], RENATO: ['Renato', 'nome'], VERA: ['Vera', 'nome'], VISA: ['Visa', 'nome'], GOIAS: ['Goiás', 'nome'], CORALINA: ['Coralina', 'nome'], SANTANA: ['Santana', 'nome'], ANGRA: ['Angra', 'nome'], COLOMBO: ['Colombo', 'nome'], GARRINCHA: ['Garrincha', 'nome'], MARAJO: ['Marajó', 'nome'], CARACAS: ['Caracas', 'nome'], GALIA: ['Gália', 'nome'], GALILEIA: ['Galileia', 'nome'], MIRAMAR: ['Miramar', 'nome'], BARBARA: ['Bárbara', 'nome'], BENIM: ['Benim', 'nome'], LEIA: ['Leia', 'nome'], CHINA: ['China', 'nome'], FIALHO: ['Fialho', 'nome'], ATOA: ['à toa', 'expressao'], SARI: ['sári', 'expressao'], DVD: ['DVD', 'sigla'] }
// emprestimos e neologismos correntes que o hunspell pt-BR nao traz
for (const g of 'aloe bug e-mail flop geek hit kiwi K-pop like loft loop mitar ramen sith ska slam temaki tweet urucum Wi-Fi zica ciao crush dorama drone grid karma nude pub reboot tour vixe zoeiro'.split(' ')) GRAFIA[g.toUpperCase().replace(/[^A-Z]/g, '')] = [g, 'expressao']
const DUAS = JSON.parse(fs.readFileSync(path.join(AQUI, 'curadoria/duas-letras.json')))
const muda = new Set(Object.keys(est).map(Number))
const PV = path.join(AQUI, 'palavras-validas.json'), antigo = fs.existsSync(PV) ? JSON.parse(fs.readFileSync(PV)) : {}, reg = {}
for (const id of fs.readdirSync(DIR).map((f) => parseInt(f)).filter((x) => x && !muda.has(x))) { const { h, v } = numera(JSON.parse(fs.readFileSync(path.join(DIR, nomeArquivo(id)))).grade); for (const { r } of [...h, ...v]) reg[r] = antigo[r] }
fs.mkdirSync(DIR, { recursive: true })
for (const id of [...muda].sort((a, b) => a - b)) {
  const arq = path.join(DIR, nomeArquivo(id)), velho = fs.existsSync(arq) ? JSON.parse(fs.readFileSync(arq)) : null
  const antes = new Map(velho ? [...velho.pistas.h, ...velho.pistas.v].map((p) => [p.r, p]) : [])
  const { grade, tema, tematicas } = est[id], faixa = faixaDoId(id), n = numera(grade, true), direta = faixa === 6
  const C = grade[0].length, seta = new Map()
  if (direta) { const g = Uint8Array.from(grade.join(''), (c) => +(c === '#')), s = slotsDe(g, C), k = casaPistas(g, C, s); s.forEach((x, i) => seta.set(`${x.d}:${x.cel[0]}`, k.casas[i])) }
  const monta = (ps, d) => ps.map(({ n, r, l, c }) => {
    if (reg[r]) {} // grafia ja publicada
    else if (r.length === 2) reg[r] = { grafia: DUAS[r][0], tipo: DUAS[r][1] }
    else if (GRAFIA[r]) reg[r] = { grafia: GRAFIA[r][0], tipo: GRAFIA[r][1] }
    else if (lex[r]) reg[r] = { grafia: lex[r][0], tipo: 'dicionario' }
    else if (tem.has(r)) { const e = tem.get(r), g = e.obs.split(':')[0].trim(); reg[r] = e.t === 'comum' && normaliza(g).replace(/[^A-Z]/g, '') === r ? { grafia: g.toLowerCase(), tipo: 'dicionario' } : { grafia: normaliza(g).replace(/[^A-Z]/g, '') === r ? g : r, tipo: ['nome', 'sigla', 'expressao'].includes(e.t) ? e.t : 'nome' } }
    else throw new Error(`quadro ${id}: ${r} sem origem conhecida`)
    return { n, r, p: antes.get(r)?.p ?? '', o: antes.get(r)?.o ?? tem.get(r)?.o ?? DUAS[r]?.[2] ?? 'BR', ...(direta && seta.get(`${d}:${l * C + c}`)) }
  })
  const q = { id, ...(direta && { tipo: 'direta' }), titulo: velho?.titulo ?? tema ?? `Quadro ${id}`, tema: velho?.tema ?? (tema ? T.temas.find((t) => t.titulo === tema)?.tema ?? tema : null), faixa, nivel: FAIXAS[faixa].nivel, grade, tematicas, pistas: { h: monta(n.h, 0), v: monta(n.v, 1) } }
  const L = (ps) => ps.map((p) => '      ' + JSON.stringify(p)).join(',\n')
  const { pistas, ...resto } = q
  fs.writeFileSync(arq, JSON.stringify(resto, null, 2).slice(0, -2) + `,\n  "pistas": {\n    "h": [\n${L(pistas.h)}\n    ],\n    "v": [\n${L(pistas.v)}\n    ]\n  }\n}\n`)
}
const ord = Object.keys(reg).sort()
fs.writeFileSync(PV, JSON.stringify(Object.fromEntries(ord.map((r) => [r, reg[r]])), null, 2) + '\n')
console.log(`${Object.keys(est).length} quadros, ${ord.length} respostas distintas`)
