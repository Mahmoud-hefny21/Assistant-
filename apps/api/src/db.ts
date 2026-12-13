import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/client.ts";
export const db = new PrismaClient({
	adapter: new PrismaPg({
		connectionString: process.env.DATABASE_URL,
		enableChannelBinding: true,
		max: 5,
		connectionTimeoutMillis: 4000,
	}),
});
