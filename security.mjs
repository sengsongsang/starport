export function securityCenter(host,request,settings,logout){
 const root=host.attachShadow({mode:'open'})
 root.innerHTML=`<style>
 :host{display:block;color:#ecf6f4;font:15px/1.5 system-ui}
 *{box-sizing:border-box}
 .bar,.item{display:flex;align-items:center;gap:12px;justify-content:space-between}
 .bar{background:linear-gradient(112deg,#17443b,#162829);padding:16px;border:1px solid #72f3ce42;border-radius:17px}
 strong{display:block;font-size:20px;color:#70f2d1}
 small,p{display:block;color:#b5c9c9;font-size:13px;margin:5px 0;overflow-wrap:anywhere}
 button,input{font:inherit;color:inherit;padding:9px 12px;border-radius:10px;border:1px solid #d7fffa30;background:#ffffff08}
 button{cursor:pointer;flex:none;font-weight:600;font-size:14px}
 button:hover,button[aria-pressed=true]{color:#0b2922;background:#57edc3}
 button:disabled{opacity:.5}
 nav{display:flex;gap:6px;margin:16px 0 10px}
 nav button{flex:1}
 .item{border-bottom:1px solid #d7fffa1c;padding:12px 2px}
 .item b{font-size:15px}
 em{font:600 12px system-ui;color:#65ecc7;display:inline-block;margin-left:8px}
 section{max-height:42dvh;overflow:auto;scrollbar-width:thin}
 form{padding:14px;background:#0b1518;border-radius:12px;margin-top:10px}
 input{width:100%;margin:10px 0}
 .danger{color:#ffb4ad}
 .danger:hover{background:#ffbeb6;color:#381410}
 [role=status]:empty{display:none}
 @media(max-width:500px){.item{flex-wrap:wrap;gap:4px}.bar{padding:12px}strong{font-size:17px}button{padding:8px}}
 :host-context(.sp-light){color:#193e3a;color-scheme:light}
 :host-context(.sp-light) :is(button,select,input,.calendar,.chart,.center,.bar,form,article){color-scheme:light;background:#eff7f6;border-color:#193e3a33;color:#193e3a}
 :host-context(.sp-light) :is(button[aria-pressed=true],button.primary,button:hover){background:#006c5c;color:white}
 :host-context(.sp-light) :is(p,small,strong,em,.center b,.rows h4){color:#076459}
 :host-context(.sp-light) svg{stroke:currentColor}
 :host-context(.sp-light) :is(.danger,article .line button:last-child){color:#9a2727;background:#ffebea}
 </style>
 <div id="passkey"></div>
 <div class="bar"><div><strong>동기화 보안</strong><small>Google · 가계부</small></div><button id="reload">새로고침</button></div>
 <nav><button>기억된 기기</button><button>인증 기록</button></nav>
 <p role="status"></p><section></section><div id="confirm"></div><p id="note"></p>`
 const get=s=>root.querySelector(s)
 setupPasskey(get('#passkey')).catch(()=>{get('#passkey').textContent='패스키 설정을 열지 못했습니다.'})
 const list=get('section'),notice=get('[role=status]'),confirmBox=get('#confirm')
 const tabs=[...root.querySelectorAll('nav button')]
 const node=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el}
 const date=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
 const fmt=t=>date.format(new Date(t))
 const names={remember:'기기 등록',resume:'자동 인증',login:'동기화 로그인',forget:'기기 로그아웃',revoke:'원격 로그아웃 요청 완료'}
 let data,tab=0,busy=false
 function render(){
  list.replaceChildren()
  confirmBox.replaceChildren()
  tabs.forEach((el,i)=>el.setAttribute('aria-pressed',String(i===tab)))
  if(!data)return
  get('strong').textContent='기억된 기기 '+data.devices.length+'개'
  get('.bar small').textContent='Google · 가계부 동기화　/　서울 시간'
  get('#note').textContent=tab?'최근 30일 내 최대 30건의 동기화 인증입니다. 기록 기능 도입 이후부터 표시하며 PIN 입력과 인증 실패는 포함하지 않습니다. 위치는 접속망 기준입니다.':'브라우저별 인증이며 마지막 사용 후 30일에 만료됩니다. 로그아웃하면 해당 인증의 다음 서버 요청부터 차단됩니다. 이미 열린 화면과 Google 계정 자체는 유지됩니다.'
  const rows=tab?data.events:data.devices
  if(!rows.length)list.append(node('p',tab?'아직 인증 기록이 없습니다.':'기억된 기기가 없습니다.'))
  for(const row of rows){
   const item=node('div',''),info=node('div','')
   item.className='item'
   const title=node('b',tab?names[row.kind]:row.client||'기존 기기')
   if(!tab&&row.current)title.append(node('em','이 브라우저'))
   info.append(title,node('small',tab?fmt(row.happened)+' · '+row.client:'최근 사용 '+fmt(row.last)+' · 만료 '+fmt(row.expires)))
   if(row.location)info.append(node('small',row.location))
   item.append(info)
   if(!tab){
    const button=node('button',row.current?'로그아웃':'원격 해제')
    button.onclick=()=>{if(!busy)ask(row)}
    item.append(button)
   }
   list.append(item)
  }
  list.scrollTop=0
 }
 function ask(row){
  notice.textContent=''
  const form=node('form','')
  const cancel=node('button','취소'),submit=node('button','로그아웃 확인')
  cancel.type='button'
  cancel.onclick=()=>confirmBox.replaceChildren()
  submit.className='danger'
  form.append(node('b',(row.client||'기존 기기')+' · '+fmt(row.last)+' 인증을 해제할까요?'))
  const input=node('input','')
  input.type='password'
  input.required=true
  input.autocomplete='off'
  input.placeholder='동기화 접속 암호'
  input.setAttribute('aria-label',input.placeholder)
  if(!row.current)form.append(input)
  form.append(cancel,submit)
  confirmBox.replaceChildren(form)
  ;(row.current?cancel:input).focus()
  form.onsubmit=async e=>{
   e.preventDefault()
   if(busy)return
   busy=true
   submit.disabled=cancel.disabled=true
   const password=input.value
   input.value=''
   try{
    if(row.current){await logout();return}
    await request({action:'revokeDevice',id:row.id,expires:row.expires},password)
    busy=false
    await load('선택한 기기의 인증을 해제했습니다.')
   }catch(error){
    notice.textContent=error.status===403?'동기화 접속 암호를 확인하세요.':error.status===409?'기기 상태가 바뀌었습니다. 새로고침 후 다시 선택하세요.':'해제 결과를 확인하지 못했습니다. 새로고침해 주세요.'
   }finally{busy=false;submit.disabled=cancel.disabled=false}
  }
 }
 async function load(message=''){
  if(busy)return
  busy=true
  confirmBox.replaceChildren()
  notice.textContent='인증 상태 확인 중…'
  try{
   data=await request({action:'security'})
   render()
   notice.textContent=message
  }catch(error){
   data=null
   list.replaceChildren()
   get('strong').textContent='동기화 보안'
   get('#note').textContent=''
   notice.textContent=error.status===403?'연결 설정에서 공식 동기화 서버에 로그인해 주세요.':'서버에 연결하지 못했습니다. 잠시 후 새로고침해 주세요.'
   if(error.status===403){
    const button=node('button','연결 설정 열기')
    button.onclick=settings
    list.append(button)
   }
  }finally{busy=false}
 }
 tabs.forEach((button,i)=>button.onclick=()=>{if(!busy&&data){tab=i;notice.textContent='';render()}})
 get('#reload').onclick=()=>load()
 render()
 load()
}
async function setupPasskey(container){
 const pk=await import('./passkey.mjs?v=1')
 container.innerHTML=`<div class="item"><div><b>생체인증 · 패스키</b><small></small></div><button type="button"></button></div><div></div>`
 const button=container.querySelector('button'),state=container.querySelector('small'),area=container.lastElementChild
 let supported=false
 try{supported=await pk.available()}catch{}
 function refresh(){
  const active=pk.registered()
  state.textContent=active?'이 브라우저에서 사용 중':supported?'지문 또는 기기 화면 잠금으로 열기':'이 브라우저에서는 등록을 지원하지 않습니다.'
  button.textContent=active?'등록 해제':'생체인증 등록'
  button.disabled=!active&&!supported
 }
 refresh()
 button.onclick=()=>{
  if(pk.registered()){
   if(confirm('이 브라우저에서 패스키 잠금 해제를 끌까요? 기기의 패스키 관리 앱에 저장된 항목은 별도로 삭제할 수 있습니다.')){
    pk.remove()
    refresh()
   }
   return
  }
  if(area.firstChild){area.replaceChildren();return}
  area.innerHTML=`<form><label>현재 STARPORT PIN<input type="password" inputmode="numeric" autocomplete="off" pattern="[0-9]{6}" maxlength="6" required></label><small>개인 기기에서만 등록하세요. 등록과 확인 과정에서 시스템 인증이 두 번 뜰 수 있어요.</small><button>등록 시작</button><p role="status"></p></form>`
  const form=area.firstChild,input=form.querySelector('input'),status=form.querySelector('p')
  input.focus()
  form.onsubmit=async event=>{
   event.preventDefault()
   if(button.disabled)return
   const controller=new AbortController()
   const dialog=container.getRootNode().host.closest('dialog')
   const abort=()=>controller.abort()
   dialog.addEventListener('sp-leave',abort,{once:true})
   button.disabled=form.querySelector('button').disabled=true
   status.textContent='본인 인증을 진행해 주세요.'
   try{
    const pending=window.starportEnroll(input.value,controller.signal)
    input.value=''
    await pending
    area.replaceChildren()
   }catch(e){status.textContent=e.name==='OperationError'?'PIN을 확인하고 다시 시도하세요.':pk.explain(e)}
   finally{
    dialog.removeEventListener('sp-leave',abort)
    form.querySelector('button').disabled=false
    refresh()
   }
  }
 }
}
