-- Nhân viên giao hàng trên phiếu giao (ký biên bản bên giao).
ALTER TABLE "StockSlip" ADD COLUMN IF NOT EXISTS "shipperId" TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS "StockSlip_shipperId_idx" ON "StockSlip"("shipperId");
