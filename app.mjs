import * as C from './core.mjs'
import {scan,testReader} from './scan.mjs'
import {state as readerState,onReader,prepareReader,importReader} from './reader.mjs'
const $=s=>document.querySelector(s),root=$('#root'),sheet=$('#sheet'),key='vault:book:1'
const esc=v=>String(v??'').replace(/[<>"'&]/g,k=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[k]))
const I=(n,size=20)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[n]||icons.wallet}</svg>`
const btn=(a,label,icon='',v='',cl='',title='')=>`<button type="button" class="${cl}" data-a="${a}" data-v="${esc(v)}" ${title?'aria-label="'+esc(title)+'" title="'+esc(title)+'"':''}>${icon?I(icon):''}${label}</button>`
const options=(arr,val)=>arr.map(x=>`<option ${x===val?'selected':''}>${esc(x)}</option>`).join('')
const tabs=(a,ls,val)=>'<div class="tabs">'+ls.map(x=>btn(a,x,'',x,x===val?'on':'')).join('')+'</div>'
const line=(a,icon,title,sub='',v='')=>btn(a,`<span class="grow">${title}<small>${sub}</small></span>`,icon,v,'line')
let raw,b=C.blank(),page='首页',period=C.date().slice(0,7),mode='月',group='支出',filter='全部',search='',timer,blocked=false
try{raw=localStorage.getItem(key);if(raw)b=C.validate(JSON.parse(raw))}catch{blocked=true}
function commit(fn){
 if(blocked)throw Error('无法读取本机账本，已停止写入，请先检查浏览器存储权限')
 const next=structuredClone(b);fn(next)
 const data=JSON.stringify(C.validate(next))
 if(localStorage.getItem(key)!==raw)throw Error('其他窗口的账本已更新，请刷新后重试')
 try{localStorage.setItem(key,data)}catch{throw Error('本机空间不足或禁止存储，本次未保存')}
 raw=data;b=next;render()
}
function toast(msg){const t=$('#toast');(sheet.open?sheet:document.body).append(t);t.textContent=msg;t.hidden=false;clearTimeout(timer);timer=setTimeout(()=>t.hidden=true,3400)}
function close(){document.body.append($('#toast'));sheet.close();sheet.replaceChildren()}
function pop(title,content,action='',label='保存'){
 document.body.append($('#toast'));sheet.innerHTML=`<div class="head"><h2>${esc(title)}</h2>${btn('close','','x','','round','关闭')}</div><div class="body">${content}</div>${action?'<footer>'+btn(action,label,'','','primary full')+'</footer>':''}`
 if(!sheet.open)sheet.showModal()
 sheet.querySelector('.body').scrollTop=0
}
sheet.oncancel=e=>{e.preventDefault();close()}
let pending
function ask(title,msg,cb,label='确认删除'){pending=cb;pop(title,`<p>${esc(msg)}</p>`,'confirm',label)}
const ordered=a=>[...a].reverse().sort((x,y)=>y.time.localeCompare(x.time))
const snaps=()=>ordered(b.snapshots),entries=()=>ordered(b.entries)
const amount=n=>(n/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})
const money=(n,show=false)=>b.hidden&&!show?'••••••':(n<0?'−':'')+'¥'+amount(Math.abs(n))
const rawVal=x=>(x.raw/100).toFixed(2)
const time=t=>esc(t.replace('T',' '))
const change=(x,y)=>`${x>=y?'+':''}${money(x-y)}${y&&!b.hidden?' ('+((x/y-1)*100).toFixed(1)+'%)':''}`
const catIcons=Object.fromEntries([...C.blank().cats.支出,...C.blank().cats.收入].map((k,i)=>[k,'utensils shopping-bag bus house house-plug gamepad-2 plane dumbbell stethoscope graduation-cap gift paw-print car grid-2x2 briefcase-business badge-dollar-sign clock-3 percent chart-line gift hand-coins receipt-text grid-2x2'.split(' ')[i]]))
const ci=k=>Object.hasOwn(catIcons,k)?catIcons[k]:'tags'
const badge=(icon,c='')=>`<span class="badge ${c}">${I(icon,21)}</span>`
const empty=(icon,title,sub='',a='',label='')=>`<div class="empty">${badge(icon)}<b>${title}</b><small>${sub}</small>${a?btn(a,label,'','','link'):''}</div>`
const heading=(name,a='',label='查看全部',v='')=>`<div class="between"><h2>${name}</h2>${a?btn(a,label,'',v,'link'):''}</div>`
function totals(list){
 const {out,inc}=C.stats(list)
 return `<div class="totals">${[['收入',inc,'trending-up','plus'],['支出',out,'trending-down','minus'],['结余',inc-out,'wallet-minimal','']].map(([k,n,i,c])=>`<div><small class="${c}">${I(i,16)}${k}</small><strong>${money(n)}</strong></div>`).join('')}</div>`
}
function rows(list){
 return list.map(e=>btn('edit',`${badge(e.kind==='转账'?'arrow-left-right':ci(e.cat),e.kind==='收入'?'mint':e.kind==='退款'?'purple':'apricot')}<span class="grow"><b>${esc(e.shop||e.cat)}</b><small>${esc(e.cat)} · ${time(e.time)}</small></span><span class="num ${e.kind==='收入'||e.kind==='退款'?'plus':''}">${e.kind==='支出'?'−':e.kind==='转账'?'':'+'}${money(e.cny)}<small>${esc(e.kind)}${e.code!=='CNY'&&!b.hidden?' · '+esc(e.code)+' '+amount(e.raw):''}</small></span>`,'',e.id,'row')).join('')
}
function hero(){
 const [s,p]=snaps()
 return `<section class="hero ${s&&money(s.total).length>8?'wide':''}"><div class="eye">总存款（人民币）${btn('hide','',b.hidden?'eye-off':'eye','','',b.hidden?'显示金额':'隐藏金额')}</div><div class="big">${money(s?.total||0)}</div><div class="delta">${p?'较上次 '+change(s.total,p.total):s?'首次盘点 · '+time(s.time).slice(0,10):'导入截图，汇总各账户余额'}</div>${btn('stock','更新总存款','image-plus','','lime')}</section>`
}
function trend(){
 const points=[...new Map([...snaps()].reverse().map(s=>[s.time.slice(0,10),s])).values()].slice(-12)
 const vs=points.map(s=>s.total),max=Math.max(...vs),min=Math.min(...vs)
 if(!points.length||b.hidden)return empty('chart-no-axes-combined',b.hidden?'金额已隐藏':'还没有盘点记录',b.hidden?'点击总存款旁的眼睛查看':'每次更新总存款后，这里会记录变化')
 const xy=vs.map((v,i)=>[points.length===1?220:10+i*420/(vs.length-1),max===min?69:123-(v-min)*105/(max-min)])
 return `<div class="chart"><svg viewBox="0 0 440 145" role="img" aria-label="最近十二个盘点日的余额变化"><defs><linearGradient id="fade" x2="0" y2="1"><stop stop-color="#66c1a2" stop-opacity=".35"/><stop offset="1" stop-color="#66c1a2" stop-opacity="0"/></linearGradient></defs>${[18,70,123].map(y=>`<path d="M5 ${y}h430" stroke="#dce7e2" stroke-dasharray="4 5"/>`).join('')}<path d="M${xy.join(' L')} V144 H${xy[0][0]}Z" fill="url(#fade)"/><polyline points="${xy.join(' ')}" stroke="#158268" fill="none" stroke-width="3"/>${xy.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="4.5" fill="#fff" stroke="#158268" stroke-width="3"><title>${time(points[i].time)} · ${money(vs[i])}</title></circle>`).join('')}</svg><small class="between">${points[0].time.slice(0,10)}<span>${points.length>1?'累计 '+change(vs.at(-1),vs[0]):'首次盘点'}</span>${points.at(-1).time.slice(0,10)}</small></div>`
}
const meter=(v,cap)=>`<div class="meter"><i style="width:${b.hidden?0:Math.max(0,Math.min(v/(cap||1)*100,100))}%"></i></div>`
function home(){
 const list=entries(),month=list.filter(e=>e.time.startsWith(C.date().slice(0,7))),out=C.stats(month).out
 return `<div class="grid">${hero()}<section class="month">${heading('本月收支','go','查看统计','统计')}${totals(month)}<div class="budget">${b.budget?`<div class="between"><small>月预算 ${money(b.budget)}</small>${btn('goals', (out>b.budget?'已超出 ':'剩余 ')+money(Math.abs(b.budget-out)),'','','link')}</div>${meter(out,b.budget)}`:line('goals','target','设置月预算','跟踪本月还能花多少')}</div></section></div>
 <div class="quick">${[['billpic','scan-line','截图记账','识别付款截图'],['paste','clipboard-paste','粘贴记账','粘贴交易文字'],['new','pen-line','手动记账','记录收入和支出'],['help','smartphone','轻点背面','设置 iPhone 快捷指令']].map(([a,i,n,s],j)=>btn(a,badge(i,['mint','blue','apricot','purple'][j])+`<span>${n}<small>${s}</small></span>`)).join('')}</div>
 <div class="grid bottom"><section>${heading('最近账单','go','全部账单','账单')}${list.length?rows(list.slice(0,5)):empty('receipt-text','还没有收支记录','记下第一笔，看看钱都花在哪儿了','new','＋ 记一笔')}</section><section>${heading('存款趋势','go','盘点记录','资产')}${trend()}</section></div>`
}
function assets(){
 const list=snaps(),s=list[0]
 return `<div class="grid">${hero()}<section>${heading('存款趋势')}${trend()}</section></div>
 ${b.goal?`<section>${heading('储蓄目标','goals','编辑')}<p>${money(s?.total||0)} / ${money(b.goal)}　${esc(b.goalDate||'')}</p>${meter(s?.total||0,b.goal)}</section>`:''}
 <div class="grid bottom"><section>${heading('盘点记录','remind','设置提醒')}${list.map((x,i)=>btn('detail',badge('calendar-check')+`<span class="grow">${time(x.time)}<small>${x.items.length} 项资产</small></span><span class="num">${money(x.total)}<small>${list[i+1]?change(x.total,list[i+1].total):'首次盘点'}</small></span>`,'',x.id,'row')).join('')||empty('calendar-clock','暂无历史盘点','多次盘点会分别保存，同日趋势取最后一次')}</section>
 <section>${heading('最新存款构成','goals','储蓄目标')}${s?parts(s):empty('landmark','还没有账户余额','上传截图或手动输入各账户余额','stock','开始盘点')}</section></div>`
}
function parts(s){return [...s.items].sort((a,b)=>b.cny-a.cny).map(x=>`<div class="part"><div class="between"><b>${esc(x.name)}</b><strong>${money(x.cny)}</strong></div>${meter(x.cny,s.total)}<small>${!b.hidden&&x.code!=='CNY'?esc(x.code)+' '+amount(x.raw)+' × '+esc(x.rate)+' · '+esc(x.rateDate):''}</small></div>`).join('')}
function bar(){
 return `<div class="toolbar">${tabs('mode',page==='统计'?['月','年']:['日','月','年'],mode)}<div class="date">${btn('move','','chevron-left','-1','','上一期')}<label>${period.replace('-',' 年 ').replace('-',' 月 ')}${mode}<input id="period" aria-label="选择日期" type="${mode==='月'?'month':'date'}" value="${period+(mode==='年'?'-01-01':'')}"></label>${btn('move','','chevron-right','1','','下一期')}</div>${btn('today','今天','','','link')}</div>`
}
const periodList=()=>entries().filter(x=>x.time.startsWith(period))
function billList(){
 const list=periodList().filter(e=>(filter==='全部'||e.kind===filter)&&[e.shop,e.note,e.cat,rawVal(e)].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
 return totals(list)+(list.length?rows(list):empty('book-open-text','没有符合条件的账单','试试调整日期或筛选条件','new','＋ 记一笔'))
}
function bills(){return `<section>${bar()}<div class="toolbar filters"><label class="search">${I('search')}<input id="search" placeholder="搜索商户、备注、分类或金额" value="${esc(search)}"></label><select id="filter" aria-label="账单类型">${options(['全部','支出','收入','退款','转账'],filter)}</select></div><div id="results">${billList()}</div></section>`}
function report(){
 const list=periodList(),rank=C.rank(list,group),total=group==='收入'?C.stats(list).inc:C.stats(list).out
 const bins=Array.from({length:mode==='年'?12:new Date(+period.slice(0,4),+period.slice(5),0).getDate()},()=>0)
 for(const e of list)bins[Number(e.time.slice(mode==='年'?5:8,mode==='年'?7:10))-1]+=group==='收入'?(e.kind==='收入'?e.cny:0):C.net(e)
 const peak=Math.max(1,...bins.map(Math.abs))
 return `<section>${bar()}${totals(list)}<small>退款抵扣退款当期支出，转账不计入收支。</small></section><div class="grid bottom"><section>${heading(group+'排行')}${tabs('group',['支出','收入'],group)}${rank.length?rank.map(([cat,n],i)=>btn('drill',badge(ci(cat),i?'mint':'apricot')+`<span class="grow"><span class="between"><b>${esc(cat)}</b><strong>${money(n)}</strong></span>${meter(n,rank[0][1]>0?rank[0][1]:1)}</span><small>${!b.hidden&&total>0?(100*n/total).toFixed(1)+'%':''}</small>`,'',cat,'row')).join(''):empty('chart-pie','本期还没有'+group,'记账后可点开分类查看明细')}</section><section>${heading(group+'趋势')}${rank.length&&!b.hidden?`<div class="bars">${bins.map((n,i)=>`<button data-a="bin" data-v="${i+1}" title="${money(n)}"><i style="height:${Math.abs(n)*95/peak}%;background:${n<0?'#e1a05b':'#318c73'}"></i><small>${mode==='年'||i%5===0?i+1:''}</small></button>`).join('')}</div><small>按${mode==='年'?'月':'日'}汇总 · 点柱形查看账单，橙色代表净退款</small>`:empty('chart-column',b.hidden?'金额已隐藏':'等待第一笔'+group)}</section></div>`
}
const navs=[['首页','house'],['资产','wallet'],['账单','book-text'],['统计','chart-column']]
function render(){
 const nav=navs.map(([n,i])=>btn('go',n,i,n,page===n?'active':''))
 const add=btn('new','<span>记一笔</span>','plus','','primary','记一笔')
 const d=new Date()
 root.innerHTML=`<header><div class="wrap">${btn('go','<img src="./icon.png" alt="">小金库','','首页','brand')}<nav>${nav.join('')}</nav><div class="tools">${btn('settings','','settings','','round','设置')}${add}</div></div></header><main class="wrap">${blocked?'<p class="warn">本机存储不可用，已暂停写入。请勿清除网站数据。</p>':''}<div class="title"><div><h1>${page==='首页'?'财务概览':page==='资产'?'我的资产':page==='账单'?'收支账单':'收支统计'}</h1><small>${d.getFullYear()}年${d.getMonth()+1}月${d.getDate()}日　星期${'日一二三四五六'[d.getDay()]}</small></div>${btn('offline','<span data-offline>'+offlineState+'</span>','shield-check','','safe')}</div>${({'首页':home,'资产':assets,'账单':bills,'统计':report})[page]()}</main><nav class="mobile">${nav.slice(0,2).join('')+add+nav.slice(2).join('')}</nav>`
}

let draft,batch=[],stamp,hashes,notice='',rates={},busy=false,categoryKind
try{rates=JSON.parse(localStorage.getItem('vault:rates')||'{}')}catch{}
const field=(label,id,val='',type='text',extra='')=>`<label>${label}<input id="${id}" type="${type}" value="${esc(val)}" ${extra}></label>`
const hint=s=>`<p class="hint">${s}</p>`
function foreign(code){return code!=='CNY'?(rates[code]||{rate:'',rateDate:''}):{rate:'1',rateDate:''}}
function newItem(a={},name=''){return {name,value:a.value||'',code:a.code||'CNY',...foreign(a.code||'CNY')}}
function currency(x,i,locked=false){
 return `<div class="pair cash"><label>金额<input data-k="value" data-i="${i}" aria-label="金额" inputmode="decimal" placeholder="0.00" value="${esc(x.value)}"></label><label>币种<select data-k="code" data-i="${i}" ${locked?'disabled':''}>${options(C.codes,x.code)}</select></label></div>${x.code!=='CNY'?`<div class="pair fx"><label>1 ${esc(x.code)} 兑换人民币<input data-k="rate" data-i="${i}" inputmode="decimal" placeholder="手填汇率" value="${esc(x.rate)}" ${locked?'disabled':''}></label>${locked?'':btn('rate','取汇率','refresh-cw',i,'soft')}</div><small data-date="${i}">${esc(x.rateDate||'可手填历史汇率，保存后固定')}</small>`:''}
 ${x.choices?.length>1?`<label>识别到的候选金额<select data-k="choice" data-i="${i}"><option value="">切换金额</option>${x.choices.map((o,k)=>`<option value="${k}">${esc(o.label)} · ${o.code}</option>`).join('')}</select></label>`:''}`
}
const financial=x=>C.quote(x.value,x.code,x.rate,x.rateDate)
function stock(){
 pop('更新总存款',hint('一次选齐本次要统计的截图。每张默认取一个余额，已有总额时请勿重复加入明细。截图只在本机识别。')+`<div class="pair">${btn('pick','选择截图','images','','soft')}${btn('addItem','手动添加','plus','','soft')}</div>${notice?hint(esc(notice)):''}<div id="items">${batch.map((x,i)=>`<div class="item"><div class="between"><b>资产 ${i+1}</b>${btn('removeItem','','trash-2',i,'danger','移除资产')}</div>${x.warning?'<small class="warn">'+esc(x.warning)+'</small>':''}<label>银行或账户名称<input data-k="name" data-i="${i}" value="${esc(x.name)}" placeholder="例如 招商银行活期"></label>${currency(x,i)}</div>`).join('')}</div>${batch.length?field('盘点时间','stamp',stamp,'datetime-local')+`<div class="between total">本次合计<strong id="total"></strong></div>`:empty('images','可一次导入多张截图','支持手动修正金额、币种和账户名称')}`,batch.length?'saveStock':'', '保存本次盘点')
 recalc()
}
function recalc(){if(!$('#total'))return;try{$('#total').textContent=money(C.sum(batch,x=>financial(x).cny),true)}catch{$('#total').textContent='待补全金额或汇率'}}
function question(title,description,initial=null){
 return new Promise(resolve=>{
 const box=document.createElement('dialog')
 box.innerHTML='<div class="head"><h2>'+esc(title)+'</h2></div><div class="body"><p style="white-space:pre-line">'+esc(description)+'</p>'+(initial!==null?field('分类名称','categoryInput',initial,'text','maxlength="12"'):'')+'</div><footer class="pair"><button class="soft">取消</button><button class="primary">确定</button></footer>'
 document.body.append(box)
 const finish=v=>{box.close();box.remove();resolve(v)}
 box.oncancel=e=>{e.preventDefault();finish(null)}
 box.querySelector('.soft').onclick=()=>finish(null)
 box.querySelector('.primary').onclick=()=>finish(initial===null?true:box.querySelector('input').value)
 box.showModal()
 })
}
async function saveStock(){
 const items=batch.map(x=>({name:x.name.trim(),...financial(x)}))
 const s=C.snapshot(items,stamp),warn=C.warnings(items,snaps().find(x=>x.time<=stamp))
 C.validate({...b,snapshots:[...b.snapshots,s]})
 const save=()=>{commit(n=>n.snapshots.push(s));close();toast('已保存盘点，共 '+items.length+' 项')}
 if(warn.length){if(!await question('请核对本次盘点',warn.join('\n')+'\n仍保存 '+money(s.total,true)+' 吗？'))return}
 save()
}
function edit(e={}){
 draft={...newItem(),kind:'支出',cat:'',shop:'',note:'',time:C.now(),remember:true,...e}
 if(e.id){draft.value=rawVal(e);draft.shop||='';draft.note||=''}
 draft.manual=!!draft.cat
 form()
}
function original(){return b.entries.find(e=>e.id===draft.original&&e.kind==='支出')}
function form(){
 const d=draft,refund=d.kind==='退款',cats=b.cats[d.kind],source=original()
 const choices=entries().filter(e=>e.kind==='支出'&&e.id!==d.id)
 pop(d.id?'编辑账单':'记一笔',`${d.id?'':`<div class="pair">${btn('billpic','导入截图','scan-line','','soft')}${btn('paste','粘贴文字','clipboard-paste','','soft')}</div>`}${tabs('kind',['支出','收入','转账','退款'],d.kind)}
 ${d.warning?hint(esc(d.warning)):''}
 ${refund?`<label>关联原消费<select id="original"><option value="">请选择原消费</option>${choices.map(e=>`<option value="${esc(e.id)}" ${source===e?'selected':''}>${time(e.time)} ${esc(e.shop||e.cat)} ${e.code} ${amount(e.raw)}</option>`).join('')}</select></label>${hint('退款沿用原消费的币种、汇率和分类。累计不能超过原金额。')}`:d.kind==='转账'?hint('账户间转账不计入收入或支出。'):''}
 ${currency(d,-1,refund)}
 ${field(d.kind==='收入'?'收入来源':'商户或对方','shop',d.shop,'text','maxlength="100" placeholder="选填，可自动匹配分类"')}
 ${cats?`<div class="between"><b>选择分类</b>${btn('addCat','新分类','plus',d.kind,'link')}</div><div class="cats">${cats.map(cat=>btn('cat',esc(cat),ci(cat),cat,d.cat===cat?'chosen':'')).join('')}</div><label class="check"><input id="remember" type="checkbox" ${d.remember?'checked':''}>记住此商户的分类</label>`:''}
 ${field('交易时间','time',d.time,'datetime-local')}${field('备注','note',d.note,'text','maxlength="250" placeholder="选填"')}
 ${d.id?btn('deleteBill','删除账单','trash-2',d.id,'danger full'):''}`,'saveBill',d.id?'保存修改':'保存账单')
}
async function saveBill(){
 const d=draft,x=original(),refund=d.kind==='退款'
 if(refund&&!x)throw Error('请先关联原消费')
 const e={id:d.id||C.id(),kind:d.kind,cat:refund?x.cat:d.kind==='转账'?'转账':d.cat,shop:d.shop.trim(),note:d.note.trim(),time:d.time,hash:d.hash||'',order:d.order||'',original:refund?x.id:'',...financial(d)}
 if(!e.cat||!e.raw)throw Error('请输入正数金额并选择分类')
 if(C.duplicate(b.entries,e)&&!await question('重复提醒','发现相似账单，仍要保存这一笔吗？'))return
 commit(n=>{
 const i=n.entries.findIndex(r=>r.id===e.id)
 if(i<0)n.entries.push(e);else n.entries[i]=e
 if(d.remember&&e.shop&&n.cats[e.kind])n.rules[e.kind+e.shop]=e.cat
 })
 close();toast('已保存'+e.kind+' · '+e.cat)
}
async function parseBill(text){
 if(!text.trim())throw Error('还没有文字，请粘贴账单内容')
 const x=C.analyze(text)
 const hash=await C.sha(text.replace(/\s/g,''))
 edit({...newItem(x.amounts[0]),kind:x.kind,shop:x.shop,cat:C.category(x.shop,x.kind,b),time:x.time,choices:x.amounts,warning:x.warning||'已在本机识别，请核对后保存',hash,order:x.order?await C.sha(x.order):''})
}
async function importPics(files,isAsset){
 if(!files.length||busy)return
 if(testCtrl){toast('示例图正在识别，请稍后再试');return}
 busy=true
 const ctrl=new AbortController()
 pop('本机识别中',hint('图片只在本机处理。下载慢时可关闭窗口，从首页右上角导入识别包。')+'<p id="progress">正在准备…</p>')
 const marker=$('#progress')
 const observer=new MutationObserver(()=>{if(!marker.isConnected)ctrl.abort()})
 observer.observe(sheet,{childList:true})
 let skipped=0,failed=0
 try{
 await scan(files,async(file,i)=>{
 if(!isAsset)return true
 const hash=await C.sha(await file.arrayBuffer())
 if(hashes.has(hash)){skipped++;return false}
 hashes.add(hash);return true
 },async(text,i)=>{
 if(!marker.isConnected)return
 if(!isAsset){if(!text.trim())edit({warning:'未识别到文字，请手动填写'});else await parseBill(text);return}
 const x=C.analyze(text,true),a=x.amounts[0]
 const row={...newItem(a,x.name||'账户 '+(batch.length+1)),choices:x.amounts,warning:x.warning}
 if(x.name&&a&&batch.some(y=>y.name===x.name&&y.code===a.code&&+y.value===+a.value)){skipped++;return}
 batch.push(row);if(!a)failed++
 },s=>marker.textContent=s,ctrl.signal)
 if(isAsset&&marker.isConnected){notice=[skipped?'已跳过 '+skipped+' 张重复截图。':'',failed?failed+' 张需要手填金额。':'','若同名同额属于不同账户，可手动补入。'].join('');stock()}
 }catch(err){if(marker.isConnected){const msg=readerState().basic?'识别启动或图片读取失败。请点首页右上角的「测试截图识别」，或换一张清晰的截图。':'截图识别包未下载完。请点首页右上角继续下载或从文件导入识别包。';if(isAsset){notice=msg;hashes.clear();stock()}else edit({warning:msg})}}
 finally{observer.disconnect();busy=false}
}
async function fetchRate(i,el){
 const x=i<0?draft:batch[i],code=x.code
 el.disabled=true;el.textContent='获取中…'
 try{
 const res=await fetch('https://api.frankfurter.dev/v2/rates?base=CNY&providers=ECB',{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(10000)})
 if(!res.ok)throw Error()
 for(const r of await res.json())if(C.codes.includes(r.quote)&&r.rate>0&&/^\d{4}-\d\d-\d\d$/.test(r.date))rates[r.quote]={rate:(1/r.rate).toFixed(10),rateDate:'ECB · '+r.date}
 try{localStorage.setItem('vault:rates',JSON.stringify(rates))}catch{}
 if(!rates[code])throw Error()
 if(el.isConnected&&x.code===code){Object.assign(x,rates[code]);refresh(i)}
 }catch{if(el.isConnected){el.disabled=false;el.textContent='重试';toast('暂未获取到汇率，请手填或核对缓存值')}}
}
function refresh(i){const pos=$('.body')?.scrollTop||0;i<0?form():stock();$('.body').scrollTop=pos}
function settings(){
 pop('设置',`${line('offline','wifi-off','离线使用','<span data-offline>'+offlineState+'</span>')}${line('help','smartphone','轻点背面记账','配置 iPhone 快捷指令')}${line('goals','target','月预算与储蓄目标')}${line('manage','tags','管理分类')}${line('remind','calendar-clock','每月盘点提醒','导出到系统日历')}${line('backup','file-lock','加密备份','手动下载完整账本')}${line('restore','file-up','恢复备份','从加密文件恢复')}${line('csv','file-down','导出 CSV','明文收支和资产明细')}${line('hide',b.hidden?'eye-off':'eye',b.hidden?'显示金额':'隐藏金额','编辑和导出时仍显示原值')}${hint('账本只存在当前浏览器，不会自动同步。Safari 和主屏幕可能各有一份账本。建议先添加到主屏幕，再固定从该图标打开。清除网站数据、卸载或换机前请手动加密备份。')}${hint('截图仅在本机识别，不保存原图。点「取汇率」只请求公开汇率表，不发送余额或账单。离线功能取决于浏览器缓存，首次访问请联网。')}`)
}
function help(){
 pop('轻点背面记账',`<h3>在 iPhone 上设置一次</h3><ol><li>打开「快捷指令」，点右上角「＋」，命名为“小金库记账”。</li><li>依次添加「截屏」「从图像中提取文本」「拷贝到剪贴板」。让每个操作使用上一步的结果。</li><li>打开「设置」→「辅助功能」→「触控」→「轻点背面」→「轻点两下」，选择“小金库记账”。</li></ol><h3>付款后怎么记</h3><p>在支付成功页轻点背面两下，打开小金库，点「粘贴记账」，粘贴文字，核对后保存。也可以直接导入付款截图。</p>${hint('网页无法在后台监听轻点背面。剪贴板可能通过 Apple 设备同步，记账后可复制其他文字覆盖。银行禁止截屏时请手动填写。')}`,'paste','粘贴记账')
}
function manage(kind='支出'){
 categoryKind=kind
 pop('管理分类',tabs('manage',['支出','收入'],kind)+hint('改名会同步修改历史分类。隐藏后保留历史明细，可重新添加同名分类。')+b.cats[kind].map(k=>`<div class="between"><span class="grow">${esc(k)}</span>${btn('rename','改名','',k,'link')}${btn('dropCat','隐藏','',k,'danger')}</div>`).join(''),'addCat','添加分类')
}
async function catAction(a,v){
 const kind=a==='addCat'&&v?v:categoryKind
 const name=a==='dropCat'?'':(await question('填写'+kind+'分类名称','名称最多 12 个字。',a==='rename'?v:''))?.trim()
 if(a!=='dropCat'&&!name)return
 if(name&&(name.length>12||b.cats[kind].includes(name)))throw Error('请使用 12 字以内且未重复的名称')
 commit(n=>{
 const ls=n.cats[kind]
 if(a==='addCat')ls.push(name)
 else if(a==='dropCat'){if(ls.length===1)throw Error('请保留一个分类');ls.splice(ls.indexOf(v),1)}
 else{ls[ls.indexOf(v)]=name;for(const e of n.entries)if(e.cat===v&&(e.kind===kind||kind==='支出'&&e.kind==='退款'))e.cat=name
 for(const k of Object.keys(n.rules))if(k.startsWith(kind)&&n.rules[k]===v)n.rules[k]=name}
 })
 if(a==='addCat'&&v){draft.cat=name;draft.manual=true;form()}else manage(kind)
}
function download(data,name,type){
 const url=URL.createObjectURL(new Blob([data],{type})),el=document.createElement('a')
 el.href=url;el.download=name;document.body.append(el);el.click();el.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)
}
function csv(){
 const data=[['日期','类型','分类或账户','商户','原币金额','币种','汇率','折合人民币','备注','盘点编号']]
 for(const x of entries())data.push([time(x.time),x.kind,x.cat,x.shop,rawVal(x),x.code,x.rate,(x.cny/100).toFixed(2),x.note,''])
 for(const s of snaps())for(const x of s.items)data.push([time(s.time),'存款',x.name,'',rawVal(x),x.code,x.rate,(x.cny/100).toFixed(2),'',s.id])
 download('\ufeff'+data.map(row=>row.map(x=>'"'+String(x??'').replace(/^[\s]*[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n'),'小金库-'+C.date()+'.csv','text/csv;charset=utf-8');close()
}
function reminder(){
 const day=+$('#day').value
 if(!Number.isInteger(day)||day<1||day>28)throw Error('请选择每月 1 至 28 日')
 const d=new Date();d.setDate(day);d.setHours(20,0,0,0);if(d<new Date())d.setMonth(d.getMonth()+1)
 const ics=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Vault//CN','BEGIN:VEVENT','UID:'+C.id()+'@vault','DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z','DTSTART:'+C.date(d).replaceAll('-','')+'T200000','DURATION:PT15M','RRULE:FREQ=MONTHLY;BYMONTHDAY='+day,'SUMMARY:小金库 · 更新总存款','BEGIN:VALARM','TRIGGER:PT0S','ACTION:DISPLAY','DESCRIPTION:盘点存款','END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n')
 download(ics,'每月盘点.ics','text/calendar');close()
}

let restoreFile
function setPeriod(t){period=t.slice(0,mode==='年'?4:mode==='月'?7:10);render()}
async function action(a,v,el){
 switch(a){
 case 'close':close();break
 case 'confirm':pending();break
 case 'go':page=v;search='';filter='全部';mode='月';setPeriod(C.date());window.scrollTo(0,0);break
 case 'settings':settings();break
 case 'offline':offlineInfo();break
 case 'retryOffline':prepareOffline(true);break
 case 'importReader':$('#readerFile').click();break
 case 'testReader':await checkScan();break
 case 'hide':commit(n=>n.hidden=!n.hidden);close();break
 case 'help':help();break
 case 'stock':batch=[];stamp=C.now();hashes=new Set();notice='';stock();break
 case 'pick':case 'billpic':case 'restore':$('#'+a).click();break
 case 'addItem':batch.push(newItem());stock();$('.body').scrollTop=$('.body').scrollHeight;break
 case 'removeItem':batch.splice(+v,1);hashes.clear();stock();break
 case 'saveStock':await saveStock();break
 case 'rate':await fetchRate(+v,el);break
 case 'detail':{
 const s=snaps().find(x=>x.id===v)
 pop('盘点详情',hint(time(s.time))+'<h2>总存款 '+money(s.total)+'</h2>'+parts(s)+btn('deleteStock','删除本次盘点','trash-2',v,'danger full'));break}
 case 'deleteStock':ask('删除这次盘点？','其他盘点和收支记录将保留。',()=>{commit(n=>n.snapshots=n.snapshots.filter(s=>s.id!==v));close()});break
 case 'new':edit();break
 case 'edit':edit(b.entries.find(e=>e.id===v));break
 case 'kind':if(draft.kind!==v){draft.kind=v;draft.cat=C.category(draft.shop,v,b);draft.manual=false;draft.original='';form()}break
 case 'cat':draft.cat=v;draft.manual=true;sheet.querySelectorAll('[data-a=cat]').forEach(x=>x.classList.toggle('chosen',x===el));break
 case 'saveBill':await saveBill();break
 case 'deleteBill':ask('删除这笔账单？','删除后将重新计算本期统计。',()=>{commit(n=>n.entries=n.entries.filter(e=>e.id!==v));close()});break
 case 'paste':pop('粘贴记账',hint('长按下方输入框，粘贴支付或收款文字。仅在本机解析。')+'<textarea id="text" placeholder="例如：支付成功&#10;实付 ¥28.00&#10;商户名称 星巴克咖啡" rows="7"></textarea>'+btn('help','如何设置轻点背面？','circle-help','','link'),'parse','识别并核对');break
 case 'parse':await parseBill($('#text').value);break
 case 'mode':mode=v;setPeriod((C.date().startsWith(period)?C.date():period+(period.length===4?'-01-01':period.length===7?'-01':'')));break
 case 'today':setPeriod(C.date());break
 case 'move':{
 const d=new Date(period+(mode==='年'?'-01-01':mode==='月'?'-01':'')+'T12:00')
 if(mode==='年')d.setFullYear(d.getFullYear()+Number(v));else if(mode==='月')d.setMonth(d.getMonth()+Number(v));else d.setDate(d.getDate()+Number(v))
 if(d.getFullYear()>999&&d.getFullYear()<10000)setPeriod(C.date(d));break}
 case 'bin':page='账单';mode=mode==='年'?'月':'日';filter='全部';search='';setPeriod(period+'-'+v.padStart(2,'0'));break
 case 'group':group=v;render();break
 case 'drill':{const ls=periodList().filter(e=>e.cat===v&&(group==='收入'?e.kind==='收入':['支出','退款'].includes(e.kind)))
 pop(v+' · '+group,hint(period+'　共 '+ls.length+' 笔')+rows(ls));break}
 case 'goals':pop('月预算与储蓄目标',field('每月支出预算（元）','budget',b.budget?String(b.budget/100):'','text','inputmode="decimal"')+field('目标总存款（元）','goal',b.goal?String(b.goal/100):'','text','inputmode="decimal"')+field('目标日期（可选）','goalDate',b.goalDate,'date')+hint('金额留空可关闭对应目标。'),'saveGoals');break
 case 'saveGoals':commit(n=>{n.budget=C.cents($('#budget').value||0);n.goal=C.cents($('#goal').value||0);n.goalDate=$('#goalDate').value});close();toast('目标已保存');break
 case 'manage':manage(v||'支出');break
 case 'addCat':case 'rename':case 'dropCat':await catAction(a,v);break
 case 'remind':pop('每月盘点提醒',field('每月几号（1 至 28 日）','day','1','number','min="1" max="28"')+hint('下载后请将日历文件导入系统日历，每月指定日期 20:00 提醒。'),'calendar','下载日历文件');break
 case 'calendar':reminder();break
 case 'csv':ask('导出明文 CSV？','文件含完整收支和存款明细，请妥善保管。恢复账本请使用加密备份。',csv,'导出 CSV');break
 case 'backup':pop('加密备份',hint('设置至少 8 位密码。密码无法找回，下载后请在「文件」中确认备份已保存。')+field('备份密码','pw','','password','autocomplete="new-password"')+field('再次输入','pw2','','password','autocomplete="new-password"'),'seal','下载加密备份');break
 case 'seal':{
 const p=$('#pw').value;if(p!==$('#pw2').value)throw Error('两次密码不一致')
 const bytes=await C.seal(b,p);download(bytes,'小金库-'+C.date()+'.jkw','application/octet-stream');close();break}
 case 'unseal':{
 const book=await C.unseal(new Uint8Array(await restoreFile.arrayBuffer()),$('#pw').value)
 ask('确认覆盖当前账本？','备份含 '+book.entries.length+' 笔账单、'+book.snapshots.length+' 次盘点。恢复后将替换当前账本，建议先备份。',()=>{commit(n=>{for(const k of Object.keys(C.blank()))n[k]=book[k]});close();toast('已恢复账本')},'覆盖并恢复');break}
 }
}
document.addEventListener('click',e=>{const el=e.target.closest('[data-a]');if(el)action(el.dataset.a,el.dataset.v,el).catch(err=>toast(err.message))})
document.addEventListener('input',({target:t})=>{
 if(t.id==='search'){search=t.value;$('#results').innerHTML=billList()}
 if(t.id==='stamp')stamp=t.value
 if(['time','shop','note','remember'].includes(t.id)){
 draft[t.id]=t.id==='remember'?t.checked:t.value
 if(t.id==='shop'&&!draft.manual){draft.cat=C.category(draft.shop.trim(),draft.kind,b);sheet.querySelectorAll('[data-a=cat]').forEach(x=>x.classList.toggle('chosen',x.dataset.v===draft.cat))}
 }
 const i=+t.dataset.i,x=i<0?draft:batch[i],k=t.dataset.k
 if(k==='value'||k==='name'||k==='rate'){x[k]=t.value;if(k==='rate'){x.rateDate='手填';$('[data-date="'+i+'"]').textContent='手填'}recalc()}
})
document.addEventListener('change',({target:t})=>{
 if(t.type==='file'){
 const files=[...t.files];t.value=''
 if(!files.length)return
 if(t.id==='readerFile'){fileImport(files[0]);return}
 if(t.id==='restore'){restoreFile=files[0];pop('恢复加密备份',hint(esc(restoreFile.name))+field('备份密码','pw','','password','autocomplete="off"'),'unseal','解密并检查')}
 else importPics(files,t.id==='pick')
 }
 if(t.id==='period'&&/^\d{4}-\d{2}(-\d{2})?$/.test(t.value))setPeriod(t.value)
 if(t.id==='filter'){filter=t.value;$('#results').innerHTML=billList()}
 if(t.id==='original'){draft.original=t.value;const s=original();if(s){Object.assign(draft,{code:s.code,rate:s.rate,rateDate:s.rateDate,shop:s.shop});if(!draft.value)draft.value=rawVal(s)}form()}
 const k=t.dataset.k,i=+t.dataset.i,x=i<0?draft:batch[i]
 if(k==='code'||k==='choice'&&t.value!==''){
 if(k==='choice'){const a=x.choices[+t.value];x.value=a.value;x.code=a.code}else x.code=t.value
 Object.assign(x,foreign(x.code));refresh(i)
 }
})
window.addEventListener('storage',e=>{if(e.key===key||!e.key){if(sheet.open)toast('另一窗口已更新账本，请刷新后再操作');else location.reload()}})
let offlineState='检查离线文件…',shellState='检查中',ocr=readerState(),shellSeq=0,readerTest='',testCtrl
const updateText=(selector,label)=>{for(const el of document.querySelectorAll(selector))el.textContent=label}
function showOffline(){
 const shellOK=shellState==='可离线使用'
 offlineState=ocr.inMemory?'识别仅本次可用':ocr.importing?'正在导入识别包':ocr.all&&shellOK?'离线已就绪':ocr.basic?'截图识别可用':ocr.loading?'识别下载 '+ocr.percent+'%':ocr.notice?'识别下载暂停':'检查离线文件…'
 updateText('[data-offline]',offlineState)
 updateText('[data-shell]',shellState)
 updateText('[data-cn]',ocr.basic?(ocr.inMemory?'仅本次可用':'已就绪'):ocr.loading?'准备中':'待下载')
 updateText('[data-en]',ocr.all?(ocr.inMemory?'仅本次可用':'已就绪'):ocr.loading?'准备中':'待下载')
 updateText('[data-transfer]',ocr.importing?'校验并保存中…':(ocr.bytes/1e6).toFixed(2)+' / '+(ocr.total/1e6).toFixed(2)+' MB · '+ocr.percent+'%')
 const meter=$('#readerMeter');if(meter)meter.value=ocr.percent
 updateText('[data-reader-note]',ocr.inMemory?'手机未能保存识别文件。请检查可用空间，避免使用无痕浏览。本次打开仍可识别。':ocr.notice?ocr.notice+' 已保留下载进度，可继续下载或直接导入识别包。':ocr.all?'识别文件已校验。可用示例图测试，测试不会写入账本。':ocr.basic?'中文和金额已能识别。英文增强下载期间也可使用。':'先下载中文和金额识别，再补充英文。请保持页面在前台。')
 updateText('[data-test]',readerTest)
 const test=$('[data-a="testReader"]');if(test)test.disabled=!ocr.basic||!!testCtrl||busy
 const more=$('[data-a="retryOffline"]');if(more)more.textContent=ocr.all?'重新检查离线状态':ocr.loading?'重新连接':'继续下载'
}
function prepareShell(force=false){
 const sw=navigator.serviceWorker,id=++shellSeq
 if(!sw||!window.isSecureContext){shellState='请使用 Safari 正常窗口';showOffline();return}
 shellState='检查中';showOffline()
 let done=false
 function finish(text){
  if(done||id!==shellSeq)return
  done=true;clearTimeout(timer);shellState=text;showOffline()
 }
 const timer=setTimeout(()=>finish('未完成，点下方重新检查'),45000)
 async function setup(){
  const scope=new URL('./',location.href).href
  let reg=await sw.getRegistration(scope)
  if(!reg||reg.scope!==scope||(!reg.active&&!reg.installing))reg=await sw.register('./sw.js',{updateViaCache:'none'})
  if(force||reg.active&&!reg.installing)reg.update().catch(()=>{})
  if(!sw.controller)await sw.ready
  if(!sw.controller||done||id!==shellSeq)return
  const ch=new MessageChannel()
  ch.port1.onmessage=e=>{ch.port1.close();finish(e.data?.ok?'可离线使用':'请关闭后重新打开')}
  sw.controller.postMessage('vault-status',[ch.port2])
 }
 setup().catch(()=>finish('未完成，请联网重试'))
}
function prepareOffline(force=false){
 prepareShell(force)
 prepareReader(force)
}
function offlineInfo(){
 pop('离线与截图识别','<div class="offlineRows"><div class="between">账本页面<b data-shell></b></div><div class="between">中文及金额识别<b data-cn></b></div><div class="between">英文增强<b data-en></b></div></div><div><div class="between"><b>识别包</b><small data-transfer></small></div><progress id="readerMeter" max="100"></progress></div><p class="hint" data-reader-note></p>'+btn('testReader','测试截图识别','scan-text','','soft full')+'<small data-test role="status"></small>'+btn('importReader','从文件导入识别包','file-up','','soft full')+'<small>下载困难时，可将 Mac 上的「小金库截图识别包.vocr」隔空投送并存到「文件」，再从这里导入。识别包不含账本。请固定从同一个主屏幕图标打开。</small>','retryOffline','继续下载')
 showOffline()
}
async function fileImport(file){
 try{
  await importReader(file)
  readerTest=readerState().inMemory?'识别包本次可用，未写入本机。':'已导入。可以断网测试识别。'
 }catch(e){readerTest=e.message}
 showOffline()
}
async function checkScan(){
 if(testCtrl||busy)return
 testCtrl=new AbortController()
 readerTest='正在生成测试图…';showOffline()
 try{
  const ok=await testReader(s=>{readerTest=s;showOffline()},testCtrl.signal)
  readerTest=ok?'测试通过，已识别示例金额 ¥12,345.67。':'未能读出示例金额，请重试。'
 }catch{readerTest='识别未能启动，请关闭其他网页并重试。'}
 finally{testCtrl=null;showOffline()}
}
if('serviceWorker' in navigator)navigator.serviceWorker.addEventListener('controllerchange',()=>prepareShell())
window.addEventListener('online',()=>{if(!ocr.all||shellState!=='可离线使用')prepareOffline()})
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!ocr.all&&!ocr.loading&&navigator.onLine)prepareReader()})
onReader(s=>{ocr=s;showOffline()})
render()
prepareOffline()
