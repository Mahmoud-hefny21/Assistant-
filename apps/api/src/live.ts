import { Server } from "socket.io";
import type { Server as Http } from "node:http";
import { current } from "./auth.ts";
import { EventEmitter } from "node:events";
export const changes = new EventEmitter();
export function realtime(http: Http) {
	const io = new Server(http, {
		serveClient: false,
		transports: ["websocket"],
		allowRequest: (req, done) =>
			done(
				null,
				Boolean(
					process.env.BASE_URL && req.headers.origin === process.env.BASE_URL,
				),
			),
	});
	io.use(async (socket, next) => {
		try {
			const user = await current(socket.request.headers.cookie);
			if (user) {
				socket.data.uid = user.id;
				next();
				return;
			}
		} catch {}
		next(Error("denied"));
	});
	io.on("connection", (socket) => {
		async function notify(id?: string) {
			if (id && id !== socket.data.uid) return;
			try {
				const user = await current(socket.request.headers.cookie);
				if (user?.id === socket.data.uid) socket.emit("changed");
				else socket.disconnect(true);
			} catch {
				socket.disconnect(true);
			}
		}
		changes.on("changed", notify);
		socket.once("disconnect", () => changes.off("changed", notify));
	});
	return io;
}
