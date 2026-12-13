import express from "express";
import helmet from "helmet";
import { randomUUID } from "node:crypto";
import { auth, Failure } from "./auth.ts";
import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
export const app = express();
app.use(
	helmet({
		contentSecurityPolicy: {
			directives: {
				defaultSrc: ["'self'"],
				styleSrc: ["'self'"],
				frameAncestors: ["'none'"],
			},
		},
	}),
);
app.use("/api", (req, res, next) => {
	res.set({ "Cache-Control": "no-store", "X-Request-ID": randomUUID() });
	next();
});
app.get("/api/v1/live", (_req, res) => res.json({ alive: true }));
app.use("/api/v1", auth);
import { workspace } from "./workspace.ts";
app.use("/api/v1", workspace);
const errors: ErrorRequestHandler = (err, _req, res, _next) => {
	const known = err instanceof Failure;
	const invalid = err instanceof ZodError || err instanceof SyntaxError;
	const conflict =
		["P2002", "P2004", "P2025", "P2034"].includes(err?.code) ||
		err?.meta?.driverAdapterError?.cause?.originalCode === "23P01";
	res
		.status(known ? err.status : invalid ? 400 : conflict ? 409 : 500)
		.json({
			error: known
				? err.message
				: invalid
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
app.use(express.static("dist"));
