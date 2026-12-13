if (
	!/^postgresql:\/\/postgres:[a-f0-9-]+@127\.0\.0\.1:55439\/postgres$/.test(
		process.env.DATABASE_URL || "",
	)
)
	throw Error("Use npm test with isolated PostgreSQL");
