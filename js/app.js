(()=>{
const $=s=>document.querySelector(s),T=$('#tree'),ED=$('#ed'),TI=$('#title'),EN=new TextEncoder();
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
let items={},snap={},db,ui={open:null,folder:null,exp:{},mode:'edit'},dirty=false,drag=null,pd=null,tm=0,mute=0,urls=[],tt;
const toast=m=>{const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),2800)};

/* ---------- IndexedDB ---------- */
const open=()=>new Promise((ok,no)=>{const r=indexedDB.open('caderno-mestre',1);r.onupgradeneeded=()=>{const d=r.result;d.createObjectStore('items',{keyPath:'id'});d.createObjectStore('images',{keyPath:'id'});d.createObjectStore('meta')};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const tx=(s,m,f)=>new Promise((ok,no)=>{const t=db.transaction(s,m),r=f(t);t.oncomplete=()=>ok(r&&r.result);t.onerror=t.onabort=()=>no(t.error)});
async function save(){try{const ch=[],nx={};for(const i of Object.values(items)){const s=JSON.stringify(i);nx[i.id]=s;if(snap[i.id]!==s)ch.push(i)}
 const del=Object.keys(snap).filter(id=>!nx[id]);
 await tx(['items','meta'],'readwrite',t=>{const s=t.objectStore('items');ch.forEach(i=>s.put(i));del.forEach(i=>s.delete(i));t.objectStore('meta').put(ui,'ui')});
 snap=nx;usage();return true}catch(e){toast('Não foi possível salvar. Baixe um backup.');return false}}
const usage=async()=>{if(navigator.storage&&navigator.storage.estimate){const e=await navigator.storage.estimate();$('#use').textContent=((e.usage||0)/1048576).toFixed(1)+' MB usados neste aparelho'}};
const copyText=t=>(navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).catch(()=>{const a=document.createElement('textarea');a.value=t;document.body.append(a);a.select();document.execCommand('copy');a.remove()});

/* ---------- ZIP (sem bibliotecas) ---------- */
const crcT=(()=>{const t=[];for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
const crc=u=>{let c=-1;for(let i=0;i<u.length;i++)c=crcT[(c^u[i])&255]^(c>>>8);return(c^-1)>>>0};
function zip(files){const parts=[],cd=[];let off=0,cs=0;const d=new Date(),dt=((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate(),tm=(d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1);
 for(const f of files){const n=EN.encode(f.name),c=crc(f.data),L=f.data.length,h=new DataView(new ArrayBuffer(30));
  h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x800,true);h.setUint16(10,tm,true);h.setUint16(12,dt,true);h.setUint32(14,c,true);h.setUint32(18,L,true);h.setUint32(22,L,true);h.setUint16(26,n.length,true);
  parts.push(h.buffer,n,f.data);
  const g=new DataView(new ArrayBuffer(46));g.setUint32(0,0x02014b50,true);g.setUint16(4,20,true);g.setUint16(6,20,true);g.setUint16(8,0x800,true);g.setUint16(12,tm,true);g.setUint16(14,dt,true);g.setUint32(16,c,true);g.setUint32(20,L,true);g.setUint32(24,L,true);g.setUint16(28,n.length,true);g.setUint32(42,off,true);
  cd.push(g.buffer,n);cs+=46+n.length;off+=30+n.length+L}
 const e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,cs,true);e.setUint32(16,off,true);
 return new Blob([...parts,...cd,e.buffer],{type:'application/zip'})}
async function unzip(blob){const b=await blob.arrayBuffer(),v=new DataView(b),u=new Uint8Array(b),D=new TextDecoder(),out={};let e=b.byteLength-22;
 while(e>=0&&v.getUint32(e,true)!==0x06054b50)e--;if(e<0)throw 0;
 let n=v.getUint16(e+10,true),p=v.getUint32(e+16,true);
 while(n--){const me=v.getUint16(p+10,true),cs=v.getUint32(p+20,true),nl=v.getUint16(p+28,true),el=v.getUint16(p+30,true),cl=v.getUint16(p+32,true),lo=v.getUint32(p+42,true),name=D.decode(u.subarray(p+46,p+46+nl)),
  ds=lo+30+v.getUint16(lo+26,true)+v.getUint16(lo+28,true),raw=u.slice(ds,ds+cs);
  out[name]=me===0?raw:new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  p+=46+nl+el+cl}return out}

/* ---------- árvore ---------- */
const kids=p=>Object.values(items).filter(i=>i.p===p).sort((a,b)=>a.o-b.o);
const norm=p=>kids(p).forEach((x,i)=>x.o=i);
const under=(id,a)=>{for(let p=items[id]&&items[id].p;p;p=items[p]&&items[p].p)if(p===a)return true;return false};
const sub=id=>[id].concat(...kids(id).map(k=>sub(k.id)));
const reveal=id=>{for(let p=items[id].p;p;p=items[p]&&items[p].p)ui.exp[p]=true};
function draw(){
 const out=[],walk=(p,d)=>kids(p).forEach(it=>{const f=it.t==='f',o=f&&ui.exp[it.id];
  out.push(`<div class="row${ui.open===it.id?' sel':''}${ui.folder===it.id?' act':''}" data-id="${it.id}" style="--d:${d}"><i class="ch">${f?(o?'▾':'▸'):''}</i><i class="ic">${f?'▤':'▭'}</i><span class="nm">${esc(it.n)}</span><span class="acts"><button data-a="lnk" title="Copiar link">🔗</button><button data-a="ren" title="Renomear">✎</button><button data-a="dup" title="Duplicar">⧉</button><button data-a="del" title="Excluir">✕</button></span></div>`);
  if(o)walk(it.id,d+1)});
 walk(null,0);
 T.innerHTML=`<div class="row${ui.folder===null?' act':''}" data-root="1"><i class="ch"></i><i class="ic">⌂</i><span class="nm">Raiz</span></div>`+out.join('')+'<div class="end"></div>';
 $('#loc').textContent='Criar em: '+(items[ui.folder]?items[ui.folder].n:'Raiz');
}

/* ---------- formatação ---------- */
function inline(s){return esc(s).replace(/\*\*(\S(?:.*?\S)?)\*\*/g,'<strong>$1</strong>').replace(/\*(\S(?:.*?\S)?)\*/g,'<em>$1</em>')
 .replace(/\[([^\]]+)\]\(#(\w+)\)/g,(m,t,id)=>`<a href="#${id}" data-go="${id}"${items[id]?'':' class="x" title="Destino não existe mais"'}>${t}</a>`)}
function md(text){let o='',d=0,m;const close=()=>{while(d>0){o+='</ul>';d--}};
 for(const l of text.replace(/\r\n?/g,'\n').split('\n')){
  if(m=l.match(/^(\s*)-\s+(.*)$/)){const t=Math.min(Math.floor(m[1].replace(/\t/g,'  ').length/2),5)+1;while(d<t){o+='<ul>';d++}while(d>t){o+='</ul>';d--}o+=`<li>${inline(m[2])}</li>`}
  else if(m=l.match(/^!\[[^\]]*\]\(img:(\w+)\)\s*$/)){close();o+=`<img data-i="${m[1]}" alt="">`}
  else if(m=l.match(/^(#{1,3})\s+(.*)$/)){close();o+=`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`}
  else if(!l.trim()){close();o+='<div class="gap"></div>'}
  else{close();o+=`<p>${inline(l.trim())}</p>`}}
 close();return o}
async function pics(){urls.forEach(u=>URL.revokeObjectURL(u));urls=[];
 for(const im of $('#pv').querySelectorAll('img[data-i]')){const r=await tx('images','readonly',t=>t.objectStore('images').get(im.dataset.i));
  if(r){const u=URL.createObjectURL(r.blob);urls.push(u);im.src=u}else im.alt='[imagem não encontrada]'}}

/* ---------- documento ---------- */
const flag=()=>{$('#st').textContent=dirty?'Alterações não salvas':'Salvo';$('#save').classList.toggle('pri',dirty);$('#save').hidden=ui.mode==='view'&&!dirty;$('#img').parentNode.hidden=ui.mode==='view'};
const setMode=m=>{ui.mode=m;document.body.dataset.m=m;TI.readOnly=m==='view';flag();if(m==='view'){$('#pv').innerHTML=md(ED.value)||'<p>Nada para visualizar ainda.</p>';pics()}};
function show(){const d=items[ui.open];document.body.classList.toggle('nodoc',!d);$('#doc').hidden=!d;$('#empty').hidden=!!d;
 if(d){TI.value=d.n;ED.value=d.c;dirty=false;setMode('view')}}
async function saveDoc(){const d=items[ui.open];if(!d)return;const p={n:d.n,c:d.c};d.n=TI.value.trim()||'Sem título';d.c=ED.value;
 if(await save()){dirty=false;TI.value=d.n;draw();setMode('view')}else Object.assign(d,p)}
const leave=()=>!dirty||confirm('Há alterações não salvas neste documento. Descartar?');
function openDoc(id){const side=()=>{if(innerWidth<=800)document.body.classList.remove('sb')};
 if(ui.open===id){side();return}if(!leave())return;
 ui.open=id;ui.folder=items[id].p;reveal(id);dirty=false;save();draw();show();side()}
function goTo(id){const it=items[id];if(!it)return toast('Esse link aponta para algo que não existe mais.');
 if(it.t==='d')return openDoc(id);
 reveal(id);ui.folder=id;ui.exp[id]=true;save();draw();document.body.classList.toggle('sb',innerWidth<=800);
 const r=T.querySelector(`[data-id="${id}"]`);if(r)r.scrollIntoView({block:'center'})}
function add(t){const n=prompt(t==='f'?'Nome da pasta:':'Nome do documento:',t==='f'?'Nova pasta':'Novo documento');if(!n||!n.trim())return;
 const p=ui.folder||null,it={id:uid(),t,n:n.trim(),p,o:kids(p).length,c:''};items[it.id]=it;if(p)ui.exp[p]=true;
 if(t==='f'){ui.folder=it.id;ui.exp[it.id]=true;save();draw()}else{save();openDoc(it.id);if(ui.open===it.id)setMode('edit')}}
function clone(id,p,o,n){const s=items[id],c={...s,id:uid(),p,o,n:n||s.n};items[c.id]=c;kids(id).forEach(k=>clone(k.id,c.id,k.o));return c}
function move(id,tid,pos){const it=items[id],np=pos==='in'?tid:items[tid].p;if(np===id||(np&&under(np,id)))return;
 const old=it.p,s=kids(np).filter(x=>x.id!==id);let at=s.length;
 if(pos==='b')at=s.findIndex(x=>x.id===tid);if(pos==='a')at=s.findIndex(x=>x.id===tid)+1;
 s.splice(at,0,it);it.p=np;s.forEach((x,i)=>x.o=i);norm(old);if(np)ui.exp[np]=true;save();draw()}

T.onclick=e=>{if(performance.now()<mute)return;const r=e.target.closest('.row');if(!r)return;
 if(r.dataset.root){ui.folder=null;save();draw();return}
 const id=r.dataset.id,it=items[id],a=e.target.closest('button');
 if(a){const k=a.dataset.a;
  if(k==='lnk')copyText(`[${it.n.replace(/[\[\]]/g,'')}](#${id})`).then(()=>toast('Link copiado. Cole dentro de um documento.'));
  if(k==='ren'){const n=prompt('Novo nome:',it.n);if(n&&n.trim()){it.n=n.trim();save();draw();if(ui.open===id&&!dirty)TI.value=it.n}}
  if(k==='dup'){const c=clone(id,it.p,it.o+.5,it.n+' (cópia)');norm(it.p);save();draw();toast('Duplicado: '+c.n)}
  if(k==='del'){const ids=sub(id);if(!confirm(ids.length>1?`Excluir "${it.n}" e mais ${ids.length-1} item(ns) dentro dela?`:`Excluir "${it.n}"?`))return;
   const p=it.p;ids.forEach(i=>delete items[i]);norm(p);if(ids.includes(ui.open)){ui.open=null;dirty=false;show()}if(ids.includes(ui.folder))ui.folder=p;save();draw()}
  return}
 if(it.t==='f'){ui.folder=id;ui.exp[id]=!ui.exp[id];save();draw()}else openDoc(id)};
$('#pv').onclick=e=>{const a=e.target.closest('a[data-go]');if(a){e.preventDefault();goTo(a.dataset.go)}};

/* ---------- arrastar ---------- */
function go(){drag={id:pd.id,x:pd.x,y:pd.y,t:null,g:document.createElement('div')};drag.g.className='ghost';drag.g.textContent=items[pd.id].n;
 document.body.append(drag.g);document.body.classList.add('drg');if(navigator.vibrate)navigator.vibrate(12);over()}
function over(){drag.g.style.transform=`translate(${drag.x+12}px,${drag.y+8}px)`;
 document.querySelectorAll('.dt').forEach(x=>x.classList.remove('dt','b','a','in'));drag.t=null;
 const q=T.getBoundingClientRect();if(drag.y<q.top+36)T.scrollTop-=12;else if(drag.y>q.bottom-36)T.scrollTop+=12;
 const el=document.elementFromPoint(drag.x,drag.y),r=el&&el.closest('.row');
 if(r&&T.contains(r)){if(r.dataset.root){drag.t=[null,'in'];r.classList.add('dt','in');return}
  const id=r.dataset.id;if(id===drag.id||under(id,drag.id))return;
  const b=r.getBoundingClientRect(),y=(drag.y-b.top)/b.height,f=items[id].t==='f',pos=f?(y<.28?'b':y>.72?'a':'in'):(y<.5?'b':'a');
  drag.t=[id,pos];r.classList.add('dt',pos)}
 else if(el&&el.closest('#tree'))drag.t=[null,'in']}
T.onpointerdown=e=>{const r=e.target.closest('.row');if(!r||r.dataset.root||e.target.closest('button')||(e.pointerType==='mouse'&&e.button))return;
 pd={id:r.dataset.id,x:e.clientX,y:e.clientY,touch:e.pointerType!=='mouse'};if(pd.touch)tm=setTimeout(go,350)};
addEventListener('pointermove',e=>{if(drag){drag.x=e.clientX;drag.y=e.clientY;over();return}
 if(pd&&Math.hypot(e.clientX-pd.x,e.clientY-pd.y)>(pd.touch?10:5)){if(pd.touch){clearTimeout(tm);pd=null}else go()}});
const stop=drop=>{clearTimeout(tm);if(drag){const{id,t,g}=drag;g.remove();document.body.classList.remove('drg');
 document.querySelectorAll('.dt').forEach(x=>x.classList.remove('dt','b','a','in'));drag=null;mute=performance.now()+80;if(drop&&t)move(id,t[0],t[1])}pd=null};
addEventListener('pointerup',()=>stop(true));addEventListener('pointercancel',()=>stop(false));
addEventListener('keydown',e=>{if(e.key==='Escape')stop(false);if((e.ctrlKey||e.metaKey)&&e.key==='s'){e.preventDefault();saveDoc()}});
addEventListener('touchmove',e=>{if(drag)e.preventDefault()},{passive:false});

/* ---------- botões ---------- */
$('#nf').onclick=()=>add('f');$('#nd').onclick=()=>add('d');$('#save').onclick=saveDoc;
$('#menu').onclick=()=>document.body.classList.toggle('sb');
document.querySelectorAll('.seg button').forEach(b=>b.onclick=()=>{setMode(b.dataset.m);save()});
const touch=()=>{const d=items[ui.open];dirty=ED.value!==d.c||TI.value.trim()!==d.n;flag()};
ED.oninput=TI.oninput=touch;
$('#copy').onclick=()=>copyText(ED.value).then(()=>toast('Texto copiado'));
$('#img').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
 try{const b=await createImageBitmap(f),s=Math.min(1,1600/Math.max(b.width,b.height)),c=document.createElement('canvas');c.width=Math.round(b.width*s);c.height=Math.round(b.height*s);c.getContext('2d').drawImage(b,0,0,c.width,c.height);
  let blob=await new Promise(r=>c.toBlob(r,'image/webp',.82));if(!blob||blob.type!=='image/webp')blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.85));
  const id=uid();await tx('images','readwrite',t=>t.objectStore('images').put({id,blob}));
  ED.setRangeText(`\n![](img:${id})\n`,ED.selectionStart,ED.selectionEnd,'end');touch();toast('Imagem adicionada. Clique em Salvar.')}
 catch(x){toast('Não consegui ler essa imagem.')}};
$('#exp').onclick=async()=>{if(dirty)await saveDoc();
 const list=Object.values(items).map(i=>({id:i.id,type:i.t==='f'?'folder':'doc',name:i.n,parent:i.p,order:i.o,content:i.c})),
  files=[{name:'dados.json',data:EN.encode(JSON.stringify({app:'caderno-do-mestre',version:2,exportedAt:new Date().toISOString(),items:list},null,1))}],ids=new Set();
 Object.values(items).forEach(i=>{for(const m of i.c.matchAll(/\(img:(\w+)\)/g))ids.add(m[1])});
 for(const id of ids){const r=await tx('images','readonly',t=>t.objectStore('images').get(id));
  if(r)files.push({name:`imagens/${id}.${{'image/webp':'webp','image/png':'png'}[r.blob.type]||'jpg'}`,data:new Uint8Array(await r.blob.arrayBuffer())})}
 const a=document.createElement('a');a.href=URL.createObjectURL(zip(files));a.download='caderno-do-mestre-'+new Date().toISOString().slice(0,10)+'.zip';a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),6e4);toast('Backup .zip baixado')};
$('#imp').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
 try{let txt,imgs={};
  if(/\.zip$/i.test(f.name)){const z=await unzip(f);if(!z['dados.json'])throw 0;txt=new TextDecoder().decode(z['dados.json']);
   for(const k in z){const m=k.match(/^imagens\/(\w+)\.(\w+)$/);if(m)imgs[m[1]]=new Blob([z[k]],{type:{webp:'image/webp',png:'image/png'}[m[2]]||'image/jpeg'})}}
  else txt=await f.text();
  const d=JSON.parse(txt),a=Array.isArray(d)?d:d.items;if(!Array.isArray(a))throw 0;const m={};
  a.forEach(x=>{if(x&&x.id&&(x.type==='folder'||x.type==='doc'))m[x.id]={id:String(x.id),t:x.type==='folder'?'f':'d',n:String(x.name||'Sem nome'),p:x.parent||null,o:+x.order||0,c:x.type==='doc'?String(x.content||''):''}});
  const v=Object.values(m);v.forEach(x=>{if(x.p&&(!m[x.p]||m[x.p].t!=='f'||x.p===x.id))x.p=null});
  v.forEach(x=>{let p=x.p,n=0;for(;p&&n<9999;p=m[p].p,n++)if(p===x.id)break;if(p)x.p=null});
  if(!v.length||!confirm(`Importar ${v.length} itens e ${Object.keys(imgs).length} imagens? Isso SUBSTITUI todos os dados atuais deste aparelho.`))return;
  await tx(['items','images'],'readwrite',t=>{t.objectStore('items').clear();const s=t.objectStore('images');s.clear();for(const id in imgs)s.put({id,blob:imgs[id]})});
  items=m;snap={};ui={open:null,folder:null,exp:{},mode:ui.mode};dirty=false;await save();draw();show();toast('Backup importado')}
 catch(x){toast('Arquivo inválido.')}};
addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js');

/* ---------- início (migra dados antigos do localStorage, se houver) ---------- */
(async()=>{
 try{db=await open()}catch(e){return toast('Este navegador bloqueou o armazenamento.')}
 const all=await tx('items','readonly',t=>t.objectStore('items').getAll()),u=await tx('meta','readonly',t=>t.objectStore('meta').get('ui'));
 all.forEach(i=>items[i.id]=i);if(u)Object.assign(ui,u);
 if(!all.length)try{const d=JSON.parse(localStorage.getItem('caderno-mestre:v1')||'{}');if(d.items&&Object.keys(d.items).length){items=d.items;Object.assign(ui,d.ui||{})}}catch(e){}
 if(!items[ui.open])ui.open=null;if(!items[ui.folder])ui.folder=null;
 all.forEach(i=>snap[i.id]=JSON.stringify(i));await save();
 if(navigator.storage&&navigator.storage.persist)navigator.storage.persist();
 draw();show();
})();
})();
