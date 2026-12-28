// Dados puros do jogo: papéis e palavras. Mexeu no texto ou no elenco? É só aqui.

// time: inocente | impostor | neutro
// visita: sai de casa para agir (Vigia e Rastreador enxergam). Impostor age de longe, então nunca visita com o poder.
// usos: quantas vezes o poder funciona na partida (Infinity = toda noite)
// variante: também pode cair na mão de um Impostor
export const PAPEIS = {
  medico: { nome: 'Médico', time: 'inocente', visita: true, pergunta: 'Quem você vai proteger?', resumo: 'Protege alguém de um ataque de faca nesta noite.' },
  policia: { nome: 'Polícia', time: 'inocente', visita: true, variante: true, pergunta: 'Quem fica trancado em casa?', resumo: 'Tranca alguém em casa. Quem está trancado não usa poder nem ataca.' },
  vigia: { nome: 'Vigia', time: 'inocente', visita: true, variante: true, pergunta: 'Qual casa você vai vigiar?', resumo: 'Descobre quantas pessoas visitaram uma casa.' },
  investigador: { nome: 'Investigador', time: 'inocente', visita: true, variante: true, pergunta: 'Quem você vai investigar?', resumo: 'Recebe dois papéis. Um deles é o papel da pessoa.' },
  armadilheiro: { nome: 'Armadilheiro', time: 'inocente', visita: true, variante: true, pergunta: 'Em qual casa vai a armadilha?', resumo: 'Arma uma casa. Quem visitar fica preso e falha.' },
  rastreador: { nome: 'Rastreador', time: 'inocente', visita: true, variante: true, pergunta: 'Quem você vai seguir?', resumo: 'Descobre qual casa a pessoa visitou.' },
  dedoduro: { nome: 'Dedo-duro', time: 'inocente', visita: true, variante: true, usos: 1, pergunta: 'Quem você vai dedurar?', resumo: 'Uma vez na partida, revela a todos o papel de alguém.' },
  provocador: { nome: 'Provocador', time: 'inocente', visita: true, variante: true, usos: 1, pergunta: 'Quem começa o dia mal na fita?', resumo: 'Uma vez na partida, alguém começa a votação com 2 votos.' },

  faxineiro: { nome: 'Faxineiro', time: 'impostor', pergunta: 'De quem você apaga o rastro?', resumo: 'Se a pessoa morrer nesta noite, o papel dela não aparece.' },
  culpador: { nome: 'Culpador', time: 'impostor', pergunta: 'Quem leva a culpa?', resumo: 'Se a pessoa sair nesta noite ou no próximo dia, aparece como Impostor.' },

  sobrevivente: { nome: 'Sobrevivente', time: 'neutro', usos: 3, proprio: true, soProprio: true, pergunta: 'Toque no seu nome para vestir o colete', resumo: 'Tem 3 coletes contra faca. Vence se estiver vivo no fim, com qualquer time.' },
  serial: { nome: 'Assassino Solo', time: 'neutro', visita: true, ataca: true, pergunta: 'Quem você vai atacar?', resumo: 'Ataca toda noite. Vence sozinho, se for o último de pé.' },
  bombardeiro: { nome: 'Bombardeiro', time: 'neutro', visita: true, proprio: true, pergunta: 'Onde vai a dinamite? Seu nome detona tudo', resumo: 'Planta uma dinamite por noite e detona todas quando quiser. Vence sozinho.' },
  ladrao: { nome: 'Ladrão', time: 'neutro', visita: true, ataca: true, pergunta: 'De quem você rouba a vida?', resumo: 'Mata uma pessoa e passa a ser ela: papel, time e objetivo.' },
  assombrador: { nome: 'Assombrador', time: 'neutro', visita: true, pergunta: 'Em qual casa fica a vela?', resumo: 'Quer ser votado. Se sair no voto, vence e leva junto quem está com a vela.' },
  feiticeiro: { nome: 'Feiticeiro', time: 'neutro', pergunta: 'Em quem cai o raio?', resumo: 'Chuta o papel de alguém. Acertou, a pessoa morre. Errou, morre você. Vence com 2 acertos.' },
};

export const LOUCO = { nome: 'Louco', time: 'inocente', resumo: 'Acha que tem um papel comum. O poder não funciona e os bilhetes são sorteados. Só descobre no fim.' };
export const TIMES = {
  inocente: { nome: 'Inocentes', um: 'Inocente', meta: 'Vote para fora todos os Impostores e assassinos.' },
  impostor: { nome: 'Impostores', um: 'Impostor', meta: 'Fiquem em número igual ao resto da vila.' },
  neutro: { nome: 'Neutros', um: 'Neutro', meta: 'Cada um tem o próprio objetivo.' },
};
export const ids = (time) => Object.keys(PAPEIS).filter((k) => PAPEIS[k].time === time);

// Composição sugerida por número de jogadores: [impostores, neutros].
// Alvo: Inocentes vencendo de 40% a 60% quando a mesa vota 2x melhor que o acaso. Medido em tools/simular.mjs.
const MESAS = { 4: [1, 0], 5: [1, 0], 6: [1, 0], 7: [1, 1], 8: [2, 0], 9: [2, 1], 10: [2, 1], 11: [2, 1], 12: [2, 2] };
export function sugestao(n) {
  const [impostores, neutros] = MESAS[Math.min(12, Math.max(4, n))];
  return { impostores, neutros };
}

// Cada linha: palavra | palavra parecida (a que o Louco recebe)
const bruto = {
  Comida: 'Pastel|Coxinha;Feijoada|Dobradinha;Brigadeiro|Beijinho;Pão de queijo|Broa;Açaí|Sorvete;Churrasco|Hambúrguer;Tapioca|Crepe;Pipoca|Amendoim;Lasanha|Macarrão;Farofa|Cuscuz;Pudim|Gelatina;Moqueca|Caldeirada;Paçoca|Pé de moleque;Pizza|Esfiha',
  Lugares: 'Praia|Piscina;Rodoviária|Aeroporto;Padaria|Mercado;Cinema|Teatro;Academia|Parque;Hospital|Dentista;Escola|Biblioteca;Estádio|Ginásio;Igreja|Cemitério;Metrô|Ônibus;Motel|Hotel;Feira|Shopping;Cachoeira|Rio;Zoológico|Fazenda',
  Bichos: 'Capivara|Preguiça;Tubarão|Golfinho;Galinha|Pato;Onça|Leão;Macaco|Quati;Formiga|Barata;Coruja|Morcego;Jacaré|Cobra;Cavalo|Burro;Sapo|Lagartixa;Abelha|Mosquito;Tucano|Papagaio;Baleia|Peixe-boi;Rato|Esquilo',
  Objetos: 'Guarda-chuva|Boné;Travesseiro|Cobertor;Ventilador|Ar-condicionado;Chinelo|Meia;Tesoura|Faca;Espelho|Janela;Mochila|Mala;Controle remoto|Celular;Vela|Lanterna;Escova de dentes|Pente;Panela|Balde;Relógio|Pulseira;Chave|Cartão;Vassoura|Rodo',
  Profissões: 'Professor|Palestrante;Bombeiro|Salva-vidas;Garçom|Cozinheiro;Dentista|Médico;Motorista de app|Motoboy;Cabeleireiro|Maquiador;Policial|Segurança;Juiz|Advogado;Pedreiro|Pintor;Cantor|DJ;Carteiro|Entregador;Piloto|Astronauta;Ator|Palhaço;Veterinário|Adestrador',
  Situações: 'Casamento|Formatura;Primeiro encontro|Entrevista de emprego;Mudança de casa|Viagem;Show|Festa junina;Carnaval|Réveillon;Apagão|Enchente;Trânsito|Fila do banco;Amigo secreto|Aniversário;Ressaca|Gripe;Prova final|Autoescola;Acampamento|Piquenique;Karaokê|Balada;Velório|Missa;Chá de bebê|Batizado',
  Esportes: 'Futebol|Futsal;Vôlei|Futevôlei;Surfe|Skate;Natação|Polo aquático;Boxe|Capoeira;Tênis|Pingue-pongue;Corrida|Ciclismo;Basquete|Handebol;Xadrez|Dama;Sinuca|Boliche;Judô|Sumô;Ginástica|Balé;Pesca|Canoagem;Truco|Pôquer',
  Desenháveis: 'Bicicleta|Moto;Casa|Castelo;Sol|Lua;Árvore|Cacto;Barco|Avião;Óculos|Binóculo;Boneco de neve|Espantalho;Guitarra|Violão;Elefante|Rinoceronte;Bolo|Hambúrguer;Foguete|Lápis;Coração|Maçã;Polvo|Aranha;Coroa|Chapéu',
};
export const PALAVRAS = Object.fromEntries(Object.entries(bruto).map(([c, t]) => [c, t.split(';').map((p) => p.split('|'))]));
