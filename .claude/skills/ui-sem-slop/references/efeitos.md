# Efeitos: orçamento, regras e receitas sem dependência

## Regras que valem para todos

- Anime só `transform` e `opacity`. `filter`, `backdrop-filter`, `box-shadow`, `width` e `top` refazem pintura ou layout a cada quadro e travam celular barato.
- Nada de borrão grande animado, nem mais de um `canvas` ou WebGL por tela. Pare o laço quando a peça sai da vista ou a aba se esconde.
- Duração: resposta ao toque até 200ms, entrada até 600ms, comemoração até 3,5s e uma vez só.
- Alvo de toque com 44px nos dois lados. Ícone pequeno ganha área com `padding`.
- Efeito que segue o mouse precisa de versão para dedo, e a tela tem de funcionar sem ele.
- Fundo que se mexe por trás de texto: confira o contraste nas duas pontas do movimento.
- Texto animado: o leitor de tela recebe a frase inteira uma vez. As partes animadas levam `aria-hidden="true"`.

## Movimento reduzido

CSS, no fim do arquivo:

```css
@media (prefers-reduced-motion: reduce) {
  .sobe, .desenha { animation: none; }
  .agua { transition: none; }
}
```

Liste as classes. O estado final precisa estar certo sem a animação: escreva o estilo final na classe e deixe só o `from` no keyframe, com `animation-fill-mode: backwards`.

O media query não para animação feita em JavaScript. Ali, confira antes de cada laço:

```js
const parado = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
```

Com `motion`, use `<MotionConfig reducedMotion="user">` na raiz. Várias peças de Magic UI e Aceternity não tratam isso sozinhas (veja o catálogo).

## Peso medido

JavaScript comprimido com gzip, só a parte usada, sem contar React:

| Dependência | KB | Vale quando |
|---|---|---|
| cobe 2.2 | 7 | um globo é o assunto |
| canvas-confetti 1.9 | 4 | quase nunca: 40 linhas de canvas fazem igual |
| ogl 1.0 | 13 | um fundo em shader |
| gsap 3.15 com ScrollTrigger e SplitText | 48 | sequência longa amarrada à rolagem |
| motion 15.1 (`motion/react`) | 60 | gesto, arrasto, layout que muda de lugar em várias telas |
| recharts 3.11, gráfico de área | 128 | vários gráficos com interação |
| three 0.188, cena mínima | 135 | 3D é o produto |
| echarts 6.1, só linha | 171 | milhares de pontos, zoom |

Some antes de instalar. Para um efeito só, CSS ou 40 linhas resolvem.

## Receitas

Quando o projeto usa CSS puro, leve a ideia e escreva do zero no estilo dele. Não traduza o código da biblioteca linha a linha: a licença do React Bits, por exemplo, também cobre versão portada.

| Ideia | Como, sem dependência |
|---|---|
| Número que corre (Magic UI, beUI) | `requestAnimationFrame` do valor antigo ao novo, `textContent` direto no nó, `tabular-nums` |
| Título em partes (React Bits) | um `span` por palavra, `animation-delay` por índice, cópia inteira para leitor de tela |
| Borda viva (Magic UI) | `@property --a` com ângulo e `conic-gradient`, em um elemento só: o que pede ação |
| Carta que inclina (Aceternity) | `pointermove` grava `--rx` e `--ry`, CSS aplica `rotateX` e `rotateY`. `touch-action: pan-y` para não prender a rolagem |
| Linha que se desenha (EvilCharts) | SVG com `pathLength="1"`, `stroke-dasharray: 1`, anima `stroke-dashoffset` |
| Área ou radar que cresce (EvilCharts) | grupo SVG com `transform: scale()` e a origem no centro ou na base |
| Aba com pastilha que desliza | `::before` com `translateX(calc(var(--n) * 100%))` |
| Confete | um `canvas` com `pointer-events: none`, para sozinho em 3s |
| Textura ou padrão de fundo | `repeating-linear-gradient` ou SVG embutido, parado |

Exemplo completo, com a água de um medidor mudando de nível. Uma peça, um motivo, sem laço:

```html
<div class="tanque"><div class="agua" id="agua"></div></div>
<input type="range" id="h" min="0" max="23" aria-label="Hora">
<style>
  .tanque { position: relative; height: 320px; overflow: hidden; background: #e8f1f2; }
  .agua { position: absolute; inset: 0; background: #0b5563; transform-origin: 50% 100%; transform: scaleY(var(--n, .5)); transition: transform .5s cubic-bezier(.2, .8, .2, 1); }
  #h { width: 100%; height: 44px; }
  @media (prefers-reduced-motion: reduce) { .agua { transition: none; } }
</style>
<script>
  const altura = (h) => .5 + .35 * Math.cos((h - 3) / 12.4 * 2 * Math.PI);
  const agua = document.getElementById('agua'), h = document.getElementById('h');
  const mostra = () => agua.style.setProperty('--n', altura(+h.value).toFixed(3));
  h.addEventListener('input', mostra); mostra();
</script>
```

Se você está no repositório `small-projects`, há um caso real em React com CSS puro: `cs2-manager/src/ui/fx.tsx` e o bloco "efeitos" no fim de `cs2-manager/src/ui/app.css`. Traz número que corre, título em palavras, confete, carta 3D, radar e borda viva, tudo com movimento reduzido.
