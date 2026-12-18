const site='https://sengsongsang.github.io'
const headers={'Cache-Control':'no-store','Access-Control-Allow-Origin':site,
 'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, content-type'}
const reply=(status,data={})=>Response.json(data,{status,headers})
const enc=new TextEncoder()
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))),b=>b.toString(16).padStart(2,'0')).join('')
function valid(row){
 if(!row||typeof row.date!=='string'||!/^\d{4}-\d\d-\d\d$/.test(row.date))return false
 const date=new Date(row.date)
 return Number.isFinite(+date)&&date.toISOString().slice(0,10)===row.date&&
  typeof row.category==='string'&&row.category.trim()&&typeof row.description==='string'&&
  ['고정','비고정'].includes(row.fixed)&&['일시불','할부'].includes(row.payment)&&
  ['소모성','자기계발'].includes(row.purpose)&&Number.isSafeInteger(row.amount)&&row.amount!==0
}
export async function verifyBackup(file){
 const {integrity,...payload}=file
 if(file.format!=='mykit-moneybook-backup-v1'||file.storageKey!=='mykit-moneybook-v1'||
   integrity?.algorithm!=='SHA-256'||await digest(JSON.stringify(payload))!==integrity.digest||
   await digest(file.rawStorageValue)!==file.id||JSON.stringify(JSON.parse(file.rawStorageValue))!==JSON.stringify(file.data))throw Error()
 const {entries,categories,importedIds=[]}=file.data
 if(!Array.isArray(entries)||!entries.length||!entries.every(valid)||!Array.isArray(categories)||
   !categories.every(x=>typeof x==='string'&&x.trim())||!Array.isArray(importedIds)||
   entries.length!==file.recordCount||categories.length!==file.categoryCount)throw Error()
 const years=new Map()
 for(const row of entries){
  const year=row.date.slice(0,4),stats=years.get(year)||{count:0,total:0}
  stats.count++
  stats.total+=row.amount
  years.set(year,stats)
 }
 for(const y of file.years){
  const stats=years.get(String(y.year))
  if(!stats||stats.count!==y.count||stats.total!==y.total)throw Error()
  years.delete(String(y.year))
 }
 if(years.size)throw Error()
 return file.data
}
async function cryptKey(secret){
 if(!secret||secret.length<32)throw Error()
 return crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',enc.encode(secret)),'AES-GCM',false,['encrypt','decrypt'])
}
function validCost(x){
 const date=v=>typeof v==='string'&&(!v||(/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v))
 return x&&typeof x.name==='string'&&x.name.trim()&&x.name.length<=80&&
  typeof x.memo==='string'&&x.memo.length<=240&&
  (x.amount===null||(Number.isSafeInteger(x.amount)&&x.amount>=0&&x.amount<=999999999999))&&
  typeof x.day==='string'&&/^(?:last|[1-9]|[12]\d|3[01])?$/.test(x.day)&&
  date(x.start)&&date(x.end)&&(!x.start||!x.end||x.start<=x.end)
}
const params=(iv,n,fixed)=>({name:'AES-GCM',iv,additionalData:enc.encode((fixed?'fixed-v1:':'moneybook-v1:')+n)})
export default {async fetch(request,env){
 if(request.headers.get('origin')!==site)return reply(403)
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers})
 const authorization=request.headers.get('authorization')
 if(request.method!=='POST'||!authorization?.startsWith('Bearer '))return reply(403)
 try{
  // Only the credential, never the ledger, goes to the existing authentication service.
  const auth=await env.AUTH.fetch('https://starport-google-sync.borntobecoolness.workers.dev/',{
   method:'POST',headers:{origin:site,authorization,'Content-Type':'application/json'},
   body:'{"action":"status"}',redirect:'manual'})
  await auth.arrayBuffer()
  if(!auth.ok)return reply(auth.status===403?403:503)
  const raw=await request.text()
  if(raw.length>5000000)return reply(413)
  let req
  try{req=JSON.parse(raw)}catch{return reply(400)}
  const fixed=req.action==='fixedRead'||req.action==='fixedSave'
  const table=fixed?'fixed_costs':'moneybook'
  const key=await cryptKey(fixed?env.FIXED_KEY:env.FINANCE_KEY)
  const db=env.FINANCE
  const row=await db.prepare(`SELECT revision,ciphertext FROM ${table} WHERE id=1`).first()
  const revision=row?.revision||0
  let data=fixed?[]:{entries:[],categories:[]}
  if(row){
   const bytes=new Uint8Array(row.ciphertext)
   data=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt(params(bytes.slice(0,12),revision,fixed),key,bytes.slice(12))))
  }
  if(req.action==='read'||req.action==='fixedRead')return reply(200,{revision,data})
  if(req.revision!==revision)return reply(409)
  if(fixed){
   if(!Array.isArray(req.data)||req.data.length>500||!req.data.every(validCost))return reply(422)
   data=req.data
  }else if(req.action==='import'){
   if(row)return reply(409)
   try{data=await verifyBackup(req.backup)}catch{return reply(422)}
  }else if(req.action==='edit'||req.action==='delete'){
   // Index belongs to the revision checked above and again in the UPDATE.
   const {index,entry}=req
   if(!Number.isSafeInteger(index)||index<0||index>=data.entries.length)return reply(422)
   if(req.action==='delete')data.entries.splice(index,1)
   else{
    if(!valid(entry)||!data.categories.includes(entry.category))return reply(422)
    data.entries[index]={...data.entries[index],...entry}
   }
  }else if(req.action==='add'){
   if(!valid(req.entry))return reply(422)
   data.entries.push(req.entry)
   if(!data.categories.includes(req.entry.category))data.categories.push(req.entry.category)
  }else return reply(400)
  const bytes=enc.encode(JSON.stringify(data))
  if(bytes.length>900000)return reply(413)
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const cipher=await crypto.subtle.encrypt(params(iv,revision+1,fixed),key,bytes)
  const packed=new Uint8Array(12+cipher.byteLength)
  packed.set(iv)
  packed.set(new Uint8Array(cipher),12)
  const result=revision?
   await db.prepare(`UPDATE ${table} SET previous=ciphertext,ciphertext=?,revision=revision+1 WHERE id=1 AND revision=?`).bind(packed.buffer,revision).run():
   await db.prepare(`INSERT OR IGNORE INTO ${table}(id,revision,ciphertext) VALUES(1,1,?)`).bind(packed.buffer).run()
  return result.meta.changes===1?reply(200,{revision:revision+1,data}):reply(409)
 }catch{return reply(503)}
}}
