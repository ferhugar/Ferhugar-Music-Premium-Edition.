/* Independent PWA installation. A standalone window may belong to the parent app. */
(() => {
'use strict';
let installPrompt=null,installedThisSession=false;
const standalone=()=>window.matchMedia('(display-mode: standalone)').matches||window.navigator.standalone===true;
const libraryUrl=()=>new URL('./',location.href).href;
function updateInstall(){const b=document.getElementById('installApp');if(b){b.hidden=false;b.textContent='Instalar app';b.title=installedThisSession?'Abrir las instrucciones de instalación':'Instalar Ferhugar Music Library como aplicación independiente'}}
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;updateInstall()});
window.addEventListener('appinstalled',()=>{installPrompt=null;installedThisSession=true;updateInstall();const status=document.getElementById('status');if(status)status.textContent='Ferhugar Music Library instalada.'});
document.addEventListener('DOMContentLoaded',()=>{
 const e=id=>document.getElementById(id);
 updateInstall();
 const promptHelp=()=>{
  const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
  e('installInstructions').textContent=ios?'Abre el enlace de abajo en Safari, pulsa Compartir y después «Añadir a pantalla de inicio». Tendrás un icono independiente.':standalone()?'Esta ventana se abrió en modo aplicación: puede pertenecer a Ferhugar Music. Para instalar la biblioteca con un icono separado, copia el enlace, abre una ventana normal de Chrome, pégalo en la barra de direcciones y pulsa el botón Instalar app o usa el menú de Chrome.':'Abre el menú de Chrome o Edge (⋮) y busca «Instalar aplicación» o «Instalar página como aplicación». En Android utiliza Chrome y el menú «Añadir a pantalla de inicio». Si ya la instalaste, busca FH Music Library entre tus aplicaciones.';
  e('installUrl').value=libraryUrl();e('copyInstallStatus').textContent='';e('installHelp').showModal();
 };
 e('copyInstall').onclick=async()=>{
  try{await navigator.clipboard.writeText(e('installUrl').value);e('copyInstallStatus').textContent='Enlace copiado. Pégalo en una pestaña normal de Chrome.'}
  catch{e('installUrl').focus();e('installUrl').select();e('copyInstallStatus').textContent='Enlace seleccionado. Cópialo y pégalo en una pestaña normal de Chrome.'}
 };
 e('closeInstall').onclick=()=>e('installHelp').close();
 e('installApp').onclick=async()=>{
  if(!installPrompt){promptHelp();return}
  const p=installPrompt;installPrompt=null;
  try{await p.prompt();const choice=await p.userChoice;if(choice.outcome==='accepted'){installedThisSession=true;e('status').textContent='Instalación aceptada.'}else updateInstall()}catch{promptHelp()}
 };
 e('updateLibrary').onclick=async()=>{
  if(!confirm('¿Buscar la última versión? Se conservarán todas las fichas del catálogo.'))return;
  try{const r=await navigator.serviceWorker?.getRegistration(location.href);await r?.update()}catch{}
  location.reload();
 };
});
})();