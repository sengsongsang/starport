// Local WebAuthn PRF unlock. No server credential or PIN is stored here.
const storage='starport.passkey.v1'
const utf8=new TextEncoder()
const random=()=>crypto.getRandomValues(new Uint8Array(32))
const b64=data=>btoa(String.fromCharCode(...new Uint8Array(data)))
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
const url64=data=>b64(data).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
const rpId=location.hostname
const aad=id=>utf8.encode(storage+'|'+location.origin+'|'+id)
const unsupported='이 기기나 패스키 제공자가 암호화 잠금 해제(PRF)를 지원하지 않습니다. ID와 PIN을 사용하세요.'
export function registered(){return Boolean(localStorage.getItem(storage))}
export function remove(){localStorage.removeItem(storage)}
export async function available(){
 if(!window.isSecureContext||!window.PublicKeyCredential||!navigator.credentials)return false
 const caps=await PublicKeyCredential.getClientCapabilities?.()
 return caps?.['extension:prf']!==false&&PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
}
export function explain(e){
 if(e.name==='NotAllowedError'||e.name==='AbortError')return '인증이 취소되었거나 시간이 지났습니다. 다시 시도하거나 PIN을 사용하세요.'
 if(e.name==='NotSupportedError')return unsupported
 if(e.name==='SecurityError')return '현재 주소에서는 패스키를 사용할 수 없습니다.'
 return '기기 인증을 완료하지 못했습니다. PIN으로 로그인한 뒤 보안 센터에서 다시 등록해 주세요.'
}

// WebAuthn ES256 signatures use DER, Web Crypto expects 32-byte R and S.
function signature(buffer){
 const der=new Uint8Array(buffer),raw=new Uint8Array(64)
 if(der[0]!==48||der[1]!==der.length-2)throw Error()
 let offset=2
 for(const end of [32,64]){
  if(der[offset++]!==2)throw Error()
  const size=der[offset++]
  if(!size||size>33||offset+size>der.length||(size===33&&der[offset]!==0))throw Error()
  const n=Math.min(size,32)
  offset+=size
  raw.set(der.subarray(offset-n,offset),end-n)
 }
 if(offset!==der.length)throw Error()
 return raw
}
async function wrappingKey(record,signal){
 const challenge=random()
 const credential=await navigator.credentials.get({signal,publicKey:{
  rpId,challenge,userVerification:'required',timeout:60000,
  allowCredentials:[{id:bytes(record.id),type:'public-key',transports:['internal']}],
  extensions:{prf:{eval:{first:bytes(record.salt)}}}
 }})
 const {clientDataJSON,authenticatorData,signature:sig}=credential.response
 const client=JSON.parse(new TextDecoder().decode(clientDataJSON))
 const auth=new Uint8Array(authenticatorData)
 const hash=data=>crypto.subtle.digest('SHA-256',data)
 if(client.type!=='webauthn.get'||client.origin!==location.origin||client.crossOrigin||
    client.challenge!==url64(challenge)||b64(credential.rawId)!==record.id||
    auth.length<37||(auth[32]&5)!==5||b64(auth.slice(0,32))!==b64(await hash(utf8.encode(rpId))))throw Error()
 const key=await crypto.subtle.importKey('spki',bytes(record.pub),{name:'ECDSA',namedCurve:'P-256'},false,['verify'])
 const signed=new Uint8Array(auth.length+32)
 signed.set(auth)
 signed.set(new Uint8Array(await hash(clientDataJSON)),auth.length)
 if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,signature(sig),signed))throw Error()
 const result=credential.getClientExtensionResults().prf?.results?.first
 if(result?.byteLength!==32)throw new DOMException(unsupported,'NotSupportedError')
 return crypto.subtle.importKey('raw',result,'AES-GCM',false,['encrypt','decrypt'])
}
export async function enroll(keys,signal){
 const credential=await navigator.credentials.create({signal,publicKey:{
  challenge:random(),rp:{id:rpId,name:'STARPORT'},
  user:{id:random(),name:'STARPORT',displayName:'STARPORT 개인 공간'},
  pubKeyCredParams:[{type:'public-key',alg:-7}],timeout:60000,
  authenticatorSelection:{authenticatorAttachment:'platform',residentKey:'required',userVerification:'required'},
  extensions:{prf:{}},attestation:'none'
 }})
 const pub=credential.response.getPublicKey?.()
 if(!pub||credential.getClientExtensionResults().prf?.enabled===false)throw new DOMException(unsupported,'NotSupportedError')
 const record={id:b64(credential.rawId),pub:b64(pub),salt:b64(random()),iv:b64(random().slice(0,12))}
 const key=await wrappingKey(record,signal)
 record.box=b64(await crypto.subtle.encrypt({name:'AES-GCM',iv:bytes(record.iv),additionalData:aad(record.id)},key,keys))
 signal.throwIfAborted()
 localStorage.setItem(storage,JSON.stringify(record))
}
export async function recover(signal){
 const record=JSON.parse(localStorage.getItem(storage))
 const key=await wrappingKey(record,signal)
 return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(record.iv),additionalData:aad(record.id)},key,bytes(record.box)))
}
