// Espera o site publicado ficar idêntico ao pacote testado, arquivo por arquivo.
// Uso: node scripts/no-ar.mjs --url=https://.../ --pasta=<pacote> [--espera=300]
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

/** O que ainda difere no ar. A consulta muda a cada volta para fugir do cache. */
export async function diferentes(url, pasta) {
  const arquivos = readdirSync(pasta, { recursive: true }).map((f) => join(pasta, f)).filter((f) => statSync(f).isFile());
  if (!arquivos.length) throw new Error(`pacote vazio: ${pasta}`);
  const ruins = [];
  const fila = [...arquivos];
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let f; (f = fila.pop()); ) {
      const nome = relative(pasta, f).split(sep).join('/');
      try {
        const r = await fetch(`${new URL(nome, url)}?conferir=${Date.now()}`, { signal: AbortSignal.timeout(20_000) });
        if (!r.ok || !Buffer.from(await r.arrayBuffer()).equals(readFileSync(f))) ruins.push(nome);
      } catch {
        ruins.push(nome); // rede: vale tentar de novo na próxima volta
      }
    }
  }));
  return ruins.sort();
}

export async function esperar(url, pasta, segundos, pausa = 5000) {
  const fim = Date.now() + segundos * 1000;
  for (;;) {
    const ruins = await diferentes(url, pasta);
    if (!ruins.length || Date.now() + pausa > fim) return ruins;
    await new Promise((r) => setTimeout(r, pausa));
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const op = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
  const ruins = await esperar(op('url'), op('pasta'), Number(op('espera') ?? 300));
  if (ruins.length) console.error(`No ar está diferente do pacote em ${ruins.length} arquivos: ${ruins.slice(0, 10).join(', ')}`);
  else console.log('ok  no ar está o pacote testado, byte a byte');
  process.exit(ruins.length ? 1 : 0);
}
