---
name: fingidos-sop
description: Procedimento para mudar o jogo Fingidos (pasta fingidos/). Use quando o pedido for papel novo, regra, equilíbrio, tela, palavra, modo ou publicação do jogo.
---

# SOP do Fingidos

Leia `fingidos/docs/processo.md` e ache o nó que o pedido toca. Rode só o nó e os que vêm depois dele.

| Pedido | Comece em | Depois rode |
|--|--|--|
| Papel ou regra nova | `src/dados.js`, `src/noite.js` | teste do papel, `npm test`, `npm run simular` |
| Ordem de tela ou tela nova | `src/grafo.js`, depois `src/tela.js` | `npm test`, `npm run -s grafo > docs/grafo-do-jogo.md`, `npm run e2e` |
| Visual ou texto | `src/estilo.css`, `src/tela.js` | `npm run e2e <pasta>` e olhe os prints |
| Palavras | `src/dados.js` | `npm test` |
| Publicar | `npm run build` | pergunte antes de tornar público |

## Regras fixas

1. Escreva o teste do papel antes da regra. Mudou a regra? Atualize a ficha em `src/guia.js`. Bilhete novo? Crie a cena em `src/cenas.js`.
2. Mudou de tela? Tem que existir uma aresta em `src/grafo.js`. A interface nunca altera `jogo` por fora de `enviar`.
3. Tela privada: vem de uma cobertura, tem `COBRIR`, não usa cor de time.
4. O Louco nunca pode ser avisado antes do fim. Isso vale para a tela dele e para o que a mesa lê.
5. Inocentes entre 40% e 65% com lucidez 2x. Fora disso, ajuste `MESAS` ou o papel.
6. No máximo 3 tentativas por portão. Depois, pare e mostre o que falhou.

Revisão: mudança em segredo, chame `guarda-segredo`. Mudança de regra, `balanceador`. Mudança de tela, `revisor-de-mesa`.
