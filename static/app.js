const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const TABS=[['dash','Dashboard'],['new','New report'],['reg','Reports'],['set','Settings']];
const CHECK=["Toolbox talk held","PPE worn by all workers","Site induction done for new workers","Excavations / scaffolds inspected","Ladders and access in safe condition","Electrical leads and tools checked","Fire extinguishers / first aid available","Housekeeping and waste acceptable","Barricades and signage in place","No incidents or near-misses","Work permits in place where required"];
const LABELS=["","Progress","Before","After","Defect","Safety issue","Delivery","Weather delay","Instruction","Other"];
let token=localStorage.getItem('sdToken')||'',editId=null,queue=[],lastDraft='';
const H=()=>token?{'X-Token':token}:{};const T=u=>token?u+(u.includes('?')?'&':'?')+'token='+encodeURIComponent(token):u;
const esc=s=>(s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const today=()=>new Date().toISOString().slice(0,10);
const labOpts=v=>LABELS.map(l=>`<option value="${l}"${l==v?' selected':''}>${l||'No label'}</option>`).join('');
function msg(t){const m=$('#msg');m.textContent=t;m.style.display='block';setTimeout(()=>m.style.display='none',2800)}
async function api(u,o={}){o.headers={...H(),...(o.headers||{})};let r=await fetch(u,o);
 if(r.status==401){token=prompt('Access token')||'';localStorage.setItem('sdToken',token);r=await fetch(u,{...o,headers:{...(o.headers||{}),...H()}})}
 if(!r.ok){let e={};try{e=await r.json()}catch{}throw new Error(e.error||r.status)}return r.json()}
function go(id){$$('section').forEach(s=>s.classList.toggle('on',s.id==id));$$('#nav button').forEach(b=>b.classList.toggle('on',b.dataset.t==id));
 if(id=='dash')dash();if(id=='reg')list();if(id=='set')qInfo();if(id=='new'&&editId===null&&!$('#f').dataset.init)newForm()}
$('#nav').innerHTML=TABS.map(t=>`<button data-t="${t[0]}">${t[1]}</button>`).join('');
$('#nav').onclick=e=>{if(e.target.dataset.t){if(e.target.dataset.t=='new')newForm();go(e.target.dataset.t)}};
$('#chk').innerHTML=CHECK.map((c,i)=>`<label><input type="checkbox" data-c="${i}"> ${c}</label>`).join('');
$('#dlab').innerHTML=labOpts('');
function netState(){$('#net').textContent=navigator.onLine?'Online':'Offline - saving on this device'}
addEventListener('online',()=>{netState();sync()});addEventListener('offline',netState);netState();

async function dash(){try{const s=await api('/api/stats');
 $('#kpis').innerHTML=[['Reports today',s.today],['Reports this month',s.month],['Total reports',s.total],['Photos stored',s.photos]].map(k=>`<div class="card kc"><div class="kpi">${k[1]}</div>${k[0]}</div>`).join('');
 const li=a=>a.length?'<ul>'+a.map(x=>`<li><a href="#" data-open="${x.id}">${esc(x.report_date)} - ${esc(x.project)}</a>: ${esc(x.note.slice(0,120))}</li>`).join('')+'</ul>':'<span class="mut">None recorded</span>';
 $('#dDel').innerHTML=li(s.delays);$('#dSaf').innerHTML=li(s.safety)}catch(e){$('#kpis').innerHTML='<div class="card">Cannot reach server. You can still create reports; they will sync later.</div>'}}
document.addEventListener('click',e=>{const a=e.target.closest('[data-open]');if(a){e.preventDefault();openR(a.dataset.open)}});

async function list(){try{const l=await api('/api/reports?q='+encodeURIComponent($('#q').value));
 $('#projs').innerHTML=[...new Set(l.map(r=>r.project))].map(p=>`<option value="${esc(p)}">`).join('');
 $('#list').innerHTML=l.length?l.map(r=>`<div class="card item" data-open="${r.id}">${r.thumb?`<img src="${T('/photos/'+r.thumb)}">`:'<img>'}<div><b>${esc(r.project)}</b><span class="mut">${esc(r.report_date)}${r.contractor?' &middot; '+esc(r.contractor):''} &middot; ${esc(r.author)} &middot; ${esc(r.weather)}</span><div class="mut">${esc((r.work_done||'').slice(0,110))}</div></div><span class="badge" style="margin-left:auto">${r.photo_count} photo(s)</span></div>`).join(''):'<div class="mut">No reports yet.</div>'}catch(e){$('#list').innerHTML='<div class="mut">Offline - register not available.</div>'}}
$('#q').oninput=list;

function newForm(){editId=null;queue=[];const f=$('#f');f.reset();f.dataset.init=1;
 const ds=draftKey();f.report_date.value=today();
 const d=localStorage.getItem(ds);
 if(d){try{fill(JSON.parse(d),f);msg('Draft restored')}catch{f.project.value=localStorage.sdProj||'';f.author.value=localStorage.sdAuth||'';f.contractor.value=localStorage.sdCont||''}}
 else{f.project.value=localStorage.sdProj||'';f.author.value=localStorage.sdAuth||'';f.contractor.value=localStorage.sdCont||'';$$('#chk input').forEach(c=>c.checked=false)}
 lastDraft=d||'';
 $('#ft').textContent='New daily report';$('#saved').innerHTML='';if(!d)$('#gpsT').textContent='';clrSig();
 ['#pdf','#bDel'].forEach(s=>$(s).classList.add('hide'));drawQ();go('new')}
function fill(r,f){for(const k in r){if(f.elements[k]&&k!='photos'&&k!='checklist'&&k!='signature')f.elements[k].value=r[k]||''}
 let c=[];try{c=JSON.parse(r.checklist||'[]')}catch{}$$('#chk input').forEach((x,i)=>x.checked=!!(c[i]&&c[i].ok));
 $('#gpsT').textContent=r.gps||'';clrSig();if(r.signature){const im=new Image();im.onload=()=>sg.drawImage(im,0,0,300,100);im.src=r.signature;sc.dataset.d=1}
 queue=r.newPhotos||[];drawQ()}
async function openR(id){const r=await api('/api/reports/'+id);editId=id;const f=$('#f');f.reset();f.dataset.init=1;fill(r,f);
 $('#ft').textContent='Report #'+id;$('#pdf').href=T('/api/reports/'+id+'/pdf');['#pdf','#bDel'].forEach(s=>$(s).classList.remove('hide'));
 $('#saved').innerHTML=r.photos.map((p,i)=>`<div class="ph" data-p="${p.id}"><b>${i+1}</b><img src="${T('/photos/'+p.filename)}">${p.label?`<span class="lab">${esc(p.label)}</span>`:''}<span class="x">x</span><select data-plab="${p.id}">${labOpts(p.label||'')}</select><input value="${esc(p.caption)}" placeholder="Caption" data-cap="${p.id}"></div>`).join('');
 go('new')}
function drawQ(){$('#newp').innerHTML=queue.map((q,i)=>`<div class="ph"><b>new</b><img src="${q.url}">${q.lab?`<span class="lab">${esc(q.lab)}</span>`:''}<span class="x" data-i="${i}">x</span><select data-qlab="${i}">${labOpts(q.lab)}</select><input value="${esc(q.cap)}" placeholder="Caption" data-q="${i}"></div>`).join('')}
function addFiles(fs){const dl=$('#dlab').value;for(const f of fs)queue.push({f,url:URL.createObjectURL(f),cap:'',loc:$('#loc').value,lab:dl});drawQ()}
$('#bCam').onclick=()=>$('#cam').click();$('#bGal').onclick=()=>$('#gal').click();
$('#cam').onchange=e=>{addFiles(e.target.files);e.target.value=''};$('#gal').onchange=e=>{addFiles(e.target.files);e.target.value=''};
$('#newp').onclick=e=>{const i=e.target.dataset.i;if(i!==undefined){queue.splice(i,1);drawQ()}else if(e.target.tagName=='IMG')lb(e.target.src)};
$('#newp').oninput=e=>{if(e.target.dataset.q!==undefined)queue[e.target.dataset.q].cap=e.target.value};
$('#newp').onchange=e=>{if(e.target.dataset.qlab!==undefined)queue[e.target.dataset.qlab].lab=e.target.value};
$('#saved').onclick=async e=>{const d=e.target.closest('.ph');if(!d)return;if(e.target.className=='x'){if(confirm('Delete this photo?')){await api('/api/photos/'+d.dataset.p,{method:'DELETE'});d.remove()}}else if(e.target.tagName=='IMG')lb(e.target.src)};
$('#saved').onchange=async e=>{
 if(e.target.dataset.cap)await api('/api/photos/'+e.target.dataset.cap,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({caption:e.target.value})});
 if(e.target.dataset.plab){await api('/api/photos/'+e.target.dataset.plab,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({label:e.target.value})});
  const s=e.target.closest('.ph').querySelector('.lab');if(e.target.value){if(s)s.textContent=e.target.value;else e.target.closest('.ph').insertAdjacentHTML('beforeend',`<span class="lab">${esc(e.target.value)}</span>`)}else if(s)s.remove()}};
function lb(s){$('#lb img').src=s;$('#lb').style.display='flex'}$('#lb').onclick=()=>$('#lb').style.display='none';

$('#bGps').onclick=()=>navigator.geolocation?navigator.geolocation.getCurrentPosition(p=>{const v=p.coords.latitude.toFixed(6)+', '+p.coords.longitude.toFixed(6);$('#f').gps.value=v;$('#gpsT').textContent=v},()=>msg('GPS not available'),{enableHighAccuracy:true}):msg('GPS not supported');
$('#bVoice').onclick=()=>{const R=window.SpeechRecognition||window.webkitSpeechRecognition;if(!R)return msg('Voice not supported in this browser');
 const r=new R();r.lang='en-ZA';r.onresult=e=>{const t=e.results[0][0].transcript;const a=$('#f').work_done;a.value+=(a.value?'\n':'')+t};r.start();msg('Listening...')};
const sc=$('#sig'),sg=sc.getContext('2d');let dr=false;sg.lineWidth=2;sg.lineCap='round';
const pos=e=>{const b=sc.getBoundingClientRect();return[(e.clientX-b.left)*sc.width/b.width,(e.clientY-b.top)*sc.height/b.height]};
sc.onpointerdown=e=>{dr=true;sg.beginPath();sg.moveTo(...pos(e));sc.dataset.d=1};sc.onpointermove=e=>{if(dr){sg.lineTo(...pos(e));sg.stroke()}};sc.onpointerup=sc.onpointerleave=()=>dr=false;
function clrSig(){sg.clearRect(0,0,300,100);sc.dataset.d=''}$('#bSig').onclick=clrSig;

const draftKey=()=>'sdDraft-'+(localStorage.sdProj||'default')+'-'+today();
function saveDraft(){if(editId!==null)return;const f=$('#f');if(!f.dataset.init)return;
 const o={};['project','contractor','report_date','author','weather','temperature','rainfall_mm','work_done','labour','equipment','deliveries','delays','instructions','visitors','safety','next_day','gps'].forEach(k=>o[k]=f.elements[k]?f.elements[k].value:'');
 o.checklist=JSON.stringify(CHECK.map((c,i)=>({item:c,ok:$$('#chk input')[i].checked})));o.signature=sc.dataset.d?sc.toDataURL('image/png'):'';
 o.newPhotos=queue.map(q=>({cap:q.cap,loc:q.loc,lab:q.lab,url:q.url}));const s=JSON.stringify(o);
 if(s!==lastDraft){localStorage.setItem(draftKey(),s);lastDraft=s;$('#draft').textContent=' - draft saved '+new Date().toLocaleTimeString().slice(0,5)}}
setInterval(saveDraft,8000);$('#f').onchange=()=>saveDraft();

async function toBlob(q){if(q.blob)return q.blob;if(q.f)return q.f;const r=await fetch(q.url);const b=await r.blob();q.blob=new Blob([b],{type:b.type||'image/jpeg'});return q.blob}
function compress(blob){return new Promise(ok=>{const im=new Image();im.onload=()=>{let w=im.width,h=im.height;const m=Math.min(1,1600/Math.max(w,h));w*=m;h*=m;
 const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(im,0,0,w,h);
 c.toBlob(b=>ok(b&&b.size<blob.size?b:blob),'image/jpeg',.8)};im.onerror=()=>ok(blob);im.src=URL.createObjectURL(blob)})}
async function buildFD(){const f=$('#f'),fd=new FormData(f);
 fd.set('checklist',JSON.stringify(CHECK.map((c,i)=>({item:c,ok:$$('#chk input')[i].checked}))));fd.set('signature',sc.dataset.d?sc.toDataURL('image/png'):'');
 let i=0;for(const q of queue){const b=await compress(await toBlob(q));const n='photos:'+i;fd.append(n,b,(q.f?q.f.name:'photo')+'.jpg');fd.append('cap:'+i,q.cap);fd.append('loc:'+i,q.loc);fd.append('lab:'+i,q.lab||'');i++}
 return fd}
$('#f').onsubmit=async e=>{e.preventDefault();const b=$('#save');b.disabled=true;b.textContent='Saving...';const fd=await buildFD();
 try{if(!navigator.onLine)throw new TypeError('offline');await api(editId!==null?'/api/reports/'+editId:'/api/reports',{method:editId!==null?'PUT':'POST',body:fd});msg('Saved');queue=[];localStorage.removeItem(draftKey());lastDraft='';go('reg')}
 catch(err){if(err instanceof TypeError&&editId===null){await qAdd(fd);msg('No connection - saved on this device, will sync automatically');queue=[];localStorage.removeItem(draftKey());lastDraft='';go('reg')}else msg('Error: '+err.message)}
 b.disabled=false;b.textContent='Save report'};
$('#bCancel').onclick=()=>go('reg');
$('#bDel').onclick=async()=>{if(confirm('Delete this whole report and its photos?')){await api('/api/reports/'+editId,{method:'DELETE'});editId=null;go('reg')}};
$('#bSet').onclick=()=>{localStorage.sdProj=$('#sProj').value;localStorage.sdCont=$('#sCont').value;localStorage.sdAuth=$('#sAuth').value;msg('Saved')};
$('#sProj').value=localStorage.sdProj||'';$('#sCont').value=localStorage.sdCont||'';$('#sAuth').value=localStorage.sdAuth||'';

const idb=new Promise((ok,no)=>{const r=indexedDB.open('sitediary',1);r.onupgradeneeded=()=>r.result.createObjectStore('q',{autoIncrement:true});r.onsuccess=()=>ok(r.result);r.onerror=no});
const tx=async(m,fn)=>{const d=await idb;return new Promise((ok,no)=>{const t=d.transaction('q',m),s=t.objectStore('q'),r=fn(s);t.oncomplete=()=>ok(r&&r.result);t.onerror=no})};
async function qAdd(fd){const item={f:[],p:[]};for(const [k,v] of fd.entries()){if(v instanceof File||v instanceof Blob)item.p.push([k,v,(v.name||'photo.jpg')]);else item.f.push([k,v])}await tx('readwrite',s=>s.add(item))}
async function qAll(){const d=await idb;return new Promise(ok=>{const o=[],c=d.transaction('q').objectStore('q').openCursor();c.onsuccess=()=>{const x=c.result;if(x){o.push([x.key,x.value]);x.continue()}else ok(o)}})}
async function qInfo(){$('#qInfo').textContent=(await qAll()).length+' report(s) waiting to sync'}
async function sync(){if(!navigator.onLine)return;let n=0;for(const [k,v] of await qAll()){const fd=new FormData();v.f.forEach(a=>fd.append(a[0],a[1]));v.p.forEach(a=>fd.append(a[0],a[1],a[2]));
 try{await api('/api/reports',{method:'POST',body:fd});await tx('readwrite',s=>s.delete(k));n++}catch{break}}if(n)msg(n+' queued report(s) synced');qInfo()}
$('#bSync').onclick=sync;

async function blobData(b){return new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result.split(',')[1]);r.onerror=no;r.readAsDataURL(b)})}
$('#bExp').onclick=async()=>{const q=(await qAll()).map(([k,v])=>v);
 const data={settings:{sdProj:localStorage.sdProj||'',sdCont:localStorage.sdCont||'',sdAuth:localStorage.sdAuth||'',sdToken:localStorage.getItem('sdToken')||''},
 draft:localStorage.getItem(draftKey())||'',queue:[]};
 for(const v of q){const o={f:v.f,p:[]};for(const [k,b,n] of v.p){o.p.push([k,await blobData(b),n,b.type||'image/jpeg'])}data.queue.push(o)}
 const a=document.createElement('a');a.href='data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify(data));
 a.download='sitediary-backup-'+today()+'.json';a.click();msg('Backup downloaded')};
$('#bImp').onchange=async e=>{const f=e.target.files[0];if(!f)return;if(!confirm('Restore this backup? It will overwrite settings, drafts and the offline queue on this device.')){e.target.value='';return}
 try{const d=JSON.parse(await f.text());
  for(const k in d.settings||{}){if(k=='sdToken'){if(d.settings[k])localStorage.setItem(k,d.settings[k])}else localStorage[k]=d.settings[k]||''}
  $('#sProj').value=localStorage.sdProj||'';$('#sCont').value=localStorage.sdCont||'';$('#sAuth').value=localStorage.sdAuth||'';
  if(d.draft)localStorage.setItem(draftKey(),d.draft);
  const keys=(await qAll()).map(a=>a[0]);for(const k of keys)await tx('readwrite',s=>s.delete(k));
  for(const v of d.queue||[]){const fd=new FormData();v.f.forEach(a=>fd.append(a[0],a[1]));
   for(const [k,b64,n,t] of v.p){const r=await fetch('data:'+t+';base64,'+b64);fd.append(k,await r.blob(),n)}
   await qAdd(fd)}
  msg('Backup restored');qInfo();sync()}catch(err){msg('Restore failed: '+err.message)}e.target.value=''};

if('serviceWorker'in navigator)navigator.serviceWorker.register('/static/sw.js');
go('dash');sync();
