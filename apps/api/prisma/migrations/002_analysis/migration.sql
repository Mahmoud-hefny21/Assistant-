CREATE TABLE "Analysis" (
"id" uuid PRIMARY KEY, digest text NOT NULL, model text NOT NULL, state text NOT NULL, tokens integer NOT NULL DEFAULT 0, created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX "Analysis_created_idx" ON "Analysis"(created);
CREATE INDEX "Analysis_digest_idx" ON "Analysis"(digest);