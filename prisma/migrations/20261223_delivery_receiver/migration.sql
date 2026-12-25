-- Người nhận đã chọn khi tạo phiếu giao hàng.
ALTER TABLE "StockSlip" ADD COLUMN IF NOT EXISTS "receiverName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "StockSlip" ADD COLUMN IF NOT EXISTS "receiverPhone" TEXT NOT NULL DEFAULT '';
ALTER TABLE "StockSlip" ADD COLUMN IF NOT EXISTS "receiverTitle" TEXT NOT NULL DEFAULT '';
