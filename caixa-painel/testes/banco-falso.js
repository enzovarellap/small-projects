// mock do claude.use('db') com cópia local; escritas ficam só em memória
(()=>{const D=window.__DB;const clone=x=>JSON.parse(JSON.stringify(x));window.__writes=[];
const snap=(c,id)=>({id,exists:!!(D[c]&&D[c][id]),data:()=>D[c]&&D[c][id]?clone(D[c][id]):undefined});
const doc=p=>{const[c,id]=p.split('/');return{get:async()=>snap(c,id),set:async v=>{(D[c]??={})[id]=clone(v);__writes.push(['set',p,clone(v)])},update:async v=>{const m=(a,b)=>{for(const k in b)if(b[k]&&typeof b[k]=='object'&&!Array.isArray(b[k])&&a[k]&&typeof a[k]=='object')m(a[k],b[k]);else a[k]=clone(b[k]??null)};m((D[c]??={})[id]??={},v);__writes.push(['update',p,clone(v)])},onSnapshot(f){f(snap(c,id));return()=>{}}}};
const col=c=>({get:async()=>({docs:Object.keys(D[c]||{}).map(id=>snap(c,id))}),doc:id=>doc(c+'/'+id),onSnapshot(f){this.get().then(f);return()=>{}}});
window.claude={use:async n=>n==='db'?{collection:col,doc}:null}})();
