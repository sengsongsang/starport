// Metadata and audio are encrypted separately so opening the list never decodes tracks.
const catalog='songs-v1'
const audioKey=id=>'song-audio:'+id
function el(tag,cls,text=''){
 const node=document.createElement(tag)
 node.className=cls
 node.textContent=text
 return node
}
function fileRef(file,email){
 return {driveId:file.id,driveEmail:email,track:file.name,mime:file.mimeType}
}
async function audioIndex(service,email){
 const query=new URLSearchParams({q:"trashed = false and mimeType contains 'audio/'",pageSize:1000,
  fields:'nextPageToken,incompleteSearch,files(id,name,mimeType,modifiedTime,size,sha256Checksum)'})
 const files=[]
 while(true){
  const page=await service.request({action:'read',service:3,email,target:'https://www.googleapis.com/drive/v3/files?'+query})
  if(page.incompleteSearch||service.drive()!==email)throw Error('drive')
  files.push(...(page.files||[]).filter(f=>f.mimeType?.startsWith('audio/')))
  if(!page.nextPageToken)return files
  query.set('pageToken',page.nextPageToken)
 }
}
async function pushAudio(service,email,files,file){
 if(!email||!files||email!==service.drive())throw Error('drive')
 if(!file.size||file.size>90*1024*1024)throw Error('size')
 if(!file.type.startsWith('audio/'))throw Error('mime')
 const digest=await crypto.subtle.digest('SHA-256',await file.arrayBuffer())
 const hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')
 const existing=files.find(f=>f.sha256Checksum===hash)
 if(existing)return fileRef(existing,email)
 const uploaded=await service.media(email,null,file)
 if(!uploaded.id)throw Error('drive')
 files.push({...uploaded,sha256Checksum:hash})
 return fileRef(uploaded,email)
}
async function saveRemote(service,seal,revision,songs,imported){
 const encrypted=await seal(new TextEncoder().encode(JSON.stringify({songs,imported})))
 const bytes=new Uint8Array(await encrypted.arrayBuffer())
 let binary=''
 for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192))
 const ciphertext=btoa(binary)
 if(ciphertext.length>1500000)throw Error('capacity')
 return (await service.request({action:'songSave',data:{revision,ciphertext}})).revision
}
function explain(error){
 if(error.status===409||error.message==='conflict')return '다른 기기에서 변경됐어요. 새로고침 후 다시 시도하세요.'
 if(error.message==='size'||error.status===413)return '음원 업로드는 파일당 90MB까지 가능합니다.'
 if(error.message==='mime')return '브라우저가 인식하는 오디오 파일을 선택하세요.'
 if(error.message==='capacity')return '암호화된 메모 목록의 저장 한도를 초과했어요.'
 if(error.status===404)return 'Drive 원본을 찾을 수 없습니다. 파일을 다시 선택하세요.'
 if(error.message==='drive'||error.message==='media'||error.status===403)return 'Drive 계정과 권한을 확인하고 다시 승인하세요.'
 return '동기화 실패 · 연결 상태와 저장 공간을 확인하세요.'
}
export async function mountSongs(host,bar,signal,{db,record,seal,openRecord,service}){
 const database=await db
 const saved=await record('get',catalog)
 let songs=saved?JSON.parse(new TextDecoder().decode(await openRecord(saved.blob))):[]
 let revision=saved?.revision,session,busy=false
 if(signal.aborted)return
 const add=el('button','song-add','＋ 추가')
 bar.insertBefore(add,bar.querySelector('#closeBtn'))
 host.innerHTML=`<div class="song-sync">
 <small class="song-status"></small>
 <button class="song-migrate" hidden></button>
 <button class="song-access">Drive 연결</button><button class="song-refresh">새로고침</button></div>
 <div class="song-sync-message" role="status"></div><div class="song-head"><div>제목</div><div>별점</div><div>BPM</div><div>메모</div><div>재생</div></div>
 <div class="song-list"></div><small>${service.connected()?'메모는 D1에 암호화 저장 · 음악은 Drive 원본에 연결 · 메모 삭제 시 원본 유지':'이 브라우저에만 암호화해 저장합니다. 사이트 데이터를 지우면 삭제됩니다.'}</small>
 <div class="song-shade" hidden></div><div role="region" class="song-editor" hidden aria-label="곡 메모 편집">
 <form>
 <div class="song-top"><strong></strong><button type="button" name="dismiss" aria-label="닫기">×</button></div>
 <label>제목<input name="title" required maxlength="160" placeholder="곡 이름"></label>
 <div class="song-pair"><div>별점<div class="song-stars" role="group" aria-label="별점"></div></div>
 <label>BPM<input name="bpm" type="number" min="1" max="999" step="0.01" placeholder="120"></label></div>
 <div class="song-player">
 <input name="file" type="file" accept="audio/*,.mp3,.wav,.m4a,.flac,.ogg" hidden>
 <div class="song-transport">
 <button type="button" aria-label="재생" name="playTrack" class="song-play"></button>
 <div class="song-seek"><div class="song-caption"><div class="song-track"></div><small></small></div>
 <input type="range" name="seek" aria-label="재생 위치" value="0" min="0" step="0.1"></div>
 <audio preload="metadata"></audio>
 <button type="button" name="attach" title="음악 파일 선택" aria-label="음악 파일 선택" aria-expanded="false">
 <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11 11 20a6 6 0 0 1-8-9l9-9a4.3 4.3 0 0 1 6 6l-9 9a2.1 2.1 0 0 1-3-3l8-8"/></svg></button>
 <button name="detach" type="button" title="첨부 해제" aria-label="첨부 해제">
 <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 15l6-6M6 12l-2 2a4.3 4.3 0 0 0 6 6l2-2m0-12 2-2a4.3 4.3 0 0 1 6 6l-2 2M4 4l3 3m10 10 3 3"/></svg></button>
 </div>
 <div class="song-sources" hidden><button name="drive" type="button">Drive에서 선택</button><button name="pick" type="button">기기 파일 선택</button></div>
 <div class="song-choices"></div></div>
 <label class="song-note">메모<textarea name="memo" rows="10" placeholder="곡의 아이디어, 편곡 방향, 수정할 부분…"></textarea></label>
 <div class="song-error" role="status"></div>
 <div class="song-end"><button name="remove" type="button">삭제</button><button type="submit" name="save">저장</button></div>
 </form></div>`
 const find=s=>host.querySelector(s),list=find('.song-list'),editor=find('.song-editor'),shade=find('.song-shade')
 const form=find('form'),f=form.elements,audio=find('audio'),message=find('.song-error')
 const sync=find('.song-sync'),note=find('.song-status'),migrate=find('.song-migrate'),access=find('.song-access')
 const syncMessage=find('.song-sync-message'),choices=find('.song-choices')
 const cloud=service.connected()
 const local=songs
 let imported=[],files=null,email='',pending=[],loading=false
 const localAudio=async song=>new File([await openRecord(await record('get',audioKey(song.id)))],song.track,{type:song.mime})
 function report(){
  pending=local.filter(s=>!imported.includes(s.id)&&!songs.some(remote=>remote.id===s.id))
  migrate.hidden=!cloud||!pending.length
  migrate.textContent='이 기기 메모 '+pending.length+'개 이전'
  access.textContent=!cloud?'연결 설정':email?'Drive 권한 승인':'Drive 연결'
  note.textContent=cloud?'D1 동기화 · '+(email||'Drive 미연결'):'이 기기에만 저장 중'
 }
 async function refresh(){
  if(session||busy||loading||signal.aborted)return
  if(cloud!==service.connected())return syncMessage.textContent='연결 상태가 변경됐어요. 작곡을 다시 열어 주세요.'
  if(!cloud){report();render();return}
  loading=true
  files=null
  list.inert=add.disabled=migrate.disabled=true
  note.textContent='동기화 중…'
  syncMessage.textContent=''
  try{
   const result=await service.request({action:'songList'})
   const payload=result.revision?JSON.parse(new TextDecoder().decode(await openRecord(new Blob([Uint8Array.from(atob(result.ciphertext),v=>v.charCodeAt(0))])))):{songs:[],imported:[]}
   if(signal.aborted)return
   revision=result.revision
   songs=payload.songs
   imported=payload.imported
   email=service.drive()
   files=null
   report()
   render()
   list.inert=add.disabled=false
   migrate.disabled=false
  }catch{
   note.textContent='메모 동기화 실패'
   syncMessage.textContent='기존 데이터를 보호하기 위해 저장을 중지했어요. 연결 확인 후 새로고침하세요.'
  }finally{loading=false}
 }
 find('.song-refresh').onclick=refresh
 access.onclick=()=>service.authorize(access,syncMessage)
 migrate.onclick=async()=>{
  if(busy||session||loading||!pending.length)return
  if(pending.some(song=>song.track)&&!email){
   syncMessage.textContent='Drive를 연결하고 새로고침한 후 이전하세요.'
   return
  }
  if(!confirm('이 기기 메모 '+pending.length+'개를 D1으로 복사합니다. 첨부 음악은 연결된 Drive에 저장하며 이 기기 원본은 유지합니다.'))return
  busy=true
  list.inert=add.disabled=sync.inert=true
  try{
   if(pending.some(song=>song.track))files=await audioIndex(service,email)
   for(const song of [...pending]){
    if(signal.aborted)return
    syncMessage.textContent='이전 중 · 남은 메모 '+pending.length+'개'
    const item={...song}
    if(song.track)Object.assign(item,await pushAudio(service,email,files,await localAudio(song)))
    const next=[item,...songs],ids=[...imported,item.id]
    revision=await saveRemote(service,seal,revision,next,ids)
    songs=next
    imported=ids
    report()
    render()
   }
   syncMessage.textContent='이전 완료 · 원본은 이 기기에 남아 있습니다.'
  }catch(error){syncMessage.textContent=explain(error)}
  finally{busy=false;list.inert=add.disabled=sync.inert=false}
 }
 window.addEventListener('focus',()=>{if(cloud&&!playing)refresh()},{signal})
 document.addEventListener('visibilitychange',()=>{if(cloud&&!playing&&!document.hidden)refresh()},{signal})
 host.addEventListener('song-refresh',refresh,{signal})
 let playing
 function stopRow(){
  if(!playing)return
  const {player,button,seek}=playing
  playing=null
  player.pause()
  if(player.src)URL.revokeObjectURL(player.src)
  player.removeAttribute('src')
  player.load()
  button.dataset.state='ready'
  button.setAttribute('aria-label',button.title)
  seek.value=0
  seek.disabled=true
 }
 function rowPlayer(song){
  const controls=el('div','song-inline')
  if(!song.track)return el('div','song-silent','—')
  const button=el('button','song-play'),seek=el('input','')
  button.type='button'
  button.title=song.title+' 재생'
  button.setAttribute('aria-label',button.title)
  seek.type='range'
  seek.min=seek.value=0
  seek.step=0.1
  seek.disabled=true
  seek.setAttribute('aria-label',song.title+' 재생 위치')
  controls.append(button,seek)
  seek.oninput=()=>{if(playing?.button===button)playing.player.currentTime=Number(seek.value)}
  button.onclick=async()=>{
   if(playing?.button===button){
    const {player}=playing
    if(!player.src)return stopRow()
    if(!player.paused)return player.pause()
    try{await player.play()}catch{if(playing?.player===player)syncMessage.textContent='재생할 수 없는 음원입니다.'}
    return
   }
   stopRow()
   const player=new Audio()
   const current=playing={player,button,seek}
   button.dataset.state='loading'
   syncMessage.textContent=''
   player.ontimeupdate=player.onloadedmetadata=()=>{
    if(playing!==current||!Number.isFinite(player.duration))return
    seek.disabled=false
    seek.max=player.duration
    seek.value=player.currentTime
    seek.title=stamp(player.currentTime)+' / '+stamp(player.duration)
   }
   player.onplay=player.onpause=()=>{
    if(playing!==current)return
    button.dataset.state=player.paused?'ready':'playing'
    button.setAttribute('aria-label',player.paused?button.title:song.title+' 일시정지')
   }
   player.onended=()=>{if(playing===current)stopRow()}
   try{
    const blob=song.driveId?await service.media(song.driveEmail,song.driveId):await localAudio(song)
    if(playing!==current)return
    player.src=URL.createObjectURL(blob)
    await player.play()
   }catch(error){
    if(playing!==current)return
    stopRow()
    syncMessage.textContent=error.status||error.message==='drive'?explain(error):'음원을 재생할 수 없습니다.'
   }
  }
  return controls
 }
 function render(){
  stopRow()
  list.replaceChildren()
  for(const song of songs){
   const row=el('div','song-row')
   const title=el('button','song-title',song.title)
   title.title=song.title
   title.type='button'
   title.onclick=()=>edit(song,title)
   row.append(title,el('div','song-score','★'.repeat(song.rating)+'☆'.repeat(5-song.rating)),
    el('div','',song.bpm||'—'),el('div','song-summary',song.memo||'—'),rowPlayer(song))
   row.onclick=e=>{if(!e.target.closest('button,.song-inline,input'))edit(song,title)}
   list.append(row)
  }
  if(!songs.length){
   const empty=el('button','song-empty','♫　첫 곡 메모 추가')
   empty.onclick=()=>edit(null,empty)
   list.append(empty)
  }
 }
 function unload(){
  audio.pause()
  const url=audio.getAttribute('src')
  audio.removeAttribute('src')
  audio.load()
  if(url)URL.revokeObjectURL(url)
 }
 function close(restore=true){
  const origin=session?.origin
  session=null
  unload()
  form.reset()
  editor.hidden=shade.hidden=true
  sync.inert=list.inert=add.disabled=false
  if(restore)(origin?.isConnected?origin:add).focus()
 }
 function dismiss(){
  if(busy)return
  if(session?.dirty&&!confirm('저장하지 않은 변경 사항을 버릴까요?'))return
  close()
 }
 signal.addEventListener('abort',()=>{stopRow();close(false);add.remove()},{once:true})
 document.addEventListener('keydown',e=>{
  if(session&&e.key==='Escape'){e.preventDefault();e.stopPropagation();dismiss()}
 },{capture:true,signal})
 shade.onclick=f.dismiss.onclick=dismiss
 form.oninput=e=>{if(e.target!==f.seek&&!choices.contains(e.target))session.dirty=true}
 function rate(value){
  session.rating=value
  for(const [i,b] of [...find('.song-stars').children].entries()){
   b.textContent=i<value?'★':'☆'
   b.setAttribute('aria-pressed',String(value===i+1))
  }
 }
 for(let i=1;i<=5;i++){
  const b=el('button','')
  b.type='button'
  b.setAttribute('aria-label',i+'점')
  b.onclick=()=>{rate(session.rating===i?0:i);session.dirty=true}
  find('.song-stars').append(b)
 }
 function track(name,blob){
  unload()
  const caption=find('.song-track')
  caption.textContent=name||''
  caption.title=name||''
  f.detach.hidden=!name
  f.playTrack.disabled=!blob
  f.playTrack.dataset.state='ready'
  f.playTrack.setAttribute('aria-label','재생')
  if(blob)audio.src=URL.createObjectURL(blob)
 }
 const timer=find('.song-seek small')
 const stamp=seconds=>Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0')
 function progress(){
  const duration=Number.isFinite(audio.duration)?audio.duration:0
  f.seek.disabled=!duration
  f.seek.max=duration||1
  f.seek.value=audio.currentTime
  timer.textContent=stamp(audio.currentTime)+' / '+stamp(duration)
 }
 audio.ontimeupdate=audio.ondurationchange=audio.onemptied=progress
 f.seek.oninput=()=>{audio.currentTime=Number(f.seek.value);progress()}
 progress()
 f.playTrack.onclick=async()=>{
  if(!audio.hasAttribute('src'))return loadTrack(session,session.link||session.song,true)
  if(!audio.paused)return audio.pause()
  try{await audio.play()}catch{if(session)message.textContent='파일 재생을 시작할 수 없습니다.'}
 }
 audio.onplay=()=>{f.playTrack.dataset.state='playing';f.playTrack.setAttribute('aria-label','일시 정지')}
 audio.onpause=()=>{f.playTrack.dataset.state='ready';f.playTrack.setAttribute('aria-label','재생')}
 audio.onerror=()=>{if(audio.hasAttribute('src'))message.textContent='이 브라우저에서 재생할 수 없는 파일입니다.'}
 const sources=find('.song-sources')
 function toggleSources(open){
  sources.hidden=!open
  f.attach.setAttribute('aria-expanded',String(open))
  choices.replaceChildren()
 }
 f.attach.onclick=()=>{
  if(!cloud)return f.file.click()
  toggleSources(sources.hidden)
 }
 f.pick.onclick=()=>{toggleSources(false);f.file.click()}
 f.file.onchange=()=>{
  const file=f.file.files[0]
  if(!file)return
  session.request++
  toggleSources(false)
  session.link=null
  session.file=file
  session.dirty=true
  message.textContent=''
  track(file.name,file)
  if(cloud)message.textContent='저장하면 Drive에 업로드됩니다. 같은 파일은 재사용합니다.'
 }
 f.detach.onclick=()=>{
  session.request++
  toggleSources(false)
  session.link=null
  session.file=null
  session.dirty=true
  f.file.value=''
  message.textContent=''
  track('')
 }
 f.drive.hidden=!cloud
 f.drive.onclick=async()=>{
  if(choices.childElementCount){choices.replaceChildren();return}
  if(!email){message.textContent='작곡 상단에서 Drive를 연결한 후 다시 열어 주세요.';return}
  const current=session
  const picker=el('select',''),search=el('input','')
  search.type='search'
  search.placeholder='음원 파일명 검색'
  search.setAttribute('aria-label',search.placeholder)
  picker.setAttribute('aria-label','Drive 음원 선택')
  picker.disabled=true
  picker.append(new Option('Drive 음원 불러오는 중…',''))
  choices.replaceChildren(search,picker)
  search.focus()
  try{
   const available=await audioIndex(service,email)
   if(current!==session||!picker.isConnected)return
   files=available.sort((a,b)=>a.name.localeCompare(b.name,'ko',{numeric:true}))
   function filter(){
    const query=search.value.trim().normalize().toLowerCase()
    const found=available.filter(file=>file.name.normalize().toLowerCase().includes(query))
    picker.replaceChildren(new Option(found.length?'음원 선택 · '+found.length+'개':'검색된 음원이 없습니다',''))
    picker.disabled=!found.length
    for(const file of found){
     const details=[file.name,file.modifiedTime?.slice(0,10),file.size?(Number(file.size)/1048576).toFixed(1)+' MB':'',file.id.slice(-5)].filter(Boolean).join(' · ')
     picker.append(new Option(details,file.id))
    }
   }
   search.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();picker.focus()}}
   search.oninput=filter
   filter()
   picker.onchange=()=>{
    const file=available.find(file=>file.id===picker.value)
    if(!file)return
    session.request++
    session.file=undefined
    f.file.value=''
    session.link=fileRef(file,email)
    session.dirty=true
    toggleSources(false)
    track(file.name)
    f.playTrack.disabled=false
    message.textContent='저장하면 선택한 Drive 원본에 연결됩니다.'
   }
  }catch(error){
   if(current===session&&picker.isConnected){choices.replaceChildren();message.textContent=explain(error)}
  }
 }
 async function loadTrack(state,item,play=false){
  const request=++state.request
  track(item.track)
  message.textContent='음원 불러오는 중…'
  try{
   const blob=item.driveId?await service.media(item.driveEmail,item.driveId):await localAudio(item)
   if(session!==state||request!==state.request)return
   message.textContent=''
   track(item.track,blob)
   if(play)await audio.play()
  }catch(error){
   if(session===state&&request===state.request){
    message.textContent=item.driveId?explain(error):'이 기기의 음원을 불러오지 못했습니다.'
    f.playTrack.disabled=false
   }
  }
 }
 async function edit(song,origin){
  if(session)return
  stopRow()
  const state=session={song,origin,request:0,id:song?.id||crypto.randomUUID()}
  form.reset()
  message.textContent=''
  editor.hidden=shade.hidden=false
  editor.scrollTop=0
  toggleSources(false)
  sync.inert=list.inert=add.disabled=true
  find('strong').textContent=song?'곡 메모 편집':'새 곡 메모'
  f.title.value=song?.title||''
  f.memo.value=song?.memo||''
  f.bpm.value=song?.bpm||''
  f.remove.hidden=!song
  rate(song?.rating||0)
  track(song?.track)
  f.title.focus({preventScroll:true})
  if(!song?.track)return
  if(song.driveId)f.playTrack.disabled=false
  else await loadTrack(state,song)
 }
 async function commit(remove){
  if(busy||!session)return
  const {song,id,file,rating}=session
  const title=f.title.value.trim()
  if(!remove&&cloud&&loading){message.textContent='음원 목록을 확인하고 있어요. 잠시 후 저장하세요.';return}
  if(!remove&&!title){message.textContent='제목을 입력하세요.';f.title.focus();return}
  if(remove&&!confirm(cloud?'메모를 삭제할까요? Drive의 음악 파일은 유지됩니다.':'이 메모와 첨부 음악을 삭제할까요?'))return
  const item={id,title,rating,bpm:f.bpm.value,memo:f.memo.value,
   track:file===undefined?song?.track:file?.name,mime:file===undefined?song?.mime:file?.type}
  const next=remove?songs.filter(s=>s.id!==id):song?songs.map(s=>s.id===id?item:s):[item,...songs]
  busy=form.inert=true
  message.textContent='저장 중…'
  try{
   if(cloud){
    if(!remove){
     if(file){
      if(!email)throw Error('drive')
      files??=await audioIndex(service,email)
      Object.assign(item,await pushAudio(service,email,files,file))
     }else if(session.link)Object.assign(item,session.link)
     else if(file!==null&&song?.driveId)Object.assign(item,{driveId:song.driveId,driveEmail:song.driveEmail})
    }
    revision=await saveRemote(service,seal,revision,next,imported)
    songs=next
    if(!signal.aborted){render();close();syncMessage.textContent=remove?'메모 삭제 완료':'D1 저장 완료'}
    return
   }
   const blob=await seal(new TextEncoder().encode(JSON.stringify(next)))
   const music=!remove&&file?await seal(await file.arrayBuffer()):null
   const version=crypto.randomUUID()
   await new Promise((resolve,reject)=>{
    const tx=database.transaction('vault','readwrite'),store=tx.objectStore('vault')
    const check=store.get(catalog)
    check.onsuccess=()=>{
     if(check.result?.revision!==revision){tx.abort();return}
     store.put({blob,revision:version},catalog)
     if(remove||file===null)store.delete(audioKey(id))
     else if(music)store.put(music,audioKey(id))
    }
    tx.oncomplete=resolve
    tx.onabort=()=>reject(tx.error||new Error('conflict'))
   })
   revision=version
   songs=next
   if(!signal.aborted){render();close()}
  }catch(e){
   message.textContent=cloud?explain(e):e.message==='conflict'?'다른 탭에서 변경됐어요. 작곡 메뉴를 다시 열어 주세요.':'저장하지 못했어요. 파일 크기와 브라우저 저장 공간을 확인하세요.'
  }finally{busy=form.inert=false}
 }
 form.onsubmit=e=>{e.preventDefault();commit(false)}
 f.remove.onclick=()=>commit(true)
 add.onclick=()=>edit(null,add)
 if(localStorage.getItem('starport-page-motion')==='0')host.classList.add('song-still')
 await refresh()
}
