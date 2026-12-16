-- Gắn hóa đơn với đối tác / khách hàng đã chọn trên form.
ALTER TABLE "ProjectInvoice" ADD COLUMN IF NOT EXISTS "partyKind" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ProjectInvoice" ADD COLUMN IF NOT EXISTS "partyId" TEXT NOT NULL DEFAULT '';
