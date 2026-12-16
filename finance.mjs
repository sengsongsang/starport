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
 article>button{font-size:21px;background:transparent}
 article .line{grid-column:1/-1}
 article .line button:last-child{color:#ffaca8}
 .line[hidden]{display:none}
 footer{margin-top:14px}
 @media(max-width:768px){footer{display:none}}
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
   409:'다른 기기에서 원장이 변경됐습니다. 다시 열어 내역을 확인해 주세요.',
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
 let grouped=false,scroll=0
 function transaction(x,index){
  const row=node('article','')
  const label=node('div',x.description||x.category)
  label.append(node('small',x.date.slice(5).replace('-','.')+' · '+x.category))
  const actions=node('div','')
  actions.className='line'
  actions.hidden=true
  const more=button('⋯',()=>{
   const opening=actions.hidden
   for(const other of main.querySelectorAll('article button[aria-expanded=true]')){
    other.nextElementSibling.hidden=true
    other.setAttribute('aria-expanded','false')
   }
   actions.hidden=!opening
   more.setAttribute('aria-expanded',String(opening))
   if(opening)actions.scrollIntoView({block:'nearest'})
  })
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
 function render(editIndex=null){
  main.replaceChildren()
  get('footer').replaceChildren()
  get('nav').replaceChildren(...['지출 입력','월별 조회','연도별 조회'].map((title,i)=>{
   const el=button(title,()=>run(async()=>{
    const fresh=await request('read')
    state=fresh
    scroll=0
    grouped=false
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
   main.append(form)
  }else{
   const picker=document.createElement('input')
   picker.type=view===1?'month':'number'
   picker.value=view===1?month:year
   picker.setAttribute('aria-label','조회 기간')
   picker.onchange=()=>{
    if(!picker.value)return
    scroll=0
    if(view===1)month=picker.value
    else year=picker.value
    render()
   }
   const rows=entries.map((entry,index)=>({...entry,index}))
    .filter(x=>x.date.startsWith(view===1?month:year))
    .sort((a,b)=>b.date.localeCompare(a.date)||b.index-a.index)
   const total=list=>list.reduce((sum,x)=>sum+x.amount,0)
   main.append(picker,node('strong','총 지출 '+won(total(rows))))
   if(view===1){
    const tabs=node('div','')
    tabs.className='line'
    for(const [title,mode] of [['최신순 · '+rows.length+'건',false],['유형별',true]]){
     const tab=button(title,()=>{grouped=mode;render()})
     tab.setAttribute('aria-pressed',String(grouped===mode))
     tabs.append(tab)
    }
    main.append(tabs)
    if(!grouped){
     const feed=node('div','')
     feed.className='feed'
     if(!rows.length)feed.append(node('p','이 달에는 지출 내역이 없습니다.'))
     for(const x of rows)feed.append(transaction(x,x.index))
     main.append(feed)
     feed.scrollTop=scroll
     return
    }
   }
   for(const [label,key] of [['지출 종류','category'],['고정 여부','fixed'],['결제 방식','payment'],['소비 형태','purpose']]){
    main.append(node('h4',label))
    const groups=new Map()
    for(const x of rows){
     if(!groups.has(x[key]))groups.set(x[key],[])
     groups.get(x[key]).push(x)
    }
    for(const [name,list] of [...groups].sort((a,b)=>total(b[1])-total(a[1]))){
     const details=document.createElement('details')
     const summary=node('summary',name+' · '+list.length+'건')
     summary.append(node('b',won(total(list))))
     details.append(summary)
     details.ontoggle=()=>{
      if(details.open&&details.childElementCount===1)
       for(const x of list)details.append(transaction(x,x.index))
     }
     main.append(details)
    }
   }
  }
 }
 await run(async()=>{state=await request('read');render()})
}
