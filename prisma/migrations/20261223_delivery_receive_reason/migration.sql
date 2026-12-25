-- Lý do nhận thiếu trên từng dòng phiếu giao.
ALTER TABLE "StockSlipLine" ADD COLUMN IF NOT EXISTS "receiveReason" TEXT NOT NULL DEFAULT '';
