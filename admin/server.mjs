import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
const run = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataFile = path.join(root, "data", "biblia_abierta_cuba_datos_demo.json");
const adminDir = path.join(root, "admin");
const port = Number(process.env.ADMIN_PORT || 4179);
const mime = {".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"text/javascript; charset=utf-8"};
const send=(res,status,data,type="application/json; charset=utf-8")=>{res.writeHead(status,{"Content-Type":type,"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});res.end(type.startsWith("application/json")?JSON.stringify(data):data);};
const isLocal=req=>["127.0.0.1","::1","::ffff:127.0.0.1"].includes(req.socket.remoteAddress||"");
async function configRead(){const c=JSON.parse(await fs.readFile(dataFile,"utf8"));if(!c.noticias||!Array.isArray(c.noticias.publicaciones))throw Error("No existe noticias.publicaciones en el JSON central.");return c;}
async function parseBody(req){let s="";for await(const chunk of req){s+=chunk;if(s.length>2*1024*1024)throw Error("Solicitud demasiado grande.");}return JSON.parse(s||"{}");}
function clean(items){if(!Array.isArray(items))throw Error("Lista de noticias inválida.");return items.map((n,i)=>{const title=String(n.titulo||"").trim();if(!title)throw Error("Cada noticia necesita título.");return{id:String(n.id||("noticia_"+Date.now()+"_"+i)),titulo:title,resumen:String(n.resumen||""),contenido:String(n.contenido||""),imagen_url:String(n.imagen_url||""),fecha_publicacion:String(n.fecha_publicacion||new Date().toISOString()),autor:String(n.autor||""),enlace_url:String(n.enlace_url||""),estado:["borrador","publicada","archivada"].includes(n.estado)?n.estado:"borrador",visible:n.visible!==false,destacada:n.destacada===true};});}
async function git(args){return run("git",args,{cwd:root,windowsHide:true,timeout:120000,maxBuffer:1024*1024});}
async function publish(){const branch=(await git(["branch","--show-current"])).stdout.trim();if(!branch)throw Error("No se pudo detectar la rama Git.");const status=(await git(["status","--porcelain"])).stdout;const lines=status.split(/\r?\n/).filter(x=>x.trim());const unrelated=lines.filter(x=>x.slice(3).replaceAll("\\","/").replace(/^"|"$/g,"")!=="data/biblia_abierta_cuba_datos_demo.json");if(unrelated.length)throw Error("Hay otros cambios pendientes en el repositorio. Confírmalos o guárdalos antes de publicar.");await git(["add","data/biblia_abierta_cuba_datos_demo.json"]);if((await git(["diff","--cached","--name-only"])).stdout.trim())await git(["commit","-m","Actualiza noticias de Biblia Abierta Cuba [skip ci]"]);await git(["pull","--rebase","origin",branch]);await git(["push","origin",branch]);return branch;}
const server=http.createServer(async(req,res)=>{try{if(!isLocal(req))return send(res,403,{error:"Acceso solo desde esta computadora."});const url=new URL(req.url,"http://127.0.0.1");
if(req.method==="GET"&&url.pathname==="/api/news"){const c=await configRead();return send(res,200,{publicaciones:c.noticias.publicaciones});}
if(req.method==="POST"&&(url.pathname==="/api/save"||url.pathname==="/api/publish")){const body=await parseBody(req);const c=await configRead();c.noticias.publicaciones=clean(body.publicaciones);await fs.writeFile(dataFile,JSON.stringify(c,null,2)+"\n","utf8");if(url.pathname==="/api/publish"){const branch=await publish();return send(res,200,{ok:true,branch,message:"Noticias enviadas a GitHub."});}return send(res,200,{ok:true,message:"Guardado en el JSON local."});}
if(req.method==="GET"&&url.pathname==="/"){return send(res,200,await fs.readFile(path.join(adminDir,"index.html"),"utf8"),mime[".html"]);}
if(req.method==="GET"&&["/admin.css","/admin.js"].includes(url.pathname)){const file=path.join(adminDir,path.basename(url.pathname));return send(res,200,await fs.readFile(file,"utf8"),mime[path.extname(file)]);}
return send(res,404,{error:"No encontrado."});
}catch(e){return send(res,400,{error:e.stderr?.trim()||e.message||"Error inesperado."});}});
server.listen(port,"127.0.0.1",()=>console.log("Administrador local: http://127.0.0.1:"+port+" (solo esta PC)"));
