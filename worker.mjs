// Cloudflare Worker. Set ACCESS_SECRET (random 32+ characters), OPENAI_API_KEY, META_API_KEY as secrets.
export default {async fetch(req,env){
 const origin='https://sengsongsang.github.io'
 if(req.headers.get('Origin')!==origin)return new Response(null,{status:403})
 const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store','Content-Type':'text/plain;charset=utf-8'}
 const reply=(s,status=200)=>new Response(s,{status,headers})
 if(req.method==='OPTIONS')return reply('')
 if(req.method!=='POST'||!(env.ACCESS_SECRET?.length>=32)||req.headers.get('Authorization')!=='Bearer '+env.ACCESS_SECRET)return reply('',403)
 try{
 const {i,v}=await req.json()
 if(![0,1].includes(i)||typeof v!=='string'||!v.trim()||v.length>12000)return reply('',400)
 const key=i?env.META_API_KEY:env.OPENAI_API_KEY
 if(!key)return reply('',503)
 const r=await fetch((i?'https://api.meta.ai':'https://api.openai.com')+'/v1/chat/completions',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({model:i?(env.META_MODEL||'muse-spark-1.1'):(env.OPENAI_MODEL||'gpt-4.1-mini'),messages:[{role:'user',content:v}]})})
 if(!r.ok)return reply('',502)
 return reply((await r.json()).choices[0].message.content)
 }catch{return reply('',502)}
}}