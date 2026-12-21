const CONFIG_URL = "https://raw.githubusercontent.com/norielpro/appobranacional/main/data/biblia_abierta_cuba_datos_demo.json";
const CONFIG_CACHE = "bac_config_v1";
const CONTACT_CACHE = "bac_contacts_v1";
const NO_DATA = "No tiene esos datos";
let config = null, currentPage = 0, contacts = [], syncMessage = "Preparando información…";

const $ = (s, root=document) => root.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const valid = v => v !== null && v !== undefined && String(v).trim() !== "" && !["no","null"].includes(String(v).trim().toLowerCase());
const field = (obj, ...keys) => {
  for (const key of keys) if (valid(obj && obj[key])) return Array.isArray(obj[key]) ? obj[key].join(", ") : String(obj[key]).trim();
  return NO_DATA;
};
const today = () => { const d=new Date(); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); };
const dateLabel = value => { if(!value) return "Fecha por confirmar"; const d=new Date(value+"T12:00:00"); return isNaN(d) ? value : new Intl.DateTimeFormat("es",{day:"numeric",month:"long",year:"numeric"}).format(d); };
const emptyState = message => '<div class="card p-5 text-center text-sm text-slate-500">'+esc(message)+'</div>';
function setStatus(message) { syncMessage=message; const node=$("#sync-status"); if(node) node.textContent=message; }
function events() { return config && config.actividades && Array.isArray(config.actividades.eventos) ? config.actividades.eventos.filter(e=>e.visible!==false) : []; }
function programs() { return config && config.programas_eventos && Array.isArray(config.programas_eventos.programas) ? config.programas_eventos.programas : []; }

function applyPromise() {
  const list=config && config.inicio && config.inicio.promesas_diarias ? config.inicio.promesas_diarias.filter(p=>p.activo!==false) : [];
  if(!list.length) return;
  const start=new Date(new Date().getFullYear(),0,0);
  const day=Math.floor((new Date()-start)/86400000);
  const promise=list[day%list.length];
  $("#promise-text").textContent=promise.texto||"Una palabra de esperanza.";
  $("#promise-reference").textContent=promise.referencia||"";
}
function render(page=currentPage) {
  currentPage=page;
  document.querySelectorAll(".nav-item").forEach(b=>{ const active=Number(b.dataset.go)===page; b.classList.toggle("active",active); b.setAttribute("aria-current",active?"page":"false"); });
  const views=[homeView,contactsView,activitiesView,programView,historyView];
  $("#content").innerHTML='<section class="page space-y-4">'+views[page]()+'</section>';
  if(page===0) applyPromise();
  $("#content").scrollTo({top:0,behavior:"smooth"});
  if(page===1) bindContacts();
}
function homeView() {
  const list=config && config.inicio && config.inicio.promesas_diarias ? config.inicio.promesas_diarias.filter(p=>p.activo!==false) : [];
  if(list.length) { const start=new Date(new Date().getFullYear(),0,0); const day=Math.floor((new Date()-start)/86400000); const p=list[day%list.length]; $("#promise-text").textContent=p.texto||"Una palabra de esperanza."; $("#promise-reference").textContent=p.referencia||""; }
  return '<div><p class="text-xs font-bold uppercase tracking-[.2em] text-teal">Iglesias de la Biblia Abierta</p><h1 class="mt-1 text-3xl font-extrabold tracking-tight">Bienvenido</h1><p class="mt-1 text-sm text-slate-500">Unidos en la Palabra y en la misión.</p></div>'+
  '<div class="hero relative overflow-hidden rounded-[26px] p-6 text-white shadow-soft"><div class="absolute -right-10 -top-12 h-44 w-44 rounded-full border-[22px] border-white/5"></div><div class="relative"><p class="text-[10px] font-extrabold tracking-[.22em] text-[#f3cf82]">PROMESA DE HOY</p><p id="promise-text" class="mt-5 text-[21px] font-semibold leading-relaxed">Porque de tal manera amó Dios al mundo.</p><p id="promise-reference" class="mt-5 text-xs font-extrabold tracking-widest text-[#f3cf82]">JUAN 3:16</p><p class="mt-2 text-xs text-white/65">Una palabra de esperanza para comenzar el día.</p></div></div>'+
  '<div class="grid grid-cols-2 gap-3"><button data-go="2" class="card p-4 text-left"><span class="text-2xl text-teal">▦</span><span class="mt-2 block text-sm font-bold">Actividades</span><span class="mt-1 block text-xs text-slate-500">Próximos encuentros</span></button><button data-go="4" class="card p-4 text-left"><span class="text-2xl text-teal">✧</span><span class="mt-2 block text-sm font-bold">Nuestra historia</span><span class="mt-1 block text-xs text-slate-500">Conoce nuestra obra</span></button></div>'+
  '<div class="card p-4"><p class="text-[10px] font-extrabold tracking-[.18em] text-teal">EN COMUNIDAD</p><h2 class="mt-2 text-lg font-bold">Creciendo juntos</h2><p class="mt-1 text-sm leading-relaxed text-slate-500">Conoce las actividades, los encuentros y la labor de las Iglesias de la Biblia Abierta en Cuba.</p><p id="sync-status" class="mt-3 text-[11px] text-slate-400">'+esc(syncMessage)+'</p></div>';
}
function contactsView() {
  return '<div><p class="text-xs font-bold uppercase tracking-[.2em] text-teal">Directorio nacional</p><h1 class="mt-1 text-3xl font-extrabold">Contactos</h1><p class="mt-1 text-sm text-slate-500">Directorio de la familia de Biblia Abierta en Cuba.</p></div>'+
  '<div id="contacts-panel" class="card p-5"><div class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#fff3df] text-2xl text-[#a97527]">♙</div><h2 class="mt-3 text-center text-lg font-extrabold">Directorio protegido</h2><p class="mt-1 text-center text-sm text-slate-500">Introduce la clave de acceso para consultar los contactos.</p><form id="contacts-form" class="mt-4 space-y-3"><input id="contacts-key" class="field" type="password" autocomplete="off" placeholder="Contraseña de acceso" required><button class="btn-primary w-full" type="submit">Desbloquear directorio</button></form><p id="contacts-message" role="status" class="mt-3 text-center text-xs text-slate-500">La configuración se carga al iniciar.</p></div><div id="contacts-results" class="space-y-3"></div>';
}
function bindContacts() {
  const form=$("#contacts-form"); if(!form) return;
  form.addEventListener("submit",async e=>{
    e.preventDefault();
    const entered=$("#contacts-key").value, expected=config && config.acceso && config.acceso.clave_contactos, msg=$("#contacts-message");
    if(!expected) { msg.textContent="No se pudo cargar la clave. Comprueba tu conexión e inténtalo de nuevo."; return; }
    if(entered!==expected) { msg.textContent="La contraseña no es correcta."; $("#contacts-key").value=""; return; }
    msg.textContent="Acceso autorizado. Cargando contactos…"; $("#contacts-key").value=""; await loadContacts();
  });
}
function findList(value,depth=0) {
  if(depth>5) return null;
  if(Array.isArray(value)) return value;
  if(!value || typeof value!=="object") return null;
  for(const key of ["contactos","contacts","data","personas","directorio","results"]) { const result=findList(value[key],depth+1); if(result) return result; }
  return null;
}
async function loadContacts() {
  const target=$("#contacts-results"), url=config && config.contactos && config.contactos.url_api;
  if(!url) { target.innerHTML=emptyState("No está configurada la dirección del directorio."); return; }
  target.innerHTML=emptyState("Descargando directorio…");
  try {
    const response=await fetch(url,{cache:"no-store"}); if(!response.ok) throw new Error("Respuesta del servidor: "+response.status);
    const list=findList(await response.json()); if(!list || !list.length) throw new Error("La API no contiene una lista de contactos reconocible.");
    contacts=list.filter(p=>p && typeof p==="object");
    try { localStorage.setItem(CONTACT_CACHE,JSON.stringify(contacts)); } catch {}
    showContacts(false);
  } catch(error) {
    try { const cached=JSON.parse(localStorage.getItem(CONTACT_CACHE)||"null"); if(Array.isArray(cached)&&cached.length) { contacts=cached; showContacts(true); return; } } catch {}
    target.innerHTML=emptyState("No fue posible cargar el directorio. "+error.message+" No se mostrarán contactos de demostración.");
  }
}
function showContacts(offline) {
  const target=$("#contacts-results"); if(!target) return;
  let html='<p class="px-1 text-xs font-semibold text-slate-500">'+contacts.length+' contactos · '+(offline?"copia guardada":"directorio actualizado")+'</p>';
  contacts.forEach(person=>{
    const first=field(person,"nombre","name"), last=field(person,"apellidos","apellido","surname");
    const name=[first,last].filter(v=>v!==NO_DATA).join(" ")||"Nombre no disponible";
    const mobile=field(person,"movil","telefono","celular","phone"), email=field(person,"correo","email");
    const rows=[["Distrito","distrito"],["Iglesia","iglesia"],["Dirección","direccion"],["Ciudad","ciudad"],["Provincia","provincia"],["Presbiterios","presbiterios"]];
    html+='<article class="card overflow-hidden p-4"><h3 class="text-base font-extrabold text-ink">'+esc(name)+'</h3><p class="mt-1 text-xs font-semibold uppercase tracking-wider text-teal">'+esc(field(person,"credencial"))+'</p><div class="mt-3 grid grid-cols-2 gap-x-3 gap-y-2">';
    rows.forEach(row=>{ html+='<div><p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">'+row[0]+'</p><p class="mt-0.5 break-words text-xs text-slate-600">'+esc(field(person,row[1]))+'</p></div>'; });
    html+='<div><p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Móvil</p><p class="mt-0.5 break-words text-xs text-slate-600">'+esc(mobile)+'</p></div><div><p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Correo</p><p class="mt-0.5 break-words text-xs text-slate-600">'+esc(email)+'</p></div></div><div class="mt-4 flex flex-wrap gap-2">';
    if(mobile!==NO_DATA) html+='<a class="contact-action" href="tel:'+encodeURIComponent(mobile)+'">Llamar</a><a class="contact-action" href="sms:'+encodeURIComponent(mobile)+'">SMS</a>';
    if(email!==NO_DATA) html+='<a class="contact-action" href="mailto:'+encodeURIComponent(email)+'">Correo</a>';
    html+='</div></article>';
  });
  target.innerHTML=html;
}
function activitiesView() {
  let html='<div><p class="text-xs font-bold uppercase tracking-[.2em] text-teal">Vida de la comunidad</p><h1 class="mt-1 text-3xl font-extrabold">Actividades</h1><p class="mt-1 text-sm text-slate-500">Próximos encuentros y celebraciones.</p></div>';
  const list=events(); if(!list.length) return html+emptyState("No hay actividades publicadas.");
  list.forEach(event=>{
    const place=[event.lugar,event.ciudad,event.provincia].filter(valid).join(", ")||"Lugar por confirmar";
    html+='<article class="card p-4"><div class="flex items-start justify-between gap-3"><span class="rounded-full bg-[#e5f1ef] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-teal">'+esc(event.tipo||"Actividad")+'</span><span class="text-right text-[11px] font-semibold text-slate-400">'+esc(event.estado||"Programada")+'</span></div><h2 class="mt-3 text-lg font-extrabold">'+esc(event.titulo||"Actividad")+'</h2><p class="mt-1 text-sm leading-relaxed text-slate-500">'+esc(event.descripcion||"Más información próximamente.")+'</p><div class="mt-4 space-y-1 text-xs text-slate-600"><p>▦ '+esc(dateLabel(event.fecha_inicio))+(event.fecha_fin&&event.fecha_fin!==event.fecha_inicio?" – "+esc(dateLabel(event.fecha_fin)):"")+'</p><p>◷ '+esc(event.hora_inicio||"Hora por confirmar")+'</p><p>⌖ '+esc(place)+'</p></div></article>';
  });
  return html;
}
function programView() {
  const p=programs().find(item=>item.fecha===today());
  let html='<div><p class="text-xs font-bold uppercase tracking-[.2em] text-teal">Agenda del encuentro</p><h1 class="mt-1 text-3xl font-extrabold">Programa</h1><p class="mt-1 text-sm text-slate-500">Programa correspondiente a la fecha de hoy.</p></div>';
  if(!p) return html+emptyState("No hay un programa publicado para hoy.");
  html+='<div class="card p-4"><h2 class="text-lg font-extrabold">'+esc(p.nombre_evento||"Programa del evento")+'</h2><p class="mt-1 text-xs text-slate-500">'+esc(p.lugar||"Lugar por confirmar")+'</p><div class="mt-4 space-y-0">';
  (p.sesiones||[]).forEach(s=>{ html+='<div class="flex gap-3 border-t border-slate-100 py-3"><span class="w-14 shrink-0 text-xs font-extrabold text-teal">'+esc(s.hora_inicio||"--:--")+'</span><div><p class="text-sm font-bold">'+esc(s.titulo||"Actividad")+'</p><p class="mt-1 text-xs text-slate-500">'+esc(s.participante||"Participante por confirmar")+'</p></div></div>'; });
  return html+'</div></div>';
}
function historyView() {
  return '<div><p class="text-xs font-bold uppercase tracking-[.2em] text-teal">Nuestra identidad</p><h1 class="mt-1 text-3xl font-extrabold">Nuestra historia</h1><p class="mt-1 text-sm text-slate-500">Una obra de fe, servicio y proclamación del Evangelio en Cuba.</p></div><div class="hero rounded-[24px] p-5 text-white"><p class="text-[10px] font-extrabold tracking-[.2em] text-[#f3cf82]">BIBLIA ABIERTA EN CUBA</p><h2 class="mt-3 text-2xl font-extrabold">Una historia de fe y servicio</h2><p class="mt-3 text-sm leading-relaxed text-white/80">La historia de esta obra forma parte de la labor de las Iglesias de la Biblia Abierta y de generaciones de creyentes, pastores y misioneros que han servido en el país.</p></div><div class="card p-5"><h2 class="font-extrabold">Conoce nuestra historia</h2><p class="mt-2 text-sm leading-relaxed text-slate-500">Consulta la información oficial publicada por Biblia Abierta Cuba.</p><a class="mt-4 inline-flex items-center rounded-xl bg-teal px-4 py-3 text-sm font-bold text-white" href="https://ibacuba.org/about" target="_blank" rel="noopener">Visitar sitio oficial ↗</a></div>';
}
async function loadConfig() {
  try {
    const response=await fetch(CONFIG_URL,{cache:"no-store"}); if(!response.ok) throw new Error("HTTP "+response.status);
    config=await response.json(); try { localStorage.setItem(CONFIG_CACHE,JSON.stringify(config)); } catch {}
    setStatus("Información actualizada desde Internet.");
  } catch(error) {
    try { config=JSON.parse(localStorage.getItem(CONFIG_CACHE)||"null"); } catch {}
    setStatus(config?"Sin conexión: usando la última información guardada.":"Sin conexión: se muestra la información básica.");
  }
  render(currentPage);
  if(currentPage===0) {
    const promises=config && config.inicio && config.inicio.promesas_diarias ? config.inicio.promesas_diarias.filter(p=>p.activo!==false) : [];
    if(promises.length) {
      const start=new Date(new Date().getFullYear(),0,0);
      const day=Math.floor((new Date()-start)/86400000);
      const promise=promises[day%promises.length];
      $("#promise-text").textContent=promise.texto||"Una palabra de esperanza.";
      $("#promise-reference").textContent=promise.referencia||"";
    }
  }
}
document.addEventListener("click",event=>{ const button=event.target.closest("[data-go]"); if(button) render(Number(button.dataset.go)); });
render(0);
loadConfig();
