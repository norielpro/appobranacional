import { LocalNotifications } from "@capacitor/local-notifications";
import { Capacitor } from "@capacitor/core";
import { CapacitorSQLite, SQLiteConnection } from "@capacitor-community/sqlite";
import { Share } from "@capacitor/share";
import { Contacts, PhoneType, EmailType, PostalAddressType } from "@capacitor-community/contacts";
import { Preferences } from "@capacitor/preferences";
import { jsPDF } from "jspdf";
const CONFIG_URL = "https://raw.githubusercontent.com/norielpro/appobranacional/main/data/biblia_abierta_cuba_datos_demo.json";
const CONFIG_CACHE = "bac_config_v2";
const SAVED_NOTIFICATIONS_KEY = "bac_saved_notifications_v1";
let savedNotificationsCache = [];
try { const initial = JSON.parse(localStorage.getItem(SAVED_NOTIFICATIONS_KEY) || "[]"); if (Array.isArray(initial)) savedNotificationsCache = initial; } catch {}
const PROMISE_LAUNCH_KEY = "bac_promise_launch_count_v1";
let promiseLaunchCount = 0;
const CONTACT_CACHE = "bac_contacts_v1";
const FAVORITES_CACHE = "bac_contact_favorites_v1";
let contactSearch = "", favoritesOnly = false;
let contactDistrictFilter = "", contactCredentialFilter = "", contactSort = "asc";
let contactFavorites = new Set();
try { contactFavorites = new Set(JSON.parse(localStorage.getItem(FAVORITES_CACHE)||"[]")); } catch {}
const NO_DATA = "No tiene esos datos";
let config = null, currentPage = 0, contacts = [], contactsUnlocked = false, syncMessage = "Preparando información…";
const CONTACT_UNLOCK_CACHE = "bac_contacts_unlocked_v1";
try { contactsUnlocked = localStorage.getItem(CONTACT_UNLOCK_CACHE) === "true"; } catch {}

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
  const list=config && config.inicio && Array.isArray(config.inicio.promesas_diarias) ? config.inicio.promesas_diarias.filter(p=>p.activo!==false) : [];
  if(!list.length) return;
  // El índice se incrementa una sola vez al arrancar la APK; los renderizados
  // posteriores (por ejemplo, al terminar el fetch) conservan la misma promesa.
  const promise=list[promiseLaunchCount%list.length];
  $("#promise-text").textContent=promise.texto||"Una palabra de esperanza.";
  $("#promise-reference").textContent=promise.referencia||"";
}
function advancePromiseForLaunch() {
  try {
    const previous=Number.parseInt(localStorage.getItem(PROMISE_LAUNCH_KEY)||"0",10);
    promiseLaunchCount=(Number.isFinite(previous)&&previous>=0?previous:0)+1;
    localStorage.setItem(PROMISE_LAUNCH_KEY,String(promiseLaunchCount));
  } catch {
    promiseLaunchCount=Date.now();
  }
}
function render(page=currentPage) {
  currentPage=page;
  document.querySelectorAll(".nav-item").forEach(b=>{ const active=Number(b.dataset.go)===page; b.classList.toggle("active",active); b.setAttribute("aria-current",active?"page":"false"); });
  const views=[homeView,contactsView,activitiesView,programView,othersView,newsView];
  $("#content").innerHTML='<section class="page space-y-4">'+views[page]()+'</section>';
  if(page===0) applyPromise();
  $("#content").scrollTo({top:0,behavior:"smooth"});
  if(page===1) {
    bindContacts();
    if(contactsUnlocked && !contacts.length && !$("#contacts-form")) void loadContacts();
  }
}
function homeView() {
  return '<div><p class="text-xs font-bold uppercase tracking-[.2em] text-teal">Iglesias de la Biblia Abierta</p><h1 class="mt-1 text-3xl font-extrabold tracking-tight">Bienvenido</h1><p class="mt-1 text-sm text-slate-500">Unidos en la Palabra y en la misión.</p></div>'+
  '<div class="hero relative overflow-hidden rounded-[26px] p-6 text-white shadow-soft"><div class="absolute -right-10 -top-12 h-44 w-44 rounded-full border-[22px] border-white/5"></div><div class="relative"><p class="text-[10px] font-extrabold tracking-[.22em] text-[#f3cf82]">PROMESA DE HOY</p><p id="promise-text" class="mt-5 text-[21px] font-semibold leading-relaxed">Porque de tal manera amó Dios al mundo.</p><p id="promise-reference" class="mt-5 text-xs font-extrabold tracking-widest text-[#f3cf82]">JUAN 3:16</p><p class="mt-2 text-xs text-white/65">Una palabra de esperanza para comenzar el día.</p></div></div>'+
  '<div class="grid grid-cols-2 gap-3"><button data-go="2" class="card p-4 text-left"><span class="text-2xl text-teal">▦</span><span class="mt-2 block text-sm font-bold">Actividades</span><span class="mt-1 block text-xs text-slate-500">Próximos encuentros</span></button><button data-go="4" class="card p-4 text-left"><span class="text-2xl text-teal">✧</span><span class="mt-2 block text-sm font-bold">Nuestra historia</span><span class="mt-1 block text-xs text-slate-500">Conoce nuestra obra</span></button></div>'+
  '<div class="card p-4"><p class="text-[10px] font-extrabold tracking-[.18em] text-teal">EN COMUNIDAD</p><h2 class="mt-2 text-lg font-bold">Creciendo juntos</h2><p class="mt-1 text-sm leading-relaxed text-slate-500">Conoce las actividades, los encuentros y la labor de las Iglesias de la Biblia Abierta en Cuba.</p><p id="sync-status" class="mt-3 text-[11px] text-slate-400">'+esc(syncMessage)+'</p></div>'+newsHomeCard();
}
function contactsView() {
  const intro='<div><p class="text-xs font-bold uppercase tracking-[.2em] text-teal">Directorio nacional</p><h1 class="mt-1 text-3xl font-extrabold">Contactos</h1><p class="mt-1 text-sm text-slate-500">Directorio de la familia de Biblia Abierta en Cuba.</p></div>';
  if(contactsUnlocked) return intro+'<div class="card space-y-3 p-3"><input id="contact-search" class="field" type="search" value="'+esc(contactSearch)+'" placeholder="Buscar por nombre, credencial, iglesia…" aria-label="Buscar contactos"><div class="grid grid-cols-2 gap-2"><label class="block text-xs font-semibold text-slate-500">Distrito<select id="contact-district" class="field mt-1" aria-label="Filtrar por distrito"><option value="">Todos los distritos</option>'+contactFilterOptions("distrito",contactDistrictFilter)+'</select></label><label class="block text-xs font-semibold text-slate-500">Credencial<select id="contact-credential" class="field mt-1" aria-label="Filtrar por credencial"><option value="">Todas las credenciales</option>'+contactFilterOptions("credencial",contactCredentialFilter)+'</select></label></div><label class="block text-xs font-semibold text-slate-500">Orden alfabético<select id="contact-sort" class="field mt-1" aria-label="Ordenar contactos"><option value="asc" '+(contactSort==="asc"?"selected":"")+'>Nombre: A a Z</option><option value="desc" '+(contactSort==="desc"?"selected":"")+'>Nombre: Z a A</option></select></label><div class="flex gap-2"><button type="button" data-contact-filter="all" class="contact-action flex-1">Todos</button><button type="button" data-contact-filter="favorites" class="contact-action flex-1">★ Favoritos</button></div></div><div id="contacts-results" class="space-y-2">'+(contacts.length?contactListMarkup(false):emptyState("Cargando directorio…"))+'</div>';
  return intro+'<div id="contacts-panel" class="card p-5"><div class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#fff3df] text-2xl text-[#a97527]">♙</div><h2 class="mt-3 text-center text-lg font-extrabold">Directorio protegido</h2><p class="mt-1 text-center text-sm text-slate-500">Introduce la clave de acceso para consultar los contactos.</p><form id="contacts-form" class="mt-4 space-y-3"><input id="contacts-key" class="field" type="password" autocomplete="off" placeholder="Contraseña de acceso" required><button class="btn-primary w-full" type="submit">Desbloquear directorio</button></form><p id="contacts-message" role="status" class="mt-3 text-center text-xs text-slate-500">La configuración se carga al iniciar.</p></div><div id="contacts-results" class="space-y-3"></div>';
}
function bindContacts() {
  const form=$("#contacts-form"); if(!form) return;
  form.addEventListener("submit",async e=>{
    e.preventDefault();
    const entered=$("#contacts-key").value, expected=config && config.acceso && config.acceso.clave_contactos, msg=$("#contacts-message");
    if(!expected) { msg.textContent="No se pudo cargar la clave. Comprueba tu conexión e inténtalo de nuevo."; return; }
    if(entered!==expected) { msg.textContent="La contraseña no es correcta."; $("#contacts-key").value=""; return; }
    msg.textContent="Acceso autorizado. Cargando contactos…"; $("#contacts-key").value=""; contactsUnlocked=true; try { localStorage.setItem(CONTACT_UNLOCK_CACHE,"true"); } catch {} render(1);
  });
}
function findList(value,depth=0) {
  if(depth>5) return null;
  if(Array.isArray(value)) return value;
  if(!value || typeof value!=="object") return null;
  for(const key of ["contactos","contacts","data","personas","directorio","results"]) { const result=findList(value[key],depth+1); if(result) return result; }
  return null;
}
// SQLite nativo: la base queda en el almacenamiento privado de la APK.
const CONTACTS_DB_NAME = "biblia_abierta_contacts";
const CONTACTS_TABLE = "contacts";
let contactsDbPromise = null;

async function getContactsDatabase() {
  if (!Capacitor.isNativePlatform()) return null;
  if (contactsDbPromise) return contactsDbPromise;
  contactsDbPromise = (async () => {
    const sqlite = new SQLiteConnection(CapacitorSQLite);
    const consistency = await sqlite.checkConnectionsConsistency();
    const connected = await sqlite.isConnection(CONTACTS_DB_NAME, false);
    const db = consistency.result && connected.result
      ? await sqlite.retrieveConnection(CONTACTS_DB_NAME, false)
      : await sqlite.createConnection(CONTACTS_DB_NAME, false, "no-encryption", 1, false);
    if (!(await db.isDBOpen()).result) await db.open();
    await db.execute("CREATE TABLE IF NOT EXISTS " + CONTACTS_TABLE + " (id INTEGER PRIMARY KEY AUTOINCREMENT, payload TEXT NOT NULL)");
    return db;
  })().catch(error => {
    contactsDbPromise = null;
    throw error;
  });
  return contactsDbPromise;
}

async function readContactsFromDevice() {
  if (!Capacitor.isNativePlatform()) {
    const cached = JSON.parse(localStorage.getItem(CONTACT_CACHE) || "null");
    return Array.isArray(cached) ? cached : [];
  }
  const db = await getContactsDatabase();
  const result = await db.query("SELECT payload FROM " + CONTACTS_TABLE + " WHERE id = 1");
  if (!result.values?.length) return [];
  try {
    const saved = JSON.parse(result.values[0].payload);
    return Array.isArray(saved) ? saved.filter(person => person && typeof person === "object") : [];
  } catch { return []; }
}

async function saveContactsOnDevice(list) {
  if (!Capacitor.isNativePlatform()) {
    localStorage.setItem(CONTACT_CACHE, JSON.stringify(list));
    return;
  }
  const db = await getContactsDatabase();
  // Reemplaza la copia anterior cuando se descarga un directorio actualizado.
  // INSERT OR REPLACE también conserva un único registro y evita datos antiguos permanentes.
  await db.run("INSERT OR REPLACE INTO " + CONTACTS_TABLE + " (id, payload) VALUES (1, ?)", [JSON.stringify(list)]);
}

async function loadContacts() {
  const target=$("#contacts-results");
  if (!target || !contactsUnlocked) return;
  target.innerHTML=emptyState("Comprobando si hay un directorio actualizado…");
  let cached=[];
  try {
    cached = await readContactsFromDevice();
    if (!cached.length && Capacitor.isNativePlatform()) {
      // Migra una copia antigua de localStorage a SQLite, si existía de una versión anterior.
      try {
        const legacy = JSON.parse(localStorage.getItem(CONTACT_CACHE) || "null");
        if (Array.isArray(legacy) && legacy.length) {
          await saveContactsOnDevice(legacy);
          cached = await readContactsFromDevice();
          localStorage.removeItem(CONTACT_CACHE);
        }
      } catch (migrationError) {
        console.warn("No se pudo migrar la copia antigua de contactos:", migrationError);
      }
    }

    const url=config && config.contactos && config.contactos.url_api;
    if (url) {
      try {
        target.innerHTML=emptyState("Buscando actualizaciones del directorio…");
        const response=await fetch(url,{cache:"no-store"});
        if(!response.ok) throw new Error("Respuesta del servidor: "+response.status);
        const list=findList(await response.json());
        if(!list || !list.length) throw new Error("La API no contiene una lista de contactos reconocible.");
        const downloaded=list.filter(person=>person && typeof person==="object");
        await saveContactsOnDevice(downloaded);
        contacts=await readContactsFromDevice();
        if (!contacts.length) throw new Error("No se pudo verificar la copia local del directorio.");
        showContacts(false);
        return;
      } catch(remoteError) {
        console.warn("No se pudo actualizar el directorio remoto; se usará la copia local:",remoteError);
        if (!cached.length) throw remoteError;
      }
    }

    if (cached.length) {
      contacts=cached;
      showContacts(true);
      return;
    }
    throw new Error("No hay una copia local y no está disponible la dirección del directorio.");
  } catch(error) {
    target.innerHTML=emptyState("No fue posible cargar o guardar el directorio. "+error.message+" Comprueba Internet y el almacenamiento del teléfono e inténtalo nuevamente.");
  }
}
function contactName(person) {
  const first=field(person,"nombre","name"), last=field(person,"apellidos","apellido","surname");
  return [first,last].filter(v=>v!==NO_DATA).join(" ")||"Nombre no disponible";
}
function contactSearchText(person) { return Object.values(person).filter(valid).map(v=>String(v)).join(" ").toLocaleLowerCase("es"); }
function isFavorite(index) { return contactFavorites.has(String(index)); }
function saveFavorites() { try { localStorage.setItem(FAVORITES_CACHE,JSON.stringify([...contactFavorites])); } catch {} }
function contactFilterOptions(key,selected) {
  const values=[...new Set(contacts.map(person=>field(person,key)).filter(value=>value!==NO_DATA))].sort((a,b)=>a.localeCompare(b,"es",{sensitivity:"base"}));
  return values.map(value=>'<option value="'+esc(value)+'" '+(selected===value?"selected":"")+'>'+esc(value)+'</option>').join("");
}
function contactListMarkup(offline) {
  const filtered=contacts.map((person,index)=>({person,index})).filter(({person,index})=>
    (!favoritesOnly||isFavorite(index)) &&
    (!contactSearch||contactSearchText(person).includes(contactSearch.toLocaleLowerCase("es"))) &&
    (!contactDistrictFilter||field(person,"distrito")===contactDistrictFilter) &&
    (!contactCredentialFilter||field(person,"credencial")===contactCredentialFilter)
  ).sort((a,b)=>{
    const order=contactName(a.person).localeCompare(contactName(b.person),"es",{sensitivity:"base"});
    return contactSort==="desc"?-order:order;
  });
  let html='<p class="px-1 pb-1 text-xs font-semibold text-slate-500">'+filtered.length+' de '+contacts.length+' contactos · '+(offline?"copia guardada":"directorio actualizado")+'</p>';
  if(!filtered.length) return html+emptyState(favoritesOnly&&!contactSearch?"Todavía no tienes contactos favoritos.":"No se encontraron contactos.");
  filtered.forEach(({person,index})=>{
    html+='<div class="card flex items-center gap-2 p-3"><button type="button" data-contact-index="'+index+'" class="min-w-0 flex-1 p-1 text-left"><span class="block truncate text-sm font-extrabold text-ink">'+esc(contactName(person))+'</span><span class="mt-1 block truncate text-[11px] font-semibold uppercase tracking-wider text-teal">'+esc(field(person,"credencial"))+'</span></button><button type="button" data-favorite-index="'+index+'" class="h-10 w-10 shrink-0 rounded-xl text-xl '+(isFavorite(index)?"text-amber-500":"text-slate-300")+'" aria-label="Cambiar favorito">'+(isFavorite(index)?"★":"☆")+'</button></div>';
  });
  return html;
}
function refreshContactList() { const target=$("#contacts-results"); if(target) target.innerHTML=contactListMarkup(false); }
function toggleFavorite(index) { const key=String(index); if(contactFavorites.has(key)) contactFavorites.delete(key); else contactFavorites.add(key); saveFavorites(); refreshContactList(); }

function showContacts(offline) {
  const target=$("#contacts-results"); if(!target) return;
  target.innerHTML=contactListMarkup(offline);
}

async function saveContactToPhone(person) {
  const phone=field(person,"movil","telefono","celular","phone");
  const email=field(person,"correo","email");
  const first=field(person,"nombre","name"), last=field(person,"apellidos","apellido","surname");
  const clean = value => String(value || "").replace(/[\r\n]/g," ").trim();
  const given=first===NO_DATA?"":clean(first), family=last===NO_DATA?"":clean(last);
  const church=field(person,"iglesia"), credential=field(person,"credencial"), district=field(person,"distrito");
  try {
    if(Capacitor.isNativePlatform()) {
      let permission=await Contacts.checkPermissions();
      if(permission.contacts!=="granted") permission=await Contacts.requestPermissions();
      if(permission.contacts!=="granted") throw new Error("No se concedió permiso para guardar contactos.");
      const contact={
        name:{given,family},
        organization:{company:church===NO_DATA?"Iglesias de la Biblia Abierta en Cuba":clean(church),jobTitle:credential===NO_DATA?"":clean(credential),department:district===NO_DATA?"":clean(district)},
        note:["Credencial: "+(credential===NO_DATA?"":clean(credential)),"Distrito: "+(district===NO_DATA?"":clean(district))].filter(Boolean).join(" · ")
      };
      if(phone!==NO_DATA) contact.phones=[{type:PhoneType.Mobile,number:clean(phone),isPrimary:true}];
      if(email!==NO_DATA) contact.emails=[{type:EmailType.Other,address:clean(email),isPrimary:true}];
      const address=field(person,"direccion");
      const city=field(person,"ciudad"), province=field(person,"provincia");
      if(address!==NO_DATA || city!==NO_DATA || province!==NO_DATA) contact.postalAddresses=[{
        type:PostalAddressType.Home,
        street:address===NO_DATA?"":clean(address),
        city:city===NO_DATA?"":clean(city),
        region:province===NO_DATA?"":clean(province),
        country:"Cuba"
      }];
      // El plugin solicita los permisos de contactos en Android. El manifiesto
      // generado por Actions declara READ_CONTACTS y WRITE_CONTACTS.
      const created = await Contacts.createContact({contact});
      if (!created || !created.contactId) {
        throw new Error("Android no confirmó la creación del contacto en la agenda.");
      }
      // Comprueba también que el contacto recién creado puede leerse desde la agenda.
      let verified = false;
      try {
        const check = await Contacts.getContact({
          contactId: created.contactId,
          projection: { name: true, organization: true, phones: true, emails: true, postalAddresses: true }
        });
        verified = Boolean(check && check.contact && check.contact.contactId === created.contactId);
      } catch (readError) {
        console.warn("El contacto se creó, pero no se pudo verificar su lectura:", readError);
      }
      alert(verified
        ? "Contacto guardado y verificado en la agenda del teléfono."
        : "Android creó el contacto, pero no se pudo verificar su lectura. Comprueba el permiso de contactos.");
      return;
    }

    const lines=["BEGIN:VCARD","VERSION:3.0","FN:"+clean(contactName(person)),"N:"+clean(family)+";"+clean(given)+";;;"];
    if(phone!==NO_DATA) lines.push("TEL;TYPE=CELL:"+clean(phone));
    if(email!==NO_DATA) lines.push("EMAIL;TYPE=INTERNET:"+clean(email));
    if(church!==NO_DATA) lines.push("ORG:"+clean(church));
    lines.push("NOTE:Credencial "+clean(credential)+" | Distrito "+clean(district),"END:VCARD");
    const vcard=lines.join("\r\n")+"\r\n";
    const safeName=contactName(person).normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").replace(/[^a-z0-9]+/gi,"_").replace(/^_|_$/g,"").toLowerCase()||"contacto";
    const file=new File([vcard],safeName+".vcf",{type:"text/vcard;charset=utf-8"});
    if(navigator.share && navigator.canShare && navigator.canShare({files:[file]})) {
      await navigator.share({files:[file],title:"Guardar contacto"});
      alert("Contacto Guardado como vCard");
      return;
    }
    const url=URL.createObjectURL(file), link=document.createElement("a");
    link.href=url; link.download=safeName+".vcf"; document.body.appendChild(link); link.click(); link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1500);
    alert("Contacto Guardado como vCard. Abre el archivo para importarlo en Contactos.");
  } catch(error) {
    if(error?.name==="AbortError") return;
    console.error("Error al guardar contacto:",error);
    alert(error?.message || "No se pudo guardar el contacto. Comprueba los permisos e inténtalo nuevamente.");
  }
}

function openContactModal(index) {
  const person=contacts[index]; if(!person) return;
  const mobile=field(person,"movil","telefono","celular","phone");
  const email=field(person,"correo","email");
  const preferred=[["Credencial","credencial"],["Distrito","distrito"],["Iglesia","iglesia"],["Dirección","direccion"],["Ciudad","ciudad"],["Provincia","provincia"],["Presbiterios","presbiterios"],["Móvil","movil","telefono","celular","phone"],["Correo","correo","email"]];
  const used=new Set(); let rows="";
  preferred.forEach(([label,...keys])=>{
    rows+='<div class="border-b border-slate-100 py-2"><p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">'+esc(label)+'</p><p class="mt-1 break-words text-sm text-slate-700">'+esc(field(person,...keys))+'</p></div>';
    keys.forEach(k=>used.add(k));
  });
  Object.entries(person).forEach(([key,value])=>{
    if(used.has(key)||!valid(value)||typeof value==="object") return;
    rows+='<div class="border-b border-slate-100 py-2"><p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">'+esc(key.replace(/[_-]/g," "))+'</p><p class="mt-1 break-words text-sm text-slate-700">'+esc(value)+'</p></div>';
  });
  let actions="";
  if(mobile!==NO_DATA) actions+='<a class="contact-action flex-1 text-center" href="tel:'+encodeURIComponent(mobile)+'">Llamar</a><a class="contact-action flex-1 text-center" href="sms:'+encodeURIComponent(mobile)+'">SMS</a>';
  if(email!==NO_DATA) actions+='<a class="contact-action flex-1 text-center" href="mailto:'+encodeURIComponent(email)+'">Email</a>';
  const overlay=document.createElement("div");
  overlay.id="contact-modal";
  overlay.className="fixed inset-0 z-[200] flex items-end justify-center bg-slate-950/55 p-3 sm:items-center";
  overlay.innerHTML='<div class="max-h-[88dvh] w-full max-w-lg overflow-hidden rounded-[24px] bg-white shadow-2xl"><div class="flex items-start justify-between gap-3 border-b border-slate-100 p-5"><div class="min-w-0"><h2 class="text-xl font-extrabold text-ink">'+esc(contactName(person))+'</h2><p class="mt-1 text-xs font-bold uppercase tracking-wider text-teal">'+esc(field(person,"credencial"))+'</p></div><button type="button" data-close-contact class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xl text-slate-600" aria-label="Cerrar">×</button></div><div class="max-h-[58dvh] overflow-y-auto px-5">'+rows+'</div>'+'<div class="border-t border-slate-100 p-4"><button type="button" data-save-contact="'+index+'" class="contact-action w-full">＋ Guardar en el teléfono</button>'+(actions?'<div class="mt-2 flex gap-2">'+actions+'</div>':'')+'</div></div>';
  overlay.addEventListener("click",e=>{if(e.target===overlay) overlay.remove();});
  document.body.appendChild(overlay);
}


function eventById(id) { return events().find(e=>String(e.id||"")===String(id)); }
function programById(id) { return programs().find(p=>String(p.id||"")===String(id)); }
function eventShareText(event) {
  return [event.titulo||"Actividad",event.descripcion||"", "Fecha: "+dateLabel(event.fecha_inicio)+(event.fecha_fin&&event.fecha_fin!==event.fecha_inicio?" al "+dateLabel(event.fecha_fin):""), "Hora: "+(event.hora_inicio||"Por confirmar"), "Lugar: "+([event.lugar,event.ciudad,event.provincia].filter(valid).join(", ")||"Por confirmar"), "Biblia Abierta Cuba"].filter(Boolean).join("\n");
}
async function shareText(title,textValue) {
  try { await Share.share({title,text:textValue,dialogTitle:"Compartir"}); }
  catch(error) {
    if(navigator.share) { try { await navigator.share({title,text:textValue}); return; } catch(e) { if(e.name==="AbortError") return; } }
    try { await navigator.clipboard.writeText(textValue); alert("Información copiada para compartir."); } catch { alert("No fue posible abrir las opciones para compartir."); }
  }
}
function downloadPdf(title, paragraphs) {
  const doc=new jsPDF({unit:"mm",format:"a4"});
  const pageWidth=doc.internal.pageSize.getWidth(), margin=18, maxWidth=pageWidth-margin*2;
  let y=22;
  doc.setFont("helvetica","bold"); doc.setFontSize(18);
  const heading=doc.splitTextToSize(title, maxWidth); doc.text(heading,margin,y); y+=heading.length*9+5;
  doc.setFont("helvetica","normal"); doc.setFontSize(11);
  paragraphs.forEach(value=>{
    const lines=doc.splitTextToSize(String(value||""),maxWidth);
    if(y+lines.length*6>280){doc.addPage();y=20;}
    doc.text(lines,margin,y); y+=lines.length*6+4;
  });
  const safe=String(title||"documento").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/gi,"-").replace(/^-|-$/g,"").toLowerCase();
  doc.save((safe||"documento")+".pdf");
}
function programGroups() {
  const groups=new Map();
  programs().forEach(program=>{
    const event=events().find(e=>String(e.id||"")===String(program.evento_id||""));
    const key=String(program.evento_id||program.nombre_evento||program.id||"programa");
    if(!groups.has(key)) groups.set(key,{key,eventId:program.evento_id||"",title:event?.titulo||program.nombre_evento||"Programa del evento",place:event?[event.lugar,event.ciudad,event.provincia].filter(valid).join(", "):(program.lugar||"Por confirmar"),days:[]});
    const group=groups.get(key);
    const day={date:program.fecha||"",sessions:Array.isArray(program.sesiones)?program.sesiones:[]};
    group.days.push(day);
  });
  for(const group of groups.values()) {
    group.days.sort((a,b)=>String(a.date).localeCompare(String(b.date)));
    group.days.forEach(day=>day.sessions.sort((a,b)=>String(a.hora_inicio||"99:99").localeCompare(String(b.hora_inicio||"99:99"))));
  }
  return [...groups.values()];
}
function programText(group) {
  const lines=[group.title,"Lugar: "+(group.place||"Por confirmar"),""];
  group.days.forEach((day,index)=>{
    lines.push("DÍA "+(index+1)+" — "+dateLabel(day.date));
    if(!day.sessions.length) lines.push("Horario y actividades por confirmar.");
    day.sessions.forEach(session=>{
      const hours=[session.hora_inicio,session.hora_fin].filter(valid).join(" – ")||"Hora por confirmar";
      lines.push(hours+" | "+(session.titulo||"Actividad"));
      lines.push("Participante: "+(session.participante||"Por confirmar"));
      if(valid(session.notas)) lines.push("Notas: "+session.notas);
    });
    lines.push("");
  });
  lines.push("Biblia Abierta Cuba");
  return lines.join("\n");
}
function programPdfParagraphs(group) {
  const paragraphs=["Lugar: "+(group.place||"Por confirmar")];
  group.days.forEach((day,index)=>{
    paragraphs.push("DÍA "+(index+1)+" — "+dateLabel(day.date));
    if(!day.sessions.length) paragraphs.push("Horario y actividades por confirmar.");
    day.sessions.forEach(session=>{
      paragraphs.push([([session.hora_inicio,session.hora_fin].filter(valid).join(" – ")||"Hora por confirmar"),session.titulo||"Actividad"].join(" | "));
      paragraphs.push("Participante: "+(session.participante||"Por confirmar"));
      if(valid(session.notas)) paragraphs.push("Notas: "+session.notas);
    });
    paragraphs.push("");
  });
  paragraphs.push("Biblia Abierta Cuba");
  return paragraphs;
}
async function scheduleEventReminder(event) {
  if(!event.fecha_inicio) { alert("Esta actividad no tiene fecha confirmada."); return; }
  try {
    let permission=await LocalNotifications.checkPermissions();
    if(permission.display!=="granted") permission=await LocalNotifications.requestPermissions();
    if(permission.display!=="granted") { alert("No se concedió permiso para las notificaciones."); return; }
    const date=new Date(event.fecha_inicio+"T09:00:00");
    const reminder=new Date(date); reminder.setDate(reminder.getDate()-1);
    if(reminder<=new Date()) { alert("La fecha de recordatorio ya pasó. No se programó una notificación."); return; }
    const id=200000+(Array.from(String(event.id||event.titulo||"evento")).reduce((a,ch)=>(a*31+ch.charCodeAt(0))%700000,7));
    const title="Próxima actividad: "+(event.titulo||"Biblia Abierta Cuba");
    const body="Mañana: "+dateLabel(event.fecha_inicio)+". "+(event.hora_inicio||"Hora por confirmar");
    try { await LocalNotifications.cancel({notifications:[{id}]}); } catch {}
    await LocalNotifications.schedule({notifications:[{id,title,body,schedule:{at:reminder}}]});

    const saved=readSavedNotifications().filter(item=>item.id!==id);
    saved.push({id,title,body,eventTitle:event.titulo||"Biblia Abierta Cuba",reminderAt:reminder.toISOString(),reminderAtLabel:new Intl.DateTimeFormat("es",{dateStyle:"full",timeStyle:"short"}).format(reminder),savedAt:new Date().toISOString()});
    await persistSavedNotifications(saved);
    if(currentPage===4) render(4);
    alert("Recordatorio guardado. Puedes consultar sus detalles en Otros.");
  } catch(error) {
    console.error("No se pudo guardar el recordatorio:",error);
    alert("No se pudo guardar el recordatorio. Comprueba los permisos y el almacenamiento del teléfono.");
  }
}

function activitiesView() {
  let html='<div><p class="text-xs font-bold uppercase tracking-[.2em] text-teal">Vida de la comunidad</p><h1 class="mt-1 text-3xl font-extrabold">Actividades</h1><p class="mt-1 text-sm text-slate-500">Próximos encuentros y celebraciones.</p></div>';
  const list=events(); if(!list.length) return html+emptyState("No hay actividades publicadas.");
  list.forEach(event=>{
    const place=[event.lugar,event.ciudad,event.provincia].filter(valid).join(", ")||"Lugar por confirmar";
    html+='<article class="card p-4"><div class="flex items-start justify-between gap-3"><span class="rounded-full bg-[#e5f1ef] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-teal">'+esc(event.tipo||"Actividad")+'</span><span class="text-right text-[11px] font-semibold text-slate-400">'+esc(event.estado||"Programada")+'</span></div><h2 class="mt-3 text-lg font-extrabold">'+esc(event.titulo||"Actividad")+'</h2><p class="mt-1 text-sm leading-relaxed text-slate-500">'+esc(event.descripcion||"Más información próximamente.")+'</p><div class="mt-4 space-y-1 text-xs text-slate-600"><p>▦ '+esc(dateLabel(event.fecha_inicio))+(event.fecha_fin&&event.fecha_fin!==event.fecha_inicio?" – "+esc(dateLabel(event.fecha_fin)):"")+'</p><p>◷ '+esc(event.hora_inicio||"Hora por confirmar")+'</p><p>⌖ '+esc(place)+'</p></div><div class="mt-4 grid grid-cols-3 gap-2"><button type="button" class="contact-action" data-share-event="'+esc(event.id||"")+'">Compartir</button><button type="button" class="contact-action" data-pdf-event="'+esc(event.id||"")+'">PDF</button><button type="button" class="contact-action" data-remind-event="'+esc(event.id||"")+'">Avisarme</button></div></article>';
  });
  return html;
}
function programView() {
  const list=programGroups();
  let html='<div><p class="text-xs font-bold uppercase tracking-[.2em] text-teal">Agenda de encuentros</p><h1 class="mt-1 text-3xl font-extrabold">Programa completo</h1><p class="mt-1 text-sm text-slate-500">Cada evento reúne todos sus días y actividades, ordenados por fecha y hora.</p></div>';
  if(!list.length) return html+emptyState("No hay programas publicados.");
  list.forEach((group,index)=>{
    const dayMarkup=group.days.map((day,dayIndex)=>'<section class="mt-4"><h3 class="rounded-xl bg-[#e5f1ef] px-3 py-2 text-xs font-extrabold uppercase tracking-wider text-teal">Día '+(dayIndex+1)+' · '+esc(dateLabel(day.date))+'</h3>'+(day.sessions.length?day.sessions.map(session=>'<div class="flex gap-3 border-b border-slate-100 py-3"><span class="w-[92px] shrink-0 text-xs font-extrabold text-teal">'+esc([session.hora_inicio,session.hora_fin].filter(valid).join(" – ")||"Hora por confirmar")+'</span><div class="min-w-0"><p class="text-sm font-bold">'+esc(session.titulo||"Actividad")+'</p><p class="mt-1 text-xs text-slate-500">'+esc(session.participante||"Participante por confirmar")+'</p>'+(valid(session.notas)?'<p class="mt-1 text-xs text-slate-500">'+esc(session.notas)+'</p>':"")+'</div></div>').join(""):'<p class="py-3 text-xs text-slate-500">Horario y actividades por confirmar.</p>')+'</section>').join("");
    html+='<article class="card p-4"><h2 class="text-lg font-extrabold">'+esc(group.title)+'</h2><p class="mt-1 text-xs text-slate-500">'+group.days.length+' día(s) · '+esc(group.place||"Lugar por confirmar")+'</p>'+dayMarkup+'<div class="mt-4 grid grid-cols-2 gap-2"><button type="button" data-pdf-program-group="'+index+'" class="contact-action">Descargar PDF completo</button><button type="button" data-share-program-group="'+index+'" class="contact-action">Compartir completo</button></div></article>';
  });
  return html;
}
function readSavedNotifications() {
  return Array.isArray(savedNotificationsCache) ? savedNotificationsCache : [];
}
async function persistSavedNotifications(items) {
  const normalized=Array.isArray(items)?items:[];
  const serialized=JSON.stringify(normalized);
  if(Capacitor.isNativePlatform()) {
    await Preferences.set({key:SAVED_NOTIFICATIONS_KEY,value:serialized});
    const result=await Preferences.get({key:SAVED_NOTIFICATIONS_KEY});
    const verified=JSON.parse(result.value||"null");
    if(!Array.isArray(verified) || verified.length!==normalized.length) throw new Error("No se pudo verificar el historial guardado en Android.");
    savedNotificationsCache=verified;
    try { localStorage.setItem(SAVED_NOTIFICATIONS_KEY,serialized); } catch {}
    return;
  }
  localStorage.setItem(SAVED_NOTIFICATIONS_KEY,serialized);
  const verified=JSON.parse(localStorage.getItem(SAVED_NOTIFICATIONS_KEY)||"null");
  if(!Array.isArray(verified) || verified.length!==normalized.length) throw new Error("No se pudo verificar el historial guardado.");
  savedNotificationsCache=verified;
}
async function restoreSavedNotifications() {
  try {
    if(Capacitor.isNativePlatform()) {
      const result=await Preferences.get({key:SAVED_NOTIFICATIONS_KEY});
      if(result.value) {
        const parsed=JSON.parse(result.value);
        if(Array.isArray(parsed)) {
          savedNotificationsCache=parsed;
          try { localStorage.setItem(SAVED_NOTIFICATIONS_KEY,JSON.stringify(parsed)); } catch {}
        }
      } else {
        const fallback=JSON.parse(localStorage.getItem(SAVED_NOTIFICATIONS_KEY)||"[]");
        savedNotificationsCache=Array.isArray(fallback)?fallback:[];
      }
    } else {
      const parsed=JSON.parse(localStorage.getItem(SAVED_NOTIFICATIONS_KEY)||"[]");
      savedNotificationsCache=Array.isArray(parsed)?parsed:[];
    }
  } catch(error) {
    console.warn("No se pudo recuperar el historial de notificaciones:",error);
    try {
      const parsed=JSON.parse(localStorage.getItem(SAVED_NOTIFICATIONS_KEY)||"[]");
      savedNotificationsCache=Array.isArray(parsed)?parsed:[];
    } catch { savedNotificationsCache=[]; }
  }
  if(currentPage===4) render(4);
}

function publishedNews() {
  const source=config && config.noticias && Array.isArray(config.noticias.publicaciones) ? config.noticias.publicaciones : [];
  return source.filter(item => item && item.visible !== false && String(item.estado || "publicada").toLowerCase() === "publicada")
    .sort((a,b) => String(b.fecha_publicacion || "").localeCompare(String(a.fecha_publicacion || "")));
}
function newsCard(item, featured=false) {
  const date=item.fecha_publicacion ? dateLabel(String(item.fecha_publicacion).slice(0,10)) : "Fecha por confirmar";
  const image=valid(item.imagen_url) ? '<img src="'+esc(item.imagen_url)+'" alt="" loading="lazy" class="mb-3 max-h-48 w-full rounded-xl object-cover">' : "";
  const link=valid(item.enlace_url) ? '<a class="mt-3 inline-flex text-xs font-bold text-teal underline" href="'+esc(item.enlace_url)+'" target="_blank" rel="noopener">Más información ↗</a>' : "";
  return '<article class="card p-4">'+image+'<div class="flex items-center justify-between gap-2"><span class="text-[10px] font-extrabold uppercase tracking-wider text-teal">'+(featured && item.destacada===true?'Noticia destacada':'Noticias oficiales')+'</span><time class="text-[10px] text-slate-400">'+esc(date)+'</time></div><h2 class="mt-2 text-lg font-extrabold">'+esc(item.titulo||"Noticia")+'</h2>'+(valid(item.resumen)?'<p class="mt-2 text-sm font-semibold text-slate-600">'+esc(item.resumen)+'</p>':"")+(valid(item.contenido)?'<p class="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-500">'+esc(item.contenido)+'</p>':"")+(valid(item.autor)?'<p class="mt-3 text-[11px] text-slate-400">Publicado por '+esc(item.autor)+'</p>':"")+link+'</article>';
}
function newsView() {
  const list=publishedNews();
  let html='<div><p class="text-xs font-bold uppercase tracking-[.2em] text-teal">Comunicaciones oficiales</p><h1 class="mt-1 text-3xl font-extrabold">Noticias</h1><p class="mt-1 text-sm text-slate-500">Información y anuncios de las Iglesias de la Biblia Abierta en Cuba.</p></div>';
  if(!list.length) return html+emptyState("Todavía no hay noticias publicadas.");
  return html+list.map(item=>newsCard(item)).join("");
}
function newsHomeCard() {
  const featured=publishedNews().find(item=>item.destacada===true) || publishedNews()[0];
  return featured ? '<div><div class="mb-2 flex items-center justify-between"><h2 class="text-sm font-extrabold">Noticias</h2><button type="button" data-go="5" class="text-xs font-bold text-teal">Ver todas ↗</button></div>'+newsCard(featured,true)+'</div>' : "";
}

function othersView() {
  const saved = readSavedNotifications();
  const notificationCards = saved.length
    ? saved.slice().sort((a,b)=>String(b.savedAt||"").localeCompare(String(a.savedAt||""))).map(item => '<article class="rounded-xl border border-slate-100 bg-slate-50 p-3"><div class="flex items-start justify-between gap-2"><h3 class="text-sm font-extrabold text-ink">Notificación guardada</h3><span class="rounded-full bg-[#e5f1ef] px-2 py-1 text-[10px] font-bold text-teal">Guardada</span></div><p class="mt-2 text-sm font-semibold text-slate-700">'+esc(item.title||"Recordatorio")+'</p><p class="mt-1 text-xs leading-relaxed text-slate-500">'+esc(item.body||"")+'</p><p class="mt-2 text-[11px] text-slate-400">Fecha del recordatorio: '+esc(item.reminderAtLabel||"Por confirmar")+'</p><p class="mt-1 text-[11px] text-slate-400">Actividad: '+esc(item.eventTitle||"Biblia Abierta Cuba")+'</p></article>').join("")
    : emptyState("Todavía no has guardado notificaciones.");
  return '<div><p class="text-xs font-bold uppercase tracking-[.2em] text-teal">Nuestra identidad</p><h1 class="mt-1 text-3xl font-extrabold">Otros</h1><p class="mt-1 text-sm text-slate-500">Historia, canales oficiales y tus notificaciones guardadas.</p></div><div class="card space-y-3 p-5"><div><p class="text-[10px] font-extrabold tracking-[.18em] text-teal">RECORDATORIOS</p><h2 class="mt-1 text-lg font-extrabold">Notificaciones guardadas</h2><p class="mt-1 text-xs text-slate-500">Aquí puedes consultar los recordatorios que has programado.</p></div><div class="space-y-2">'+notificationCards+'</div></div><div class="card p-5"><p class="text-[10px] font-extrabold tracking-[.18em] text-teal">BIBLIA ABIERTA CUBA</p><h2 class="mt-2 text-lg font-extrabold">Nuestra historia</h2><p class="mt-2 text-sm leading-relaxed text-slate-500">Conoce la historia de la obra y su labor en Cuba.</p><a class="mt-4 inline-flex items-center rounded-xl bg-teal px-4 py-3 text-sm font-bold text-white" href="https://ibacuba.org/about" target="_blank" rel="noopener">Leer nuestra historia ↗</a></div><div class="card p-5"><h2 class="font-extrabold">Redes sociales oficiales</h2><p class="mt-1 text-sm text-slate-500">Síguenos y mantente conectado con la obra.</p><div class="mt-4 grid grid-cols-2 gap-3"><a class="contact-action text-center" href="https://www.facebook.com/ibacuba" target="_blank" rel="noopener">Facebook</a><a class="contact-action text-center" href="https://t.me/IBACuba" target="_blank" rel="noopener">Telegram</a><a class="contact-action text-center" href="https://www.youtube.com/@ibacuba" target="_blank" rel="noopener">YouTube</a><a class="contact-action text-center" href="mailto:dmoreno051973@gmail.com">E-mail</a></div><p class="mt-3 text-[11px] text-slate-400">Enlaces publicados en la página oficial de Contacto de ibacuba.org.</p></div>';
}
let configFetchPromise = null;
function readCachedConfig() {
  try { const cached=JSON.parse(localStorage.getItem(CONFIG_CACHE)||"null"); if(cached && typeof cached==="object") config=cached; } catch {}
}
function loadConfigOnce() {
  if(configFetchPromise) return configFetchPromise;
  configFetchPromise=(async()=>{
    try {
      const response=await fetch(CONFIG_URL,{cache:"no-store"});
      if(!response.ok) throw new Error("HTTP "+response.status);
      const fresh=await response.json();
      if(!fresh || typeof fresh!=="object") throw new Error("JSON inválido");
      config=fresh;
      try { localStorage.setItem(CONFIG_CACHE,JSON.stringify(config)); } catch {}
      setStatus("Información actualizada desde Internet.");
    } catch(error) {
      setStatus(config?"Sin conexión: usando la última información guardada.":"No se pudo descargar la información; se muestra el contenido básico.");
    }
    // Actualiza únicamente la sección que el usuario está viendo; nunca cambia a Actividades.
    render(currentPage);
  })();
  return configFetchPromise;
}
document.addEventListener("input",event=>{ if(event.target.id==="contact-search"){ contactSearch=event.target.value; refreshContactList(); const input=$("#contact-search"); if(input){input.focus();input.setSelectionRange(contactSearch.length,contactSearch.length);} } });
document.addEventListener("change",event=>{
  if(event.target.id==="contact-district"){contactDistrictFilter=event.target.value;refreshContactList();}
  if(event.target.id==="contact-credential"){contactCredentialFilter=event.target.value;refreshContactList();}
  if(event.target.id==="contact-sort"){contactSort=event.target.value;refreshContactList();}
});
document.addEventListener("click",event=>{
  const favorite=event.target.closest("[data-favorite-index]"); if(favorite){toggleFavorite(Number(favorite.dataset.favoriteIndex));return;}
  const filter=event.target.closest("[data-contact-filter]"); if(filter){favoritesOnly=filter.dataset.contactFilter==="favorites";render(1);return;}
  const save=event.target.closest("[data-save-contact]"); if(save){const person=contacts[Number(save.dataset.saveContact)]; if(person) void saveContactToPhone(person);return;}
  const shareEvent=event.target.closest("[data-share-event]"); if(shareEvent){const item=eventById(shareEvent.dataset.shareEvent);if(item) void shareText(item.titulo||"Actividad",eventShareText(item));return;}
  const pdfEvent=event.target.closest("[data-pdf-event]"); if(pdfEvent){const item=eventById(pdfEvent.dataset.pdfEvent);if(item) downloadPdf(item.titulo||"Actividad",[item.descripcion||"", "Fecha: "+dateLabel(item.fecha_inicio)+(item.fecha_fin&&item.fecha_fin!==item.fecha_inicio?" al "+dateLabel(item.fecha_fin):""),"Hora: "+(item.hora_inicio||"Por confirmar"),"Lugar: "+([item.lugar,item.ciudad,item.provincia].filter(valid).join(", ")||"Por confirmar"),"Organiza: "+(item.organizador||"Por confirmar"),"Biblia Abierta Cuba"]);return;}
  const remind=event.target.closest("[data-remind-event]"); if(remind){const item=eventById(remind.dataset.remindEvent);if(item) void scheduleEventReminder(item);return;}
  const pdfProgram=event.target.closest("[data-pdf-program-group]"); if(pdfProgram){const group=programGroups()[Number(pdfProgram.dataset.pdfProgramGroup)];if(group) downloadPdf(group.title,programPdfParagraphs(group));return;}
  const shareProgram=event.target.closest("[data-share-program-group]"); if(shareProgram){const group=programGroups()[Number(shareProgram.dataset.shareProgramGroup)];if(group) void shareText(group.title,programText(group));return;}
  const close=event.target.closest("[data-close-contact]"); if(close){ $("#contact-modal")?.remove(); return; } const contact=event.target.closest("[data-contact-index]"); if(contact){ openContactModal(Number(contact.dataset.contactIndex)); return; } const button=event.target.closest("[data-go]"); if(button) render(Number(button.dataset.go)); });
document.addEventListener("keydown",event=>{ if(event.key==="Escape") $("#contact-modal")?.remove(); });
// Ignora la caché antigua de configuración (que podía contener actividades ya eliminadas).
// La caché v2 solo se crea después de descargar el JSON central actualizado.
advancePromiseForLaunch();
// Primero se muestra Inicio; el JSON central se descarga en segundo plano.
readCachedConfig();
render(0);
void loadConfigOnce();
void restoreSavedNotifications();
