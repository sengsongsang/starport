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
