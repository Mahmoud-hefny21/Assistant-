import express from "express";
import helmet from "helmet";
import { randomUUID } from "node:crypto";
import { auth, Failure } from "./auth.ts";
import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
export const app = express();
// Vercel sits one proxy in front; without this every visitor shares one rate-limit bucket.
if (process.env.VERCEL) app.set("trust proxy", 1);
app.use(
	helmet({
		contentSecurityPolicy: {
			directives: {
				defaultSrc: ["'self'"],
				...(process.env.PUSH_APPROVED === "yes"
					? {
							scriptSrc: ["'self'", "https://cdn.onesignal.com"],
							connectSrc: ["'self'", "https://*.onesignal.com"],
							workerSrc: ["'self'"],
							frameSrc: ["'self'", "https://*.onesignal.com"],
							// notification icons in the OneSignal prompt come from its image host
							imgSrc: ["'self'", "data:", "https://img.os-content.com"],
						}
					: {}),
				styleSrc: ["'self'"],
				frameAncestors: ["'none'"],
			},
		},
	}),
);
app.use("/api", (_req, res, next) => {
	res.set({ "Cache-Control": "no-store", "X-Request-ID": randomUUID() });
	next();
});
app.get("/api/v1/live", (_req, res) => res.json({ alive: true }));
import { timingSafeEqual } from "node:crypto";
import { tick } from "./jobs.ts";
app.get("/api/v1/cron", async (req, res) => {
	const secret = process.env.CRON_SECRET;
	const actual = Buffer.from(req.get("Authorization") || "");
	const expected = Buffer.from("Bearer " + secret);
	if (
		req.method !== "GET" ||
		!secret ||
		secret.length < 32 ||
		actual.length !== expected.length ||
		!timingSafeEqual(actual, expected)
	)
		throw new Failure(401, "denied");
	await tick();
	res.json({ ok: true });
});
import { inbound } from "./meta.ts";
app.use("/api/v1", inbound);
app.use("/api/v1", auth);
// the public booking page must stay ahead of routers that require sign-in
import { booking } from "./booking.ts";
app.use("/api/v1", booking);
// the Claude connector signs in with its secret link, not a session
import { mcp } from "./mcp.ts";
app.use("/api/v1", mcp);
import { workspace } from "./workspace.ts";
app.use("/api/v1", workspace);
const errors: ErrorRequestHandler = (err, _req, res, _next) => {
	const known = err instanceof Failure;
	const invalid = err instanceof ZodError || err instanceof SyntaxError;
	const conflict =
		["P2002", "P2004", "P2025", "P2034"].includes(err?.code) ||
		err?.meta?.driverAdapterError?.cause?.originalCode === "23P01";
	// body parsers report oversized or unsupported uploads with their own 4xx status
	const rejected = !known && err?.type && err.status >= 400 && err.status < 500;
	res
		.status(
			known || rejected ? err.status : invalid ? 400 : conflict ? 409 : 500,
		)
		.json({
			error: known
				? err.message
				: invalid || rejected
					? "invalid"
					: conflict
						? "conflict"
						: "unavailable",
			requestId: res.get("X-Request-ID"),
		});
};
app.use(errors);
app.use("/api", (_req, res) =>
	res
		.status(404)
		.json({ error: "missing", requestId: res.get("X-Request-ID") }),
);
import { resolve } from "node:path";
app.get("/assets/:name", (req, res, next) => {
	const file = req.params.name;
	if (!/^[a-zA-Z0-9_-]+\.(js|css)$/.test(file)) return next();
	const encoding = req.acceptsEncodings("br", "gzip", "identity");
	res.vary("Accept-Encoding");
	if (!encoding || encoding === "identity") return next();
	res
		.type(file.endsWith(".js") ? "js" : "css")
		.set("Content-Encoding", encoding);
	res.sendFile(
		resolve("dist/assets", file + (encoding === "br" ? ".br" : ".gz")),
		(err) => {
			if (err && !res.headersSent) {
				res.removeHeader("Content-Encoding");
				next();
			}
		},
	);
});
app.use(express.static("dist"));
