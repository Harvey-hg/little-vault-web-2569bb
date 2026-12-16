let ready
const base=new URL('./ocr/',import.meta.url).href
function loader(){
 if(window.Tesseract)return Promise.resolve()
 return ready||=new Promise((res,rej)=>{
 const script=document.createElement('script')
 script.onload=res;script.onerror=()=>{ready=null;rej(Error('组件未加载'))}
 script.src=base+'tesseract.min.js';document.head.append(script)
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
 await loader()
 let worker,prefix='',fail
 const failed=new Promise((_,reject)=>fail=reject)
 const cancel=()=>fail(Error('取消'))
 signal.addEventListener('abort',cancel,{once:true})
 try{
 if(signal.aborted)return
 const init=Tesseract.createWorker('chi_sim+eng',1,{workerPath:base+'worker.min.js',corePath:base+'tesseract-core-lstm.wasm.js',langPath:base.slice(0,-1),gzip:false,workerBlobURL:false,errorHandler:fail,logger:m=>{if(m.status==='recognizing text')progress(prefix+' · '+Math.round(100*m.progress)+'%')}})
 init.then(w=>{if(signal.aborted)w.terminate()},()=>{})
 worker=await Promise.race([init,failed])
 await Promise.race([worker.setParameters({tessedit_pageseg_mode:'11'}),failed])
 for(const [i,file] of files.entries()){
 if(signal.aborted)break
 if(!await before(file,i))continue
 prefix='正在识别第 '+(i+1)+' / '+files.length+' 张';progress(prefix)
 let canvas
 try{canvas=await canvasFor(file)}catch{await result('',i);continue}
 const data=await Promise.race([worker.recognize(canvas),failed])
 canvas.width=canvas.height=1
 if(!signal.aborted)await result(data.data.text,i)
 }
 }finally{signal.removeEventListener('abort',cancel);await worker?.terminate()}
}
