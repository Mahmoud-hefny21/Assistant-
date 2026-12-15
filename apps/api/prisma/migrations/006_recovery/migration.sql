ALTER TABLE "Item" ADD COLUMN "previousState" TEXT;
ALTER TABLE "Item" ADD CONSTRAINT "trash_cancelled"
  CHECK ("previousState" IS NULL OR "state" = 'cancelled');
CREATE INDEX "trash_author_updated" ON "Item" ("author", "updated" DESC) WHERE "previousState" IS NOT NULL;
