import assert from 'node:assert/strict'
import worker from './google-worker.mjs'

import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
const db = new DatabaseSync(':memory:')
db.exec(readFileSync(new URL('./device-schema.sql',import.meta.url),'utf8'))
function query(sql,args=[]){
  return {bind:(...values)=>query(sql,values),first:()=>db.prepare(sql).get(...args),all:()=>({results:[]})}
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
  headers: { Origin: 'https://sengsongsang.github.io', Authorization: 'Bearer ' + credential },
  body: JSON.stringify(data)
}), env)

assert.equal((await call({ action: 'status' }, 'wrong')).status, 403)
assert.equal((await call({ action: 'read', service: 4, target: 'https://example.com/' }, env.ACCESS_SECRET)).status, 400)
const { session, expires } = await (await call({ action: 'remember' }, env.ACCESS_SECRET)).json()
assert(expires > Date.now())
assert.equal((await call({ action: 'status' }, session)).status, 200)
assert.equal((await call({ action: 'status' }, session.replace(/.$/, 'A'))).status, 403)
assert.equal((await call({ action: 'remember' }, session)).status, 403)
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
