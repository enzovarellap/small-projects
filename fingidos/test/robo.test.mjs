import test from 'node:test';
import assert from 'node:assert/strict';
import { cfgPadrao } from '../src/motor.js';
import { jogarNoite } from '../tools/robo.mjs';

test('3.600 partidas de robô terminam, de 4 a 12 pessoas, sem nó inválido', () => {
  for (let n = 4; n <= 12; n++) for (let i = 0; i < 400; i++) {
    const neutros = Math.min(i % 4, Math.max(0, n - cfgPadrao('noite', n).impostores - 2));
    const s = jogarNoite(n, { neutros, voto: ['aberto', 'secreto', 'revelado'][i % 3], louco: i % 2 ? 'sempre' : 'talvez', noiteCalma: i % 3 !== 0 }, i * 31 + n);
    assert.equal(s.no, 'fim'); assert.ok(s.resultado);
  }
});
