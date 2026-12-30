# Fingidos

Jogo de dedução social para um celular só, inspirado no Feign. Três modos: Noite (4 a 12 pessoas), Palavra e Desenho (3 a 12).

**Próximo passo:** jogar uma partida de 5 pessoas no modo Noite e responder as [4 perguntas do roteiro](docs/processo.md#roteiro-da-partida-com-gente).

## Rodar

Precisa só do Node 22. Sem dependências.

```bash
npm run build    # gera dist/
npm test         # regras e grafo
npm run e2e      # joga pela interface (precisa do Playwright)
npm run simular  # equilíbrio por tamanho de mesa
npm run -s grafo > docs/grafo-do-jogo.md
```

`dist/` é o app pronto, instalável e offline. Para funcionar offline, sirva por HTTPS.

## Mapa

| Quero mudar | Arquivo |
|--|--|
| Texto, papéis, palavras, tamanho dos times | `src/dados.js` |
| Ordem das telas | `src/grafo.js` |
| O que acontece à noite | `src/noite.js` |
| Voto, vitória, pontos | `src/motor.js` |
| Temas (cor, letra, vocabulário) | `src/temas.js`, capas em `src/arte.js` |
| Como jogar e fichas das funções | `src/guia.js` |
| Cenas animadas dos bilhetes | `src/cenas.js` |
| Telas | `src/tela.js`, `src/estilo.css`, `src/arte.js` |

Docs: [pesquisa](docs/pesquisa.md), [processo](docs/processo.md), [grafo do jogo](docs/grafo-do-jogo.md).

Fontes Alfa Slab One e Atkinson Hyperlegible, e as dos temas, com licenças em `assets/LICENCAS-FONTES.txt`. Arte própria. Sem vínculo com o Feign.
