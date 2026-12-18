// Only the official STARPORT login may authorize the dedicated ledger.
export async function openLedger(panel,credential){
 const host=document.createElement('div')
 panel.replaceChildren(host)
 const root=host.attachShadow({mode:'open'})
 root.innerHTML=`<style>
 :host{display:block;color:#eefaf8;font:15px/1.45 system-ui}
 *{box-sizing:border-box;min-width:0}
 nav,footer,.line{display:flex;gap:6px;align-items:center}
 button,select,input{font:inherit;color:inherit;border:1px solid #dcfff52e;border-radius:11px;min-height:42px;background:#142629;padding:8px}
 button{cursor:pointer}button:hover{border-color:#47e5bf}
 button:disabled{opacity:.55}
 button[aria-pressed=true],button.primary{background:#48e8c0;color:#092221;font-weight:bold}
 nav button,footer button,.line>*{flex:1}
 form>label,.pair{display:grid;grid-template-columns:5em 1fr;gap:6px;align-items:center;padding:7px 0;border-bottom:1px solid #ffffff16}
 .pair div{display:flex;gap:10px;flex-wrap:wrap}.pair label{display:flex;align-items:center}
 input{color-scheme:dark;font-size:16px}input[type=radio]{accent-color:#48e8c0;margin:0 4px 0 0;min-height:32px}
 .primary{width:100%;margin-top:12px}
 p{font-size:13px;color:#b4ded6;overflow-wrap:anywhere}
 strong{display:block;color:#48e8c0;font-size:21px;margin:14px 0}
 summary{cursor:pointer;padding:12px 0;border-bottom:1px solid #ffffff26}
 summary b{float:right}article{padding:7px;overflow-wrap:anywhere;background:#0002}
 .feed{max-height:48dvh;overflow-y:auto;scrollbar-width:thin;overscroll-behavior:contain;margin-top:8px}
 article{display:grid;grid-template-columns:1fr auto 42px;align-items:center;gap:6px;border-bottom:1px solid #ffffff18;padding:9px 0}
 article small{display:block;color:#a6c4bf;margin-top:3px}
 article b{font-variant-numeric:tabular-nums;max-width:38vw;text-align:right}
 article>button{display:grid;place-items:center;background:transparent}
 article .line{grid-column:1/-1}
 article .line button:last-child{color:#ffaca8}
 .line[hidden]{display:none}
 footer{margin-top:14px}
 @media(max-width:768px){footer{display:none}}
 [hidden]{display:none!important}
 form{max-width:580px;margin:12px auto}
 .period{display:flex;align-items:center;gap:8px;margin:16px 0;flex-wrap:wrap}
 .period strong{margin:0 0 0 auto;font-size:clamp(16px,2vw,22px)}
 .period button{display:flex;align-items:center;gap:10px;font-variant-numeric:tabular-nums}
 svg{width:20px;height:20px;fill:none;stroke:#67eacd;stroke-width:1.7;stroke-linecap:round}
 .calendar{background:#101a1c;border:1px solid #d5fffc22;padding:10px;margin-bottom:12px;border-radius:14px}
 .dates{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;margin-top:8px}
 .calendar .line{text-align:center}
 .split{display:grid;grid-template-columns:minmax(0, .9fr) minmax(0,1.1fr);gap:24px;align-items:start}
 .chart{padding:16px;border:1px solid #ffffff1f;background:#09131555;border-radius:18px}
 .ring{display:grid;place-items:center;width:min(100%,232px);aspect-ratio:1;margin:auto;border-radius:50%}
 .center{display:grid;place-content:center;background:#162124;border-radius:50%;width:74%;height:74%;text-align:center;color:#bcd5d1}
 .center b{color:#64edcb;font-size:clamp(14px,1.7vw,20px);overflow-wrap:anywhere}
 .legend{max-height:19dvh;overflow:auto;margin-top:10px}
 .legend div{display:flex;align-items:center;gap:7px;padding:5px 0;overflow-wrap:anywhere}
 .legend i{width:9px;height:9px;border-radius:50%;flex:none}
 .legend b{margin-left:auto}
 .chart p{margin:10px 0 0}
 .rows{max-height:56dvh;overflow:auto;scrollbar-width:thin}
 .rows h4{color:#72eacb;margin:14px 0 6px}
 .rows h4:first-child{margin-top:0}
 .period .chart-toggle{display:none}
 @media(min-width:769px){
  p[role=status]:empty{display:none}
  .period{margin:10px 0}
  .ring{width:min(100%,26dvh,232px)}
  .legend{max-height:min(16dvh,148px)}
  .rows{max-height:min(55dvh,520px)}
  .feed{max-height:min(46dvh,456px)}
  .chart{padding:10px}
  form>label,.pair{padding:4px 0}
  .calendar:not([hidden])+.split{max-height:32dvh;overflow:auto}
 }
 @media(max-width:768px){
  .split{display:block}
  .period .chart-toggle{display:flex}
  .chart{display:none;margin-bottom:12px}
  .chart.visible{display:block}
  .chart-toggle[aria-expanded=true]{background:#26524a}
  .period strong{font-size:16px}
  .period button{padding:7px}
  .dates{grid-template-columns:repeat(3,1fr)}
 }
 :host-context(.sp-light){color:#193e3a;color-scheme:light}
 :host-context(.sp-light) :is(button,select,input,.calendar,.chart,.center,.bar,form,article){color-scheme:light;background:#eff7f6;border-color:#193e3a33;color:#193e3a}
 :host-context(.sp-light) :is(button[aria-pressed=true],button.primary,button:hover){background:#006c5c;color:white}
 :host-context(.sp-light) :is(p,small,strong,em,.center b,.rows h4){color:#076459}
 :host-context(.sp-light) svg{stroke:currentColor}
 :host-context(.sp-light) :is(.danger,article .line button:last-child){color:#9a2727;background:#ffebea}
 .expenses{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.08fr);gap:clamp(12px,2vw,32px);max-width:1260px;margin:12px auto;align-items:start}
 .expenses>form{margin:0;width:100%;max-width:none}
 .fixed{border:1px solid #a2ddd936;background:linear-gradient(145deg,#91ffeb0e,#071b1b21);border-radius:18px;padding:16px;box-shadow:inset 0 1px #ffffff12}
 .fixed header,.fixed .item,.fixed .actions{display:flex;align-items:center;gap:10px;justify-content:space-between}
 .fixed header{margin-bottom:10px;flex-wrap:wrap}
 .fixed h3,.fixed strong,.fixed form{margin:0}
 .fixed strong{font-size:19px;font-variant-numeric:tabular-nums}
 .fixed small{display:block;opacity:.8;font-size:12px;overflow-wrap:anywhere}
 .fixed button{min-height:32px;padding:5px 10px;font-size:13px}
 .fixed .list{max-height:650px;overflow:auto;scrollbar-width:thin}
 .fixed .item{border-top:1px solid #88aca538;padding:11px 0;gap:8px}
 .fixed .item div{flex:1;overflow-wrap:anywhere}
 .fixed .item b{font-weight:600;font-size:14px}
 .fixed .item span{font-size:14px;font-variant-numeric:tabular-nums;white-space:nowrap}
 .fixed .item button{background:transparent;border-color:transparent;padding:4px;font-size:20px}
 .fixed .item button:hover{border-color:#48e8c0}
 .fixed .actions{margin-top:12px;justify-content:flex-end}
 .fixed .danger{margin-right:auto;color:#ff9b94}
 .fixed .primary{width:auto;margin:0;padding-inline:20px}
 .fixed input,.fixed select{width:100%;min-height:36px;font-size:14px}
 @media(max-width:768px){.expenses{display:block;margin:0}.fixed{display:none}.expenses>form{margin:12px auto;max-width:580px}}
 @media(min-width:769px) and (max-width:1000px){.expenses{grid-template-columns:1fr 1fr;gap:10px}.fixed{padding:10px}.expenses form>label,.expenses .pair{grid-template-columns:4.4em 1fr;font-size:13px}}
 .expenses{row-gap:16px;grid-template-rows:auto 1fr}
 .fixed{grid-column:2;grid-row:1/3}
 .fixed .item{display:grid;grid-template-columns:1fr auto auto;gap:5px 10px}
 .share{grid-column:1/-1;display:flex;align-items:center;gap:10px}
 .share i{flex:1;height:12px;border-radius:20px;background:#849eab30;box-shadow:inset 0 1px 3px #0002}
 .share i::before{content:"";display:block;height:100%;width:var(--percent);border-radius:inherit;background:linear-gradient(95deg,var(--from),var(--to));box-shadow:inset 0 2px 2px #ffffff38}
 .share output{font-size:12px;font-weight:650;color:var(--to);min-width:48px;text-align:right;font-variant-numeric:tabular-nums}
 .utility{border:1px solid #a2ddd936;background:linear-gradient(145deg,#91ffeb0e,#071b1b21);border-radius:18px;padding:16px;--power:#47e5bf;--gas:#ffb663}
 .utility header,.keys{display:flex;align-items:center;gap:14px;flex-wrap:wrap}
 .utility h3{margin:0 auto 0 0}
 .utility select{min-height:32px;font-size:13px;padding:4px 8px}
 .keys,.utility small{font-size:12px}
 .keys span::before{content:"";display:inline-block;width:9px;height:9px;border-radius:3px;margin-right:5px;background:var(--power)}
 .keys span+span::before{background:var(--gas)}
 .plot{position:relative;display:flex;margin:18px 0 28px 52px;height:154px;font-size:11px;font-variant-numeric:tabular-nums}
 .tick{position:absolute;width:100%;border-top:1px dashed #869f9e44;pointer-events:none}
 .tick span{position:absolute;right:calc(100% + 6px);transform:translateY(-50%);opacity:.8}
 .tick.zero{border-top:1px solid #869f9e99}
 .pair-bars{flex:1;position:relative;outline-offset:2px;border-radius:6px}
 .pair-bars:is(:hover,:focus-visible){background:#8facb529}
 .pair-bars i{position:absolute;left:12%;width:35%;border-radius:5px 5px 1px 1px;background:linear-gradient(var(--power),#14998e)}
 .pair-bars i+i{left:53%;background:linear-gradient(var(--gas),#ed763b)}
 .pair-bars i.recorded-zero{height:2px!important}
 .pair-bars i.negative{transform:rotate(180deg)}
 .pair-bars label{position:absolute;top:calc(100% + 4px);width:100%;text-align:center;white-space:nowrap;font-size:10px}
 .utility small{display:block;opacity:.8;overflow-wrap:anywhere}
 .bill-tip{position:absolute;z-index:3;pointer-events:none;top:4px;max-width:112%;padding:10px;border:1px solid #97e9d954;border-radius:12px;background:#102428f5;color:#eefaf8;box-shadow:0 8px 24px #0004;font-size:12px;white-space:pre-line;line-height:1.8}
 :host-context(.sp-light) .share output{color:#19554e}
 :host-context(.sp-light) .utility{--power:#0d937d;--gas:#da7421}
 @media(max-width:768px){.utility{display:none}}
 </style><nav></nav><p role="status"></p><main></main><footer></footer>`
 const get=s=>root.querySelector(s)
 const message=get('p'),main=get('main')
 const won=n=>n.toLocaleString('ko-KR')+'원'
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format()
 let state,view=0,month=today.slice(0,7),year=today.slice(0,4),busy=false
 const node=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el}
 function button(label,handler){
  const el=node('button',label)
  el.type='button'
  el.onclick=handler
  return el
 }
 async function request(action,fields={}){
  const token=credential()
  if(!token)throw Error('연결 설정에서 공식 동기화 서버에 먼저 로그인해 주세요.')
  const response=await fetch('https://starport-finance.borntobecoolness.workers.dev/',{
   method:'POST',redirect:'error',cache:'no-store',
   headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
   body:JSON.stringify({action,revision:state?.revision,...fields})
  })
  if(!response.ok)throw Error(({
   403:'동기화 인증을 다시 확인해 주세요.',
   409:'다른 기기에서 변경됐습니다. 다시 열어 내역을 확인해 주세요.',
   413:'저장 용량 제한을 초과했습니다.',
   422:'입력 항목이나 백업 파일의 무결성을 확인해 주세요.'
  })[response.status]||'금융 서버에 연결할 수 없습니다.')
  const next=await response.json()
  if(credential()!==token)throw Error('인증이 바뀌었습니다. 다시 열어 주세요.')
  return next
 }
 async function run(task){
  if(busy)return
  busy=true
  host.inert=true
  message.textContent='원장 확인 중…'
  try{
   const result=await task()
   message.textContent=result||''
  }catch(e){
   message.textContent=e instanceof TypeError?'연결을 확인하고 다시 열어 저장 여부를 확인해 주세요.':e.message
  }finally{busy=false;host.inert=false}
 }
 let grouped=false,byMonth=false,scroll=0
 let chartOpen=false
 function icon(paths){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 24 24')
  svg.setAttribute('aria-hidden','true')
  svg.innerHTML=paths
  return svg
 }
 function periodPicker(toolbar){
  const monthly=view===1
  const value=monthly?month:year
  let cursor=Number(value.slice(0,4))
  const calendar=node('div','')
  calendar.className='calendar'
  calendar.hidden=true
  const trigger=button(value,()=>{
   calendar.hidden=!calendar.hidden
   trigger.setAttribute('aria-expanded',String(!calendar.hidden))
   if(!calendar.hidden)paint()
  })
  trigger.setAttribute('aria-expanded','false')
  trigger.append(icon('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v5m10-5v5M3 11h18M8 16h2"/>'))
  toolbar.append(trigger)
  function paint(){
   const step=monthly?1:12
   const start=monthly?cursor:Math.floor(cursor/12)*12
   const arrows=node('div','')
   arrows.className='line'
   for(const direction of [-1,1]){
    const move=button(direction<0?'‹':'›',()=>{cursor+=direction*step;paint()})
    move.setAttribute('aria-label',direction<0?'이전 연도':'다음 연도')
    move.disabled=cursor+direction*step<1||cursor+direction*step>9999
    if(direction>0)arrows.append(node('b',monthly?cursor+'년':start+'–'+(start+11)))
    arrows.append(move)
   }
   const dates=node('div','')
   dates.className='dates'
   for(let i=0;i<12;i++){
    const y=String(monthly?cursor:start+i).padStart(4,'0')
    const next=monthly?y+'-'+String(i+1).padStart(2,'0'):y
    const item=button(monthly?(i+1)+'월':y,()=>{
     if(monthly)month=next
     else year=next
     scroll=0
     render()
    })
    item.disabled=Number(y)<1||Number(y)>9999
    item.setAttribute('aria-pressed',String(next===value))
    dates.append(item)
   }
   calendar.replaceChildren(arrows,dates)
  }
  return calendar
 }
 const monthLabel=x=>Number(x.date.slice(5,7))+'월'
 function distribution(rows,toolbar,monthlyBreakdown){
  const sums=new Map()
  let gross=0
  for(const x of rows)if(x.amount>0){
   const key=monthlyBreakdown?monthLabel(x):x.category
   sums.set(key,(sums.get(key)||0)+x.amount)
   gross+=x.amount
  }
  const chart=node('div','')
  chart.className='chart'
  chart.id='distribution'
  const ring=node('div','')
  ring.className='ring'
  const center=node('div','지출 비중')
  center.className='center'
  center.append(node('b',won(gross)))
  ring.append(center)
  const legend=node('div','')
  legend.className='legend'
  const colors=['#46e6bc','#76baff','#fed27f','#eb9bbc','#7ce2e6','#acb8fa','#c3e986']
  const stops=[]
  let running=0
  for(const [name,amount] of [...sums].sort((a,b)=>monthlyBreakdown?parseInt(a[0])-parseInt(b[0]):b[1]-a[1])){
   const i=stops.length
   const color=colors[i]||'hsl('+Math.round(i*137.508%360)+' 60% 68%)'
   const start=running/gross*100
   running+=amount
   stops.push(color+' '+start+'% '+running/gross*100+'%')
   const line=node('div',''),dot=node('i','')
   dot.style.background=color
   line.append(dot,node('span',name),node('b',(amount/gross*100).toFixed(1)+'%'))
   legend.append(line)
  }
  ring.style.background=gross?'conic-gradient('+stops.join(',')+')':'#344347'
  chart.append(ring,legend)
  if(rows.some(x=>x.amount<0))chart.append(node('p','비중은 양수 지출 기준이며 총 지출에는 음수도 포함됩니다.'))
  const toggle=button('',()=>{
   chartOpen=!chartOpen
   update()
  })
  function update(){
   chart.classList.toggle('visible',chartOpen)
   toggle.setAttribute('aria-expanded',String(chartOpen))
   toggle.setAttribute('aria-label',chartOpen?'지출 그래프 닫기':'지출 그래프 열기')
  }
  toggle.className='chart-toggle'
  toggle.setAttribute('aria-controls',chart.id)
  toggle.append(icon('<path d="M10 3a9 9 0 1 0 11 11h-5a4 4 0 1 1-6-6zM14 3a9 9 0 0 1 7 7h-5a4 4 0 0 0-2-2z"/>'))
  toolbar.append(toggle)
  update()
  return chart
 }
 function transaction(x,index){
  const row=node('article','')
  const label=node('div',x.description||x.category)
  label.append(node('small',x.date.slice(5).replace('-','.')+' · '+x.category))
  const actions=node('div','')
  actions.className='line'
  actions.hidden=true
  const more=button('',()=>{
   const opening=actions.hidden
   for(const other of main.querySelectorAll('article button[aria-expanded=true]')){
    other.nextElementSibling.hidden=true
    other.setAttribute('aria-expanded','false')
   }
   actions.hidden=!opening
   more.setAttribute('aria-expanded',String(opening))
   if(opening)actions.scrollIntoView({block:'nearest'})
  })
  more.append(icon('<g fill="currentColor" stroke="none"><circle cx="12" cy="4" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="20" r="2"/></g>'))
  more.setAttribute('aria-label',x.date+' '+x.category+' 내역 메뉴')
  more.setAttribute('aria-expanded','false')
  const edit=button('수정',()=>{
   scroll=get('.feed')?.scrollTop||0
   render(index)
   main.scrollIntoView({block:'nearest'})
  })
  const remove=button('삭제',()=>{
   if(!confirm(x.date+' · '+x.category+' · '+won(x.amount)+'\n'+x.description+'\n이 지출 한 건을 삭제할까요?'))return
   scroll=get('.feed')?.scrollTop||0
   run(async()=>{
    state=await request('delete',{index})
    render()
    return '한 건을 삭제했습니다.'
   })
  })
  actions.append(edit,remove)
  row.append(label,node('b',won(x.amount)),more,actions)
  return row
 }
 let billYear=today.slice(0,4)
 function utilityCard(entries){
  const card=node('section',''),head=node('header',''),picker=node('select','')
  card.className='utility'
  picker.setAttribute('aria-label','공과금 연도')
  const years=new Set([billYear,today.slice(0,4),...entries.map(x=>x.date.slice(0,4))])
  for(const y of [...years].sort().reverse())picker.add(new Option(y+'년',y))
  picker.value=billYear
  head.append(node('h3','공과금 비교'),picker)
  const names=['전기사용료','도시가스'],keys=node('div',''),plot=node('div',''),note=node('small','')
  keys.className='keys'
  keys.append(...names.map(name=>node('span',name)))
  plot.className='plot'
  card.append(head,keys,plot,note)
  // Leave ambiguous bills unassigned. A missing month differs from a recorded zero.
  const totals=new Map(),unknown=new Map()
  for(const x of entries){
   const cat=x.category.replace(/\s/g,''),desc=x.description.replace(/\s/g,'')
   const text=cat+' '+desc
   const power=/전기(?:사용료|요금|료|세)|한국전력|한전/.test(text)||cat==='전기'||(cat==='공과금'&&desc==='전기')
   const gas=/도시가스|가스(?:비|요금|료)/.test(text)||cat==='가스'||(cat==='공과금'&&desc==='가스')
   const y=x.date.slice(0,4)
   if(power===gas){
    if(power||cat==='공과금')unknown.set(y,(unknown.get(y)||0)+1)
    continue
   }
   const key=x.date.slice(0,7),values=totals.get(key)||[null,null],type=power?0:1
   values[type]=(values[type]??0)+x.amount
   totals.set(key,values)
  }
  function draw(){
   billYear=picker.value
   plot.replaceChildren()
   const months=Array.from({length:12},(_,i)=>totals.get(billYear+'-'+String(i+1).padStart(2,'0'))||[null,null])
   const amounts=months.flat().filter(x=>x!==null)
   const max=Math.max(0,...amounts),min=Math.min(0,...amounts)
   const raw=Math.max(1,(max-min)/4),unit=10**Math.floor(Math.log10(raw))
   const step=Math.ceil(unit*[1,2,2.5,5,10].find(v=>unit*v>=raw))
   const low=Math.floor(min/step)*step,high=Math.ceil(max/step)*step||(!low?step*4:0)
   const scale=n=>100*n/(high-low)+'%'
   for(let n=low;n<=high;n+=step){
    const tick=node('div','')
    tick.className='tick'+(n===0?' zero':'')
    tick.style.bottom=scale(n-low)
    tick.append(node('span',Math.abs(n)>=10000?n/10000+'만':n.toLocaleString('ko-KR')))
    plot.append(tick)
   }
   const tip=node('div','')
   tip.className='bill-tip'
   tip.hidden=true
   months.forEach((pair,i)=>{
    const group=node('div','')
    group.className='pair-bars'
    group.tabIndex=0
    const prev=i?months[i-1]:totals.get((Number(billYear)-1)+'-12')
    const lines=[billYear+'년 '+(i+1)+'월']
    pair.forEach((value,k)=>{
     const bar=node('i','')
     group.append(bar)
     if(value===null){lines.push(names[k]+'  미입력');return}
     bar.style.height=scale(Math.abs(value))
     bar.style.bottom=scale(Math.min(value,0)-low)
     if(value===0)bar.className='recorded-zero'
     if(value<0)bar.className='negative'
     const diff=value-(prev?.[k]??0)
     const change=prev?.[k]==null?'전월 자료 없음':diff===0?'전월 동일':'전월 '+(diff>0?'+':'')+won(diff)
     lines.push(names[k]+'  '+won(value)+' ('+change+')')
    })
    group.append(node('label',(i+1)+'월'))
    group.setAttribute('aria-label',lines.join(', '))
    group.onmouseenter=group.onfocus=()=>{
     tip.textContent=lines.join('\n')
     tip.hidden=false
     tip.style.left=(i<6?'auto':'0')
     tip.style.right=(i<6?'0':'auto')
    }
    group.onmouseleave=group.onblur=()=>{tip.hidden=true}
    group.onkeydown=e=>{if(e.key==='Escape')tip.hidden=true}
    plot.append(group)
   })
   plot.append(tip)
   const missing=unknown.get(billYear)
   note.textContent=(amounts.length?'월별 합계(원) · 막대에 마우스를 올리면 전월 대비 표시':'내역이 없습니다. 지출 내용에 전기요금 또는 도시가스를 적어 주세요.')+(missing?' · 구분 불가 '+missing+'건 제외':'')
  }
  picker.onchange=draw
  draw()
  return card
 }
 function fixedCard(card){
  let current
  async function load(){
   card.replaceChildren(node('small','고정비 불러오는 중…'))
   try{
    current=await request('fixedRead')
    list()
   }catch{
    card.replaceChildren(node('p','고정비를 불러오지 못했습니다.'),button('다시 시도',load))
   }
  }
  function list(){
   const head=node('header',''),title=node('div',''),rows=node('div','')
   const total=current.data.reduce((sum,x)=>sum+(x.amount??0),0)
   title.append(node('h3','고정비'),node('strong','월 '+won(total)))
   head.append(title,button('＋ 추가',()=>edit()))
   rows.className='list'
   for(const [index,x] of current.data.entries()){
    const row=node('div',''),info=node('div','')
    row.className='item'
    const day=x.day==='last'?'매월 말일':x.day?'매월 '+x.day+'일':'일자 미정'
    info.append(node('b',x.name),node('small',[day,x.memo].filter(Boolean).join(' · ')))
    if(x.start||x.end)info.append(node('small',[x.start&&'가입 '+x.start,x.end&&'만기 '+x.end].filter(Boolean).join(' · ')))
    const more=button('⋮',()=>edit(index))
    more.setAttribute('aria-label',x.name+' 수정 및 삭제')
    row.append(info,node('span',x.amount===null?'미정':won(x.amount)),more)
    const share=node('div',''),track=node('i','')
    share.className='share'
    const ratio=total&&x.amount!==null?100*x.amount/total:0
    const colors=[['#129f9e','#50edc1'],['#298de4','#69d9ff'],['#ee782b','#ffcc62'],['#dc4c74','#ffa3ab'],['#499959','#b7e875']]
    const [from,to]=colors[index%colors.length]
    share.style.setProperty('--from',from)
    share.style.setProperty('--to',to)
    share.style.setProperty('--percent',ratio+'%')
    share.append(track,node('output',x.amount===null||!total?'—':ratio.toFixed(1)+'%'))
    row.append(share)
    rows.append(row)
   }
   if(!current.data.length)rows.append(node('p','등록한 고정비가 없습니다.'))
   card.replaceChildren(head,node('small','월 합계 기준 비중 · 미정 금액 제외 · 지출 자동 등록 안 함'),rows)
  }
  function edit(index){
   const old=current.data[index]
   const form=node('form','')
   form.innerHTML=`<label>항목<input name="bill" maxlength="80" required></label>
    <label>월 금액<input name="cost" inputmode="numeric" placeholder="미정이면 비워두세요"></label>
    <label>결제일<select name="day"><option value="">미정</option><option value="last">매월 말일</option></select></label>
    <label>가입일<input type="date" name="start"></label>
    <label>만기일<input type="date" name="end"></label>
    <label>메모<input name="memo" maxlength="240" placeholder="결제 방식, 상세 내역 등"></label>`
   const fields=form.elements
   for(let i=1;i<=31;i++)fields.day.add(new Option('매월 '+i+'일',String(i)))
   if(old){
    fields.bill.value=old.name
    fields.cost.value=old.amount??''
    for(const key of ['day','start','end','memo'])fields[key].value=old[key]
   }
   const actions=node('div',''),error=node('p','')
   error.setAttribute('role','alert')
   actions.className='actions'
   async function save(data){
    if(form.inert)return
    form.inert=true
    error.textContent='저장 중…'
    try{
     current=await request('fixedSave',{revision:current.revision,data})
     list()
    }catch(e){error.textContent=e.message}
    finally{form.inert=false}
   }
   if(old){
    const remove=button('삭제',()=>{
     if(confirm(old.name+' 항목을 고정비에서 삭제할까요?'))save(current.data.filter((_,i)=>i!==index))
    })
    remove.className='danger'
    actions.append(remove)
   }
   const submit=node('button','저장')
   submit.className='primary'
   actions.append(button('취소',list),submit)
   form.append(error,actions)
   form.onsubmit=e=>{
    e.preventDefault()
    const name=fields.bill.value.trim(),raw=fields.cost.value.trim()
    if(!name)return error.textContent='항목 이름을 입력해 주세요.'
    if(raw&&!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(raw))return error.textContent='금액은 원 단위 숫자로 입력해 주세요.'
    const amount=raw?Number(raw.replaceAll(',','')):null
    if(amount>999999999999)return error.textContent='금액을 확인해 주세요.'
    const start=fields.start.value,end=fields.end.value
    if(start&&end&&end<start)return error.textContent='만기일을 확인해 주세요.'
    const data=current.data.slice()
    data[index??data.length]={name,amount,day:fields.day.value,start,end,memo:fields.memo.value.trim()}
    save(data)
   }
   card.replaceChildren(node('h3',old?'고정비 수정':'고정비 추가'),form)
   fields.bill.focus()
  }
  const desktop=matchMedia('(min-width:769px)')
  if(desktop.matches)load()
  else{
   const observer=new ResizeObserver(()=>{
    if(!card.isConnected)observer.disconnect()
    else if(desktop.matches){observer.disconnect();load()}
   })
   observer.observe(card)
  }
 }
 function render(editIndex=null){
  main.replaceChildren()
  get('footer').replaceChildren()
  get('nav').replaceChildren(...['지출 입력','월별 조회','연도별 조회'].map((title,i)=>{
   const el=button(title,()=>run(async()=>{
    const fresh=await request('read')
    state=fresh
    scroll=0
    grouped=false
    chartOpen=false
    view=i
    render()
   }))
   el.setAttribute('aria-pressed',String(i===view))
   return el
  }))
  const {categories,entries}=state.data
  if(!state.revision){
   main.append(node('p','아직 원장이 없습니다. PC에서 먼저 Moneybook 전체 백업을 가져와 주세요.'))
   const file=node('input','')
   file.type='file'
   file.accept='.json'
   file.hidden=true
   file.onchange=()=>run(async()=>{
    const f=file.files[0]
    file.value=''
    if(!f)return
    if(f.size>5000000)throw Error('백업 파일이 너무 큽니다.')
    const backup=JSON.parse(await f.text())
    if(backup.format!=='mykit-moneybook-backup-v1'||!Array.isArray(backup.data?.entries))throw Error('Moneybook 전체 백업을 선택해 주세요.')
    const count=backup.data.entries.length
    if(!confirm(count+'건을 금융 전용 D1에 저장할까요? 동일한 거래도 모두 유지합니다.'))return
    await request('import',{backup})
    state=await request('read')
    if(JSON.stringify(state.data)!==JSON.stringify(backup.data))throw Error('저장 결과가 다릅니다. 원본을 보관하고 확인해 주세요.')
    render()
    return count+'건 저장 및 검증 완료'
   })
   get('footer').append(file,button('전체 백업 가져오기',()=>file.click()))
   return
  }
  const editing=editIndex!==null
  if(view===0||editing){
   const form=document.createElement('form')
   form.innerHTML=`<label>날짜<input type="date" name="date" required></label>
    <label>지출 종류<select name="category" required><option value="">선택</option></select></label>`
   form.elements.date.value=today
   for(const c of categories)form.elements.category.add(new Option(c,c))
   for(const [label,key,options,initial] of [
    ['고정 여부','fixed',['고정','비고정'],1],['결제 방식','payment',['일시불','할부'],0],['소비 형태','purpose',['소모성','자기계발'],0]]){
    const row=node('div',label)
    row.className='pair'
    const choices=document.createElement('div')
    options.forEach((value,i)=>{
     const item=node('label',value),radio=document.createElement('input')
     Object.assign(radio,{type:'radio',name:key,value,defaultChecked:i===initial})
     item.prepend(radio)
     choices.append(item)
    })
    row.append(choices)
    form.append(row)
   }
   form.insertAdjacentHTML('beforeend',`<label>내용<input name="description" autocomplete="off"></label>
    <label>금액<div class="line"><button style="flex:none" type="button" aria-label="금액 부호 변경">±</button><input name="amount" inputmode="numeric" placeholder="₩ 0" required></div></label>
    <button class="primary" type="submit">저장</button>`)
   if(editing){
    main.append(node('strong','지출 수정'))
    const original=entries[editIndex]
    for(const key of ['date','category','fixed','payment','purpose','description','amount'])
     form.elements.namedItem(key).value=original[key]
    form.querySelector('.primary').textContent='수정 저장'
    form.append(button('취소',()=>render()))
   }
   const amount=form.elements.amount
   form.querySelector('button').onclick=()=>{amount.value=amount.value.startsWith('-')?amount.value.slice(1):'-'+amount.value;amount.focus()}
   form.onsubmit=e=>{
    e.preventDefault()
    const entry=Object.fromEntries(new FormData(form))
    if(!/^-?[0-9]+$/.test(entry.amount)||!Number.isSafeInteger(+entry.amount)||!Number(entry.amount)){
     message.textContent='0이 아닌 원 단위 금액을 입력하세요.'
     return
    }
    entry.amount=Number(entry.amount)
    run(async()=>{
     state=editing?await request('edit',{index:editIndex,entry}):await request('add',{entry})
     if(editing){
      month=entry.date.slice(0,7)
      year=entry.date.slice(0,4)
     }
     render()
     return '저장했습니다.'
    })
   }
   if(editing)main.append(form)
   else{
    const layout=node('div',''),card=node('section','')
    layout.className='expenses'
    card.className='fixed'
    layout.append(form,card,utilityCard(entries))
    main.append(layout)
    fixedCard(card)
   }
  }else{
   const rows=entries.map((entry,index)=>({...entry,index}))
    .filter(x=>x.date.startsWith(view===1?month:year))
    .sort((a,b)=>b.date.localeCompare(a.date)||b.index-a.index)
   const total=list=>list.reduce((sum,x)=>sum+x.amount,0)
   const toolbar=node('div','')
   toolbar.className='period'
   const calendar=periodPicker(toolbar)
   const split=node('div',''),listPanel=node('div','')
   split.className='split'
   listPanel.className='rows'
   split.append(distribution(rows,toolbar,view===2&&byMonth),listPanel)
   toolbar.append(node('strong','총 지출 '+won(total(rows))))
   main.append(toolbar,calendar,split)
   const tabs=node('div','')
   tabs.className='line'
   const monthly=view===1
   const options=monthly?['최신순 · '+rows.length+'건','유형별']:['유형별','월별']
   options.forEach((title,i)=>{
    const tab=button(title,()=>{
     if(monthly)grouped=Boolean(i)
     else byMonth=Boolean(i)
     render()
    })
    tab.setAttribute('aria-pressed',String((monthly?grouped:byMonth)===Boolean(i)))
    tabs.append(tab)
   })
   listPanel.append(tabs)
   if(monthly&&!grouped){
    const feed=node('div','')
    feed.className='feed'
    if(!rows.length)feed.append(node('p','이 달에는 지출 내역이 없습니다.'))
    for(const x of rows)feed.append(transaction(x,x.index))
    listPanel.append(feed)
    feed.scrollTop=scroll
    return
   }
   const monthlyBreakdown=!monthly&&byMonth
   const sections=monthlyBreakdown?[['월별 지출','month']]:[['지출 종류','category'],['고정 여부','fixed'],['결제 방식','payment'],['소비 형태','purpose']]
   for(const [label,key] of sections){
    listPanel.append(node('h4',label))
    const groups=new Map()
    if(monthlyBreakdown)for(let i=1;i<=12;i++)groups.set(i+'월',[])
    for(const x of rows){
     const name=monthlyBreakdown?monthLabel(x):x[key]
     if(!groups.has(name))groups.set(name,[])
     groups.get(name).push(x)
    }
    const ordered=monthlyBreakdown?groups:[...groups].sort((a,b)=>total(b[1])-total(a[1]))
    for(const [name,list] of ordered){
     const details=document.createElement('details')
     const summary=node('summary',name+' · '+list.length+'건')
     summary.append(node('b',won(total(list))))
     details.append(summary)
     details.ontoggle=()=>{
      if(details.open&&details.childElementCount===1){
       if(!list.length)details.append(node('p','이 달에는 지출 내역이 없습니다.'))
       for(const x of list)details.append(transaction(x,x.index))
      }
     }
     listPanel.append(details)
    }
   }
  }
 }
 await run(async()=>{state=await request('read');render()})
}
