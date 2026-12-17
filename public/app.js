const el=id=>document.getElementById(id), msg=s=>el('status').textContent=s
let current,rows=[],active=false,ending,queue=Promise.resolve(),failures=[]
async function api(op,text,n=0,id=current){
 const r=await fetch('/api/meeting',{method:'POST',headers:{Authorization:'Bearer '+el('key').value,'Content-Type':'application/json'},body:JSON.stringify({op,id,text,n})})
 const data=await r.json()
 if(!r.ok)throw Error(data.error)
 return data
}
function click(id,fn){el(id).onclick=async()=>{try{await fn()}catch(e){msg(e.message)}}}
function render(){
 el('list').replaceChildren(new Option('Select a session',''),...rows.filter(r=>(r.title+' '+r.notes).toLowerCase().includes(el('search').value.toLowerCase())).map(r=>new Option(new Date(r.created_at).toLocaleDateString()+' · '+r.title,r.id)))
}
async function refresh(){rows=await api('list');render()}
click('enter',async()=>{await refresh();el('workspace').hidden=false;el('login').hidden=true;msg('')})
el('search').oninput=render
function show(row){
 current=row.id;el('list').value=current;el('editor').hidden=false;el('notes').value=row.notes
 el('review').checked=false;el('player').removeAttribute('src')
 el('transcript').textContent=Object.entries(row.parts).map(([i,t])=>'Segment '+(+i+1)+'\n'+t).join('\n\n')
}
el('list').onchange=async()=>{el('editor').hidden=true;const id=el('list').value;if(id)try{const r=await api('get',null,0,id);if(id===el('list').value)show(r)}catch(e){msg(e.message)}}
click('save',async()=>{show(await api('save',el('notes').value));await refresh();el('list').value=current;msg('Saved')})
click('generate',async()=>{if(confirm('Replace notes with a new draft?'))show(await api('summarize'))})
el('notes').oninput=()=>el('review').checked=false
function reviewed(){if(!el('review').checked||!el('notes').value.trim())throw Error('Review the notes and tick the sharing box first.');return el('notes').value}
click('share',()=>{const text=reviewed();if(!navigator.share)throw Error('Use Copy notes or Download notes on this browser.');return navigator.share({title:'Class notes',text})})
click('copy',async()=>{await navigator.clipboard.writeText(reviewed());msg('Notes copied')})
click('download',()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([reviewed()],{type:'text/plain'}));a.download='Class-notes.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)})
click('play',async()=>{el('player').src=(await api('play',null,+el('part').value-1)).url;await el('player').play()})
function clip(stream,options){
 const recorder=new MediaRecorder(stream,options),chunks=[]
 const done=new Promise((resolve,reject)=>{recorder.ondataavailable=e=>chunks.push(e.data);recorder.onstop=()=>resolve(new Blob(chunks,{type:options.mimeType}));recorder.onerror=e=>reject(e.error)})
 recorder.start()
 return ()=>{if(recorder.state==='recording')recorder.stop();return done}
}
async function store(video,audio,i){
 try{
 const {url}=await api('upload',null,i)
 const r=await fetch(url,{method:'PUT',headers:{'Content-Type':'video/webm'},body:video})
 if(!r.ok)throw Error('Storage '+r.status)
 }catch(e){failures.push('Video '+(i+1)+' '+e.message)}
 try{
 const text=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=reject;reader.readAsDataURL(audio)})
 await api('audio',text,i)
 }catch(e){failures.push('Audio '+(i+1)+' '+e.message)}
}
click('stop',()=>ending?.())
window.onbeforeunload=e=>{if(active){e.preventDefault();e.returnValue=''}}
click('start',async()=>{
 if(!el('consent').checked||!el('topic').value.trim())throw Error('Enter a topic and confirm permission.')
 const streams=[],ctx=new AudioContext()
 el('start').disabled=true;el('history').hidden=true;failures=[];active=true
 try{
 const tab=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:10},audio:true});streams.push(tab)
 const screen=tab.getVideoTracks()[0]
 if(screen.getSettings().displaySurface!=='browser'||!tab.getAudioTracks().length)throw Error('Select a browser tab with tab audio enabled.')
 const mic=await navigator.mediaDevices.getUserMedia({audio:true});streams.push(mic)
 await ctx.resume()
 const mix=ctx.createMediaStreamDestination()
 for(const s of streams)ctx.createMediaStreamSource(s).connect(mix)
 const full=new MediaStream([screen,...mix.stream.getAudioTracks()])
 el('editor').hidden=true;current=(await api('new',el('topic').value)).id
 let i=0,stop=false
 ending=()=>{stop=true;wake?.()}
 let wake
 for(const track of [...tab.getTracks(),...mic.getTracks()])track.onended=ending
 el('stop').disabled=false
 while(!stop&&screen.readyState==='live'){
 msg('● Recording tab + microphone · segment '+(i+1)+' · '+failures.length+' errors')
 const v=clip(full,{mimeType:'video/webm;codecs=vp8,opus',videoBitsPerSecond:1200000}),a=clip(mix.stream,{mimeType:'audio/webm',audioBitsPerSecond:64000})
 await new Promise(resolve=>{const timer=setTimeout(resolve,90000);wake=()=>{clearTimeout(timer);resolve()}})
 const blobs=Promise.all([v(),a()]),index=i++
 queue=queue.then(async()=>store(...await blobs,index)).catch(e=>failures.push(e.message))
 }
 streams.forEach(s=>s.getTracks().forEach(t=>t.stop()))
 el('stop').disabled=true;msg('Finishing uploads and drafting notes…');await queue
 await refresh();show(await api('get'))
 if(!failures.length)show(await api('summarize'))
 msg(failures.length?'Incomplete recording. '+failures.join(', '):'Draft ready for review')
 }finally{
 streams.forEach(s=>s.getTracks().forEach(t=>t.stop()));await ctx.close();active=false;ending=null
 el('start').disabled=false;el('stop').disabled=true;el('history').hidden=false;el('consent').checked=false
 }
})
