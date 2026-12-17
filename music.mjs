// Metadata and audio are encrypted separately so opening the list never decodes tracks.
const catalog='songs-v1'
const audioKey=id=>'song-audio:'+id
function el(tag,cls,text=''){
 const node=document.createElement(tag)
 node.className=cls
 node.textContent=text
 return node
}
export async function mountSongs(host,bar,signal,{db,record,seal,openRecord}){
 const database=await db
 const saved=await record('get',catalog)
 let songs=saved?JSON.parse(new TextDecoder().decode(await openRecord(saved.blob))):[]
 let revision=saved?.revision,session,busy=false
 if(signal.aborted)return
 const add=el('button','song-add','＋ 추가')
 bar.insertBefore(add,bar.querySelector('#closeBtn'))
 host.innerHTML=`<div class="song-head"><div>제목</div><div>별점</div><div>BPM</div><div>메모</div></div>
 <div class="song-list"></div><small>이 브라우저에 암호화해 저장합니다. 사이트 데이터를 지우면 메모와 음악도 삭제됩니다.</small>
 <div class="song-shade" hidden></div><div role="region" class="song-editor" hidden aria-label="곡 메모 편집">
 <form>
 <div class="song-top"><strong></strong><button type="button" name="dismiss" aria-label="닫기">×</button></div>
 <label>제목<input name="title" required maxlength="160" placeholder="곡 이름"></label>
 <div class="song-pair"><div>별점<div class="song-stars" role="group" aria-label="별점"></div></div>
 <label>BPM<input name="bpm" type="number" min="1" max="999" step="0.01" placeholder="120"></label></div>
 <label>메모<textarea name="memo" rows="6" placeholder="곡의 아이디어, 편곡 방향, 수정할 부분…"></textarea></label>
 <div class="song-player">
 <div class="song-top"><strong>♫ 음악 플레이어</strong><button name="pick" type="button">음악 파일 선택</button></div>
 <input name="file" type="file" accept="audio/*,.mp3,.wav,.m4a,.flac,.ogg" hidden>
 <div class="song-track"></div><div class="song-transport"><button type="button" aria-label="재생" name="playTrack">▶︎</button><div class="song-seek"><input type="range" name="seek" aria-label="재생 위치" value="0" min="0" step="0.1"><small></small></div><audio preload="metadata"></audio></div>
 <button name="detach" type="button">첨부 해제</button></div>
 <div class="song-error" role="status"></div>
 <div class="song-end"><button name="remove" type="button">삭제</button><button type="submit" name="save">저장</button></div>
 </form></div>`
 const find=s=>host.querySelector(s),list=find('.song-list'),editor=find('.song-editor'),shade=find('.song-shade')
 const form=find('form'),f=form.elements,audio=find('audio'),message=find('.song-error')
 function render(){
  list.replaceChildren()
  for(const song of songs){
   const row=el('button','song-row')
   row.type='button'
   row.append(el('div','song-title',(song.track?'♫  ':'')+song.title),
    el('div','song-score','★'.repeat(song.rating)+'☆'.repeat(5-song.rating)),
    el('div','',song.bpm||'—'),el('div','song-summary',song.memo||'—'))
   row.onclick=()=>edit(song,row)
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
  list.inert=add.disabled=false
  if(restore)(origin?.isConnected?origin:add).focus()
 }
 function dismiss(){
  if(busy)return
  if(session?.dirty&&!confirm('저장하지 않은 변경 사항을 버릴까요?'))return
  close()
 }
 signal.addEventListener('abort',()=>{close(false);add.remove()},{once:true})
 document.addEventListener('keydown',e=>{
  if(session&&e.key==='Escape'){e.preventDefault();e.stopPropagation();dismiss()}
 },{capture:true,signal})
 shade.onclick=f.dismiss.onclick=dismiss
 form.oninput=e=>{if(e.target!==f.seek)session.dirty=true}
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
  find('.song-track').textContent=name||'음악 파일을 선택하면 여기서 재생할 수 있어요.'
  f.detach.hidden=!name
  f.playTrack.disabled=!blob
  f.playTrack.textContent='▶︎'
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
  if(!audio.paused)return audio.pause()
  try{await audio.play()}catch{if(session)message.textContent='파일 재생을 시작할 수 없습니다.'}
 }
 audio.onplay=()=>{f.playTrack.textContent='Ⅱ';f.playTrack.setAttribute('aria-label','일시 정지')}
 audio.onpause=()=>{f.playTrack.textContent='▶︎';f.playTrack.setAttribute('aria-label','재생')}
 audio.onerror=()=>{if(audio.hasAttribute('src'))message.textContent='이 브라우저에서 재생할 수 없는 파일입니다.'}
 f.pick.onclick=()=>f.file.click()
 f.file.onchange=()=>{
  const file=f.file.files[0]
  if(!file)return
  session.file=file
  session.dirty=true
  message.textContent=''
  track(file.name,file)
 }
 f.detach.onclick=()=>{
  session.file=null
  session.dirty=true
  f.file.value=''
  track('')
 }
 async function edit(song,origin){
  if(session)return
  const state=session={song,origin,id:song?.id||crypto.randomUUID()}
  form.reset()
  message.textContent=''
  editor.hidden=shade.hidden=false
  editor.scrollTop=0
  list.inert=add.disabled=true
  find('strong').textContent=song?'곡 메모 편집':'새 곡 메모'
  f.title.value=song?.title||''
  f.memo.value=song?.memo||''
  f.bpm.value=song?.bpm||''
  f.remove.hidden=!song
  rate(song?.rating||0)
  track(song?.track)
  f.title.focus({preventScroll:true})
  if(!song?.track)return
  try{
   const bytes=await openRecord(await record('get',audioKey(song.id)))
   if(session===state&&state.file===undefined)track(song.track,new Blob([bytes],{type:song.mime}))
  }catch{if(session===state&&state.file===undefined)message.textContent='첨부 음악을 불러올 수 없습니다.'}
 }
 async function commit(remove){
  if(busy||!session)return
  const {song,id,file,rating}=session
  const title=f.title.value.trim()
  if(!remove&&!title){message.textContent='제목을 입력하세요.';f.title.focus();return}
  if(remove&&!confirm('이 메모와 첨부 음악을 삭제할까요?'))return
  const item={id,title,rating,bpm:f.bpm.value,memo:f.memo.value,
   track:file===undefined?song?.track:file?.name,mime:file===undefined?song?.mime:file?.type}
  const next=remove?songs.filter(s=>s.id!==id):song?songs.map(s=>s.id===id?item:s):[item,...songs]
  busy=form.inert=true
  message.textContent='저장 중…'
  try{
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
   message.textContent=e.message==='conflict'?'다른 탭에서 변경됐어요. 작곡 메뉴를 다시 열어 주세요.':'저장하지 못했어요. 파일 크기와 브라우저 저장 공간을 확인하세요.'
  }finally{busy=form.inert=false}
 }
 form.onsubmit=e=>{e.preventDefault();commit(false)}
 f.remove.onclick=()=>commit(true)
 add.onclick=()=>edit(null,add)
 if(localStorage.getItem('starport-page-motion')==='0')host.classList.add('song-still')
 render()
}
