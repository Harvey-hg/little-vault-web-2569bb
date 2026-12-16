// The shell is independent of the recognition package in IndexedDB.
const base=self.registration.scope
const prefix='vault-offline-',version=prefix+'20261216.3',cacheName=version+':'+base
const shell=['./','app.mjs','core.mjs','reader-data.mjs','reader.mjs','scan.mjs','style.css','icons.js','garden.svg']
const extras=['manifest.webmanifest','icon.png']
const href=name=>new URL(name,base).href
const known=new Set([...shell,...extras].map(href))
function key(req){
 if(req.method!=='GET')return
 const u=new URL(req.url)
 u.search='';u.hash=''
 if(u.href===href('index.html'))return base
 if(known.has(u.href))return u.href
}
async function fetchInto(c,url){
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),18000)
 try{
  const r=await fetch(url,{cache:'reload',signal:ctl.signal,credentials:'same-origin'})
  if(!r.ok||r.redirected||(/text\/html/i.test(r.headers.get('content-type')||'')!==(url===base)))throw Error('文件不可用')
  const buf=await r.arrayBuffer()
  if(!buf.byteLength)throw Error('文件为空')
  if(url===base&&!new TextDecoder().decode(buf).includes('id="root"'))throw Error('网页不可用')
  const res=new Response(buf,{headers:{'Content-Type':r.headers.get('content-type')||'application/octet-stream'}})
  await c.put(url,res.clone())
  return res
 }finally{clearTimeout(timer)}
}
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const c=await caches.open(cacheName)
 const queue=shell.map(href)
 async function lane(){
  while(queue.length){
   const url=queue.shift()
   if(!await c.match(url))await fetchInto(c,url).catch(()=>fetchInto(c,url))
  }
 }
 await Promise.all([lane(),lane(),lane()])
 await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 await self.clients.claim()
 const old=(await caches.keys()).filter(n=>n!==cacheName&&n.startsWith(prefix)&&n.endsWith(':'+base))
 await Promise.allSettled(old.map(n=>caches.delete(n)))
 const c=await caches.open(cacheName)
 await Promise.allSettled(extras.map(x=>fetchInto(c,href(x))))
})()))
self.addEventListener('message',e=>{
 if(e.data==='vault-status'&&e.ports[0])e.waitUntil((async()=>{
  const c=await caches.open(cacheName)
  const entries=await Promise.all(shell.map(name=>c.match(href(name))))
  e.ports[0].postMessage({version,ok:entries.every(Boolean)})
 })())
 if(e.data==='prepare-vault'&&e.ports[0])e.ports[0].postMessage({version,ok:false})
})
self.addEventListener('fetch',e=>{
 const url=key(e.request)
 if(!url)return
 e.respondWith((async()=>{
  try{
   const c=await caches.open(cacheName)
   return await c.match(url)||await fetchInto(c,url)
  }catch{return fetch(e.request)}
 })())
})
