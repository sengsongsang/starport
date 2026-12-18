// Each unlocked tab has its own deadline. Background timers may be suspended.
function installIdleLock(){
 const limit=10*60*1000
 let last=Date.now(),start=performance.now(),timer,locked=false
 const elapsed=()=>Math.max(Date.now()-last,performance.now()-start)
 function lock(idle=true){
  if(locked)return
  locked=true
  clearTimeout(timer)
  // Remove private UI, including open dialogs, before waiting for navigation.
  document.documentElement.replaceChildren()
  try{if(idle)sessionStorage.setItem('starport.idleLock','1')}catch{}
  location.reload()
 }
 function check(){
  if(locked)return
  const remaining=limit-elapsed()
  if(remaining<=0)return lock()
  clearTimeout(timer)
  timer=setTimeout(check,remaining)
 }
 function activity(event){
  if(!event.isTrusted||document.hidden)return
  if(locked||elapsed()>=limit){
   event.stopImmediatePropagation()
   if(event.cancelable&&event.type!=='wheel'&&!event.type.startsWith('touch'))event.preventDefault()
   lock()
   return
  }
  last=Date.now()
  start=performance.now()
 }
 for(const name of ['pointerdown','pointermove','click','keydown','input','wheel','touchstart','touchmove']){
  window.addEventListener(name,activity,{capture:true,passive:['wheel','touchstart','touchmove'].includes(name)})
 }
 document.addEventListener('visibilitychange',check)
 window.addEventListener('focus',check)
 window.addEventListener('pageshow',event=>event.persisted?lock(false):check())
 check()
}
installIdleLock()
const $=s=>document.querySelector(s),btn=(s,f)=>$(s).onclick=f, services=[
['ChatGPT','✧','#77ebcf','https://chatgpt.com/','오늘 할 일을 우선순위별로 정리해 줘'],
['MUSE','∞','#c7a1ff','https://muse.ai/','신곡 콘셉트를 세 가지 제안해 줘'],
['Gmail','✉','#ff998d','https://mail.google.com/','is:unread newer_than:7d'],
['Google Drive','△','#8fc6ff','https://drive.google.com/','회의록']]
const commands=[...services,['Calendar','','','https://calendar.google.com/','내일 오후 3시 병원 예약'],['Tasks','','','https://tasks.google.com/','이번 주 금요일까지 작곡 마무리']]
let current=0,log=[],tokens={},endpoint='',password=''
const q=$('#query'),out=$('#result'),side=$('aside'),dlg=$('dialog'),panel=$('#panel')
const seoulTime=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Seoul',timeStyle:'medium',hourCycle:'h23'})
const officeTime=$('time')
officeTime.classList.add('sp-office-time')
let updateDial
function tick(){
 const stamp=seoulTime.format(new Date())
 officeTime.textContent='SEOUL  '+stamp
 updateDial?.(stamp)
}
function createClock(){
 const card=document.createElement('div')
 card.className='sp-card sp-clock'
 const marks=Array.from({length:60},(_,i)=>
  `<path transform="rotate(${i*6})" d="M0 -43v${i%5?2:5}" opacity="${i%5 ? 0.4 : 1}" stroke-width="${i%5?1:2}"/>`).join('')
 card.innerHTML=`<small>SEOUL</small>
  <svg viewBox="-52 -52 104 104" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round">
   <circle r="48" fill="#061318bb" opacity=".85" stroke-opacity=".33"/>
   <circle r="48" stroke-width="2" stroke-dasharray="54 21.398" transform="rotate(13)"/>
   ${marks}
   <circle r="33" opacity=".25" stroke-dasharray="1 4"/>
   <path data-hand d="M0 4V-21" stroke="#efffff" stroke-width="4"/>
   <path data-hand d="M0 5V-32" stroke-width="2.8"/>
   <g data-hand stroke="#82eaff"><path d="M0 9V-37"/><circle cy="-37" r="2" fill="#82eaff"/></g>
   <circle r="3" fill="#10232a" stroke-width="2"/>
  </svg>
  <div role="timer" aria-label="서울 현재 시간"></div>`
 const digits=card.lastElementChild
 const date=document.createElement('div')
 date.className='sp-date'
 card.append(date)
 const calendar=new Intl.DateTimeFormat('ko-KR',{month:'long',day:'numeric',weekday:'long',timeZone:'Asia/Seoul'})
 const hands=card.querySelectorAll('[data-hand]')
 updateDial=stamp=>{
  if(!date.textContent||stamp.endsWith(':00'))date.textContent=calendar.format(new Date())
  const [h,m,sec]=stamp.split(':').map(Number)
  digits.textContent=(h<12?'AM ':'PM ')+String(h%12||12).padStart(2,'0')+stamp.slice(2)
  const angles=[h%12*30+m/2+sec/120,m*6+sec/10,sec*6]
  hands.forEach((hand,i)=>hand.setAttribute('transform','rotate('+angles[i]+')'))
 }
 tick()
 return card
}
tick();setInterval(tick,1000)
function select(i){
current=i;side.classList.remove('open')
document.querySelectorAll('[data-i]').forEach(el=>el.classList.toggle('active',+el.dataset.i===i))
$('#target').textContent=commands[i][0]+' ▾'
q.placeholder=i>=4?commands[i][4]:i<2?'프롬프트를 입력하세요':i===2?'메일 검색어 또는 Gmail 검색식':'파일 이름 검색'
const action=commands[i][0]+(i>=4?' 확인':i<2?' 전송':' 검색')
$('#run').title=action;$('#run').setAttribute('aria-label',action)
out.textContent=''
}
const faces=[[925,381,202],[1008,166,92],[395,541,83],[595,305,143]]
const verified=[false,false,false,false]
function status(i,ok){
 verified[i]=ok
 const dot=$('#dot'+i)
 dot.classList.toggle('on',i<2||ok)
 dot.title=i<2?'메뉴 사용 가능 · 서버 연결 여부와 무관':ok?'연결됨':'미연결 또는 확인 필요'
 dot.parentElement.setAttribute('aria-label',(i===4?'캘린더':commands[i][0])+' · '+dot.title)
}
services.forEach(([name],i)=>{
 const el=document.createElement('button'),[x,y,size]=faces[i],s=34/size
 el.dataset.i=i
 el.innerHTML='<div class="face"></div>'+name+'<div class="dot" id="dot'+i+'"></div>'
 const style=el.firstChild.style
 style.backgroundImage='url('+(i===3?'archive-meeting.png':i?'starport-six-v2.png':'dev2.png')+')'
 style.backgroundSize=(i===3?2172:i?2042:1672)*s+'px auto'
 style.backgroundPosition=(17-x*s)+'px '+(17-y*s)+'px'
 el.onclick=()=>{select(i);if(i===2)mailPanel();else focusCommand()}
 $('nav').append(el);status(i,false)
})
const rooms=[['대표실',null],['MUSE',1],['ChatGPT',0],['Gmail',2],['Google Drive',3],['대회의실',null]]
rooms.forEach(([name,id],position)=>{
 const room=document.createElement('button')
 room.style.backgroundPosition=([3.65,50,96.35][position%3])+'% '+(position>2?100:0)+'%'
 if(position===2)room.className='developer'
 const label=document.createElement('span')
 label.textContent=name
 room.append(label)
 if(id!==null){
 room.dataset.i=id
 room.style.setProperty('--c',services[id][2])
 room.onclick=()=>{select(id);if(id===2)mailPanel();else focusCommand()}
 }else{
 room.title=position===0?'서비스 선택':'대회의실'
 room.onclick=()=>{if(position===0)return $('#target').click();show('대회의실');panel.textContent='현재 회의실이 비어 있습니다.'}
 }
 $('section').append(room)
})
select(0)
btn('#menu',()=>side.classList.add('open'))
$('main').addEventListener('click',e=>{if(!e.target.closest('#menu'))side.classList.remove('open')})
btn('#example',()=>{q.value=commands[current][4];resizeQuery();focusCommand()})
btn('#launch',()=>window.open(commands[current][3],'_blank','noopener,noreferrer'))
function show(title,page=false){
 q.closest('.sp-composer')?.classList.remove('sp-writing')
 if(dlg.open&&dlg.classList.contains('sp-page')){
  dlg.dispatchEvent(new Event('sp-leave'))
  if(!page)dlg.close()
 }
 dlg.classList.toggle('sp-page',page)
 if(page)dlg.setAttribute('role','region')
 else {dlg.removeAttribute('role');dlg.removeAttribute('aria-label')}
 side.classList.remove('open')
 dlg.querySelector('#sp-connect-all')?.remove()
 dlg.classList.remove('sp-finance')
 dlg.style.removeProperty('translate')
 dlg.querySelector('h2').textContent=title
 panel.replaceChildren()
 if(page){
  dlg.setAttribute('aria-label',title)
  dlg.setAttribute('open','')
  panel.scrollTop=0
 }else dlg.showModal()
 dlg.scrollTop=0
}
function setupDialogs(){
 const title=dlg.querySelector('h2')
 const close=$('#closeBtn')
 const bar=document.createElement('div')
 bar.className='sp-dialog-bar'
 const parents=new Set([title.parentElement,close.parentElement])
 close.type='button'
 close.setAttribute('aria-label','닫기')
 close.textContent='×'
 bar.append(title,close)
 dlg.prepend(bar)
 for(const parent of parents){
  if(parent!==dlg&&!parent.children.length&&!parent.textContent.trim())parent.remove()
 }
 installPopupDrag(dlg,dlg)
}
function installPopupDrag(popup,handle){
 const desktop=matchMedia('(min-width:769px)')
 let drag
 function stop(event){
  if(!drag||(event?.pointerId!=null&&event.pointerId!==drag.id))return
  const {id}=drag
  drag=null
  if(handle.hasPointerCapture(id))handle.releasePointerCapture(id)
 }
 function reset(){
  stop()
  popup.style.removeProperty('translate')
 }
 handle.addEventListener('pointerdown',event=>{
  if(popup.classList.contains('sp-page')||!desktop.matches||!event.isPrimary||event.button!==0||
     event.composedPath().some(el=>el.matches?.('button,input,a,textarea,select,label,summary,[role=button],[contenteditable]')))return
  const bounds=popup.getBoundingClientRect()
  if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)return
  if(event.pointerType==='touch'&&!event.target.closest('header,h2'))return
  stop()
  handle.setPointerCapture(event.pointerId)
  const [x,y]=popup.style.translate.split(' ').map(parseFloat)
  drag={id:event.pointerId,box:popup.getBoundingClientRect(),x:x||0,y:y||0,left:event.clientX,top:event.clientY}
  event.preventDefault()
 })
 handle.addEventListener('pointermove',event=>{
  if(!drag||event.pointerId!==drag.id)return
  if(!(event.buttons&1))return stop(event)
  const {box,x,y,left,top}=drag
  if(!drag.moved&&Math.hypot(event.clientX-left,event.clientY-top)<4)return
  drag.moved=true
  const dx=Math.max(-box.left,Math.min(innerWidth-box.right,event.clientX-left))
  const dy=Math.max(-box.top,Math.min(innerHeight-box.bottom,event.clientY-top))
  popup.style.translate=(x+dx)+'px '+(y+dy)+'px'
 })
 for(const type of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(type,stop)
 window.addEventListener('blur',stop)
 document.addEventListener('visibilitychange',stop)
 window.addEventListener('resize',reset)
 popup.addEventListener('close',reset)
 return reset
}

setupDialogs()
dlg.addEventListener('close',()=>{
 if(!dlg.open&&dlg.classList.contains('sp-page')){
  dlg.dispatchEvent(new Event('sp-leave'))
  panel.replaceChildren()
  dlg.classList.remove('sp-page')
 }
})
btn('#closeBtn',()=>dlg.classList.contains('sp-page')?$('#home').click():dlg.close())
// Service selection must leave the underlying workspace and its draft intact.
function installServicePicker(){
 const picker=document.createElement('dialog')
 picker.className='sp-picker'
 picker.innerHTML='<h2>서비스 선택<button type="button" aria-label="닫기">×</button></h2>'
 picker.querySelector('button').onclick=()=>picker.close()
 commands.forEach(([name],i)=>{
  const button=document.createElement('button')
  button.textContent=name
  button.onclick=()=>{select(i);picker.close()}
  picker.append(button)
 })
 installPopupDrag(picker,picker.querySelector('h2'))
 document.body.append(picker)
 const target=$('#target')
 const desktop=matchMedia('(min-width:769px)')
 const list=document.createElement('div')
 list.id='sp-services'
 list.hidden=true
 list.setAttribute('role','menu')
 list.setAttribute('aria-label','서비스 선택')
 document.body.append(list)
 function dismiss(){
  list.hidden=true
  target.setAttribute('aria-expanded','false')
 }
 function position(){
  const rect=target.getBoundingClientRect()
  if(!rect.width||rect.top<24)return dismiss()
  list.style.left=Math.max(8,Math.min(rect.left,innerWidth-list.offsetWidth-8))+'px'
  list.style.bottom=innerHeight-rect.top+7+'px'
  list.style.maxHeight=rect.top-15+'px'
 }
 const items=commands.map(([name],i)=>{
  const option=document.createElement('button')
  option.type='button'
  option.textContent=name
  option.setAttribute('role','menuitemradio')
  option.onclick=()=>{dismiss();select(i);q.focus({preventScroll:true})}
  list.append(option)
  return option
 })
 function syncPicker(){
  dismiss()
  target.setAttribute('aria-haspopup',desktop.matches?'menu':'dialog')
  if(desktop.matches)target.setAttribute('aria-controls',list.id)
  else target.removeAttribute('aria-controls')
 }
 syncPicker()
 desktop.addEventListener('change',syncPicker)
 target.onclick=event=>{
  event.preventDefault()
  if(!desktop.matches)return picker.showModal()
  if(!list.hidden)return dismiss()
  items.forEach((item,i)=>item.setAttribute('aria-checked',String(i===current)))
  list.hidden=false
  target.setAttribute('aria-expanded','true')
  position()
  items[current].focus({preventScroll:true})
 }
 list.onkeydown=event=>{
  const i=items.indexOf(event.target)
  const next={ArrowDown:(i+1)%items.length,ArrowUp:(i+items.length-1)%items.length,Home:0,End:items.length-1}
  if(Object.hasOwn(next,event.key)){
   event.preventDefault()
   items[next[event.key]].focus()
  }else if(event.key==='Escape'||event.key==='Tab'){
   event.stopPropagation()
   dismiss()
   target.focus({preventScroll:true})
  }
 }
 for(const type of ['pointerdown','focusin'])document.addEventListener(type,event=>{
  if(!list.hidden&&!list.contains(event.target)&&!target.contains(event.target))dismiss()
 },true)
 window.addEventListener('resize',dismiss)
 document.addEventListener('scroll',event=>{if(!list.hidden&&!list.contains(event.target))dismiss()},true)
}
installServicePicker()
function feedNode(tag,text,cls){
 const node=document.createElement(tag)
 node.className=cls
 node.textContent=text
 return node
}
function feedButton(text,handler){
 const button=feedNode('button',text,'sp-feed-action')
 button.type='button'
 button.onclick=handler
 return button
}
function fileType(file){
 const type=file.mimeType||''
 const known={folder:'폴더',document:'문서',spreadsheet:'시트',presentation:'슬라이드',pdf:'PDF',audio:'오디오',video:'동영상',image:'이미지',text:'텍스트'}
 return known[type.split('.').pop()]||known[type.split('/')[0]]||(/\.([a-z0-9]{1,6})$/i.exec(file.name)?.[1]?.toUpperCase()||'파일')
}
function driveSummary(entry){
 const counts=new Map()
 for(const file of entry.files){
  const type=fileType(file)
  counts.set(type,(counts.get(type)||0)+1)
 }
 if(!counts.size)return '일치하는 파일이 없어요. 파일명 일부로 다시 검색해 보세요.'
 const total=entry.files.length+'개'+(entry.next?' 이상':'')
 return total+' · '+[...counts].map(([type,count])=>type+' '+count).join(' · ')
}
function driveURLFor(file,email){
 let url
 try{url=new URL(file.webViewLink)}catch{}
 if(!url||url.protocol!=='https:'||!['drive.google.com','docs.google.com','sheets.google.com','slides.google.com'].includes(url.hostname)){
  url=new URL('https://drive.google.com/open')
  url.searchParams.set('id',file.id)
 }
 url.searchParams.set('authuser',email)
 return url.href
}
async function driveBatch(entry){
 if(!tokens[3]||entry.email!==accounts[1])throw Error('Drive 계정이 변경됐어요.')
 const escaped=entry.query.replaceAll("\\","\\\\").replaceAll("'","\\'")
 const params=new URLSearchParams({
  q:"trashed=false and name contains '"+escaped+"'",orderBy:'modifiedTime desc',pageSize:'25',
  fields:'nextPageToken,files(id,name,mimeType,modifiedTime,webViewLink)'
 })
 if(entry.next)params.set('pageToken',entry.next)
 const result=await read('https://www.googleapis.com/drive/v3/files?'+params,3)
 entry.files.push(...(result.files||[]))
 entry.next=result.nextPageToken
 entry.summary=driveSummary(entry)
}
function showDriveResults(entry,fromFeed=false){
 show('Drive 검색 결과',true)
 const back=feedButton(fromFeed?'← 피드':'← 홈',()=>$(fromFeed?'#historyBtn':'#home').click())
 const heading=feedNode('div','','sp-results-head')
 heading.append(back,feedNode('strong','“'+entry.query+'”','sp-search-title'))
 heading.append(feedButton('다시 검색',()=>{
  select(3)
  q.value=entry.query
  focusCommand()
  resizeQuery()
  q.select()
 }))
 const summary=feedNode('p',entry.summary,'sp-search-summary')
 const rows=feedNode('div','','sp-file-list')
 const more=feedButton('더 보기',async()=>{
  more.disabled=true
  try{
   await driveBatch(entry)
   render()
  }catch{summary.textContent='추가 결과를 불러오지 못했어요. Drive 연결을 확인해 주세요.'}
  finally{more.disabled=false}
 })
 function render(){
  summary.textContent=entry.summary
  more.hidden=!entry.next
  for(const file of entry.files.slice(rows.childElementCount)){
   const link=feedNode('a','','sp-file-link')
   link.href=driveURLFor(file,entry.email)
   link.target='_blank'
   link.rel='noopener noreferrer'
   const date=new Date(file.modifiedTime)
   link.append(feedNode('b',fileType(file),'sp-file-type'),feedNode('strong',file.name,'sp-file-title'),
    feedNode('time',isNaN(date)?'':'수정 '+date.toLocaleDateString('ko-KR'),'sp-file-date'),feedNode('b','열기 ↗','sp-file-open'))
   rows.append(link)
  }
 }
 panel.append(heading,summary,rows,more)
 render()
}
function showFeed(){
 show('피드 · 현재 탭',true)
 if(!log.length)panel.append(feedNode('p','아직 작업 기록이 없습니다.','sp-empty'))
 for(const entry of log){
  const row=feedNode('div','','sp-activity')
  const text=feedNode('div','','sp-activity-body')
  text.append(feedNode('time',entry.time+' · '+entry.name+' · '+entry.action,'sp-activity-time'))
  if(entry.email&&entry.email!==accounts[entry.service-2]){
   text.append(feedNode('div','다른 계정의 검색 기록','sp-activity-summary'))
   row.append(text)
   panel.append(row)
   continue
  }
  if(entry.query)text.append(feedNode('strong',entry.query,'sp-search-title'))
  if(entry.summary)text.append(feedNode('div',entry.summary,'sp-activity-summary'))
  row.append(text)
  if(entry.files&&entry.email===accounts[1]&&tokens[3])row.append(feedButton('결과 보기',()=>showDriveResults(entry,true)))
  panel.append(row)
 }
}
btn('#historyBtn',showFeed)
const driveRoom=$('section button[data-i="3"]')
const bubble=feedNode('span','','sp-drive-bubble')
bubble.hidden=true
bubble.setAttribute('role','status')
driveRoom.append(bubble)
let roomResult
function driveNotice(entry){
 roomResult=entry
 bubble.textContent=entry.files.length?'파일 '+entry.files.length+'개'+(entry.next?' 이상':'')+' 찾았어요. 결과 보기 ↗':'검색 결과가 없어요. 다시 검색 ↗'
 bubble.hidden=false
}
driveRoom.onclick=()=>{
 if(!bubble.hidden&&roomResult&&accounts[1]===roomResult.email){
  bubble.hidden=true
  if(roomResult.files.length)return showDriveResults(roomResult)
 }
 select(3)
 focusCommand()
}
btn('#settings',()=>{
show('연결 설정')
panel.innerHTML='<p>이 기기 기억하기를 선택하면 마지막 사용일부터 30일 동안 동기화 로그인이 유지됩니다. ChatGPT와 MUSE의 초록불은 메뉴를 사용할 수 있다는 뜻입니다. Gmail 연결 상태는 Gmail 표시등에서 확인하세요. Gmail은 읽기 전용입니다. Drive는 파일 읽기와 앱에서 만든 파일 관리 권한을 요청합니다. 캘린더 연결에는 일정 및 Google Tasks 관리 권한이 필요합니다.</p><button id="mail">Google 통합 연결</button><p>AI 응답을 받으려면 본인이 배포한 서버 주소와 전용 접속 암호를 입력하세요. 제공업체 API 키는 입력하지 마세요.</p><input id="url" placeholder="https://…workers.dev"><input type="password" autocomplete="off" id="pass" placeholder="서버 접속 암호"><p id="msg"></p><button class="go" id="save">적용</button><button id="reset">연결 초기화</button>'
$('#url').value=endpoint;$('#pass').value=password
const sync=document.createElement('div')
sync.innerHTML='<label>Google 동기화 서버<input id="syncUrl" type="url" placeholder="https://…workers.dev"></label><label>동기화 접속 암호<input id="syncPass" type="password" autocomplete="current-password"></label><label><input type="checkbox" id="rememberDevice"> 이 기기 기억하기 (마지막 사용 후 30일)</label><button id="forgetDevice">이 기기에서 동기화 로그아웃</button><button id="syncLogin">동기화 열기</button><p id="syncMsg" role="status"></p>'
panel.append(sync)
$('#syncUrl').value=syncOrigin
$('#rememberDevice').checked=isDevice()
if(syncSecret)$('#syncMsg').textContent=failures?'동기화 서버 재연결 대기 중':'동기화 서버 연결됨'
btn('#forgetDevice',async()=>{
 try {
  await forgetDevice()
  $('#rememberDevice').checked=false
  $('#syncMsg').textContent='이 기기에서 동기화 로그아웃됨'
 }catch(error){$('#syncMsg').textContent=error.message}
})
btn('#syncLogin',async()=>{
 const msg=$('#syncMsg')
 try {
  const url=new URL($('#syncUrl').value.trim())
  const secret=$('#syncPass').value
  if(url.protocol!=='https:'||url.username||url.password||!url.hostname.endsWith('.workers.dev')||secret.length<32) throw new Error('Worker 주소와 접속 암호를 확인해 주세요.')
  deviceEpoch++
  clearTimeout(retryTimer)
  failures=0
  syncOrigin=url.origin
  syncSecret=secret
  await restoreGoogle(!$('#rememberDevice').checked)
  if($('#rememberDevice').checked){
   if(syncOrigin!==officialSyncOrigin) throw new Error('기기 기억하기는 STARPORT 동기화 서버에서만 사용할 수 있습니다.')
   const saved=await googleSync({action:'remember'})
   await record('put',await seal(new TextEncoder().encode(JSON.stringify(saved))),deviceKey)
   syncSecret=saved.session
  }else await record('delete',deviceKey)
  localStorage.setItem(syncOriginKey,syncOrigin)
  $('#syncPass').value=''
  msg.textContent='동기화 서버 연결됨'
 }catch(error){syncSecret='';clearGoogle();msg.textContent=error.message}
})
btn('#mail',()=>mailPanel(true))
btn('#save',()=>{let url=$('#url').value.trim();if(url&&(!/^https:\/\/[\w.-]+\/?$/.test(url)||!$('#pass').value))return $('#msg').textContent='HTTPS 서버 주소와 암호를 확인하세요.'
if(endpoint!==url||password!==$('#pass').value){status(0,false);status(1,false)}endpoint=url;password=$('#pass').value;select(current);dlg.close()})
btn('#reset',async()=>{await forgetDevice();verified.forEach((_,i)=>status(i,false));clearGoogle();syncSecret='';endpoint=password=q.value='';log=[];select(current);dlg.close()})
})
if(location.protocol==='https:'){let g=document.createElement('script');g.src='https://accounts.google.com/gsi/client';document.head.append(g)}
async function taskFailure(response){
 const body=await response.json().catch(()=>null)
 const reason=body?.error?.details?.find(d=>d.reason)?.reason||body?.error?.errors?.[0]?.reason
 const hint=['SERVICE_DISABLED','accessNotConfigured'].includes(reason)?'Google Tasks API 사용 설정 필요':
  ['ACCESS_TOKEN_SCOPE_INSUFFICIENT','insufficientPermissions'].includes(reason)||response.status===401?'Calendar 계정에서 Google 권한 다시 승인 필요':
  '할 일 조회 실패 ('+response.status+')'
 return Object.assign(Error(hint),{status:response.status,taskHint:hint})
}
async function read(url,i,optional=false){
if(tokens[i]==='server'){
 const email=accounts[i-2],version=attempts[i-2]
 try{
  const data=await googleSync({action:'read',service:i,target:url,email})
  if(version!==attempts[i-2])throw Error('계정이 변경됐습니다.')
  if(!optional)status(i,true)
  return data
 }catch(error){if(!optional&&version===attempts[i-2])status(i,false);throw error}
}
const token=tokens[i]
let r=await fetch(url,{headers:{Authorization:'Bearer '+token}})
if(tokens[i]!==token)throw Error('계정이 변경됐습니다.')
if(!optional)status(i,r.ok&&!!tokens[i]);if(r.status===401){tabAccounts[i-2].delete(accounts[i-2]);clearGoogle(googleSlots[i-2])}
if(!r.ok&&url.startsWith(tasksBase+'/'))throw await taskFailure(r)
if(!r.ok)throw Error('Google 조회 실패 · 권한 및 API 설정을 확인하세요 ('+r.status+')')
return r.json()}
$('form').onsubmit=async e=>{
e.preventDefault();let i=current,draft=q.value,v=draft.trim(),name=commands[i][0],answer,action
if(!v)return focusCommand()
if(i>=4)return scheduleCommand(i===5,v,draft)
const entry={time:new Date().toLocaleTimeString('ko-KR'),name,query:i>=2?v:''}
const origin=panel.firstChild
if(i===3)bubble.hidden=true
if(i<2)v=[prefs.common,prefs['rule'+i],v].filter(Boolean).join('\n\n')
$('#run').disabled=true;out.textContent='처리 중…'
try{
if(i===0&&!endpoint){$('#handoff').click();answer='개인 ChatGPT 창에서 요청을 완료하세요.';return}
if(i<2&&!endpoint){answer='AI 서버가 연결되지 않아 전송하지 않았습니다. 연결 설정에서 서버를 등록해 주세요.';return}
if(i<2){
let r=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+password,'Content-Type':'application/json'},body:JSON.stringify({i,v})})
if(!r.ok)throw Error('AI 서버 연결 또는 인증 실패 ('+r.status+')')
answer=await r.text();status(i,!!answer&&!!endpoint);action='응답';if(i===current&&q.value===draft){q.value='';resizeQuery()}}
else if(!tokens[i]){
let url=i===2?services[i][3]+'mail/u/0/#search/':services[i][3]+'drive/search?q='
window.open(url+encodeURIComponent(v),'_blank','noopener,noreferrer');answer='새 탭에서 검색을 요청했습니다. 내부 조회는 연결 설정에서 인증하세요.';action='외부 검색 요청'}
else if(i===2){
let root='https://gmail.googleapis.com/gmail/v1/users/me/messages'
let data=await read(root+'?maxResults=5&q='+encodeURIComponent(v),i)
answer=(await Promise.all((data.messages||[]).map(async m=>(await read(root+'/'+m.id+'?format=metadata&metadataHeaders=Subject',i)).payload.headers.find(h=>h.name.toLowerCase()==='subject')?.value||'(제목 없음)'))).join('\n');action='메일 검색'}
else{
entry.files=[]
entry.email=accounts[1]
await driveBatch(entry)
answer=entry.summary
action='파일 검색'
if(current===3&&origin===panel.firstChild&&!dlg.matches(':modal')){
 if(document.body.classList.contains('sp-on')||dlg.open)showDriveResults(entry)
 else{
  q.closest('.sp-composer')?.classList.remove('sp-writing')
  driveNotice(entry)
 }
}}
entry.action=action
entry.service=i
if(action==='메일 검색')entry.email=accounts[0]
if(action==='메일 검색')entry.summary=answer?answer.split('\n').slice(0,3).join(' · '):'검색 결과 없음'
if(action==='외부 검색 요청')entry.summary=answer
log.unshift(entry)
}catch(err){if(i<2&&endpoint||i>=2)status(i,false);answer=err.message}
finally{if(i===current)out.textContent=answer||'검색 결과가 없습니다.';$('#run').disabled=false}
}


// Private records stay in this browser.
let prefs={},vaultReady=false
const key=window.starportKey
delete window.starportKey
const encode=new TextEncoder(),decode=new TextDecoder()
async function seal(data){
 const iv=crypto.getRandomValues(new Uint8Array(12))
 const bytes=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,data))
 return new Blob([iv,bytes])
}
async function openRecord(blob){
 const data=new Uint8Array(await blob.arrayBuffer())
 return crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(0,12)},key,data.slice(12))
}
const db=new Promise((resolve,reject)=>{
 const req=indexedDB.open('starport-office',1)
 req.onupgradeneeded=()=>req.result.createObjectStore('vault')
 req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)
})
async function record(method,...args){
 const database=await db
 return new Promise((resolve,reject)=>{
 const tx=database.transaction('vault','readwrite'),r=tx.objectStore('vault')[method](...args)
 tx.oncomplete=()=>resolve(r.result);tx.onabort=()=>reject(tx.error)
 })
}
const ready=(async()=>{try{
 const data=await record('get','preferences')
 if(data)prefs=JSON.parse(decode.decode(await openRecord(data)))
 vaultReady=true
}catch{console.warn('저장소를 열 수 없습니다.')}})()
const hint='<p>이 브라우저에만 암호화해 저장됩니다. 사이트 데이터를 지우면 삭제됩니다.</p>'
function note(text){if($('#note'))$('#note').textContent=text}
async function persist(update){
 try{
 if(!vaultReady)throw Error()
 const next={...prefs,...update}
 await record('put',await seal(encode.encode(JSON.stringify(next))),'preferences')
 prefs=next;note('저장했습니다.');return true
 }catch{note('저장하지 못했습니다. 브라우저 저장 권한과 용량을 확인하세요.');return false}
}
function fill(ids){for(const id of ids)$('#'+id).value=prefs[id]||''}
function values(ids){return Object.fromEntries(ids.map(id=>[id,$('#'+id).value]))}
const options=services.map(([n],i)=>'<option value="'+i+'">'+n+'</option>').join('')
btn('#people',async()=>{
 await ready;show('인사관리',true)
 panel.innerHTML='<div class="row"><label>이름<input id="person"></label><label>직함 · 역할<input id="role"></label></div><label>인적사항<textarea id="bio" placeholder="소속, 연락처, 담당 업무 등"></textarea></label><label>공통 지침<textarea id="common" placeholder="예: 한국어로 간결하게 작성"></textarea></label><label>서비스별 지침<select id="which">'+options+'</select></label>'+services.map(([n],i)=>'<textarea id="rule'+i+'" aria-label="'+n+' 지침" placeholder="'+n+' 지침"></textarea>').join('')+'<p>인적사항은 자동 전송하지 않습니다. AI 전송 시 공통 지침과 해당 AI 지침이 포함됩니다. Google 지침은 참고용입니다.</p>'+hint+'<button class="go" id="savePeople">전체 저장</button><p role="status" id="note"></p>'
 const ids=['person','role','bio','common','rule0','rule1','rule2','rule3']
 fill(ids)
 const choose=$('#which');choose.value=current
 choose.onchange=()=>services.forEach((_,i)=>$('#rule'+i).style.display=i===+choose.value?'block':'none')
 choose.onchange();btn('#savePeople',()=>persist(values(ids)))
})
const gmailURL='https://gmail.googleapis.com/gmail/v1/users/me/labels/INBOX?fields=messagesUnread'
const driveURL='https://www.googleapis.com/drive/v3/about?fields=storageQuota'
async function verifyGoogle(i){
 const token=tokens[i]
 if(!token)return
 try{const data=await read(i===2?gmailURL:driveURL,i);if(tokens[i]===token)return data}
 catch{if(tokens[i]===token)status(i,false)}
}
let inboxRequest=0
async function recentInbox(){
 const list=$('#sp-inbox')
 if(!list)return
 const request=++inboxRequest
 const current=()=>list.isConnected&&request===inboxRequest
 if(!tokens[2]){
  list.textContent='Gmail을 연결하면 최근 받은편지가 표시됩니다.'
  return
 }
 list.textContent='최근 받은편지를 불러오는 중…'
 const root='https://gmail.googleapis.com/gmail/v1/users/me/messages'
 try{
  const result=await read(root+'?labelIds=INBOX&maxResults=5&fields=messages(id)',2)
  if(!current())return
  const messages=(result.messages||[]).slice(0,5)
  if(!messages.length){list.textContent='받은편지함이 비어 있습니다.';return}
  const details=await Promise.allSettled(messages.map(({id})=>read(root+'/'+encodeURIComponent(id)+
   '?format=metadata&metadataHeaders=Subject&fields=payload(headers),labelIds,internalDate',2)))
  if(!current())return
  const format=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric'})
  list.replaceChildren()
  details.forEach((entry,i)=>{
   const mail=entry.value
   const link=document.createElement('a')
   const account=accounts[0]?'?authuser='+encodeURIComponent(accounts[0]):''
   link.href='https://mail.google.com/mail/'+account+'#inbox/'+encodeURIComponent(messages[i].id)
   link.target='_blank'
   link.rel='noopener noreferrer'
   const title=document.createElement('span')
   title.textContent=mail?(mail.payload?.headers?.find(h=>h.name.toLowerCase()==='subject')?.value||'(제목 없음)'):'제목 조회 실패 · Gmail에서 열기'
   link.title=title.textContent
   const unread=mail?.labelIds?.includes('UNREAD')
   link.classList.toggle('unread',!!unread)
   link.setAttribute('aria-label',(unread?'읽지 않음 · ':'')+title.textContent+' · Gmail에서 열기')
   const date=document.createElement('small')
   const received=new Date(Number(mail?.internalDate))
   date.textContent=(Number.isFinite(received.getTime())?format.format(received)+' ':'')+'↗'
   link.append(title,date)
   list.append(link)
  })
 }catch{
  if(current())list.textContent='받은편지를 불러오지 못했습니다. 새로고침하거나 Google 연결을 확인하세요.'
 }
}
async function stats(){
 recentInbox()
 const a=$('#unread'),b=$('#quota')
 await Promise.all([2,3].map(async i=>{
 const dest=i===2?a:b
 if(!tokens[i]){dest.textContent=i===2?'Gmail 연결 필요':'Drive 연결 필요';return}
 dest.textContent='조회 중…'
 const data=await verifyGoogle(i)
 if(!data){dest.textContent='연결 확인 필요';return}
 const gb=n=>(Number(n)/1073741824).toFixed(1)+' GB'
 if(i===2)dest.textContent=(data.messagesUnread??0).toLocaleString()+'건'
 else{const quota=data.storageQuota||{};dest.textContent=quota.usage==null?'정보 없음':gb(quota.usage)+(quota.limit?' / '+gb(quota.limit):' 사용')}
 }))
}
const scopes=['gmail.readonly','drive.readonly','calendar.events'].map(s=>'https://www.googleapis.com/auth/'+s)
scopes[1]+=' https://www.googleapis.com/auth/drive.file'
scopes[2]+=' https://www.googleapis.com/auth/tasks https://www.googleapis.com/auth/calendar.calendarlist.readonly'
const googleNames=['Gmail','Drive','Calendar']
const calRoot='https://www.googleapis.com/calendar/v3/calendars/primary/events'
const googleClient='533019652567-04qijuju00odsnqtcrugu6kudvgu1aao.apps.googleusercontent.com'
const googleSlots=['gmail','drive','calendar']
const accounts=['','','']
const savedAccounts=googleSlots.map(()=>new Set())
const tabAccounts=googleSlots.map(()=>new Map())
const attempts=[0,0,0]
function clearGoogle(part='all'){
 if(part==='all'){
  savedAccounts.forEach(set=>set.clear())
  tabAccounts.forEach(map=>map.clear())
 }
 googleSlots.forEach((slot,n)=>{
  if(part!=='all'&&part!==slot)return
  attempts[n]++
  accounts[n]=''
  delete tokens[n+2]
  status(n+2,false)
  if(n===0)inboxRequest++
  if(n===1){bubble.hidden=true;roomResult=null}
  if(n===2)$('#agenda')?.dispatchEvent(new Event('calendar-reset'))
 })
 out.textContent=''
 summaryGoogle()
}
function summaryGoogle(){
 $('.sp-today')?.dispatchEvent(new Event('account'))
 const destinations=['https://mail.google.com/mail/','https://drive.google.com/drive/','https://calendar.google.com/calendar/r']
 googleSlots.forEach((slot,n)=>{
  const row=$('#google-'+slot)
  if(!row)return
  const address=accounts[n]
  const select=row.querySelector('select')
  const input=row.querySelector('input')
  const choices=[...new Set([address,...(syncSecret?savedAccounts[n]:tabAccounts[n].keys())].filter(Boolean))]
  const adding=row.dataset.add==='1'
  select.replaceChildren(...choices.map(email=>new Option(email,email)))
  if(!address)select.prepend(new Option('계정 선택',''))
  select.add(new Option('＋ 계정 추가','+'))
  select.value=address
  select.title=address
  select.hidden=adding||!choices.length
  input.hidden=!select.hidden
  const [start,stop]=row.querySelectorAll('button')
  start.textContent=input.hidden?(address&&!verified[n+2]?'재인증':'계정 추가'):'연결'
  stop.textContent=adding?'취소':'연결 해제'
  for(const button of [start,stop])button.setAttribute('aria-label',googleNames[n]+' '+button.textContent)
  stop.disabled=select.disabled||(!adding&&!address)
  const url=new URL(destinations[n])
  if(address)url.searchParams.set('authuser',address)
  const chooser=new URL('https://accounts.google.com/AccountChooser')
  chooser.searchParams.set('continue',url.href)
  row.querySelector('a').href=address?url.href:chooser.href
  if(!adding&&(!input.dataset.edited||input.value.toLowerCase()===address.toLowerCase())){input.value=address;delete input.dataset.edited}
  row.querySelector('output').textContent=input.dataset.edited?'변경 전 · '+(address||'미연결'):address?
   (verified[n+2]?'연결됨':'권한 확인 필요')+(tokens[n+2]==='server'?' · 서버':' · 현재 탭'):'미연결'
 })
 if($('#calStatus'))$('#calStatus').textContent=accounts[2]?accounts[2]+(verified[4]?' · 일정 조회 가능':' · 권한 확인 필요'):'일정 전용 계정을 따로 선택할 수 있습니다.'
 if($('#offCal'))$('#offCal').hidden=!accounts[2]
}
function connectInTab(n,input,start,message){
 const expected=input.value.trim().toLowerCase()
 if(!input.reportValidity())return
 if(!window.google?.accounts?.oauth2){message.textContent='Google 로그인 모듈을 확인하세요.';return}
 const id=++attempts[n]
 const fail=text=>{start.disabled=false;if(id===attempts[n])message.textContent=text}
 start.disabled=true
 message.textContent='Google 계정을 선택하세요.'
 try{
  google.accounts.oauth2.initTokenClient({
   client_id:googleClient,prompt:'select_account',include_granted_scopes:false,
   scope:'openid email '+scopes[n],...(expected?{login_hint:expected}:{}),
   error_callback:()=>fail('인증 창이 닫혔거나 차단되었습니다.'),
   callback:async result=>{
    if(id!==attempts[n])return
    const token=result.access_token
    if(!token||!google.accounts.oauth2.hasGrantedAllScopes(result,...scopes[n].split(' ')))return fail('Google 권한을 승인해 주세요.')
    try{
     const headers={Authorization:'Bearer '+token}
     const profile=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers})
     if(!profile.ok)throw Error()
     const {email,email_verified}=await profile.json()
     if(!email||email_verified!==true||expected&&email.toLowerCase()!==expected)return fail('입력한 이메일과 일치하는 계정을 선택하세요.')
     const check=await fetch([gmailURL,driveURL,calRoot+'?maxResults=1&fields=kind'][n],{headers})
     if(!check.ok)throw Error()
     if(id!==attempts[n])return
     delete input.dataset.edited
     if(input.closest('.sp-connections>div'))delete input.parentElement.dataset.add
     tabAccounts[n].set(email,token)
     clearGoogle(googleSlots[n])
     tokens[n+2]=token
     accounts[n]=email
     status(n+2,true)
     summaryGoogle()
     if(n===2)$('#today')?.click()
     setTimeout(()=>{
      if(tabAccounts[n].get(email)===token)tabAccounts[n].delete(email)
      if(tokens[n+2]===token)clearGoogle(googleSlots[n])
      else summaryGoogle()
     },Number(result.expires_in||3600)*1000)
    }catch{fail('계정과 Google 권한을 확인하세요.')}
    finally{start.disabled=false}
   }
  }).requestAccessToken()
 }catch{fail('Google 로그인 창을 열지 못했습니다.')}
}
function setupCalendar(){
 const start=$('#authCal'),msg=$('#calStatus')
 if(!start)return
 summaryGoogle()
 if(syncSecret){
  start.onclick=()=>mailPanel(true).then(()=>$('#google-calendar input').focus())
  $('#offCal').onclick=()=>disconnectGoogle('calendar',msg)
  return
 }
 btn('#offCal',()=>{tabAccounts[2].delete(accounts[2]);clearGoogle('calendar')})
 start.onclick=()=>connectInTab(2,document.createElement('input'),start,msg)
}
function googleConnections(){
 const group=document.createElement('div')
 group.className='sp-connections'
 panel.append(group)
 googleSlots.forEach((slot,n)=>{
  const row=document.createElement('div')
  row.id='google-'+slot
  const name=googleNames[n]
  row.innerHTML=`<a id="${slot}Link" target="_blank" rel="noopener noreferrer">${name} ↗</a>
   <output aria-live="polite"></output>
   <select aria-label="${name} 저장된 계정"></select>
   <input type="email" aria-label="${name} 계정" autocomplete="off" spellcheck="false" placeholder="name@gmail.com">
   <button type="button" aria-label="${name} 연결">연결</button>
   <button type="button" class="unlink" aria-label="${name} 연결 해제">연결 해제</button>`
  group.append(row)
  const input=row.querySelector('input'),message=row.querySelector('output')
  const [start,stop]=row.querySelectorAll('button')
  const picker=row.querySelector('select')
  function add(){
   row.dataset.add='1'
   input.value=''
   summaryGoogle()
   input.focus()
  }
  async function activate(email){
   delete input.dataset.edited
   delete row.dataset.add
   picker.disabled=start.disabled=stop.disabled=true
   message.textContent='전환 중…'
   try{
    if(syncSecret){
     if(email!==accounts[n])await googleSync({action:'switch',slot,email})
     await restoreGoogle()
    }else{
     const token=tabAccounts[n].get(email)
     if(!token)throw Error()
     clearGoogle(slot)
     tokens[n+2]=token
     accounts[n]=email
     status(n+2,true)
    }
    summaryGoogle()
   }catch{
    summaryGoogle()
    message.textContent='전환 실패 · 일괄 연결로 확인하세요.'
   }finally{picker.disabled=start.disabled=false;stop.disabled=!accounts[n]}
  }
  picker.onchange=()=>{
   if(picker.value==='+')return add()
   if(picker.value)activate(picker.value)
  }
  input.oninput=()=>{
   input.dataset.edited='1'
   message.textContent=accounts[n]?'현재 · '+accounts[n]:'미연결'
  }
  start.onclick=()=>{
   if(input.hidden&&(!accounts[n]||verified[n+2]))return add()
   const known=[...(syncSecret?savedAccounts[n]:tabAccounts[n].keys()),accounts[n]].find(email=>email&&email.toLowerCase()===input.value.trim().toLowerCase())
   if(known&&(known!==accounts[n]||verified[n+2]))return activate(known)
   if(!syncSecret)return connectInTab(n,input,start,message)
   input.required=true
   if(!input.reportValidity())return
   connectServer(slot,input,start,message)
  }
  stop.onclick=()=>{
   if(row.dataset.add){
    delete row.dataset.add
    delete input.dataset.edited
    return summaryGoogle()
   }
   if(tokens[n+2]==='server'){
    if(input.value.trim().toLowerCase()!==accounts[n].toLowerCase()&&!confirm(name+'의 기존 연결을 해제할까요?'))return
    delete input.dataset.edited
    return disconnectGoogle(slot,message)
   }
   delete input.dataset.edited
   tabAccounts[n].delete(accounts[n])
   clearGoogle(slot)
   start.disabled=false
  }
 })
 const note=document.createElement('p')
 note.setAttribute('role','status')
 note.textContent=syncSecret?'목록에서 선택하면 모든 기기에 사용할 계정이 바뀝니다. 연결 해제는 선택한 계정만 목록에서 삭제합니다.':'서버에 저장된 연결을 사용하려면 연결 설정에서 로그인하세요. 개별 연결은 현재 탭에만 적용됩니다.'
 const bulk=document.createElement('button')
 bulk.id='sp-connect-all'
 bulk.type='button'
 bulk.textContent='일괄 연결'
 $('#closeBtn').before(bulk)
 bulk.onclick=async()=>{
  bulk.disabled=true
  note.textContent='저장된 연결을 확인하고 있어요.'
  try{
   if(syncSecret)await restoreGoogle()
   else await resumeDevice()
   if(!syncSecret){
    note.textContent='기억된 기기 인증을 확인할 수 없어요. 설정 → 연결 설정에서 동기화 서버에 로그인해 주세요.'
    return
   }
   if(!group.isConnected)return
   for(const input of group.querySelectorAll('input')){
    delete input.dataset.edited
    delete input.parentElement.dataset.add
   }
   summaryGoogle()
   const missing=googleNames.filter((_,n)=>!accounts[n])
   const failed=googleNames.filter((_,n)=>accounts[n]&&!verified[n+2])
   note.textContent=[
    missing.length?'저장된 연결 없음 · '+missing.join(', '):'',
    failed.length?'연결 또는 Google 승인 확인 필요 · '+failed.join(', '):''
   ].filter(Boolean).join(' / ')||'세 서비스 모두 연결을 확인했어요.'
  }catch(error){
   note.textContent=error.status===403?'기기 인증이 만료됐어요. 연결 설정에서 다시 로그인해 주세요.':'서버 연결을 확인할 수 없어요. 잠시 후 다시 시도해 주세요.'
  }finally{bulk.disabled=false}
 }
 group.append(note)
 summaryGoogle()
}
const taskRoot='https://tasks.googleapis.com/tasks/v1/lists/@default/tasks'
const localDay=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
function parsePlan(text){
 const d=new Date(),weekly=/매주/.test(text)
 let day='',clock=''
 const dateToken=/(?:(\d{4})[-년]\s*)?(\d{1,2})[-월]\s*(\d{1,2})일?|오늘|내일|모레|(?:(이번\s*주|다음\s*주|매주)\s*)?([월화수목금토일])요일/
 let title=text.replace(dateToken,(token,y,m,n,week,weekday)=>{
  if(m){
   d.setFullYear(Number(y||d.getFullYear()),+m-1,+n)
   if(d.getMonth()!==m-1||d.getDate()!==+n)return token
  }else if(weekday){
   let delta='월화수목금토일'.indexOf(weekday)-(d.getDay()+6)%7
   if(week?.startsWith('다음')||(!week||week==='매주')&&delta<0)delta+=7
   d.setDate(d.getDate()+delta)
  }else d.setDate(d.getDate()+['오늘','내일','모레'].indexOf(token))
  day=localDay(d)
  return ''
 }).replace(/(?:오전|오후)?\s*\d{1,2}(?:시(?:\s*\d{1,2}분|\s*반)?|:\d{2})/,token=>{
  let [h,m=token.includes('반')?30:0]=token.match(/\d+/g).map(Number)
  if(h>23||m>59||(/오전|오후/.test(token)&&h>12))return token
  if(/오전|오후/.test(token))h=h%12+(token.includes('오후')?12:0)
  clock=String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')
  return ''
 }).trim().replace(/^(까지|에)\s+/,'').replace(/\s+(일정|할\s*일)?\s*(추가|등록)(해\s*줘)?$/,'').trim()
 return {title,day,clock,weekly}
}
async function scheduleCommand(task,text,draft){
 const view=task&&/할\s*일.*(조회|목록|보여|알려|확인)/.test(text)
 const email=accounts[2],token=tokens[4],zone=Intl.DateTimeFormat().resolvedOptions().timeZone
 const plan=parsePlan(text)
 show(view?'미완료 할 일':task?'Tasks · 할 일 확인':'Calendar · 일정 확인')
 const box=feedNode('div','','sp-plan')
 panel.append(box)
 const note=feedNode('p','','')
 note.setAttribute('role','status')
 const auth=feedButton(email?'Google 권한 다시 승인':'Google 연결',()=>{
  if(!email){mailPanel(true);return}
  const input=document.createElement('input')
  input.value=email
  input.hidden=true
  box.append(input)
  if(syncSecret)connectServer('calendar',input,auth,note)
  else connectInTab(2,input,auth,note)
 })
 const valid=()=>email===accounts[2]&&!!tokens[4]&&box.isConnected&&dlg.open
 if(!email||!token){
  box.append(feedNode('p','Google 통합 연결에서 캘린더 계정을 연결한 뒤 다시 요청하세요.',''),auth)
  return
 }
 box.append(feedNode('small',email+' · '+(task?'기본 목록 · 날짜만 저장':zone),''),note,auth)
 auth.hidden=false
 function fail(error){
  auth.hidden=false
  note.textContent=error.status===403?'Google 권한을 다시 승인한 뒤 요청하세요. Tasks는 Google Cloud에서 Tasks API도 켜져 있어야 합니다.':
   error.status===409?'연결 계정이 바뀌었습니다. 다시 확인하세요.':'처리 결과를 확인할 수 없습니다. 다시 시도하기 전에 Google에서 확인하세요.'
 }
 if(view){
  note.textContent='조회 중…'
  const query=new URLSearchParams({showCompleted:false,maxResults:100,fields:'items(title,due),nextPageToken'})
  const results=[]
  try{
   do{
    const page=await read(taskRoot+'?'+query,4)
    if(!valid())return
    results.push(...(page.items||[]).filter(t=>!plan.day||t.due?.slice(0,10)===plan.day))
    if(!page.nextPageToken)break
    query.set('pageToken',page.nextPageToken)
   }while(valid())
   note.textContent=(plan.day||'전체')+' · '+results.length+'건'
   for(const t of results)box.append(feedNode('div',(t.due?.slice(0,10)||'기한 없음')+' · '+t.title,'sp-cal-event'))
  }catch(e){fail(e)}
  return
 }
 const form=document.createElement('form')
 form.innerHTML='<label>제목<input name="summary" required maxlength="500"></label><label>날짜<input name="day" type="date" required></label>'+
  (task?'':'<label>시작 시간<input name="clock" type="time" required></label><label>소요 시간(분)<input type="number" name="minutes" value="60" min="1" max="1440" required></label><label><input type="checkbox" name="weekly"> 매주 같은 요일에 반복</label>')+
  '<button class="go" type="submit">확인 후 등록</button>'
 box.insertBefore(form,note)
 const fields=form.elements,save=form.querySelector('button')
 fields.summary.value=plan.title
 fields.day.value=plan.day
 if(!task){fields.clock.value=plan.clock;fields.weekly.checked=plan.weekly}
 if(task&&(plan.clock||plan.weekly))note.textContent='Tasks에는 반복이나 시간 없이 날짜만 등록됩니다.'
 form.onsubmit=async e=>{
  e.preventDefault()
  if(save.disabled)return
  if(!valid()){note.textContent='연결이 바뀌었습니다. 다시 요청하세요.';return}
  const title=fields.summary.value.trim()
  if(!title){fields.summary.focus();return}
  let data,body
  if(task){
   body=data={title,due:fields.day.value+'T00:00:00.000Z'}
  }else{
   const start=new Date(fields.day.value+'T'+fields.clock.value)
   const end=new Date(+start+Number(fields.minutes.value)*60000)
   data={title,start:start.toISOString(),end:end.toISOString(),zone,weekly:fields.weekly.checked}
   body={summary:title,start:{dateTime:data.start,timeZone:zone},end:{dateTime:data.end,timeZone:zone},...(data.weekly?{recurrence:['RRULE:FREQ=WEEKLY']}:{})}
  }
  save.disabled=true
  auth.hidden=true
  note.textContent='등록 중…'
  try{
   if(tokens[4]==='server')await googleSync({action:task?'createTask':'createEvent',service:4,email,data})
   else{
    const response=await fetch(task?taskRoot:calRoot,{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+tokens[4],'Content-Type':'application/json'},body:JSON.stringify(body)})
    if(!response.ok)throw Object.assign(Error(),{status:response.status})
   }
   if(!valid())return
   if(q.value===draft){q.value='';resizeQuery()}
   form.remove()
   note.textContent=title+' · 등록 완료'
   $('.sp-today')?.dispatchEvent(new Event('refresh'))
   box.append(feedButton(task?'할 일 보기':'캘린더 보기',()=>task?scheduleCommand(true,'할 일 목록',''):$('#calendar').click()))
  }catch(error){fail(error);save.disabled=false}
 }
}
const calTypes={event:'일정',task:'할 일',birthday:'생일',holiday:'공휴일'}
const calendarBase='https://www.googleapis.com/calendar/v3'
const tasksBase='https://tasks.googleapis.com/tasks/v1'
async function calendarPages(url,options,current){
 const params=new URLSearchParams(options),items=[]
 while(current()){
  const page=await read(url+'?'+params,4,url!==calRoot)
  if(!current())return []
  items.push(...(page.items||[]))
  if(!page.nextPageToken)break
  params.set('pageToken',page.nextPageToken)
 }
 return items
}
async function calendarSources(current,failed,taskIssues){
 const load=(url,fields,label)=>calendarPages(url,{fields:'items('+fields+'),nextPageToken',maxResults:100},current)
  .catch(error=>{
   failed.add(label)
   if(url.startsWith(tasksBase+'/'))taskIssues.add(error.taskHint||'할 일 목록 조회 실패')
   return []
  })
 const [calendars,lists]=await Promise.all([
  load(calendarBase+'/users/me/calendarList','id,summary,summaryOverride,primary,accessRole','캘린더 목록'),
  load(tasksBase+'/users/@me/lists','id,title','할 일 목록')
 ])
 const sources=[]
 for(const c of calendars){
  if(!c.id||c.primary||c.accessRole==='freeBusyReader')continue
  const kind=c.id.includes('#holiday@')?'holiday':c.id.includes('#contacts@')?'birthday':'event'
  sources.push({kind,label:c.summaryOverride||c.summary||calTypes[kind],url:calendarBase+'/calendars/'+encodeURIComponent(c.id)+'/events'})
 }
 for(const l of lists){
  sources.push({kind:'task',label:l.title||'할 일',url:tasksBase+'/lists/'+encodeURIComponent(l.id).replaceAll('%3D','=')+'/tasks'})
 }
 if(!lists.length)sources.push({kind:'task',label:'기본 할 일',url:taskRoot})
 return sources
}
const calButtons='<div class="row"><button class="go" id="authCal">캘린더 연결</button><button id="offCal">일정 연결 해제</button></div><p id="calStatus" role="status"></p>'
btn('#googleHub',()=>mailPanel(true))
btn('#handoff',async()=>{
 await ready;show('ChatGPT로 전달')
 panel.innerHTML='<p>개인 ChatGPT에서 같은 Google 계정의 Gmail, Drive, Calendar를 연결하세요. 아래 요청문을 복사해 ChatGPT에 붙여넣으면 됩니다. 인증 정보와 검색 결과는 전달하지 않습니다.</p><textarea id="brief" rows="5"></textarea><button id="copyBrief" class="go">요청문 복사</button><button id="openChat">ChatGPT 열기 ↗</button><p id="note"></p>'
 $('#brief').value=[prefs.common,prefs.rule0,q.value.trim()||'연결된 Gmail, Google Drive, Google Calendar에서 오늘 확인할 업무를 정리해 줘.'].filter(Boolean).join('\n\n')
 btn('#copyBrief',async()=>{try{await navigator.clipboard.writeText($('#brief').value);note('복사했습니다.')}catch{$('#brief').select();note('선택한 내용을 직접 복사하세요.')}})
 btn('#openChat',()=>window.open('https://chatgpt.com/','_blank','noopener,noreferrer'))
})
async function mailPanel(only=false){
 await ready;show(only?'Google 통합 연결':'Gmail')
 if(only)return googleConnections()
 panel.innerHTML=`<div class="sp-mail">
  <div class="sp-mail-actions">
   <button id="inboxTab" aria-pressed="true">받은편지함</button>
   <button id="writingTab" aria-pressed="false">작성 설정</button>
   <button id="mailConnect">Google 연결</button>
  </div>
  <div id="mailOverview">
   <div class="sp-mail-stats">
    <div>읽지 않은 메일<output id="unread"></output></div>
    <div>Google 저장공간<output id="quota"></output></div>
   </div>
   <div class="sp-mail-actions"><strong>최근 받은편지</strong><button id="search">메일 검색</button><button id="refresh">새로고침</button></div>
   <div id="sp-inbox" role="status"></div>
  </div>
  <div id="mailWriting" hidden><label>이메일 양식<select id="template"><option value="0">일반</option><option value="1">업무 요청</option><option value="2">회신</option><option value="3">직접 작성</option></select></label><div class="row"><label>말투<select id="tone"><option>정중하게</option><option>간결하게</option><option>친근하게</option></select></label><label>제목 접두어<input id="prefix"></label></div><label>본문<textarea rows="4" id="bodyText"></textarea></label><label>서명<input id="signature"></label><label>작성 규칙<textarea id="rules" placeholder="예: 일정과 요청 사항을 먼저 쓰기"></textarea></label><p id="reference"></p><div class="row"><button class="go" id="saveMail">양식 저장</button><button id="compose">Gmail 초안 열기 ↗</button></div><p id="note" role="status"></p>${hint}</div>
 </div>`
 function switchTab(writing){
  $('#mailOverview').hidden=writing
  $('#mailWriting').hidden=!writing
  $('#inboxTab').setAttribute('aria-pressed',String(!writing))
  $('#writingTab').setAttribute('aria-pressed',String(writing))
  panel.scrollTop=0
 }
 btn('#inboxTab',()=>switchTab(false))
 btn('#writingTab',()=>switchTab(true))
 btn('#mailConnect',()=>mailPanel(true))
 btn('#refresh',stats)
 btn('#search',()=>{dlg.close();select(2);focusCommand()})
 stats()
 const fields=['tone','prefix','bodyText','signature','rules'],picker=$('#template')
 const drafts=[['','안녕하세요.\n\n\n감사합니다.'],['[요청] ','안녕하세요.\n\n요청 사항\n희망 일정\n\n감사합니다.'],['Re: ','안녕하세요.\n보내주신 내용 확인했습니다.\n\n감사합니다.'],['','']].map(([prefix,bodyText],i)=>prefs['mail'+i]||{prefix,bodyText,tone:'정중하게'})
 let n=prefs.lastMail||0;picker.value=n
 function render(){for(const id of fields)$('#'+id).value=drafts[n][id]||''}
 render();picker.onchange=()=>{drafts[n]=values(fields);n=+picker.value;render();note('')}
 $('#reference').textContent=[prefs.common,prefs.rule2,'Gmail 초안에 제목 접두어, 본문, 서명이 들어갑니다. 말투와 작성 규칙은 참고용입니다.'].filter(Boolean).join('\n')
 btn('#saveMail',()=>persist({['mail'+n]:values(fields),lastMail:n}))
 btn('#compose',()=>{const f=values(fields);window.open('https://mail.google.com/mail/?view=cm&fs=1&'+new URLSearchParams({...(accounts[0]?{authuser:accounts[0]}:{}),su:f.prefix,body:[f.bodyText,f.signature].filter(Boolean).join('\n\n')}),'_blank','noopener,noreferrer')})
}
async function calendarRange(first,after,current){
 const time=d=>d.toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'})
 const date=d=>(d.getMonth()+1)+'월 '+d.getDate()+'일'
 const parse=v=>new Date(v?.dateTime||v?.date+'T00:00:00')
 const failed=new Set(),taskIssues=new Set(),all=[]
 const dates={timeMin:first.toISOString(),timeMax:after.toISOString(),singleEvents:true,orderBy:'startTime',maxResults:250,fields:'items(summary,start,end,eventType),nextPageToken'}
 const tasks={dueMin:localDay(first)+'T00:00:00.000Z',dueMax:localDay(after)+'T00:00:00.000Z',showAssigned:true,showCompleted:false,maxResults:100,fields:'items(title,due,status),nextPageToken'}
 let taskLists=0,taskErrors=0
 async function load(source){
  const task=source.kind==='task'
  try{
   const rows=await calendarPages(source.url,task?tasks:dates,current)
   if(task)taskLists++
   for(const event of rows){
    if(task&&(!event.due||event.status==='completed'))continue
    const start=task?parse({date:event.due.slice(0,10)}):parse(event.start)
    const end=task?new Date(start.getFullYear(),start.getMonth(),start.getDate()+1):parse(event.end)
    if(!Number.isFinite(+start)||start>=after||(task?start<first:end<=first))continue
    const last=new Date(end-1)
    const range=last>start&&last.toDateString()!==start.toDateString()?' – '+date(last):''
    const hours=task?'마감':event.start.date?'종일':time(start)+(end>start?' – '+time(end):'')
    const kind=event.eventType==='birthday'?'birthday':source.kind
    all.push({start,end:end>start?end:new Date(+start+1),hours,when:date(start)+range+' · '+hours,
     kind,title:(task?event.title:event.summary)||'제목 없음'})
   }
  }catch(error){
   if(task){
    taskErrors++
    if(error.taskHint)taskIssues.add(error.taskHint)
   }
   failed.add(source.label)
  }
 }
 const extras=calendarSources(current,failed,taskIssues)
 await load({kind:'event',label:'기본 캘린더',url:calRoot})
 const queue=await extras
 async function next(){
  while(current()&&queue.length)await load(queue.shift())
 }
 await Promise.all([next(),next(),next()])
 return {all,failed,taskIssues,taskLists,taskErrors}
}
function openGoogleCalendar(){
 side.classList.remove('open')
 const url=new URL('https://calendar.google.com/calendar/r')
 if(accounts[2])url.searchParams.set('authuser',accounts[2])
 window.open(url.href,'_blank','noopener,noreferrer')
}
btn('#calendar',openGoogleCalendar)
$('#calendar').title='Google Calendar 새 탭에서 열기'

function installToday(dashboard){
 const card=feedNode('button','','sp-today')
 card.type='button'
 card.title='Google Calendar 새 탭에서 열기'
 card.onclick=openGoogleCalendar
 const heading=feedNode('strong','오늘 일정 · 할 일 ↗','')
 const body=feedNode('span','','sp-today-items')
 card.append(heading,body)
 dashboard.append(card)
 let generation=0,last='',day=''
 async function refresh(force=false){
  const first=new Date()
  first.setHours(0,0,0,0)
  day=localDay(first)
  const account=accounts[2]
  const stamp=day+'|'+account+'|'+attempts[2]
  if(!tokens[4]||dashboard.hidden){
   generation++
   last=''
   body.textContent='Calendar를 연결하면 오늘 일정과 할 일이 표시돼요.'
   return
  }
  if(!force&&stamp===last)return
  last=stamp
  const id=++generation
  const current=()=>generation===id&&account===accounts[2]&&!!tokens[4]&&!dashboard.hidden
  const after=new Date(first)
  after.setDate(after.getDate()+1)
  body.textContent='오늘 일정 확인 중…'
  const {all,failed}=await calendarRange(first,after,current)
  if(!current())return
  const events=all.filter(x=>x.kind!=='task').sort((a,b)=>a.start-b.start)
  const tasks=all.filter(x=>x.kind==='task')
  body.replaceChildren()
  for(const [name,items] of [['일정',events],['할 일',tasks]]){
   const group=feedNode('span','','sp-today-group')
   group.append(feedNode('b',name+' '+items.length,''))
   for(const item of items.slice(0,2)){
    const line=feedNode('span',(item.kind==='task'?'□ ':item.hours+'  ')+item.title,'')
    line.title=line.textContent
    group.append(line)
   }
   if(!items.length)group.append(feedNode('span',failed.size?'조회 결과 없음':'없음',''))
   body.append(group)
  }
  if(failed.size)body.append(feedNode('small','일부 조회 실패 · Google Calendar에서 확인',''))
 }
 card.addEventListener('refresh',()=>refresh(true))
 card.addEventListener('account',()=>refresh())
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh(true)})
 setInterval(()=>{if(!document.hidden&&day!==localDay(new Date()))refresh()},60000)
 return refresh
}

function openInternalCalendar(){
 show('캘린더',true)
 const month=new Date()
 month.setDate(1)
 panel.innerHTML=`<div class="sp-calendar"><div>
 <div class="sp-cal-tools"><button id="prev" aria-label="이전 달">‹</button><output id="month"></output><button id="next" aria-label="다음 달">›</button><input id="glassLevel" aria-label="달력 투명도" type="range" min="0" max="90" value="62"><button id="today">오늘</button></div>
 <div class="sp-filters" aria-label="달력 필터"></div><small id="taskReport" role="status"></small><div class="sp-month-grid"></div></div>
 <div class="sp-cal-events month-view"><div class="sp-cal-tools"><strong></strong><button id="allDates">닫기</button></div>
 <div id="agenda" aria-live="polite"></div><p id="calNotice" role="status"></p>${calButtons}<small>구독 캘린더 및 마감일이 있는 미완료 할 일 · 기기 시간 기준</small></div>
 <div class="sp-cal-tip" popover="manual" hidden></div></div>`
 const grid=$('.sp-month-grid'),side=$('.sp-cal-events'),agenda=$('#agenda'),tip=$('.sp-cal-tip')
 const star=$('.sp-brand-star')?.textContent.match(/[✦✧★☆✴✶✷✸✹✺✵✯✰⋆⭐]/u)?.[0]||'✦'
 const enabled=new Set(Object.keys(calTypes)),filters=$('.sp-filters'),notice=$('#calNotice')
 for(const [kind,label] of Object.entries(calTypes)){
  const b=feedNode('button',label,'cal-'+kind)
  b.prepend(feedNode('em',star,''))
  b.dataset.kind=kind
  b.setAttribute('aria-pressed','true')
  filters.append(b)
 }
 const report=$('#taskReport')
 const slider=$('#glassLevel')
 slider.value=localStorage.getItem('sp-calendar-transparency')||'62'
 slider.oninput=()=>{
  dlg.style.setProperty('--cal-alpha',String(1-slider.value/100))
  slider.title='달력 투명도 '+slider.value+'%'
  slider.setAttribute('aria-valuetext',slider.title)
 }
 slider.onchange=()=>localStorage.setItem('sp-calendar-transparency',slider.value)
 slider.oninput()
 const date=d=>(d.getMonth()+1)+'월 '+d.getDate()+'일'
 function list(node,items){
  node.replaceChildren()
  for(const item of items){
   const row=feedNode('div','','sp-cal-event')
   row.append(feedNode('b',node===tip?item.hours:item.when,'cal-'+item.kind),document.createTextNode(item.title))
   node.append(row)
  }
 }
 let hover
 function hide(){
  hover?.abort()
  hover=null
  if(tip.hidePopover&&tip.matches(':popover-open'))tip.hidePopover()
  tip.hidden=true
  tip.replaceChildren()
 }
 function preview(e,items){
  if(e.pointerType!=='mouse')return
  hide()
  const star=e.currentTarget
  hover=new AbortController()
  const options={capture:true,signal:hover.signal}
  window.addEventListener('pointermove',event=>{
   if(!star.contains(event.target))hide()
  },options)
  for(const name of ['blur','scroll','resize','pointercancel','pointerdown'])window.addEventListener(name,hide,options)
  dlg.addEventListener('sp-leave',hide,options)
  document.addEventListener('visibilitychange',hide,options)
  list(tip,items.slice(0,8))
  tip.hidden=false
  tip.showPopover?.()
  const more=feedNode('small','','')
  tip.append(more)
  let shown=tip.childElementCount-1
  while(shown>1){
   more.textContent=shown<items.length?'외 '+(items.length-shown)+'건 · 날짜 클릭':''
   if(tip.scrollHeight<=tip.clientHeight)break
   tip.children[--shown].remove()
  }
  if(shown===1&&items.length>1)more.textContent='외 '+(items.length-1)+'건 · 날짜 클릭'
  tip.style.left=Math.max(6,Math.min(innerWidth-tip.offsetWidth-6,e.clientX+12))+'px'
  tip.style.top=Math.max(6,e.clientY+tip.offsetHeight+14<innerHeight?e.clientY+12:e.clientY-tip.offsetHeight-12)+'px'
 }
 let version=0
 async function render(){
  hide()
  const request=++version,y=month.getFullYear(),m=month.getMonth(),now=new Date()
  const current=()=>grid.isConnected&&request===version
  const days=new Date(y,m+1,0).getDate(),buttons=[],items=[]
  let selected=0,message=tokens[4]?'일정 조회 중…':'Google Calendar 연결 필요'
  function select(day){
   selected=day
   side.classList.toggle('month-view',!day)
   side.querySelector('strong').textContent=day?date(new Date(y,m,day)):'이번 달 일정'
   $('#allDates').hidden=!day
   buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i+1===day)))
   agenda.classList.toggle('has-events',items.length>0)
   list(agenda,day?onDay(day):items)
   if(!agenda.childElementCount)agenda.textContent=message||'등록된 일정이 없습니다.'
  }
  function onDay(day){
   return items.filter(i=>i.start<new Date(y,m,day+1)&&i.end>new Date(y,m,day))
  }
  $('#allDates').onclick=()=>select(0)
  $('#month').textContent=y+'년 '+(m+1)+'월'
  grid.replaceChildren()
  for(const name of '일월화수목금토')grid.append(feedNode('div',name,''))
  for(let i=0;i<Math.ceil((month.getDay()+days)/7)*7;i++){
   const day=i-month.getDay()+1
   if(day<1||day>days){grid.append(feedNode('div','','sp-blank'));continue}
   const b=feedNode('button',day,'')
   if(new Date(y,m,day).toDateString()===now.toDateString())b.setAttribute('aria-current','date')
   b.onclick=()=>{hide();select(selected===day?0:day)}
   buttons.push(b)
   grid.append(b)
  }
  select(0)
  setupCalendar()
  $('#authCal').textContent='캘린더 연결'
  filters.onclick=null
  notice.textContent=''
  report.textContent=tokens[4]?'할 일 조회 중…':'Calendar 계정을 연결해 주세요.'
  if(!tokens[4])return
  const start=$('#authCal')
  start.textContent='Google 권한 다시 승인'
  start.onclick=()=>{
   const input=document.createElement('input')
   input.hidden=true
   input.value=accounts[2]
   start.parentElement.append(input)
   if(syncSecret)connectServer('calendar',input,start,$('#calStatus'))
   else connectInTab(2,input,start,$('#calStatus'))
  }
  const first=new Date(y,m,1),after=new Date(y,m+1,1)
  const {all,failed,taskIssues,taskLists,taskErrors}=await calendarRange(first,after,current)
  if(!current())return
  function paint(){
   hide()
   items.length=0
   for(const item of all)if(enabled.has(item.kind))items.push(item)
   items.sort((a,b)=>a.start-b.start)
   buttons.forEach((b,i)=>{
    b.querySelector('.sp-dot')?.remove()
    b.removeAttribute('aria-label')
    const entries=onDay(i+1)
    if(!entries.length)return
    const kinds=Object.keys(calTypes).filter(kind=>entries.some(item=>item.kind===kind))
    b.setAttribute('aria-label',(i+1)+'일 '+kinds.map(k=>calTypes[k]).join(', ')+' '+entries.length+'건')
    const ns='http://www.w3.org/2000/svg'
    const dot=document.createElementNS(ns,'svg')
    dot.setAttribute('class','sp-dot')
    dot.setAttribute('aria-hidden','true')
    dot.setAttribute('viewBox','0 0 '+(20*kinds.length)+' 20')
    dot.style.setProperty('--stars',kinds.length)
    kinds.forEach((kind,index)=>{
     const mark=document.createElementNS(ns,'path')
     mark.setAttribute('class','cal-'+kind)
     mark.setAttribute('transform','translate('+20*index+' 0)')
     mark.setAttribute('d','M10 1Q12 8 19 10Q12 12 10 19Q8 12 1 10Q8 8 10 1Z')
     dot.append(mark)
    })
    dot.onpointerenter=e=>preview(e,entries)
    dot.onpointerleave=dot.onmouseleave=hide
    b.append(dot)
   })
   select(selected)
  }
  filters.onclick=e=>{
   const b=e.target.closest('button')
   if(!b)return
   const kind=b.dataset.kind
   if(enabled.has(kind))enabled.delete(kind)
   else enabled.add(kind)
   b.setAttribute('aria-pressed',String(enabled.has(kind)))
   paint()
  }
  message=failed.size?'표시할 항목이 없습니다. 일부 조회 실패':''
  summaryGoogle()
  const count=all.filter(item=>item.kind==='task').length
  report.textContent=[taskLists?'목록 '+taskLists+'개 · 이번 달 미완료 할 일 '+count+'건':'할 일 목록을 읽지 못했습니다.',
   taskErrors?'실패 '+taskErrors+'개':'',...taskIssues].filter(Boolean).join(' · ')
  notice.textContent=failed.size?'조회 실패 · '+[...failed].join(', '):''
  paint()
 }
 const refresh=()=>{
  if(!document.hidden&&grid.isConnected&&tokens[4])render()
 }
 document.addEventListener('visibilitychange',refresh)
 dlg.addEventListener('sp-leave',()=>document.removeEventListener('visibilitychange',refresh),{once:true})
 agenda.addEventListener('calendar-reset',render)
 btn('#prev',()=>{month.setMonth(month.getMonth()-1);render()})
 btn('#next',()=>{month.setMonth(month.getMonth()+1);render()})
 btn('#today',()=>{const now=new Date();month.setFullYear(now.getFullYear(),now.getMonth(),1);render()})
 render()
}
async function archiveFile(file){
 const info=encode.encode(JSON.stringify({name:file.name,type:file.type}))
 await record('put',await seal(await new Blob([info,'\n',file]).arrayBuffer()),'file-'+Date.now()+'-'+crypto.randomUUID())
}
async function getFile(id){
 const raw=new Uint8Array(await openRecord(await record('get',id))),idx=raw.indexOf(10)
 const meta=JSON.parse(decode.decode(raw.slice(0,idx)))
 return new File([raw.slice(idx+1)],meta.name,{type:meta.type})
}
btn('#archive',async()=>{
 show('아카이브',true)
 panel.innerHTML='<p>PDF, Excel, JPG, PNG 파일을 보관합니다. 생성 파일 자동 저장은 파일 생성 기능과 함께 연결할 예정입니다.</p><label>파일 추가<input id="upload" type="file" multiple accept=".pdf,.xls,.xlsx,.jpg,.jpeg,.png"></label><p id="note" role="status"></p><div id="files"></div>'+hint
 const list=$('#files')
 async function refresh(){
 list.replaceChildren()
 try{
 const ids=(await record('getAllKeys')).filter(k=>k.startsWith('file-')).reverse()
 if(!ids.length)list.textContent='보관된 파일이 없습니다.'
 for(const id of ids){
 const file=await getFile(id),row=document.createElement('div'),download=document.createElement('button'),del=document.createElement('button')
 row.className='row';download.textContent='↓ '+file.name+' · '+Math.ceil(file.size/1024)+' KB'
 download.onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
 del.textContent='삭제';del.style.flex='none';del.onclick=async()=>{if(confirm(file.name+' 파일을 아카이브에서 삭제할까요?')){await record('delete',id);refresh()}}
 row.append(download,del);list.append(row)
 }
 }catch{note('파일을 읽을 수 없습니다. 저장 권한을 확인하세요.')}
 }
 $('#upload').onchange=async function(){
 try{for(const file of this.files){if(!/\.(pdf|xlsx?|jpe?g|png)$/i.test(file.name))throw Error();await archiveFile(file)}note('저장했습니다.')}
 catch{note('파일 형식과 브라우저 여유 공간을 확인하세요.')}
 this.value='';refresh()
 }
 refresh()
})

function resizeQuery(){q.style.height='46px';q.style.height=Math.min(94,Math.max(46,q.scrollHeight+2))+'px'}
q.oninput=resizeQuery
q.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){e.preventDefault();if(!$('#run').disabled)q.closest('form').requestSubmit()}}
window.addEventListener('resize',resizeQuery)


const syncOriginKey = 'starport-google-sync-origin'
const officialSyncOrigin = 'https://starport-google-sync.borntobecoolness.workers.dev'
const deviceKey = 'google-device-session-v1'
let syncOrigin = localStorage.getItem(syncOriginKey) || officialSyncOrigin
let syncSecret = ''
let syncGeneration = 0

async function googleSync(payload) {
 const response = await fetch(syncOrigin, {
  method:'POST', redirect:'error',
  headers:{Authorization:'Bearer '+syncSecret,'Content-Type':'application/json'},
  body:JSON.stringify(payload)
 })
 if(!response.ok&&payload.action==='read'&&payload.target?.startsWith(tasksBase+'/'))throw await taskFailure(response)
 if(!response.ok) throw Object.assign(new Error('Google 동기화 요청 실패 ('+response.status+')'),{status:response.status})
 return response.json()
}

async function restoreGoogle(login=false) {
 const generation = ++syncGeneration
 const links = await googleSync({action:'status',includeSaved:true,login:login===true})
 if(generation !== syncGeneration) return
 googleSlots.forEach((slot,n)=>{
  savedAccounts[n]=new Set(links.filter(item=>item.slot===slot&&item.inactive).map(item=>item.email))
  const link=links.find(item=>item.slot===slot&&!item.inactive)||(n<2&&links.find(item=>item.slot==='mail'))
  clearGoogle(slot)
  if(!link)return
  accounts[n]=link.email
  tokens[n+2]='server'
 })
 summaryGoogle()
 await Promise.allSettled([verifyGoogle(2),verifyGoogle(3),tokens[4] && read(calRoot+'?maxResults=1',4)])
 if(generation===syncGeneration){
  summaryGoogle()
  if($('#unread'))stats()
  $('.songbook')?.dispatchEvent(new Event('song-refresh'))
  if(tokens[4])$('#agenda')?.dispatchEvent(new Event('calendar-reset'))
 }
}

async function disconnectGoogle(slot,message){
 try{
  await googleSync({action:'disconnect',slot,email:accounts[googleSlots.indexOf(slot)]})
  clearGoogle(slot)
  await restoreGoogle()
 }catch(error){message.textContent=error.message}
}
async function connectServer(slot,input,start,message){
 const popup=window.open('about:blank','_blank')
 if(!popup){message.textContent='Google 로그인 팝업을 허용해 주세요.';return}
 popup.opener=null
 const email=input.value.trim().toLowerCase()
 const epoch=deviceEpoch
 start.disabled=true
 try{
  const {url}=await googleSync({action:'connect',slot,email})
  if(new URL(url).origin!=='https://accounts.google.com')throw Error('Google 로그인 주소를 확인하세요.')
  popup.location.replace(url)
  message.textContent='승인 후 인증 창을 닫아 주세요.'
  const deadline=Date.now()+600000
  const poll=setInterval(async()=>{
   if(!popup.closed&&Date.now()<deadline&&epoch===deviceEpoch)return
   clearInterval(poll)
   if(epoch!==deviceEpoch||!syncSecret)return
   try{
    await restoreGoogle()
    const account=accounts[googleSlots.indexOf(slot)]
    if(account.toLowerCase()!==email)message.textContent='계정 변경이 확인되지 않았습니다.'
    else if(input.value.trim().toLowerCase()===email){
     delete input.dataset.edited
     delete input.parentElement.dataset.add
     summaryGoogle()
    }
   }catch(error){message.textContent=error.message}
  },1000)
 }catch(error){popup.close();message.textContent=error.message}
 finally{start.disabled=false}
}
function focusCommand(){
 const shell=q.closest('.sp-composer')
 if(shell&&(matchMedia('(max-width: 768px)').matches||dlg.matches('.sp-page[open]'))){
  shell.classList.add('sp-writing')
  resizeQuery()
 }
 q.focus()
}

async function openSecurity(){
 show('보안 센터',true)
 const host=document.createElement('div')
 panel.append(host)
 dlg.addEventListener('sp-leave',()=>host.remove(),{once:true})
 try{
  const {securityCenter}=await import('./security.mjs?v=4')
  if(!host.isConnected)return
  securityCenter(host,async(payload,password)=>{
   if(syncOrigin!==officialSyncOrigin||!syncSecret)throw Object.assign(new Error(),{status:403})
   if(payload.action==='security')return googleSync(payload)
   if(payload.action!=='revokeDevice'||!password)throw Error()
   const response=await fetch(officialSyncOrigin,{method:'POST',redirect:'error',
    headers:{Authorization:'Bearer '+password,'Content-Type':'application/json'},body:JSON.stringify(payload)})
   if(!response.ok)throw Object.assign(new Error(),{status:response.status})
   return response.json()
  },()=>$('#settings').click(),async()=>{await forgetDevice();if(host.isConnected)$('#home').click()})
 }catch{host.textContent='보안 센터를 불러올 수 없습니다.'}
}
function musicService(){
 const connected=()=>syncOrigin===officialSyncOrigin&&!!syncSecret
 const drive=()=>connected()&&tokens[3]==='server'?accounts[1]:''
 async function request(payload){
  if(!connected())throw Error('login')
  return googleSync(payload)
 }
 async function media(email,id,file){
  if(!email||drive()!==email)throw Error('drive')
  const headers={Authorization:'Bearer '+syncSecret}
  if(file){
   headers['X-Song-Name']=encodeURIComponent(file.name)
   headers['X-Drive-Account']=encodeURIComponent(email)
   headers['Content-Type']=file.type
  }else headers['Content-Type']='application/json'
  const response=await fetch(officialSyncOrigin,{method:'POST',redirect:'error',headers,
   body:file||JSON.stringify({action:'songAudio',email,id,service:3})})
  if(!response.ok)throw Object.assign(Error('media'),{status:response.status})
  if(email!==drive())throw Error('drive')
  return file?response.json():response.blob()
 }
 return {connected,drive,request,media,
  authorize(button,note){
   if(!connected())return $('#settings').click()
   if(!drive())return mailPanel(true)
   const input=document.createElement('input')
   input.hidden=true
   input.value=drive()
   button.parentElement.append(input)
   return connectServer('drive',input,button,note)
  }
 }
}
async function openChorder(){
 show('작곡 · CHORDER',true)
 const host=feedNode('div','','sp-chorder')
 panel.append(host)
 const controller=new AbortController()
 dlg.addEventListener('sp-leave',()=>controller.abort(),{once:true})
 try{
  const {mountChorder}=await import('./chorder.mjs?v=116dd14')
  if(!controller.signal.aborted)await mountChorder(host,controller.signal,{record,seal,openRecord,service:musicService()})
 }catch{
  host.replaceWith(feedNode('p','CHORDER를 열지 못했습니다. 저장소와 연결 상태를 확인하세요.'))
 }
}
async function openMusic(){
 show('작곡 · 메모',true)
 const host=feedNode('div','','songbook')
 panel.append(host)
 const controller=new AbortController()
 dlg.addEventListener('sp-leave',()=>controller.abort(),{once:true})
 try{
  const {mountSongs}=await import('./music.mjs?v=021c8c0')
  if(!controller.signal.aborted)await mountSongs(host,dlg.querySelector('.sp-dialog-bar'),controller.signal,{db,record,seal,openRecord,service:musicService()})
 }catch{host.textContent='작곡 메모를 열지 못했습니다. 이 브라우저의 저장소와 연결 상태를 확인하세요.'}
}
function openFinance(direct=false){
 show('가계부',!direct)
 dlg.classList.add('sp-finance')
 const container=document.createElement('div')
 panel.append(container)
 if(direct)dlg.addEventListener('close',()=>container.remove(),{once:true})
 async function ledger(){
  if(container.childElementCount)return
  const mount=document.createElement('div')
  container.replaceChildren(mount)
  try{
   const {openLedger}=await import('./finance.mjs?v=31946cb')
   if(mount.isConnected)await openLedger(mount,()=>syncOrigin===officialSyncOrigin?syncSecret:'')
  }catch{container.textContent='금융 화면을 불러올 수 없습니다.'}
 }
 if(direct)return ledger()
 const title=dlg.querySelector('h2')
 title.replaceChildren()
 for(const label of ['금융','가계부']){
  const tab=document.createElement('button')
  tab.type='button'
  tab.textContent=label
  tab.setAttribute('aria-pressed',String(label==='금융'))
  tab.onclick=()=>{
   for(const item of title.children)item.setAttribute('aria-pressed',String(item===tab))
   container.hidden=label==='금융'
   if(!container.hidden)ledger()
  }
  title.append(tab)
 }
 container.hidden=true
}
function installCommands(shell){
 const mobile=matchMedia('(max-width: 768px)')
 const dock=document.createElement('div')
 dock.id='sp-actions'
 dock.innerHTML=`
  <button type="button" aria-label="빠른 메뉴 열기" aria-expanded="false" aria-controls="sp-choices">
   <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 4v16M4 12h16"/></svg>
  </button>
  <div id="sp-choices" hidden>
   <button type="button"><svg viewBox="0 0 24 24"><path d="M4 5l7 7-7 7m9-1h7"/></svg>명령문</button>
   <button type="button"><svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 3v18m4-12h4m-4 4h3"/></svg>가계부</button>
  </div>`
 const [fab,choices]=dock.children
 const close=document.createElement('button')
 close.type='button'
 close.id='sp-fold'
 close.textContent='⌄ 접기'
 close.setAttribute('aria-label','명령문 입력창 접기')
 shell.append(close)
 const promptButton=document.createElement('button')
 promptButton.type='button'
 promptButton.id='sp-prompt'
 promptButton.setAttribute('aria-label','명령문 입력창 열기')
 promptButton.innerHTML='<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z M6 9l3 3-3 3m6 0h5"/></svg>'
 promptButton.onclick=focusCommand
 document.body.append(dock,promptButton)
 function expand(active){
  choices.hidden=!active
  fab.setAttribute('aria-expanded',String(active))
  fab.setAttribute('aria-label',active?'빠른 메뉴 닫기':'빠른 메뉴 열기')
 }
 function fold(){
  shell.classList.remove('sp-writing')
  expand(false)
  const button=mobile.matches?fab:promptButton
  button.focus({preventScroll:true})
 }
 fab.onclick=()=>expand(choices.hidden)
 close.onclick=fold
 choices.firstElementChild.onclick=()=>{
  expand(false)
  focusCommand()
 }
 choices.lastElementChild.onclick=()=>{
  expand(false)
  fab.focus()
  openFinance(true)
 }
 document.addEventListener('pointerdown',event=>{
  if(!choices.hidden&&!dock.contains(event.target))expand(false)
 })
 document.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||document.querySelector(':modal')||event.isComposing)return
  if(!choices.hidden||shell.classList.contains('sp-writing'))fold()
 })
 mobile.addEventListener('change',()=>{
  expand(false)
  shell.classList.remove('sp-writing')
  if(!mobile.matches)resizeQuery()
 })
 // Keep the input above the on-screen keyboard when only the visual viewport shrinks.
 function positionComposer(){
  if(!mobile.matches)return
  const view=window.visualViewport
  const offset=Math.max(0,window.innerHeight-view.height-view.offsetTop)
  shell.style.setProperty('--sp-keyboard',offset+'px')
 }
 if(window.visualViewport){
  visualViewport.addEventListener('resize',positionComposer)
  visualViewport.addEventListener('scroll',positionComposer)
  positionComposer()
 }
}

function installSidebarDesign() {
 side.classList.add('starport-sidebar')
 // The locked page supplies the original wordmark and composer markup.
 const wordmark=[...side.querySelectorAll('*')].find(el=>
  [...el.childNodes].some(node=>node.nodeType===Node.TEXT_NODE&&/STARPORT/i.test(node.data)&&!(/Studio/i.test(node.data))))
 if(wordmark){
  wordmark.classList.add('sp-wordmark')
  const brand=wordmark.closest('header,.brand,.logo')||wordmark.parentElement
  const walker=document.createTreeWalker(brand,NodeFilter.SHOW_TEXT)
  for(let node=walker.nextNode();node;node=walker.nextNode()){
   if(brand===side&&!wordmark.contains(node)&&!wordmark.previousElementSibling?.contains(node))continue
   const match=/[✦✧★☆✴✶✷✸✹✺✵✯✰⋆⭐]/u.exec(node.data)
   if(!match)continue
   if(node.data.trim()===match[0]){
    node.parentElement.classList.add('sp-brand-star')
    break
   }
   const star=node.splitText(match.index)
   star.splitText(match[0].length)
   const mark=document.createElement('span')
   mark.className='sp-brand-star sp-inline-star'
   star.replaceWith(mark)
   mark.append(star)
   break
  }
 }
 const form=$('#query').closest('form')
 if(form){
  let shell=form
  while(shell.parentElement&&!shell.parentElement.matches('body,main,html')&&
    !shell.parentElement.querySelector('aside,.sp-dashboard,section,header')){
   shell=shell.parentElement
  }
  shell.classList.add('sp-composer')
  installCommands(shell)
 }
 const buttons=[...side.querySelectorAll('button:not([aria-haspopup]):not(#sp-music-toggle)')]
 function highlight(selected) {
  for(const button of buttons) {
   button.classList.toggle('sidebar-selected',button===selected)
   if(button===selected)button.setAttribute('aria-current','true')
   else button.removeAttribute('aria-current')
  }
 }
 highlight($('#home'))
 side.addEventListener('click',event=>{
  const button=event.target.closest('button')
  if(buttons.includes(button))highlight(button)
 })
}

let deviceEpoch=0, renewing=false, lastRenewal=0, retryTimer, failures=0
const isDevice=()=>syncOrigin===officialSyncOrigin&&syncSecret.startsWith('device.')
async function forgetDevice(){
 deviceEpoch++
 clearTimeout(retryTimer)
 const revoke=isDevice()?googleSync({action:'forget'}).then(()=>true,e=>e.status===403):null
 syncGeneration++
 syncSecret=''
 clearGoogle()
 summaryGoogle()
 await record('delete',deviceKey)
 if(revoke&&!await revoke)throw new Error('이 브라우저에서 로그아웃했지만 서버 해제는 확인하지 못했어요.')
}

async function resumeDevice(){
 if(renewing||syncSecret&&!isDevice())return
 const epoch=deviceEpoch
 renewing=true
 try{
  const blob=await record('get',deviceKey)
  if(!blob||epoch!==deviceEpoch)return
  const saved=JSON.parse(new TextDecoder().decode(await openRecord(blob)))
  if(epoch!==deviceEpoch||typeof saved.session!=='string'||!saved.session.startsWith('device.'))return
  const restore=!syncSecret||failures>0||syncSecret!==saved.session
  syncOrigin=officialSyncOrigin
  syncSecret=saved.session
  // The server decides expiry, including extensions from other tabs.
  const {expires}=await googleSync({action:'renew',opening:restore})
  if(epoch!==deviceEpoch)return
  if(!Number.isFinite(expires))throw new Error('기기 인증 확인 실패')
  // The credential stays stable. Avoid rewriting the vault during logout.
  if(restore)await restoreGoogle()
  if(epoch!==deviceEpoch)return
  failures=0
  clearTimeout(retryTimer)
  lastRenewal=Date.now()
  if($('#syncMsg'))$('#syncMsg').textContent='동기화 서버 연결됨'
 }catch(error){
  if(epoch!==deviceEpoch)return
  if(error.status===403){
   syncGeneration++
   syncSecret=''
   clearGoogle()
   summaryGoogle()
   await record('delete',deviceKey)
   if($('#syncMsg'))$('#syncMsg').textContent='기기 인증이 만료되었어요. 다시 로그인해 주세요.'
  }else{
   if($('#syncMsg'))$('#syncMsg').textContent='동기화 연결을 다시 시도하고 있어요.'
   clearTimeout(retryTimer)
   if(++failures<=4)retryTimer=setTimeout(()=>resumeDevice(),2000*2**(failures-1))
  }
 }finally{renewing=false}
}
function renewOnUse(event){
 if(!event.isTrusted||!isDevice()||Date.now()-lastRenewal<60000)return
 resumeDevice()
}
for(const type of ['pointerdown','keydown','wheel'])document.addEventListener(type,renewOnUse,{capture:true,passive:true})
window.addEventListener('online',()=>{if(failures)resumeDevice()})
resumeDevice()



function workspaceBounds(){
 const bounds=side.getBoundingClientRect()
 const left=Math.max(12,Math.ceil(bounds.right)+12)
 return {left,width:Math.max(0,document.documentElement.clientWidth-left-12)}
}
function installWorkDashboard(){
 const wall=document.createElement('div')
 wall.className='sp-wall'
 wall.setAttribute('aria-hidden','true')
 document.body.prepend(wall)
 let wallpaperUrl=''
 const wallpaperKey='starport-wallpaper-v1'
 function paintWallpaper(file){
  if(wallpaperUrl)URL.revokeObjectURL(wallpaperUrl)
  wallpaperUrl=file?URL.createObjectURL(file):''
  wall.style.backgroundImage=wallpaperUrl?'url("'+wallpaperUrl+'")':''
  document.body.classList.toggle('starport-glass',modeActive||Boolean(wallpaperUrl))
 }
 function createButton(text,action){
  const button=document.createElement('button')
  button.type='button'
  button.textContent=text
  button.onclick=action
  return button
 }
 const roomsSection=$('main section')||$('section')
 const dashboard=document.createElement('div')
 dashboard.className='sp-dashboard'
 dashboard.hidden=true
 const heading=document.createElement('h1')
 heading.textContent='DASHBOARD'
 // The office label can be a bare text node in the original header.
 for(const header of document.querySelectorAll('main header,body > header')){
  const walker=document.createTreeWalker(header,NodeFilter.SHOW_TEXT)
  const labels=[]
  while(walker.nextNode()){
   if(/^(오피스\s*홈|office\s*home)$/i.test(walker.currentNode.textContent.trim()))labels.push(walker.currentNode)
  }
  for(const label of labels){
   const span=document.createElement('span')
   span.className='sp-office-label'
   label.replaceWith(span)
   span.append(label)
  }
 }
 const grid=document.createElement('div')
 grid.className='sp-card-grid'
 const items=[
  ['✧','ChatGPT','업무 검토 · 초안 작성',()=>side.querySelector('[data-i="0"]').click()],
  ['∞','MUSE','아이디어 · 음악 작업',()=>side.querySelector('[data-i="1"]').click()],
  ['✉','Gmail','받은편지함 · 메일 양식',()=>side.querySelector('[data-i="2"]').click()],
  ['△','Google Drive','파일 찾기 · 자료 보관',()=>side.querySelector('[data-i="3"]').click()],
  ['▦','대회의실','회의 공간 · 일정 확인',()=>roomsSection.lastElementChild.click()]
 ]
 for(const [icon,label,subtitle,action] of items){
  const card=createButton('',action)
  card.className='sp-card'
  for(const [tag,value] of [['i',icon],['strong',label],['span',subtitle]]){
   const node=document.createElement(tag)
   node.textContent=value
   card.append(node)
  }
  grid.append(card)
 }
 grid.prepend(createClock())
 dashboard.append(heading,grid)
 const refreshToday=installToday(dashboard)
 roomsSection.before(dashboard)
 let modeActive=false
 const toggle=createButton('대시보드 모드',()=>setMode(!modeActive))
 toggle.className='sp-switch'
 toggle.setAttribute('role','switch')
 const indicator=document.createElement('span')
 indicator.className='sp-switch-mark'
 indicator.setAttribute('aria-hidden','true')
 toggle.append(indicator)
 // Keep the office in layout. The dashboard occupies its visual space only.
 const officeBar=officeTime.closest('header')||document.querySelector('main header,body > header')
 officeBar?.classList.add('sp-office-bar')
 const desktop=matchMedia('(min-width:769px)')
 function fitDashboard(){
  if(!modeActive||!desktop.matches)return
  const menu=$('#menu').getBoundingClientRect()
  const top=Math.max(16,menu.height?menu.bottom+6:0)
  const composer=q.closest('.sp-composer')||q
  const bottom=composer.getBoundingClientRect().top-10
  const {left,width}=workspaceBounds()
  const parent=dashboard.offsetParent
  const origin=parent&&getComputedStyle(parent).position!=='static'
   ?parent.getBoundingClientRect():{left:-scrollX,top:-scrollY}
  dashboard.style.setProperty('--desk-x',left-origin.left+'px')
  dashboard.style.setProperty('--desk-y',top-origin.top+'px')
  dashboard.style.setProperty('--desk-width',width+'px')
  dashboard.style.setProperty('--desk-height',Math.max(0,bottom-top)+'px')
 }
 const observer=new ResizeObserver(fitDashboard)
 observer.observe(side)
 observer.observe(roomsSection)
 observer.observe($('#menu'))
 observer.observe(q)
 if(officeBar)observer.observe(officeBar)
 window.addEventListener('resize',fitDashboard)
 document.fonts.ready.then(fitDashboard)
 function setMode(active){
  modeActive=active
  studio(active)
  toggle.setAttribute('aria-checked',String(active))
  dashboard.hidden=!active
  refreshToday()
  roomsSection.classList.toggle('sp-office-hidden',active)
  document.body.classList.toggle('starport-glass',active||Boolean(wallpaperUrl))
  fitDashboard()
  try{localStorage.setItem('starport-dashboard-mode',active?'1':'0')}catch{}
 }
 const footer=side.querySelector('footer')
 footer.prepend(toggle)
 function mountWallpaper(container){
  const input=document.createElement('input')
  input.type='file'
  input.accept='image/*'
  input.setAttribute('aria-label','배경화면 이미지 선택')
  const message=document.createElement('p')
  message.setAttribute('role','status')
  const actions=document.createElement('div')
  actions.className='sp-wall-actions'
  actions.append(createButton('이미지 선택',()=>input.click()),createButton('기본 배경으로 복원',async()=>{
   try{await record('delete',wallpaperKey);paintWallpaper(null);message.textContent='기본 배경으로 돌아왔어요.'}
   catch{message.textContent='배경화면을 초기화하지 못했어요.'}
  }))
  input.hidden=true
  input.onchange=async()=>{
   const file=input.files[0]
   input.value=''
   if(!file)return
   if(!file.type.startsWith('image/')||file.size>20*1024*1024){message.textContent='20MB 이하 이미지 파일을 선택하세요.';return}
   const url=URL.createObjectURL(file)
   try{
    const preview=new Image()
    preview.src=url
    await preview.decode()
    await record('put',file,wallpaperKey)
    paintWallpaper(file)
    message.textContent='이 브라우저에 배경화면을 저장했어요.'
   }catch{message.textContent='이 이미지를 배경으로 저장하지 못했어요.'}
   finally{URL.revokeObjectURL(url)}
  }
  container.append(actions,input,message)
 }
 const musicMenu=feedNode('div','','sp-music-menu')
 musicMenu.id='sp-music-menu'
 musicMenu.inert=true
 const musicToggle=createButton('♫　작곡',()=>{
  const open=musicMenu.inert
  musicToggle.setAttribute('aria-expanded',String(open))
  musicMenu.inert=!open
 })
 musicToggle.id='sp-music-toggle'
 musicToggle.setAttribute('aria-controls',musicMenu.id)
 musicToggle.setAttribute('aria-expanded','false')
 const musicItems=feedNode('div','','sp-music-items')
 const notes=createButton('메모',openMusic)
 notes.className='sp-route'
 const chorder=createButton('CHORDER',openChorder)
 chorder.className='sp-route'
 musicItems.append(notes,chorder)
 musicMenu.append(musicItems)
 const finance=createButton('↗　금융',()=>openFinance())
 finance.id='sp-finance-link'
 finance.className='sp-route'
 $('#archive').before(musicToggle,musicMenu,finance)
 const quick=document.createElement('div')
 quick.className='sp-quick'
 quick.innerHTML='<b>바로가기</b>'
 for(const [name,target,path] of [
  ['캘린더',$('#calendar'),'M3 5h18v16H3z M3 10h18M7 3v4M17 3v4M8 15h3'],
  ['금융',$('#sp-finance-link'),'M20 7H4a2 2 0 0 1 0-4h14v4M2 5v14a2 2 0 0 0 2 2h16V7M20 12h-6v4h6'],
  ['피드',$('#historyBtn'),'M4 5h16M4 12h16M4 19h10'],
  ['아카이브',$('#archive'),'M3 4h18v5H3zM5 9v11h14V9M10 13h4']
 ]){
  const button=createButton(name,()=>target.click())
  button.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>')
  quick.append(button)
 }
 dashboard.append(quick)
 const studio=installStudio(heading,grid,footer,createButton,mountWallpaper)
 installWorkspace(roomsSection,footer,toggle,createButton)
 try{setMode(localStorage.getItem('starport-dashboard-mode')==='1')}catch{setMode(false)}
 record('get',wallpaperKey).then(file=>{if(file instanceof Blob&&!wallpaperUrl)paintWallpaper(file)}).catch(()=>{})
}
installWorkDashboard()
installSidebarDesign()

function installStudio(heading,grid,footer,createButton,mountWallpaper){
 const key='starport-studio-v1'
 const fonts=['system-ui','Pretendard, "Noto Sans KR", sans-serif','Arial, sans-serif','Georgia, serif','monospace']
 const groups={
  '유리 카드':[
   ['clear','투명도',56,0,95,'%'],['blur','블러',18,0,40,'px'],['sat','채도',145,50,200,'%'],
   ['shine','빛 반사',12,0,35,'%'],['edge','테두리 밝기',24,0,85,'%'],
   ['shade','그림자 농도',30,0,85,'%'],['soft','그림자 번짐',24,0,60,'px'],
   ['radius','둥글기',17,0,36,'px'],['gap','간격',14,6,32,'px'],['pad','내부 여백',20,10,32,'px']],
  '배경과 색상':[
   ['base','배경색','#0a1115'],['accent','강조색','#23ebba'],['ink','글자색','#f6fbfa'],
   ['light','배경 밝기',95,25,145,'%'],['neon','외곽 발광',45,0,100,'%']],
  '메뉴와 상단 바':[
   ['hover','메뉴 호버색','#a7eadb'],['sideClear','메뉴 투명도',48,0,95,'%'],['sideBlur','메뉴 블러',25,0,40,'px'],
   ['sideWidth','메뉴 너비 (PC)',246,210,300,'px'],['sideSize','메뉴 글자',14,12,18,'px'],
   ['barHeight','상단 높이',58,46,86,'px'],['barClear','상단 투명도',65,0,95,'%'],['barBlur','상단 블러',14,0,40,'px']],
  '글꼴과 버튼':[
   ['font','글꼴',fonts[0]],['title','제목',38,22,52,'px'],['label','카드 제목',21,16,30,'px'],
   ['size','본문',14,12,20,'px'],['weight','본문 굵기',450,300,800,'',50],
   ['tracking','자간',0,-1,3,'px'],['round','버튼 둥글기',11,0,24,'px'],['glow','버튼 발광',18,0,80,'%']]
 }
 const fields=Object.values(groups).flat()
 const defaults=Object.fromEntries(fields.map(([k,,v])=>[k,v]))
 const presets={
  'Liquid Glass':{},Midnight:{base:'#06070e',accent:'#95aaff',clear:23,light:58,shine:6,neon:12},
  'Frosted Glass':{blur:36,clear:76,shine:29,edge:46,sideClear:72,sideBlur:34,accent:'#aeeaff'},
  'Cyber Mint':{accent:'#00ffbe',neon:100,glow:70,sat:185,edge:42,radius:10},
  Minimal:{clear:9,shine:2,edge:9,neon:0,shade:0,glow:0,radius:8,light:40,accent:'#e5f5f1'}
 }
 function validate(data){
  const clean={}
  for(const [k,,v,min,max,,step=1] of fields){
   const x=k==='hover'&&!Object.hasOwn(data,k)?v:data[k]
   if(typeof v==='number'? !Number.isInteger(x)||x<min||x>max||(x-min)%step:
     k==='font'? !fonts.includes(x):typeof x!=='string'||!/^#[0-9a-f]{6}$/i.test(x))throw Error('Invalid style')
   clean[k]=x
  }
  return clean
 }
 let saved=defaults,custom=[]
 try{
  const data=JSON.parse(localStorage.getItem(key))
  if(data){
   saved=validate(data.active)
   custom=data.custom.map(({name,style})=>({name:String(name).slice(0,32),style:validate(style)}))
  }
 }catch{}
 let draft={...saved}
 function render(){
  for(const [k,,,,,unit=''] of fields)document.body.style.setProperty('--sp-'+k,draft[k]+unit)
  const hex=draft.accent
  document.body.style.setProperty('--sp-dark',parseInt(hex.slice(1,3),16)*.299+parseInt(hex.slice(3,5),16)*.587+parseInt(hex.slice(5),16)*.114>145?'#071914':'white')
 }
 render()
 const paths=[
  'M12 2Q12 12 2 12Q12 12 12 22Q12 12 22 12Q12 12 12 2Z',
  'M3 10v4M7 6v12M12 2v20M17 7v10M21 10v4',
  'M2 5h20v14H2z M2 5l10 8L22 5',
  'M2 5h8l2 3h10v12H2z M2 10h20',
  'M3 5h18v16H3z M3 10h18M7 3v4M17 3v4M8 15h3',
  'M3 7h6m4 0h8M3 17h10m4 0h4M9 4v6M17 14v6',
  'M5 19L19 5M6 5h13v13'
 ]
 const icon=i=>'<svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+paths[i]+'"/></svg>'
 grid.querySelectorAll('i').forEach((el,i)=>{
  el.innerHTML=icon(i)
  el.parentElement.insertAdjacentHTML('beforeend',icon(6))
 })
 const top=document.createElement('div')
 top.className='sp-top'
 heading.before(top)
 top.innerHTML='<div><small>STARPORT / WORKSPACE</small></div>'
 top.firstChild.append(heading)
 const mobileMenu=createButton('',event=>{
  event.stopPropagation()
  $('#menu').click()
 })
 mobileMenu.className='sp-dashboard-menu'
 mobileMenu.setAttribute('aria-label','메뉴 열기')
 mobileMenu.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18"/></svg>'
 top.prepend(mobileMenu)
 const host=document.createElement('div')
 host.hidden=true
 document.body.append(host)
 const root=host.attachShadow({mode:'open'})
 root.innerHTML=`
 <style>
 :host{position:fixed;inset:10px 10px 10px auto;width:min(350px,calc(100vw - 20px));z-index:1000;color:#eefaf8;font:14px/1.4 system-ui;color-scheme:dark}
 :host([hidden]){display:none}
 *{box-sizing:border-box}
 article{height:100%;display:flex;flex-direction:column;background:#101b20f7;backdrop-filter:blur(20px);border:1px solid #a6ebe750;border-radius:19px;box-shadow:0 20px 80px #0008;padding:16px;gap:12px}
 header,footer,nav,label{display:flex;align-items:center;gap:7px}
 @media(min-width:769px){header{cursor:grab;touch-action:none;user-select:none}header:active{cursor:grabbing}}
 header{font-size:17px;font-weight:700;justify-content:space-between}
 button,select{border:1px solid #ffffff27;border-radius:9px;padding:9px;background:#ffffff0b;color:inherit;font:inherit;cursor:pointer}
 option{background:#172429}
 select,footer button,nav button{flex:1;min-width:0}
 button:hover{border-color:#4be8bc}
 #apply{background:#38edbb;color:#0a2420;font-weight:bold}
 main{overflow:auto;flex:1;scrollbar-width:thin}
 .sp-wall-actions{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}
 .sp-wall-actions button{flex:auto;font-size:13px}
 #wallpaper p{margin-bottom:8px}
 article.office>:is(nav,p,footer),article.office main details:not(#wallpaper){display:none}
 @media(min-width:701px){:host(.office){bottom:auto}}
 summary{padding:13px 0;color:#68f4ce;cursor:pointer;border-top:1px solid #ffffff20;font-weight:600}
 label{font-size:13px;min-height:40px}
 label span{width:105px}
 input{min-width:0;flex:1;accent-color:#30e7b9}
 input[type=color]{height:28px;border:none;padding:0}
 output{font-size:12px;color:#b4c8cb;min-width:46px;text-align:right;font-variant-numeric:tabular-nums}
 p{margin:0;color:#bcd1d0;font-size:12px}
 @media(max-width:700px){:host{inset:auto 5px 5px;width:auto;height:50dvh}article{padding:10px;gap:6px}button,select{padding:6px}}
 :host-context(.sp-light){color-scheme:light;color:#163a37}
 :host-context(.sp-light) :is(article,button,select,option){background:#f6fffd;border-color:#24524b38}
 :host-context(.sp-light) :is(summary,output,p){color:#116459}
 </style>
 <article role="dialog" aria-label="STARPORT Studio">
 <header>STARPORT Studio<button id="close" aria-label="취소하고 닫기">✕</button></header>
 <nav><select id="preset" aria-label="프리셋"></select><button id="save">프리셋 저장</button></nav>
 <main>
 <details open id="wallpaper"><summary>배경화면</summary>
 <p>이미지 선택과 기본 배경 복원은 즉시 저장됩니다.</p></details>
 </main>
 <nav><button id="export">JSON 내보내기</button><button id="import">가져오기</button><input hidden type="file" accept=".json" id="file"></nav>
 <p role="status"></p>
 <footer><button id="reset">초기화</button><button id="cancel">취소</button><button id="apply">적용</button></footer>
 </article>`
 const find=s=>root.querySelector(s)
 const resetStudioDrag=installPopupDrag(host,find('article'))
 const preset=find('#preset'),message=find('article>p')
 mountWallpaper(find('#wallpaper'))
 const controls=new Map()
 function options(){
  preset.replaceChildren(new Option('Custom',''))
  const choices=[...Object.keys(presets).map(name=>[name,{...defaults,...presets[name]}]),...custom.map(x=>[x.name,x.style])]
  choices.forEach(([name,style],i)=>preset.add(new Option(name,String(i))))
  preset.onchange=()=>{if(preset.value!=='')load(choices[preset.value][1])}
  const index=choices.findIndex(([,style])=>fields.every(([k])=>style[k]===draft[k]))
  preset.value=index<0?'':String(index)
 }
 function load(style){
  draft={...style}
  for(const [k,refresh] of controls)refresh(draft[k])
  options()
  render()
  message.textContent='적용하면 이 브라우저에 저장됩니다.'
 }
 for(const [title,list] of Object.entries(groups)){
  const details=document.createElement('details')
  details.open=controls.size===0
  const summary=document.createElement('summary')
  summary.textContent=title
  details.append(summary)
  for(const [k,name,v,min,max,unit='',step=1] of list){
   const row=document.createElement('label')
   const caption=document.createElement('span')
   caption.textContent=name
   const input=document.createElement(k==='font'?'select':'input')
   input.id=k
   if(k==='font')fonts.forEach(font=>input.add(new Option(font.split(',')[0],font)))
   else if(typeof v==='number')Object.assign(input,{type:'range',min,max,step})
   else input.type='color'
   const value=document.createElement('output')
   row.append(caption,input)
   if(k!=='font')row.append(value)
   controls.set(k,x=>{input.value=x;value.textContent=x+unit})
   input.oninput=()=>{
    draft[k]=input.type==='range'?input.valueAsNumber:input.value
    value.textContent=draft[k]+unit
    preset.value=''
    render()
   }
   details.append(row)
  }
  find('main').append(details)
 }
 let opener
 function open(event){
  opener=event.currentTarget
  side.classList.remove('open')
  load(saved)
  host.hidden=false
  find('main').scrollTop=0
  if(host.classList.contains('office'))find('#wallpaper summary').focus()
  else preset.focus()
 }
 function close(){
  resetStudioDrag()
  host.hidden=true
  draft={...saved}
  render()
  opener?.focus()
 }
 function persist(active,list){
  try{localStorage.setItem(key,JSON.stringify({active,custom:list}))}
  catch{message.textContent='저장 공간 또는 브라우저 권한을 확인해 주세요.';return false}
  saved=active
  custom=list
  return true
 }
 find('#close').onclick=find('#cancel').onclick=close
 root.addEventListener('keydown',e=>{if(e.key==='Escape')close()})
 find('#reset').onclick=()=>load(defaults)
 find('#apply').onclick=()=>{if(persist({...draft},custom))close()}
 find('#save').onclick=()=>{
  const name=prompt('프리셋 이름')?.trim().slice(0,32)
  if(!name)return
  if(Object.hasOwn(presets,name)||name==='Custom'||custom.some(x=>x.name===name)){
   message.textContent='다른 이름을 입력해 주세요.'
   return
  }
  if(persist(saved,[...custom,{name,style:{...draft}}])){
   options()
   preset.selectedIndex=preset.length-1
   message.textContent='프리셋을 저장했습니다. 적용하려면 적용을 누르세요.'
  }
 }
 find('#export').onclick=()=>{
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([JSON.stringify(draft,null,2)],{type:'application/json'}))
  link.download='starport-studio.json'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
 }
 const file=find('#file')
 find('#import').onclick=()=>file.click()
 file.onchange=async()=>{
  const item=file.files[0]
  file.value=''
  if(!item)return
  try{
   if(item.size>32768)throw Error()
   load(validate(JSON.parse(await item.text())))
  }catch{message.textContent='유효한 STARPORT Studio JSON 파일을 선택해 주세요.'}
 }
 const menu=createButton('STARPORT Studio',open)
 menu.insertAdjacentHTML('afterbegin',icon(5))
 menu.className='sp-studio-menu'
 footer.prepend(menu)
 return active=>{
  if(!host.hidden)close()
  host.classList.toggle('office',!active)
  find('article').classList.toggle('office',!active)
  find('#wallpaper').open=true
  document.body.classList.toggle('sp-on',active)
 }
}
function installWorkspace(rooms,footer,toggle,createButton){
 const home=$('#home')
 const hub=$('#googleHub'),connections=$('#settings')
 const studio=footer.querySelector('.sp-studio-menu')
 const picker=document.createElement('dialog')
 picker.className='sp-picker'
 picker.setAttribute('aria-label','설정')
 const close=createButton('×',()=>picker.close())
 close.setAttribute('aria-label','닫기')
 const title=document.createElement('h2')
 title.textContent='설정'
 title.append(close)
 const motionKey='starport-page-motion'
 let animatePages=true
 try{animatePages=localStorage.getItem(motionKey)!=='0'}catch{}
 side.classList.toggle('sp-menu-motion',animatePages)
 const motionSwitch=createButton('화면 전환 애니메이션',()=>{
  animatePages=!animatePages
  side.classList.toggle('sp-menu-motion',animatePages)
  motionSwitch.setAttribute('aria-checked',String(animatePages))
  try{localStorage.setItem(motionKey,animatePages?'1':'0')}catch{}
 })
 motionSwitch.className='sp-switch'
 motionSwitch.setAttribute('role','switch')
 motionSwitch.setAttribute('aria-checked',String(animatePages))
 motionSwitch.append(toggle.querySelector('.sp-switch-mark').cloneNode(true))
 const themeKey='starport-theme'
 const theme=createButton('라이트 모드',()=>{
  const light=document.body.classList.toggle('sp-light')
  theme.setAttribute('aria-checked',String(light))
  try{localStorage.setItem(themeKey,light?'light':'dark')}catch{}
 })
 try{document.body.classList.toggle('sp-light',localStorage.getItem(themeKey)==='light')}catch{}
 theme.className='sp-switch'
 theme.setAttribute('role','switch')
 theme.setAttribute('aria-description','끄면 다크 모드로 전환합니다')
 theme.setAttribute('aria-checked',String(document.body.classList.contains('sp-light')))
 theme.append(toggle.querySelector('.sp-switch-mark').cloneNode(true))
 const security=createButton('보안 센터',openSecurity)
 security.insertAdjacentHTML('afterbegin','<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 4 6v6q0 6 8 10 8-4 8-10V6Z M8 12l3 3 5-6"/></svg>')
 picker.append(title,studio,toggle,theme,motionSwitch,hub,connections,security)
 document.body.append(picker)
 picker.addEventListener('click',event=>{
  if(motionSwitch.contains(event.target)||theme.contains(event.target))return
  if(event.target===picker||event.target.closest('button'))picker.close()
 },true)
 const settings=createButton('⚙　설정',()=>{
  side.classList.remove('open')
  picker.showModal()
 })
 settings.setAttribute('aria-haspopup','dialog')
 footer.append(settings)
 const lock=[...side.querySelectorAll('button,a')].find(el=>/잠그기|^잠금$/.test(el.textContent.trim()))
 if(lock){
  lock.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="3"/><path d="M7 10V7a5 5 0 0 1 10 0v3m-5 5v2"/></svg> Lock'
  lock.classList.add('sp-lock')
  lock.after(settings)
  lock.setAttribute('aria-label','Lock')
 }
 home.textContent='홈'
 if(footer.contains(home))side.querySelector('nav').prepend(home)
 const labels=document.createTreeWalker(side,NodeFilter.SHOW_TEXT)
 while(labels.nextNode())labels.currentNode.data=labels.currentNode.data.replace(/오피스\s*홈/g,'')
 document.querySelectorAll('.sp-office-label').forEach(el=>el.remove())
 rooms.classList.add('sp-rooms')
 rooms.before(dlg)
 home.onclick=()=>{
  q.closest('.sp-composer')?.classList.remove('sp-writing')
  side.classList.remove('open')
  if(dlg.matches('.sp-page[open]')){
   dlg.dispatchEvent(new Event('sp-leave'))
   dlg.close()
   dlg.classList.remove('sp-page')
   panel.replaceChildren()
  }
  scrollTo(0,0)
  fitPage()
 }
 function fitPage(){
  const {left,width}=workspaceBounds()
  const shell=q.closest('.sp-composer')
  shell?.style.setProperty('--prompt-center',left+width/2+'px')
  shell?.style.setProperty('--prompt-width',Math.max(0,width-48)+'px')
  dlg.style.setProperty('--page-x',left+'px')
 }
 const size=new ResizeObserver(fitPage)
 size.observe(side)
 size.observe(rooms)
 size.observe(q)
 window.addEventListener('resize',fitPage)
 fitPage()
 side.addEventListener('click',event=>{
  if(event.target.closest('button[data-i]')&&dlg.matches('.sp-page[open]'))home.onclick()
 },true)
 const links=[home,$('#historyBtn'),$('#people'),...side.querySelectorAll('.sp-route'),$('#archive'),security]
 // Snapshot individual cards so old content can fade without retaining duplicate inputs.
 let transition,revision=0
 const motion=document.createElement('style')
 const rules=[]
 for(let i=0;i<10;i++){
  const delay=i?15+(i-1)*37.5:0
  rules.push(`
   ::view-transition-group(prev${i}),::view-transition-group(sp${i}){animation:none}
   ::view-transition-old(prev${i}){animation:spLeave 104ms ease-in-out ${delay*.86}ms both;mix-blend-mode:normal}
   ::view-transition-new(sp${i}){animation:spEnter 190ms cubic-bezier(.19,.65,.3,1) ${72.5+delay}ms both;mix-blend-mode:normal}
  `)
 }
 motion.textContent=`
 html.sp-changing{view-transition-name:none}
 @keyframes spLeave{to{opacity:0;filter:blur(3px);transform:translateY(-5px)}}
 @keyframes spEnter{from{opacity:0;filter:blur(4px);transform:translateY(10px) scale(.985)}}
 `+rules.join('')
 document.head.append(motion)
 function mark(prefix){
  const cards=dlg.matches('.sp-page[open]')?[dlg.querySelector('h2'),...panel.children]:
   document.querySelectorAll('.sp-top,.sp-card-grid>.sp-card,.sp-quick button,.sp-rooms>button')
  let i=0
  for(const card of cards){
   if(!card.getClientRects().length||getComputedStyle(card).visibility==='hidden')continue
   card.style.viewTransitionName=prefix+i++
   if(i===10)break
  }
 }
 function clear(){
  document.querySelectorAll('main [style*="view-transition-name"]').forEach(el=>el.style.removeProperty('view-transition-name'))
  document.documentElement.classList.remove('sp-changing')
 }
 for(const link of links){
  const render=link.onclick
  link.onclick=async()=>{
   const id=++revision
   transition?.skipTransition()
   clear()
   side.classList.remove('open')
   if(link.id==='people')await ready
   if(id!==revision)return
   if(!animatePages||!document.startViewTransition||matchMedia('(prefers-reduced-motion:reduce)').matches)return render()
   document.documentElement.classList.add('sp-changing')
   mark('prev')
   transition=document.startViewTransition(async()=>{
    if(id!==revision)return
    clear()
    document.documentElement.classList.add('sp-changing')
    await render()
    if(id===revision)mark('sp')
   })
   transition.finished.finally(()=>{if(id===revision)clear()})
  }
 }
}
