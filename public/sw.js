self.addEventListener('install',event=>event.waitUntil(caches.open('shell-v2').then(c=>c.addAll(['/offline.html','/icon.svg']))))
self.addEventListener('activate',event=>event.waitUntil(caches.delete('shell-v1')))
self.addEventListener('fetch',event=>{if(event.request.mode==='navigate'&&new URL(event.request.url).pathname==='/')event.respondWith(fetch(event.request).catch(()=>caches.match('/offline.html')))})
