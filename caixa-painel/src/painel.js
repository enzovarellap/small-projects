// Painel: lê o que a página já tem em memória, calcula e desenha. Nunca grava. Nenhum valor mora aqui.
window.PAINEL=(()=>{
'use strict';
const raiz=document.getElementById('painel'),el=id=>document.getElementById('pn-'+id);
const NOMES=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const MES_OK=/^\d{4}-(0[1-9]|1[0-2])$/;
const NEUTRO=['Pagamento de fatura','Transferência interna','Investimento'],RENDA=['Salário','Outras entradas'],FAMILIA=['Kelly','Volta à família'];
const FILTROS={Todos:()=>true,Eu:q=>q==='Eu',Casa:q=>q==='Casa','Família':q=>q==='Kelly'||q==='Henrique'};
const SUJEITO={Eu:'você',Casa:'a casa','Família':'a família'};
/* de que cartão é cada fatura prevista: evento.conta → bloco.origem */
const CARTAO={'fatura-c6':'C6 Cartao','fatura-nubank':'Nubank Cartao','fatura-nubank-pj':'Nubank PJ','fatura-mp':'Mercado Pago'};
const PAGINAS=[['duvidas','Dúvidas','Perguntas que só você responde'],['contas','Contas','Vencidas, a vencer e pagas'],['previsao','Previsão','O saldo dia a dia, com cenários'],['dividas','Dívidas','O que está em aberto e a ordem de quitar'],['cartoes','Cartões','Faturas e parcelas'],['cortes','Cortes','Onde dá para gastar menos'],['casa','Casa e família','Quem entra com quanto'],['eu','Eu','Só os seus gastos'],['resumo','Resumo','Médias e comparação dos meses'],['explorar','Explorar','Cada compra, com busca'],['vidro','App de vidro','As cinco telas de antes']];
const mesa=matchMedia('(min-width:900px)'),calmo=matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- pequenas ferramentas ---------- */
const num=v=>Number.isFinite(+v)?+v:0,r2=v=>Math.round((v+Number.EPSILON*Math.sign(v))*100)/100;
const soma=a=>a.reduce((t,v)=>t+v,0),mediana=a=>{if(!a.length)return 0;const s=[...a].sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2};
const cheio=v=>Math.round(Math.abs(v)).toLocaleString('pt-BR');
const rs=v=>(v<0&&Math.round(-v)>0?'−':'')+'R$\u00a0'+cheio(v),dif=v=>(v<0?'−':'+')+'R$\u00a0'+cheio(v);
const centavos=v=>(v<0?'−':'')+'R$\u00a0'+Math.abs(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const dm=d=>d.slice(8)+'/'+d.slice(5,7),mais=(d,n)=>new Date(Date.parse(d)+n*864e5).toISOString().slice(0,10);
const proxMes=k=>mais(k+'-28',5).slice(0,7),fimMes=k=>mais(proxMes(k)+'-01',-1),cap=s=>s[0].toUpperCase()+s.slice(1);
const nomeMes=k=>NOMES[+k.slice(5)-1],curto=k=>cap(nomeMes(k)).slice(0,3),plural=(n,um,varios)=>`${n} ${n===1?um:varios}`;
/* cria elemento; todo texto entra como texto, nunca como marcação */
const h=(t,a,...f)=>{const e=document.createElement(t);for(const k in a||{}){const v=a[k];if(v==null||v===false)continue;if(k==='class')e.className=v;else if(k==='style')for(const p in v)e.style.setProperty(p,v[p]);else if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else e.setAttribute(k,v===true?'':v)}e.append(...f.flat().filter(x=>x!=null&&x!==false));return e};
const svg=(t,a,...f)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',t);for(const k in a)e.setAttribute(k,a[k]);e.append(...f);return e};
const icone=d=>svg('svg',{viewBox:'0 0 24 24','aria-hidden':'true'},svg('path',{d}));
const pct=(v,max)=>max>0?Math.max(0,Math.min(100,v/max*100)).toFixed(2)+'%':'0%';

/* ---------- dados ---------- */
let fonte=null,previsao=()=>null,D=null;
const E={mes:null,filtro:'Todos',ordem:'maiores',todas:false,cat:null,compras:false,rola:0};

const leDados=()=>{
  const f=fonte(),blocos=f.blocos||[],em=f.PV?.em||f.cfg?.leitura?.em||blocos.map(b=>b.lido||'').sort().pop()||f.hoje;
  const mE=em.slice(0,7),ini=blocos.map(b=>b.mes).filter(m=>MES_OK.test(m)&&m<=mE).sort()[0]||mE,meses=[];
  for(let k=ini;k<=mE;k=proxMes(k))meses.push(k);
  const entra=Object.fromEntries(meses.map(k=>[k,{renda:0,familia:0}])),linhas=[],abertas=[],futuros={};
  for(const b of blocos){
    const dentro=b.mes<=mE&&entra[b.mes],futura=MES_OK.test(b.mes)&&b.mes>mE&&b.tipo==='cartao'&&b.estado!=='falta';if(!dentro&&!futura)continue;
    if(futura)(futuros[b.mes]??=[]).push(b.estado);
    const destino=dentro?linhas:abertas;let total=0;
    for(const r of Object.values(b.rows||{})){
      const v=num(r.v);total+=v;if(NEUTRO.includes(r.cat))continue;
      if(RENDA.includes(r.cat)){if(dentro)dentro.renda+=v;continue}
      if(FAMILIA.includes(r.cat)){if(dentro)dentro.familia+=v;continue}
      destino.push({k:b.mes,cat:String(r.cat||'Outros'),loja:String(r.loja||r.desc||'Sem nome'),quem:String(r.quem||'Sem dono'),d:r.d||null,g:-v,origem:b.origem});
    }
    // fatura em que só o total é conhecido: a diferença entra em Outros
    if(b.estado==='so-total'){const g=r2(num(b.total)+total);if(Math.abs(g)>=.01)destino.push({k:b.mes,cat:'Outros',loja:'Sem detalhe',quem:'Sem dono',d:null,g,origem:b.origem})}
  }
  return{f,em,mE,meses,fechados:meses.filter(k=>k<mE),entra,linhas,abertas,futuros,indices:{}};
};
/* índice por filtro: categoria → mês → {total, lojas: loja → {total, maior compra}} */
const indexa=linhas=>{const I=new Map();for(const l of linhas){let c=I.get(l.cat);if(!c)I.set(l.cat,c=new Map());let m=c.get(l.k);if(!m)c.set(l.k,m={t:0,lojas:new Map()});m.t+=l.g;const j=m.lojas.get(l.loja)||{t:0,maior:0};j.t+=l.g;j.maior=Math.max(j.maior,l.g);m.lojas.set(l.loja,j)}return I};
const indice=f=>D.indices[f]??=indexa(D.linhas.filter(l=>FILTROS[f](l.quem)));
const gastoDe=(I,c,k)=>r2(I.get(c)?.get(k)?.t||0),lojaDe=(I,c,k,l)=>r2(I.get(c)?.get(k)?.lojas.get(l)?.t||0);
const outros=k=>D.fechados.filter(m=>m!==k);
const passou=(g,n)=>g-n>=100-1e-9&&g>=1.15*n-1e-9;
/* gasto, normal e se passou demais, para uma categoria num mês */
const base=(I,c,k)=>{const gasto=gastoDe(I,c,k),o=outros(k).map(m=>gastoDe(I,c,m));if(!o.length)return{gasto,normal:null,acima:0,demais:false,inedita:true};const normal=mediana(o);return{gasto,normal,acima:gasto-normal,demais:passou(gasto,normal),inedita:D.meses.every(m=>m===k||Math.abs(gastoDe(I,c,m))<.005)}};
const normalLoja=(I,c,k,l)=>mediana(outros(k).map(m=>lojaDe(I,c,m,l)));
const causaDe=(I,c,k)=>{let melhor=null,maior=-Infinity;for(const l of I.get(c)?.get(k)?.lojas.keys()||[]){const x=lojaDe(I,c,k,l)-normalLoja(I,c,k,l);if(x>maior+1e-9){maior=x;melhor=l}}return melhor};
const patamarDe=(I,c,k)=>{const i=D.meses.indexOf(k),antes=D.meses.slice(0,Math.max(0,i-2));if(antes.length<2)return false;const tres=[k,D.meses[i-1],D.meses[i-2]].map(m=>base(I,c,m));return tres.every(x=>x.demais)&&Math.min(...tres.map(x=>x.gasto))>=1.15*mediana(antes.map(m=>gastoDe(I,c,m)))-1e-9};
const unicaDe=(I,c,k,l,acima)=>{const v=I.get(c)?.get(k)?.lojas.get(l)?.maior||0;return v>=.6*acima-1e-9&&normalLoja(I,c,k,l)<=.1*v+1e-9?{loja:l,valor:r2(v)}:null};
const analisa=(I,c,k)=>{const x={...base(I,c,k),patamar:false,causa:null,unica:null};if(x.demais){x.patamar=patamarDe(I,c,k);x.causa=causaDe(I,c,k);if(!x.patamar&&x.causa!=null)x.unica=unicaDe(I,c,k,x.causa,x.acima)}return x};

const totaisDe=k=>{const I=indice('Todos'),saiu=r2(soma([...I.keys()].map(c=>gastoDe(I,c,k)))),renda=r2(D.entra[k].renda),familia=r2(D.entra[k].familia);return{renda,familia,saiu,sobrou:r2(renda+familia-saiu)}};
const mediaDe=f=>D.fechados.length?soma(D.fechados.map(f))/D.fechados.length:0;
const calc=(k,filtro='Todos')=>{
  const I=indice(filtro),cats=[...I.keys()];
  if(k==='media'){const t=D.fechados.map(totaisDe),m=q=>t.length?soma(t.map(x=>x[q]))/t.length:0,cat=Object.fromEntries(cats.map(c=>[c,{gasto:mediaDe(k=>gastoDe(I,c,k)),normal:null,acima:null,demais:false,patamar:false,causa:null,unica:null}]));
    return{totais:{renda:m('renda'),familia:m('familia'),saiu:m('saiu'),sobrou:m('sobrou')},saiu:soma(Object.values(cat).map(x=>x.gasto)),excesso:0,resto:0,cat}}
  const cat=Object.fromEntries(cats.map(c=>[c,analisa(I,c,k)])),v=Object.values(cat);
  return{totais:totaisDe(k),saiu:r2(soma(v.map(x=>x.gasto))),excesso:soma(v.filter(x=>x.demais).map(x=>x.acima)),resto:soma(v.filter(x=>!x.demais).map(x=>x.acima)),cat};
};
/* próxima fatura, aberta ou já fechada, no mês mais próximo, contra o normal de todos os meses fechados */
const aberta=()=>{const mes=Object.keys(D.futuros).sort()[0]||null;if(!mes)return{mes:null,fechada:false,total:0,cat:{}};const A=indexa(D.abertas.filter(l=>l.k===mes)),I=indice('Todos'),cat={};
  for(const c of new Set([...I.keys(),...A.keys()])){const gasto=gastoDe(A,c,mes),normal=mediana(D.fechados.map(m=>gastoDe(I,c,m)));cat[c]={gasto,normal,demais:D.fechados.length>0&&passou(gasto,normal)}}
  return{mes,fechada:!D.futuros[mes].includes('aberta'),total:r2(soma(Object.values(cat).map(x=>x.gasto))),cat}};
/* janela da previsão: até a véspera da primeira entrada depois de em+30 dias */
const janela=()=>{const P=previsao();if(!P)return null;const em=P.em,lim=mais(em,30),dias=Object.keys(P.S).filter(d=>d>=em).sort();if(!dias.length)return null;
  const ent=P.E.filter(e=>e.v>0&&!e.off&&e.d>lim).map(e=>e.d).sort()[0],fim=ent?mais(ent,-1):dias[dias.length-1],hoje=soma(P.E.filter(e=>!e.off&&e.d===em).map(e=>e.v)),serie=dias.filter(d=>d<=fim).map(d=>({d,v:r2(P.S[d]+(d===em?hoje:0))}));
  const contas=P.E.filter(e=>e.v<0&&!e.off&&e.d>=em&&e.d<=fim).sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0);
  // as contas que ele só paga às vezes, somadas à mesma série
  const vezes=P.E.filter(e=>e.v<0&&e.off&&e.d>=em&&e.d<=fim),menorDe=s=>s.reduce((a,b)=>b.v<a.v?b:a),comVezes=vezes.length?{nomes:[...new Set(vezes.map(e=>e.n))],menor:menorDe(serie.map(p=>({d:p.d,v:r2(p.v+soma(vezes.filter(e=>e.d<=p.d).map(e=>e.v)))})))}:null;
  return{em,fim,entrada:ent||null,serie,contas,comVezes,total:-soma(contas.map(e=>e.v)),negativo:serie.find(p=>p.v<0)||null,menor:menorDe(serie)}};
/* fechamento previsto do mês parcial: o que já foi lido mais o que falta. Da fatura entra só o que passa das linhas já lidas daquele cartão.
   Devolve null quando não dá para saber de que cartão é a fatura */
const fechamento=T=>{const PV=D.f.PV;if(!PV||!previsao()||PV.em!==D.em)return null;let v=T.sobrou;const fat={},fim=fimMes(D.mE);
  for(const e of D.f.evs(false)){if(!Number.isFinite(e.v))continue;
    if(e.tipo!=='fatura'){if(e.d>=D.em&&e.d<=fim)v+=e.v;continue}
    const m=String(e.id||'').match(/_(\d{4}-\d\d)$/),o=CARTAO[e.conta];if((m?m[1]:e.d.slice(0,7))!==D.mE)continue;
    if(!m||!o)return null;fat[o]=(fat[o]||0)-e.v}
  // cartão sem bloco no mês: nada foi lido dele, falta a fatura inteira
  for(const o in fat)v-=Math.max(0,fat[o]-soma(D.linhas.filter(l=>l.k===D.mE&&l.origem===o).map(l=>l.g)));
  return r2(v-num(PV.variavel_dia)*(+fim.slice(8)-+D.em.slice(8)))};

/* ---------- textos ---------- */
const parcial=()=>E.mes===D.mE,naMedia=()=>E.mes==='media';
const rotuloMes=k=>k==='media'?'Média':cap(nomeMes(k))+(D.meses.length>12?' '+k.slice(2,4):'');
const ate=()=>'até\u00a0'+dm(D.em);
/* patamar: conta só os meses seguidos a até 15% do gasto atual; se for só este, conta os meses acima do normal */
const nivel=(c,x)=>{const I=indice(E.filtro),i=D.meses.indexOf(E.mes),conta=f=>{let n=1;while(i-n>=0&&f(D.meses[i-n]))n++;return n},n=conta(m=>Math.abs(gastoDe(I,c,m)-x.gasto)<=.15*x.gasto);
  return n>1?`${n}º mês seguido`:`${conta(m=>base(I,c,m).demais)}º mês acima do normal`};
const motivo=(c,x)=>x.patamar?nivel(c,x):x.unica?`Pesou: ${x.unica.loja}, ${rs(x.unica.valor)}`:x.causa?`Pesou: ${x.causa}`:'';
const frase=R=>{
  const v=rs(R.saiu),s=SUJEITO[E.filtro],mes=naMedia()?'':nomeMes(E.mes),quando=`em ${mes}${parcial()?', '+ate():''}`,nada=Math.abs(R.saiu)<.5;
  if(naMedia())return s?`Em média ${s} gasta ${v} por mês.`:`Em média saem ${v} por mês.`;
  if(s)return`${cap(s)} ${nada?'não gastou nada':'gastou '+v} ${quando}.`;
  return nada?`Nenhum gasto ${quando}.`:`${cap(mes)} ${parcial()?'já levou':'levou'} ${v}.`;
};
const apoio=R=>{
  if(naMedia())return[`De ${nomeMes(D.fechados[0])} a ${nomeMes(D.fechados[D.fechados.length-1])}, ${plural(D.fechados.length,'mês fechado','meses fechados')}`];
  if(!outros(E.mes).length)return['Ainda não há outro mês fechado para saber o que é normal.'];
  const n=Object.values(R.cat).filter(x=>x.demais).length,tem=Math.round(Math.abs(R.resto))>0,resto=tem&&`${n?'As outras categorias, juntas, estão':'Somando tudo, está'} ${rs(Math.abs(R.resto))} ${R.resto<0?'abaixo':'acima'} do normal${parcial()?' até agora':''}.`;
  const q=dica('excesso','Acima do normal',oNormal(),'Entra aqui a categoria que passou do normal dela em pelo menos R$\u00a0100 e 15%.',n>0&&'A parte laranja da barra é esse excesso dentro de tudo que saiu.',resto);
  return n?[h('span',null,h('strong',{class:'pn-aceso'},rs(R.excesso)),` acima do normal em ${plural(n,'categoria','categorias')}`),q]:[h('span',null,'Nada passou muito do normal'),q];
};

/* ---------- dica "?": o que é o número e como se chega nele ---------- */
const caixa=el('dica');let donoDica=null;
const fechaDica=volta=>{if(caixa.hidden)return;const c=donoDica;caixa.hidden=true;donoDica=null;const b=achaFoco(c);b?.setAttribute('aria-expanded','false');if(volta)b?.focus({preventScroll:true})};
const abreDica=(chave,titulo,textos)=>{
  if(donoDica===chave)return fechaDica(1);fechaDica();
  const b=achaFoco(chave);donoDica=chave;b.setAttribute('aria-expanded','true');
  caixa.replaceChildren(h('p',{class:'pn-dica-t',id:'pn-dica-t'},titulo),...textos.filter(Boolean).map(x=>h('p',null,x)));caixa.hidden=false;
  // fica embaixo do "?"; se não couber na tela, em cima. Nunca sai pelos lados
  const r=b.getBoundingClientRect(),w=raiz.clientWidth,q=caixa.getBoundingClientRect(),pe=mesa.matches?raiz.clientHeight:el('pe').getBoundingClientRect().top;
  const cima=r.bottom+q.height+8>pe&&r.top-q.height>baseTopo();
  caixa.style.left=Math.max(12,Math.min(r.left+r.width/2-32,w-q.width-12))+'px';caixa.style.top=raiz.scrollTop+(cima?r.top-q.height+6:r.bottom-6)+'px';
  caixa.focus({preventScroll:true});
};
const dica=(id,titulo,...textos)=>h('button',{type:'button',class:'pn-q','data-foco':'dica-'+id,'aria-label':'O que é: '+titulo,'aria-haspopup':'dialog','aria-expanded':'false',onclick:e=>{e.stopPropagation();abreDica('dica-'+id,titulo,textos)}},h('span',{'aria-hidden':'true'},'?'));
caixa.addEventListener('keydown',e=>{if(e.key==='Escape'||e.key==='Tab'){e.preventDefault();fechaDica(1)}});
raiz.addEventListener('pointerdown',e=>{if(!caixa.contains(e.target)&&!e.target.closest('.pn-q'))fechaDica()});
const titulo=(id,texto,...d)=>h('div',{class:'pn-t'},h('h2',{id,tabindex:'-1'},texto),...d);
const oNormal=()=>{const n=outros(E.mes).length;return n?`Normal é o valor do meio (mediana) ${n===1?'do outro mês fechado':`dos outros ${n} meses fechados`}. Um mês fora da curva quase não mexe nele.`:'Ainda não há outro mês fechado para saber o que é normal.'};
const SO_ATE=()=>parcial()?`${cap(nomeMes(E.mes))} só tem dados ${ate()}.`:naMedia()?`Aqui é a média de ${plural(D.fechados.length,'mês fechado','meses fechados')}.`:'';
const CARTAO_MES='Compra no cartão conta no mês da fatura, não no dia da compra.';

/* ---------- topo e navegação ---------- */
const link=([p,t],f={})=>h('a',{href:'#'+p,...f},t);
const paginas=()=>PAGINAS.filter(p=>p[0]!=='vidro'||previsao());
const nDuvidas=()=>D.f.abertas||0;
const conta=()=>nDuvidas()?h('span',{class:'pn-n'},nDuvidas(),h('span',{class:'pn-so'},nDuvidas()===1?' pergunta espera você':' perguntas esperam você')):null;
const desenhaTopo=()=>{
  el('lido').textContent='Lido '+ate();
  const ks=[...D.meses,...(D.fechados.length?['media']:[])],i=ks.indexOf(E.mes),sel=el('mes');
  sel.replaceChildren(...ks.map(k=>h('option',{value:k},rotuloMes(k))));sel.value=E.mes;
  // aria-disabled em vez de disabled, para o foco não sumir ao chegar na ponta
  el('antes').setAttribute('aria-disabled',i<=0);el('depois').setAttribute('aria-disabled',i>=ks.length-1);
  el('abas').replaceChildren(...ks.map(k=>h('button',{type:'button','data-foco':'aba-'+k,'aria-pressed':String(k===E.mes),onclick:()=>trocaMes(k)},rotuloMes(k))));
  el('quem').replaceChildren(...Object.keys(FILTROS).map(f=>h('button',{type:'button','data-foco':'quem-'+f,'aria-pressed':String(f===E.filtro),onclick:()=>{E.filtro=f;E.compras=false;desenha();fala()}},f)));
  el('links').replaceChildren(...paginas().map(p=>{const a=link(p,{'data-foco':'link-'+p[0]});if(p[0]==='duvidas'&&nDuvidas())a.append(conta());return a}));
};
const ICONES={painel:'M4 19V11M10 19V5M16 19v-6M21 19H3',contas:'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',explorar:'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l5 5',duvidas:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1.9-1.1 1.8M12 16.6v.2',mais:'M4 7h16M4 12h16M4 17h16'};
const desenhaPe=()=>el('pe').replaceChildren(
  h('a',{href:'#','aria-current':'page','data-foco':'pe-painel',onclick:e=>{e.preventDefault();raiz.scrollTo({top:0,behavior:rolagem()})}},icone(ICONES.painel),'Painel'),
  ...['contas','explorar','duvidas'].map(p=>h('a',{href:'#'+p,'data-foco':'pe-'+p},icone(ICONES[p]),PAGINAS.find(x=>x[0]===p)[1],p==='duvidas'&&conta())),
  h('button',{type:'button','data-foco':'pe-mais','aria-haspopup':'dialog',onclick:abreFolha},icone(ICONES.mais),'Mais'));
const itemPagina=p=>h('li',null,h('a',{href:'#'+p[0]},h('b',null,p[1]),p[0]==='duvidas'&&conta(),h('span',{class:'pn-sub'},p[2])));
const desenhaMais=()=>el('mais').replaceChildren(h('h2',{id:'pn-h-mais'},'Continuar em'),h('ul',null,paginas().map(p=>h('li',null,link(p),p[0]==='duvidas'&&conta()))));

/* ---------- folha "Mais": o voltar do celular fecha, Esc também ---------- */
const folha=el('folha');
const abreFolha=()=>{
  const na=['contas','explorar','duvidas'];
  folha.replaceChildren(h('div',{class:'pn-folha-topo'},h('h2',{id:'pn-h-folha'},'Mais páginas'),h('button',{type:'button',class:'pn-fecha','aria-label':'Fechar',onclick:fechaFolha},icone('M6 6l12 12M18 6L6 18'))),h('ul',null,paginas().filter(p=>!na.includes(p[0])).map(itemPagina)));
  folha.showModal();try{history.pushState({folha:1},'')}catch{}
};
const fechaFolha=()=>{if(!folha.open)return;folha.close();if(history.state?.folha)try{history.back()}catch{}};
folha.addEventListener('cancel',e=>{e.preventDefault();fechaFolha()});
folha.addEventListener('close',()=>raiz.querySelector('[data-foco="pe-mais"]')?.focus({preventScroll:true}));
folha.addEventListener('click',e=>{if(e.target===folha)return fechaFolha();const a=e.target.closest('a');if(!a||e.ctrlKey||e.metaKey||e.shiftKey)return;
  // a entrada da folha no histórico vira a página nova, para um só voltar trazer ao painel
  if(history.state?.folha){e.preventDefault();folha.close();location.replace(location.href.split('#')[0]+a.getAttribute('href'))}else folha.close()});
folha.addEventListener('keydown',e=>{if(e.key!=='Tab')return;const f=[...folha.querySelectorAll('a,button')],i=f.indexOf(document.activeElement);if(e.shiftKey&&i<=0){e.preventDefault();f[f.length-1].focus()}else if(!e.shiftKey&&i===f.length-1){e.preventDefault();f[0].focus()}});
addEventListener('popstate',()=>{if(folha.open&&!history.state?.folha)folha.close()});

/* ---------- 2, 3 e 4: achado, alerta e a conta ---------- */
let acendeu=false;
const desenhaAchado=(R,J)=>{
  const T=R.totais,p=parcial(),aceso=R.excesso>0&&R.saiu>0;
  const linha=(q,op,nome,...d)=>h('div',{class:'pn-l pn-l-'+q},h('dt',null,h('span',{class:'pn-op','aria-hidden':'true'},op),h('span',{class:'pn-l-nome'},nome),dica(q,nome,...d)),h('dd',{'data-num':q,class:q==='sobrou'&&Math.round(T[q])<0?'pn-neg':null},rs(q==='sobrou'?Math.abs(T[q]):T[q])));
  el('achado').replaceChildren(
    h('h1',{id:'pn-h1',tabindex:'-1'},frase(R)),
    h('div',{class:'pn-apoio'},...apoio(R)),
    !aceso?'':h('div',{class:'pn-brasa'+(acendeu?'':' pn-acende'),'aria-hidden':'true'},h('i',{style:{width:pct(R.saiu-R.excesso,R.saiu)}}),h('b',{style:{width:pct(R.excesso,R.saiu)}})),
    J?h('button',{type:'button',class:'pn-alerta','data-foco':'alerta',onclick:()=>vaiPara('pn-h-vem')},h('span',null,...(J.negativo?['Saldo previsto ',h('strong',{class:'pn-neg'},'negativo'),' em ',h('strong',null,dm(J.negativo.d))]:['Menor saldo previsto: ',h('strong',null,rs(J.menor.v)),` em ${dm(J.menor.d)}`])),icone('M9 5l7 7-7 7')):'',
    h('div',{class:'pn-conta'},E.filtro!=='Todos'&&h('p',{class:'pn-sub'},'De todos, não só do filtro'),
      h('dl',null,
        linha('renda','','Renda','O que entrou para você: salário e outras entradas.','Não conta dinheiro da família nem transferência entre suas contas.',SO_ATE()),
        linha('familia','+','Veio da família','O que a família mandou menos o que você devolveu.',p&&Math.abs(T.familia)<.5?`Nada entrou ${ate()}.`:SO_ATE()),
        linha('saiu','−','Saiu','Todos os gastos, da conta e do cartão. Estorno abate.',CARTAO_MES+' Pagar a fatura não conta de novo, e investimento não é gasto.',SO_ATE()),
        linha('sobrou','=',T.sobrou<0&&Math.round(-T.sobrou)>0?'Faltou':'Sobrou',`Renda + família − saiu: ${rs(T.renda)} ${T.familia<0?'−':'+'} ${rs(Math.abs(T.familia))} − ${rs(T.saiu)}.`,T.sobrou<0?'Saiu mais do que entrou.':'Entrou mais do que saiu.','Os valores aparecem em reais inteiros, então a soma pode variar R$\u00a01.',SO_ATE()))));
  if(aceso)acendeu=true;
};

/* ---------- 5: onde foi demais ---------- */
const fimDoMes=T=>{
  const meta=num(D.f.cfg?.metas?.sobra),dist=v=>meta&&(v<meta?`Sua meta é sobrar ${rs(meta)} por mês. Faltam ${rs(meta-v)}.`:`Sua meta é sobrar ${rs(meta)} por mês. Está ${rs(v-meta)} acima.`);
  const linha=(nome,v,...d)=>h('dl',{class:'pn-fim'},h('dt',null,nome,dica('fim',nome,...d)),h('dd',{class:Math.round(v)<0?'pn-neg':null},rs(v)));
  if(!parcial())return meta?linha(T.sobrou<meta?'Faltou para a meta':'Passou da meta',Math.abs(T.sobrou-meta),`Sua meta é sobrar ${rs(meta)} por mês.`,`${cap(nomeMes(E.mes))} fechou em ${rs(T.sobrou)}.`):null;
  const v=fechamento(T),dia=dm(fimMes(D.mE));if(v==null)return null;
  return linha('Sobra prevista em '+dia,v,`O que já entrou e saiu, mais o que está previsto até ${dia}. Da fatura entra só o que falta.`,diaADia(),'Não conta o que a família ainda mandar.',dist(v));
};
const desenhaDemais=R=>{
  const s=el('demais');s.hidden=naMedia();if(s.hidden)return s.replaceChildren();
  const L=Object.entries(R.cat).filter(([,x])=>x.demais).sort((a,b)=>b[1].acima-a[1].acima),fim=fimDoMes(R.totais),resto=L.slice(3);
  s.replaceChildren(titulo('pn-h-demais','Onde foi demais',L.length>0&&dica('demais','Onde foi demais','As categorias que mais passaram do seu normal. O valor laranja é só o que passou.',oNormal(),'“Pesou” mostra a compra ou a loja que mais puxou para cima. Ela pode ser maior que o valor laranja, porque parte dela cabia no normal.','“3º mês seguido” quer dizer que há 3 meses o gasto fica perto desse valor.')),
    L.length?h('ul',{class:'pn-tres'},L.slice(0,3).map(([c,x])=>h('li',null,h('button',{type:'button','data-foco':'demais-'+c,onclick:()=>abreCategoria(c)},h('b',null,c),h('span',{class:'pn-aceso pn-v'},dif(x.acima)),h('span',{class:'pn-sub'},motivo(c,x)))))):h('p',{class:'pn-sub'},outros(E.mes).length?'Nada passou muito do normal neste mês.':'Ainda não há outro mês fechado para comparar.'),
    resto.length?h('button',{type:'button',class:'pn-resto','data-foco':'resto',onclick:()=>{E.ordem='acima';desenha();vaiPara('pn-h-lista')}},`E mais ${resto.length}, somando `,h('span',{class:'pn-aceso'},rs(soma(resto.map(([,x])=>x.acima)))),icone('M9 5l7 7-7 7')):'',
    fim||'');
};

/* ---------- 6: o que vem aí ---------- */
const grafico=J=>{
  const n=J.serie.length-1,vs=J.serie.map(p=>p.v),hi=Math.max(0,...vs),lo=Math.min(0,...vs),alt=(hi-lo)||1,x=i=>n?i/n*100:0,y=v=>(hi-v)/alt*100;
  // saldo muda em degraus: o valor do dia vale até o dia seguinte
  const d=J.serie.map((p,i)=>i?`H${x(i).toFixed(2)}V${y(p.v).toFixed(2)}`:`M0 ${y(p.v).toFixed(2)}`).join(''),zero=y(0).toFixed(2),area=`${d}V${zero}H0Z`;
  const im=J.serie.indexOf(J.menor),xm=x(im),lado=xm>55?'dir':'esq',corte=(id,a,b)=>svg('clipPath',{id},svg('rect',{x:-2,y:a,width:104,height:Math.max(0,b-a)}));
  const fig=svg('svg',{viewBox:'0 0 100 100',preserveAspectRatio:'none',role:'img','aria-label':`Saldo previsto dia a dia, de ${dm(J.em)} a ${dm(J.fim)}. Começa em ${rs(vs[0])}.${J.negativo?` Fica negativo em ${dm(J.negativo.d)}.`:''} O ponto mais baixo é ${rs(J.menor.v)}, em ${dm(J.menor.d)}.`},
    svg('defs',{},corte('pn-c1',-5,+zero),corte('pn-c2',+zero,105)),
    svg('path',{d:area,class:'pn-a1','clip-path':'url(#pn-c1)'}),svg('path',{d:area,class:'pn-a2','clip-path':'url(#pn-c2)'}),
    svg('line',{x1:0,x2:100,y1:zero,y2:zero,class:'pn-zero'}),
    svg('path',{d,class:'pn-s1','clip-path':'url(#pn-c1)'}),svg('path',{d,class:'pn-s2','clip-path':'url(#pn-c2)'}));
  const pos=(a,b)=>({left:a.toFixed(2)+'%',top:b.toFixed(2)+'%'});
  const neg=J.negativo,xn=neg?x(J.serie.indexOf(neg)):0;
  return h('div',{class:'pn-graf'},h('div',{class:'pn-tela'},fig,
      h('span',{class:'pn-gz','aria-hidden':'true',style:{top:zero+'%'}},'zero'),
      neg&&h('i',{class:'pn-pt pn-pt-neg','aria-hidden':'true',style:pos(xn,+zero)}),
      h('i',{class:'pn-pt'+(J.menor.v<0?' pn-pt-neg':''),'aria-hidden':'true',style:pos(xm,y(J.menor.v))}),
      h('span',{class:'pn-menor pn-'+lado,'aria-hidden':'true',style:pos(xm,y(J.menor.v))},h('b',null,rs(J.menor.v)),' em '+dm(J.menor.d))),
    h('div',{class:'pn-eixo','aria-hidden':'true'},h('span',null,`${dm(J.em)}, ${rs(vs[0])}`),h('span',null,dm(J.fim))));
};
const textoVem=J=>J.negativo?`Negativo em ${dm(J.negativo.d)}. Chega a ${rs(J.menor.v)} em ${dm(J.menor.d)}.`:`Não fica negativo. O menor é ${rs(J.menor.v)}, em ${dm(J.menor.d)}.`;
const nomesVezes=J=>J.comVezes.nomes.length>2?'as contas de às vezes':J.comVezes.nomes.join(' e ');
const diaADia=()=>{const v=num(D.f.PV?.variavel_dia);return v>0&&`Também desconta ${rs(v)} por dia de Pix e débito, que é a sua média.`};
const dicaVem=J=>dica('vem','Saldo previsto',`Saldo lido em ${dm(J.em)}, menos as contas e mais as entradas previstas, até ${dm(J.fim)}, ${J.entrada?'véspera de entrar dinheiro':'último dia calculado'}.`,diaADia(),'Não conta dinheiro da família.',J.comVezes&&`A linha não inclui ${nomesVezes(J)}, que você só paga às vezes. O segundo valor mostra o saldo se pagar.`);
const textoVezes=J=>`Com ${nomesVezes(J)}: ${rs(J.comVezes.menor.v)}.`;
const linhaConta=e=>h('li',null,h('span',{class:'pn-d'},dm(e.d)),h('span',{class:'pn-nome2'},e.n,(e.est||e.m)&&h('span',{class:'pn-sub'},[e.m&&'venceu em '+dm(e.m),e.est&&'valor estimado'].filter(Boolean).join(', '))),h('span',{class:'pn-v'},rs(-e.v)));
const desenhaVem=J=>{
  const A=aberta(),p=Object.entries(A.cat).filter(([,x])=>x.demais).sort((a,b)=>(b[1].gasto-b[1].normal)-(a[1].gasto-a[1].normal));
  const partes=[h('div',{class:'pn-h'},titulo('pn-h-vem','O que vem aí',J&&dicaVem(J)),h('a',{href:'#previsao','data-foco':'previsao'},'Previsão'))];
  if(!J)partes.push(h('p',{class:'pn-sub'},'Ainda não há previsão de saldo calculada. O resto do painel não depende dela.'));
  else partes.push(h('p',{class:'pn-texto'},textoVem(J)),J.comVezes&&h('p',{class:'pn-texto'},textoVezes(J)),grafico(J),
    J.contas.length?h('div',{class:'pn-bloco'},h('div',{class:'pn-h3'},h('div',{class:'pn-t'},h('h3',null,'Próximas contas'),dica('contas','Próximas contas',`Tudo que vence até ${dm(J.fim)} soma ${rs(J.total)}. A lista mostra as ${Math.min(4,J.contas.length)} primeiras.`,J.contas.some(e=>/fatura/i.test(e.n))&&'Já inclui a fatura do cartão.')),h('p',{class:'pn-sub'},`${rs(J.total)} até ${dm(J.fim)}`)),h('ul',{class:'pn-contas'},J.contas.slice(0,4).map(linhaConta)),J.contas.length>4&&h('p',{class:'pn-sub'},`E mais ${J.contas.length-4}`)):'');
  if(A.mes)partes.push(h('div',{class:'pn-bloco'},h('div',{class:'pn-t'},h('h3',null,`Fatura de ${nomeMes(A.mes)}${A.fechada?'':' até agora'}: ${rs(A.total)}`),dica('fatura','Fatura de '+nomeMes(A.mes),A.fechada?'Soma dos cartões que já fecharam.':'O que já foi lançado nos cartões. Ainda pode subir até fechar.',p.length>0&&'As categorias listadas já passaram do normal de um mês inteiro. Em laranja, quanto passou.')),
    p.length?h('ul',{class:'pn-contas pn-fat'},p.map(([c,x])=>h('li',null,h('span',{class:'pn-nome2'},c),h('span',{class:'pn-aceso pn-v'},dif(x.gasto-x.normal)),h('span',{class:'pn-v'},rs(x.gasto))))):D.fechados.length?h('p',{class:'pn-sub'},'Nada acima do normal.'):'',
    ));
  el('vem').replaceChildren(...partes.filter(Boolean));
};

/* ---------- 7: para onde foi o dinheiro ---------- */
const barra=(x,max)=>{const g=Math.max(0,x.gasto),n=x.normal;return h('span',{class:'pn-bar','aria-hidden':'true'},h('i',{style:{width:pct(x.demais?Math.min(g,n):g,max)}}),x.demais&&h('b',{style:{left:pct(n,max),width:pct(g-n,max)}}),n!=null&&n>0&&h('u',{style:{left:pct(n,max)}}))};
/* sem gasto no mês, a categoria sai da lista; só fica a que está aberta no celular, para não sumir debaixo do dedo */
const listaDe=R=>Object.entries(R.cat).filter(([c,x])=>Math.abs(x.gasto)>=.005||!mesa.matches&&c===E.cat).sort((a,b)=>E.ordem==='acima'&&!naMedia()?b[1].acima-a[1].acima:b[1].gasto-a[1].gasto||a[0].localeCompare(b[0]));
const escolhida=(R,L)=>{if(E.cat&&(mesa.matches?R.cat[E.cat]:L.some(([c])=>c===E.cat)))return E.cat;if(!mesa.matches||!L.length)return null;const d=L.filter(([,x])=>x.demais).sort((a,b)=>b[1].acima-a[1].acima)[0];return(d||[...L].sort((a,b)=>b[1].gasto-a[1].gasto)[0])[0]};
const linhaCat=([c,x],R,max,aberto)=>{
  const novo=!naMedia()&&x.inedita&&x.gasto>0&&outros(E.mes).length>0,mostra=x.demais||E.ordem==='acima'&&!naMedia();
  const extra=mostra&&Math.round(Math.abs(x.acima))>0?h('span',{class:'pn-dif'+(x.demais?' pn-aceso':'')},dif(x.acima)):novo?h('span',{class:'pn-dif'},'sem histórico'):h('span',{class:'pn-dif'});
  return h('li',{class:aberto?'pn-on':null,'data-cat':c},h('button',{type:'button','data-foco':'cat-'+c,...(mesa.matches?{'aria-pressed':String(aberto)}:{'aria-expanded':String(aberto)}),onclick:()=>tocaCategoria(c)},
    h('span',{class:'pn-cat'},c),barra(x,max),h('span',{class:'pn-v'},rs(x.gasto)),extra,h('span',{class:'pn-pct'},R.saiu>0?Math.round(Math.max(0,x.gasto)/R.saiu*100)+'%':''),x.normal>0&&h('span',{class:'pn-so'},`, normal ${rs(x.normal)}`)));
};
const desenhaLista=R=>{
  const L=listaDe(R),aberto=escolhida(R,L),max=Math.max(1,...L.map(([,x])=>Math.max(x.gasto,x.normal||0))),resta=L.length-8;
  if(aberto&&L.findIndex(([c])=>c===aberto)>7)E.todas=true;
  const ul=h('ul',{class:'pn-cats'},(E.todas?L:L.slice(0,8)).map(l=>linhaCat(l,R,max,l[0]===aberto)));
  const ordem=(v,t)=>h('button',{type:'button','data-foco':'ordem-'+v,'aria-pressed':String(E.ordem===v),onclick:()=>{E.ordem=v;desenha()}},t);
  const n=outros(E.mes).length;
  el('lista').replaceChildren(
    h('div',{class:'pn-h'},titulo('pn-h-lista','Para onde foi o dinheiro',dica('lista','Como ler a lista',naMedia()?'A barra é a média por mês de cada categoria.':'A barra é quanto saiu. O traço branco é o seu normal. O laranja é o que passou dele.',!naMedia()&&oNormal(),'A porcentagem é a parte daquela categoria em tudo que saiu.',CARTAO_MES)),!naMedia()&&n>0&&h('div',{class:'pn-ordem',role:'group','aria-label':'Ordem da lista'},ordem('maiores','Maiores'),ordem('acima','Acima do normal'))),
    L.length?h('div',{class:'pn-cab','aria-hidden':'true'},h('span',null,'Categoria'),h('span'),h('span',null,naMedia()?'Média':'Gasto'),h('span',null,naMedia()?'':'Acima'),h('span',null,'Parte')):h('p',{class:'pn-sub'},'Nenhum gasto aqui. Escolha outro mês ou outra pessoa.'),
    ul,resta>0?h('button',{type:'button',class:'pn-botao','data-foco':'todas','aria-expanded':String(E.todas),onclick:()=>{E.todas=!E.todas;if(!E.todas&&!mesa.matches)E.cat=null;desenha()}},E.todas?'Mostrar menos':`Mostrar mais ${resta}`):'');
  const det=el('detalhe'),miolo=aberto?detalhe(aberto,R):null;
  det.hidden=!mesa.matches||!miolo;det.replaceChildren(...(mesa.matches&&miolo?miolo:[]));
  if(!mesa.matches&&miolo)ul.querySelector('.pn-on').append(h('div',{class:'pn-dentro',role:'region','aria-label':'Detalhe de '+aberto},miolo));
};

/* ---------- 8: detalhe da categoria ---------- */
const colunas=(c,x,I)=>{
  const g=D.meses.map(k=>gastoDe(I,c,k)),linha=naMedia()?x.gasto:x.normal,max=Math.max(1,...g,linha);
  return h('div',{class:'pn-cols',role:'group','aria-label':`${c}, mês a mês`,style:{'--linha':(linha/max).toFixed(4)}},
    linha>0&&h('span',{class:'pn-cl','aria-hidden':'true'}),
    D.meses.map((k,i)=>{const on=k===E.mes,v=Math.max(0,g[i]);return h('button',{type:'button','data-foco':'col-'+k,'aria-pressed':String(on),'aria-label':`${cap(nomeMes(k))}: ${rs(g[i])}${k===D.mE?', '+ate():''}`,onclick:()=>ancora('col-'+k,()=>trocaMes(k,1))},
      h('span',{class:'pn-cv'},cheio(g[i])),h('span',{class:'pn-ct'},h('span',{class:'pn-ch',style:{height:pct(v,max)}},on&&x.demais&&h('b',{style:{height:pct(x.acima,x.gasto)}}))),h('span',{class:'pn-cm'},curto(k)))}));
};
const lojasDe=(c,I)=>{
  const t=new Map(),ks=naMedia()?D.fechados:[E.mes];for(const k of ks)for(const l of I.get(c)?.get(k)?.lojas.keys()||[])t.set(l,(t.get(l)||0)+lojaDe(I,c,k,l)/ks.length);
  return[...t].map(([l,g])=>({l,g,dif:naMedia()?null:g-normalLoja(I,c,E.mes,l)})).filter(o=>Math.abs(o.g)>=.01).sort((a,b)=>b.g-a.g);
};
const comprasDe=c=>D.linhas.filter(l=>l.cat===c&&FILTROS[E.filtro](l.quem)&&(naMedia()?l.k<D.mE:l.k===E.mes)).sort((a,b)=>b.g-a.g||(a.d<b.d?1:-1));
const linhaCompra=l=>h('li',null,h('span',{class:'pn-d'},l.d?dm(l.d):'sem dia'),h('span',{class:'pn-nome2'},l.loja,h('span',{class:'pn-sub'},l.quem)),h('span',{class:'pn-v'},centavos(l.g)));
const resumoCat=x=>[h('span',null,h('strong',null,rs(x.gasto)),naMedia()?' por mês':h('span',null,` em ${nomeMes(E.mes)}, `,x.inedita?'sem histórico':'normal '+rs(x.normal||0))),dica('cat','Gasto e normal',naMedia()?SO_ATE():x.inedita?'Não houve gasto nesta categoria em outro mês, então não há normal para comparar.':oNormal(),!naMedia()&&!x.inedita&&!(x.normal>0)&&'Deu R$\u00a00 porque ela não aparece na maioria dos meses.',(naMedia()?x.gasto:x.normal)>0&&'Nas colunas, o tracejado é esse valor.','Toque numa coluna para mudar o mês.',`${cap(nomeMes(D.mE))} só tem dados ${ate()}.`)];
const detalhe=(c,R)=>{
  const x=R.cat[c],I=indice(E.filtro),lojas=lojasDe(c,I),comp=comprasDe(c);
  return[
    mesa.matches&&h('h2',{id:'pn-h-det',tabindex:'-1'},c),
    h('div',{class:'pn-res'},resumoCat(x)),x.demais&&h('p',{class:'pn-sub'},h('span',{class:'pn-aceso'},dif(x.acima)),motivo(c,x)&&'. '+motivo(c,x)),
    colunas(c,x,I),
    lojas.length?h('div',{class:'pn-bloco'},h('div',{class:'pn-h3'},h('div',{class:'pn-t'},h('h3',null,'Lojas'),dica('lojas','Lojas',naMedia()?'Quanto saiu em cada loja, em média por mês.':'À direita, quanto saiu em cada loja no mês. Ao lado, a diferença para o normal daquela loja.'))),h('ul',{class:'pn-contas pn-lojas'},lojas.slice(0,6).map(o=>h('li',null,h('span',{class:'pn-nome2'},o.l),o.dif!=null&&Math.round(Math.abs(o.dif))>0?h('span',{class:'pn-v '+(x.demais&&o.l===x.causa?'pn-aceso':'pn-apagado')},dif(o.dif)):h('span'),h('span',{class:'pn-v'},rs(o.g))))),lojas.length>6&&h('p',{class:'pn-sub'},`E mais ${plural(lojas.length-6,'loja','lojas')}, ${rs(soma(lojas.slice(6).map(o=>o.g)))}.`)):'',
    comp.length?h('div',{class:'pn-bloco'},h('div',{class:'pn-t'},h('h3',null,'Maiores compras'),dica('compras','Datas das compras','A data é a do dia da compra.',CARTAO_MES+' Por isso pode aparecer uma data de antes, principalmente em parcela.')),h('ul',{class:'pn-contas'},comp.slice(0,E.compras?(naMedia()?40:comp.length):8).map(linhaCompra)),
      comp.length>8&&h('button',{type:'button',class:'pn-botao','data-foco':'compras','aria-expanded':String(E.compras),onclick:()=>{E.compras=!E.compras;desenha()}},E.compras?'Mostrar menos':`Mostrar mais ${Math.min(comp.length,naMedia()?40:comp.length)-8}`)):h('p',{class:'pn-sub'},'Nenhuma compra nesta categoria neste mês.')
  ].filter(Boolean);
};

/* ---------- 9, 10 e 11 ---------- */
const desenhaMeses=()=>{
  const T=D.meses.map(k=>({k,...totaisDe(k)})),max=Math.max(1,...T.map(t=>Math.max(t.renda+t.familia,t.saiu)));
  el('meses').replaceChildren(titulo('pn-h-meses','Mês a mês',dica('meses','Mês a mês','Entrou é renda mais família. O valor à direita é o que sobrou; vermelho é o que faltou.',`${cap(nomeMes(D.mE))} só tem dados ${ate()}.`,'Toque num mês para abrir o painel nele.')),h('p',{class:'pn-sub pn-chave'},h('i',{class:'pn-k-ent','aria-hidden':'true'}),'Entrou ',h('i',{class:'pn-k-sai','aria-hidden':'true'}),'Saiu'),
    h('ul',{class:'pn-mm'},T.map(t=>{const ent=t.renda+t.familia;return h('li',null,h('button',{type:'button','data-foco':'mm-'+t.k,'aria-pressed':String(t.k===E.mes),onclick:()=>{trocaMes(t.k);raiz.scrollTo({top:0,behavior:rolagem()})}},
      h('span',{class:'pn-mn'},curto(t.k),t.k===D.mE&&h('span',{class:'pn-sub'},ate())),
      h('span',{class:'pn-par'},h('span',{class:'pn-so'},'entrou '),h('span',{class:'pn-fio pn-k-ent'},h('i',{style:{width:pct(ent,max)}}),h('em',null,cheio(ent))),h('span',{class:'pn-so'},', saiu '),h('span',{class:'pn-fio pn-k-sai'},h('i',{style:{width:pct(t.saiu,max)}}),h('em',null,cheio(t.saiu)))),
      h('span',{class:'pn-v'+(Math.round(t.sobrou)<0?' pn-neg':'')},h('span',{class:'pn-so'},t.sobrou<0?'faltou ':'sobrou '),rs(t.sobrou))))})));
};
const desenhaParcelas=()=>{
  const p=D.f.parc?.por_mes||{},L=Object.keys(p).filter(k=>MES_OK.test(k)&&k>D.mE&&num(p[k]?.total)>0).sort().map(k=>[k,num(p[k].total)]),max=Math.max(1,...L.map(l=>l[1])),duv=Object.keys(D.f.parc?.em_duvida||{}).length;
  el('parc').replaceChildren(titulo('pn-h-parc','Já comprometido',L.length>0&&dica('parc','Já comprometido','Parcelas de compras que você já fez e que ainda vão cair nas próximas faturas.',duv&&`Fora da soma: ${plural(duv,'compra parcelada sem confirmação','compras parceladas sem confirmação')}.`)),
    L.length?h('p',{class:'pn-sub'},`${rs(soma(L.map(l=>l[1])))} em parcelas até ${nomeMes(L[L.length-1][0])} de ${L[L.length-1][0].slice(0,4)}`):h('p',{class:'pn-sub'},'Nenhuma parcela futura registrada.'),
    h('ul',{class:'pn-pp'},L.map(([k,v])=>h('li',null,h('span',{class:'pn-mn'},curto(k)+' '+k.slice(2,4)),h('span',{class:'pn-bar','aria-hidden':'true'},h('i',{style:{width:pct(v,max)}})),h('span',{class:'pn-v'},rs(v))))));
};

/* ---------- ações ---------- */
const rolagem=()=>calmo.matches?'instant':'smooth';
const vaiPara=id=>{const t=document.getElementById(id);if(!t)return;t.focus({preventScroll:true});t.scrollIntoView({block:'start',behavior:rolagem()})};
const fala=()=>{el('fala').textContent=(naMedia()?'Média dos meses fechados':cap(nomeMes(E.mes))+' de '+E.mes.slice(0,4))+', '+(E.filtro==='Todos'?'todos os gastos':'filtro '+E.filtro)+'. '+el('h1').textContent};
const trocaMes=(k,fica)=>{if(k!=='media'&&!D.meses.includes(k)||k===E.mes)return;E.mes=k;E.compras=false;if(!fica&&mesa.matches)E.cat=null;desenha();fala()};
const passo=n=>{const ks=[...D.meses,...(D.fechados.length?['media']:[])],k=ks[ks.indexOf(E.mes)+n];if(k)trocaMes(k)};
const achaFoco=c=>[...raiz.querySelectorAll('[data-foco]')].find(n=>n.dataset.foco===c);
const baseTopo=()=>raiz.querySelector(mesa.matches?'.pn-filtros':'.pn-topo').getBoundingClientRect().bottom;
/* o que foi tocado não sai do lugar quando algo acima muda de altura; se já estava atrás do topo fixo, para logo abaixo dele */
const ancora=(chave,f)=>{const antes=achaFoco(chave)?.getBoundingClientRect().top;f();const n=achaFoco(chave);if(antes==null||!n)return;raiz.scrollTop+=n.getBoundingClientRect().top-Math.max(antes,baseTopo())};
/* computador: rola só se menos de 320px do detalhe estiver à vista, e nunca esconde a linha clicada */
const mostraDetalhe=linha=>{
  const d=el('detalhe');d.scrollTop=0;el('h-det')?.focus({preventScroll:true});const r=d.getBoundingClientRect(),t=baseTopo(),pe=raiz.clientHeight,quer=Math.min(320,r.height);if(Math.min(r.bottom,pe)-Math.max(r.top,t)>=quer)return;
  const desce=r.top>t?r.top+Math.min(r.height,460)-pe+16:r.top-t-16,limite=linha?Math.max(0,linha.getBoundingClientRect().top-t-8):Infinity;
  raiz.scrollBy({top:Math.min(desce,limite),behavior:rolagem()});
};
/* no celular a linha abre e fecha; no computador ela escolhe o que o painel ao lado mostra */
const tocaCategoria=c=>{E.compras=false;E.cat=!mesa.matches&&E.cat===c?null:c;ancora('cat-'+c,desenha);if(mesa.matches)mostraDetalhe(achaFoco('cat-'+c))};
const abreCategoria=c=>{E.cat=c;E.compras=false;desenha();if(mesa.matches)return mostraDetalhe();const b=achaFoco('cat-'+c);b?.focus({preventScroll:true});b?.scrollIntoView({block:'start',behavior:rolagem()})};

/* faixas que rolam de lado: guarda a posição e garante o escolhido à vista */
const faixa=(s,antes)=>{const c=raiz.querySelector(s);if(!c||!c.clientWidth)return;c.scrollLeft=antes??c.scrollWidth;const b=c.querySelector('[aria-pressed=true]');if(!b)return;const r=b.getBoundingClientRect(),q=c.getBoundingClientRect();if(r.left<q.left)c.scrollLeft-=q.left-r.left;else if(r.right>q.right)c.scrollLeft+=r.right-q.right};
/* o detalhe acompanha a lista enquanto ela for mais comprida que ele */
const ajusta=()=>{if(!mesa.matches)return;trilho.style.minHeight='';const falta=el('lista').getBoundingClientRect().bottom-trilho.getBoundingClientRect().top;trilho.style.minHeight=Math.max(0,Math.round(falta))+'px';sombra()};
const sombra=()=>{const d=el('detalhe');d.classList.toggle('pn-tem-mais',d.scrollHeight-d.clientHeight-d.scrollTop>4)};
/* cada seção se monta sozinha: um dado ruim não derruba as outras */
const parte=(id,f)=>{try{f()}catch(x){console.error(x);el(id).replaceChildren(h('p',{class:'pn-sub'},'Não deu para montar esta parte.'))}};

/* redesenha tudo sem perder o foco nem a rolagem */
let vistaAntes='';
const desenha=()=>{
  fechaDica();
  const foco=raiz.contains(document.activeElement)&&!folha.open?document.activeElement.dataset?.foco:null,topo=raiz.scrollTop;
  const lado=s=>raiz.querySelector(s)?.scrollLeft,abas=lado('.pn-abas'),cols=lado('.pn-cols'),vista=[E.cat,E.mes,E.filtro].join(),R=calc(E.mes,E.filtro);let J=null,falhou=null;try{J=janela()}catch(x){falhou=x}
  desenhaTopo();parte('achado',()=>desenhaAchado(R,J));parte('demais',()=>desenhaDemais(R));parte('vem',()=>{if(falhou)throw falhou;desenhaVem(J)});parte('lista',()=>desenhaLista(R));parte('meses',desenhaMeses);parte('parc',desenhaParcelas);parte('mais',desenhaMais);desenhaPe();
  if(vista!==vistaAntes)el('detalhe').scrollTop=0;vistaAntes=vista;ajusta();
  raiz.scrollTop=topo;faixa('.pn-abas',abas);faixa('.pn-cols',cols);if(foco)achaFoco(foco)?.focus({preventScroll:true});
};
const recarrega=()=>{D=leDados();if(E.mes!=='media'&&!D.meses.includes(E.mes)||E.mes==='media'&&!D.fechados.length)E.mes=D.mE;desenha()};
const mostra=v=>{
  if(!fonte){raiz.hidden=true;return}
  const antes=!raiz.hidden;if(!v){if(antes)E.rola=raiz.scrollTop;if(folha.open)folha.close();raiz.hidden=true;return}
  raiz.hidden=false;try{recarrega()}catch(x){console.error(x);if(!D)throw x}if(!antes){raiz.scrollTop=E.rola;if(!raiz.contains(document.activeElement))raiz.focus({preventScroll:true})}
};

el('antes').addEventListener('click',()=>passo(-1));el('depois').addEventListener('click',()=>passo(1));el('mes').addEventListener('change',e=>trocaMes(e.target.value));
raiz.querySelector('.pn-pula').addEventListener('click',()=>vaiPara('pn-h-lista'));
/* no computador são duas colunas independentes; no celular, a ordem da leitura. A ordem do foco acompanha a da tela */
const corpo=raiz.querySelector('.pn-corpo'),col1=h('div',{class:'pn-col'}),col2=h('div',{class:'pn-col'}),trilho=h('div',{class:'pn-trilho'});
const arruma=()=>{if(mesa.matches){col1.append(...['achado','demais','lista','meses','parc'].map(el));trilho.append(el('detalhe'));col2.append(el('vem'),trilho,el('mais'));corpo.append(col1,col2)}else{corpo.append(...['achado','demais','lista','detalhe','vem','meses','parc','mais'].map(el));col1.remove();col2.remove()}};
arruma();mesa.addEventListener('change',()=>{arruma();if(D&&!raiz.hidden)desenha()});
addEventListener('resize',()=>{if(D&&!raiz.hidden)ajusta()});el('detalhe').addEventListener('scroll',sombra,{passive:true});document.fonts?.ready.then(()=>{if(D&&!raiz.hidden)ajusta()});
return{calc,aberta,mes:k=>trocaMes(k),mostra,liga(f,p){fonte=f;previsao=p;D=leDados();E.mes??=D.mE}};
})();
