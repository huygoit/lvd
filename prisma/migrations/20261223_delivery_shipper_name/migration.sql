-- Người giao trên phiếu từ đơn: tên đại diện hoặc người liên lạc nhà cung cấp.
ALTER TABLE "StockSlip" ADD COLUMN IF NOT EXISTS "shipperName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "StockSlip" ADD COLUMN IF NOT EXISTS "shipperPhone" TEXT NOT NULL DEFAULT '';
ALTER TABLE "StockSlip" ADD COLUMN IF NOT EXISTS "shipperTitle" TEXT NOT NULL DEFAULT '';
