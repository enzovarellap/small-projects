# Sinais de slop e o conserto de cada um

Cada sinal é algo que se vê na tela. Os marcados com (script) o `cacar-slop.mjs` acha sozinho. Os outros dependem do seu olho na imagem.

Um sinal isolado pode ser escolha. Três juntos na mesma tela são o problema.

## Estrutura

| O que se vê | Conserto |
|---|---|
| Selo, título enorme centralizado, frase, dois botões, e o produto só depois da rolagem | Ponha o produto na primeira tela, funcionando com dado real. Título menor, ao lado ou por cima |
| Três cartões iguais com ícone, título e frase (script) | Escolha um recurso e mostre em uso. Os outros viram lista curta ou somem |
| Tudo dentro de cartão, cartão dentro de cartão | Separe com espaço, linha ou fundo de ponta a ponta. Cartão só para coisa que se pega, abre ou arrasta |
| Faixa com três números redondos (script) | Um número verdadeiro, grande, com a unidade e a fonte. Sem dado, apague a faixa |
| Menu e botão que não levam a lugar nenhum (`href="#"`) | Ligue de verdade ou apague. Avise a pessoa do que saiu |
| A mesma ordem de seções de todo site: herói, recursos, depoimentos, preços, dúvidas, chamada final | Ordem pela pergunta da pessoa. O que ela precisa saber primeiro? |
| Todas as seções com a mesma altura, a mesma margem e o mesmo centro | Varie o peso: uma seção densa, uma vazia, uma que sangra na borda |
| Painel com quatro cartões de número e um gráfico genérico | Comece pela decisão que a pessoa toma ali. Número sem comparação não ajuda |

## Cor e forma

| O que se vê | Conserto |
|---|---|
| Gradiente entre roxo, azul e rosa (script) | Cor chapada da cena. Para dar volume, dois tons vizinhos da mesma cor |
| Texto preenchido com gradiente (script) | Uma cor. Força vem do tamanho, do peso e da fonte |
| Brilho colorido em volta de botão e cartão (script) | Guarde para um estado único: ao vivo, selecionado, sua vez |
| Manchas borradas no fundo (script) | Plano de cor, foto ou desenho do assunto |
| Vidro fosco em todo painel (script) | Fundo sólido. No máximo um vidro, onde passa conteúdo por trás |
| Raio grande em tudo (script) | Dois raios no projeto: um para o que se toca, zero ou quase para o resto |
| Cinza-azulado claro com um azul de destaque | Comprometa-se: branco, um tom escuro ou uma cor de verdade ocupando área |
| Tema do shadcn de fábrica (script) | Mude cor, raio, fonte e densidade no tema antes de somar componentes |
| Barra colorida na lateral do cartão (script) | Palavra, ícone ou fundo inteiro para marcar estado |

## Letra e texto

| O que se vê | Conserto |
|---|---|
| Inter, Poppins ou Space Grotesk no título (script) | Pense no letreiro do assunto: placa, ficha, camisa, rótulo, painel. Inter serve bem no texto corrido |
| Rótulo em maiúscula espaçada acima de cada título (script) | Apague. Se o título não se explica sozinho, reescreva o título |
| "Revolucione", "próximo nível", "tudo em um só lugar" (script) | Verbo do que a pessoa faz, nome da coisa, número real |
| "Saiba mais", "Comece agora" | Diga o que acontece ao tocar: "Ver a maré de amanhã" |
| Texto cinza apagado sobre fundo escuro | Contraste de 4,5 para 1. Hierarquia por tamanho e posição |
| Depoimento, nota ou logo de cliente que não existe | Sai. Sem prova real, mostre o produto |
| Emoji no lugar de ícone (script) | SVG de um conjunto só, ou nada. Emoji que é conteúdo (mensagem de alguém, resultado de jogo compartilhado) fica |

Fonte nova: no máximo uma família além da do texto, um ou dois pesos, com alternativa parecida na lista. Hospede junto do projeto se ele funciona offline ou se a política dele barra CDN. Veja se a fonte tem os acentos do português.

## Movimento

| O que se vê | Conserto |
|---|---|
| Cada seção surge com fade e sobe (script) | Tudo visível ao carregar. Um momento animado, no máximo |
| Cartão que sobe e cresce no hover (script) | Responda com cor ou borda, e só no que é clicável |
| Partículas, estrelas ou feixes atrás do título | Se a cena não tem partícula, sai |
| Número que conta de zero toda vez que aparece | Anime quando o valor muda, do antigo ao novo |
| Letras entrando uma a uma em todo título | Um título, uma vez, em momento de abertura |

## Tirar a direção do próprio produto

Procure nesta ordem e pare quando achar algo específico:

1. **O dado.** Que forma ele tem? Tempo vira linha, disputa vira placar, lugar vira mapa, estoque vira prateleira. Essa forma pode ser a protagonista.
2. **O objeto.** O que a pessoa segura ou olha quando faz isso sem computador? Súmula, comanda, tábua de maré, carta, ficha de treino.
3. **O lugar.** Que luz, material e cor tem ali? As cores da paleta saem daí, com nome: "laranja da boia", "verde do gramado à noite".
4. **A letra do lugar.** Como escrevem placa, uniforme, embalagem ou painel nesse mundo?

Use o que a pessoa de dentro do assunto reconheceria. Copiar a textura do objeto (papel rasgado, couro, madeira) costuma sair fantasia. Copie a organização dele, a cor e a letra.

Exemplo de ficha boa:

```
Assunto: horário e altura da maré para quem pesca da praia
Quem usa e onde: celular, no sol, antes das 6h ou com a mão molhada
Dado real da tela: 09:40, 0,3 m, seca
A cena: a régua de maré pintada no pilar do píer
Cor: azul da água domina, claro o bastante para o número escuro ler por cima dela. Branco da régua apoia, laranja da boia marca a hora escolhida
Letra: condensada e pesada, como número pintado em pilar
Protagonista: a curva do dia, de borda a borda, com a água na altura da hora escolhida
Efeito: a água sobe ou desce quando se troca a hora. Mostra o que muda
Fica de fora: cartões de recurso, números de vitrine, selo "novo"
```
