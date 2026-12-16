import {getReader} from './reader.mjs'
const scriptBlob=parts=>URL.createObjectURL(new Blob(parts,{type:'application/javascript'}))
let ready
function loader(source){
 if(window.Tesseract)return Promise.resolve()
 return ready||=new Promise((res,rej)=>{
  const script=document.createElement('script'),src=scriptBlob([source])
  const finish=()=>{URL.revokeObjectURL(src);script.remove()}
  script.onload=()=>{finish();res()}
  script.onerror=()=>{finish();ready=null;rej(Error('识别组件启动失败'))}
  script.src=src;document.head.append(script)
 })
}
async function canvasFor(file){
 const img=new Image(),url=URL.createObjectURL(file)
 try{
  img.src=url;await img.decode()
  const s=Math.min(1.5,2400/Math.max(img.naturalWidth,img.naturalHeight))
  const c=document.createElement('canvas');c.width=img.naturalWidth*s;c.height=img.naturalHeight*s
  const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height)
  return c
 }finally{URL.revokeObjectURL(url)}
}
export async function scan(files,before,result,progress,signal){
 const [script,workerJS,core,cn,en]=await getReader(progress,signal)
 if(signal.aborted)return
 progress('正在手机上启动识别…')
 await loader(script)
 // Tesseract.js 6 expects byte objects to load language files but a code string to initialize.
 const initCodes="self.addEventListener('message',({data})=>{if(data.action==='initialize'&&Array.isArray(data.payload.langs))data.payload.langs=data.payload.langs.map(l=>l.code).join('+')});"
 const workerURL=scriptBlob([core,'\n;\n',initCodes,workerJS])
 const langs=[{code:'chi_sim',data:cn}]
 if(en)langs.push({code:'eng',data:en})
 let worker,prefix='',fail,timer,ended=false
 const failed=new Promise((_,reject)=>fail=reject)
 const cancel=()=>fail(Error('取消'))
 const watch=()=>{clearTimeout(timer);timer=setTimeout(()=>fail(Error('识别超时，请一次少选几张图片。')),60000)}
 signal.addEventListener('abort',cancel,{once:true})
 try{
  if(signal.aborted)return
  watch()
  const init=Tesseract.createWorker(langs,1,{workerPath:workerURL,workerBlobURL:false,cacheMethod:'none',gzip:false,errorHandler:fail,logger:m=>{watch();if(m.status==='recognizing text')progress(prefix+' · '+Math.round(100*m.progress)+'%')}})
  init.then(w=>{if(ended)w.terminate()},()=>{})
  worker=await Promise.race([init,failed])
  await Promise.race([worker.setParameters({tessedit_pageseg_mode:'11'}),failed])
  for(const [i,file] of files.entries()){
   if(signal.aborted)break
   if(!await before(file,i))continue
   prefix='正在识别第 '+(i+1)+' / '+files.length+' 张';progress(prefix);watch()
   let canvas
   try{canvas=await canvasFor(file)}catch{await result('',i);continue}
   const data=await Promise.race([worker.recognize(canvas),failed])
   canvas.width=canvas.height=1
   if(!signal.aborted)await result(data.data.text,i)
  }
 }finally{ended=true;clearTimeout(timer);signal.removeEventListener('abort',cancel);await worker?.terminate();URL.revokeObjectURL(workerURL)}
}
export async function testReader(progress,signal){
 const c=document.createElement('canvas');c.width=680;c.height=280
 const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#171717'
 ctx.font='36px sans-serif';ctx.fillText('总资产',50,80)
 ctx.font='bold 54px sans-serif';ctx.fillText('¥ 12,345.67',50,190)
 const file=await new Promise(res=>c.toBlob(res,'image/png'))
 let ok=false
 await scan([file],()=>true,async t=>{ok=t.replace(/[^0-9]/g,'').includes('1234567')},progress,signal)
 return ok
}
