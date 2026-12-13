import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { ensure } from "./auth.ts";
export function seal(text: string, context: string) {
	const key = Buffer.from(process.env.ENCRYPTION_KEY || "", "base64");
	ensure(key.length === 32, 503, "configuration");
	const nonce = randomBytes(12),
		cipher = createCipheriv("aes-256-gcm", key, nonce);
	cipher.setAAD(Buffer.from(context));
	const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
	return Buffer.concat([nonce, cipher.getAuthTag(), data]).toString("base64");
}
export function unseal(blob: string, context: string) {
	const b = Buffer.from(blob, "base64");
	const decipher = createDecipheriv(
		"aes-256-gcm",
		Buffer.from(process.env.ENCRYPTION_KEY || "", "base64"),
		b.subarray(0, 12),
	);
	decipher.setAAD(Buffer.from(context));
	decipher.setAuthTag(b.subarray(12, 28));
	return Buffer.concat([
		decipher.update(b.subarray(28)),
		decipher.final(),
	]).toString("utf8");
}
