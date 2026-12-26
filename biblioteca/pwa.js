/* Independent install and update controls. Shared catalogue remains in IndexedDB. */
(() => {
'use strict';
let installPrompt=null;
const standalone=()=>window.matchMedia('(display-mode: standalone)').matches||window.navigator.standalone===true;
function updateInstall(){const b=document.getElementById('installApp');if(b)b.hidden=standalone()}
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;updateInstall()});
window.addEventListener('appinstalled',()=>{installPrompt=null;const b=document.getElementById('installApp');if(b)b.hidden=true;const status=document.getElementById('status');if(status)status.textContent='Ferhugar Music Library instalada.'});
document.addEventListener('DOMContentLoaded',()=>{
 const e=id=>document.getElementById(id);
 updateInstall();
 const promptHelp=()=>{
  const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
  e('installInstructions').textContent=ios?'En Safari, pulsa Compartir y después «Añadir a pantalla de inicio». Tendrás un icono independiente de Ferhugar Music Library.':'En Chrome o Edge, abre el menú del navegador y elige «Instalar aplicación» o «Añadir a pantalla de inicio». En Android utiliza Chrome. Si ya está instalada, ábrela desde su icono.';
  e('installHelp').showModal();
 };
 e('closeInstall').onclick=()=>e('installHelp').close();
 e('installApp').onclick=async()=>{
  if(standalone()){updateInstall();return}
  if(!installPrompt){promptHelp();return}
  const p=installPrompt;installPrompt=null;
  try{await p.prompt();const choice=await p.userChoice;if(choice.outcome==='accepted'){e('installApp').hidden=true;e('status').textContent='Instalación aceptada.'}else updateInstall()}catch{promptHelp()}
 };
 e('updateLibrary').onclick=async()=>{
  if(!confirm('¿Buscar la última versión? Se conservarán todas las fichas del catálogo.'))return;
  try{const r=await navigator.serviceWorker?.getRegistration(location.href);await r?.update()}catch{}
  location.reload();
 };
});
})();