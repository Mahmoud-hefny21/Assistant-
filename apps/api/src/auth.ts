import { createHash, randomBytes } from "node:crypto";
import { json, Router, type Response, type RequestHandler } from "express";
import { OAuth2Client, type TokenPayload } from "google-auth-library";
import { rateLimit } from "express-rate-limit";
import { db } from "./db.ts";
import type { User } from "./generated/client.ts";
export class Failure extends Error {
	constructor(
		public status: number,
		message: string,
	) {
		super(message);
	}
}
export function ensure(
	value: unknown,
	status = 403,
	message = "denied",
): asserts value {
	if (!value) throw new Failure(status, message);
}
export const hash = (s: string | Buffer) =>
	createHash("sha256").update(s).digest("hex");
const token = () => randomBytes(32).toString("hex");
const cookie = {
	httpOnly: true,
	secure: true,
	sameSite: "lax" as const,
	path: "/",
};
// Idle timeout: each use renews the session, so it only ends after this long unused.
const maxAge = 30 * 24 * 3600000;
export const read = (header = "", name = "__Host-session") =>
	header
		.split("; ")
		.find((s) => s.startsWith(name + "="))
		?.split("=")[1] || "";
export async function current(header?: string) {
	const s = await db.session.findUnique({
		where: { hash: hash(read(header)) },
		include: { user: true },
	});
	return s && s.expires > new Date() ? s.user : null;
}
export async function identify(
	p: Pick<TokenPayload, "email" | "email_verified" | "sub" | "iss" | "aud">,
) {
	ensure(
		p.email_verified === true &&
			p.email &&
			p.sub &&
			p.aud === process.env.GOOGLE_CLIENT_ID &&
			["accounts.google.com", "https://accounts.google.com"].includes(p.iss),
	);
	const email = p.email.toLowerCase();
	if (email === process.env.ADMIN_EMAIL?.toLowerCase())
		await db.user.upsert({
			where: { role: "admin" },
			create: { role: "admin", name: "Admin", email },
			update: {},
		});
	const u = await db.user.findUnique({ where: { email } });
	ensure(u);
	const bound = await db.user.updateMany({
		where: { id: u.id, email, OR: [{ subject: null }, { subject: p.sub }] },
		data: { subject: p.sub },
	});
	ensure(bound.count === 1);
	return u.id;
}
export const auth = Router();
auth.get("/ready", async (_req, res) => {
	await db.$queryRaw`SELECT 1`;
	res.json({ ready: true });
});

function client() {
	const {
		GOOGLE_CLIENT_ID: id,
		GOOGLE_CLIENT_SECRET: key,
		BASE_URL: url,
	} = process.env;
	ensure(id && key && url && process.env.ADMIN_EMAIL, 503, "configuration");
	return new OAuth2Client(id, key, url + "/api/v1/callback");
}
auth.use(
	rateLimit({
		limit: 240,
		windowMs: 60000,
		handler: () => {
			throw new Failure(429, "limit");
		},
	}),
);
// Signing in needs no session, so one address must not be able to fill the shared challenge table.
const logins = rateLimit({
	limit: 20,
	windowMs: 300000,
	handler: () => {
		throw new Failure(429, "limit");
	},
});
auth.get("/login", logins, async (req, res) => {
	const google = client();
	await db.challenge.deleteMany({ where: { expires: { lte: new Date() } } });
	ensure((await db.challenge.count()) < 1000, 429, "limit");
	const state = token(),
		nonce = token();
	const existing = read(req.headers.cookie, "__Host-login");
	const browser = /^[a-f0-9]{64}$/.test(existing) ? existing : token();
	await db.challenge.create({
		data: {
			key: hash(state),
			binding: hash(browser),
			kind: "login",
			nonce,
			expires: new Date(Date.now() + 300000),
		},
	});
	res.cookie("__Host-login", browser, { ...cookie, maxAge: 300000 });
	res.redirect(
		google.generateAuthUrl({
			scope: ["openid", "email"],
			state,
			nonce,
			prompt: "select_account",
		}),
	);
});
async function verifiedLogin(code: string, nonce: string) {
	const google = client();
	const { tokens } = await google.getToken(code);
	ensure(tokens.id_token);
	const p = (
		await google.verifyIdToken({
			idToken: tokens.id_token,
			audience: process.env.GOOGLE_CLIENT_ID,
		})
	).getPayload();
	ensure(p && (p as TokenPayload & { nonce: string }).nonce === nonce);
	return p;
}
auth.get("/callback", async (req, res) => {
	const reject = (
		reason: "expired" | "cancelled" | "account" | "verification",
	) => {
		if (!req.accepts("html")) throw new Failure(403, "denied");
		res.redirect(303, "/?signin=" + reason);
	};
	const state = typeof req.query.state === "string" ? req.query.state : "";
	if (!/^[a-f0-9]{64}$/.test(state)) return reject("expired");
	const [c] = await db.$queryRaw<
		{ nonce: string }[]
	>`DELETE FROM "Challenge" WHERE "key"=${hash(state)} AND binding=${hash(read(req.headers.cookie, "__Host-login"))} AND kind='login' AND expires>${new Date()} RETURNING nonce`;
	if (!c) return reject("expired");
	if (req.query.error === "access_denied") return reject("cancelled");
	if (req.query.error || typeof req.query.code !== "string")
		return reject("verification");
	let payload: TokenPayload;
	try {
		payload = await verifiedLogin(req.query.code, c.nonce);
	} catch {
		return reject("verification");
	}
	let userId: string;
	try {
		userId = await identify(payload);
	} catch (error) {
		if (error instanceof Failure && error.status === 403)
			return reject("account");
		throw error;
	}
	const key = token();
	await db.$transaction([
		db.session.deleteMany({
			where: {
				OR: [
					{ hash: hash(read(req.headers.cookie)) },
					{ expires: { lt: new Date() } },
				],
			},
		}),
		db.session.create({
			data: { userId, hash: hash(key), expires: new Date(Date.now() + maxAge) },
		}),
		db.audit.create({
			data: {
				userId,
				request: res.get("X-Request-ID")!,
				target: "self",
				action: "login",
			},
		}),
	]);
	res
		.clearCookie("__Host-login", cookie)
		.cookie("__Host-session", key, { ...cookie, maxAge })
		.redirect("/");
});
export const actor = (res: Response) => res.locals.user as User;
export const guard: RequestHandler = async (req, res, next) => {
	if (req.method !== "GET")
		ensure(
			process.env.BASE_URL &&
				req.headers.origin === process.env.BASE_URL &&
				req.headers["x-workspace"] === "1",
		);
	res.locals.user = await current(req.headers.cookie);
	ensure(res.locals.user, 401, "login");
	ensure(
		!req.get("X-Identity") || req.get("X-Identity") === actor(res).id,
		401,
		"login",
	);
	// Renew at most hourly so each request does not write to the database.
	const key = read(req.headers.cookie),
		{ count } = await db.session.updateMany({
			where: {
				hash: hash(key),
				expires: { lt: new Date(Date.now() + maxAge - 3600000) },
			},
			data: { expires: new Date(Date.now() + maxAge) },
		});
	if (count) res.cookie("__Host-session", key, { ...cookie, maxAge });
	next();
};
auth.post("/logout", guard, json({ limit: "1kb" }), async (req, res) => {
	const all = req.body?.all === true;
	await db.$transaction([
		db.session.deleteMany({
			where: all
				? { userId: actor(res).id }
				: { hash: hash(read(req.headers.cookie)) },
		}),
		db.audit.create({
			data: {
				userId: actor(res).id,
				request: res.get("X-Request-ID")!,
				target: "self",
				action: all ? "end_sessions" : "logout",
			},
		}),
	]);
	res.clearCookie("__Host-session", cookie).json({ ok: true });
});
