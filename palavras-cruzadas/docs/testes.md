# O que prova cada coisa

Onde: **U** = `src/test/` (Vitest), **N** = `e2e/run.mjs` (navegador), **S** = `e2e/site.mjs` (versão site, duas ou mais pessoas), **P** = `e2e/dupla.mjs` (direta em dupla, dois aparelhos), **A** = `e2e/artefato.mjs` (iframe isolado), **D** = `scripts/*.test.mjs`. Entre aspas, um trecho do nome do teste.

## Funcionalidades

| Funcionalidade | Teste |
|---|---|
| Quadros: lista, filtros, todos do começo ao fim | N "lista:", "quadros", "filtros que não deixam nada"; U `lib`, `quadros` |
| Diretas: casas, setas, legibilidade, tamanhos | N "direta:", "direta no celular", "direta deitada", "visão geral"; U `expansao` |
| Banco de palavras | N "banco:"; U `quadros` |
| Dicas da palavra | N "dicas da palavra", "duelo: dicas da palavra"; U `dicas` |
| Verificar, revelar, limpar | N "verificar letra", "revelar letra"; U `lib` "auxílio", `limites` |
| Lápis | N "lápis marca" |
| Pausa e cronômetro | N "cronômetro:", "janela sem foco", "fechar a página salva"; U `lib` "cronômetro" |
| Erros piscando | N "grade cheia com 1 a 4 letras erradas" |
| Teclado do aparelho e IME | N "campo nativo", "composição do IME", "palavra deslizada", "teclado do aparelho", "teclado aberto"; U `entrada` |
| Teclado físico e foco | N "setas do teclado", "teclado físico", "modal pelo teclado", "computador" |
| Progresso guardado | N "persistência", "voltar"; U `expansao` (hashes), `bordas` "armazenamento" |
| Estatísticas | N "estatísticas:"; U `limites` |
| Direta do dia e sequência | N "diária:" (5 testes); S "link da direta do dia"; A "direta do dia"; U `diaria` |
| Duelo: link, aceite, resultado | N "duelo: cria, joga", "link cortado", "link antigo", "mandar o convite"; S "aceite aparece sozinho"; U `duelo` |
| Duelo: temas | N "duelo por tema"; U `duelo` |
| Duelo: ajudas que custam tempo | N "dica de letra e de palavra somam", "aviso da dica", "a outra aba termina" |
| Revanche | N "revanche por link"; S "revanche:" (9 casos: juntos, paralelas, trio, abas, sem armazenamento); U `revanche` |
| Em dupla: convite, lista, temas | P "convite, entrada", "recarregar os dois", "link cortado", "tema sem repetir"; U `rotaDupla` |
| Em dupla: a mesma grade nas duas telas | P "letras", "mesma casa", "fora do ar"; U `dupla`, `partidaDupla` |
| Em dupla: sala cheia, curioso, relógio errado, fim | P "terceira", "relógio de quem", "concluem juntos"; U `salaDupla` |
| Em dupla: nada em claro na rede, nenhuma ligação direta | P "nenhuma com letra, nome ou segredo"; U `cofre`, `canal` |
| Em dupla: sem relays ou sem cifra, a sala não abre | P "sem botão, e o link avisa", "sem cifra a sala não abre" |
| Placar geral | N "a lista diz a situação"; S "placar geral 1 x 1"; U `revanche` |
| Tema claro e escuro | N "tema:"; A "tema do visualizador" |
| PWA: instalar e jogar sem internet | N "manifest", "offline", "convite de instalar"; S "abre sem internet" |
| PWA: versão nova | N "versão nova espera a partida acabar", "joga normalmente quando o service worker" |
| Compartilhar e copiar | N "compartilhar:", "após a vitória"; A (sem endereço fora do site) |
| Dados: validador e export | D `validate-puzzles`, `export-puzzles` |

## Conexões externas

| Conexão | Simulada, em todo push | De verdade |
|---|---|---|
| Relays Nostr | U `relays`: WebSocket real contra relay local que confere assinatura, cai, atrasa, emudece, recusa por excesso, mente e manda lixo. S: dois aparelhos pelo app inteiro | `scripts/relays.mjs` e `e2e/site.mjs --real`, todo dia |
| Relays Nostr, em dupla | P: dois aparelhos pelo app inteiro, com 50 ms por trecho, queda e volta, e leitura de tudo o que passa. U `canal`: assinatura falsa, lixo e relay que cai | `e2e/dupla.mjs --real`, todo dia |
| GitHub Pages | N e S abrem o pacote que será publicado, na mesma subpasta; P, em outra. D `publicacao` | `scripts/no-ar.mjs` (byte a byte) e `e2e/site.mjs` e `e2e/dupla.mjs` com `--url=`, depois de publicar e todo dia |
| Artifact: `db` | A; U `nuvem`, `mural` | não há: só existe dentro do Claude |
| Artifact: `room` | A; U `sala` | não há: só existe dentro do Claude |

## Cobertura

100% de linhas, instruções, funções e ramos de `src/`, somando unidade e navegador, sem nenhum trecho ignorado. O mesmo contador (Istanbul) entra no TypeScript dos dois lados, então a soma é exata; o pacote publicado não o leva. Abaixo de 100%, o portão fecha e a saída lista linha e coluna do que falta.

```bash
npm run portao     # tudo, em sequência (uns 15 minutos)
COBERTURA=1 npx vitest run && npm run cobertura   # só depois de já ter os dados do navegador
```

Mudou `src/`? Apague `cobertura/dados` e meça de novo: dado de outra versão do arquivo é recusado.

## Script novo de navegador

Todo `e2e/*.mjs` entra sozinho no portão, duas vezes: no `dist-site` e no build com contador. Ele precisa:

1. aceitar `--pasta=` e abrir esse build;
2. chamar `acompanhar(ctx)` em cada contexto e, no fim, com os contextos fechados, `gravarCobertura('nome')` (`cobertura/navegador.mjs`);
3. de preferência, `fotografar(contextos, 'nome')` no erro (`e2e/apoio/falhas.mjs`): a foto vira artefato do workflow.
