-- Hashed secret behind the Claude (Duet) connector link; null means the connector is off.
ALTER TABLE "User" ADD COLUMN "mcp" TEXT;
CREATE UNIQUE INDEX "User_mcp_key" ON "User"("mcp");
