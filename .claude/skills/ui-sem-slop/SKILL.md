---
name: ui-sem-slop
description: Use quando for criar, redesenhar, animar ou revisar uma interface web (site, app, jogo, painel, landing page), quando pedirem "elementos legais", efeitos, gráficos animados ou componentes do affectUI, Devault, HorizonX, EvilCharts, beUI, React Bits, Magic UI ou Aceternity, ou quando reclamarem que a tela "tá com cara de IA", genérica, sem graça, igual a todo site, AI slop.
---

# UI sem slop

Uma tela parece feita por IA quando serviria a qualquer produto. O conserto é tirar cor, forma, texto e movimento do assunto do produto. As bibliotecas entram depois, para executar uma ideia que já existe.

## Qual caminho

- Tela nova: passos 1 a 5.
- Tela que já existe e parece genérica: rode primeiro o passo 5 nela e guarde as imagens do antes. Depois passos 1 a 5.
- Só um efeito ou componente num projeto com direção definida: leia a direção no CSS dele, pule para o passo 3.

Se o projeto tem design system ou marca, ele manda. O pedido da pessoa vem antes de qualquer regra daqui.

## 1. Ficha de direção

Preencha antes de escrever código. Leia o produto: README, tipos, dados, textos das telas. Mostre a ficha à pessoa junto com o resultado.

```
Assunto: do que trata, em uma frase concreta
Quem usa e onde: (celular no sol? mesa do trabalho? sofá?)
Dado real da tela: três valores que existem no código ou no conteúdo
A cena: o objeto, lugar ou impresso do mundo do assunto que guia a tela
Cor: de onde vem cada uma na cena. Uma domina, uma apoia, uma marca ação
Letra: a fonte do título e o parentesco dela com a cena
Protagonista: a parte do produto que aparece grande, funcionando, na primeira tela
Efeito: um, e o que ele ajuda a entender ou sentir
Fica de fora: o que a tela atual ou o primeiro impulso tinha e sai
```

Teste da troca: ponha o nome de outro produto na tela pronta. Se continuar fazendo sentido, a ficha está genérica. Volte em "a cena".

Cuidado com o clichê que entra no lugar do antigo. Estes também são padrão de IA: creme com serifa e terracota, preto com neon, jornal de linhas finas, papel quadriculado, terminal falso em produto que não é de terminal. Só entram se a cena pedir, e a ficha diz por quê.

## 2. Tirar o slop

Rode o caçador e conserte pela raiz:

```bash
node <pasta desta skill>/scripts/cacar-slop.mjs <pasta ou arquivo>
```

Ele acha o que é mecânico. O resto, e o conserto de cada sinal, está em [references/sinais.md](references/sinais.md). Leia antes de redesenhar uma tela existente. Exceção com motivo: comentário `slop-ok: motivo` na linha ou na de cima.

Trocar roxo por verde e manter a mesma estrutura deixa o slop no lugar. Comece pela estrutura e pelo texto, depois cor e letra, por último efeito.

Ao refazer, guarde todo dado, aviso e função que existia. Número sem fonte, depoimento inventado e promessa vazia saem, e você avisa.

## 3. Escolher as peças

Olhe o `package.json` e decida:

| O projeto tem | Faça |
|---|---|
| React, Tailwind e `components.json` | Instale pelo CLI do shadcn. Veja antes com `--dry-run` |
| React sem Tailwind | affectUI (um arquivo, sem dependência) ou React Bits na variante `-CSS`. Para um efeito pequeno, reescreva |
| CSS puro, outro framework, ou um HTML só | Reescreva a ideia na linguagem do projeto. Nenhuma dependência nova |

Somar Tailwind, `motion` ou `three` a um projeto que vive sem eles precisa do sim da pessoa.

O catálogo, com o que cada biblioteca faz melhor, comando, licença, peso e armadilha, está em [references/bibliotecas.md](references/bibliotecas.md). Leia antes de instalar ou citar uma delas.

Peça instalada é matéria-prima. Troque as cores pelas da ficha, o conteúdo pelo real, e apague o que sobrar. Misture no máximo duas bibliotecas por projeto, senão cada canto fala uma língua.

## 4. Orçamento de efeitos

- Um efeito forte por tela. Resposta ao toque (apertar, arrastar, trocar aba) não conta, desde que fique abaixo de 200ms.
- Cada efeito tem um motivo escrito na ficha: mostra mudança, guia o olho, explica, ou comemora algo raro. "Ficar mais vivo" não serve.
- Nada sem fim rodando ao fundo, salvo uma peça que é a própria cena.
- Conteúdo aparece ao carregar. Nenhum texto espera a rolagem para existir.
- Comemoração acontece uma vez, não a cada visita.

Como fazer cada efeito sem dependência, e as regras de movimento reduzido e desempenho: [references/efeitos.md](references/efeitos.md). Leia antes de escrever qualquer animação.

## 5. Conferir no navegador

```bash
node <pasta desta skill>/scripts/conferir.cjs <url ou arquivo.html> <pasta de saída fora do repositório>
# tela interna de app: --clicar 'text=Elenco' (pode repetir)
```

Usa o Playwright que já está na máquina. Se faltar, avise em vez de instalar. Ele fotografa em 390 e 1280, mede largura, alvos de toque, contraste, texto invisível, erros de console e movimento reduzido. Texto sobre gradiente ou imagem ele só conta: olhe você.

Rode de novo nos extremos do dado, usando `--clicar`: o menor valor, o maior, a lista vazia, o nome mais comprido. Tela que só funciona com o valor inicial quebra na mão da pessoa.

Passar na medição é o piso. Abra as imagens, da primeira tela e da página inteira, e responda por escrito:

1. Cobrindo o logo, dá para saber de que assunto é a tela?
2. O que o olho vê primeiro é o protagonista da ficha?
3. Em 390px a primeira tela já mostra algo útil?
4. Algum texto encosta em outro texto, linha ou borda? Algo alinhado está torto por poucos pixels? O script não vê isso.
5. Sobrou caixa dentro de caixa, rótulo que repete o título, buraco vazio?
6. Antes e depois lado a lado: mudou a estrutura ou só a tinta?

Conserte o que falhar e rode o caçador e o conferidor de novo. Repita em cada tela mexida.

## Entrega

Diga, curto: a ficha, o que saiu, qual efeito entrou e por quê, biblioteca usada com a licença (ou "nenhuma, reescrito"), resultado dos dois scripts e o que não deu para verificar.
