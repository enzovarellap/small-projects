# small-projects

| Pasta | O que é | Site |
|---|---|---|
| `palavras-cruzadas/` | Entrelinhas: palavras cruzadas e diretas, com duelo por link | https://enzovarellap.github.io/small-projects/palavras-cruzadas/ |
| `dynasty/` | Saturday Dynasty: simulador de programa de college football (138 times FBS, recrutamento, portal, temporada, playoff, 30 anos) | https://enzovarellap.github.io/small-projects/dynasty/ |
| `cs2-manager/` | CS2 Manager: comande um time de Counter-Strike 2 (top 100 real, mapas reais, rounds ao vivo, olheiro, árvore de técnico) | https://enzovarellap.github.io/small-projects/cs2-manager/ |

Todo push na `main` testa, publica e confere no ar pelo `.github/workflows/pages.yml`; se o teste no ar falhar, volta sozinho para a última versão boa. Página nova: um build a mais na montagem do site, em `portao.yml`, e um link em `site/index.html`.

Para ligar a publicação uma vez: repositório público (Pages grátis exige) e Settings > Pages > Source: GitHub Actions. Para ninguém juntar código sem testar: Settings > Rules, exigir o check "Portão" na `main`.
