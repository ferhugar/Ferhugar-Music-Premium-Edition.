(() => {
'use strict';
const db=window.FHMusicDB,e=id=>document.getElementById(id);
let tracks=[],tab='all',page=0,editId='',editBaseline={},busy=false,stop=false,timer,refreshVersion=0;
const pageSize=50,locale='es-ES',nf=new Intl.NumberFormat(locale,{maximumFractionDigits:1}),fmt=(v,u='')=>typeof v==='number'&&Number.isFinite(v)?nf.format(v)+(u?' '+u:''):'—';
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const coll=new Intl.Collator(locale,{numeric:true,sensitivity:'base'}), $=(tag,text,cls)=>{const a=document.createElement(tag);if(text!=null)a.textContent=text;if(cls)a.className=cls;return a};
const status=(m,error=false)=>{e('status').textContent=m;e('status').classList.toggle('error',error)};
const fullSize=n=>n>=1e9?fmt(n/1e9,'GB'):n>=1e6?fmt(n/1e6,'MB'):n>=1000?fmt(n/1000,'KB'):fmt(n,'B');
const duration=n=>Number.isFinite(n)&&n>=0?Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0'):'—';
function choices(id,items,blank){
 const sel=e(id),current=sel.value;const opt=(v,t)=>{const o=$('option',t);o.value=v;return o};sel.replaceChildren(opt('',blank),...items.map(v=>opt(v,v)));if(items.includes(current))sel.value=current;
}
function renderStats(){
 const vv=tracks.map(db.values);
 e('total').textContent=nf.format(tracks.length);
 e('analyzed').textContent=nf.format(tracks.filter(r=>r.analysis?.at).length);
 e('ready').textContent=nf.format(vv.filter(v=>v.bpm&&v.camelot).length);
 e('size').textContent=fullSize(tracks.reduce((sum,r)=>sum+r.size,0));
 choices('genre',[...new Set(vv.map(v=>v.genre).filter(Boolean))].sort(coll.compare),'Todos');
 choices('era',[...new Set(vv.map(v=>v.era).filter(Boolean))].sort(coll.compare),'Todas');
 const group=new Map();for(const v of vv){const k=v.genre||'Sin género';group.set(k,(group.get(k)||0)+1)}
 e('bars').replaceChildren();if(!group.size)e('bars').append($('span','Sin datos todavía.','note'));
 else for(const [name,n] of [...group].sort((a,b)=>b[1]-a[1]).slice(0,7)){
  const bar=$('div',null,'bar'),label=$('span',name),rail=$('div',null,'rail'),fill=$('div',null,'fill');label.title=name;fill.style.width=(100*n/tracks.length)+'%';rail.append(fill);bar.append(label,rail,$('span',nf.format(n)));e('bars').append(bar)
 }
}
function filtered(){
 const q=norm(e('search').value).trim().split(/\s+/).filter(Boolean),g=e('genre').value,era=e('era').value;
 const list=tracks.map(r=>({r,v:db.values(r)})).filter(({r,v})=>{
  if(tab==='analyzed'&&!r.analysis?.at||tab==='pending'&&r.analysis?.at||tab==='favorites'&&!r.favorite)return false;
  if(g&&v.genre!==g||era&&v.era!==era)return false;
  return q.every(p=>norm([r.name,...(r.paths||[]),...Object.values(v)].join(' ')).includes(p));
 });
 const order=e('sort').value;
 list.sort((a,b)=>order==='title'?coll.compare(a.v.title,b.v.title):order==='artist'?coll.compare(a.v.artist||'zzz',b.v.artist||'zzz')||coll.compare(a.v.title,b.v.title):order==='bpm'?(a.v.bpm||Infinity)-(b.v.bpm||Infinity)||coll.compare(a.v.title,b.v.title):order==='bitrate'?(b.v.bitrate||0)-(a.v.bitrate||0):b.r.updatedAt-a.r.updatedAt);
 return list;
}
function renderRows(){
 const list=filtered(),pages=Math.max(1,Math.ceil(list.length/pageSize));page=Math.max(0,Math.min(page,pages-1));
 e('count').textContent=nf.format(list.length)+' de '+nf.format(tracks.length)+' canciones';
 e('rows').replaceChildren();e('empty').hidden=!!list.length;e('pager').hidden=list.length<=pageSize;
 if(!list.length){e('emptyTitle').textContent=tracks.length?'No hay coincidencias':'Aún no hay canciones';e('emptyText').textContent=tracks.length?'Prueba otros filtros o cambia el texto de búsqueda.':'Importa tu primera carpeta MP3 o completa un análisis en Ferhugar Music. Tu catálogo se actualizará automáticamente en este navegador.';e('emptyAction').textContent=tracks.length?'Limpiar filtros':'Añadir música'}
 const fragment=document.createDocumentFragment();
 for(const {r,v} of list.slice(page*pageSize,(page+1)*pageSize)){
  const tr=$('tr'),main=$('td'),track=$('div',null,'track'),disc=$('div',null,'disc'),info=$('div');
  info.style.minWidth='0';info.append($('span',v.title,'tracktitle'),$('span',v.artist||r.name,'artist'),$('span',[v.genre||'Sin género',v.era||'',v.bpm?fmt(v.bpm,'BPM'):'',v.camelot||'',v.bitrate?fmt(v.bitrate,'kbps'):'',r.analysis?.at?'Analizada':'Pendiente'].filter(Boolean).join(' · '),'mobile-meta'));track.append(disc,info);main.append(track);tr.append(main);
  const genre=$('td');genre.append($('span',v.genre||'—'),$('span',v.era||v.year||'','artist'));tr.append(genre);
  const tempo=$('td',fmt(v.bpm));tempo.title=r.overrides&&'bpm'in r.overrides?'Editado en catálogo':r.tags?.bpm?'Etiqueta ID3':'Estimación del analizador';tr.append(tempo,$('td',v.key||'—'));
  const key=$('td');key.append($('span',v.camelot||'—',v.camelot?'code':''));tr.append(key);
  const bitrate=$('td',v.bitrate?fmt(v.bitrate,'kbps'):'—');bitrate.title=v.bitrateType;tr.append(bitrate,$('td',fmt(r.analysis?.lufs)));
  const state=$('td');state.append($('span',r.analysis?.at?(r.analysis.state||'Analizada'):'Pendiente',r.analysis?.at?'state done':'state'));tr.append(state);
  const cell=$('td'),action=$('div',null,'rowactions'),fav=$('button',r.favorite?'★':'☆','star'+(r.favorite?' on':'')),edit=$('button','Ver ficha');
  fav.type='button';fav.title=r.favorite?'Quitar de favoritas':'Añadir a favoritas';fav.setAttribute('aria-label',fav.title);fav.onclick=async()=>{try{await db.favorite(r.id);await refresh()}catch(err){status(err.message,true)}};
  edit.type='button';edit.onclick=()=>openDetail(r.id);action.append(fav,edit);cell.append(action);tr.append(cell);fragment.append(tr)
 }
 e('rows').append(fragment);e('page').textContent='Página '+(page+1)+' de '+pages;e('prev').disabled=page===0;e('next').disabled=page>=pages-1;
}
async function refresh(){
 const version=++refreshVersion;
 try{const items=await db.all();if(version!==refreshVersion)return;tracks=items;e('sync').querySelector('span').textContent='Sincronización local activa';renderStats();renderRows()}
 catch(err){e('sync').querySelector('span').textContent='Catálogo no disponible';status('No se pudo abrir la base de datos: '+err.message,true)}
}
function schedule(){clearTimeout(timer);if(!busy)timer=setTimeout(refresh,240)}
window.addEventListener('fh-library-change',schedule);window.addEventListener('focus',schedule);document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule()});
e('search').oninput=()=>{page=0;renderRows()};for(const id of ['genre','era','sort'])e(id).onchange=()=>{page=0;renderRows()};
for(const b of e('tabs').querySelectorAll('[data-tab]'))b.onclick=()=>{tab=b.dataset.tab;page=0;e('tabs').querySelectorAll('button').forEach(x=>x.classList.toggle('active',x===b));renderRows()};
e('prev').onclick=()=>{page--;renderRows()};e('next').onclick=()=>{page++;renderRows()};
e('emptyAction').onclick=()=>{if(!tracks.length){e('files').click();return}tab='all';e('tabs').querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.dataset.tab==='all'));e('search').value=e('genre').value=e('era').value='';page=0;renderRows()};
e('pickFiles').onclick=()=>e('files').click();e('pickFolder').onclick=()=>e('folder').click();e('stop').onclick=()=>{stop=true;e('stop').disabled=true};
function lock(v){busy=v;for(const id of ['pickFiles','pickFolder','emptyAction','restore','backup','csv'])e(id).disabled=v;e('progress').hidden=!v}
async function loadFiles(fileList){
 const files=Array.from(fileList).filter(f=>/\.mp3$/i.test(f.name));if(!files.length){status('No se encontraron archivos MP3.');return}if(busy)return;
 let added=0,errors=0,processed=0;stop=false;e('stop').disabled=false;lock(true);e('progressBar').max=files.length;e('progressBar').value=0;
 status('Registrando etiquetas y huellas de archivo. No se modificarán los MP3.');
 try{for(const f of files){if(stop)break;e('progressText').textContent=processed+' / '+files.length;try{await db.capture(f);added++}catch(err){errors++;console.warn('Importación de pista',err)}processed++;e('progressBar').value=processed}}
 finally{lock(false);await refresh();status(added+' archivos registrados/actualizados'+(errors?' · '+errors+' no pudieron leerse':'')+(stop?' · Importación detenida':'')+'. Los archivos idénticos se consolidan por huella SHA-256.',errors>0)}
}
for(const id of ['files','folder'])e(id).onchange=async()=>{const files=Array.from(e(id).files);e(id).value='';await loadFiles(files)};
const labels={title:'Título',artist:'Artista',album:'Álbum',genre:'Género',year:'Año / fecha',era:'Época',bpm:'BPM',key:'Tonalidad',camelot:'Camelot'};
async function openDetail(id){try{
 const r=await db.read(id);if(!r)throw Error('Pista no disponible.');
 editId=id;const v=db.values(r);editBaseline={};e('fileName').textContent=r.name;e('filePath').textContent='Ubicación registrada: '+(r.paths||[]).join(' · ')+' · '+fullSize(r.size);
 e('editFields').replaceChildren();for(const k of db.fields){const label=$('label'),name=$('span',labels[k],'label'),input=$('input');input.name=k;input.id='edit-'+k;input.maxLength=600;input.value=v[k]??'';editBaseline[k]=input.value;if(k==='bpm'){input.type='number';input.min='1';input.max='999';input.step='0.1'}if(k==='key')input.placeholder='Ej. Am, C, 8A';if(k==='camelot')input.placeholder='Ej. 8A';label.append(name,input);e('editFields').append(label)}
 const metrics=[['Camelot',v.camelot||'—'],['Bitrate',v.bitrate?fmt(v.bitrate,'kbps'):'—'],['Duración',duration(v.duration)],['Sonoridad',fmt(r.analysis?.lufs,'LUFS')],['Pico verdadero',fmt(r.analysis?.tp,'dBTP')],['Factor de cresta',fmt(r.analysis?.crest,'dB')],['Pico de muestra',fmt(r.analysis?.sample,'dB')],['RMS',fmt(r.analysis?.rms,'dB')],['Ganancia sugerida',fmt(r.analysis?.suggested,'dB')]];
 e('metrics').replaceChildren(...metrics.map(([k,val])=>{const box=$('div');box.append($('strong',val),$('small',k));return box}));e('detail').showModal()
 }catch(err){status(err.message,true)}}
e('cancelEdit').onclick=()=>e('detail').close();e('editForm').onsubmit=async ev=>{ev.preventDefault();try{const r=await db.read(editId);if(!r)throw Error('Pista no encontrada.');const o={...r.overrides};for(const k of db.fields){const val=e('edit-'+k).value.trim();if(val!==editBaseline[k])o[k]=val}if(o.camelot&&!/^(?:[1-9]|1[0-2])[AB]$/i.test(o.camelot))throw Error('Indica un código Camelot válido, por ejemplo 8A.');if(o.key&&!db.keyCode(o.key))throw Error('Escribe una tonalidad válida, por ejemplo C, Am, F# menor o 8A.');await db.edit(editId,o);e('detail').close();await refresh();status('Ficha guardada en el catálogo.')}catch(err){status(err.message,true);alert(err.message)}};
e('removeTrack').onclick=async()=>{if(!confirm('¿Quitar esta pista del catálogo? El archivo MP3 no se borrará.'))return;try{await db.remove(editId);e('detail').close();await refresh();status('Registro eliminado. MP3 intacto.')}catch(err){status(err.message,true)}};
function download(content,type,name){const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=$('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}
const date=()=>new Date().toISOString().slice(0,10);
e('backup').onclick=async()=>{try{const tracks=await db.all();download(JSON.stringify({format:'ferhugar-music-library-v1',exportedAt:new Date().toISOString(),tracks},null,2),'application/json','Ferhugar_Music_Library_'+date()+'.json');status('Copia JSON preparada.')}catch(err){status(err.message,true)}};
e('restore').onclick=()=>e('backupFile').click();e('backupFile').onchange=async()=>{const f=e('backupFile').files[0];e('backupFile').value='';if(!f||busy)return;try{if(f.size>100*1024*1024)throw Error('Copia demasiado grande.');const a=JSON.parse(await f.text());if(!confirm('¿Combinar esta copia con la biblioteca actual? Se conservan las fichas más recientes.'))return;lock(true);e('stop').hidden=true;e('progressText').textContent='Combinando copia…';e('progressBar').removeAttribute('value');const n=await db.mergeBackup(a);status(n+' registros incorporados o actualizados.')}catch(err){status(err.message,true)}finally{lock(false);e('stop').hidden=false;await refresh()}};
const quote=x=>{let s=String(x??'');if(typeof x==='string'&&/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
e('csv').onclick=async()=>{try{const data=await db.all(),rows=[['Título','Artista','Álbum','Género','Año','Época','BPM','Tonalidad','Camelot','Bitrate kbps','Tipo bitrate','Duración s','LUFS','Pico verdadero dBTP','Pico muestra dB','RMS dB','Cresta dB','Estado','Archivo','Ruta','Favorita']];for(const r of data){const v=db.values(r);rows.push([v.title,v.artist,v.album,v.genre,v.year,v.era,v.bpm,v.key,v.camelot,v.bitrate,v.bitrateType,v.duration,r.analysis?.lufs,r.analysis?.tp,r.analysis?.sample,r.analysis?.rms,r.analysis?.crest,r.analysis?.state,r.name,(r.paths||[]).join(' | '),r.favorite?'Sí':'No'])}download('\ufeff'+rows.map(a=>a.map(quote).join(';')).join('\r\n'),'text/csv;charset=utf-8','Ferhugar_Music_Library_'+date()+'.csv');status('CSV preparado.')}catch(err){status(err.message,true)}};
refresh();
if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').catch(()=>{});
})();