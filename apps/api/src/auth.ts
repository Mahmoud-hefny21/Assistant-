import { createHash, randomBytes } from "node:crypto";
import { Router, type Response, type RequestHandler } from "express";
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
const challenges = new Map<string, { nonce: string; until: number }>();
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
auth.get("/login", (_req, res) => {
	const google = client();
	for (const [k, v] of challenges)
		if (v.until < Date.now()) challenges.delete(k);
	ensure(challenges.size < 128, 429, "limit");
	const state = token(),
		nonce = token();
	challenges.set(state, { nonce, until: Date.now() + 300000 });
	res.cookie("__Host-login", state, { ...cookie, maxAge: 300000 });
	res.redirect(
		google.generateAuthUrl({
			scope: ["openid", "email"],
			state,
			nonce,
			prompt: "select_account",
		}),
	);
});
auth.get("/callback", async (req, res) => {
	const state = read(req.headers.cookie, "__Host-login");
	const c = challenges.get(state);
	ensure(
		state === req.query.state &&
			c &&
			c.until > Date.now() &&
			typeof req.query.code === "string",
	);
	challenges.delete(state);
	const google = client();
	const { tokens } = await google.getToken(req.query.code);
	ensure(tokens.id_token);
	const p = (
		await google.verifyIdToken({
			idToken: tokens.id_token,
			audience: process.env.GOOGLE_CLIENT_ID,
		})
	).getPayload();
	ensure(p && (p as TokenPayload & { nonce: string }).nonce === c.nonce);
	const userId = await identify(p);
	const key = token(),
		maxAge = 8 * 3600000;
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
	next();
};
auth.post("/logout", guard, async (req, res) => {
	await db.session.deleteMany({
		where: { hash: hash(read(req.headers.cookie)) },
	});
	res.clearCookie("__Host-session", cookie).json({ ok: true });
});
