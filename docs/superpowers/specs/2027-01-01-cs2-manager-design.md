# CS2 Manager: design

**Por quê:** jogar de técnico e dono de uma org de CS2 com o cenário real, e ver cada round acontecer no mapa de verdade.

## Aprovado pelo usuário
- Visual da rodada 2: Hoje, Partida ao vivo, Entre rounds, Clube, Jogador, Mapas.
- Jogadores andam na malha real do mapa (opção 1). Posição, visão e tempo de rotação decidem os duelos.
- OVR de 0 a 99 é habilidade. Rating 3.0 é desempenho.
- Ordens só entre rounds e em pausas. O round roda sozinho. (Proposta minha, sem objeção.)

## Metas da primeira versão
- Começar numa org do top 100 ou criar uma do zero. Ter academy.
- Temporada com o calendário de 2027, dois Majors, ranking e rotação do map pool.
- Cada mapa simulado round a round: MR12, prorrogação, economia do CS2, visão tática e semi 3D.
- Jogadores evoluem e caem. Mercado, contratos, caixa, treino.
- Salva sozinho no navegador. Celular primeiro.

## Fora desta versão
Multiplayer, patrocínio negociado, técnico contratável, editor de táticas, demo 3D livre, som.

## Não pode acontecer
Mapa inventado. Dado estimado apresentado como real. Perder o save.

## Dados
| Dado | Fonte |
|---|---|
| Times e elencos | Ranking oficial da Valve, 07/12/2026. Top 10 na ordem da HLTV de 21/12/2026 |
| Função, idade, nota | Estimativa. 188 jogadores à mão, 312 pelo ranking do time. A tela marca |
| Geometria | Navmesh do CS2 (pacote MIT). Cache: contorno do radar, sem altura |
| Armas, prêmios, economia | Arquivos do jogo, build 26879581 |
| Calendário | Anúncios públicos. Cada evento diz se a data é anunciada ou suposta |

O Rating 3.0 da HLTV não tem fórmula pública. O nosso usa os mesmos componentes: kills, dano, sobrevivência, KAST, multi-kills e Round Swing, com ajuste de economia. Média do cenário = 1,00.

## Abordagens
1. **Agentes na malha real (escolhida).** O replay mostra o que decidiu. Mais difícil de calibrar.
2. Grafo de zonas. Simples, mas o movimento vira encenação.
3. Misto. Rápido, mas são dois motores para manter iguais.

## Partes
Nós de um grafo, cada um com contrato em `src/core/types.ts` e validador próprio: `data`, `engine`, `players`, `season`, `club`, `world`, `ui`. Mundo em JSON puro, sorteio com semente.
