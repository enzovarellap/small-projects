# CS2 Manager

Você comanda uma org de Counter-Strike 2 com times e jogadores reais, e vê cada round acontecer no mapa.

```
npm install
npm run dev          # abre o jogo
npm run graph        # testa os nós na ordem; pula os que não mudaram
npm run graph -- engine
npm run build && npm run test:e2e
```

## Nós
`data` → `engine`, `players`, `season` → `club` → `scout`, `career` → `world` → `ui`. O contrato é `src/core/types.ts`. A ordem está em `graph/graph.json`.

## De onde vêm os dados
- **Elencos:** [ranking oficial da Valve](https://github.com/ValveSoftware/counter-strike_regional_standings), 07/12/2026. Top 10 na ordem da HLTV de 21/12/2026. Recriar: `python3 tools/teams.py <clone>`.
- **Nota, função e idade:** estimativa. `src/data/known.csv` é a tabela feita à mão. Quem não está lá sai do ranking do time e aparece com *.
- **Nascimento e país:** autógrafos dos Majors em [ByMykel/CSGO-API](https://github.com/ByMykel/CSGO-API). Valem mais que a tabela à mão.
- **Logos:** o repo guarda só endereços. Vêm de [lootmarket/esport-team-logos](https://github.com/lootmarket/esport-team-logos) e, quando falta, do adesivo do Major. Sem logo, um escudo desenhado. Recriar: `python3 -I tools/people.py <stickers.json> <lista de arquivos>` e `tools/colors.py` para as cores.
- **Fotos:** só Wikimedia Commons, com autor e licença em Mundo > Créditos. Sem foto livre, silhueta.
- **Mapas:** navmesh do CS2 pelo pacote `@cs2dak/map-assets` 1.0.3 (licença MIT, abaixo). Nuke, Cache, Train e Cobblestone usam o navmesh e as paredes do release 2000955 de [awpy-data](https://github.com/pnxenopoulos/awpy-data) (scripts MIT; os dados são da Valve), lidos com [awpy](https://github.com/pnxenopoulos/awpy). Ali cada ângulo é um raio contra a geometria do jogo. O repo guarda só o resultado: nós, ligações e desenho próprio. Recriar: veja o topo de `tools/maps.py`.
- **Calendário:** anúncios públicos. Datas sem anúncio estão marcadas como `suposta`.
- **Rating 3.0:** versão própria com os mesmos componentes. A fórmula da HLTV não é pública.

Projeto pessoal, sem vínculo com Valve, HLTV, times ou torneios. Counter-Strike e seus mapas são da Valve.

## Licença de `@cs2dak/map-assets`

Licensing note / 适用范围
-------------------------
The MIT License below applies to this repository EXCEPT apps/dak-studio/,
which is licensed under the GNU AGPL-3.0-only (see apps/dak-studio/LICENSE).
Ecosystem packages (@cs2dak/*, python exporter) are MIT; the DAK Studio
product is AGPL. Third-party attributions: THIRD-PARTY-NOTICES.md.

MIT License

Copyright (c) 2026 Starfie1d

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
