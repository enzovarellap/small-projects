# Grafo do jogo

Gerado por `npm run grafo` a partir de `src/grafo.js`. Não edite à mão.

Cobertura = tela segura para passar o celular. Privado = uma pessoa. Público = a mesa. Sistema = decide sozinho.

## Noite

```mermaid
flowchart TD
  passar[["passar<br/>Mostra de quem é a vez"]]:::cobertura
  cartao("cartao<br/>Papel, time e parceiros"):::privado
  poder("poder<br/>Escolhe o alvo do poder"):::privado
  mira("mira<br/>Impostor escolhe a vítima, o resto dá um palpite"):::privado
  fila{"fila<br/>Falta alguém vivo?"}:::sistema
  resolver{"resolver<br/>Resolve a noite em ordem fixa"}:::sistema
  mesa[["mesa<br/>Celular volta ao centro"]]:::cobertura
  noticias["noticias<br/>Mortes e revelações"]:::publico
  juiz_manha{"juiz_manha<br/>Alguém venceu?"}:::sistema
  bilhete_passar[["bilhete_passar<br/>Mostra de quem é o bilhete"]]:::cobertura
  bilhete("bilhete<br/>O que o poder descobriu"):::privado
  bilhete_fila{"bilhete_fila<br/>Falta alguém ler?"}:::sistema
  debate["debate<br/>Conversa com tempo"]:::publico
  urna_passar[["urna_passar<br/>Mostra de quem é a vez de votar"]]:::cobertura
  urna("urna<br/>Voto secreto"):::privado
  urna_fila{"urna_fila<br/>Falta alguém votar?"}:::sistema
  urna_mesa[["urna_mesa<br/>Celular volta ao centro"]]:::cobertura
  votacao["votacao<br/>Conta os dedos apontados"]:::publico
  veredito["veredito<br/>Quem saiu e o que era"]:::publico
  juiz_tarde{"juiz_tarde<br/>Alguém venceu?"}:::sistema
  fim["fim<br/>Vencedores, papéis e história"]:::publico
  passar -->|"REVELAR"| cartao
  cartao -->|"SEGUIR"| poder
  cartao -->|"COBRIR"| passar
  poder -->|"ESCOLHER"| mira
  poder -->|"COBRIR"| passar
  mira -->|"ESCOLHER"| fila
  mira -->|"COBRIR"| passar
  fila -->|"se temProximo"| passar
  fila -->|"senão"| resolver
  resolver -->|"senão"| mesa
  mesa -->|"SEGUIR"| noticias
  noticias -->|"SEGUIR"| juiz_manha
  juiz_manha -->|"se acabou"| fim
  juiz_manha -->|"senão"| bilhete_passar
  bilhete_passar -->|"REVELAR"| bilhete
  bilhete -->|"SEGUIR"| bilhete_fila
  bilhete -->|"COBRIR"| bilhete_passar
  bilhete_fila -->|"se temProximo"| bilhete_passar
  bilhete_fila -->|"senão"| debate
  debate -->|"SEGUIR"| urna_passar
  debate -->|"SEGUIR"| votacao
  urna_passar -->|"REVELAR"| urna
  urna -->|"COBRIR"| urna_passar
  urna -->|"ESCOLHER"| urna_fila
  urna_fila -->|"se temVotante"| urna_passar
  urna_fila -->|"senão"| urna_mesa
  urna_mesa -->|"SEGUIR"| veredito
  votacao -->|"VOLTAR"| debate
  votacao -->|"VOTAR"| veredito
  veredito -->|"SEGUIR"| juiz_tarde
  juiz_tarde -->|"se acabou"| fim
  juiz_tarde -->|"senão"| passar
  classDef cobertura fill:#f5c842,color:#17151c
  classDef privado fill:#e8776f,color:#17151c
  classDef publico fill:#7db7e8,color:#17151c
  classDef sistema fill:#a9b9c9,color:#17151c
```

| De | Evento | Guarda | Valida | Efeito | Para |
|--|--|--|--|--|--|
| passar | REVELAR |  |  |  | cartao |
| cartao | SEGUIR |  |  |  | poder |
| cartao | COBRIR |  |  |  | passar |
| poder | ESCOLHER |  | poderValido | guardarPoder | mira |
| poder | COBRIR |  |  |  | passar |
| mira | ESCOLHER |  | miraValida | guardarMira | fila |
| mira | COBRIR |  |  |  | passar |
| fila | AUTO | temProximo |  | avancarVez | passar |
| fila | AUTO |  |  |  | resolver |
| resolver | AUTO |  |  | resolverNoite | mesa |
| mesa | SEGUIR |  |  |  | noticias |
| noticias | SEGUIR |  |  |  | juiz_manha |
| juiz_manha | AUTO | acabou |  | encerrar | fim |
| juiz_manha | AUTO |  |  | primeiraVez | bilhete_passar |
| bilhete_passar | REVELAR |  |  |  | bilhete |
| bilhete | SEGUIR |  |  |  | bilhete_fila |
| bilhete | COBRIR |  |  |  | bilhete_passar |
| bilhete_fila | AUTO | temProximo |  | avancarVez | bilhete_passar |
| bilhete_fila | AUTO |  |  |  | debate |
| debate | SEGUIR | votoSecreto |  | abrirUrna | urna_passar |
| debate | SEGUIR |  |  |  | votacao |
| urna_passar | REVELAR |  |  |  | urna |
| urna | COBRIR |  |  |  | urna_passar |
| urna | ESCOLHER |  | votoValido | guardarVoto | urna_fila |
| urna_fila | AUTO | temVotante |  | avancarVotante | urna_passar |
| urna_fila | AUTO |  |  |  | urna_mesa |
| urna_mesa | SEGUIR |  |  | apurarUrna | veredito |
| votacao | VOLTAR |  |  |  | debate |
| votacao | VOTAR |  | votosValidos | apurarVotos | veredito |
| veredito | SEGUIR |  |  |  | juiz_tarde |
| juiz_tarde | AUTO | acabou |  | encerrar | fim |
| juiz_tarde | AUTO |  |  | novaNoite | passar |

## Palavra e Desenho

```mermaid
flowchart TD
  passar[["passar<br/>Mostra de quem é a vez"]]:::cobertura
  palavra("palavra<br/>Palavra secreta ou aviso de Impostor"):::privado
  fila{"fila<br/>Falta alguém ver?"}:::sistema
  mesa[["mesa<br/>Celular volta ao centro"]]:::cobertura
  bifurca{"bifurca<br/>Palavra ou Desenho?"}:::sistema
  dicas["dicas<br/>Cada um fala uma palavra"]:::publico
  desenhar["desenhar<br/>Um traço por vez, tela única"]:::publico
  fila_traco{"fila_traco<br/>Faltam traços?"}:::sistema
  debate["debate<br/>Conversa com tempo"]:::publico
  urna_passar[["urna_passar<br/>Mostra de quem é a vez de votar"]]:::cobertura
  urna("urna<br/>Voto secreto"):::privado
  urna_fila{"urna_fila<br/>Falta alguém votar?"}:::sistema
  urna_mesa[["urna_mesa<br/>Celular volta ao centro"]]:::cobertura
  acusar["acusar<br/>A mesa aponta uma pessoa"]:::publico
  apurar{"apurar<br/>Pegaram o Impostor?"}:::sistema
  chute["chute<br/>Impostor tenta adivinhar a palavra"]:::publico
  placar["placar<br/>Revela tudo e soma pontos"]:::publico
  passar -->|"REVELAR"| palavra
  palavra -->|"SEGUIR"| fila
  palavra -->|"COBRIR"| passar
  fila -->|"se temProximo"| passar
  fila -->|"senão"| mesa
  mesa -->|"SEGUIR"| bifurca
  bifurca -->|"se ehDesenho"| desenhar
  bifurca -->|"senão"| dicas
  dicas -->|"SEGUIR"| debate
  desenhar -->|"TRACO"| fila_traco
  fila_traco -->|"se faltaTraco"| desenhar
  fila_traco -->|"senão"| debate
  debate -->|"SEGUIR"| urna_passar
  debate -->|"SEGUIR"| acusar
  urna_passar -->|"REVELAR"| urna
  urna -->|"COBRIR"| urna_passar
  urna -->|"ESCOLHER"| urna_fila
  urna_fila -->|"se temVotante"| urna_passar
  urna_fila -->|"senão"| urna_mesa
  urna_mesa -->|"SEGUIR"| apurar
  acusar -->|"VOLTAR"| debate
  acusar -->|"ACUSAR"| apurar
  apurar -->|"se pegouImpostor"| chute
  apurar -->|"senão"| placar
  chute -->|"CHUTE"| placar
  placar -->|"REVANCHE"| passar
  classDef cobertura fill:#f5c842,color:#17151c
  classDef privado fill:#e8776f,color:#17151c
  classDef publico fill:#7db7e8,color:#17151c
  classDef sistema fill:#a9b9c9,color:#17151c
```

| De | Evento | Guarda | Valida | Efeito | Para |
|--|--|--|--|--|--|
| passar | REVELAR |  |  |  | palavra |
| palavra | SEGUIR |  |  |  | fila |
| palavra | COBRIR |  |  |  | passar |
| fila | AUTO | temProximo |  | avancarVez | passar |
| fila | AUTO |  |  | vezDeQuemComeca | mesa |
| mesa | SEGUIR |  |  |  | bifurca |
| bifurca | AUTO | ehDesenho |  |  | desenhar |
| bifurca | AUTO |  |  |  | dicas |
| dicas | SEGUIR |  |  |  | debate |
| desenhar | TRACO |  | tracoValido | guardarTraco | fila_traco |
| fila_traco | AUTO | faltaTraco |  |  | desenhar |
| fila_traco | AUTO |  |  |  | debate |
| debate | SEGUIR | votoSecreto |  | abrirUrna | urna_passar |
| debate | SEGUIR |  |  |  | acusar |
| urna_passar | REVELAR |  |  |  | urna |
| urna | COBRIR |  |  |  | urna_passar |
| urna | ESCOLHER |  | votoValido | guardarVoto | urna_fila |
| urna_fila | AUTO | temVotante |  | avancarVotante | urna_passar |
| urna_fila | AUTO |  |  |  | urna_mesa |
| urna_mesa | SEGUIR |  |  | apurarUrna | apurar |
| acusar | VOLTAR |  |  |  | debate |
| acusar | ACUSAR |  | acusadoValido | guardarAcusado | apurar |
| apurar | AUTO | pegouImpostor |  |  | chute |
| apurar | AUTO |  |  | pontuar | placar |
| chute | CHUTE |  |  | pontuar | placar |
| placar | REVANCHE |  |  | novaRodada | passar |
