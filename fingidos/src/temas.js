// Quatro temas. Cada um muda cor, letra, capa e o vocabulário do lugar. Regras e carimbos são os mesmos.
// casa/vila: palavras femininas que entram no lugar de "casa" e "vila" nos textos do jogo.
export const TEMAS = {
  cordel: {
    nome: 'Cordel', frase: 'Um celular, a mesa toda. Alguém aqui está fingindo, e alguém nem sabe que está errado.',
    casa: 'casa', vila: 'vila', manha: 'Amanheceu', debate: 'Quem está fingindo?',
    k: '#17151c', bg: '#17151c', chao: '#231f2b', linha: '#4a4356', ink: '#f3eee4', fraco: '#b9b0c4', acento: '#f5c842',
    papeis: ['#f28ba8', '#f5c842', '#7fc08a', '#7db7e8', '#f2935c', '#b79ae8', '#79d1c3', '#e8776f', '#f0e2c0', '#c3d354', '#a9b9c9', '#cfa27a'],
  },
  boteco: {
    nome: 'Boteco', frase: 'A conta chegou e alguém está de conversa fiada. Descubram quem antes da saideira.',
    casa: 'mesa', vila: 'turma', manha: 'Última rodada', debate: 'Quem está de migué?',
    k: '#0c2b24', bg: '#0f342b', chao: '#1a463a', linha: '#437264', ink: '#fff6dc', fraco: '#b4d1c2', acento: '#ffc72e',
    papeis: ['#ffc72e', '#ff8f73', '#8fd9b6', '#fff0c2', '#ffa552', '#9fd3f0', '#f5a3b7', '#cde06a', '#d9b98c', '#c9b8f2', '#6fd0cf', '#e6d3cf'],
  },
  dossie: {
    nome: 'Dossiê', frase: 'O caso está aberto e o culpado está sentado aí. Uma das testemunhas viu tudo errado.',
    casa: 'sala', vila: 'cidade', manha: 'Edição da manhã', debate: 'Quem está mentindo?',
    k: '#211d1a', bg: '#2a2623', chao: '#38322d', linha: '#655a50', ink: '#f2ead9', fraco: '#c5b8a6', acento: '#e3b778',
    papeis: ['#e3b778', '#c9d0c0', '#e79a86', '#b9c9d6', '#efe0bd', '#c2b27c', '#d3b5c4', '#a9c4b0', '#d8c7b5', '#e8c95f', '#b8b3cf', '#cf9f7c'],
  },
  estacao: {
    nome: 'Estação', frase: 'Setenta dias de órbita e um tripulante não é quem diz. Outro perdeu o juízo e não notou.',
    casa: 'cabine', vila: 'tripulação', manha: 'Fim do turno', debate: 'Quem é o intruso?',
    k: '#1d1430', bg: '#281c42', chao: '#362857', linha: '#66558f', ink: '#eef4ff', fraco: '#c3b8e0', acento: '#ff9d52',
    papeis: ['#ff9d52', '#a8e0ff', '#ffd9e6', '#b8f0c8', '#ffe27a', '#cdb8ff', '#ff9aa8', '#d7e3ea', '#7fe0d4', '#f0b8ff', '#dcef7e', '#e8c4a0'],
  },
};
