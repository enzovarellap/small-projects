import { beforeEach, describe, expect, it } from 'vitest';
import { LeitorDeEntrada } from '../lib/entrada';

let log: string[];
let l: LeitorDeEntrada;
beforeEach(() => {
  log = [];
  l = new LeitorDeEntrada({
    digitar: (t) => log.push(`+${t}`),
    apagar: () => log.push('<'),
    retificar: (n, t) => log.push(`${n}=${t}`),
    espaco: () => log.push('esp'),
  });
});

describe('LeitorDeEntrada', () => {
  it('letra simples e backspace no campo vazio', () => {
    l.processar(' á');
    l.zerar();
    l.processar('');
    expect(log).toEqual(['+A', '<']);
  });
  it('composição crescente do Gboard não duplica', () => {
    for (const v of [' c', ' ca', ' cas', ' cas', ' casa']) l.processar(v, true);
    expect(log).toEqual(['+C', '+A', '+S', '+A']);
  });
  it('backspace dentro da composição', () => {
    for (const v of [' ca', ' c', ' ', '']) l.processar(v, true);
    expect(log).toEqual(['+CA', '<', '<', '<']);
  });
  it('acento morto não gera letra até resolver', () => {
    l.processar(' ´', true);
    l.processar(' é', true);
    expect(log).toEqual(['+E']);
  });
  it('acentuar a letra recém-digitada não duplica', () => {
    l.processar(' a', true);
    l.processar(' ã', true);
    expect(log).toEqual(['+A']);
  });
  it('swipe refeito e corretor retificam', () => {
    l.processar(' caso', true);
    l.processar(' casa ', true);
    expect(log).toEqual(['+CASO', '3=A']);
  });
  it('espaço sozinho alterna direção uma vez', () => {
    l.processar('  ');
    l.zerar();
    l.processar(' a');
    expect(log).toEqual(['esp', '+A']);
  });
  it('autofill ou substituição que engole a sentinela ainda entra', () => {
    l.processar('Casa');
    expect(log).toEqual(['+CASA']);
  });
  it('teclado que reenvia a composição cancelada não duplica', () => {
    l.processar(' c', true);
    l.zerar(true);
    l.processar(' ca', true);
    l.processar(' cas', true);
    expect(log).toEqual(['+C', '+A', '+S']);
  });
  it('zerar duas vezes no mesmo toque ainda protege da composição reenviada', () => {
    l.processar(' c', true);
    l.zerar(true);
    l.zerar(true);
    l.processar(' ca', true);
    expect(log).toEqual(['+C', '+A']);
  });
  it('emoji e números são ignorados', () => {
    l.processar(' 😀7');
    expect(log).toEqual([]);
  });
});
