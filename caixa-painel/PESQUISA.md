# Pesquisa de UX: painel de finanças pessoais

**Níveis:** LI = abri a página (várias por extrator que devolve citações, não o texto inteiro). TRECHO = só resumo de busca. OPINIÃO = inferência minha. Números sem fonte ao lado são OPINIÃO.

## Conferência (gate 1)
Fontes abertas de novo por outro agente: NN/g dashboards e NN/g hamburger confirmadas. Budgeting app trap (12) e pôster do FDIC (11) não puderam ser lidos na conferência: trate as duas como NÃO CONFIRMADAS. Nenhuma sustenta sozinha uma decisão.

## Decisões

**1. Barra horizontal ranqueada, com um traço marcando o "normal".**
Uma linha por categoria: barra = gasto, traço = mediana, escala única começando em zero.
Por quê: comparamos bem comprimentos e mal áreas; pizza e donut "devem ser evitados na maior parte do tempo". O traço vem do bullet graph de Few: linha curta perpendicular, menos dominante que a barra.
Fontes: https://www.nngroup.com/articles/dashboards-preattentive/ · https://www.telerik.com/docs/default-source/blogs-docs/bullet_graph_design_spec-pdf
Nível: LI. Dispensar as faixas de fundo de Few: OPINIÃO.

**2. Treemap e sankey fora da primeira tela.**
Por quê: treemap não serve para comparação precisa e muitas vezes pode virar barra. Em experimento, áreas retangulares foram julgadas com a mesma precisão que círculos, e o treemap não foi melhor que retângulos soltos.
Fontes: https://www.nngroup.com/articles/treemaps/ · https://homes.cs.washington.edu/~jheer/files/2010-MTurk-CHI.pdf (replica Cleveland & McGill)
Nível: LI. Sankey só como extra no desktop: OPINIÃO; não achei teste dele com finanças pessoais.

**3. Duas leituras, uma lista: "Maiores" e "Acima do normal".**
Alternador de ordem no topo. Padrão: "Acima do normal" se houver excesso; senão, "Maiores". Cada linha traz valor e diferença ("+R$ X").
Por quê: maior gasto e gasto demais são perguntas diferentes. O Copilot ordena só por valor gasto.
Fonte: https://help.copilot.money/en/articles/9504513-categories-tab-overview
Nível: LI (Copilot); alternador: OPINIÃO.

**4. Primeira tela: uma frase, três números, a lista.**
Frase ("Saiu R$ X; R$ Y acima do normal, puxado por Z"); números: saiu, sobrou, acima do normal. Até 5 categorias, depois "ver todas".
Por quê: o W3C diz que pessoas com memória de trabalho prejudicada podem reter só de um a três itens, e pede cinco ou menos escolhas principais por tela.
Fonte: https://www.w3.org/TR/coga-usable/ (2.2 e 4.6.3)
Nível: LI trechos. Aplicar o limite a números e linhas: OPINIÃO.

**5. A resposta cabe sem rolar, em 375 px e no desktop.**
Frase, números e pelo menos 3 categorias visíveis; a quarta aparece cortada, sinalizando continuação.
Por quê: 57% do tempo de visualização ficou acima da dobra e 74% nas duas primeiras telas; a NN/g recomenda evitar "fundo falso". O estudo é de páginas web, não de painéis.
Fonte: https://www.nngroup.com/articles/scrolling-and-attention/
Nível: LI; "3 categorias": OPINIÃO.

**6. Desktop em lista + detalhe a partir de 840 px.**
Esquerda: ranking. Direita: categoria selecionada (causa, lojas, meses, lançamentos). Entrar já com a primeira selecionada. Abaixo de 840, um painel por vez.
Por quê: o Android recomenda os dois painéis juntos em largura expandida (≥840dp) e um só nas menores. Isso resolve a "coluna de celular" no monitor.
Fontes: https://developer.android.com/develop/ui/compose/layouts/adaptive/canonical-layouts · https://developer.android.com/develop/ui/compose/layouts/adaptive/use-window-size-classes
Nível: LI; dp→px CSS e pré-seleção: OPINIÃO.

**7. No celular, folha inferior só para o resumo da categoria.**
Conteúdo: causa, 3 maiores lojas e "ver lançamentos", que abre uma página. Botão Fechar visível, Voltar fecha, nunca folha sobre folha.
Por quê: a folha serve para consulta breve mantendo o contexto; não para conteúdo longo nem para substituir navegação.
Fonte: https://www.nngroup.com/articles/bottom-sheet/
Nível: LI.

**8. Navegação sempre visível, até 5 destinos.**
Barra inferior no celular, lateral no desktop. As 10 páginas antigas são fundidas ou vão para "Mais"; no máximo dois níveis até o detalhe.
Por quê: esconder o menu reduziu a descoberta em mais de 20% e, no desktop, deixou as tarefas ao menos 39% mais lentas. Mais de dois níveis de revelação costuma ter baixa usabilidade.
Fontes: https://www.nngroup.com/articles/hamburger-menus/ · https://www.nngroup.com/articles/progressive-disclosure/
Nível: LI; agrupamento das 10 páginas: OPINIÃO.

**9. Mês em andamento não se compara calado com mês fechado.**
Rotular "parcial, dia N". Mostrar "já passou do normal" como fato e, separado, "no ritmo de passar".
Por quê: o Copilot compara gasto/orçamento com dia atual/dias do mês: verde abaixo do ritmo, laranja acima, vermelho só depois de estourar. Aluguel e assinaturas distorcem ritmo linear: não projetar fixos assim (OPINIÃO).
Fonte: https://help.copilot.money/en/articles/10309907-dashboard-line-colors
Nível: LI.

**10. Todo excesso vem com causa e um próximo passo.**
Modelo: "Restaurantes: R$ X acima do normal. Quase tudo veio de [loja]. → Ver os lançamentos". Um botão por aviso.
Por quê: o YNAB mostra "Cover [#] overspent categories" e leva à lista para ajustar.
Fonte: https://support.ynab.com/en_us/overspending-in-ynab-a-guide-ryWoxEyi.md
Nível: LI; texto e botão único: OPINIÃO.

**11. Tom neutro, um destaque por vez, sem bronca.**
"Acima do seu normal", nunca "você estourou". Mostrar também o que baixou. Demais excessos ficam na lista.
Por quê: mensagens de gasto alto num app bancário canadense reduziram o gasto no dia seguinte, mas também a chance de a pessoa voltar a monitorar as contas ("efeito avestruz"). Em 39 adultos com TDAH contra 83 sem, a maior dificuldade foi entender informação financeira.
Fontes: https://www.fdic.gov/media/168721 (pôster) · https://pmc.ncbi.nlm.nih.gov/articles/PMC8295146/
Nível: LI. Que tom neutro evite o abandono é OPINIÃO: nenhuma das duas testou tom.

**12. Não dar destaque a "ainda pode gastar R$ X".**
Preferir "acima/abaixo do normal" e "menor saldo previsto".
Por quê: em três estudos de campo e dois de laboratório, ver o orçamento restante podia aumentar o gasto no fim do período; dividir em vários orçamentos pequenos piorou.
Fonte: https://behavioraleconomics.com/the-budgeting-app-trap-when-spending-information-backfires
Nível: LI; a troca proposta: OPINIÃO.

**13. Cor de estado: uma só, sempre com texto.**
Barras neutras; âmbar só no trecho acima do normal, com "+R$ X". Vermelho reservado a saldo negativo ou erro.
Por quê: cor não pode ser o único meio (WCAG 1.4.1, A). Texto 4,5:1 (3:1 se grande); partes essenciais do gráfico 3:1.
Fontes: https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html · https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html · https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html
Nível: LI; âmbar/vermelho: OPINIÃO.

**14. Escuro sem preto e branco puros, com opção clara.**
Fundo perto de #121212; texto branco a 87% (principal) e 60% (secundário); cores menos saturadas. Oferecer tema claro.
Por quê: cor saturada "vibra" no escuro. Para visão normal, o desempenho tende a ser melhor no claro.
Fontes: https://codelabs.developers.google.com/codelabs/design-material-darktheme · https://www.nngroup.com/articles/dark-mode/
Nível: LI.

**15. Toque e tabela.**
Alvos de 48×48 px com 8 px entre eles (24×24 é só o mínimo WCAG AA). A linha inteira é tocável. No celular, lançamento vira linha de duas colunas (descrição+data | valor); no desktop, tabela com cabeçalho fixo. Valor sempre escrito; tooltip é extra e nunca depende de hover.
Por quê: comparação com texto pode caber em só 2 colunas; tooltips normalmente não existem no toque.
Fontes: https://support.google.com/accessibility/android/answer/7101858 · https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html · https://www.nngroup.com/articles/mobile-tables/ · https://www.nngroup.com/articles/tooltip-guidelines/
Nível: LI; dp→px: OPINIÃO.

## O que os usuários dizem (poucas avaliações, não amostra)

- **Copilot:** elogio a ver tudo "at a glance"; queixa de não ver o acumulado do ano por categoria. LI: https://apps.apple.com/us/app/id1447330651
- **Organizze:** elogio a "ver para onde meu dinheiro está indo"; tem limite por categoria. LI: https://apps.apple.com/BR/app/id677699286
- **Mobills:** queixa de funções movidas para o plano pago. LI: https://apps.apple.com/BR/app/id921838244
- **Rocket Money:** queixa de datas e contas previstas erradas. LI: https://apps.apple.com/us/app/id1130616675
- **Monarch:** sankey em Relatórios > Fluxo de caixa. TRECHO: https://help.monarch.com/hc/en-us/articles/20504904768020-Cash-Flow
- **Nubank:** "resumo inteligente" e 36 meses de histórico; não confirmei limite por categoria. LI: https://blog.nubank.com.br/dicas-para-simplificar-rotina-financeira/

Lacuna: não achei teste controlado de interface financeira para TDAH.

## NÃO fazer

1. Donut ou treemap como resposta principal.
2. Esticar a coluna do celular no desktop.
3. Pintar tudo de vermelho ou empilhar alertas.
4. Esconder valor em tooltip, hover ou gesto.
5. Somar o painel novo às 10 páginas antigas sem fundir nada.
