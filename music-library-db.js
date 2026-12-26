/* Ferhugar Music Library — local catalogue, no audio upload. */
(() => {
'use strict';
const DB='FerhugarMusicLibrary', STORE='tracks', VERSION=1;
let opening; const hashes=new WeakMap();
const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('fh-music-library-v1'):null;
const fields=['title','artist','album','genre','year','era','bpm','key','camelot'];
const clean=v=>String(v??'').replace(/\0/g,'').trim().slice(0,600);
const finite=v=>typeof v==='number'&&Number.isFinite(v)?v:null;
const number=v=>{if(v==null||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null};
function open(){
 if(!opening) opening=new Promise((resolve,reject)=>{
  const req=indexedDB.open(DB,VERSION);
  req.onupgradeneeded=()=>{const d=req.result;if(!d.objectStoreNames.contains(STORE))d.createObjectStore(STORE,{keyPath:'id'})};
  req.onsuccess=()=>{const d=req.result;d.onversionchange=()=>{d.close();opening=null};resolve(d)};
  req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Cierra otras versiones de Ferhugar y vuelve a intentarlo.'));
 }).catch(e=>{opening=null;throw e});
 return opening;
}
async function read(id){const d=await open();return new Promise((ok,no)=>{const r=d.transaction(STORE).objectStore(STORE).get(id);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}
async function all(){const d=await open();return new Promise((ok,no)=>{const r=d.transaction(STORE).objectStore(STORE).getAll();r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}
async function change(id,fn){
 const d=await open();let value;return new Promise((ok,no)=>{
  const tx=d.transaction(STORE,'readwrite'),s=tx.objectStore(STORE),r=s.get(id);
  r.onsuccess=()=>{try{value=fn(r.result);if(value)s.put(value);else s.delete(id)}catch(e){try{tx.abort()}catch{}no(e)}};
  tx.oncomplete=()=>{notify();ok(value)};tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error||Error('Cambio cancelado'));
 });
}
function notify(){channel?.postMessage({type:'updated'});window.dispatchEvent(new Event('fh-library-change'))}
channel?.addEventListener('message',e=>{if(e.data?.type==='updated')window.dispatchEvent(new Event('fh-library-change'))});
async function identity(f){
 if(!hashes.has(f))hashes.set(f,(async()=>{if(!crypto.subtle)throw Error('Abre Ferhugar desde su dirección HTTPS para usar el catálogo.');const a=await crypto.subtle.digest('SHA-256',await f.arrayBuffer());return Array.from(new Uint8Array(a),v=>v.toString(16).padStart(2,'0')).join('')})());
 return hashes.get(f);
}
const ascii=a=>String.fromCharCode(...a);
const sync=(a,i)=>a[i]*2097152+a[i+1]*16384+a[i+2]*128+a[i+3];
const txt=(a,enc)=>clean(new TextDecoder(['windows-1252','utf-16','utf-16be','utf-8'][enc]||'utf-8').decode(a));
function customFrame(a){let enc=a[0];if(enc>3)return null;let i=1;const step=enc===1||enc===2?2:1;
 for(;i+step<=a.length;i+=step){if(a[i]===0&&(step===1||a[i+1]===0))break}
 const name=txt(a.slice(1,i),enc).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase(),field=['EPOCA','ERA','DECADE','DECADA'].includes(name)?'era':['CAMELOT','CAMELOT KEY','CAMELOT_KEY','CAMELOTNUMBER'].includes(name)?'camelot':['BITRATE','BIT RATE','BIT_RATE','KBPS'].includes(name)?'bitrate':null;
 const val=a.slice(i+step),encoding=enc===1&&a[1]===254&&a[2]===255&&!(val[0]===255&&val[1]===254)&&!(val[0]===254&&val[1]===255)?2:enc;return field?{field,value:txt(val,encoding)}:null;
}
async function tags(f){
 const t={};let offset=0;
 const h=new Uint8Array(await f.slice(0,10).arrayBuffer());
 if(h.length===10&&ascii(h.slice(0,3))==='ID3'&&[2,3,4].includes(h[3])&&h.slice(6,10).every(n=>n<128)){
  let size=sync(h,6);offset=10+size+(h[3]===4&&(h[5]&16)?10:0);
  if(size<=16*1024*1024&&offset<=f.size&&!(h[5]&192)){
   const a=new Uint8Array(await f.slice(10,10+size).arrayBuffer()),ver=h[3],head=ver===2?6:10,dv=new DataView(a.buffer);
   const map={TIT2:'title',TPE1:'artist',TALB:'album',TCON:'genre',TYER:'year',TDRC:'year',TBPM:'bpm',TKEY:'key',TT2:'title',TP1:'artist',TAL:'album',TCO:'genre',TYE:'year',TBP:'bpm',TKE:'key'};
   for(let i=0;i+head<=a.length;){
    const id=ascii(a.slice(i,i+(ver===2?3:4)));if(!/^[A-Z0-9]{3,4}$/.test(id))break;
    const n=ver===2?a[i+3]*65536+a[i+4]*256+a[i+5]:ver===4?sync(a,i+4):dv.getUint32(i+4);
    if(n<1||i+head+n>a.length)break;
    const body=a.subarray(i+head,i+head+n);if((ver===2||!a[i+9])&&body[0]<=3){
     if(map[id])t[map[id]]=txt(body.subarray(1),body[0]);
     if(id==='TXXX'||id==='TXX'){const custom=customFrame(body);if(custom)t[custom.field]=custom.value}
    }
    i+=head+n;
   }
  }
 }
 if(f.size>=128){const a=new Uint8Array(await f.slice(-128).arrayBuffer());if(ascii(a.slice(0,3))==='TAG'){
  for(const [k,l,r] of [['title',3,33],['artist',33,63],['album',63,93],['year',93,97]])if(!t[k])t[k]=txt(a.slice(l,r),0)
 }}
 // First MPEG frame bitrate is not an average for VBR; only use it as an approximate fallback.
 let bitrate=null;
 const sample=new Uint8Array(await f.slice(Math.min(offset,f.size),Math.min(offset+65536,f.size)).arrayBuffer());
 for(let i=0;i+4<sample.length;i++){
  const h=sample[i+1],b=sample[i+2],v=(h>>3)&3,layer=(h>>1)&3,idx=b>>4,rate=(b>>2)&3;
  if(sample[i]!==255||(h&224)!==224||v===1||layer!==1||!idx||idx===15||rate===3)continue;
  const table=v===3?[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320]:[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160];
  const sr=[44100,48000,32000][rate]/(v===3?1:v===2?2:4),frame=Math.floor((v===3?144000:72000)*table[idx]/sr)+((b>>1)&1);
  if(i+frame+3<sample.length&&sample[i+frame]===255&&(sample[i+frame+1]&0xe0)===0xe0){bitrate=table[idx];break}
 }
 return {tags:t,frameBitrate:bitrate,exact:await inspectBitrate(f,offset)};
}
async function inspectBitrate(b,start){
 const read=async(blob,a,z)=>new Uint8Array(await blob.slice(a,z).arrayBuffer());let finish=b.size;if(finish-start>=128&&ascii(await read(b,finish-128,finish-125))==='TAG')finish-=128;
 let pos=start,end=finish,frames=0,total=0,duration=0,firstRate=0,vbr=false,cache=new Uint8Array(),offset=-1;
 if(end-pos>=32){const tail=await read(b,end-32,end);if(ascii(tail.slice(0,8))==='APETAGEX'){const n=new DataView(tail.buffer,tail.byteOffset,tail.byteLength).getUint32(12,true);if(n<32||n>end-pos)return null;end-=n;if(end-pos>=32){const header=await read(b,end-32,end);if(ascii(header.slice(0,8))==='APETAGEX')end-=32}}}
 const rates1=[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320],rates2=[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160],samples=[44100,48000,32000];
 while(pos+4<=end){
  if(pos<offset||pos+4>offset+cache.length){offset=pos;cache=await read(b,pos,Math.min(end,pos+262144))}
  const i=pos-offset,h0=cache[i],h1=cache[i+1],h2=cache[i+2],version=(h1>>3)&3,index=(h2>>4)&15,sr=(h2>>2)&3;
  if(h0!==255||(h1&224)!==224||version===1||((h1>>1)&3)!==1||index===0||index===15||sr===3){if(end-pos<=1048576&&(await read(b,pos,end)).every(v=>v===0))break;return null}
  const rate=(version===3?rates1:rates2)[index],hz=samples[sr]/(version===3?1:version===2?2:4),seconds=(version===3?1152:576)/hz,len=Math.floor((version===3?144000:72000)*rate/hz)+((h2>>1)&1);
  if(!rate||len<4||pos+len>end)return null;
  if(!frames)firstRate=rate;else if(rate!==firstRate)vbr=true;
  total+=rate*seconds;duration+=seconds;frames++;pos+=len;
 }
 if(end-pos>0&&!(await read(b,pos,end)).every(v=>v===0))return null;
 return frames>=2&&duration>0?{kbps:vbr?Math.round(total/duration):firstRate,vbr,frames,duration}:null;
}
function keyCode(value){
 const str=clean(value).replace(/♯/g,'#').replace(/♭/g,'b');
 if(/^(?:[1-9]|1[0-2])[AB]$/i.test(str))return str.toUpperCase();
 const m=str.match(/^([A-G])([#b]?)\s*(m|menor|minor|mayor|major)?$/i);if(!m)return '';
 const pc=({C:0,D:2,E:4,F:5,G:7,A:9,B:11}[m[1].toUpperCase()]+(m[2]==='#'?1:m[2].toLowerCase()==='b'?-1:0)+12)%12,minor=/^(m|menor|minor)$/i.test(m[3]||'');
 return (minor?[5,12,7,2,9,4,11,6,1,8,3,10]:[8,3,10,5,12,7,2,9,4,11,6,1])[pc]+(minor?'A':'B');
}
function id3Key(v){const m=clean(v).replace(/♯/g,'#').replace(/♭/g,'b').match(/^([A-G])([#b]?)\s*(m|menor|minor|mayor|major)?$/i);return m?m[1].toUpperCase()+m[2]+(/^(m|menor|minor)$/i.test(m[3]||'')?'m':''):''}
function values(r){
 const a=r.analysis||{}, t=r.tags||{}, o=r.overrides||{}, own=k=>Object.prototype.hasOwnProperty.call(o,k), get=k=>own(k)?o[k]:t[k]||'';
 const raw=own('bpm')?number(o.bpm):number(t.bpm)||a.bpm||null, key=own('key')?o.key:t.key||a.key||'';
 const year=get('year'),tagBitrate=parseFloat(t.bitrate),inferred=/^\d{4}/.test(year)?Math.floor(Number(year.slice(0,4))/10)*10+'s':'';
 return {title:get('title')||r.name.replace(/\.mp3$/i,''),artist:get('artist'),album:get('album'),genre:get('genre'),year,era:get('era')||(!own('era')?inferred:''),bpm:raw>0?raw:null,key,camelot:own('camelot')?keyCode(o.camelot):(own('key')?keyCode(key):keyCode(t.camelot)||keyCode(key)),bitrate:r.exactBitrate|| (a.duration>0?Math.round(r.size*8/a.duration/1000):r.frameBitrate|| (tagBitrate>0?tagBitrate:null)),bitrateType:r.exactBitrate?(r.vbr?'VBR medio':'CBR'):(a.duration>0?'promedio aprox.':r.frameBitrate?'primera trama':'etiqueta ID3'),duration:a.duration??r.mp3Duration??null};
}
async function capture(f,analysis=null){
 if(!f||!/\.mp3$/i.test(f.name))throw Error('Selecciona un MP3.');
 const id=await identity(f),parsed=await tags(f),now=Date.now(),path=clean(f.webkitRelativePath||f.name);
 const fresh={id,name:clean(f.name),size:f.size,lastModified:f.lastModified||0,paths:[path],tags:parsed.tags,frameBitrate:parsed.frameBitrate,exactBitrate:parsed.exact?.kbps||null,vbr:parsed.exact?.vbr||false,mp3Duration:parsed.exact?.duration||null,createdAt:now,updatedAt:now};
 return change(id,old=>{
  const r={...old,...fresh,createdAt:old?.createdAt||now,paths:[...new Set([...(old?.paths||[]),path])].slice(0,40),tags:{...old?.tags,...Object.fromEntries(Object.entries(parsed.tags).filter(([,v])=>v))},overrides:old?.overrides||{},favorite:!!old?.favorite};
  if(analysis){r.analysis={...(old?.analysis||{}),...Object.fromEntries(Object.entries(analysis).filter(([,v])=>v!==null&&v!==undefined&&v!=='')),at:now}}
  else if(old?.analysis)r.analysis=old.analysis;
  return r;
 });
}
async function captureAnalysis(f,t,m,state){
 const k=clean(t?.key);
 return capture(f,{bpm:finite(t?.bpm)>0?finite(t.bpm):null,key:keyCode(k)?k:null,lufs:finite(t?.loudness),sample:finite(t?.sample),rms:finite(t?.rms),suggested:finite(t?.suggested),tp:m&&!m.uncertain?finite(m.tp):null,crest:finite(m?.crest),variation:finite(m?.variation),duration:finite(m?.duration),state:clean(state)});
}
async function edit(id,overrides){return change(id,r=>{if(!r)throw Error('La pista ya no está en el catálogo.');const o={};for(const k of fields)if(Object.prototype.hasOwnProperty.call(overrides,k))o[k]=clean(overrides[k]);return {...r,overrides:o,updatedAt:Date.now()}})}
async function favorite(id){return change(id,r=>{if(!r)throw Error('Pista no encontrada.');return {...r,favorite:!r.favorite,updatedAt:Date.now()}})}
async function remove(id){return change(id,()=>null)}
function sanitize(r){
 if(!r||!/^([a-f0-9]{64})$/.test(r.id)||!clean(r.name)||!Number.isFinite(r.size)||r.size<1)throw Error('Registro de copia no válido.');
 const tags={},overrides={};if(r.tags?.bitrate)tags.bitrate=clean(r.tags.bitrate);for(const k of fields){if(r.tags&&Object.prototype.hasOwnProperty.call(r.tags,k))tags[k]=clean(r.tags[k]);if(r.overrides&&Object.prototype.hasOwnProperty.call(r.overrides,k))overrides[k]=clean(r.overrides[k])}
 const now=Date.now(),out={id:r.id,name:clean(r.name),size:r.size,lastModified:finite(r.lastModified)||0,paths:Array.isArray(r.paths)?r.paths.map(clean).filter(Boolean).slice(0,40):[clean(r.name)],tags,overrides,favorite:!!r.favorite,createdAt:finite(r.createdAt)||now,updatedAt:finite(r.updatedAt)||now,frameBitrate:finite(r.frameBitrate),exactBitrate:finite(r.exactBitrate),vbr:!!r.vbr,mp3Duration:finite(r.mp3Duration)};
 if(r.analysis&&typeof r.analysis==='object'){out.analysis={key:clean(r.analysis.key),state:clean(r.analysis.state)};for(const k of ['bpm','lufs','sample','rms','suggested','tp','crest','variation','duration','at'])out.analysis[k]=finite(r.analysis[k])}
 return out;
}
async function mergeBackup(data){
 if(data?.format!=='ferhugar-music-library-v1'||!Array.isArray(data.tracks))throw Error('Selecciona una copia JSON de Ferhugar Music Library.');
 const list=data.tracks.map(sanitize);let count=0;for(const r of list){await change(r.id,old=>{
  if(!old){count++;return r}if(r.updatedAt>old.updatedAt){count++;return {...r,analysis:r.analysis||old.analysis,paths:[...new Set([...(old.paths||[]),...r.paths])].slice(0,40)}}return {...old,analysis:old.analysis||r.analysis,paths:[...new Set([...(old.paths||[]),...r.paths])].slice(0,40)}
 })}return count;
}
window.FHMusicDB={all,read,identity,capture,captureAnalysis,edit,favorite,remove,mergeBackup,values,keyCode,id3Key,fields};
})();