import { mkdirSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { afterAll } from 'vitest';

// Um arquivo por processo do Vitest; `cobertura/juntar.mjs` soma tudo.
afterAll(() => {
  const dados = (globalThis as { __coverage__?: object }).__coverage__;
  if (!dados) return;
  const pasta = new URL('./dados/', import.meta.url);
  mkdirSync(pasta, { recursive: true });
  writeFileSync(new URL(`unidade-${randomUUID()}.json`, pasta), JSON.stringify(dados));
});
