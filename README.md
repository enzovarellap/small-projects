# small-projects

| Pasta | O que é | Site |
|---|---|---|
| `palavras-cruzadas/` | Entrelinhas: palavras cruzadas e diretas, com duelo por link | https://enzovarellap.github.io/small-projects/palavras-cruzadas/ |
| `dynasty/` | Saturday Dynasty: simulador de programa de college football (138 times FBS, recrutamento, portal, temporada, playoff, 30 anos) | https://enzovarellap.github.io/small-projects/dynasty/ |

Todo push na `main` testa, publica e confere no ar pelo `.github/workflows/pages.yml`; se o teste no ar falhar, volta sozinho para a última versão boa. Página nova: um build a mais na montagem do site, em `portao.yml`, e um link em `site/index.html`.

Para ligar a publicação uma vez: repositório público (Pages grátis exige) e Settings > Pages > Source: GitHub Actions. Para ninguém juntar código sem testar: Settings > Rules, exigir o check "Portão" na `main`.
