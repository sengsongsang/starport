const site = 'https://sengsongsang.github.io'
const scopes = {
  gmail: ['gmail.readonly'],
  drive: ['drive.readonly','drive.file'],
  calendar: ['calendar.events','tasks','calendar.calendarlist.readonly']
}
function randomBytes(size) {
  return crypto.getRandomValues(new Uint8Array(size))
}
function encode(bytes) {
  return btoa(String.fromCharCode(...bytes))
}
function decode(value) {
  return Uint8Array.from(atob(value), char => char.charCodeAt(0))
}
async function seal(env, value, slot, opening = false) {
  const encoder = new TextEncoder()
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode('STARPORT Google tokens ' + env.TOKEN_SECRET))
  const key = await crypto.subtle.importKey('raw', digest, 'AES-GCM', false, ['encrypt', 'decrypt'])
  const data = opening ? decode(value) : encoder.encode(value)
  const iv = opening ? data.slice(0, 12) : randomBytes(12)
  const params = {name: 'AES-GCM', iv, additionalData: encoder.encode(slot)}
  if (opening) return new TextDecoder().decode(await crypto.subtle.decrypt(params, key, data.slice(12)))
  const encrypted = await crypto.subtle.encrypt(params, key, data)
  return encode([...iv, ...new Uint8Array(encrypted)])
}
async function token(env, params) {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({...params, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET})
  })
  return {ok: response.ok, ...(await response.json())}
}
// Old mail rows cover both services. Split only on an explicit change and
// re-encrypt the untouched service under its own authenticated slot name.
async function splitMail(env, slot) {
  if (slot !== 'gmail' && slot !== 'drive') return []
  const legacy = await env.DB.prepare("SELECT email,sealed FROM google_links WHERE slot='mail'").first()
  if (!legacy) return []
  const sibling = slot === 'gmail' ? 'drive' : 'gmail'
  const value = await seal(env, legacy.sealed, 'mail', true)
  return [
    env.DB.prepare("INSERT OR IGNORE INTO google_links SELECT ?,email,? FROM google_links WHERE slot='mail' AND sealed=?")
      .bind(sibling, await seal(env,value,sibling), legacy.sealed),
    env.DB.prepare("INSERT OR IGNORE INTO google_links SELECT ?,email,? FROM google_links WHERE slot='mail' AND sealed=?")
      .bind(slot, await seal(env,value,slot), legacy.sealed),
    env.DB.prepare("DELETE FROM google_links WHERE slot='mail' AND sealed=?").bind(legacy.sealed)
  ]
}
// Only the active row is used for reads. Parked credentials retain the same
// service-bound AES-GCM associated data. All swaps run in one D1 transaction.
function parkCurrent(db,slot,required=null){
  return db.prepare(`INSERT OR REPLACE INTO google_links(slot,email,sealed)
    SELECT 'saved:' || slot || ':' || lower(email),email,sealed FROM google_links
    WHERE slot=? AND (? IS NULL OR EXISTS(SELECT 1 FROM google_links WHERE slot=?))`)
    .bind(slot,required,required)
}
const taskURL='https://tasks.googleapis.com/tasks/v1/lists/@default/tasks'
const eventURL='https://www.googleapis.com/calendar/v3/calendars/primary/events'
function creation(action,data) {
  if(typeof data?.title!=='string'||!data.title.trim()||data.title.length>500)return
  const title=data.title.trim()
  const valid=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v
  if(action==='createTask'){
    if(!valid(data.due)||!data.due.endsWith('T00:00:00.000Z'))return
    return {title,due:data.due}
  }
  if(!valid(data.start)||!valid(data.end)||data.end<=data.start||typeof data.weekly!=='boolean')return
  try { new Intl.DateTimeFormat('en',{timeZone:data.zone}) } catch { return }
  if(typeof data.zone!=='string'||!data.zone)return
  return {summary:title,start:{dateTime:data.start,timeZone:data.zone},end:{dateTime:data.end,timeZone:data.zone},
    ...(data.weekly?{recurrence:['RRULE:FREQ=WEEKLY']}:{})}
}
// Single-owner encrypted catalog. The server never receives the unlock key.
async function catalog(db,action,data,reply){
  const table=action.startsWith('chorder')?'chorder_catalog':'song_catalog'
  if(action.endsWith('List')){
    return reply(await db.prepare(`SELECT revision,ciphertext FROM ${table} WHERE id=1`).first()||{revision:0})
  }
  const {revision,ciphertext}=data||{}
  if(!Number.isSafeInteger(revision)||revision<0||typeof ciphertext!=='string'||ciphertext.length<40||
    ciphertext.length>1500000||!/^[A-Za-z0-9+/]+={0,2}$/.test(ciphertext))return reply({},400)
  const changed=revision===0
    ?await db.prepare(`INSERT OR IGNORE INTO ${table} VALUES(1,1,?) RETURNING revision`).bind(ciphertext).first()
    :await db.prepare(`UPDATE ${table} SET revision=revision+1,ciphertext=? WHERE id=1 AND revision=? RETURNING revision`).bind(ciphertext,revision).first()
  return changed?reply(changed):reply({},409)
}
async function audioFile(request,action,id,auth,headers,reply){
  if(action==='songAudio'){
    if(typeof id!=='string'||!/^[-\w]{1,200}$/.test(id))return reply({},400)
    const url='https://www.googleapis.com/drive/v3/files/'+id+'?supportsAllDrives=true'
    const info=await fetch(url+'&fields=mimeType,trashed',auth)
    if(!info.ok)return reply({},info.status)
    const meta=await info.json()
    if(meta.trashed||!meta.mimeType?.startsWith('audio/'))return reply({},415)
    const file=await fetch(url+'&alt=media',auth)
    if(!file.ok)return reply({},file.status)
    return new Response(file.body,{headers:{...headers,'Content-Type':meta.mimeType,'X-Content-Type-Options':'nosniff'}})
  }
  const name=decodeURIComponent(request.headers.get('X-Song-Name')||'')
  const mimeType=request.headers.get('Content-Type')
  const size=Number(request.headers.get('Content-Length'))
  if(!name||name.length>255||!/^audio\/[\w.+-]+$/.test(mimeType)||!request.body)return reply({},400)
  if(!Number.isSafeInteger(size)||size<1||size>90*1024*1024)return reply({},413)
  const init=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,mimeType',{
    method:'POST',redirect:'error',headers:{...auth.headers,'Content-Type':'application/json','X-Upload-Content-Type':mimeType,'X-Upload-Content-Length':String(size)},
    body:JSON.stringify({name,mimeType})
  })
  if(!init.ok)return reply({},init.status)
  const destination=new URL(init.headers.get('Location'))
  if(destination.origin!=='https://www.googleapis.com'||!destination.pathname.startsWith('/upload/drive/'))return reply({},502)
  const uploaded=await fetch(destination.href,{method:'PUT',redirect:'error',headers:{'Content-Type':mimeType},body:request.body})
  if(!uploaded.ok)return reply({},uploaded.status)
  return reply(await uploaded.json())
}
function permitted(service, raw) {
  if(typeof raw!=='string')return false
  let url
  try { url=new URL(raw) } catch { return false }
  if (url.username || url.password || url.protocol !== 'https:' || url.port) return false
  if (service === 2) return url.hostname === 'gmail.googleapis.com' &&
    /^\/gmail\/v1\/users\/me\/(labels\/INBOX|messages(\/[a-zA-Z0-9_-]+)?)$/.test(url.pathname)
  if(service===4&&url.hostname==='tasks.googleapis.com'){
    return url.pathname==='/tasks/v1/users/@me/lists'||/^\/tasks\/v1\/lists\/(?:@default|[a-zA-Z0-9_-]+=*)\/tasks$/.test(url.pathname)
  }
  if (url.hostname !== 'www.googleapis.com') return false
  if (service === 3) return ['/drive/v3/about', '/drive/v3/files'].includes(url.pathname)
  if(service!==4)return false
  if(url.pathname==='/calendar/v3/users/me/calendarList')return true
  const match=/^\/calendar\/v3\/calendars\/([^/]+)\/events$/.exec(url.pathname)
  if(!match)return false
  try { return /^[\w.+@#~-]+$/.test(decodeURIComponent(match[1])) } catch { return false }
}
const sessionLifetime = 30 * 24 * 60 * 60 * 1000
const utf8 = new TextEncoder()

async function sessionKey(env) {
  return crypto.subtle.importKey('raw', utf8.encode('STARPORT device session: ' + env.ACCESS_SECRET), {name:'HMAC', hash:'SHA-256'}, false, ['sign','verify'])
}

async function issueSession(env) {
  const expires = Date.now() + sessionLifetime
  const payload = expires + '.' + encode(randomBytes(24))
  const signature = await crypto.subtle.sign('HMAC', await sessionKey(env), utf8.encode(payload))
  return {session:'device.'+payload+'.'+encode(new Uint8Array(signature)), expires}
}

// Existing signed tokens retain their original deadline until first renewal.
// Only a digest and inactivity deadline are stored. Zero marks a logout.
async function deviceSession(env, value) {
  const match = /^device\.(\d{13})\.([A-Za-z0-9+/]{32})\.([A-Za-z0-9+/]{43}=)$/.exec(value)
  if (!match || !(await crypto.subtle.verify('HMAC', await sessionKey(env), decode(match[3]), utf8.encode(match[1]+'.'+match[2])))) return null
  const hash = encode(new Uint8Array(await crypto.subtle.digest('SHA-256',utf8.encode(match[1]+'.'+match[2]))))
  const row = await env.DB.prepare('SELECT expires FROM device_sessions WHERE session_hash=?').bind(hash).first()
  return (row?.expires ?? Number(match[1])) > Date.now() ? hash : null
}

async function updateDevice(env, hash, revoke) {
  const now = Date.now()
  const expires = revoke ? 0 : now + sessionLifetime
  const row = await env.DB.prepare(`INSERT INTO device_sessions(session_hash,expires) VALUES (?,?)
    ON CONFLICT(session_hash) DO UPDATE SET expires=excluded.expires
    WHERE device_sessions.expires > ? RETURNING expires`).bind(hash,expires,now).first()
  return row
}

function clientInfo(request){
  const agent=request.headers.get('user-agent')||''
  const os=/Android/.test(agent)?'Android':/iPhone|iPad/.test(agent)?'iOS':/Windows/.test(agent)?'Windows':/Macintosh/.test(agent)?'macOS':/Linux/.test(agent)?'Linux':'기기 미상'
  const browser=/Edg/.test(agent)?'Edge':/SamsungBrowser/.test(agent)?'Samsung Internet':/Firefox|FxiOS/.test(agent)?'Firefox':/Chrome|CriOS/.test(agent)?'Chrome':/Safari/.test(agent)?'Safari':'브라우저 미상'
  const ip=request.headers.get('CF-Connecting-IP')||''
  const masked=/^\d+\.\d+\.\d+\.\d+$/.test(ip)?ip.split('.').slice(0,2).join('.')+'.*.*':
    /^[a-f0-9]+:[a-f0-9]+:/i.test(ip)?ip.split(':').slice(0,2).join(':')+':…':''
  return [os+' · '+browser,[request.cf?.country,masked].filter(Boolean).join(' · ')]
}

async function audit(db,request,kind,subject=null){
  try{
    const now=Date.now()
    await db.prepare('INSERT INTO security_events(happened,kind,subject,client,location) VALUES(?,?,?,?,?)')
      .bind(now,kind,subject,...clientInfo(request)).run()
    await db.prepare('DELETE FROM security_events WHERE happened<=? OR id<=(SELECT MAX(id)-100 FROM security_events)')
      .bind(now-sessionLifetime).run()
  }catch{console.error('Security event unavailable')}
}

async function overview(db,device){
  const now=Date.now()
  const {results:devices}=await db.prepare(`SELECT d.rowid AS id,d.expires,d.session_hash=? AS current,
    e.client,e.location FROM device_sessions d LEFT JOIN security_events e
    ON e.id=(SELECT MAX(id) FROM security_events WHERE subject=d.session_hash AND kind IN ('remember','resume'))
    WHERE d.expires>? ORDER BY current DESC,d.expires DESC`).bind(device,now).all()
  const {results:events}=await db.prepare(`SELECT happened,kind,client,location FROM security_events
    WHERE happened>? ORDER BY id DESC LIMIT 30`).bind(now-sessionLifetime).all()
  return {devices:devices.map(row=>({...row,last:row.expires-sessionLifetime})),events}
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const origin = request.headers.get('Origin')
    const headers = {'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': site, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'authorization, content-type, x-song-name, x-drive-account', 'Content-Type': 'application/json'}
    const reply = (body, status = 200) => Response.json(body, {status, headers})
    const redirect = env.GOOGLE_REDIRECT_URI
    if (!env.DB || !redirect || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || env.TOKEN_SECRET?.length < 32 || !env.TOKEN_SECRET) return reply({error:'서버 설정 필요'}, 503)
    let stage = 'request'
    try {
      if (request.method === 'GET' && url.pathname === '/google/callback') {
        const code = url.searchParams.get('code')
        const state = url.searchParams.get('state')
        const entry = await env.DB.prepare('DELETE FROM google_pending WHERE state=? AND expires>? RETURNING slot').bind(state, Date.now()).first()
        if (!code || !entry) return reply({error:'연결 요청이 만료되었거나 취소되었습니다.'}, 400)
        const result = await token(env, {code, redirect_uri: redirect, grant_type: 'authorization_code'})
        if (!result.ok || !result.refresh_token) return reply({error:'오프라인 권한이 필요합니다.'}, 400)
        const account = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {headers:{Authorization:'Bearer '+result.access_token}})
        const profile = await account.json()
        const [slot, expected] = entry.slot.split(':')
        if (!Object.hasOwn(scopes,slot)) return reply({error:'다시 연결해 주세요.'},400)
        if (!account.ok || profile.email_verified !== true || !expected || profile.email?.toLowerCase() !== expected.toLowerCase()) return reply({error:'설정된 Google 계정을 선택해 주세요.'}, 403)
        const granted = new Set((result.scope || '').split(' '))
        if (!scopes[slot].every(scope => granted.has('https://www.googleapis.com/auth/'+scope))) return reply({error:'필요한 Google 권한을 승인해 주세요.'}, 403)
        const sealed = await seal(env, result.refresh_token, slot)
        await env.DB.batch([
          ...await splitMail(env,slot),
          parkCurrent(env.DB,slot),
          env.DB.prepare('DELETE FROM google_links WHERE slot=?').bind('saved:'+slot+':'+expected),
          env.DB.prepare('INSERT INTO google_links VALUES (?,?,?) ON CONFLICT(slot) DO UPDATE SET email=excluded.email,sealed=excluded.sealed').bind(slot,profile.email,sealed)
        ])
        return new Response('Google 연결 완료. 이 창을 닫아 주세요. 반영되지 않으면 STARPORT에서 일괄 연결을 눌러 주세요.', {headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}})
      }
      if (origin !== site) return reply({}, 403)
      if (request.method === 'OPTIONS') return new Response(null,{status:204,headers})
      if (request.method !== 'POST' || !env.ACCESS_SECRET || env.ACCESS_SECRET.length < 32) return reply({},403)
      const authorization = request.headers.get('Authorization') || ''
      const credential = authorization.startsWith('Bearer ') ? authorization.slice(7) : ''
      const passwordMatch = credential === env.ACCESS_SECRET
      const device = passwordMatch ? null : await deviceSession(env,credential)
      if (!passwordMatch && !device) return reply({},403)
      const upload=request.headers.has('X-Song-Name')
      const {action, slot, email, includeSaved, service, target, data, id, expires, opening, login} = upload
        ?{action:'songUpload',service:3,email:decodeURIComponent(request.headers.get('X-Drive-Account')||'')}
        :await request.json()
      if(['songList','songSave','chorderList','chorderSave'].includes(action))return await catalog(env.DB,action,data,reply)
      const audio=action==='songAudio'||upload
      if(audio&&(service!==3||typeof email!=='string'||!email))return reply({},400)
      if (action === 'security') return reply(await overview(env.DB,device))
      if (action === 'revokeDevice') {
        if (!passwordMatch) return reply({},403)
        if (!Number.isSafeInteger(id)||!Number.isSafeInteger(expires)) return reply({},400)
        const removed=await env.DB.prepare('UPDATE device_sessions SET expires=0 WHERE rowid=? AND expires=? AND expires>? RETURNING session_hash')
          .bind(id,expires,Date.now()).first()
        if (!removed) return reply({},409)
        await audit(env.DB,request,'revoke',removed.session_hash)
        return reply({ok:true})
      }
      if (action === 'renew' || action === 'forget') {
        if (!device) return reply({},403)
        const updated = await updateDevice(env,device,action === 'forget')
        if (updated && (opening===true||action==='forget')) await audit(env.DB,request,action==='forget'?'forget':'resume',device)
        return updated ? reply(updated) : reply({},403)
      }
      if (action === 'remember') {
        if (!passwordMatch) return reply({},403)
        const saved=await issueSession(env)
        const hash=await deviceSession(env,saved.session)
        await env.DB.prepare('INSERT INTO device_sessions(session_hash,expires) VALUES(?,?)').bind(hash,saved.expires).run()
        await audit(env.DB,request,'remember',hash)
        return reply(saved)
      }
      if (action==='status' && passwordMatch && login===true) await audit(env.DB,request,'login')
      if (action === 'status') {
        const rows=(await env.DB.prepare('SELECT slot,email FROM google_links').all()).results
        const active=rows.filter(row=>!row.slot.startsWith('saved:'))
        if(includeSaved!==true)return reply(active)
        const saved=rows.filter(row=>row.slot.startsWith('saved:')).map(row=>({
          slot:row.slot.split(':')[1],email:row.email,inactive:true
        }))
        return reply([...active,...saved])
      }
      if (typeof slot !== 'string' || !Object.hasOwn(scopes,slot)) {
        if (['connect','disconnect','switch'].includes(action)) return reply({},400)
      }
      if (action === 'switch') {
        if(typeof email!=='string'||!email||email.length>254)return reply({},400)
        const key='saved:'+slot+':'+email.toLowerCase()
        const results=await env.DB.batch([
          parkCurrent(env.DB,slot,key),
          env.DB.prepare('INSERT OR REPLACE INTO google_links SELECT ?,email,sealed FROM google_links WHERE slot=?').bind(slot,key),
          env.DB.prepare('DELETE FROM google_links WHERE slot=?').bind(key)
        ])
        return results[1].meta.changes ? reply({}) : reply({},409)
      }
      if (action === 'connect') {
        // Bind the authenticated user's requested address to this one-time state.
        const expected = typeof email === 'string' ? email.trim().toLowerCase() : ''
        if (expected.length>254 || !/^[^\s:@]+@[^\s:@]+$/.test(expected)) return reply({error:'이메일을 입력하세요.'},400)
        const state = encode(randomBytes(32))
        await env.DB.batch([
          env.DB.prepare('DELETE FROM google_pending WHERE expires<=? OR slot LIKE ?').bind(Date.now(),slot+':%'),
          env.DB.prepare('INSERT INTO google_pending VALUES (?,?,?)').bind(state,slot+':'+expected,Date.now()+600000)
        ])
        const query = new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,redirect_uri:redirect,response_type:'code',access_type:'offline',prompt:'consent select_account',login_hint:expected,state,scope:['openid','email',...scopes[slot].map(s=>'https://www.googleapis.com/auth/'+s)].join(' ')})
        return reply({url:'https://accounts.google.com/o/oauth2/v2/auth?'+query})
      }
      if (action === 'disconnect') {
        await env.DB.batch([
          ...await splitMail(env,slot),
          env.DB.prepare('DELETE FROM google_pending WHERE slot LIKE ?').bind(slot+':%'),
          env.DB.prepare('DELETE FROM google_links WHERE slot=? AND (? IS NULL OR lower(email)=?)').bind(slot,email||null,email?.toLowerCase()||null)
        ])
        return reply({})
      }
      const creating=action==='createEvent'||action==='createTask'
      const payload=creating&&creation(action,data)
      if(creating){
        if(service!==4||!payload||typeof email!=='string'||!email||target!==undefined)return reply({},400)
      }else if(!audio&&(action!=='read'||![2,3,4].includes(service)||!permitted(service,target)))return reply({},400)
      const slotName = ['gmail','drive','calendar'][service-2]
      const row = await env.DB.prepare('SELECT slot,email,sealed FROM google_links WHERE slot IN (?,?) ORDER BY slot=? DESC LIMIT 1')
        .bind(slotName,service===4 ? slotName : 'mail',slotName).first()
      if (!row) return reply({},401)
      if(email && row.email.toLowerCase()!==email.toLowerCase())return reply({},409)
      const group = row.slot
      stage = 'decrypt'
      const refresh_token = await seal(env,row.sealed,group,true)
      stage = 'refresh'
      const access = await token(env,{refresh_token,grant_type:'refresh_token'})
      if (!access.ok || !access.access_token) {
        if (access.error !== 'invalid_grant') { console.error('Google refresh rejected', ['invalid_client','unauthorized_client','invalid_request','temporarily_unavailable'].includes(access.error) ? access.error : 'unknown'); return reply({},502) }
        await env.DB.prepare('DELETE FROM google_links WHERE slot=? AND sealed=?').bind(group,row.sealed).run()
        return reply({},401)
      }
      stage = 'google_api'
      const options={redirect:'error',headers:{Authorization:'Bearer '+access.access_token}}
      if(audio)return await audioFile(request,action,id,options,headers,reply)
      if(creating){
        options.method='POST'
        options.headers['Content-Type']='application/json'
        options.body=JSON.stringify(payload)
      }
      const destination=creating?(action==='createTask'?taskURL:eventURL):target
      const response=await fetch(destination,options)
      if(creating&&response.ok)return reply({ok:true})
      if (!response.ok) console.error("Google API status", service, response.status)
      return new Response(response.body,{headers,status:response.status})
    } catch (error) {
      console.error("Google sync failed", stage, error?.name)
      return reply({error:'Google 연결 요청 실패'},502)
    }
  }
}

