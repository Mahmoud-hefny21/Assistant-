self.addEventListener("install", (event) => {
	self.skipWaiting();
	event.waitUntil(
		caches
			.open("shell-v3")
			.then((c) => c.addAll(["/offline.html", "/offline.css", "/icon.svg"])),
	);
});
self.addEventListener("activate", (event) =>
	event.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(
					keys.filter((k) => k !== "shell-v3").map((k) => caches.delete(k)),
				),
			)
			.then(() => self.clients.claim()),
	),
);
self.addEventListener("fetch", (event) => {
	const url = new URL(event.request.url);
	if (event.request.mode === "navigate" && url.pathname === "/") {
		event.respondWith(
			fetch(event.request).catch(() => caches.match("/offline.html")),
		);
	} else if (url.pathname === "/offline.css" || url.pathname === "/icon.svg") {
		event.respondWith(
			caches.match(url.pathname).then((r) => r || fetch(event.request)),
		);
	}
});
