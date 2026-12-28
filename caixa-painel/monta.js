// Junta src/ com base/index.html e grava dist/index.html. Uso: node monta.js
// Cada troca na página antiga exige que o trecho apareça exatamente 1 vez; senão para com erro.
const fs=require('fs'),path=require('path');
const le=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
let html=le('base/index.html');
const css=le('src/painel.css').trim(),corpo=le('src/painel.html').trim(),js=le('src/painel.js').trim();
const troca=(nome,de,para)=>{
  const n=html.split(de).length-1;
  if(n!==1){console.error(`monta.js: "${nome}" deveria aparecer 1 vez na base, apareceu ${n}. Nada foi gravado.`);process.exit(1)}
  html=html.split(de).join(para);
};
if(/<\/style/i.test(css)||/<\/script/i.test(js)){console.error('monta.js: uma peça fecha a própria tag.');process.exit(1)}

// peças novas
troca('fim do cabeçalho','</style></head><body>',`</style>\n<style>\n${css}\n</style></head><body>\n${corpo}`);
troca('script do vidro','<script>\nconst APP=(()=>{',`<script>\n${js}\n</script>\n<script>\nconst APP=(()=>{`);
// saídas do vidro e das páginas antigas
troca('abertura do vidro','<div id="app" class="esp">','<div id="app" class="esp"><a class="pn-volta" href="#"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>Voltar ao painel</a>');
troca('texto do botão de volta','>Voltar ao app</button>','>Voltar ao painel</button>');
// o vidro só está à vista em #vidro; qualquer outro endereço que não seja página antiga é o painel
troca('noApp','noApp=()=>vivo&&!naVelha();',"noVidro=()=>location.hash==='#vidro'&&!!P,noApp=()=>vivo&&noVidro(),noPainel=()=>vivo&&!naVelha()&&!noVidro();let doPainel=0,trocando=0;");
troca('troca de endereço',"const troca=h=>location.replace(","const troca=h=>{trocando=location.hash.slice(1)!==h;location.replace(");
troca('fim da troca de endereço',"location.href.split('#')[0]+'#'+h);","location.href.split('#')[0]+'#'+h)};");
troca('mostra','const a=noApp(),esp=','const a=noApp(),p=noPainel(),esp=');
troca('mostra, camadas',"velha.inert=a||esp;bt.hidden=!vivo||a;html.classList.toggle('no-app',a||esp);if(!a&&li.open)li.close()};","velha.inert=a||p||esp;bt.hidden=!vivo||a||p;html.classList.toggle('no-app',a||p||esp);if(!a&&li.open)li.close();PAINEL.mostra(p)};");
troca('recarrega','mes=vivo?P.M[e.mi]?.mes:null','mes=P?P.M[e.mi]?.mes:null');
// voltar: desfaz a navegação se a entrada anterior é o painel; senão troca o endereço
troca('botão de volta','if(veioDoApp){history.back();','if(doPainel){history.back();');
troca('mudança de endereço',
  "addEventListener('hashchange',()=>{clearTimeout(tm);if(!vivo)return mostra();if(!naVelha()){veioDoApp=0;try{recarrega()}catch(x){console.error(x)}}mostra();",
  "raiz.querySelector('.pn-volta').addEventListener('click',v=>{v.preventDefault();troca('')});\n"+
  "addEventListener('hashchange',v=>{clearTimeout(tm);if(!vivo)return mostra();const era=v.oldURL?v.oldURL.split('#')[1]||'':null;if(!naVelha()){veioDoApp=doPainel=0;try{if(fonte().PV)recarrega()}catch(x){console.error(x)}}else if(era!==null){if(!PAG.some(q=>q[0]===era)){veioDoApp=1;doPainel=era!=='vidro'}else if(!trocando)doPainel=0}if(era!==null)trocando=0;mostra();");
troca('volta à aba',"if(document.visibilityState==='visible'&&noApp()&&fonte().hoje!==dia0){recarrega();tudo()}","if(document.visibilityState==='visible'&&P&&(noApp()||noPainel())&&fonte().hoje!==dia0){recarrega();mostra();if(noApp())tudo()}");
troca('fontes prontas','.then(tudo);\nmostra();','.then(()=>noApp()&&tudo());\nmostra();');
// toda resposta, troca e desfazer de Dúvidas termina em avisoDuvidas: ali o painel fica sabendo
troca('aviso de mudança','function avisoDuvidas(){','function avisoDuvidas(){APP.mudou();');
troca('resposta pela metade',"'Sua resposta está salva, mas não consegui aplicar tudo. ':'Não consegui salvar. ')+'Tente de novo.';","'Sua resposta está salva, mas não consegui aplicar tudo. ':'Não consegui salvar. ')+'Tente de novo.';avisoDuvidas();");
// sem previsão o vidro não abre, mas o painel sim
troca('liga',"return{liga(f){fonte=f;recarrega();raiz.classList.remove('esp');vivo=1;mostra();topo();tudo()}","return{liga(f){fonte=f;try{if(f().PV)recarrega()}catch(x){console.error(x);P=null}raiz.classList.remove('esp');PAINEL.liga(f,()=>P);vivo=1;mostra();if(noApp()){topo();tudo()}},\n mudou(){if(!vivo||naVelha())return;try{if(fonte().PV)recarrega()}catch(x){console.error(x)}mostra();if(noApp())tudo()}");
troca('dados para o painel','APP.liga(()=>({blocos:PRONTO.bl,','APP.liga(()=>({cfg:PRONTO.cfg,parc:PRONTO.parc,blocos:PRONTO.bl,');

fs.mkdirSync(path.join(__dirname,'dist'),{recursive:true});
fs.writeFileSync(path.join(__dirname,'dist/index.html'),html);
console.log('dist/index.html gravado,',html.length,'caracteres');
