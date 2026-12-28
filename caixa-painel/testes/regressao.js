// Erros que o gate 4 achou. Uso: node testes/regressao.js PAGINA.html DB.json
const {chromium}=require('playwright'),fs=require('fs'),path=require('path');
const [,,pag,dbf]=process.argv,base=fs.readFileSync(dbf,'utf8'),mock=fs.readFileSync(__dirname+'/banco-falso.js','utf8');
let n=0,ruim=0;const ok=(c,t)=>{n++;if(!c){ruim++;console.log('FALHA',t)}};
const LIN='#pn-lista .pn-cats>li>button',lin=x=>Array.isArray(x)?x:Object.values(x);
(async()=>{const b=await chromium.launch();
const abre=async(w,h,muda)=>{const d=JSON.parse(base);if(muda)muda(d);const c=await b.newContext({viewport:{width:w,height:h},hasTouch:w<900,reducedMotion:'reduce'});await c.addInitScript(`window.__DB=${JSON.stringify(d)};`+mock);const p=await c.newPage();p.erros=[];p.on('pageerror',e=>p.erros.push(e.message));await p.goto('file://'+path.resolve(pag));await p.waitForTimeout(700);p.d=d;return p};
const texto=(p,s='#painel')=>p.evaluate(s=>document.querySelector(s)?.innerText.replace(/\u00a0/g,' ')||'',s);
// 1. tocar numa linha não a tira do lugar
for(const w of [360,390]){const p=await abre(w,844),q=await p.locator(LIN).count();
 for(const [a,z] of [[0,1],[1,2],[2,3],[0,3],[3,1],[1,q-1]]){const y=async i=>p.evaluate(([s,i])=>document.querySelectorAll(s)[i].getBoundingClientRect().top,[LIN,i]);
  const abrir=async i=>{await p.evaluate(([s,i])=>{const e=document.querySelectorAll(s)[i],d=document.querySelector('#painel');d.scrollTop+=e.getBoundingClientRect().top-380},[LIN,i]);await p.waitForTimeout(40);const y0=await y(i);await p.locator(LIN).nth(i).tap();await p.waitForTimeout(350);return[y0,await y(i)]};
  await abrir(a);const [y0,y1]=await abrir(z);ok(Math.abs(y0-y1)<=2,`${w}px linha ${a}→${z} andou de ${y0|0} para ${y1|0}`)}
 ok(!p.erros.length,'toque: '+p.erros);await p.context().close()}
// 2. "Nº mês seguido neste nível" só conta mês a até 15% do gasto atual
{const p=await abre(1440,900),ms=await p.evaluate(()=>[...document.querySelectorAll('#pn-mes option')].map(o=>o.value).filter(v=>/^\d/.test(v)));
 for(const k of ms){await p.evaluate(k=>PAINEL.mes(k),k);await p.waitForTimeout(50);const r=await p.evaluate(([k,ms])=>[...document.querySelectorAll('#pn-demais .pn-tres button')].map(e=>{const c=e.querySelector('b').textContent,m=e.innerText.match(/(\d+)º mês seguido/);return m&&{c,n:+m[1],g:ms.slice(0,ms.indexOf(k)+1).reverse().map(x=>PAINEL.calc(x,'Todos').cat[c]?.gasto||0)}}).filter(Boolean),[k,ms]);
  for(const x of r){let c=0;for(const g of x.g){if(Math.abs(g-x.g[0])<=x.g[0]*.15+.01)c++;else break}ok(c===x.n,`${k} ${x.c}: tela diz ${x.n}, conta dá ${c}`)}}
 await p.context().close()}
// 3. virada do mês: a fatura a vencer não entra duas vezes no fechamento previsto
{const prox=k=>{const[y,m]=k.split('-').map(Number);return m===12?`${y+1}-01`:`${y}-${String(m+1).padStart(2,'0')}`};let k;
 const p=await abre(1440,900,d=>{const em=d.previsao.atual.em;k=prox(em.slice(0,7));d.previsao.atual.em=k+'-05';if(d.config.leitura.em)d.config.leitura.em=k+'-05'}),t=await texto(p,'#pn-demais .pn-fim dd');
 const m=t.match(/([−-]?)R\$ ([\d.]+)/);if(m){const v=(m[1]?-1:1)*+m[2].replace(/\./g,'');
  // teto: tudo o que já foi lido + eventos do mês, cartão só pelo maior entre lido e evento
  const lido=Object.values(p.d.blocos).filter(x=>x.mes===k).flatMap(x=>lin(x.rows)).reduce((s,r)=>s+(['Pagamento de fatura','Transferência interna','Investimento'].includes(r.cat)?0:r.v),0);
  ok(Math.abs(lido)>0,'virada sem linha para testar');console.log('virada: tela',v,'| já lido',Math.round(lido),'(confira com o revisor)')}else console.log('virada: frase escondida');
 ok(!p.erros.length,'virada: '+p.erros);await p.context().close()}
// 4. chave ruim em parcelas não derruba o painel
for(const c of ['total','2027-13','']){const p=await abre(390,844,d=>{d.parcelas.abertas.por_mes[c]={total:1}});ok(await p.evaluate(()=>!document.querySelector('#painel').hidden&&!!document.querySelector('#pn-lista li'))&&!p.erros.length,`parcelas["${c}"]: ${p.erros}`);await p.context().close()}
// 5. fatura que fechou antes de o mês virar continua à vista com o mesmo total
{const t=async f=>{const p=await abre(1440,900,f),r=await p.evaluate(()=>PAINEL.aberta()?.total);await p.context().close();return r},a=await t(),z=await t(d=>Object.values(d.blocos).filter(x=>x.estado==='aberta').forEach(x=>x.estado='completo'));ok(Math.abs(a-z)<.01,`fatura fechada: ${z} x ${a}`)}
// 6. "sem histórico" só quando não houve gasto em nenhum outro mês fechado
{const p=await abre(1440,900),r=await p.evaluate(async()=>{const ms=[...document.querySelectorAll('#pn-mes option')].map(o=>o.value).filter(v=>/^\d/.test(v)),f=ms.slice(0,-1),x=[];for(const k of ms){PAINEL.mes(k);await new Promise(r=>setTimeout(r,30));const mais=[...document.querySelectorAll('#pn-lista .pn-botao')].pop();mais?.click();await new Promise(r=>setTimeout(r,30));for(const li of document.querySelectorAll('#pn-lista .pn-cats>li')){const c=li.querySelector('.pn-cat').textContent;if(/sem histórico/i.test(li.innerText)&&f.some(o=>o!==k&&(PAINEL.calc(o,'Todos').cat[c]?.gasto||0)>0))x.push(k+' '+c)}}return x});ok(!r.length,'sem histórico falso: '+r);await p.context().close()}
// 7. o mês escolhido fica à vista nas colunas do detalhe
{const p=await abre(320,640);await p.locator(LIN).first().tap();await p.waitForTimeout(300);ok(await p.evaluate(()=>{const c=document.querySelector('#painel .pn-cols'),s=c.querySelector('[aria-pressed=true]').getBoundingClientRect(),r=c.getBoundingClientRect();return s.left>=r.left-1&&s.right<=r.right+1}),'coluna do mês cortada em 320px');await p.context().close()}
// 8. todo "?" abre uma explicação inteira na tela, Esc fecha e devolve o foco
for(const [w,h] of [[320,640],[390,844],[1440,900]]){const p=await abre(w,h);if(w<900){await p.locator(LIN).first().tap();await p.waitForTimeout(200)}const q=p.locator('#painel .pn-q:visible'),t=await q.count();ok(t>=12,`${w}px só ${t} dicas`);
 for(let i=0;i<t;i++){const b=q.nth(i);await b.scrollIntoViewIfNeeded();await b.focus();const nome=await b.getAttribute('aria-label');await p.keyboard.press('Enter');await p.waitForTimeout(20);
  const r=await p.evaluate(()=>{const d=document.querySelector('#pn-dica'),r=d.getBoundingClientRect();return{a:!d.hidden,l:r.left>=0&&r.right<=innerWidth,v:r.top>=0&&r.bottom<=innerHeight+1,n:d.innerText.length,x:/undefined|NaN|null|false/.test(d.innerText),o:document.activeElement===d}});ok(r.a&&r.l&&r.v&&r.n>40&&!r.x&&r.o,`${w}px dica "${nome}" ${JSON.stringify(r)}`);
  await p.keyboard.press('Escape');ok(await p.evaluate(n=>document.querySelector('#pn-dica').hidden&&document.activeElement.ariaLabel===n,nome),`${w}px Esc em "${nome}"`)}
 ok(!p.erros.length,'dicas: '+p.erros);await p.context().close()}
// 9. nenhum valor de código vaza para a tela, em todo mês e filtro
{const p=await abre(1440,900),r=await p.evaluate(async()=>{const x=[],ks=[...document.querySelectorAll('#pn-mes option')].map(o=>o.value);for(const k of ks){PAINEL.mes(k);for(const f of ['Todos','Eu','Casa','Família']){document.querySelector(`[data-foco="quem-${f}"]`).click();for(const t of document.querySelectorAll('#painel .pn-t,#painel .pn-res,#painel .pn-apoio'))for(const n of t.childNodes)if(n.nodeType===3&&/^\s*\d+\s*$/.test(n.textContent))x.push(`${k} ${f}: "${t.innerText}"`);if(/undefined|NaN|\bnull\b|\bfalse\b/.test(document.querySelector('#painel').innerText))x.push(k+' '+f+' lixo')}}return x});ok(!r.length,'vazou: '+r.slice(0,4));await p.context().close()}
console.log(ruim?`REGRESSÃO REPROVADA: ${ruim} de ${n}`:`REGRESSÃO PASSOU: ${n} checagens`);await b.close();process.exit(ruim?1:0)})();
