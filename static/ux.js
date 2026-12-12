(()=>{
document.body.classList.add('home');
const hb=document.createElement('button');hb.id='homeBtn';hb.className='s';hb.type='button';hb.textContent='\u2302 Home';hb.onclick=()=>go('dash');
$('header').insertBefore(hb,$('#nav'));
const SS=()=>(localStorage.sdSS||'https://sitesafe-5oqc.onrender.com').replace(/\/+$/,'');
const ssq=p=>SS()+p+(localStorage.sdSSTok?(p.includes('?')?'&':'?')+'token='+encodeURIComponent(localStorage.sdSSTok):'');
let FN=null;
async function ssFindings(date){
 const r=await fetch(ssq('/api/findings?date='+encodeURIComponent(date)));if(!r.ok)throw new Error(r.status);const list=await r.json();
 if(!FN){try{const f=await(await fetch(ssq('/api/failures'))).json();FN={};f.failures.forEach(x=>FN[x.id]=x.name)}catch{FN={}}}
 return list}
const ssLine=f=>'SiteSafe '+f.no+' ['+f.risk+'] '+f.element+': '+((f.types||[]).map(t=>FN[t]||t).join(', ')||'defect')+(f.width_mm!=null?' ('+f.width_mm+' mm)':'')+' - '+f.status+(f.action?'. Action: '+String(f.action).slice(0,160):'');
const ITEMS=[['Weather',r=>r.weather],['Work done',r=>r.work_done],['Labour',r=>r.labour],['Plant',r=>r.equipment],['Safety',r=>r.safety],['Photos',r=>r.photo_count>0]];
const ok=v=>v===true||(typeof v==='string'&&v.trim()!=='');
async function renderToday(){
 const box=$('#today');if(!box)return;let r=null,off=false,n=0;
 try{const l=await api('/api/reports?q='+today());const t=l.filter(x=>x.report_date===today());r=t.find(x=>!localStorage.sdProj||x.project===localStorage.sdProj)||t[0]||null}catch{off=true}
 try{n=(await qAll()).length}catch{}
 const d=r?ITEMS.filter(i=>ok(i[1](r))).length:0;
 let h='<h3>Today&#8217;s Diary <span class="mut">'+esc(today())+'</span></h3>';
 if(r)h+='<div class="bar"><i style="width:'+Math.round(d/ITEMS.length*100)+'%"></i></div><div class="mut">'+d+' of '+ITEMS.length+' sections done</div><div class="steps">'+ITEMS.map(i=>'<span>'+(ok(i[1](r))?'&#9989;':'&#11036;')+' '+i[0]+'</span>').join('')+'</div>';
 else h+='<div class="mut">'+(off?'Offline - progress unavailable.':'No diary started for today yet.')+'</div>';
 h+='<button type="button" class="p big" id="tdGo">'+(r?'&#9998; Continue today&#8217;s diary':'&#10133; Start today&#8217;s diary')+'</button><button type="button" class="s big" id="tdReg">&#128203; View Reports</button><button type="button" class="s" id="tdSet">&#9881; Settings</button>';
 if(n)h+='<div class="warn" style="margin-top:8px">'+n+' report(s) waiting to sync</div>';
 box.innerHTML=h;
 $('#tdGo').onclick=()=>{if(r)openR(r.id);else{newForm();go('new')}};
 $('#tdReg').onclick=()=>go('reg');$('#tdSet').onclick=()=>go('set');
 ssFindings(today()).then(l=>{if(!l.length)return;const hi=l.filter(x=>['Critical','High'].includes(x.risk)&&x.status!=='Closed').length;
  box.insertAdjacentHTML('beforeend','<div class="warn" style="margin-top:8px">&#128279; '+l.length+' SiteSafe finding(s) today'+(hi?' &middot; '+hi+' critical/high open':'')+'</div>')}).catch(()=>{})}
const _go=go;window.go=function(id){document.body.classList.toggle('home',id==='dash');scrollTo(0,0);const v=_go(id);if(id==='dash')renderToday();return v};
const WX=c=>c<=1?'Clear':(c<=3||c===45||c===48)?'Cloudy':[51,53,55,56,57,61,80].includes(c)?'Light rain':[63,65,66,67,81,82,95,96,97,99].includes(c)?'Heavy rain':[71,73,75,77,85,86].includes(c)?'Cold':'Cloudy';
function autoWx(silent){
 const f=$('#f');
 if(!navigator.geolocation||!navigator.onLine){if(!silent)msg('Weather needs a connection and location');return}
 navigator.geolocation.getCurrentPosition(async p=>{try{
  const la=p.coords.latitude,lo=p.coords.longitude;
  const j=await(await fetch('https://api.open-meteo.com/v1/forecast?latitude='+la.toFixed(4)+'&longitude='+lo.toFixed(4)+'&current=temperature_2m,wind_speed_10m,weather_code')).json();
  const c=j.current;let w=WX(c.weather_code);
  if(w!=='Light rain'&&w!=='Heavy rain'){if(c.wind_speed_10m>=30)w='Windy';else if(c.temperature_2m>=32)w='Hot';else if(c.temperature_2m<=5)w='Cold'}
  if(!f.weather.value)f.weather.value=w;
  if(!f.temperature.value)f.temperature.value=Math.round(c.temperature_2m)+' C';
  if(!f.gps.value){const v=la.toFixed(6)+', '+lo.toFixed(6);f.gps.value=v;$('#gpsT').textContent=v}
  msg('Weather filled from your location')}catch{if(!silent)msg('Could not get the weather')}},
  ()=>{if(!silent)msg('Location not available')},{timeout:8000,maximumAge:600000})}
$('#bWx').onclick=()=>autoWx(false);
async function autoSilent(){try{const s=await navigator.permissions.query({name:'geolocation'});if(s.state==='granted')autoWx(true)}catch{}}
const _nf=newForm;window.newForm=function(){const v=_nf();if(editId===null)setTimeout(autoSilent,300);return v};
const _bf=buildFD;window.buildFD=async function(){const fd=await _bf();
 if(editId===null){const f=$('#f');[['project','sdProj'],['contractor','sdCont'],['author','sdAuth'],['labour','sdLabour'],['equipment','sdEquip']].forEach(([k,s])=>{const v=(f.elements[k].value||'').trim();if(v)localStorage[s]=v})}
 return fd};
[['labour','sdLabour'],['equipment','sdEquip']].forEach(([k,s])=>{const t=$('#f').elements[k];const b=document.createElement('button');b.type='button';b.className='s';b.textContent='\u21bb Copy from last report';
 b.onclick=()=>{const v=localStorage[s];if(v){t.value=v;t.dispatchEvent(new Event('change',{bubbles:true}))}else msg('Nothing saved yet')};t.after(b)});
const st=$('#f').elements.safety,sb=document.createElement('button');sb.type='button';sb.className='s';sb.textContent='\ud83d\udd17 Add SiteSafe findings for this date';
sb.onclick=async()=>{const d=$('#f').report_date.value||today();
 try{const l=await ssFindings(d);if(!l.length)return msg('No SiteSafe findings for '+d);
  const add=l.map(ssLine).filter(s=>!st.value.includes(s.split(' ')[1]));
  if(!add.length)return msg('Already added');
  st.value+=(st.value?'\n':'')+add.join('\n');st.dispatchEvent(new Event('change',{bubbles:true}));msg(add.length+' finding(s) added')}
 catch{msg('Could not reach SiteSafe (offline, or wrong address or token)')}};
st.after(sb);
$('#sAuth').closest('.grid').insertAdjacentHTML('beforeend','<div><label>SiteSafe address</label><input id="sSS" placeholder="https://sitesafe-5oqc.onrender.com"></div><div><label>SiteSafe access token (if used)</label><input id="sSST" type="password"></div>');
$('#sSS').value=localStorage.sdSS||'';$('#sSST').value=localStorage.sdSSTok||'';
$('#sSS').onchange=e=>{localStorage.sdSS=e.target.value.trim();msg('Saved')};$('#sSST').onchange=e=>{localStorage.sdSSTok=e.target.value.trim();msg('Saved')};
renderToday();
})();
