# Painel da Caixa: especificação (v2, depois do gate 2)

**Trabalho da tela:** em 5 segundos, no celular ou no computador, responder: quanto saiu, para onde, o que passou do normal e se vai faltar dinheiro.

## Abordagem
Escolhida: camada nova `#painel` dentro do mesmo artefato, lendo o mesmo banco já carregado em memória. Vira a tela inicial. O app de vidro (`#vidro`) e as 10 páginas antigas ficam de pé.
Descartadas: refazer tudo (perde Dúvidas, Previsão e Dívidas, que gravam no banco); artefato novo (o banco é preso ao artefato e a rotina diária grava nele).

## Números
CONTRATO.md manda. O painel nunca grava no banco. Nenhum valor financeiro no código.

## Ideia visual: o excesso acende
- Gasto normal é barra azul-aço apagada. Só o pedaço que passa do normal acende em âmbar. Um traço marca o normal. Vermelho claro só para saldo negativo. Cor nunca vai sozinha: sempre há texto (+R$ X).
- Escuro fixo, com os tokens do artefato: fundo #0b1218, superfície #16212a, superfície 2 #1f2c36, linha #2d3b46, tinta #f3f6f8, tinta 2 #c3cdd5, apagado #94a2ae. Barra normal #5f7f95, excesso #ffa24d, saldo negativo #ff8f8f, entrada #6fcaff, positivo #7fe9b0, amarelo #ffd24a só para "precisa de você" (Dúvidas).
- Figtree 400/500/600/700, números tabulares. h1 28px no celular, 36px no computador. Nada abaixo de 13px.
- Sem cartão dentro de cartão. Superfície só para o que se toca e para o painel de detalhe; o resto se separa por espaço e linha fina.
- Do Refero (Altitude, Slash e Linear, os três temas escuros lidos): estrutura por linha fina de 1px, sem sombra em superfície parada; uma só cor de destaque por ideia; raio 8 a 12px; título em peso 600, nunca 800; linhas de tabela transparentes com linha embaixo, cabeçalho apagado e número à direita; 8px entre elementos e respiro bem maior entre seções. A paleta e a Figtree do artefato ficam.
- Barra ranqueada, sem donut, treemap ou sankey.

## Conteúdo, na ordem
1. **Topo:** "Caixa do Enzo", "Lido até 27/12", seletor de mês (celular: anterior, nome, próximo; computador: todos os meses + Média em fila; Média também existe no celular) e, logo abaixo, filtro Todos / Eu / Casa / Família. Mês inicial: o de `em`. O filtro muda só achado, "onde foi demais", lista e detalhe.
2. **Achado (h1):** "Dezembro já levou R$ X." Fechado: "Novembro levou R$ X." Média: "Em média saem R$ X por mês." Com filtro: "Você gastou / A casa gastou / A família gastou R$ X em dezembro, até {dia}." Apoio: "5 categorias passaram R$ Y do normal. No resto, R$ Z abaixo." Se o resto for positivo, "acima". Sem excesso: "Nenhuma categoria passou muito do normal."
3. **Alerta de saldo**, uma linha tocável que leva à seção 6. Se há saldo negativo na janela: "A partir de {dia} o saldo previsto fica negativo." Senão: "Menor saldo previsto: R$ X em D." Aparece em qualquer mês escolhido.
4. **Quatro números**, sempre de Todos: Renda, Veio da família, Saiu, Sobrou ("Faltou" quando negativo). Mês parcial leva "até 27/12"; família zero no parcial diz "nada até 27/12".
5. **Onde foi demais:** até 3 itens (some na Média): categoria, "+R$ X", motivo. Motivos, nesta precedência: novo patamar ("Nº mês seguido neste nível", contando só meses a até 15% do gasto atual; se der 1, "3º mês seguido acima do normal"), puxado por uma compra ("puxado por uma compra: loja, R$ X"; nunca dizer "compra única", porque algumas voltam meses depois), causa ("puxado por loja"). Toque abre o detalhe. Depois dela, uma linha com previsto no fim do mês (parcial) e distância da meta.
6. **O que vem aí:** linha do saldo previsto com zero marcado, 1º dia negativo e ponto mais baixo; "A partir de {dia} o saldo previsto fica negativo; chega a −R$ X em {dia}. Não conta dinheiro da família nem contas pagas às vezes."; próximas contas (4) e total a pagar na janela. **Fatura aberta:** "A fatura de janeiro já tem R$ X", com as categorias dela que já passaram do normal. Link: Previsão. Sem previsão: uma linha explica e o resto funciona.
7. **Para onde foi o dinheiro:** ordem Maiores (padrão) / Acima do normal. Lista de todas as categorias: nome, barra com traço, valor, "+R$ X" quando demais, % do total. 8 primeiras + "Mostrar mais N". Rodapé: "Traço = seu normal, a mediana dos outros N meses fechados. Cartão conta no mês da fatura." Na Média, sem traço. Normal 0: "sem histórico", nunca divida.
8. **Detalhe da categoria:** gasto x normal; colunas mês a mês com a linha do normal (toque troca o mês); lojas (6) com a diferença; compras (8 + mostrar mais): data, loja, de quem, valor. Na Média: média por mês das lojas e as maiores compras de todos os meses fechados. Computador (a partir de 900px): painel à direita, aberto na categoria que mais passou, ou na maior. Celular: abre embaixo da linha tocada.
9. **Mês a mês:** entrou (renda + família) x saiu, resultado embaixo, toque troca o mês. Parcial marcado.
10. **Já comprometido:** parcelas já compradas por mês futuro.
11. **Continuar em:** Dúvidas, Contas, Previsão, Dívidas, Cartões, Cortes, Casa e família, Eu, Resumo, Explorar, App de vidro.

**Dobra do celular (390x844, com a barra inferior):** 1 a 4 inteiros e pelo menos o 1º item da 5.
**Dobra do computador (1440x900):** 1 a 5, a 6 e o começo da lista.

## Texto curto e dica "?"
Pedido do dono: pouco texto ao lado dos números. O que explica um número mora numa dica "?" ao lado dele: o que é, como se calcula e o que fica de fora. Ela vence os textos longos citados acima. Toque ou Enter abre; Esc, Tab, toque fora ou novo toque fecha. Cabe inteira na tela em 320px. Fica à vista, sem dica: valor, sinal, data e o motivo curto ("3º mês seguido", "Pesou: loja, R$ X").

## Navegação
- `#` vazio ou desconhecido = painel. `#vidro` = app de vidro. Hashes antigos iguais. `noApp()` = vivo e hash `#vidro`: as setas do teclado não mexem no vidro escondido.
- Celular: barra inferior com Painel, Contas, Explorar, Dúvidas (contador some em zero), Mais (folha com o resto). Computador: links no topo.
- O botão das páginas antigas vira "Voltar ao painel" e sempre vai a `#`. O vidro ganha um jeito visível de voltar ao painel. O voltar do celular funciona.
- Celular: "Para onde foi o dinheiro" (7) vem logo depois de "Onde foi demais" (5), antes de "O que vem aí" (6).
- Resposta dada em Dúvidas aparece no painel ao voltar.

## Honestidade
- Mês parcial nunca aparece como resultado final. Mês baixo nunca vira elogio.
- Previsão sempre diz que é previsão. Tom neutro: "acima do seu normal". Nunca "você ainda pode gastar R$ X".
- Valor sempre escrito, sem depender de hover.

## Estados
Carregando, banco fora do ar (fluxo atual), mês ou filtro sem gasto, sem previsão (`em` = config/leitura.em), categoria nova.

## Critérios de aceite (gates)
| Gate | Passa se |
|---|---|
| Números | página = gabarito independente em todo mês, filtro e categoria, erro < 0,01 |
| Dobra | medida em 390x844 e 1440x900 |
| Largura | sem rolagem lateral em 320, 360, 390, 720, 1024, 1440 |
| Toque | alvos >= 44px no celular |
| axe | 0 violação séria ou crítica, contraste incluído |
| Teclado | tudo alcançável, foco visível, Esc fecha folha |
| Regressão | 10 páginas antigas e app de vidro abrem sem erro; zero escrita no banco ao usar o painel |
| Privacidade | nenhum valor do banco no código |
| Texto hostil | nome de loja com HTML aparece como texto |
| Revisão | dois revisores que não construíram, sem achado P0/P1 aberto |
