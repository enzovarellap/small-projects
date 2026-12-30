# Pesquisa

Data: 28/12/2026. Cada achado diz de onde veio e o que mudou no jogo.

## O que decide o projeto

1. **O Louco é a brecha.** Nas 4 fichas de apps de um celular só que consegui ler, nenhuma lista um papel que recebe informação falsa sem saber. O Ploy tem Fool, Joker, Spy e Medium sem descrição, então não dá para descartar.
2. **Passar o celular à noite já é aceito.** Nightfall, Werewolf Village e Ploy fazem isso. O Nightfall dá turno de fachada a quem não tem papel, para ninguém ser descoberto pela vez.
3. **Cobrar cedo irrita.** As queixas que apareceram no BAM! e no Ploy são sobre pagar.

## Feign, a referência

Fontes: [guia na Steam](https://steamcommunity.com/sharedfiles/filedetails/?id=2640380608) (2021, atualizado em 2024) e [página da loja](https://store.steampowered.com/app/1436990/Feign/). As wikis bloquearam a leitura. O guia pode estar atrás da versão 1.0, de 22/11/2025.

| Regra no Feign | Aqui |
|--|--|
| Até 12 pessoas, 3 times | 4 a 12 pessoas, 3 times |
| 17 papéis no guia | 16 papéis e o Louco |
| Louco acha que tem um papel Inocente. A ação não faz nada e ele só descobre no fim | Igual. **Decisão minha:** o bilhete dele é sorteado às cegas e pode até acertar |
| Vários papéis Inocentes também existem como Impostor | 7 papéis com variante |
| Impostores conversam em segredo à noite | Impossível num celular só. O cartão mostra os parceiros e em quem já marcaram |
| Modo Desenho com categoria e palavra secreta | Um traço por vez, na mesma tela |

As fontes não dizem: quantos Impostores por mesa, regra de empate e o que o Louco vê em cada papel. Isso é design meu.

## Concorrentes de um celular só

| App | Pessoas | Preço | Nota |
|--|--|--|--|
| [Nightfall](https://apps.apple.com/us/app/nightfall-werewolf-mafia/id6800840040) | 4 a 18 | Grátis | Sem nota suficiente |
| [Werewolf Village](https://apps.apple.com/gh/app/werewolf-village-mafia-game/id6797273234) | 3 a 12, grátis até 5 | US$ 11,99 ou US$ 4,99 por semana | Sem nota suficiente |
| [Ploy](https://play.google.com/store/apps/details?id=com.yannashuach.werewolf&hl=en_US) | 4 ou mais | Grátis com anúncio | 4,5 (33 avaliações), 5 mil+ downloads |
| [BAM!](https://apps.apple.com/br/app/jogo-do-impostor-bam/id6751252728) | 3 a 20 | Grátis, itens de R$ 11,90 a R$ 99,90 | 4,8 (830 avaliações), 17º entre os grátis |

As páginas do Mobile Werewolf e do Imposter Game vieram vazias. Não achei downloads só do Brasil.

## Equilíbrio

- [Braverman, Etesami e Mossel, 2008](https://arxiv.org/abs/math/0609534): sem detetive, o jogo é justo com cerca de raiz de R mafiosos em R pessoas. Com um detetive, a máfia justa cresce em proporção à mesa. Li só o resumo.
- É lei de escala, sem número pronto. Por isso existe o simulador.

Simulação com 1.000 partidas por linha, na composição sugerida. "Lucidez 2x" = a mesa vota num culpado com o dobro da chance de um inocente.

| Pessoas | Impostores | Neutros | Lucidez | Inocentes | Impostores | Solo | Noites |
|--|--|--|--|--|--|--|--|
| 4 | 1 | 0 | 1x | 29% | 71% | 0% | 1.8 |
| 4 | 1 | 0 | 2x | 43% | 57% | 0% | 1.7 |
| 4 | 1 | 0 | 3x | 55% | 45% | 0% | 1.6 |
| 5 | 1 | 0 | 1x | 45% | 55% | 0% | 2.1 |
| 5 | 1 | 0 | 2x | 63% | 37% | 0% | 1.9 |
| 5 | 1 | 0 | 3x | 71% | 30% | 0% | 1.8 |
| 6 | 1 | 0 | 1x | 45% | 55% | 0% | 2.6 |
| 6 | 1 | 0 | 2x | 62% | 38% | 0% | 2.3 |
| 6 | 1 | 0 | 3x | 75% | 25% | 0% | 2.1 |
| 7 | 1 | 1 | 1x | 44% | 45% | 11% | 3.0 |
| 7 | 1 | 1 | 2x | 59% | 33% | 8% | 2.8 |
| 7 | 1 | 1 | 3x | 71% | 23% | 6% | 2.6 |
| 8 | 2 | 0 | 1x | 21% | 79% | 0% | 3.5 |
| 8 | 2 | 0 | 2x | 43% | 57% | 0% | 3.5 |
| 8 | 2 | 0 | 3x | 57% | 43% | 0% | 3.3 |
| 9 | 2 | 1 | 1x | 22% | 70% | 8% | 4.0 |
| 9 | 2 | 1 | 2x | 43% | 51% | 6% | 3.9 |
| 9 | 2 | 1 | 3x | 59% | 37% | 5% | 3.8 |
| 10 | 2 | 1 | 1x | 25% | 68% | 7% | 4.5 |
| 10 | 2 | 1 | 2x | 47% | 47% | 6% | 4.4 |
| 10 | 2 | 1 | 3x | 60% | 35% | 5% | 4.3 |
| 11 | 2 | 1 | 1x | 32% | 60% | 8% | 5.0 |
| 11 | 2 | 1 | 2x | 56% | 40% | 4% | 4.8 |
| 11 | 2 | 1 | 3x | 69% | 28% | 2% | 4.6 |
| 12 | 2 | 2 | 1x | 30% | 56% | 14% | 5.3 |
| 12 | 2 | 2 | 2x | 51% | 39% | 10% | 5.2 |
| 12 | 2 | 2 | 3x | 64% | 29% | 7% | 5.0 |

**Leitura:** com 2x, os Inocentes vencem de 43% a 63%. Mesa de 4 e de 8 favorece Impostor. Mesa de 5 e de 6 favorece Inocente.

**Limite:** o robô escolhe alvos ao acaso e não mente. Isso mede a estrutura, não a diversão. Só partida real responde.

## Sorteio

Medido com 40 mil partidas por cenário: antes e depois, cada cadeira cai a mesma quantidade de vezes. O sorteio puro repetia demais para a mesa. Agora quem foi Impostor ou Louco na última partida tem peso 0,35, e o resto 1. Lembrar de 2 partidas foi testado e descartado: com 5 pessoas, quem ficasse fora das duas saía Impostor ou Louco em 71% das vezes. Partida abandonada conta, porque a mesa já viu os papéis. Nunca zero, senão a mesa saberia que a pessoa é inocente.

## Votação

**No Feign:** não achei fonte que diga se dá para ver quem votou em quem. Li o guia oficial, o [guia em português](https://steamcommunity.com/sharedfiles/filedetails/?id=3706516691), três guias de site e as listas de discussão na Steam. O que elas confirmam: a duração do voto é ajustável e o Provocador começa a votação com 2 votos no alvo. Um resumo de busca da NamuWiki diz que sem maioria ninguém sai e que quem não vota conta como "pular"; não consegui abrir a página.

**No Among Us:** o voto anônimo é [uma opção desde 2020](https://www.pcgamesn.com/among-us/update-meeting). Com ela, não dá para descobrir quem votou em quem.

**Aqui são três opções:** urna secreta (padrão na Noite), urna que revela os nomes depois, e apontar o dedo (padrão em Palavra e Desenho). Na secreta, o jogo apaga quem votou em quem ao abrir a urna.

**Custo da urna:** mais uma volta do celular por dia. **Efeito:** esconder o voto tira uma pista dos Inocentes. O simulador não mede isso.

## UI e UX

| Achado | Decisão |
|--|--|
| Alvo de toque: [Google pede 48 dp](https://support.google.com/accessibility/android/answer/7101858), Apple 44 pt, [WCAG 44 px no nível alto](https://w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html) | Teste falha abaixo de 44 px de altura |
| Não achei fonte sobre passar o celular com segredo | Regras próprias, abaixo. Precisam de teste com gente |
| [Tela acesa funciona em todos os navegadores](https://web.dev/blog/screen-wake-lock-supported-in-all-browsers?hl=en); no app instalado do iPhone, só do iOS 18.4 em diante | Usa quando existe, segue sem ela |

Regras de segredo que criei:

1. Toda tela privada só abre depois de uma cobertura com o nome da pessoa.
2. Segurar 0,7 s para abrir. Existe opção de só tocar, por acessibilidade.
3. Trocar de app, recarregar ou parar por 45 s cobre a tela.
4. Tela privada nunca usa cor de time. A cor é sempre a mesma para todos.
5. Todos fazem as mesmas 2 escolhas. A segunda é a vítima para o Impostor e um palpite para os outros.
6. Cada pessoa tem cor e carimbo, para daltônico não depender da cor.

## Vazamentos conhecidos que aceitei

- A segunda tela do Feiticeiro lista papéis em vez de nomes.
- O Médico Louco percebe se a pessoa protegida morrer. O Dedo-duro e o Provocador Loucos também percebem, porque nada acontece em público. No Feign é assim.
- A animação do bilhete nasce só do texto do bilhete. `src/cenas.js` nem recebe a partida, então o bilhete falso do Louco anima igual ao verdadeiro. Sem som e sem clarão, para quem está do lado não tirar pista.
- Na urna secreta, o placar pode entregar o voto por dedução. Exemplo: todos votaram na mesma pessoa.
- Na urna, a mesa percebe quem já gastou o voto de fantasma, porque o celular não passa mais por essa pessoa.
- Quem lê devagar pode levantar suspeita. O jogo não controla isso.
