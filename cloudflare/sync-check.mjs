import assert from 'node:assert/strict'
import worker from './google-worker.mjs'

import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
const db = new DatabaseSync(':memory:')
db.exec(readFileSync(new URL('./device-schema.sql',import.meta.url),'utf8'))
db.exec(readFileSync(new URL('./security-schema.sql',import.meta.url),'utf8'))
db.exec(readFileSync(new URL('./google-schema.sql',import.meta.url),'utf8'))
function query(sql,args=[]){
  return {bind:(...values)=>query(sql,values),first:()=>db.prepare(sql).get(...args),run:()=>db.prepare(sql).run(...args),all:()=>({results:db.prepare(sql).all(...args)})}
}
const url = 'https://starport.example.workers.dev'
const env = {
  GOOGLE_CLIENT_ID: 'fake-client',
  GOOGLE_CLIENT_SECRET: 'fake-secret',
  GOOGLE_REDIRECT_URI: url + '/google/callback',
  TOKEN_SECRET: 't'.repeat(40),
  ACCESS_SECRET: 'a'.repeat(40),
  DB: {prepare:query}
}
const call = (data, credential) => worker.fetch(new Request(url, {
  method: 'POST',
  headers: { 'CF-Connecting-IP':'192.0.2.123','User-Agent':'Android Chrome', Origin: 'https://sengsongsang.github.io', Authorization: 'Bearer ' + credential },
  body: JSON.stringify(data)
}), env)

assert.equal((await call({ action: 'status' }, 'wrong')).status, 403)
assert.equal((await call({ action: 'read', service: 4, target: 'https://example.com/' }, env.ACCESS_SECRET)).status, 400)
const { session, expires } = await (await call({ action: 'remember' }, env.ACCESS_SECRET)).json()
assert(expires > Date.now())
assert.equal((await call({ action: 'status' }, session)).status, 200)
assert.equal((await call({ action: 'status' }, session.replace(/.$/, 'A'))).status, 403)
assert.equal((await call({ action: 'remember' }, session)).status, 403)
const extra=await (await call({action:'remember'},env.ACCESS_SECRET)).json()
const snapshot=await (await call({action:'security'},session)).json()
assert.equal(snapshot.devices.length,2)
assert.equal(snapshot.devices[0].client,'Android · Chrome')
assert.equal(snapshot.events[0].location,'192.0.*.*')
assert.equal((await call({action:'security'},'wrong')).status,403)
assert(!JSON.stringify(snapshot).includes(session))
assert.equal(snapshot.devices[0].current,1)
assert(!JSON.stringify(snapshot).includes('session_hash'))
const revoke={action:'revokeDevice',id:snapshot.devices[1].id,expires:extra.expires}
assert.equal((await call(revoke,session)).status,403)
assert.equal((await call({...revoke,expires:0},env.ACCESS_SECRET)).status,409)
assert.equal((await call(revoke,env.ACCESS_SECRET)).status,200)
assert.equal((await call({action:'security'},extra.session)).status,403)
assert.equal((await call({action:'renew'},extra.session)).status,403)
assert.equal((await (await call({action:'security'},session)).json()).events[0].kind,'revoke')
const realNow = Date.now
const day = 86400000
try {
  Date.now = () => expires - day
  const renewal = await (await call({action:'renew'},session)).json()
  assert.equal(renewal.expires, Date.now()+30*day)
  Date.now = () => expires + day
  assert.equal((await call({action:'status'},session)).status,200)
  const other = await (await call({action:'remember'},env.ACCESS_SECRET)).json()
  assert.equal((await call({action:'forget'},other.session)).status,200)
  assert.equal((await call({action:'renew'},other.session)).status,403)
  assert.equal((await call({action:'status'},session)).status,200)
  Date.now = () => renewal.expires
  assert.equal((await call({action:'renew'},session)).status,403)
  assert.equal((await call({action:'status'},session)).status,403)
} finally {Date.now=realNow}
console.log('STARPORT Worker access and device session checks passed.')

// Independent Google slots, using only in-memory D1 and synthetic OAuth responses.
env.DB.batch=statements=>statements.map(statement=>({meta:statement.run()}))
db.exec(readFileSync(new URL('./music-schema.sql',import.meta.url),'utf8'))
const saveSong=revision=>call({action:'songSave',data:{revision,ciphertext:'a'.repeat(64)}},env.ACCESS_SECRET)
assert.equal((await call({action:'songList'},'invalid')).status,403)
assert.deepEqual(await (await call({action:'songList'},env.ACCESS_SECRET)).json(),{revision:0})
assert.equal((await saveSong(0)).status,200)
assert.equal((await saveSong(0)).status,409)
assert.equal((await saveSong(1)).status,200)
assert.equal((await saveSong(1)).status,409)
assert.equal((await (await call({action:'songList'},env.ACCESS_SECRET)).json()).revision,2)
db.exec(readFileSync(new URL('./chorder-schema.sql',import.meta.url),'utf8'))
const saveChorder=revision=>call({action:'chorderSave',data:{revision,ciphertext:'a'.repeat(64)}},env.ACCESS_SECRET)
assert.equal((await call({action:'chorderList'},'invalid')).status,403)
assert.deepEqual(await (await call({action:'chorderList'},env.ACCESS_SECRET)).json(),{revision:0})
assert.equal((await saveChorder(0)).status,200)
assert.equal((await saveChorder(0)).status,409)
assert.equal((await saveChorder(1)).status,200)
assert.equal((await saveChorder(1)).status,409)
assert.equal((await (await call({action:'chorderList'},env.ACCESS_SECRET)).json()).revision,2)
const originalFetch=globalThis.fetch
const links=async()=>Object.fromEntries((await (await call({action:'status'},env.ACCESS_SECRET)).json()).map(x=>[x.slot,x.email]))
let approved,scope,sent
async function authorize(slot,email,chosen=email){
 const connection=await call({action:'connect',slot,email},env.ACCESS_SECRET)
 const params=new URL((await connection.json()).url).searchParams
 assert.equal(params.get('login_hint'),email)
 scope=params.get('scope')
 assert.equal(scope.split(' ').length,slot==='calendar'?5:slot==='drive'?4:3)
 approved=chosen
 const callback=new URL(env.GOOGLE_REDIRECT_URI)
 callback.search=new URLSearchParams({code:'fake',state:params.get('state')})
 return worker.fetch(new Request(callback),env)
}
try{
 globalThis.fetch=async (url,options)=>{
  if(url==='https://oauth2.googleapis.com/token'){
   const refresh=options.body.get('refresh_token')
   return Response.json({access_token:refresh||'test',refresh_token:approved,scope})
  }
  if(url==='https://openidconnect.googleapis.com/v1/userinfo')return Response.json({email_verified:true,email:approved})
  sent={url,options}
  return Response.json({source:options.headers.Authorization})
 }
 const primary='primary@example.test',drive='files@example.test',calendar='dates@example.test'
 // Simulate a pre-split link with its original AES-GCM associated data.
 const encoder=new TextEncoder()
 const digest=await crypto.subtle.digest('SHA-256',encoder.encode('STARPORT Google tokens '+env.TOKEN_SECRET))
 const key=await crypto.subtle.importKey('raw',digest,'AES-GCM',false,['encrypt'])
 const iv=crypto.getRandomValues(new Uint8Array(12))
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode('mail')},key,encoder.encode(primary))
 db.prepare('INSERT INTO google_links VALUES (?,?,?)').run('mail',primary,Buffer.concat([iv,Buffer.from(encrypted)]).toString('base64'))
 assert.equal((await authorize('drive',drive,primary)).status,403)
 assert.deepEqual(await links(),{mail:primary})
 assert.equal((await authorize('drive',drive)).status,200)
 assert.ok(scope.includes('/drive.readonly')&&scope.includes('/drive.file'))
 const audioRequest={action:'songAudio',email:drive,id:'test-file',service:3}
 assert.equal((await call({...audioRequest,email:primary},env.ACCESS_SECRET)).status,409)
 assert.equal((await call({...audioRequest,id:'bad/path'},env.ACCESS_SECRET)).status,400)
 const fakeGoogle=globalThis.fetch
 let audioType='application/pdf'
 globalThis.fetch=async(endpoint,options)=>{
  if(endpoint.includes('files/test-file')){
   assert.equal(options.headers.Authorization,'Bearer '+drive)
   if(endpoint.includes('alt=media'))return new Response('music')
   return Response.json({mimeType:audioType})
  }
  if(endpoint.includes('uploadType=resumable')){
   assert.equal(options.headers.Authorization,'Bearer '+drive)
   assert.equal(JSON.parse(options.body).name,'테스트.wav')
   return new Response(null,{headers:{Location:'https://www.googleapis.com/upload/drive/v3/files?upload_id=FAKE'}})
  }
  if(endpoint.includes('upload_id=FAKE')){
   assert.equal(options.method,'PUT')
   assert.equal(await new Response(options.body).text(),'music')
   return Response.json({id:'test-file'})
  }
  return fakeGoogle(endpoint,options)
 }
 assert.equal((await call(audioRequest,env.ACCESS_SECRET)).status,415)
 audioType='audio/wav'
 assert.equal(await (await call(audioRequest,env.ACCESS_SECRET)).text(),'music')
 const upload=await worker.fetch(new Request(url,{method:'POST',headers:{
  Origin:'https://sengsongsang.github.io',Authorization:'Bearer '+env.ACCESS_SECRET,
  'X-Drive-Account':encodeURIComponent(drive),'X-Song-Name':encodeURIComponent('테스트.wav'),
  'Content-Type':'audio/wav','Content-Length':'5'},body:'music'}),env)
 assert.deepEqual(await upload.json(),{id:'test-file'})
 globalThis.fetch=fakeGoogle
 console.log('Encrypted song catalog, audio read and upload checks passed.')
 assert.equal((await authorize('calendar',calendar)).status,200)
 assert.deepEqual(await links(),{gmail:primary,drive,calendar})
 assert.ok(scope.includes('/calendar.calendarlist.readonly'))
 const calendarRead=async (path,service=4)=>(await call({action:'read',service,email:calendar,target:'https://'+path},env.ACCESS_SECRET)).status
 const listPath='www.googleapis.com/calendar/v3/users/me/calendarList'
 assert.equal(await calendarRead(listPath),200)
 assert.equal(await calendarRead(listPath,3),400)
 assert.equal(await calendarRead('www.googleapis.com/calendar/v3/calendars/ko.south_korea%23holiday%40group.v.calendar.google.com/events'),200)
 assert.equal(await calendarRead('www.googleapis.com/calendar/v3/calendars/other%2Facl/events'),400)
 assert.equal(await calendarRead('tasks.googleapis.com/tasks/v1/users/@me/lists'),200)
 assert.equal(await calendarRead('tasks.googleapis.com/tasks/v1/lists/example/tasks'),200)
 assert.equal(await calendarRead('tasks.googleapis.com/tasks/v1/lists/example/tasks/other'),400)
 const task={action:'createTask',service:4,email:calendar,data:{title:'Test',due:'2027-01-01T00:00:00.000Z',attendees:['ignored']}}
 const post=body=>call(body,env.ACCESS_SECRET).then(r=>r.status)
 assert.equal(await post({...task,service:2}),400)
 assert.equal(await post({...task,email:drive}),409)
 assert.equal(await post({...task,target:'https://example.com'}),400)
 assert.equal(await post(task),200)
 assert.equal(sent.options.method,'POST')
 assert.equal(sent.url,'https://tasks.googleapis.com/tasks/v1/lists/@default/tasks')
 assert.deepEqual(JSON.parse(sent.options.body),{title:'Test',due:task.data.due})
 const event={...task,action:'createEvent',data:{title:'Test',start:task.data.due,end:'2027-01-01T01:00:00.000Z',zone:'Asia/Seoul',weekly:true}}
 assert.equal(await post(event),200)
 assert.deepEqual(JSON.parse(sent.options.body).recurrence,['RRULE:FREQ=WEEKLY'])
 assert.equal(await post({...event,data:{...event.data,end:event.data.start}}),400)

 const targets=['gmail.googleapis.com/gmail/v1/users/me/labels/INBOX','www.googleapis.com/drive/v3/about','www.googleapis.com/calendar/v3/calendars/primary/events']
 for(const [i,target] of targets.entries()){
  const response=await call({action:'read',service:i+2,target:'https://'+target},env.ACCESS_SECRET)
  assert.equal((await response.json()).source,'Bearer '+[primary,drive,calendar][i])
 }
 assert.equal((await authorize('gmail','new@example.test')).status,200)
 assert.equal((await call({action:'disconnect',slot:'drive'},env.ACCESS_SECRET)).status,200)
 assert.deepEqual(await links(),{gmail:'new@example.test',calendar})
 const switchTo=(slot,email)=>call({action:'switch',slot,email},env.ACCESS_SECRET)
 assert.equal((await switchTo('calendar',primary)).status,409)
 assert.equal((await switchTo('gmail',primary)).status,200)
 assert.deepEqual(await links(),{gmail:primary,calendar})
 const saved=await (await call({action:'status',includeSaved:true},env.ACCESS_SECRET)).json()
 assert.deepEqual(Object.fromEntries(saved.filter(r=>r.inactive).map(r=>[r.slot,r.email])),{gmail:'new@example.test',drive:primary})
 assert(saved.every(row=>!('sealed' in row)))
 assert.equal((await switchTo('gmail','unknown@example.test')).status,409)
 assert.deepEqual(await links(),{gmail:primary,calendar})
 assert.equal((await switchTo('drive',primary)).status,200)
 assert.equal((await switchTo('gmail','new@example.test')).status,200)
 const readGmail=async email=>call({action:'read',service:2,target:'https://'+targets[0],email},env.ACCESS_SECRET)
 assert.equal((await readGmail(primary)).status,409)
 assert.equal((await (await readGmail('new@example.test')).json()).source,'Bearer new@example.test')
 await call({action:'disconnect',slot:'gmail',email:'new@example.test'},env.ACCESS_SECRET)
 assert.equal((await switchTo('gmail','new@example.test')).status,409)
 assert.equal((await switchTo('gmail',primary)).status,200)
 assert.deepEqual(await links(),{gmail:primary,drive:primary,calendar})
}finally{globalThis.fetch=originalFetch}
console.log('Independent Google account checks passed.')
