CREATE TABLE "Delivery" (
 id uuid PRIMARY KEY, "itemId" uuid NOT NULL REFERENCES "Item"(id),
 "accountId" uuid NOT NULL REFERENCES "Account"(id), version integer NOT NULL,
 recipient text NOT NULL, state text NOT NULL, external text,
 created timestamptz NOT NULL DEFAULT now(), updated timestamptz NOT NULL,
 UNIQUE ("itemId",version)
);