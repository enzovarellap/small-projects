import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const RAIZ = fileURLToPath(new URL('..', import.meta.url))
const ler = (...p) => JSON.parse(readFileSync(join(...p), 'utf8'))

/** Roda o export numa cópia, para nunca tocar nos quadros de verdade. */
function exportar(t, mudar) {
  const tmp = mkdtempSync(join(tmpdir(), 'export-'))
  t.after(() => rmSync(tmp, { recursive: true }))
  for (const p of ['scripts', 'src/data/puzzles']) cpSync(join(RAIZ, p), join(tmp, p), { recursive: true })
  const quadros = join(tmp, 'src/data/puzzles')
  const estado = Object.fromEntries(readdirSync(quadros).map((f) => ler(quadros, f)).map(({ id, grade, tema, tematicas }) => [id, { grade, tema, tematicas }]))
  const lexico = Object.fromEntries(Object.entries(ler(tmp, 'scripts/palavras-validas.json')).map(([r, { grafia }]) => [r, [grafia]]))
  mudar?.(estado, lexico)
  writeFileSync(join(tmp, 'lexico.json'), JSON.stringify(lexico))
  writeFileSync(join(tmp, 'estado.json'), JSON.stringify(estado))
  const r = spawnSync(process.execPath, [join(tmp, 'scripts/export-puzzles.mjs'), join(tmp, 'lexico.json'), join(tmp, 'estado.json')], { encoding: 'utf8' })
  return { r, quadros }
}

test('exportar as mesmas grades devolve os mesmos arquivos, com título e pistas preservados', (t) => {
  const { r, quadros } = exportar(t)
  assert.equal(r.status, 0, r.stderr)
  const nomes = readdirSync(join(RAIZ, 'src/data/puzzles'))
  assert.deepEqual(readdirSync(quadros), nomes)
  for (const f of nomes) assert.deepEqual(ler(quadros, f), ler(RAIZ, 'src/data/puzzles', f), f)
})
test('resposta sem origem conhecida para tudo', (t) => {
  const { r } = exportar(t, (estado) => { estado[1].grade = ['#XQZ#', ...estado[1].grade.slice(1)] })
  assert.notEqual(r.status, 0)
  assert.match(r.stderr, /quadro 1: \w+ sem origem conhecida/)
})
