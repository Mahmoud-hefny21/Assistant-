-- Secret token behind the owner's public booking link and QR; null means booking is off.
ALTER TABLE "User" ADD COLUMN "booking" TEXT;
CREATE UNIQUE INDEX "User_booking_key" ON "User"("booking");
