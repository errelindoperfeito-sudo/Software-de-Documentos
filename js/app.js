(()=>{
const $=s=>document.querySelector(s),T=$('#tree'),ED=$('#ed'),TI=$('#title'),EN=new TextEncoder();
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
let items={},snap={},db,ui={open:null,folder:null,exp:{},mode:'edit'},dirty=false,drag=null,pd=null,tm=0,mute=0,urls=[],tt;
const toast=(m,a)=>{const t=$('#toast');t.textContent=m;t.classList.toggle('act',!!a);if(a){const b=document.createElement('button');b.textContent=a[0];b.onclick=()=>{t.classList.remove('on');a[1]()};t.append(' ',b)}t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),a?7000:2800)};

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
const live=()=>Object.values(items).filter(i=>!i.x);
const kids=p=>live().filter(i=>i.p===p).sort((a,b)=>a.o-b.o);
const nz=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const pathOf=id=>{const a=[];for(let p=items[id].p;p;p=items[p]&&items[p].p)a.unshift(items[p].n);return a.join(' / ')||'Raiz'};
const snip=(c,i,n)=>{const a=Math.max(0,i-30),b=Math.min(c.length,i+n+50);return(a?'…':'')+esc(c.slice(a,i))+'<mark>'+esc(c.slice(i,i+n))+'</mark>'+esc(c.slice(i+n,b))+(b<c.length?'…':'')};
const norm=p=>kids(p).forEach((x,i)=>x.o=i);
const under=(id,a)=>{for(let p=items[id]&&items[id].p;p;p=items[p]&&items[p].p)if(p===a)return true;return false};
const sub=id=>[id].concat(...kids(id).map(k=>sub(k.id)));
const reveal=id=>{for(let p=items[id].p;p;p=items[p]&&items[p].p)ui.exp[p]=true};
function draw(){
 const q=nz($('#q').value.trim());if(q)return drawSearch(q);
 const out=[],walk=(p,d)=>kids(p).forEach(it=>{const f=it.t==='f',o=f&&ui.exp[it.id];
  out.push(`<div class="row${ui.open===it.id?' sel':''}${ui.folder===it.id?' act':''}" data-id="${it.id}" style="--d:${d}"><i class="ch">${f?(o?'▾':'▸'):''}</i><i class="ic">${f?'▤':'▭'}</i><span class="nm">${esc(it.n)}</span><span class="acts"><button data-a="lnk" title="Copiar link">🔗</button><button data-a="ren" title="Renomear">✎</button><button data-a="mov" title="Mover para…">➜</button><button data-a="dup" title="Duplicar">⧉</button><button data-a="del" title="Excluir">✕</button></span></div>`);
  if(o)walk(it.id,d+1)});
 walk(null,0);
 T.innerHTML=`<div class="row${ui.folder===null?' act':''}" data-root="1"><i class="ch"></i><i class="ic">⌂</i><span class="nm">Raiz</span></div>`+out.join('')+'<div class="end"></div>';
 $('#loc').textContent='Criar em: '+(items[ui.folder]?items[ui.folder].n:'Raiz');
}

/* ---------- formatação ---------- */
function inline(s){return esc(s).replace(/\*\*(\S(?:.*?\S)?)\*\*/g,'<strong>$1</strong>').replace(/\*(\S(?:.*?\S)?)\*/g,'<em>$1</em>')
 .replace(/\[([^\]]+)\]\(#(\w+)\)/g,(m,t,id)=>`<a href="#${id}" data-go="${id}"${items[id]?'':' class="x" title="Destino não existe mais"'}>${t}</a>`)}
function md(text){let o='',d=0,m,k=-1;const close=()=>{while(d>0){o+='</ul>';d--}};
 for(const l of text.replace(/\r\n?/g,'\n').split('\n')){k++;
  if(m=l.match(/^(\s*)-\s+(.*)$/)){const t=Math.min(Math.floor(m[1].replace(/\t/g,'  ').length/2),5)+1;while(d<t){o+='<ul>';d++}while(d>t){o+='</ul>';d--}const c=m[2].match(/^\[([ xX])\]\s+(.*)$/);o+=c?`<li class="chk"><input type="checkbox" data-l="${k}"${c[1]===' '?'':' checked'}><span>${inline(c[2])}</span></li>`:`<li>${inline(m[2])}</li>`}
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
const setMode=m=>{ui.mode=m;document.body.dataset.m=m;TI.readOnly=m==='view';flag();if(m==='view'){const id=ui.open,bl=live().filter(x=>x.id!==id&&x.c.includes('(#'+id+')'));$('#pv').innerHTML=(md(ED.value)||'<p>Nada para visualizar ainda.</p>')+(bl.length?`<div class="bl"><h4>Mencionado em</h4>${bl.map(x=>`<a href="#${x.id}" data-go="${x.id}">${esc(x.n)}</a>`).join('')}</div>`:'');pics()}};
function show(){const d=items[ui.open];document.body.classList.toggle('nodoc',!d);$('#doc').hidden=!d;$('#empty').hidden=!!d;
 if(d){TI.value=d.n;ED.value=d.c;dirty=false;setMode('view')}}
async function saveDoc(keep){const d=items[ui.open];if(!d)return true;const p={n:d.n,c:d.c};d.n=TI.value.trim()||'Sem título';d.c=ED.value;
 if(await save()){dirty=false;clearDraft();TI.value=d.n;draw();if(keep)flag();else setMode('view');return true}Object.assign(d,p);return false}
async function leave(){if(!dirty)return true;const r=await modal({title:'Alterações não salvas',msg:'Este documento tem alterações que ainda não foram salvas.',btns:[['Cancelar',null],['Descartar','d'],['Salvar','s','pri']]});
 if(r.v==='s')return saveDoc();if(r.v==='d'){dirty=false;clearDraft();return true}return false}
async function openDoc(id){const side=()=>{if(innerWidth<=800)document.body.classList.remove('sb')};
 if(ui.open===id){side();return}if(!await leave())return;
 ui.open=id;ui.folder=items[id].p;reveal(id);dirty=false;save();draw();show();side()}
function goTo(id){const it=items[id];if(!it||it.x)return toast('Esse link aponta para algo que não existe mais.');
 if(it.t==='d')return openDoc(id);
 $('#q').value='';reveal(id);ui.folder=id;ui.exp[id]=true;save();draw();document.body.classList.toggle('sb',innerWidth<=800);
 const r=T.querySelector(`[data-id="${id}"]`);if(r)r.scrollIntoView({block:'center'})}
async function add(t){const n=await nameQ(t==='f'?'Nova pasta':'Novo documento',t==='f'?'Nova pasta':'Novo documento');if(!n)return;
 const p=ui.folder||null,it={id:uid(),t,n,p,o:kids(p).length,c:''};items[it.id]=it;if(p)ui.exp[p]=true;
 if(t==='f'){ui.folder=it.id;ui.exp[it.id]=true;save();draw()}else{save();await openDoc(it.id);if(ui.open===it.id)setMode('edit')}}
function clone(id,p,o,n){const s=items[id],c={...s,id:uid(),p,o,n:n||s.n};items[c.id]=c;kids(id).forEach(k=>clone(k.id,c.id,k.o));return c}
function move(id,tid,pos){const it=items[id],np=pos==='in'?tid:items[tid].p;if(np===id||(np&&under(np,id)))return;
 const old=it.p,s=kids(np).filter(x=>x.id!==id);let at=s.length;
 if(pos==='b')at=s.findIndex(x=>x.id===tid);if(pos==='a')at=s.findIndex(x=>x.id===tid)+1;
 s.splice(at,0,it);it.p=np;s.forEach((x,i)=>x.o=i);norm(old);if(np)ui.exp[np]=true;save();draw()}

/* ---------- janelas, busca, lixeira, rascunho, mesa ---------- */
function modal(o){return new Promise(res=>{const bk=document.createElement('div');bk.className='mbk';const b=document.createElement('div');b.className='modal';b.setAttribute('role','dialog');b.setAttribute('aria-modal','true');
 b.innerHTML=`<h2>${esc(o.title)}</h2>${o.msg?`<p>${esc(o.msg)}</p>`:''}`;let inp;
 if(o.input!=null){inp=document.createElement('input');inp.value=o.input;b.append(inp)}
 if(o.choices){const l=document.createElement('div');l.className='chs';o.choices.forEach(c=>{const x=document.createElement('button');x.style.paddingLeft=(10+c.d*16)+'px';x.textContent=c.l;x.disabled=!!c.off;x.onclick=()=>done(c.v);l.append(x)});b.append(l)}
 const a=document.createElement('div');a.className='macts';(o.btns||[['Cancelar',null],['OK','ok','pri']]).forEach(([l,v,k])=>{const x=document.createElement('button');x.className='btn '+(k||'');x.textContent=l;x.onclick=()=>done(v);a.append(x)});b.append(a);bk.append(b);document.body.append(bk);
 const on=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();done(null)}if(e.key==='Enter'&&inp&&document.activeElement===inp){e.preventDefault();done('ok')}};
 bk.onclick=e=>{if(e.target===bk)done(null)};document.addEventListener('keydown',on,true);
 function done(v){document.removeEventListener('keydown',on,true);bk.classList.add('out');setTimeout(()=>bk.remove(),160);res({v,t:inp&&inp.value})}
 if(inp){inp.focus();inp.select()}else a.lastChild.focus()})}
const ask=async(t,m,ok='OK')=>(await modal({title:t,msg:m,btns:[['Cancelar',null],[ok,'ok','pri']]})).v==='ok';
const nameQ=async(t,v)=>{const r=await modal({title:t,input:v});return r.v==='ok'&&r.t.trim()?r.t.trim():null};

function drawSearch(q){const h=[];for(const x of live()){const i=nz(x.n).indexOf(q),j=x.t==='d'?nz(x.c).indexOf(q):-1;if(i<0&&j<0)continue;
 h.push(`<div class="row hit" data-id="${x.id}"><i class="ic">${x.t==='f'?'▤':'▭'}</i><span class="nm">${esc(x.n)}<small>${esc(pathOf(x.id))}${j>=0?' · '+snip(x.c,j,q.length):''}</small></span></div>`);if(h.length>=50)break}
 T.innerHTML=h.join('')||'<p class="none">Nada encontrado.</p>';$('#loc').textContent=h.length+' resultado(s)'}
let qt;$('#q').oninput=()=>{clearTimeout(qt);qt=setTimeout(draw,120)};

function restore(id){const it=items[id];if(!it)return;if(it.p&&(!items[it.p]||items[it.p].x))it.p=null;it.o=kids(it.p).length;
 const ts=it.x,w=i=>{delete items[i].x;delete items[i].xr;Object.values(items).filter(k=>k.p===i&&k.x===ts).forEach(k=>w(k.id))};w(id);reveal(id);save();draw();toast('Restaurado: '+it.n)}
$('#trb').onclick=async()=>{const roots=Object.values(items).filter(i=>i.xr&&i.x).sort((a,b)=>b.x-a.x);
 const r=await modal({title:'Lixeira',msg:roots.length?'Toque em um item para restaurar. Itens são apagados de vez após 30 dias.':'A lixeira está vazia.',choices:roots.map(i=>({l:`${i.t==='f'?'▤':'▭'} ${i.n} · ${new Date(i.x).toLocaleDateString('pt-BR')}`,v:i.id,d:0})),btns:roots.length?[['Fechar',null],['Esvaziar','empty']]:[['Fechar',null]]});
 if(r.v==='empty'){if(await ask('Esvaziar lixeira','Isso apaga esses itens para sempre.','Esvaziar')){Object.values(items).forEach(i=>{if(i.x)delete items[i.id]});save();toast('Lixeira esvaziada')}}else if(r.v)restore(r.v)};

const bkInfo=()=>{const e=$('#bk');if(!live().length){e.textContent='';e.className='';return}const d=ui.bk?Math.floor((Date.now()-ui.bk)/864e5):null;
 e.className=d===null||d>=7?'warn':'';e.textContent=d===null?'Nenhum backup feito ainda':d===0?'Último backup: hoje':`Último backup: há ${d} dia(s)`};

const DK='caderno-rascunho';let dt;
const draft=()=>{const d=items[ui.open];if(!d||!dirty)return;try{localStorage.setItem(DK,JSON.stringify({id:d.id,t:TI.value,c:ED.value}))}catch(e){}};
const clearDraft=()=>{clearTimeout(dt);try{localStorage.removeItem(DK)}catch(e){}};
addEventListener('pagehide',()=>{if(dirty){clearTimeout(dt);draft()}});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&dirty){clearTimeout(dt);draft()}});

let ac=null;
const acClose=()=>{ac=null;$('#ac').hidden=true};
const acDraw=()=>{const a=$('#ac');a.hidden=false;a.innerHTML=ac.l.map((x,k)=>`<button data-k="${k}"${k===ac.i?' class="on"':''}>${x.t==='f'?'▤':'▭'} ${esc(x.n)}<small>${esc(pathOf(x.id))}</small></button>`).join('')};
function acUpdate(){const c=ED.selectionStart,m=ED.value.slice(0,c).match(/\[\[([^\[\]\n]*)$/);if(!m)return acClose();
 const q=nz(m[1]),l=live().filter(x=>nz(x.n).includes(q)).sort((a,b)=>(a.t>b.t)-(a.t<b.t)||a.n.localeCompare(b.n)).slice(0,8);
 if(!l.length)return acClose();ac={s:c-m[0].length,l,i:0};acDraw()}
function acPick(k){const x=ac.l[k];ED.setRangeText(`[${x.n.replace(/[\[\]]/g,'')}](#${x.id})`,ac.s,ED.selectionStart,'end');acClose();touch();ED.focus()}
$('#ac').onpointerdown=e=>{const b=e.target.closest('button');if(b){e.preventDefault();acPick(+b.dataset.k)}};
ED.onblur=acClose;

function roll(ex){const m=ex.replace(/\s+/g,'').toLowerCase().match(/^(\d*)d(\d+)(k[hl]\d+)?([+-]\d+)?$/);if(!m)return null;
 const n=Math.min(+m[1]||1,100),f=+m[2];if(f<2||f>1000)return null;
 const r=Array.from({length:n},()=>1+crypto.getRandomValues(new Uint32Array(1))[0]%f);let kept=r;
 if(m[3]){kept=[...r].sort((a,b)=>m[3][1]==='h'?b-a:a-b).slice(0,+m[3].slice(2))}
 const mod=+(m[4]||0),tot=kept.reduce((a,b)=>a+b,0)+mod;
 return{tot,txt:`🎲 ${ex.trim()} → [${r.join(', ')}]${m[3]?` mantém [${kept.join(', ')}]`:''}${mod?(mod>0?'+':'')+mod:''} = **${tot}**`}}
ED.onkeydown=e=>{
 if(ac){const k=e.key;if(k==='ArrowDown'||k==='ArrowUp'){e.preventDefault();ac.i=(ac.i+(k==='ArrowDown'?1:ac.l.length-1))%ac.l.length;acDraw();return}
  if(k==='Enter'||k==='Tab'){e.preventDefault();acPick(ac.i);return}if(k==='Escape'){acClose();return}}
 if(e.key==='Enter'&&!e.shiftKey&&!e.ctrlKey&&!e.isComposing){const v=ED.value,c=ED.selectionStart,st=v.lastIndexOf('\n',c-1)+1,m=v.slice(st,c).match(/^\s*\/r\s+(.+?)\s*$/i),r=m&&roll(m[1]);
  if(r){e.preventDefault();ED.setRangeText(r.txt+'\n',st,c,'end');touch()}}};

const TL=$('#tl');let rl=[];
TL.querySelector('.dq').innerHTML=[4,6,8,10,12,20,100].map(d=>`<button class="btn" data-d="${d}">d${d}</button>`).join('');
const IN=()=>ui.ini||(ui.ini={l:[],c:0,r:1});
function tlDraw(){const i=IN();$('#lg').innerHTML=rl.map(x=>`<div>${inline(x.txt)}</div>`).join('')||'<small>Nenhuma rolagem ainda</small>';$('#rd').textContent='· rodada '+i.r;
 $('#il').innerHTML=i.l.map((x,k)=>`<div class="${k===i.c?'cur':''}"><b>${x.v}</b><span>${esc(x.n)}</span><button data-x="${k}" aria-label="Remover">✕</button></div>`).join('')||'<small>Ninguém na ordem de iniciativa</small>'}
function doRoll(ex){const r=roll(ex);if(!r)return toast('Expressão inválida. Exemplo: 2d6+3');rl.unshift(r);rl=rl.slice(0,6);tlDraw()}
TL.onclick=e=>{const b=e.target.closest('button');if(!b)return;const i=IN(),a=b.dataset.a;
 if(b.dataset.d)doRoll('1d'+b.dataset.d);
 if(a==='rl')doRoll($('#dx').value||'1d20');
 if(a==='ins'){if(ui.mode!=='edit'||!items[ui.open])return toast('Abra um documento em modo Editar.');if(!rl[0])return;ED.setRangeText('\n'+rl[0].txt+'\n',ED.selectionStart,ED.selectionEnd,'end');touch()}
 if(a==='ia'){const n=$('#in').value.trim();if(!n)return;const cur=i.l[i.c];i.l.push({n,v:+$('#iv').value||0});i.l.sort((x,y)=>y.v-x.v);if(cur)i.c=i.l.indexOf(cur);$('#in').value=$('#iv').value='';save()}
 if(a==='nx'&&i.l.length){i.c=(i.c+1)%i.l.length;if(!i.c)i.r++;save()}
 if(a==='ic'){ui.ini={l:[],c:0,r:1};save()}
 if(b.dataset.x!==undefined){const k=+b.dataset.x;i.l.splice(k,1);if(k<i.c)i.c--;if(i.c>=i.l.length)i.c=0;save()}
 tlDraw()};
$('#dx').onkeydown=e=>{if(e.key==='Enter')doRoll($('#dx').value||'1d20')};
$('#in').onkeydown=$('#iv').onkeydown=e=>{if(e.key==='Enter')TL.querySelector('[data-a=ia]').click()};
$('#tlb').onclick=e=>{e.stopPropagation();TM.hidden=true;if(!TL.hidden){TL.hidden=true;return}const r=e.currentTarget.getBoundingClientRect();
 TL.hidden=false;TL.style.top=(r.bottom+8)+'px';TL.style.left=Math.max(8,Math.min(r.left,innerWidth-TL.offsetWidth-8))+'px';tlDraw()};
document.addEventListener('click',e=>{if(!TL.hidden&&!TL.contains(e.target))TL.hidden=true});
addEventListener('keydown',e=>{if(e.key==='Escape')TL.hidden=true});

T.onclick=async e=>{if(performance.now()<mute)return;const r=e.target.closest('.row');if(!r)return;
 if(r.classList.contains('hit')){goTo(r.dataset.id);return}
 if(r.dataset.root){ui.folder=null;save();draw();return}
 const id=r.dataset.id,it=items[id],a=e.target.closest('button');
 if(a){const k=a.dataset.a;
  if(k==='lnk')copyText(`[${it.n.replace(/[\[\]]/g,'')}](#${id})`).then(()=>toast('Link copiado. Cole dentro de um documento.'));
  if(k==='ren'){const n=await nameQ('Renomear',it.n);if(n){it.n=n;save();draw();if(ui.open===id&&!dirty)TI.value=it.n}}
  if(k==='dup'){const c=clone(id,it.p,it.o+.5,it.n+' (cópia)');norm(it.p);save();draw();toast('Duplicado: '+c.n)}
  if(k==='del'){const ids=sub(id);if(!await ask('Excluir',ids.length>1?`"${it.n}" e mais ${ids.length-1} item(ns) dentro dela irão para a lixeira.`:`"${it.n}" irá para a lixeira.`,'Excluir'))return;
   const p=it.p,ts=Date.now();ids.forEach(i=>items[i].x=ts);it.xr=1;norm(p);if(ids.includes(ui.open)){ui.open=null;dirty=false;clearDraft();show()}if(ids.includes(ui.folder))ui.folder=p;save();draw();toast('Enviado para a lixeira',['Desfazer',()=>restore(id)])}
  if(k==='mov'){const L=[{l:'⌂ Raiz',v:'root',d:0,off:it.p===null}],w=(q,d)=>kids(q).filter(x=>x.t==='f').forEach(f=>{L.push({l:'▤ '+f.n,v:f.id,d,off:f.id===id||under(f.id,id)||f.id===it.p});w(f.id,d+1)});w(null,1);
   const m2=await modal({title:`Mover "${it.n}" para…`,choices:L,btns:[['Cancelar',null]]});if(m2.v)move(id,m2.v==='root'?null:m2.v,'in')}
  return}
 if(it.t==='f'){ui.folder=id;ui.exp[id]=!ui.exp[id];save();T.classList.add('anim');draw();setTimeout(()=>T.classList.remove('anim'),320)}else openDoc(id)};
$('#pv').onclick=async e=>{const c=e.target;
 if(c.matches&&c.matches('input[data-l]')){const was=dirty,L=ED.value.split('\n'),k=+c.dataset.l;L[k]=L[k].replace(/\[[ xX]\]/,c.checked?'[x]':'[ ]');ED.value=L.join('\n');touch();if(!was)await saveDoc(true);return}
 const a=c.closest('a[data-go]');if(a){e.preventDefault();goTo(a.dataset.go)}};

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
T.onpointerdown=e=>{const r=e.target.closest('.row');if(!r||r.dataset.root||r.classList.contains('hit')||e.target.closest('button')||(e.pointerType==='mouse'&&e.button))return;
 pd={id:r.dataset.id,x:e.clientX,y:e.clientY,touch:e.pointerType!=='mouse'};if(pd.touch)tm=setTimeout(go,350)};
addEventListener('pointermove',e=>{if(drag){drag.x=e.clientX;drag.y=e.clientY;over();return}
 if(pd&&Math.hypot(e.clientX-pd.x,e.clientY-pd.y)>(pd.touch?10:5)){if(pd.touch){clearTimeout(tm);pd=null}else go()}});
const stop=drop=>{clearTimeout(tm);if(drag){const{id,t,g}=drag;g.remove();document.body.classList.remove('drg');
 document.querySelectorAll('.dt').forEach(x=>x.classList.remove('dt','b','a','in'));drag=null;mute=performance.now()+80;if(drop&&t)move(id,t[0],t[1])}pd=null};
addEventListener('pointerup',()=>stop(true));addEventListener('pointercancel',()=>stop(false));
addEventListener('keydown',e=>{if(e.key==='Escape')stop(false);if((e.ctrlKey||e.metaKey)&&e.key==='s'){e.preventDefault();saveDoc()}});
addEventListener('touchmove',e=>{if(drag)e.preventDefault()},{passive:false});

/* ---------- botões ---------- */
$('#nf').onclick=()=>add('f');$('#nd').onclick=()=>add('d');$('#save').onclick=()=>saveDoc();
$('#menu').onclick=()=>document.body.classList.toggle('sb');
document.querySelectorAll('.seg button').forEach(b=>b.onclick=()=>{setMode(b.dataset.m);save()});
const touch=()=>{const d=items[ui.open];if(!d)return;dirty=ED.value!==d.c||TI.value.trim()!==d.n;flag();clearTimeout(dt);if(dirty)dt=setTimeout(draft,600);else clearDraft()};
TI.oninput=touch;ED.oninput=()=>{touch();acUpdate()};
$('#copy').onclick=()=>copyText(ED.value).then(()=>toast('Texto copiado'));
$('#img').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
 try{const b=await createImageBitmap(f),s=Math.min(1,1600/Math.max(b.width,b.height)),c=document.createElement('canvas');c.width=Math.round(b.width*s);c.height=Math.round(b.height*s);c.getContext('2d').drawImage(b,0,0,c.width,c.height);
  let blob=await new Promise(r=>c.toBlob(r,'image/webp',.82));if(!blob||blob.type!=='image/webp')blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.85));
  const id=uid();await tx('images','readwrite',t=>t.objectStore('images').put({id,blob}));
  ED.setRangeText(`\n![](img:${id})\n`,ED.selectionStart,ED.selectionEnd,'end');touch();toast('Imagem adicionada. Clique em Salvar.')}
 catch(x){toast('Não consegui ler essa imagem.')}};
$('#exp').onclick=async()=>{if(dirty)await saveDoc();
 const list=live().map(i=>({id:i.id,type:i.t==='f'?'folder':'doc',name:i.n,parent:i.p,order:i.o,content:i.c})),
  files=[{name:'dados.json',data:EN.encode(JSON.stringify({app:'caderno-do-mestre',version:2,exportedAt:new Date().toISOString(),items:list},null,1))}],ids=new Set();
 live().forEach(i=>{for(const m of i.c.matchAll(/\(img:(\w+)\)/g))ids.add(m[1])});
 for(const id of ids){const r=await tx('images','readonly',t=>t.objectStore('images').get(id));
  if(r)files.push({name:`imagens/${id}.${{'image/webp':'webp','image/png':'png'}[r.blob.type]||'jpg'}`,data:new Uint8Array(await r.blob.arrayBuffer())})}
 const a=document.createElement('a');a.href=URL.createObjectURL(zip(files));a.download='caderno-do-mestre-'+new Date().toISOString().slice(0,10)+'.zip';a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),6e4);ui.bk=Date.now();save();bkInfo();toast('Backup .zip baixado')};
$('#imp').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
 try{let txt,imgs={};
  if(/\.zip$/i.test(f.name)){const z=await unzip(f);if(!z['dados.json'])throw 0;txt=new TextDecoder().decode(z['dados.json']);
   for(const k in z){const m=k.match(/^imagens\/(\w+)\.(\w+)$/);if(m)imgs[m[1]]=new Blob([z[k]],{type:{webp:'image/webp',png:'image/png'}[m[2]]||'image/jpeg'})}}
  else txt=await f.text();
  const d=JSON.parse(txt),a=Array.isArray(d)?d:d.items;if(!Array.isArray(a))throw 0;const m={};
  a.forEach(x=>{if(x&&x.id&&(x.type==='folder'||x.type==='doc'))m[x.id]={id:String(x.id),t:x.type==='folder'?'f':'d',n:String(x.name||'Sem nome'),p:x.parent||null,o:+x.order||0,c:x.type==='doc'?String(x.content||''):''}});
  const v=Object.values(m);v.forEach(x=>{if(x.p&&(!m[x.p]||m[x.p].t!=='f'||x.p===x.id))x.p=null});
  v.forEach(x=>{let p=x.p,n=0;for(;p&&n<9999;p=m[p].p,n++)if(p===x.id)break;if(p)x.p=null});
  if(!v.length||!await ask('Importar backup',`Importar ${v.length} itens e ${Object.keys(imgs).length} imagens? Isso SUBSTITUI todos os dados atuais deste aparelho.`,'Substituir tudo'))return;
  await tx(['items','images'],'readwrite',t=>{t.objectStore('items').clear();const s=t.objectStore('images');s.clear();for(const id in imgs)s.put({id,blob:imgs[id]})});
  items=m;snap={};ui={open:null,folder:null,exp:{},mode:ui.mode,bk:ui.bk};dirty=false;clearDraft();await save();draw();show();toast('Backup importado')}
 catch(x){toast('Arquivo inválido.')}};
addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js');


/* ---------- temas ---------- */
const TH=[['padrao','Padrão',['#121418','#2a2f37','#e9ebef'],'#121418'],['claro','Claro',['#f4f5f7','#d5dbe6','#14284b'],'#f4f5f7'],['maldito','Mundo Maldito',['#0a0707','#7a1518','#e8211f'],'#0a0707'],['grok','Grok',['#000000','#1b1b25','#a9b8ff'],'#000000'],['dragonball','Dragon Ball',['#f28a1c','#2f6b2c','#c8231a'],'#0f0c08'],['cyberpunk','Cyberpunk',['#fcee0a','#00f0ff','#ff2a6d'],'#0a0612'],['gamer','Gamer',['#39ff14','#ff3df2','#4b4bd6'],'#0b0b1e'],['abyssal','Abyssal',['#4dd0e1','#0f4c75','#031425'],'#031425']];
const TM=$('#tm');
TM.innerHTML=TH.map(t=>`<button data-t="${t[0]}" role="menuitemradio"><span class="sw">${t[2].map(c=>`<i style="background:${c}"></i>`).join('')}</span>${t[1]}</button>`).join('');
function theme(id){const t=TH.find(x=>x[0]===id)||TH[0];document.documentElement.dataset.t=t[0];try{localStorage.setItem('caderno-tema',t[0])}catch(e){}
 const m=document.querySelector('meta[name=theme-color]');if(m)m.content=t[3];TM.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.t===t[0]))}
$('#thm').onclick=e=>{e.stopPropagation();TL.hidden=true;if(!TM.hidden){TM.hidden=true;return}const r=e.currentTarget.getBoundingClientRect();
 TM.hidden=false;TM.style.top=(r.bottom+8)+'px';TM.style.left=Math.max(8,Math.min(r.left,innerWidth-TM.offsetWidth-8))+'px'};
TM.onclick=e=>{const b=e.target.closest('button');if(b){theme(b.dataset.t);setTimeout(()=>TM.hidden=true,180)}};
document.addEventListener('click',e=>{if(!TM.hidden&&!TM.contains(e.target))TM.hidden=true});
addEventListener('keydown',e=>{if(e.key==='Escape')TM.hidden=true});
theme(document.documentElement.dataset.t);

/* ---------- início (migra dados antigos do localStorage, se houver) ---------- */
(async()=>{
 try{db=await open()}catch(e){return toast('Este navegador bloqueou o armazenamento.')}
 const all=await tx('items','readonly',t=>t.objectStore('items').getAll()),u=await tx('meta','readonly',t=>t.objectStore('meta').get('ui'));
 all.forEach(i=>items[i.id]=i);if(u)Object.assign(ui,u);
 if(!all.length)try{const d=JSON.parse(localStorage.getItem('caderno-mestre:v1')||'{}');if(d.items&&Object.keys(d.items).length){items=d.items;Object.assign(ui,d.ui||{})}}catch(e){}
 if(!items[ui.open])ui.open=null;if(!items[ui.folder])ui.folder=null;
 Object.values(items).forEach(i=>{if(i.x&&Date.now()-i.x>2592e6)delete items[i.id]});
 all.forEach(i=>snap[i.id]=JSON.stringify(i));await save();
 if(navigator.storage&&navigator.storage.persist)navigator.storage.persist();
 draw();show();bkInfo();if($('#bk').className==='warn')toast('Faça um backup: '+$('#bk').textContent.toLowerCase());
 try{const dr=JSON.parse(localStorage.getItem(DK)||'null'),o=dr&&items[dr.id];
  if(o&&!o.x&&(dr.c!==o.c||dr.t!==o.n)){const r=await modal({title:'Recuperar rascunho?',msg:`Encontrei texto não salvo em "${o.n}", de antes de a página fechar.`,btns:[['Descartar','d'],['Recuperar','r','pri']]});
   if(r.v==='r'){ui.open=dr.id;reveal(dr.id);draw();show();setMode('edit');TI.value=dr.t;ED.value=dr.c;touch()}else clearDraft()}}catch(e){}
})();
})();
