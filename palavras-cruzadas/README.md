# Entrelinhas

Palavras cruzadas em português, feitas para jogar no celular. É um PWA: instala na tela inicial e funciona sem internet depois do primeiro acesso. Usa o teclado do próprio aparelho.

## Rodar

```bash
npm install
npm run dev -- --host
```

Abra no computador `http://localhost:5173`. No Android, conectado à mesma rede Wi-Fi, abra o endereço "Network" que o Vite mostra (algo como `http://192.168.0.10:5173`).

Por `http` na rede local o jogo funciona inteiro, mas o navegador só permite instalar e usar offline em `https` ou `localhost`. Para isso, publique o app.

## Publicar

Em outro serviço: o build é estático e fica em `dist/`. As rotas usam `#`, então não há redirecionamento a configurar.

- **Vercel:** `npx vercel --prod` nesta pasta (Vite é detectado sozinho).
- **Netlify:** `npm run build` e depois `npx netlify deploy --prod --dir dist`.

No Android, abra o endereço no Chrome e toque em "Instalar o app" na lista de quadros, ou em "Adicionar à tela inicial" no menu do navegador.

## Testes e publicação

`docs/testes.md` diz qual teste prova cada funcionalidade e cada conexão externa.

O site vai ao ar sozinho a cada push na `main` (`.github/workflows/`):

1. `portao.yml` roda em todo push e pull request: tipos, unidade, dados, builds, navegador em paralelo e cobertura de 100%.
2. `pages.yml` publica o mesmo pacote que o portão testou e testa o site no ar. Passou: a versão é guardada na release `site-no-ar`. Falhou: volta sozinho para a última guardada, e o workflow termina vermelho.
3. `diario.yml` confere, uma vez por dia, o site com os relays de verdade. Falha ali avisa e não segura publicação.

## Scripts

| Comando | Faz |
|---|---|
| `npm run dev` | servidor de desenvolvimento |
| `npm run build` | checa os tipos e gera `dist/`, com o service worker |
| `npm run build:artefato` | gera `dist-artefato/`, versão para publicar como artifact do Claude |
| `npm run preview` | serve o `dist/` |
| `npm test` | testes unitários (Vitest) e do validador |
| `npm run validate` | valida todos os quadros |
| `npm run test:e2e` | testes no navegador |
| `npm run portao` | tudo que o CI exige, com a cobertura junta de 100% |
| `npm run icons` | recria os ícones em `public/icons` (precisa do Playwright) |

## Formato dos quadros

Cada quadro é um arquivo `src/data/puzzles/NN.json`:

```json
{
  "id": 1,
  "titulo": "Título que aparece na lista",
  "tema": null,
  "faixa": 1,
  "nivel": "facil",
  "grade": ["CASA#", "A#O#M"],
  "tematicas": [],
  "pistas": {
    "h": [{ "n": 1, "r": "CASA", "p": "Texto da pista", "o": "BR" }],
    "v": []
  }
}
```

`#` é célula preta. As respostas usam só `A-Z`, sem acento nem espaço. `faixa` vai de 1 a 6 e `o` indica o ângulo da pista: `BR` ou `GL`. O app calcula a numeração a partir da grade. Se a grade de um quadro mudar, o progresso salvo dele é descartado: `src/test/expansao.test.ts` trava os hashes.

### Superdiretas

Nos quadros com `"tipo": "direta"`, cada `#` é uma casa de pista, com uma ou duas pistas dentro. Cada pista ganha a casa (`"c": [linha, coluna]`, a partir de 0) e a seta (`"s"`):

| Seta | Palavra | A casa fica |
|---|---|---|
| `d` | horizontal | à esquerda da primeira letra |
| `bd` | horizontal | acima da primeira letra (desce e vira à direita) |
| `b` | vertical | acima da primeira letra |
| `db` | vertical | à esquerda da primeira letra (vai à direita e desce) |

O texto da pista precisa ser curto, de até 42 caracteres, para caber na casa.

### Duelo

De 1 a 5 diretas de `src/data/duelos.json`, que não aparecem na lista, para 2 a 6 pessoas. As 30 primeiras são as curtas (no fácil, a primeira letra de cada palavra já vem); da 31 à 40, as do nível difícil.

As diretas com `"tema"` (41 a 48 "Música BR", 49 a 56 "Futebol", 57 a 64 "Anime e Games") só saem quando quem cria escolhe aquele tema, no fácil ou no médio; o sorteio misturado e o difícil não as usam. O tema não vai no link: a tela e a mensagem o leem das próprias diretas. Tema novo é só um grupo a mais no fim do arquivo, até a posição 99, com suas linhas no banco.

```bash
node scripts/generate-duelos.mjs lexico.json saida.json --total=12 --tempo=80 --proc=1 --tema=scripts/curadoria/tema-futebol.json
```

Com `--tema`, as palavras da lista saem quase de graça e as outras pagam `--puxa` a mais; `--evita=a.json,b.json` afasta o que já saiu nos outros temas.

Não há servidor. O link leva o código (`m2010203gabc`: nível, pessoas, dois dígitos por direta, uma letra para as ajudas, dica e banco de palavras, e três que separam duelos iguais) e, para cada pessoa conhecida, nome, id e tempos em décimos de segundo na base 36 (`-ana-kfzq-1k-x-0`), com conferência no fim. Aceitar também é mandar um link, com os tempos zerados. O relógio é de parede: não pausa nem com o app fechado. No artifact, quem o Claude deixa entrar na sala (`room`: gente da organização ou convidada por e-mail) aparece na hora; quem abre por link público não entra, e o aceite vai por mensagem. O banco do artifact (`duelos/<código>/gente`) guarda apelido e tempos de quem pode gravar (organização e Editores convidados), para o aceite valer com o outro fora do ar; quem tem o link e login consegue ler.

Dica no duelo recua o início da direta: soma no relógio e sobrevive a recarregar. Das dicas sobre a palavra, a primeira custa meia letra e a segunda, uma; a já aberta não se paga de novo.

Na versão site, o que faz o papel do banco são os recados em relays Nostr (`src/lib/recados.ts`): cada pessoa assina o seu, com apelido, tempos, direta em jogo e quem ela já vê.

**Revanche** (`src/lib/revanche.ts`, `src/components/Revanche.tsx`). Quem terminou cria outro duelo com as mesmas regras e o mesmo tema, com as diretas que menos saíram no aparelho. O código novo vai no recado do duelo antigo (`revanche`, e `comecou` se a pessoa já joga lá), e é por ele que o rival recebe o pedido, mesmo reabrindo depois. O recado do duelo novo diz de qual ele saiu (`de`). Um código só é aceito se existir aqui, tiver as mesmas regras e vier de quem estava no duelo.

Se várias pessoas pedem ao mesmo tempo, todas param no mesmo duelo: vale um que alguém já começou a jogar; se houver mais de um, ou nenhum, vale o menor código. Quem não começou muda sozinho. Quem já começou fica onde está e ganha um botão para ir ao outro. O sorteio usa o código antigo como semente, então aparelhos com o mesmo histórico já criam o mesmo duelo. Sem relay nem banco, a revanche vai por mensagem. Cada pessoa leva o mesmo id de uma revanche para a outra.

**Placar geral** (`src/lib/placarGeral.ts`). A lista guarda só 40 duelos, então o resultado de cada um terminado por todos fica à parte, um registro por código que não muda mais. A soma por rival junta pelo apelido e pelo id. Em grupo, o campeão vence cada um dos outros, e entre os outros nada conta; empate em grupo também não conta.

### Em dupla

Duas pessoas preenchem a mesma direta ao mesmo tempo, cada uma no seu celular, em `#dupla`. Usa as mesmas diretas do duelo e só existe na versão site, que tem relays; nas outras o botão some e o link avisa. O link é `#dupla-NN-<segredo>`: a direta e 128 bits sorteados no aparelho de quem cria. Ele dá a vaga a quem entrar primeiro, então vale mandá-lo a uma pessoa só.

- **O que se sabe de fora.** Letras, apelidos, cursor e tempos vão cifrados (AES-256-GCM, com chave tirada do segredo do link) e assinados. Os relays ainda veem o IP de cada um, os horários, o tamanho aproximado das mensagens e uma chave pública que muda a cada sala. Os dois aparelhos nunca se ligam direto, para um não ver o IP do outro. O segredo fica no endereço e no armazenamento do aparelho; o texto de "Compartilhar" no fim não o leva.
- **Como as telas concordam** (`src/lib/dupla.ts`). Cada casa guarda letra, relógio lógico e autor; juntar dá o mesmo resultado em qualquer ordem. A letra vai em até 250 ms num recado que o relay só repassa, repetido por 3 s, e a grade inteira segue num retrato que o relay guarda por 7 dias. Por isso dá para jogar fora do ar e se acertar na volta. Enquanto se digita uma palavra, a letra que o outro põe à frente não faz o cursor pular.
- **Quem está na sala** (`src/lib/salaDupla.ts`). Cada lado prende a chave do primeiro par válido e ignora as outras. Se duas pessoas entram juntas, vale a que quem criou prendeu; a outra vê que a dupla está completa. Quem chega pergunta se o outro está, e a tela diz "Procurando" por até 15 s antes de dizer que saiu. A identidade é do navegador: quem abre o link em outro aparelho é outra pessoa.
- **Tempo.** Corre sem pausa desde o menor início. Quem começou é o dono do relógio: manda nos recados há quanto tempo joga, e o outro aparelho acerta o seu por esse valor quando a diferença chega a 2 s. Assim, um celular com a hora errada não estraga o tempo. Até o primeiro recado do dono, vale a conta pela hora do próprio aparelho, e quem fecha a grade nessa situação não impõe o seu tempo ao outro. No fim vale a menor duração.
- **O que fica guardado.** As 10 duplas mais recentes, em `duplas`. Nada entra em recordes, sequência ou no progresso da mesma direta num duelo.

```bash
npm run build:site && node e2e/dupla.mjs --fotos=pasta   # dois aparelhos, relays simulados; --real usa os de verdade
```

A ordem do arquivo de diretas faz parte do link, no duelo e em dupla: diretas novas entram no fim, e as atuais não mudam de lugar.

### Direta do dia

Uma direta por dia, igual para todos, em `#/diaria`. O dia é o do calendário de Brasília, qualquer que seja o fuso do aparelho. A edição nº 1 é a de 1º de janeiro de 2027; antes disso aparece a última da lista, como edição de estreia. Depois da última, a lista recomeça e o número segue crescendo.

O progresso fica ligado ao dia (`diaria:0` a `diaria:6`, a semana mais recente) e o resultado, em `diarias`, por data. Nada disso entra nos contadores, no "Continuar" nem nas estatísticas da lista. A sequência conta dias seguidos concluídos e só zera quando passa um dia inteiro sem jogar. Quem começa antes da meia-noite termina a edição que abriu, e ela vale para aquele dia. Vale o primeiro resultado: a diária não tem "Recomeçar".

Para acrescentar edições:

1. `node scripts/generate-duelos.mjs <lexico.json> grades.json --total=10 --proc=1 --diarias` gera grades 8×10 que evitam as palavras da lista, dos duelos e das edições já escritas.
2. Escreva `pistas.txt`: cada edição abre com `@3 palavra, palavra` (posição em `grades.json` e as respostas do banco, com acento) e segue com uma linha por resposta, `RESPOSTA|pista|BR` ou `GL`.
3. `node scripts/monta-diarias.mjs grades.json pistas.txt` confere tudo e acrescenta ao fim de `src/data/diarias.json` e `src/data/banco-diarias.json`.
4. `node scripts/casas-soltas.mjs <lexico.json>` lista as casas em que outra letra também forma palavra. Leia as pistas uma a uma.
5. `npm test`.

Edição nova entra sempre no fim, e as que existem não mudam de lugar. O número de edições decide qual grade cai em cada dia depois da primeira volta: acrescente antes de a lista acabar (a primeira volta vai até 31 de janeiro de 2027). Depois disso, publicar muda a grade do dia corrente para quem já a começou.

## Código

- `src/lib`: regras do jogo, leitura do teclado, armazenamento e rotas, sem React.
- `src/components`: telas.
- `pwa/`: modelo do service worker e gerador de ícones.

### Dicas da palavra

`src/data/dicas.json` vai da resposta à primeira dica: um texto escrito à mão ou, nas palavras com várias pistas, duas delas (vale a que não for a pista impressa). A segunda dica, com as letras das pontas, sai de `src/lib/dicas.ts`. Resposta nova precisa de uma linha ali; `src/test/dicas.test.ts` acusa se faltar.

### Banco

`src/data/banco.json` traz, por id de quadro (diretas de duelo a partir de 1001; as do dia, a partir de 2001, em `banco-diarias.json`), só as respostas mais difíceis: de 2 a 9, escolhidas à mão e com acento. Aparecem como no rodapé das revistas: `3/goa — ian. 4/kent.` Quadro novo precisa de uma linha ali; o teste do banco acusa se faltar.
