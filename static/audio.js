(()=>{
let AQ=[],SAVED=[],rec=null,stream=null,timer=null,chunks=[];
const b=$('#bVoice');b.innerHTML='&#127908; Record voice note';
const holder=document.createElement('div');holder.id='audBox';b.parentElement.after(holder);
const mime=()=>['audio/webm;codecs=opus','audio/webm','audio/mp4','audio/ogg'].find(t=>window.MediaRecorder&&MediaRecorder.isTypeSupported(t))||'';
const ext=t=>/mp4/.test(t)?'m4a':/ogg/.test(t)?'ogg':'webm';
function draw(){let h='';
 SAVED.forEach(n=>h+='<div style="margin:6px 0"><audio controls preload="none" style="width:100%" src="'+T('/photos/'+n)+'"></audio><button type="button" class="d" data-adel="'+n+'">Delete</button></div>');
 AQ.forEach((a,i)=>h+='<div style="margin:6px 0"><audio controls style="width:100%" src="'+a.url+'"></audio><span class="mut">new &middot; not saved yet </span><button type="button" class="d" data-aq="'+i+'">Remove</button></div>');
 holder.innerHTML=h}
holder.onclick=async e=>{const t=e.target;
 if(t.dataset.aq!==undefined){URL.revokeObjectURL(AQ[t.dataset.aq].url);AQ.splice(t.dataset.aq,1);draw()}
 else if(t.dataset.adel){if(confirm('Delete this recording?')){try{await api('/api/reports/'+editId+'/audio/'+encodeURIComponent(t.dataset.adel),{method:'DELETE'});SAVED=SAVED.filter(x=>x!=t.dataset.adel);draw()}catch(err){msg('Error: '+err.message)}}}};
b.onclick=async()=>{
 if(rec&&rec.state==='recording'){rec.stop();return}
 if(!navigator.mediaDevices||!window.MediaRecorder)return msg('Audio recording is not supported in this browser');
 try{stream=await navigator.mediaDevices.getUserMedia({audio:true})}catch{return msg('Microphone permission was denied')}
 const m=mime(),t0=Date.now();chunks=[];rec=new MediaRecorder(stream,m?{mimeType:m}:{});
 rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
 rec.onstop=()=>{clearInterval(timer);stream.getTracks().forEach(t=>t.stop());b.innerHTML='&#127908; Record voice note';
  const blob=new Blob(chunks,{type:rec.mimeType||m||'audio/webm'});if(blob.size){AQ.push({blob,url:URL.createObjectURL(blob)});draw()}};
 rec.start();b.textContent='\u23f9 Stop (0:00)';
 timer=setInterval(()=>{const s=Math.floor((Date.now()-t0)/1000);b.textContent='\u23f9 Stop ('+Math.floor(s/60)+':'+String(s%60).padStart(2,'0')+')';if(s>=300)rec.stop()},500)};
const _bf=buildFD;window.buildFD=async function(){const fd=await _bf();AQ.forEach((a,i)=>fd.append('audio:'+i,a.blob,'note-'+i+'.'+ext(a.blob.type)));return fd};
const _open=openR;window.openR=async function(id){await _open(id);try{SAVED=(await api('/api/reports/'+id)).audio||[]}catch{SAVED=[]}draw()};
const reset=()=>{AQ.forEach(a=>URL.revokeObjectURL(a.url));AQ=[];SAVED=[];draw()};
const _go=go;window.go=function(id){if(id==='reg'||id==='dash')reset();return _go(id)};
const _nf=newForm;window.newForm=function(){reset();return _nf()};
})();
