# Contrato de números do Painel (vale para o gabarito e para a página)
Fonte: db.json = {coleção:{id:doc}}. Lançamentos: blocos/*.rows/* {d, desc, v (saída negativa), cat, loja, quem}. mes = bloco.mes (cartão conta no mês da fatura).
- em = previsao/atual.em. Meses do painel: do primeiro mês até o mês de `em`. Mês de `em` = parcial; anteriores = fechados. Blocos com mes > mês de em ficam fora de tudo (faturas abertas).
- NEUTRO (fora de tudo): Pagamento de fatura, Transferência interna, Investimento.
- Renda = soma de v com cat Salário e Outras entradas.
- Família = soma de v com cat Kelly + soma de v com cat "Volta à família" (esta é negativa). É o líquido.
- Gasto por categoria = −soma de v de todas as outras cats (estorno positivo abate). Bloco com estado "so-total": diferença (total + soma das linhas) entra em Outros.
- Saiu = soma dos gastos. Sobrou = Renda + Família − Saiu.
- Normal(categoria, mês k) = MEDIANA dos gastos da categoria nos OUTROS meses fechados (exclui k; mês sem gasto conta 0).
- Acima(categoria,k) = gasto(k) − Normal. É "demais" quando Acima >= 100 reais E gasto >= 1.15 × Normal.
- Excesso total(k) = soma dos Acima das categorias "demais".
- Causa = a loja da categoria com maior (gasto da loja em k − mediana da loja nos outros meses fechados).
- Filtro de pessoa: Todos | Eu | Casa | Família (= Kelly+Henrique) pelo campo quem; vazio = "Sem dono", só em Todos. O filtro muda gasto, normal, acima. Não muda renda, família, sobrou.
- Média = média simples dos meses fechados (modo "Média"; nele não há "Acima").
- Resto(k) = soma do Acima (com sinal) das categorias que não são "demais".
- Novo patamar(cat,k): demais em k, k-1 e k-2 E o menor dos 3 gastos >= 1.15 x mediana dos meses anteriores a k-2 (mínimo 2 meses anteriores). "Demais" em k-1 e k-2 usa o Normal de cada um.
- Puxado por uma compra (campo `unica`)(cat,k): só em categoria "demais" e só na loja da causa, se a maior compra dela em k for >= 60% do Acima e a mediana da loja nos outros meses fechados for <= 10% dessa compra. Maior compra = maior lançamento isolado (uma parcela conta como um). Não quer dizer que nunca se repete. Novo patamar tem precedência.
- Média por filtro: a mesma média, só com as linhas do filtro.
- Previsão: saldo dia a dia de geraP (P.S). Janela = de em até a véspera da primeira ENTRADA (P.E v>0) que cai depois de em+30 dias. Dela saem: primeiro dia negativo, menor saldo e dia, contas a pagar (P.E v<0, sem off, d>=em).
- Próxima fatura (campo `aberta`): blocos de cartão com mes > mês de em, no mês mais próximo, abertos ou já fechados ("já tem" se algum está aberto; "fechou em" se todos fecharam); gasto por categoria com a mesma regra; "já passou" = demais contra a mediana de todos os meses fechados.
- Parcelas já compradas: parcelas/abertas.por_mes[mes].total.
- Saldo do dia de leitura: já desconta as contas que vencem nesse mesmo dia (P.E com d = em, sem off), como na página Previsão.
- Fechamento previsto do mês parcial: entradas e saídas já lidas + eventos futuros do mês. Fatura ainda a vencer conta só o que falta: valor do evento menos as linhas já lidas daquele cartão no mês. Nunca duas vezes. Sem como casar o cartão, a frase some.
- Sem nenhum outro mês fechado não há normal, e nada é "demais".
Arredondamento só na exibição, em reais inteiros.
