{
const $=s=>document.querySelector(s);
const C=['var(--red)','var(--blue)','var(--amber)','var(--green)'];
const HEX=['#e6261f','#0a5cff','#ffb400','#00a05a'];
const KEY='wbsheet-v1';
const OLD_KEY='wbs-planner-v1'; // pre-rename key, read once so saved plans carry over
let seq=0;
const uid=()=>'t'+Date.now().toString(36)+(seq++).toString(36);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const fmt=d=>d.toLocaleDateString(undefined,{month:'short',day:'numeric'});

function codes(t){const of={},byCode={},cnt=[];t.forEach(x=>{cnt.length=x.lvl+1;cnt[x.lvl]=(cnt[x.lvl]||0)+1;const c=cnt.join('.');of[x.id]=c;byCode[c]=x.id});return{of,byCode}}
function tree(t){const par={},kids={'':[]},st=[];t.forEach(x=>{st.length=x.lvl;const p=x.lvl?st[x.lvl-1]:'';par[x.id]=p;kids[p].push(x.id);kids[x.id]=[];st[x.lvl]=x.id});return{par,kids}}
function fixLevels(t){t.forEach((x,i)=>{x.lvl=Math.max(0,Math.min(x.lvl|0,i?t[i-1].lvl+1:0))})}

function sample(){
  const rows=[[0,'Discovery'],[1,'Stakeholder interviews',5],[1,'Content audit',4,['1.1']],[1,'Requirements signed off',0,['1.2']],
  [0,'Design'],[1,'Sitemap',3,['1.3']],[1,'Wireframes',6,['2.1']],[1,'Visual design',8,['2.2']],
  [0,'Build'],[1,'Front end',10,['2.3']],[1,'CMS setup',6,['2.1']],[1,'Content migration',7,['3.2']],
  [0,'Launch'],[1,'QA and fixes',5,['3.1','3.3']],[1,'Go live',0,['4.1']]];
  const t=rows.map(([lvl,name,dur,d])=>({id:uid(),name,lvl,dur:dur===undefined?'':String(dur),deps:[],_d:d||[]}));
  const {byCode}=codes(t);t.forEach(x=>{x.deps=x._d.map(c=>byCode[c]).filter(Boolean);delete x._d});
  return{name:'Website relaunch',start:ymd(new Date()),work:true,mode:'tasks',sample:true,tasks:t};
}
function load(){try{const v=JSON.parse(localStorage.getItem(KEY)??localStorage.getItem(OLD_KEY));if(v&&Array.isArray(v.tasks))return v}catch(e){}return null}
function save(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}}

let S=load()||sample();
let cur=S.tasks[0]?.id,SC,AC={},dirty=false,tab='outline';
const past=[],fut=[];
function snap(){past.push(JSON.stringify(S));if(past.length>150)past.shift();fut.length=0;S.sample=false}
function undo(){if(!past.length)return;fut.push(JSON.stringify(S));S=JSON.parse(past.pop());syncHead();full(focusCur())}
function redo(){if(!fut.length)return;past.push(JSON.stringify(S));S=JSON.parse(fut.pop());syncHead();full(focusCur())}
const focusCur=()=>S.tasks.some(x=>x.id===cur)?{id:cur,f:'name'}:null;

/* dates */
function base(){const [y,m,d]=(S.start||ymd(new Date())).split('-').map(Number);const b=new Date(y,m-1,d);if(S.work)while(b.getDay()%6===0)b.setDate(b.getDate()+1);return b}
function at(n){if(n in AC)return AC[n];const b=base();if(!S.work)b.setDate(b.getDate()+n);else{let k=n;while(k>0){b.setDate(b.getDate()+1);if(b.getDay()%6)k--}}return AC[n]=b}
const endAt=x=>x.f>x.s?at(x.f-1):at(x.s);

/* scheduling: forward pass with summary roll-up */
function sched(){
  const t=S.tasks,by=Object.fromEntries(t.map(x=>[x.id,x])),{par,kids}=tree(t);
  const memo={},vis=new Set(),bad=new Set(),on={};
  const m=(k,f)=>{if(k in memo)return memo[k];if(vis.has(k)){bad.add(k.slice(2));return 0}vis.add(k);const v=f();vis.delete(k);return memo[k]=v};
  const isOn=id=>on[id]??=(kids[id].length?kids[id].map(isOn).some(Boolean):by[id].dur!=='');
  const es=id=>m('e:'+id,()=>Math.max(0,par[id]?es(par[id]):0,...by[id].deps.filter(d=>by[d]&&isOn(d)).map(fin)));
  const st=id=>m('s:'+id,()=>{const k=kids[id].filter(isOn);return k.length?Math.min(...k.map(st)):es(id)});
  const fin=id=>m('f:'+id,()=>{const k=kids[id].filter(isOn);return k.length?Math.max(...k.map(fin)):kids[id].length?st(id):st(id)+(+by[id].dur||0)});
  t.forEach(x=>isOn(x.id));const r={};t.forEach(x=>{r[x.id]={s:st(x.id),f:fin(x.id)}});
  return{r,on,bad,kids,par};
}

/* outline */
function renderTable(focus){
  const {of}=codes(S.tasks),{kids}=tree(S.tasks);
  $('#rows').innerHTML=S.tasks.map(x=>{const k=kids[x.id].length;return`<tr data-id="${x.id}" class="${k?'sum':''}${x.id===cur?' cur':''}">
<td class="c">${of[x.id]}</td>
<td class="nmc"><span class="st">${'*'.repeat(x.lvl+2)}</span><input class="nm" data-f="name" aria-label="Task name" value="${esc(x.name)}" placeholder="New task"></td>
<td class="s"><input data-f="dur" inputmode="numeric" aria-label="Duration in days" value="${k?'':esc(x.dur)}"${k?' disabled':''} placeholder="${k?'':'–'}"></td>
<td class="s"><input data-f="deps" aria-label="Starts after" value="${esc(x.deps.map(d=>of[d]).filter(Boolean).join(', '))}" placeholder=""></td>
<td class="c s" data-k="s"></td><td class="c s" data-k="f"></td></tr>`}).join('')||`<tr><td colspan="6" class="note" style="padding:16px 6px">No tasks yet. Press “+ Task” to start.</td></tr>`;
  renderDates();
  if(focus){const el=document.querySelector(`tr[data-id="${focus.id}"] [data-f="${focus.f}"]`);if(el){el.focus();const n=focus.c??el.value.length;try{el.setSelectionRange(n,n)}catch(e){}}}
}
function renderDates(){
  AC={};SC=sched();const {r,on,bad}=SC,{of}=codes(S.tasks);
  document.querySelectorAll('#rows tr[data-id]').forEach(tr=>{const id=tr.dataset.id,x=r[id],o=on[id];
    tr.classList.toggle('bad',bad.has(id));
    tr.querySelector('[data-k=s]').textContent=o?fmt(at(x.s)):'';
    tr.querySelector('[data-k=f]').textContent=o?fmt(endAt(x)):'';
    const di=tr.querySelector('[data-f=dur]');if(di.disabled)di.placeholder=o?(x.f-x.s)+'d':''});
  $('#err').textContent=bad.size?`Circular dependency around ${[...bad].map(id=>of[id]).filter(Boolean).join(', ')}. That link is ignored until you fix it.`:'';
  $('#samp').hidden=!S.sample;
}
let raf=0;
function renderViews(){cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>{renderWBS();renderGantt()})}
function full(focus){save();renderTable(focus);renderViews()}

/* WBS chart */
function renderWBS(){
  const t=S.tasks,{of}=codes(t),{kids}=tree(t),by=Object.fromEntries(t.map(x=>[x.id,x]));
  const lab=id=>`<b>${of[id]}</b>${esc(by[id].name)||'<i>Untitled</i>'}`;
  const node=(id,c)=>`<li><div class="node${kids[id].length?' sm':''}" tabindex="0" data-go="${id}" style="--c:${c}">${lab(id)}</div>${kids[id].length?`<ul>${kids[id].map(k=>node(k,c)).join('')}</ul>`:''}</li>`;
  const top=kids[''];
  $('#wbsc').innerHTML=`<div class="tree"><div class="node rootn">${esc(S.name)||'Project'}</div>${top.length?`<div class="l1">${top.map((id,i)=>`<div class="col"><div class="node l1n${i%4===2?' am':''}" tabindex="0" data-go="${id}" style="--c:${C[i%4]}">${lab(id)}</div>${kids[id].length?`<ul>${kids[id].map(k=>node(k,C[i%4])).join('')}</ul>`:''}</div>`).join('')}</div>`:'<p class="empty">Add tasks in the outline to grow the tree.</p>'}</div>`;
}

/* Gantt */
function renderGantt(){
  const t=S.tasks,{r,on}=SC,{of}=codes(t);
  if(!t.some(x=>on[x.id])){$('#ganttc').innerHTML='<p class="empty">No durations yet. Switch the outline to <b>Schedule</b> and give tasks a number of days; the chart fills in as you type.</p>';return}
  const span=Math.max(1,...t.filter(x=>on[x.id]).map(x=>r[x.id].f));
  const step=[1,2,5,10,20,50,100,200,500].find(s=>span/s<=7)||1000;
  const ticks=[];for(let k=0;k<span;k+=step)ticks.push(k);
  const pc=n=>(n/span*100)+'%';
  const byId=Object.fromEntries(t.map(x=>[x.id,x]));
  let ti=-1;
  const rows=t.map(x=>{if(x.lvl===0)ti++;const c=C[Math.max(0,ti)%4],o=on[x.id],q=r[x.id],sum=SC.kids[x.id].length;
    const tip=o?`${of[x.id]} ${x.name}: ${fmt(at(q.s))} – ${fmt(endAt(q))}${x.deps.length?' · after '+x.deps.map(d=>of[d]).join(', '):''}`:'';
    let bar='';
    if(o){if(sum)bar=`<i class="gsum" style="left:${pc(q.s)};width:${pc(Math.max(q.f-q.s,0.0001))}"></i>`;
      else if(q.f===q.s)bar=`<i class="gms" style="left:${pc(q.s)};--c:${c}"></i>`;
      else bar=`<i class="gbar" style="left:${pc(q.s)};width:calc(${pc(q.f-q.s)} - 2px);--c:${c}"></i>`}
    return`<div class="gr${sum?' gs':''}${o?'':' off'}" title="${esc(tip)}"><div class="gl" style="padding-left:${x.lvl*14}px"><small>${of[x.id]}</small>${esc(x.name)||'Untitled'}</div><div class="gt">${bar}</div></div>`}).join('');
  const days=S.work?'working days':'days';
  $('#ganttc').innerHTML=`<p class="ghead">Finishes ${fmt(at(span-1))}</p><p class="gsub">${span} ${days} from ${fmt(at(0))}. Bars are coloured by top-level branch; hover a bar for its dates and links.</p>
<div class="scroll"><div class="g"><div class="gr gh"><div class="gl"><small>WBS</small>Task</div><div class="gt">${ticks.map(k=>`<span class="tick" style="left:${pc(k)}">${fmt(at(k))}</span>`).join('')}</div></div>
<div class="gb"><div class="grid">${ticks.map(k=>`<i style="left:${pc(k)}"></i>`).join('')}</div>${rows}</div></div></div>`;
}

/* structure ops */
const idx=id=>S.tasks.findIndex(x=>x.id===id);
function bEnd(i){const t=S.tasks;let j=i+1;while(j<t.length&&t[j].lvl>t[i].lvl)j++;return j}
function add(){const t=S.tasks,i=idx(cur);snap();let pos=t.length,lvl=0;
  if(i>=0){const hasKids=bEnd(i)>i+1;pos=i+1;lvl=t[i].lvl+(hasKids?1:0)}
  const x={id:uid(),name:'',lvl,dur:'',deps:[]};t.splice(pos,0,x);cur=x.id;full({id:x.id,f:'name'})}
function indent(d,f){const t=S.tasks,i=idx(cur);if(i<0)return;if(d>0&&(i===0||t[i].lvl>t[i-1].lvl))return;if(d<0&&!t[i].lvl)return;
  snap();const e=bEnd(i);for(let k=i;k<e;k++)t[k].lvl+=d;full(f||{id:cur,f:'name'})}
function move(d,f){const t=S.tasks,i=idx(cur);if(i<0)return;const e=bEnd(i),L=t[i].lvl;
  if(d<0){let j=i-1;while(j>=0&&t[j].lvl>L)j--;if(j<0||t[j].lvl!==L)return;snap();t.splice(j,0,...t.splice(i,e-i))}
  else{if(e>=t.length||t[e].lvl!==L)return;const e2=bEnd(e);snap();t.splice(i,0,...t.splice(e,e2-e))}
  full(f||{id:cur,f:'name'})}
function del(){const t=S.tasks,i=idx(cur);if(i<0)return;snap();const e=bEnd(i);for(let k=i+1;k<e;k++)t[k].lvl--;
  const id=t[i].id;t.splice(i,1);fixLevels(t);t.forEach(x=>x.deps=x.deps.filter(d=>d!==id));
  const n=t[Math.max(0,i-1)];cur=n?.id;full(n?{id:n.id,f:'name'}:null)}

/* table events */
const rows=$('#rows');
rows.addEventListener('focusin',e=>{const tr=e.target.closest('tr[data-id]');if(!tr)return;dirty=false;if(cur!==tr.dataset.id){cur=tr.dataset.id;rows.querySelectorAll('tr.cur').forEach(r=>r.classList.remove('cur'));tr.classList.add('cur')}});
rows.addEventListener('input',e=>{const el=e.target,tr=el.closest('tr[data-id]');if(!tr)return;const x=S.tasks[idx(tr.dataset.id)];if(!x)return;
  if(!dirty){snap();dirty=true}
  const f=el.dataset.f;
  if(f==='name'){x.name=el.value;save();renderViews()}
  else if(f==='dur'){const v=el.value.replace(/\D/g,'').slice(0,4);if(v!==el.value)el.value=v;x.dur=v;save();renderDates();renderViews()}
});
function commitDeps(el){const tr=el.closest('tr[data-id]');const x=S.tasks[idx(tr.dataset.id)];if(!x)return;const {of,byCode}=codes(S.tasks);
  const ids=[...new Set(el.value.split(/[,;\s]+/).map(s=>byCode[s.replace(/\.$/,'')]).filter(id=>id&&id!==x.id))];
  if(ids.join()!==x.deps.join()){if(!dirty)snap();x.deps=ids;save();renderDates();renderViews()}
  el.value=x.deps.map(d=>of[d]).join(', ')}
rows.addEventListener('change',e=>{if(e.target.dataset.f==='deps')commitDeps(e.target)});
rows.addEventListener('keydown',e=>{const el=e.target,f=el.dataset.f,tr=el.closest('tr[data-id]');if(!f||!tr)return;
  if(e.key==='Enter'){e.preventDefault();if(f==='deps')commitDeps(el);add();return}
  if(e.key==='Tab'&&f==='name'){e.preventDefault();indent(e.shiftKey?-1:1,{id:cur,f,c:el.selectionStart});return}
  if(e.altKey&&(e.key==='ArrowUp'||e.key==='ArrowDown')){e.preventDefault();move(e.key==='ArrowUp'?-1:1,{id:cur,f,c:el.selectionStart});return}
  if(e.key==='ArrowUp'||e.key==='ArrowDown'){const n=e.key==='ArrowUp'?tr.previousElementSibling:tr.nextElementSibling;const t=n?.querySelector(`[data-f="${f}"]:not(:disabled)`)||n?.querySelector('[data-f=name]');if(t){e.preventDefault();if(f==='deps')commitDeps(el);t.focus()}return}
  if(e.key==='Backspace'&&f==='name'&&el.value===''){const i=idx(cur);if(i>=0&&bEnd(i)===i+1&&S.tasks.length>1){e.preventDefault();del()}}
});
document.addEventListener('keydown',e=>{if(!(e.ctrlKey||e.metaKey))return;const k=e.key.toLowerCase();if(k==='z'){e.preventDefault();e.shiftKey?redo():undo()}else if(k==='y'){e.preventDefault();redo()}});

/* toolbar */
const keep=()=>{const a=document.activeElement;return a?.dataset?.f&&a.closest('#rows')?{id:cur,f:a.dataset.f,c:a.selectionStart}:{id:cur,f:'name'}};
$('#bAdd').onclick=add;
$('#bIn').onclick=()=>indent(1,keep());
$('#bOut').onclick=()=>indent(-1,keep());
$('#bUp').onclick=()=>move(-1,keep());
$('#bDn').onclick=()=>move(1,keep());
$('#bDel').onclick=del;
$('#bUndo').onclick=undo;$('#bRedo').onclick=redo;
for(const b of document.querySelectorAll('.tools button'))b.addEventListener('mousedown',e=>e.preventDefault());

function setMode(m){const was=S.mode;S.mode=m;const o=$('#outline');o.classList.toggle('sch',m==='sch');o.classList.toggle('txt',m==='text');
  $('#mX').setAttribute('aria-pressed',m==='text');$('#mT').setAttribute('aria-pressed',m==='tasks');$('#mS').setAttribute('aria-pressed',m==='sch');
  if(m==='text')$('#txt').value=toText();else if(was==='text')renderTable();save()}
$('#mX').onclick=()=>setMode('text');$('#mT').onclick=()=>setMode('tasks');$('#mS').onclick=()=>setMode('sch');

/* PlantUML WBS text <-> tasks */
function toText(){return['* '+(S.name||'Project'),...S.tasks.map(x=>'*'.repeat(x.lvl+2)+' '+x.name)].join('\n')}
function pumlItems(txt){
  const items=[];txt.replace(/\r/g,'').split('\n').forEach(l=>{if(!l.trim()||/^\s*@(start|end)/i.test(l)||/^\s*'/.test(l))return;
    const m=l.match(/^\s*([*+\-]+)_?\s?(.*)$/);items.push(m?{d:m[1].length,name:m[2].trim()}:{d:2,name:l.trim()})});
  if(!items.length)return null;
  let root=null;const roots=items.filter(i=>i.d===1);
  if(roots.length===1&&items[0].d===1){root=items.shift().name;items.forEach(i=>i.lvl=i.d-2)}else items.forEach(i=>i.lvl=i.d-1);
  return{root,items};
}
function mergeItems(items){
  const old=S.tasks,used=new Set(),byName={};old.forEach(x=>(byName[x.name]??=[]).push(x));
  const t=items.map(i=>{const m=(byName[i.name]||[]).find(x=>!used.has(x.id));if(m){used.add(m.id);return{...m,lvl:i.lvl}}return{id:null,name:i.name,lvl:i.lvl,dur:'',deps:[]}});
  t.forEach((x,k)=>{if(x.id)return;const o=old[k];if(o&&!used.has(o.id)&&!items.some(i=>i.name===o.name)){used.add(o.id);Object.assign(x,{id:o.id,dur:o.dur,deps:o.deps})}else x.id=uid()});
  fixLevels(t);const ids=new Set(t.map(x=>x.id));t.forEach(x=>x.deps=x.deps.filter(d=>ids.has(d)&&d!==x.id));return t}
let txtT=0;
$('#txt').addEventListener('focus',()=>{dirty=false});
$('#txt').addEventListener('input',()=>{clearTimeout(txtT);txtT=setTimeout(()=>{const p=pumlItems($('#txt').value);if(!p)return;if(!dirty){snap();dirty=true}
  if(p.root!=null){S.name=p.root;$('#pname').value=p.root}S.tasks=mergeItems(p.items);if(!S.tasks.some(x=>x.id===cur))cur=S.tasks[0]?.id;save();renderDates();renderViews()},250)});
$('#txt').addEventListener('keydown',e=>{if(e.key!=='Tab')return;e.preventDefault();const ta=e.target,s=ta.selectionStart,v=ta.value,ls=v.lastIndexOf('\n',s-1)+1;
  if(e.shiftKey){if(/^[*+\-]{3,}/.test(v.slice(ls))){ta.value=v.slice(0,ls)+v.slice(ls+1);ta.selectionStart=ta.selectionEnd=Math.max(ls,s-1)}}
  else if(/^[*+\-]/.test(v.slice(ls))){ta.value=v.slice(0,ls)+v[ls]+v.slice(ls);ta.selectionStart=ta.selectionEnd=s+1}
  ta.dispatchEvent(new Event('input'))});
$('#txt').addEventListener('keydown',e=>{if(e.key!=='Enter'||e.shiftKey)return;const ta=e.target,s=ta.selectionStart,v=ta.value,ls=v.lastIndexOf('\n',s-1)+1,m=v.slice(ls).match(/^([*+\-]+)/);
  if(!m)return;e.preventDefault();const ins='\n'+m[1]+' ';ta.value=v.slice(0,s)+ins+v.slice(ta.selectionEnd);ta.selectionStart=ta.selectionEnd=s+ins.length;ta.dispatchEvent(new Event('input'))});

/* header fields */
function syncHead(){$('#pname').value=S.name||'';$('#pstart').value=S.start||'';$('#work').checked=!!S.work;setMode(S.mode||'tasks')}
$('#pname').addEventListener('input',e=>{S.name=e.target.value;save();renderViews()});
$('#pstart').addEventListener('change',e=>{snap();S.start=e.target.value||ymd(new Date());full()});
$('#work').addEventListener('change',e=>{snap();S.work=e.target.checked;full()});

/* tabs */
const wide=matchMedia('(min-width:1100px)');
function showTab(t){if(wide.matches&&t==='outline')t=tab==='gantt'?'gantt':'wbs';tab=t;
  for(const b of document.querySelectorAll('.tabs button'))b.setAttribute('aria-selected',b.dataset.t===t);
  $('#outline').hidden=t!=='outline';$('#wbs').hidden=t!=='wbs';$('#gantt').hidden=t!=='gantt'}
for(const b of document.querySelectorAll('.tabs button'))b.onclick=()=>showTab(b.dataset.t);
wide.addEventListener('change',()=>showTab(wide.matches?tab:tab));
$('#wbsc').addEventListener('click',e=>{const n=e.target.closest('[data-go]');if(!n)return;cur=n.dataset.go;if(!wide.matches)showTab('outline');renderTable({id:cur,f:'name'})});
$('#wbsc').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.dataset.go)e.target.click()});

/* import */

function parseImport(txt){
  const lines=txt.replace(/\r/g,'').split('\n').filter(l=>l.trim());if(!lines.length)return null;
  if(lines.some(l=>/^\s*@startwbs/i.test(l))||lines.filter(l=>!/^\s*@/.test(l)).every(l=>/^\s*[*+\-]+_?\s/.test(l))&&lines.some(l=>/^\s*\*\*/.test(l))){
    const p=pumlItems(txt);if(!p)return null;if(p.root!=null){S.name=p.root;$('#pname').value=p.root}
    const t=p.items.map(i=>({id:uid(),name:i.name,lvl:i.lvl,dur:'',deps:[]}));fixLevels(t);return t}
  if(/^\s*"?(wbs|outline|task)"?\s*[,;\t]/i.test(lines[0]))return WBSIO.fromRows(WBSIO.csv.read(txt),IOH);
  const st=[];return (t=>(fixLevels(t),t))(lines.map(l=>{
    const m=l.match(/^([ \t]*)(?:(\d+(?:\.\d+)*)\.?\s+|[-*•+]\s+)?(.*)$/);const ws=m[1].replace(/\t/g,'    ').length;let lvl;
    if(m[2])lvl=m[2].split('.').length-1;else{while(st.length&&ws<=st[st.length-1])st.pop();lvl=st.length;st.push(ws)}
    return{id:uid(),name:m[3].trim(),lvl,dur:'',deps:[]}}));
}
$('#bImp').onclick=()=>{$('#tImp').value='';$('#dImp').showModal()};
$('#iCancel').onclick=()=>$('#dImp').close();
$('#iGo').onclick=()=>{snap();const t=parseImport($('#tImp').value);if(!t||!t.length){S=JSON.parse(past.pop());$('#tImp').focus();return}
  S.tasks=t;cur=t[0].id;$('#dImp').close();if(t.some(x=>x.dur!==''))setMode('sch');else if(S.mode==='text')setMode('text');full(S.mode==='text'?null:{id:cur,f:'name'})};

/* export */

function drawio(){
  const t=S.tasks,{of}=codes(t),{kids}=tree(t),by=Object.fromEntries(t.map(x=>[x.id,x])),W=190,G=30,cells=[];let n=0;
  const v=(id,val,x,y,w,h,st)=>`<mxCell id="${id}" value="${esc(val)}" style="${st}" vertex="1" parent="1"><mxGeometry x="${x}" y="${y}" width="${w}" height="${h}" as="geometry"/></mxCell>`;
  const ed=(s,g,st)=>`<mxCell id="e${n++}" style="edgeStyle=orthogonalEdgeStyle;rounded=0;endArrow=none;html=1;strokeColor=#888888;strokeWidth=2;${st}" edge="1" parent="1" source="${s}" target="${g}"><mxGeometry relative="1" as="geometry"/></mxCell>`;
  const top=kids[''],tw=Math.max(W,top.length*(W+G)-G);
  cells.push(v('root',S.name||'Project',tw/2-W/2,0,W,56,'rounded=1;whiteSpace=wrap;html=1;fillColor=#111418;fontColor=#ffffff;fontStyle=1;strokeColor=none;fontSize=15;'));
  top.forEach((id,i)=>{const x=i*(W+G),h=HEX[i%4];let y=110;
    cells.push(v(id,of[id]+' '+by[id].name,x,y,W,56,`rounded=1;whiteSpace=wrap;html=1;fillColor=${h};fontColor=${i%4===2?'#111111':'#ffffff'};fontStyle=1;strokeColor=none;`));
    cells.push(ed('root',id,''));y+=56;
    const walk=(p,d)=>kids[p].forEach(k=>{y+=16;const ind=d*24;
      cells.push(v(k,of[k]+' '+by[k].name,x+ind,y,W-ind,44,`rounded=1;whiteSpace=wrap;html=1;fillColor=#ffffff;strokeColor=${h};strokeWidth=2;${kids[k].length?'fontStyle=1;':''}`));
      cells.push(ed(p,k,'exitX=0.08;exitY=1;exitDx=0;exitDy=0;entryX=0;entryY=0.5;entryDx=0;entryDy=0;strokeColor=#bbbbbb;'));y+=44;walk(k,d+1)});
    walk(id,1)});
  return`<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>${cells.join('')}</root></mxGraphModel>`}
function showOut(title,help,txt){$('#oTitle').textContent=title;$('#oHelp').textContent=help;$('#tOut').value=txt;$('#dOut').showModal();$('#tOut').select()}
async function copy(btn,txt,title,help){const old=btn.textContent;try{await navigator.clipboard.writeText(txt);btn.textContent='Copied';setTimeout(()=>btn.textContent=old,1600)}catch(e){showOut(title,help+' Your browser blocked the clipboard, so select all and copy.',txt)}}
$('#bPuml').onclick=e=>copy(e.currentTarget,'@startwbs\n'+toText()+'\n@endwbs','PlantUML WBS','Paste into any PlantUML editor.');
$('#bDio').onclick=e=>{copy(e.currentTarget,drawio(),'draw.io XML','In draw.io choose Extras › Edit Diagram, paste over the contents and press OK.')};
/* draw.io opens a diagram from the URL hash: #R + base64(deflate-raw(encodeURIComponent(xml))).
   The hash never reaches the server, so the plan stays in the browser. */
async function dioURL(){
  const z=new Uint8Array(await new Response(new Blob([encodeURIComponent(drawio())]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
  let b='';for(let i=0;i<z.length;i+=0x8000)b+=String.fromCharCode(...z.subarray(i,i+0x8000));
  return'https://app.diagrams.net/#R'+encodeURIComponent(btoa(b))}
$('#bDioOpen').onclick=async()=>{
  const w=window.open('','_blank'),fall=why=>{if(w)w.close();showOut('draw.io XML',why+' In draw.io choose Extras › Edit Diagram, paste over the contents and press OK.',drawio())};
  if(!w)return fall('Your browser blocked the new tab, so copy this instead.');
  try{w.opener=null;w.location.href=await dioURL()}catch(e){fall('This browser cannot build the draw.io link, so copy this instead.')}};
$('#oClose').onclick=()=>$('#dOut').close();
let armed=0;$('#bClr').onclick=e=>{const b=e.currentTarget;if(!armed){armed=setTimeout(()=>{armed=0;b.textContent='Clear all'},3000);b.textContent='Tap again to clear';return}
  clearTimeout(armed);armed=0;b.textContent='Clear all';snap();const x={id:uid(),name:'',lvl:0,dur:'',deps:[]};S.tasks=[x];S.name='';cur=x.id;setMode('tasks');syncHead();full({id:x.id,f:'name'})};

/* spreadsheet files through the IO driver */
const IOH={uid,fixLevels,codes,
  start:id=>SC.on[id]?at(SC.r[id].s):'',
  finish:id=>SC.on[id]?endAt(SC.r[id]):''};
let msgT=0;
function say(t,bad){const m=$('#iomsg');m.textContent=t;m.classList.toggle('bad',!!bad);clearTimeout(msgT);if(!bad)msgT=setTimeout(()=>m.textContent='',4000)}
const fname=ext=>((S.name||'plan').replace(/[^\p{L}\p{N} _.-]+/gu,'').trim()||'plan')+'.'+ext;
function applyImport(tasks,project){snap();S.tasks=tasks;cur=tasks[0].id;
  if(project){if(project.name!=null)S.name=project.name;if(project.start)S.start=project.start;if(project.work!=null)S.work=project.work}
  syncHead();if(tasks.some(x=>x.dur!==''))setMode('sch');else if(S.mode==='text')setMode('text');full(S.mode==='text'?null:{id:cur,f:'name'})}
$('#fOpen').addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
  say('Opening '+f.name+'…');
  try{const r=await WBSIO.open(f,IOH);
    if(r.text!=null){const t=parseImport(r.text);if(!t||!t.length)throw new Error('No tasks found in '+f.name+'.');applyImport(t,null)}
    else applyImport(r.tasks,r.project);
    say('Opened '+f.name+': '+S.tasks.length+' tasks.')}
  catch(err){say(err.message||'Could not open that file.',true)}});
async function saveAs(ext,btn){btn.disabled=true;
  try{const rows=WBSIO.toRows(S,IOH);
    const data=ext==='xlsx'?await WBSIO.xlsx.write(rows,S):WBSIO.csv.write(rows);
    const r=await WBSIO.save(fname(ext),data);say(r==='saved'?'Saved '+fname(ext)+'.':'Save cancelled.')}
  catch(err){say(err.message||'Could not save.',true)}
  finally{btn.disabled=false}}
document.querySelector('.fbtn').tabIndex=0;
document.querySelector('.fbtn').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('#fOpen').click()}});
$('#bXlsx').onclick=e=>saveAs('xlsx',e.currentTarget);
$('#bCsv').onclick=e=>saveAs('csv',e.currentTarget);

syncHead();showTab(wide.matches?'wbs':'outline');full();
}
