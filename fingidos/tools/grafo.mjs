// Desenha os grafos a partir do código, para a documentação nunca mentir. Uso: node tools/grafo.mjs > docs/grafo-do-jogo.md
import { GRAFOS } from '../src/grafo.js';
const forma = { cobertura: ['[[', ']]'], privado: ['(', ')'], publico: ['[', ']'], sistema: ['{', '}'] };
let o = '# Grafo do jogo\n\nGerado por `npm run grafo` a partir de `src/grafo.js`. Não edite à mão.\n\nCobertura = tela segura para passar o celular. Privado = uma pessoa. Público = a mesa. Sistema = decide sozinho.\n';
for (const [nome, g] of Object.entries(GRAFOS)) {
  o += `\n## ${nome === 'palavra' ? 'Palavra e Desenho' : 'Noite'}\n\n\`\`\`mermaid\nflowchart TD\n`;
  for (const [id, n] of Object.entries(g.nos)) { const [a, b] = forma[n.tipo]; o += `  ${id}${a}"${id}<br/>${n.faz}"${b}:::${n.tipo}\n`; }
  for (const a of g.arestas) o += `  ${a.de} -->|"${a.evento === 'AUTO' ? (a.se ? 'se ' + a.se : 'senão') : a.evento}"| ${a.para}\n`;
  o += '  classDef cobertura fill:#f5c842,color:#17151c\n  classDef privado fill:#e8776f,color:#17151c\n  classDef publico fill:#7db7e8,color:#17151c\n  classDef sistema fill:#a9b9c9,color:#17151c\n```\n\n| De | Evento | Guarda | Valida | Efeito | Para |\n|--|--|--|--|--|--|\n';
  for (const a of g.arestas) o += `| ${a.de} | ${a.evento} | ${a.se || ''} | ${a.valida || ''} | ${a.faz || ''} | ${a.para} |\n`;
}
process.stdout.write(o);
