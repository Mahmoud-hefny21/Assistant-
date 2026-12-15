CREATE TABLE "Challenge" (
 "key" text PRIMARY KEY, "binding" text NOT NULL, "nonce" text NOT NULL, "kind" text NOT NULL, "expires" timestamptz NOT NULL
);
CREATE INDEX "Challenge_expires_idx" ON "Challenge" ("expires");
CREATE TABLE "Runner" (
 "key" text PRIMARY KEY, "until" timestamptz NOT NULL, "token" text NOT NULL, "finished" timestamptz, "result" text NOT NULL DEFAULT 'waiting'
);
ALTER TABLE "Account" ADD COLUMN "automatic" boolean NOT NULL DEFAULT false;
ALTER TABLE "Analysis" ADD COLUMN "input" integer, ADD COLUMN "output" integer;
CREATE TABLE "Payload" ("sha" text PRIMARY KEY, "data" bytea NOT NULL);
