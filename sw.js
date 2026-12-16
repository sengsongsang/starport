// Network only. Never cache the vault, account responses or decrypted pages.
self.addEventListener('fetch',event=>{
 const request=event.request
 if(request.mode!=='navigate'||request.method!=='GET'||!request.url.startsWith(self.registration.scope))return
 event.respondWith(fetch(request).catch(()=>new Response(
  '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>STARPORT</title><body style="text-align:center;background:#091416;color:white;padding:20vh 1rem;font-family:system-ui"><h1>STARPORT</h1><p>인터넷 연결을 확인해 주세요.</p><a href="./" style="color:#42eac0">다시 시도</a></body></html>',
  {headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store'}}
 )))
})
