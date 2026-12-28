# Painel da Caixa
Camada nova (`#painel`) por cima do artefato "Caixa do Enzo". Lê o banco do artefato, nunca grava.

- `SPEC.md`: o que a tela faz. `CONTRATO.md`: como cada número é calculado. `PESQUISA.md`: fontes de UX.
- `src/`: painel. `monta.js`: junta com a página publicada e gera `dist/index.html`.
- `testes/gate.js`: gate automático.

`base/` (página publicada) e `dist/` ficam fora do git porque têm nomes e valores. Para refazer:
1. Salve o index.html publicado em `base/index.html`. O `monta.js` parte da versão anterior ao painel; se a base já tiver o painel ele para com erro.
2. `node monta.js`
3. `node testes/gate.js dist/index.html DB.json GABARITO.json AXE.js PRINTS base/index.html`
