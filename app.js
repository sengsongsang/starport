const $=s=>document.querySelector(s),btn=(s,f)=>$(s).onclick=f, services=[
['ChatGPT','✧','#77ebcf','https://chatgpt.com/','오늘 할 일을 우선순위별로 정리해 줘'],
['Muse · Meta','∞','#c7a1ff','https://muse.ai/','신곡 콘셉트를 세 가지 제안해 줘'],
['Gmail','✉','#ff998d','https://mail.google.com/','is:unread newer_than:7d'],
['Google Drive','△','#8fc6ff','https://drive.google.com/','회의록']]
let current=0,log=[],tokens={},client='',endpoint='',password=''
const q=$('#query'),out=$('#result'),side=$('aside'),dlg=$('dialog'),panel=$('#panel')
function tick(){$('time').textContent='SEOUL  '+new Date().toLocaleTimeString('en-GB',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit'})}
tick();setInterval(tick,10000)
function select(i){
current=i;side.classList.remove('open')
document.querySelectorAll('[data-i]').forEach(el=>el.classList.toggle('active',+el.dataset.i===i))
$('#target').textContent=services[i][0]+' ▾'
q.placeholder=i<2?'프롬프트를 입력하세요':i===2?'메일 검색어 또는 Gmail 검색식':'파일 이름 검색'
$('#run').textContent=i<2?(endpoint?'전송 ↑':'복사'):'검색'
out.textContent=''
}
services.forEach(([name,symbol,color],i)=>{
for(const dest of ['nav']){
let el=document.createElement('button');el.dataset.i=i;el.style.setProperty('--c',color)
let caption='<b>'+symbol+'</b> '+name
el.innerHTML=dest==='nav'?caption:'<span>'+caption+'</span>'
el.style.backgroundPosition=(i%2*100)+'% '+(i>1?100:0)+'%'
el.onclick=()=>{select(i);q.focus({preventScroll:true})};$(dest).append(el)
}})
const rooms=[['대표실',null],['MUSE',1],['ChatGPT',0],['Gmail',2],['Google Drive',3],['창고',null]]
rooms.forEach(([name,id],position)=>{
 const room=document.createElement('button')
 room.style.backgroundPosition=(position%3*50)+'% '+(position>2?100:0)+'%'
 if(position===2)room.className='developer'
 const label=document.createElement('span')
 label.textContent=name
 room.append(label)
 if(id!==null){
 room.dataset.i=id
 room.style.setProperty('--c',services[id][2])
 room.onclick=()=>{select(id);q.focus()}
 }else{
 room.title=position===0?'서비스 선택':'작업 기록'
 room.onclick=()=>$(position===0?'#target':'#historyBtn').click()
 }
 $('section').append(room)
})
select(0)
btn('#menu',()=>side.classList.add('open'))
$('main').addEventListener('click',e=>{if(!e.target.closest('#menu'))side.classList.remove('open')})
btn('#home',()=>{side.classList.remove('open');scrollTo(0,0)})
btn('#example',()=>{q.value=services[current][4];q.focus()})
btn('#launch',()=>window.open(services[current][3],'_blank','noopener,noreferrer'))
function show(title){side.classList.remove('open');$('h2').textContent=title;panel.replaceChildren();dlg.showModal()}
btn('#closeBtn',()=>dlg.close())
btn('#target',()=>{show('서비스 선택');services.forEach(([name],i)=>{let el=document.createElement('button');el.textContent=name;el.onclick=()=>{select(i);dlg.close()};panel.append(el)})})
btn('#historyBtn',()=>{show('작업 기록 · 현재 탭');let el=document.createElement('p');el.textContent=log.join('\n')||'아직 작업 기록이 없습니다.';panel.append(el)})
btn('#settings',()=>{
show('연결 설정')
panel.innerHTML='<p>현재 탭에서만 유지됩니다. Google은 선택한 서비스의 읽기 권한만 요청합니다.</p><input id="cid" placeholder="Google 웹 OAuth 클라이언트 ID"><button id="mail"></button><button id="drive"></button><p>AI 응답을 받으려면 본인이 배포한 서버 주소와 전용 접속 암호를 입력하세요. 제공업체 API 키는 입력하지 마세요.</p><input id="url" placeholder="https://…workers.dev"><input type="password" autocomplete="off" id="pass" placeholder="서버 접속 암호"><p id="msg"></p><button class="go" id="save">적용</button><button id="reset">연결 초기화</button>'
$('#cid').value=client;$('#url').value=endpoint;$('#pass').value=password
for(let i of [2,3]){
let el=$(i===2?'#mail':'#drive');el.textContent=services[i][0]+(tokens[i]?' 인증됨':' 연결')
el.onclick=()=>{
client=$('#cid').value.trim()
if(!client.endsWith('.apps.googleusercontent.com')||!window.google?.accounts)return $('#msg').textContent='HTTPS 사이트에서 Google 클라이언트 ID와 로그인 스크립트를 확인하세요.'
google.accounts.oauth2.initTokenClient({client_id:client,include_granted_scopes:false,scope:'https://www.googleapis.com/auth/'+(i===2?'gmail.readonly':'drive.metadata.readonly'),callback:r=>{if(r.access_token){tokens[i]=r.access_token;el.textContent=services[i][0]+' 인증됨'}else $('#msg').textContent='인증 실패'}}).requestAccessToken()
}}
btn('#save',()=>{let url=$('#url').value.trim();if(url&&(!/^https:\/\/[\w.-]+\/?$/.test(url)||!$('#pass').value))return $('#msg').textContent='HTTPS 서버 주소와 암호를 확인하세요.'
client=$('#cid').value.trim();endpoint=url;password=$('#pass').value;select(current);dlg.close()})
btn('#reset',()=>{tokens={};client=endpoint=password=q.value='';log=[];select(current);dlg.close()})
})
if(location.protocol==='https:'){let g=document.createElement('script');g.src='https://accounts.google.com/gsi/client';document.head.append(g)}
async function read(url,i){
let r=await fetch(url,{headers:{Authorization:'Bearer '+tokens[i]}})
if(r.status===401)delete tokens[i]
if(!r.ok)throw Error('Google 조회 실패 · 권한 및 API 설정을 확인하세요 ('+r.status+')')
return r.json()}
$('form').onsubmit=async e=>{
e.preventDefault();let i=current,v=q.value.trim(),name=services[i][0],answer,action
if(!v)return q.focus()
$('#run').disabled=true;out.textContent='처리 중…'
try{
if(i<2&&!endpoint){q.select();await navigator.clipboard.writeText(v);action='복사';answer='복사했습니다. 서비스 열기를 누른 뒤 붙여넣으세요.'}
else if(i<2){
let r=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+password,'Content-Type':'application/json'},body:JSON.stringify({i,v})})
if(!r.ok)throw Error('AI 서버 연결 또는 인증 실패 ('+r.status+')')
answer=await r.text();action='응답'}
else if(!tokens[i]){
let url=i===2?services[i][3]+'mail/u/0/#search/':services[i][3]+'drive/search?q='
window.open(url+encodeURIComponent(v),'_blank','noopener,noreferrer');answer='새 탭에서 검색을 요청했습니다. 내부 조회는 연결 설정에서 인증하세요.';action='외부 검색 요청'}
else if(i===2){
let root='https://gmail.googleapis.com/gmail/v1/users/me/messages'
let data=await read(root+'?maxResults=5&q='+encodeURIComponent(v),i)
answer=(await Promise.all((data.messages||[]).map(async m=>(await read(root+'/'+m.id+'?format=metadata&metadataHeaders=Subject',i)).payload.headers.find(h=>h.name.toLowerCase()==='subject')?.value||'(제목 없음)'))).join('\n');action='메일 검색'}
else{
let filter="trashed=false and name contains '"+v.replaceAll("\\","\\\\").replaceAll("'","\\'")+"'"
answer=(await read('https://www.googleapis.com/drive/v3/files?pageSize=10&q='+encodeURIComponent(filter),i)).files.map(f=>f.name).join('\n');action='파일 검색'}
log.unshift(new Date().toLocaleTimeString()+' · '+name+' · '+action)
}catch(err){answer=i<2&&!endpoint?'선택된 문구를 직접 복사하세요.':err.message}
finally{if(i===current)out.textContent=answer||'검색 결과가 없습니다.';$('#run').disabled=false}
}