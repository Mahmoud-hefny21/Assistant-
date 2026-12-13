-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('admin', 'owner');

-- CreateEnum
CREATE TYPE "Kind" AS ENUM ('event', 'task', 'request', 'contact', 'company', 'project', 'note', 'message', 'draft', 'document', 'proposal', 'briefing', 'fact');

-- CreateEnum
CREATE TYPE "Scope" AS ENUM ('shared', 'private', 'internal', 'confidential', 'review');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "subject" TEXT,
    "role" "Role" NOT NULL,
    "name" TEXT NOT NULL,
    "profile" JSONB NOT NULL DEFAULT '{}',
    "created" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Setup" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "data" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "Setup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "hash" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "expires" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("hash")
);

-- CreateTable
CREATE TABLE "Item" (
    "id" UUID NOT NULL,
    "author" UUID NOT NULL,
    "assignee" UUID,
    "parentId" UUID,
    "kind" "Kind" NOT NULL,
    "scope" "Scope" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "search" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'open',
    "priority" INTEGER NOT NULL DEFAULT 1,
    "start" TIMESTAMPTZ,
    "end" TIMESTAMPTZ,
    "zone" TEXT NOT NULL DEFAULT 'Asia/Dubai',
    "meta" JSONB NOT NULL DEFAULT '{}',
    "accountId" UUID,
    "external" TEXT,
    "digest" TEXT,
    "sourceAt" TIMESTAMPTZ,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "Item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Revision" (
    "id" UUID NOT NULL,
    "itemId" UUID NOT NULL,
    "sha" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "created" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Revision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Account" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "secret" TEXT NOT NULL,
    "checkpoint" TEXT,
    "synced" TIMESTAMPTZ,
    "status" TEXT NOT NULL,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Alert" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "itemId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "read" BOOLEAN NOT NULL DEFAULT false,
    "created" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Alert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Audit" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "target" TEXT NOT NULL,
    "request" TEXT NOT NULL,
    "created" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Audit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_subject_key" ON "User"("subject");

-- CreateIndex
CREATE UNIQUE INDEX "User_role_key" ON "User"("role");

-- CreateIndex
CREATE INDEX "Session_expires_idx" ON "Session"("expires");

-- CreateIndex
CREATE UNIQUE INDEX "Item_digest_key" ON "Item"("digest");

-- CreateIndex
CREATE INDEX "Item_kind_state_start_idx" ON "Item"("kind", "state", "start");

-- CreateIndex
CREATE INDEX "Item_assignee_state_start_idx" ON "Item"("assignee", "state", "start");

-- CreateIndex
CREATE INDEX "Item_parentId_created_id_idx" ON "Item"("parentId", "created", "id");

-- CreateIndex
CREATE INDEX "Item_updated_id_idx" ON "Item"("updated", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Item_accountId_external_key" ON "Item"("accountId", "external");

-- CreateIndex
CREATE UNIQUE INDEX "Revision_itemId_sha_key" ON "Revision"("itemId", "sha");

-- CreateIndex
CREATE UNIQUE INDEX "Account_userId_provider_address_key" ON "Account"("userId", "provider", "address");

-- CreateIndex
CREATE INDEX "Alert_userId_read_idx" ON "Alert"("userId", "read");

-- CreateIndex
CREATE UNIQUE INDEX "Alert_userId_itemId_version_type_key" ON "Alert"("userId", "itemId", "version", "type");

-- CreateIndex
CREATE UNIQUE INDEX "Audit_userId_request_key" ON "Audit"("userId", "request");

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Item" ADD CONSTRAINT "Item_author_fkey" FOREIGN KEY ("author") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Item" ADD CONSTRAINT "Item_assignee_fkey" FOREIGN KEY ("assignee") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Item" ADD CONSTRAINT "Item_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Item"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Item" ADD CONSTRAINT "Item_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Revision" ADD CONSTRAINT "Revision_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Account" ADD CONSTRAINT "Account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Audit" ADD CONSTRAINT "Audit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Item" ADD CONSTRAINT valid_interval CHECK (kind <> 'event' OR ("start" IS NOT NULL AND "end" IS NOT NULL AND "end" > "start")),
 ADD CONSTRAINT single_calendar EXCLUDE USING gist (tstzrange("start","end",'[)') WITH &&) WHERE (kind='event' AND state NOT IN ('cancelled','conflict')),
 ADD CONSTRAINT valid_priority CHECK (priority BETWEEN 0 AND 3),
 ADD CONSTRAINT review_only CHECK ((kind='proposal') = (scope='review'));
ALTER TABLE "Setup" ADD CONSTRAINT singleton CHECK (id=1);
