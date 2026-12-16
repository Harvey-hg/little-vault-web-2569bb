export const codes='CNY USD HKD EUR GBP JPY AUD CAD SGD NZD CHF KRW THB MYR TWD MOP INR IDR PHP AED VND SEK DKK NOK PLN MXN BRL ZAR TRY'.split(' ')
export const blank=()=>({version:1,entries:[],snapshots:[],rules:{},cats:{支出:'餐饮 购物 交通 住房 水电通讯 娱乐 旅行 运动 医疗 教育 人情 宠物 汽车 其他'.split(' '),收入:'工资 奖金 兼职 利息 投资收益 红包 礼金 报销 其他'.split(' ')},budget:0,goal:0,goalDate:'',hidden:false})
export const id=()=>crypto.randomUUID()
export function date(d=new Date()){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
export const now=()=>date()+'T'+new Date().toTimeString().slice(0,5)
export const sum=(arr,fn)=>arr.reduce((n,x)=>n+fn(x),0)
export const net=e=>e.kind==='支出'?e.cny:e.kind==='退款'?-e.cny:0
export const stats=arr=>({out:sum(arr,net),inc:sum(arr,e=>e.kind==='收入'?e.cny:0)})
export function rank(arr,kind){
 const map=new Map()
 for(const e of arr){
  if(kind==='收入'?e.kind!=='收入':!['支出','退款'].includes(e.kind))continue
  map.set(e.cat,(map.get(e.cat)||0)+(kind==='收入'?e.cny:net(e)))
 }
 return [...map].sort((a,b)=>b[1]-a[1])
}
export function cents(v){
 const s=String(v).trim()
 if(!/^(?:\d{1,12}|\d{1,3}(?:,\d{3}){1,3})(?:\.\d{1,2})?$/.test(s))throw Error('请填写正确金额，最多两位小数')
 const [a,b='']=s.replaceAll(',','').split('.')
 return Number(a+b.padEnd(2,'0'))
}
export function quote(val,code='CNY',rate='1',rateDate=''){
 const raw=cents(val);rate=code==='CNY'?'1':String(rate)
 if(!codes.includes(code)||!/^\d{1,6}(\.\d{1,10})?$/.test(rate)||!(+rate>0))throw Error('请核对币种与人民币汇率')
 const [whole,f='']=rate.split('.'),m=10n**BigInt(f.length)
 const cny=Number((BigInt(raw)*BigInt(whole+f)+m/2n)/m)
 if(!Number.isSafeInteger(cny))throw Error('金额超出范围')
 return {raw,cny,code,rate,rateDate:code==='CNY'?'':rateDate}
}
export function validate(b){
 if(b?.version!==1||!Array.isArray(b.entries)||!Array.isArray(b.snapshots)||!b.rules||!['支出','收入'].every(k=>Array.isArray(b.cats[k])&&b.cats[k].length&&b.cats[k].every(n=>typeof n==='string'&&n.trim()))||![b.goal,b.budget].every(x=>Number.isSafeInteger(x)&&x>=0))throw Error('账本格式不正确')
 const ids=new Set(),refunds=new Map(),sources=new Map(b.entries.map(e=>[e.id,e]))
 function validMoney(x){
  if(!Number.isSafeInteger(x.raw)||x.raw<0||quote((x.raw/100).toFixed(2),x.code,x.rate,x.rateDate).cny!==x.cny)throw Error('金额校验失败')
 }
 for(const e of [...b.entries,...b.snapshots]){
  if(!/^[\w-]{8,60}$/.test(e.id)||ids.has(e.id)||!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(e.time)||!Number.isFinite(Date.parse(e.time)))throw Error('记录编号或日期有误')
  ids.add(e.id)
 }
 for(const s of b.snapshots){
  if(!s.items?.length||!Number.isSafeInteger(s.total)||sum(s.items,i=>i.cny)!==s.total)throw Error('盘点合计有误')
  s.items.forEach(i=>{validMoney(i);if(!i.name?.trim())throw Error('请填写资产名称')})
 }
 for(const e of b.entries){
  validMoney(e)
  if(!e.raw||!e.cat||!['支出','收入','退款','转账'].includes(e.kind))throw Error('请填写金额并选择分类')
  if(e.kind==='退款'){
   const x=sources.get(e.original)
   if(!x||x.kind!=='支出'||x.time>e.time||x.rate!==e.rate||x.code!==e.code||x.cat!==e.cat)throw Error('请检查关联的原消费、币种和时间。删除原消费前请先移除退款。')
   refunds.set(x.id,(refunds.get(x.id)||0)+e.raw)
   if(refunds.get(x.id)>x.raw)throw Error('累计退款不能超过原消费')
  }
 }
 return b
}
export const duplicate=(list,e)=>list.some(x=>x.id!==e.id&&((e.hash&&x.hash===e.hash)||(e.order&&e.order===x.order)||(x.kind===e.kind&&x.raw===e.raw&&x.code===e.code&&Math.abs(Date.parse(e.time)-Date.parse(x.time))<120000&&(!e.shop||!x.shop||e.shop===x.shop))))
export function snapshot(items,time=now()){if(!items.length)throw Error('请至少选择一项资产');return {items,time,id:id(),total:sum(items,x=>x.cny)}}
export function warnings(items,previous){
 const out=[],names=items.map(i=>i.name.trim())
 const missing=previous?.items.filter(i=>!names.includes(i.name)).map(i=>i.name)
 if(missing?.length)out.push('上次有、本次不计入：'+[...new Set(missing)].join('、'))
 if(names.length>new Set(names).size)out.push('存在同名资产，请检查总览和明细是否重复。')
 if(items.some((i,k)=>items.some((j,l)=>k!==l&&i.raw===j.raw&&i.code===j.code)))out.push('有金额相同的资产，请核对是否重复。')
 return out
}
export function category(shop,kind,b){
 const learned=b.rules[kind+shop]
 if(b.cats[kind]?.includes(learned))return learned
 const terms=kind==='收入'?{工资:/工资|月薪|薪资/,奖金:/奖金|年终奖/,利息:/利息/,报销:/报销/,红包:/红包/}:{餐饮:/餐饮|餐厅|咖啡|瑞幸|肯德基|外卖|烧烤|饭店|面馆|食堂|奶茶|火锅|麦当劳|早餐|午饭|晚饭|星巴克|汉堡/,购物:/百货|商场|超市|便利店|淘宝|京东|购物/,交通:/出行|地铁|滴滴|公交|出租车|高铁/,医疗:/医院|药房|诊所/,娱乐:/电影|游戏|影城/,汽车:/加油站|停车/,住房:/房租|物业/,旅行:/酒店|民宿/,水电通讯:/电费|水费|话费/}
 return Object.entries(terms).find(([k,r])=>r.test(shop)&&b.cats[kind]?.includes(k))?.[0]||''
}
export function analyze(text,asset=false){
 const lines=text.normalize('NFKC').replace(/[，]/g,',').replace(/([\u3400-\u9fff]) +(?=[\u3400-\u9fff])/g,'$1').split(/\n/).map(l=>l.trim()).filter(Boolean)
 const body=lines.join('\n')
 const name=body.match(/[\u4e00-\u9fa5A-Z]{2,10}银行|支付宝|微信零钱|微信支付|余额宝|零钱通|[\u4e00-\u9fa5]{2,8}证券|HSBC|PayPal/i)?.[0]||''
 const shop=body.match(/(?:商户全称|商户名称|商家名称|收款方|付款给|商户|商品说明|merchant|paid to)[:\s]*([^\n]{2,48})/i)?.[1]?.trim()||lines.find(l=>l.length<28&&!/[¥$]|\d\.\d/.test(l)&&/餐厅|咖啡|便利店|超市|星巴克|瑞幸|麦当劳|地铁|滴滴出行|奶茶|药房|肯德基|饭店/.test(l))||''
 const kind=/退款|退回|refund/i.test(body)?'退款':/转账|还款|提现|充值|transfer/i.test(body)?'转账':/收款成功|已收款|收入金额|收款到账|工资到账|payment received/i.test(body)?'收入':'支出'
 const order=body.match(/(?:交易单号|订单号|流水号|order id)[:\s]*([\da-z_-]{8,})/i)?.[1]||''
 const dt=body.match(/(20\d\d)[/年.-](\d{1,2})[/月.-](\d{1,2})日?\s+(\d{1,2}):(\d{2})/)
 const time=dt?dt[1]+'-'+dt[2].padStart(2,'0')+'-'+dt[3].padStart(2,'0')+'T'+dt[4].padStart(2,'0')+':'+dt[5]:now()
 const amounts=[]
 for(let i=0;i<lines.length;i++){
  const l=lines[i].replace(/([¥$€£])\s+/g,'$1').replace(/(\d)[ ]*([.,])[ ]*(?=\d)/g,'$1$2')
  if(/20\d\d[-年/]\d{1,2}[-月/]/.test(l))continue
  let start=0
  for(const m of l.matchAll(/(?:\d{1,3}(?:,\d{3})+|\d{1,12})(?:\.\d{1,2})?/g)){
   const pre=l.slice(start,m.index),post=l.slice(m.index+m[0].length);start=m.index+m[0].length
   if(/[\d.:,/]|[-−]\s*$/.test(pre.slice(-1))&&/[\d.:,/]{2}$/.test(l.slice(0,m.index))||/^[\d.,:%/年月日]/.test(post)||/\d:$/.test(l.slice(0,m.index)))continue
   const prev=lines[i-1]||'', label=(!/[\u4e00-\u9fa5]{2}|[a-z]{4}/i.test(pre)&&!/[0-9]/.test(prev)?prev+' ':'')+pre
   if(/收益|利息|涨跌|昨日|盈亏|额度|负债|应还|可借|优惠|原价|手续费|交易单号|订单号|流水号|尾号|discount|fee|interest/i.test(label)&&!/实付|实际支付|总资产/.test(label))continue
   if(!asset&&/余额|剩余|balance/i.test(label))continue
   if(/万|亿/.test(label.slice(-5))||/^\s*[万亿]/.test(post)||asset&&/[-−]\s*[¥$€£]?\s*$/.test(pre))continue
   const ctx=(label+' '+post.slice(0,5)).toUpperCase()
   const code=/HKD|HK\$|港币|港元|港幣/.test(ctx)?'HKD':/USD|US\$|美元|美金/.test(ctx)?'USD':/欧元|€/.test(ctx)?'EUR':/日元/.test(ctx)?'JPY':/英镑|£/.test(ctx)?'GBP':codes.find(c=>ctx.includes(c))||(/\$/.test(ctx)?'USD':'CNY')
   let score=asset?(/总资产|资产总额|资产合计|总余额|资产总值|总市值|总存款|total assets|total balance/i.test(label)?110:/余额|活期|定期|存款|市值|持有金额|零钱|balance/i.test(label)?85:0):(/实际支付|实付|实收|到账金额|扣款金额|amount paid/i.test(label)?120:/支付金额|付款金额|交易金额|收款金额|支付成功|付款成功|收款成功|payment successful/i.test(label)?90:0)
   if(!score)score=/¥|\$|€|£|USD|CNY|HKD|人民币|港币/.test(ctx)||/^元/.test(post)?55:m[0].includes('.')?25:0
   if(score)amounts.push({value:m[0].replaceAll(',',''),code,label:(label.trim()+' '+m[0]).slice(-48),score,uncertain:/\$/.test(ctx)&&!/USD|HKD|US\$|HK\$|美元|港币|港元/.test(ctx)})
  }
 }
 amounts.sort((a,b)=>b.score-a.score)
 const first=amounts[0]
 const warning=!first?'没找到金额，请手动填写':!asset&&/失败|处理中|待付款|待支付|取消|已关闭|未付款|未支付|pending|failed/i.test(body)?'未确认支付成功，请勿重复记账':first.uncertain?'请确认 $ 对应的币种':amounts[1]?.score===first.score?'有多个候选金额，请核对':first.score<70?'请核对识别金额和币种':''
 return {name,shop,kind,time,order,amounts,warning}
}
const encoder=new TextEncoder()
export const sha=async v=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',typeof v==='string'?encoder.encode(v):v))).map(n=>n.toString(16).padStart(2,'0')).join('')
async function derive(p,salt){
 if(p.length<8)throw Error('密码至少 8 位')
 const k=await crypto.subtle.importKey('raw',encoder.encode(p),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
export async function seal(book,p){
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12))
 const enc=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},await derive(p,salt),encoder.encode(JSON.stringify(book))))
 let out=new Uint8Array(32+enc.length);out.set(encoder.encode('JKW1'));out.set(salt,4);out.set(iv,20);out.set(enc,32);return out
}
export async function unseal(bytes,p){
 if(new TextDecoder().decode(bytes.slice(0,4))!=='JKW1')throw Error('请选择网页版小金库的备份')
 try{return validate(JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(20,32)},await derive(p,bytes.slice(4,20)),bytes.slice(32)))))}
 catch{throw Error('密码错误或文件损坏，原账本未更改')}
}
