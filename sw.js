// Keep account data out of the service worker. Only cache these application resources.
const base=self.registration.scope
const version='vault-offline-20261216.2'
const cacheName=version+':'+base
const shell=['./','app.mjs','core.mjs','scan.mjs','style.css','icons.js','garden.svg','manifest.webmanifest','icon.png']
const ocr=['ocr/tesseract.min.js','ocr/worker.min.js','ocr/tesseract-core-lstm.wasm.js','ocr/chi_sim.traineddata','ocr/eng.traineddata']
const all=[...shell,...ocr]
const urls=all.map(x=>new URL(x,base).href)
const home=urls[0]
const known=new Set(urls)
const size=[61000,110000,3800000,2400000,5100000]
function key(request){
 if(request.method!=='GET')return
 const u=new URL(request.url)
 u.search='';u.hash=''
 if(u.href===base||u.href===new URL('index.html',base).href)return home
 if(known.has(u.href))return u.href
}
async function download(c,url){
 const response=await fetch(url,{cache:'no-store',credentials:'same-origin',redirect:'error'})
 const type=response.headers.get('content-type')||''
 if(!response.ok||response.status!==200||(/text\/html/i.test(type)!==(url===home)))throw Error('资源不可用')
 const i=urls.indexOf(url)-shell.length
 if(i>=0&&(await response.clone().arrayBuffer()).byteLength<size[i])throw Error('识别文件不完整')
 if(url===home&&!(await response.clone().text()).includes('id="root"'))throw Error('页面不可用')
 await c.put(url,response)
}
async function fill(list){
 const c=await caches.open(cacheName)
 const keys=new Set((await c.keys()).map(r=>r.url))
 const pending=list.filter(url=>!keys.has(url))
 for(let i=0;i<pending.length;i+=3)await Promise.all(pending.slice(i,i+3).map(url=>download(c,url)))
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 await fill(urls.slice(0,shell.length))
 await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 await self.clients.claim()
 const old=(await caches.keys()).filter(n=>n!==cacheName&&((n.startsWith('vault-offline-')&&n.endsWith(':'+base))||(n==='vault-shell-v1'&&new URL(base).pathname==='/')))
 await Promise.all(old.map(n=>caches.delete(n)))
})()))
let working
self.addEventListener('message',event=>{
 if(event.data!=='prepare-vault'||!event.ports[0])return
 const port=event.ports[0]
 event.waitUntil((async()=>{
 try{
 working||=fill(urls).finally(()=>{working=null})
 await working
 const c=await caches.open(cacheName)
 const keys=new Set((await c.keys()).map(r=>r.url))
 port.postMessage({ok:urls.every(url=>keys.has(url)),version})
 }catch{port.postMessage({ok:false,version})}
 })())
})
self.addEventListener('fetch',event=>{
 const url=key(event.request)
 if(!url)return
 event.respondWith((async()=>{
 const c=await caches.open(cacheName)
 const saved=await c.match(url)
 if(saved)return saved
 await download(c,url)
 return await c.match(url)
 })())
})
