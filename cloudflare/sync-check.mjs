import assert from 'node:assert/strict'
import worker from './google-worker.mjs'

const url = 'https://starport.example.workers.dev'
const env = {
  GOOGLE_CLIENT_ID: 'fake-client',
  GOOGLE_CLIENT_SECRET: 'fake-secret',
  GOOGLE_REDIRECT_URI: url + '/google/callback',
  TOKEN_SECRET: 't'.repeat(40),
  ACCESS_SECRET: 'a'.repeat(40),
  DB: { prepare: () => ({ all: async () => ({ results: [] }) }) }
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
console.log('STARPORT Worker access and device session checks passed.')
