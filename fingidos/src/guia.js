// Conteúdo da seção "Como jogar". Só texto: cada ficha tem que bater com noite.js e motor.js.
export const PASSOS = {
  noite: {
    meta: 'Inocentes tiram todos os Impostores e assassinos. Impostores vencem quando são metade dos vivos ou mais. Neutros têm objetivo próprio.',
    passos: [
      ['Noite', 'O celular passa por todos os vivos. Segure o botão para abrir, veja sua função e faça duas escolhas: seu poder e um palpite. Para o Impostor, a segunda escolha é a vítima.'],
      ['Manhã', 'Celular no centro da mesa. Todos leem quem morreu e o que a pessoa era.'],
      ['Bilhetes', 'O celular passa de novo. Cada vivo lê em segredo o que seu poder descobriu.'],
      ['Debate', 'Conte o que sabe, ou minta. Ninguém pode mostrar a tela.'],
      ['Votação', 'O mais votado sai. Em empate, ninguém sai. O voto é na urna secreta, na urna que revela os nomes ou apontando o dedo.'],
      ['Quem saiu', 'Fica calado até o fim, mas guarda 1 voto de fantasma para usar em qualquer votação.'],
    ],
    saber: ['Na primeira noite ninguém morre, a não ser que vocês desliguem isso.', 'Usar o poder em alguém conta como visita, menos para Feiticeiro e Sobrevivente. Impostor usa o poder de longe, mas quem vai atacar visita a vítima.', 'Se os Impostores escolhem vítimas diferentes, vale a maioria. No empate, vale a última escolha.', 'Seu bilhete pode ser falso: talvez você seja o Louco.', 'Quem foi Impostor ou Louco nas 2 últimas partidas tem menos chance de repetir. Menos, não zero.'],
  },
  palavra: {
    meta: 'Todos recebem a mesma palavra, menos o Impostor. Descubram quem está inventando.',
    passos: [
      ['Segredo', 'O celular passa por todos. Cada um vê a palavra. O Impostor vê só que é o Impostor.'],
      ['Dicas', 'Na ordem da tela, cada um diz uma dica de uma palavra. Vaga demais levanta suspeita. Clara demais entrega.'],
      ['Debate e voto', 'Conversem e votem em uma pessoa.'],
      ['Última chance', 'Se pegarem o Impostor, ele ainda pode chutar a palavra em voz alta.'],
      ['Pontos', 'Inocente ganha 1 ponto se o Impostor for pego e errar. Impostor ganha 2 se escapar ou acertar.'],
    ],
    saber: ['O Louco recebe uma palavra parecida e não sabe. Ele joga no time dos Inocentes.', 'O Louco vem ligado a partir de 5 pessoas.', 'Quem foi Impostor ou Louco nas 2 últimas partidas tem menos chance de repetir. Menos, não zero.'],
  },
  desenho: {
    meta: 'Um desenho só, feito por todos. Alguém não sabe o que está desenhando.',
    passos: [
      ['Segredo', 'O celular passa por todos. Cada um vê a palavra, menos o Impostor.'],
      ['Traços', 'Um por vez, cada pessoa faz um traço no mesmo desenho. O traço acaba quando o dedo sai da tela.'],
      ['Debate e voto', 'Olhem o desenho, conversem e votem.'],
      ['Última chance', 'Se pegarem o Impostor, ele ainda pode chutar a palavra.'],
      ['Pontos', 'Inocente ganha 1 ponto se o Impostor for pego e errar. Impostor ganha 2 se escapar ou acertar.'],
    ],
    saber: ['Cada pessoa risca com a própria cor. Dá para saber de quem é cada traço.', 'Não vale escrever letra nem número.', 'Quem foi Impostor ou Louco nas 2 últimas partidas tem menos chance de repetir. Menos, não zero.'],
  },
};

// como = regra completa. bilhete = o que chega de manhã. dica = um jeito de jogar.
export const FICHAS = {
  medico: { como: 'Escolha uma pessoa. Se atacarem ela com faca, ela sobrevive. Não segura raio, explosão nem maldição, e não pode se proteger.', bilhete: 'Diz se você salvou alguém ou se a noite foi tranquila.', dica: 'Salvou alguém? Essa pessoa quase sempre é confiável.' },
  policia: { como: 'A pessoa trancada não usa poder e não ataca. Você nunca é trancado nem cai em armadilha, a não ser que seja Impostor e vá atacar.', bilhete: 'Confirma quem você trancou. A pessoa também é avisada, sem saber por quem.', dica: 'Trancou alguém e ninguém morreu? Guarde esse nome.' },
  vigia: { como: 'Conta quantas pessoas visitaram a casa, sem contar você. Não mostra os nomes.', bilhete: 'O número de visitas.', dica: 'Vigie quem pode ser atacado. Uma visita a uma casa com morte é pista forte.' },
  investigador: { como: 'Recebe dois papéis sobre a pessoa. Um deles é o verdadeiro, o outro é sorteado do lado oposto.', bilhete: 'Uma frase como "Bia é Médico ou Faxineiro".', dica: 'Pergunte o papel da pessoa antes de contar o que leu.' },
  armadilheiro: { como: 'Quem visitar a casa armada fica preso e falha, até quem foi atacar. Polícia e outro Armadilheiro passam, a não ser quando atacam.', bilhete: 'Diz se a armadilha pegou alguém, sem o nome.', dica: 'Uma armadilha também atrapalha o Médico. Escolha com calma.' },
  rastreador: { como: 'Descobre qual casa a pessoa visitou. Impostor que não atacou aparece como quem não saiu.', bilhete: 'A casa visitada, ou que ela não saiu de casa.', dica: 'Se a pessoa visitou quem morreu, ela tem que explicar.' },
  dedoduro: { como: 'O papel da pessoa aparece para a mesa toda de manhã. Só funciona uma vez, e não aparece se ela morrer na mesma noite.', bilhete: 'Confirma quem você dedurou.', dica: 'Espere ter uma suspeita. Você só tem um tiro.' },
  provocador: { como: 'A pessoa começa a próxima votação com 2 votos. Só funciona uma vez.', bilhete: 'Confirma de quem você falou.', dica: 'Vale mais no fim, quando 2 votos decidem.' },
  louco: { como: 'Você vê um papel Inocente comum e acredita nele. O poder não faz nada, mas você sai de casa como os outros e pode aparecer para o Vigia.', bilhete: 'Um resultado sorteado. Pode até estar certo por acaso.', dica: 'Seu bilhete não bate com o de ninguém? Talvez o Louco seja você.' },
  faxineiro: { como: 'Se a pessoa morrer nesta noite, a mesa não descobre o papel dela.', bilhete: 'Diz se havia algo para limpar.', dica: 'Escolha a mesma pessoa que o time vai atacar.' },
  culpador: { como: 'Se a pessoa morrer nesta noite ou for votada no dia seguinte, aparece como Impostor.', bilhete: 'Confirma quem leva a culpa.', dica: 'A mesa vai achar que pegou um Impostor. Use essa folga.' },
  sobrevivente: { como: 'Toque no seu próprio nome para vestir um dos 3 coletes. Ele para faca, mas não raio, explosão, maldição ou voto. Tocar em outro nome não gasta.', bilhete: 'Diz se o colete parou um ataque e quantos restam.', dica: 'Você pode ajudar qualquer lado. Não vire inimigo de ninguém.' },
  serial: { como: 'Ataca uma pessoa por noite, com visita. Enquanto ele vive, nem Inocentes nem Impostores vencem.', bilhete: 'Diz se a pessoa morreu ou escapou.', dica: 'Deixe a mesa culpar os Impostores pelas suas mortes.' },
  bombardeiro: { como: 'Escolha uma casa por noite para plantar dinamite. Toque no seu próprio nome para detonar todas de uma vez. Médico e colete não seguram.', bilhete: 'Quantas dinamites estão plantadas.', dica: 'Duas ou três bastam. Quem espera demais sai no voto.' },
  ladrao: { como: 'Se o ataque der certo, você passa a ser a vítima: papel, time e objetivo. A mesa não descobre o papel dela. Quem não roubar ninguém perde.', bilhete: 'Conta em quem você se transformou.', dica: 'Pode sobrar para você a vida de um Louco, e você não vai saber.' },
  assombrador: { como: 'Deixe a vela em uma casa por noite; vale a última. Se você sair no voto, sua vitória está garantida e quem está com a vela morre na noite seguinte. O jogo continua para os outros.', bilhete: 'Lembra onde está a vela.', dica: 'Pareça culpado, mas não a ponto de desconfiarem que é de propósito.' },
  feiticeiro: { como: 'Escolha uma pessoa e chute o papel dela. Acertou, ela morre e nem o Médico salva. Errou, morre você. Com 2 acertos você vence, mesmo que saia depois.', bilhete: 'Quantos acertos você tem.', dica: 'Pode pular a noite. Só jogue o raio quando alguém se entregar.' },
};
