// Node 24. Optional argument is a private backup outside the repository.
// SQL and credentials stay in memory. No external services are contacted.
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import assert from 'node:assert/strict'
import worker from './finance-worker.mjs'

const sample={date:'2026-01-01',payment:'일시불',fixed:'비고정',purpose:'소모성',description:'test',category:'test',amount:1}
const hash=str=>createHash('sha256').update(str).digest('hex')
function fixture(){
 const data={entries:[sample,sample,{...sample,amount:-1}],categories:['test'],importedIds:[]}
 const rawStorageValue=JSON.stringify(data)
 const payload={format:'mykit-moneybook-backup-v1',storageKey:'mykit-moneybook-v1',recordCount:3,
  categoryCount:1,years:[{year:2026,count:3,total:1}],data,rawStorageValue,id:hash(rawStorageValue)}
 return {...payload,integrity:{algorithm:'SHA-256',digest:hash(JSON.stringify(payload))}}
}
const backup=process.argv[2]?JSON.parse(readFileSync(process.argv[2])):fixture()
const db=new DatabaseSync(':memory:')
db.exec(readFileSync(new URL('./finance-schema.sql',import.meta.url),'utf8'))
const env={
 FINANCE_KEY:crypto.randomUUID(),
 AUTH:{fetch:async(_,init)=>new Response('{}',{status:init.headers.authorization==='Bearer mock'&&init.body==='{"action":"status"}'?200:403})},
 FINANCE:{prepare(sql){
  const statement=db.prepare(sql)
  return {first:()=>statement.get(),bind:(...args)=>({run:()=>({meta:statement.run(...args)})})}
 }}
}
const call=(body,token='mock')=>worker.fetch(new Request('https://example.invalid/',{
 method:'POST',headers:{origin:'https://sengsongsang.github.io',authorization:'Bearer '+token},
 body:JSON.stringify(body)
}),env)
const read=async()=>await (await call({action:'read'})).json()
const request={action:'import',revision:0,backup}
assert.equal((await call(request,'wrong')).status,403)
assert.equal((await call({...request,backup:{...backup,recordCount:0}})).status,422)
assert.equal((await call(request)).status,200)
assert.equal((await call({...request,revision:1})).status,409)
assert(isDeepStrictEqual((await read()).data,backup.data))
const statuses=await Promise.all([1,2].map(async()=> (await call({action:'add',revision:1,entry:sample})).status))
assert.equal(statuses.sort().join(','),'200,409')
assert.equal((await read()).data.entries.length,backup.recordCount+1)
const before=(await read()).data.entries
const changed={...sample,amount:-123}
assert.equal((await call({action:'edit',revision:2,index:0,entry:changed})).status,200)
assert.equal((await call({action:'delete',revision:2,index:0})).status,409)
assert.equal((await call({action:'delete',revision:3,index:-1})).status,422)
assert.equal((await call({action:'edit',revision:3,index:1,entry:{...sample,amount:0}})).status,422)
assert(isDeepStrictEqual((await read()).data.entries,[changed,...before.slice(1)]))
assert.equal((await call({action:'delete',revision:3,index:0})).status,200)
assert(isDeepStrictEqual((await read()).data.entries,before.slice(1)))
const ledgerKey=env.FINANCE_KEY
env.FINANCE_KEY=crypto.randomUUID()
assert.equal((await call({action:'read'})).status,503)
console.log('Finance authorization, backup integrity, exact read-back and concurrent write checks passed.')

db.exec(readFileSync(new URL('./fixed-schema.sql',import.meta.url),'utf8'))
env.FIXED_KEY=crypto.randomUUID()
env.FINANCE_KEY=ledgerKey
const original=await read()
const cost={name:'test',day:'last',amount:null,memo:'',start:'',end:''}
const fixed=(revision,data)=>call({action:'fixedSave',revision,data})
const costs=async()=>await (await call({action:'fixedRead'})).json()
assert.equal((await call({action:'fixedRead'},'wrong')).status,403)
assert.equal((await fixed(0,[{...cost,day:'32'}])).status,422)
assert.equal((await fixed(0,[cost])).status,200)
assert.deepEqual((await costs()).data,[cost])
assert.equal((await fixed(1,[{...cost,amount:500}])).status,200)
assert.equal((await fixed(1,[])).status,409)
assert.equal((await costs()).data[0].amount,500)
assert.equal((await fixed(2,[])).status,200)
assert.deepEqual((await costs()).data,[])
assert.deepEqual(await read(),original)
console.log('Independent fixed costs, validation, conflict and deletion checks passed.')
db.close()
