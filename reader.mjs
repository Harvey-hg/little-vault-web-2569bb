// Only verified, public OCR engine files enter this store. No user images or ledger data.
import meta from './reader-data.mjs'
import {sha} from './core.mjs'
const parts=meta.pieces.map(([length,hash],i)=>({length,hash,i}))
const required=parts.filter((_,i)=>parts.slice(0,i).reduce((n,p)=>n+p.length,0)<meta.sections[4].offset).length
const storeName='chunks',pending=new Map(),chunks=new Map(),listeners=new Set()
let dbPromise,run,notice='',inMemory=false,loading=false,importing=false,revision=0
function db(){
 if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
  const req=indexedDB.open('vault-reader-v1',1)
  req.onupgradeneeded=()=>req.result.createObjectStore(storeName)
  req.onerror=req.onblocked=()=>reject(Error('存储不可用'))
  req.onsuccess=()=>{req.result.onversionchange=()=>{req.result.close();dbPromise=null};resolve(req.result)}
 })
 return dbPromise
}
function limit(p,ms){
 let timer
 return Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('存储响应超时')),ms)})]).finally(()=>clearTimeout(timer))
}
async function transaction(mode,work){
 const conn=await limit(db(),6000)
 return limit(new Promise((resolve,reject)=>{
  const tx=conn.transaction(storeName,mode)
  tx.oncomplete=()=>resolve()
  tx.onabort=tx.onerror=()=>reject(tx.error||Error('存储失败'))
  work(tx.objectStore(storeName))
 }),10000)
}
const hasBasic=()=>parts.slice(0,required).every(p=>chunks.has(p.i))
export function state(){
 const bytes=[...chunks.values()].reduce((n,buf)=>n+buf.byteLength,0)
 return {bytes,total:meta.bytes,percent:Math.floor(100*bytes/meta.bytes),basic:hasBasic(),all:chunks.size===parts.length,notice,loading,importing,inMemory}
}
function notify(){for(const f of listeners)f(state())}
export function onReader(f){listeners.add(f);f(state());return ()=>listeners.delete(f)}
async function valid(part,data){return data?.byteLength===part.length&&await sha(data)===part.hash}
async function readExisting(){
 const found=[]
 try{
  await transaction('readonly',s=>{for(const p of parts){
   const req=s.get(p.hash)
   req.onsuccess=()=>{if(req.result)found.push([p,req.result])}
  }})
  await Promise.all(found.map(async ([p,data])=>{if(await valid(p,data))chunks.set(p.i,data)}))
 }catch{inMemory=true;dbPromise=null}
}
let initial
async function save(p,data){
 if(!await valid(p,data))throw Error('文件校验失败')
 try{await transaction('readwrite',s=>s.put(data,p.hash))}
 catch{inMemory=true;dbPromise=null}
 chunks.set(p.i,data);notify()
}
async function fetchPart(p,token){
 for(let n=0;n<3;n++){
  if(token!==revision||chunks.has(p.i))return
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),18000)
  pending.set(p.i,ctl)
  try{
   const url=new URL('./reader-v1/'+p.hash.slice(0,20)+'.bin',import.meta.url)
   const r=await fetch(url,{signal:ctl.signal,cache:n?'reload':'default',credentials:'omit',referrerPolicy:'no-referrer'})
   if(!r.ok)throw Error('HTTP '+r.status)
   const data=await r.arrayBuffer()
   if(token===revision)await save(p,data)
   return
  }catch(e){
   if(token!==revision||chunks.has(p.i))return
   if(n===2||!navigator.onLine)throw Error((p.i<required?'中文识别':'英文增强')+'第 '+(p.i+1)+' 段'+(e.name==='AbortError'?'下载超时':e.message?.startsWith('HTTP')?'返回 '+e.message:'下载失败'))
  }finally{clearTimeout(timer);if(pending.get(p.i)===ctl)pending.delete(p.i)}
  await new Promise(r=>setTimeout(r,600*(n+1)))
 }
}
function interrupt(){
 revision++
 for(const ctrl of pending.values())ctrl.abort()
 pending.clear();run=null
}
async function group(list,token){
 const queue=list.filter(p=>!chunks.has(p.i))
 async function lane(){while(queue.length&&token===revision)await fetchPart(queue.shift(),token)}
 await Promise.all([lane(),lane()])
}
export function prepareReader(force=false){
 if(importing)return run
 if(run&&!force)return run
 if(force)interrupt()
 const token=revision
 loading=true;notice='';notify()
 run=(async()=>{
  await (initial||=readExisting())
  if(token!==revision)return
  notify()
  if(chunks.size!==parts.length&&!navigator.onLine)throw Error('当前没有网络，可从「文件」导入识别包。')
  await group(parts.slice(0,required),token)
  await group(parts.slice(required),token)
 })().catch(e=>{if(token===revision){notice=e.message;for(const ctl of pending.values())ctl.abort()}})
 .finally(()=>{if(token===revision){run=null;loading=false;notify()}})
 return run
}
export async function importReader(file){
 if(importing)return
 if(file.size!==meta.bytes)throw Error('请选择「小金库截图识别包.vocr」，文件大小不符。')
 const data=await file.arrayBuffer()
 if(await sha(data)!==meta.hash)throw Error('识别包校验失败，请重新传送原文件。')
 interrupt();importing=true;loading=true;notice='';notify()
 try{
  const imported=new Map()
  let i=0
  for(const p of parts){imported.set(p.i,data.slice(i,i+p.length));i+=p.length}
  try{
   dbPromise=null
   await transaction('readwrite',s=>{for(const p of parts)s.put(imported.get(p.i),p.hash)})
   inMemory=false
  }catch{inMemory=true}
  for(const [i,buf] of imported)chunks.set(i,buf)
  initial=Promise.resolve()
 }finally{importing=false;loading=false;notify()}
}
export async function getReader(progress,signal){
 if(signal.aborted)throw Error('已取消')
 if(!hasBasic()){
  prepareReader()
  await new Promise((resolve,reject)=>{
   const finish=()=>{listeners.delete(report);signal.removeEventListener('abort',cancel)}
   const cancel=()=>{finish();reject(Error('已取消'))}
   function report(s){
    progress('正在准备截图识别 · '+s.percent+'%')
    if(s.basic){finish();resolve()}
    else if(!s.loading){finish();reject(Error(s.notice||'还没下载完识别包'))}
   }
   listeners.add(report);signal.addEventListener('abort',cancel,{once:true});report(state())
  })
 }
 const all=chunks.size===parts.length
 const bundle=new Blob(parts.slice(0,all?parts.length:required).map(p=>chunks.get(p.i)))
 const out=[]
 for(const s of meta.sections.slice(0,all?5:4)){
  const section=bundle.slice(s.offset,s.offset+s.length)
  const buf=await new Response(section.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  if(await sha(buf)!==s.hash)throw Error('识别组件校验失败，请重新导入。')
  out.push(new Uint8Array(buf))
 }
 return out
}
