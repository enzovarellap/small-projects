// node --test scripts/validate-puzzles.test.mjs : corrompe os quadros reais e prova que cada regra dispara.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { validaTudo, numera, faixaDoId, modeloDoId, nomeArquivo, TOTAL, POR_FAIXA } from './validate-puzzles.mjs'

const AQUI = path.dirname(fileURLToPath(import.meta.url)), DIR = path.join(AQUI, '../src/data/puzzles')
const REG = JSON.parse(fs.readFileSync(path.join(AQUI, 'palavras-validas.json'), 'utf8'))
const REAIS = fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'))).sort((a, b) => a.id - b.id)

// Base valida independente do editorial: pistas unicas e origem alternada
function base() {
  const qs = structuredClone(REAIS)
  let k = 0
  for (const q of qs) {
    if (q.faixa === 4 || q.faixa === 5) q.tema ||= 'tema de teste'
    for (const d of ['h', 'v']) for (const p of q.pistas[d]) { p.p = `frase numero ${++k}`; p.o = k % 2 ? 'BR' : 'GL' }
  }
  return qs
}
const roda = (qs, reg = REG) => validaTudo(qs, reg)
function falha(regra, estraga, texto) {
  const qs = base(), reg = structuredClone(REG)
  const r = roda(estraga(qs, reg) ?? qs, reg)
  assert.ok(r.erros.some((e) => e.regra === regra && (!texto || texto.test(e.msg))), `regra ${regra} não disparou: ${JSON.stringify(r.erros.slice(0, 5))}`)
}
const troca = (q, l, c, x) => { q.grade[l] = q.grade[l].slice(0, c) + x + q.grade[l].slice(c + 1) }
const renumera = (q) => { const n = numera(q.grade); for (const d of ['h', 'v']) q.pistas[d] = n[d].map((p, i) => ({ ...p, p: `renumerada ${d} ${i}`, o: i % 2 ? 'BR' : 'GL' })) }

test('conjunto íntegro passa sem erros', () => assert.deepEqual(roda(base()).erros, []))
test('numeração NYT em grade conhecida', () => assert.deepEqual(numera(['#AB', 'CDE', 'FG#']), { h: [{ n: 1, r: 'AB' }, { n: 3, r: 'CDE' }, { n: 4, r: 'FG' }], v: [{ n: 1, r: 'ADG' }, { n: 2, r: 'BE' }, { n: 3, r: 'CF' }] }))

test('a: larguras diferentes', () => falha('a', (q) => { q[0].grade[1] = q[0].grade[1].slice(1) }, /larguras/))
test('a: dimensão fora da faixa', () => falha('a', (q) => { q[0].grade = q[10].grade }, /dimensao/))
test('b: ilhas desconexas', () => falha('b', (q) => { const n = q[10].grade.length; q[10].grade[4] = '#'.repeat(n) }, /componente/))
test('c: célula órfã', () => falha('c', (q) => { q[10].grade = q[10].grade.map((l, i) => (i === 0 ? 'A#' + l.slice(2) : i === 1 ? '#' + l.slice(1) : l)) }, /órfã/))
test('c: pista faltando', () => falha('c', (q) => { q[2].pistas.h.pop() }, /sem pista/))
test('c: pista sobrando', () => falha('c', (q) => { q[2].pistas.v.push({ n: 99, r: 'SOL', p: 'extra', o: 'BR' }) }, /sobrando/))
test('c: pista vazia', () => falha('c', (q) => { q[2].pistas.h[0].p = '  ' }, /vazia/))
test('c: resposta fora do registro', () => falha('c', (q, reg) => { delete reg[q[0].pistas.h[0].r] }, /palavras-validas/))
test('c: registro com grafia trocada', () => falha('c', (q, reg) => { reg[q[0].pistas.h[0].r].grafia = 'xyz' }, /inconsistente/))
test('c: cruzamento abaixo do mínimo', () => falha('c', (q) => { q[0].grade = ['CASAS', '#A###', 'CASAS', '#A###', 'CASAS'] }, /cruzadas/))
test('d: numeração errada', () => falha('d', (q) => { q[3].pistas.v.at(-1).n += 1 }))
test('d: lista fora de ordem', () => falha('d', (q) => { q[3].pistas.h.reverse() }, /ordem/))
test('e: letra da matriz diverge', () => falha('e', (q) => { const l = q[5].grade[3], c = l.search(/[A-Z]/); troca(q[5], 3, c, l[c] === 'Q' ? 'Z' : 'Q') }, /não bate/))
test('e: caractere inválido', () => falha('e', (q) => { const c = q[5].grade[3].search(/[A-Z]/); troca(q[5], 3, c, 'Ã') }, /fora de/))
test('e: resposta duplicada no quadro', () => falha('e', (q) => { q[0].grade = ['CASAS', 'A#A#A', 'SASAS', 'A#A#A', 'SASAS']; renumera(q[0]) }, /repetida/))
test('f: quadro a menos', () => falha('f', (q) => q.slice(1), new RegExp(`exatamente ${TOTAL}`)))
test('f: id duplicado', () => falha('f', (q) => { q[1].id = 1 }, /id 1 aparece 2/))
test('f: faixa desbalanceada', () => falha('f', (q) => { q[4].faixa = 2; q[4].nivel = 'medio' }, new RegExp(`faixa 1 tem ${POR_FAIXA - 1}`)))
test('f: nível incoerente', () => falha('f', (q) => { q[4].nivel = 'dificil' }, /nível/))
test('g: temática ausente da grade', () => falha('g', (q) => { q[15].tematicas[0] = 'PALAVRAAUSENTE' }, /não está na grade/))
test('g: menos de 2 temáticas', () => falha('g', (q) => { q[15].tematicas.length = 1 }, /2 a 4/))
test('g: sem tema', () => falha('g', (q) => { q[19].tema = null }, /exige tema/))
test('g: mestre sem tema', () => falha('g', (q) => { q[22].tema = '' }, /faixa 5 exige tema/))
test('a: superdireta com dimensão de outro id', () => falha('a', (q) => { q[26].grade.pop() }, /superdireta 27/))
test('k: faixa 6 sem tipo direta', () => falha('k', (q) => { delete q[25].tipo }, /exige tipo/))
test('k: tipo direta fora da faixa 6', () => falha('k', (q) => { q[0].tipo = 'direta' }, /só é permitido/))
test('k: c/s em cruzada comum', () => falha('k', (q) => { q[0].pistas.h[0].s = 'd' }, /só existem/))
test('k: seta da direção errada', () => falha('k', (q) => { q[25].pistas.h[0].s = 'b' }, /inválida para/))
test('k: c ausente', () => falha('k', (q) => { delete q[25].pistas.v[0].c }, /deve ser/))
test('k: c aponta para letra', () => falha('k', (q) => { const g = q[25].grade, l = g.findIndex((x) => /[A-Z]/.test(x)); q[25].pistas.v[0].c = [l, g[l].search(/[A-Z]/)] }, /não é casa de pista/))
test('k: seta não combina com a casa', () => falha('k', (q) => { const p = q[25].pistas.h.find((x) => x.s === 'd'); p.s = 'bd' }, /não combina/))
test('k: casa sem pista ou com 3', () => {
  const vazia = (q) => { const p = q[29].pistas; for (const d of ['h', 'v']) p[d] = p[d].filter((x) => x.c.join() !== '0,0') }
  falha('k', vazia, /com 0 pistas/)
  falha('k', (q) => { const p = q[29].pistas, a = p.h[0]; for (const x of p.v.slice(0, 3)) x.c = [...a.c] }, /com [3-9] pistas/)
})
test('k: pista de direta longa demais', () => falha('k', (q) => { q[25].pistas.h[0].p = 'a bc '.repeat(9) }, /teto 42/))
test('k: palavra comprida na pista de direta', () => falha('k', (q) => { q[25].pistas.h[0].p = 'otorrinolaringologista' }, /mais de 14 letras/))
test('faixa por id em cada leva', () => assert.deepEqual([1, 5, 6, 30, 31, 35, 36, 41, 46, 51, 56, 60, 61, 70, 71, 80, 81, 91, 101, 110, 111, 120].map(faixaDoId), [1, 1, 2, 6, 1, 1, 2, 3, 4, 5, 6, 6, 1, 1, 2, 2, 3, 4, 5, 5, 6, 6]))
test('modelo de dimensões por id', () => assert.deepEqual([1, 30, 31, 60, 61, 62, 63, 70, 71, 111, 113, 120].map(modeloDoId), [1, 30, 1, 30, 1, 1, 2, 5, 6, 26, 27, 30]))
test('i: desequilíbrio só no lote 61 a 120', () => falha('i', (q) => { for (const x of q) for (const d of ['h', 'v']) x.pistas[d].forEach((p, i) => { p.o = x.id > 60 ? (i % 3 ? 'BR' : 'GL') : i % 3 ? 'GL' : 'BR' }) }, /lote 61/))
test('j: resposta de 4+ letras repetida na mesma faixa da leva 3', () => falha('j', (q) => { q[72].grade = [...q[71].grade]; q[72].pistas = structuredClone(q[71].pistas) }, /mesma faixa da leva/))
test('a: superdireta da terceira leva com dimensão de outra', () => falha('a', (q) => { q[112].grade.pop() }, /superdireta 113/))
test('f: id da segunda leva em faixa errada', () => falha('f', (q) => { q[30].id = 36; q[35].id = 31 }, /não pertence à faixa/))
test('a: superdireta da segunda leva com dimensão de outra', () => falha('a', (q) => { q[59].grade.pop() }, /superdireta 60/))
test('i: desequilíbrio só no lote 31 a 60', () => falha('i', (q) => { for (const x of q) for (const d of ['h', 'v']) x.pistas[d].forEach((p, i) => { p.o = x.id > 30 && x.id < 61 ? (i % 3 ? 'BR' : 'GL') : i % 3 ? 'GL' : 'BR' }) }, /lote 31/))
test('i: desequilíbrio só no lote 21 a 30', () => falha('i', (q) => { for (const x of q) for (const d of ['h', 'v']) x.pistas[d].forEach((p, i) => { p.o = x.id > 20 && x.id < 31 ? (i % 3 ? 'BR' : 'GL') : i % 3 ? 'GL' : 'BR' }) }, /lote 21/))
test('h: pista entrega a resposta', () => falha('h', (q) => { const p = q[7].pistas.h[0]; p.p = `Olha só: ${p.r.toLowerCase()}!` }, /própria resposta/))
test('h: pistas idênticas', () => falha('h', (q) => { q[8].pistas.h[0].p = q[1].pistas.v[0].p }, /idêntica/))
test('i: desequilíbrio BR/GL', () => falha('i', (q) => { for (const x of q) for (const d of ['h', 'v']) for (const p of x.pistas[d]) p.o = 'BR' }, /equilíbrio/))
test('i: origem inválida', () => falha('i', (q) => { q[0].pistas.h[0].o = 'XX' }, /origem/))
test('j: repetição entre quadros é aviso, não erro', () => {
  const qs = base(); qs[1].grade = [...qs[0].grade]; qs[1].pistas = structuredClone(qs[0].pistas)
  const r = roda(qs); assert.match(r.avisos.join(), /repetidas entre quadros/); assert.ok(!r.erros.some((e) => /repetidas entre/.test(e.msg)))
})

test('CLI: exit 0 no conjunto íntegro e 1 no corrompido', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pcruz-')), grava = (qs) => qs.forEach((q) => fs.writeFileSync(path.join(dir, nomeArquivo(q.id)), JSON.stringify(q)))
  const cli = () => spawnSync(process.execPath, [path.join(AQUI, 'validate-puzzles.mjs'), `--dir=${dir}`], { encoding: 'utf8' })
  try {
    const qs = base(); grava(qs)
    assert.equal(cli().status, 0)
    qs[0].pistas.h[0].r = 'ERRADA'; grava(qs)
    const r = cli(); assert.equal(r.status, 1); assert.match(r.stdout, /não bate/)
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})
