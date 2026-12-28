# Processo em grafo

O trabalho como nós, arestas, estado e portões. A definição de "graph engineering" vem de [um guia de 2026](https://www.aibuilderclub.com/blog/graph-engineering-guide-2026), que avisa: a maioria das tarefas não precisa disso. Contratos e pontos humanos são adição minha.

O jogo em si também é um grafo: [grafo-do-jogo.md](grafo-do-jogo.md), gerado do código.

```mermaid
flowchart TD
  P[1 Pesquisa]:::ok --> H1{{Você valida escopo}}:::humano
  H1 --> R[2 Regras]:::ok
  H1 --> V[3 Direção visual]:::ok
  R --> G[4 Grafo do jogo]:::ok
  G --> M[5 Motor]:::ok
  M --> S[6 Simulação]:::ok
  S -->|fora de 40 a 65%| R
  M --> T[7 Telas]:::ok
  V --> T
  T --> Q[8 Segredo e toque]:::ok
  Q -->|falhou| T
  S -->|passou| J
  Q -->|passou| J[9 Partida com gente]:::agora
  J --> H2{{Você decide o que muda}}:::humano
  H2 -->|regra| R
  H2 -->|tela| T
  H2 -->|bom| L[10 Publicar]:::depois
  classDef ok fill:#7fc08a,color:#17151c
  classDef agora fill:#f5c842,color:#17151c
  classDef depois fill:#a9b9c9,color:#17151c
  classDef humano fill:#f28ba8,color:#17151c
```

Verde feito, amarelo é o próximo, rosa depende de você.

| Nó | Entra | Sai | Portão para seguir | Quem ajuda |
|--|--|--|--|--|
| 1 Pesquisa | Ideia | `docs/pesquisa.md` | Todo fato com fonte ou marcado como decisão | `deep-research` |
| 2 Regras | Pesquisa | `src/dados.js` | Cada papel cabe em 2 frases | agent `balanceador` |
| 3 Visual | Pesquisa | `src/arte.js`, `src/estilo.css` | Contraste de 4,5:1 | `design:design-critique` |
| 4 Grafo | Regras | `src/grafo.js` | Sem beco, sem segredo exposto | agent `guarda-segredo` |
| 5 Motor | Grafo | `src/motor.js`, `src/noite.js` | `npm test` | `superpowers:test-driven-development` |
| 6 Simulação | Motor | Tabela da pesquisa | Inocentes de 40% a 65% com lucidez 2x | agent `balanceador` |
| 7 Telas | Grafo, visual | `src/tela.js` | Uma tela por nó | `design:ux-copy` |
| 8 Segredo e toque | Telas | Prints | `npm run e2e` | agents `guarda-segredo` e `revisor-de-mesa` |
| 9 Partida | Tudo verde | Anotações | Uma partida do começo ao fim com 5 pessoas | roteiro abaixo |
| 10 Publicar | Seu sim | Link público | Seu sim | `engineering:deploy-checklist` |

**Estado:** o repositório. Só o nó dono escreve no próprio arquivo.
**Limite:** 3 voltas por laço. Na quarta, pare e pergunte.
**Falha:** um nó refeito não apaga a saída dos outros.

## Roteiro da partida com gente

Modo Noite, 5 pessoas, composição sugerida. Não explique nada além do que está na tela. Anote só isto:

1. Em que tela alguém perguntou "e agora?"
2. Quanto durou a primeira noite, do primeiro nome até "Amanheceu".
3. O Louco se descobriu antes do fim? Em que dia?
4. Pediram outra partida?

## Skills e agents

**Feitos sob medida, em `.claude/`:** skill `fingidos-sop` (qual nó rodar) e agents `guarda-segredo`, `balanceador` e `revisor-de-mesa`.

**Externos, nenhum instalado.** Vieram das páginas dos repositórios; não li o conteúdo das skills. Leia antes de instalar.

| Ordem | O quê | Por quê | Problema |
|--|--|--|--|
| **1, a escolha** | [`web-game-playtest`](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) (Apache-2.0) | Joga no navegador com toque e tira prints | O `npm run e2e` já cobre boa parte |
| 2 | [`implementing-gameplay-invariants`](https://github.com/abagames/agentic-gamedev-skills) (MIT) | Transforma promessa de design em teste | Repositório pequeno, 64 estrelas |
| 3 | [`playtest-report` e `balance-check`](https://github.com/Donchitos/Claude-Code-Game-Studios) (MIT) | Modelo de relatório de partida | Copie só as duas. O pacote traz 49 agents e 18 scripts de hook |

No catálogo de plugins do Claude, `frontend-design` (Anthropic) e `Board Game Design` (Pagespool) também servem.
