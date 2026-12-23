-- Chốt bảng quyết toán: lưu số chính thức để Tổng quan đổi dự kiến thu và lợi nhuận.
ALTER TABLE "Project" ADD COLUMN IF NOT EXISTS "settlementStatus" TEXT NOT NULL DEFAULT 'nhap';
ALTER TABLE "Project" ADD COLUMN IF NOT EXISTS "settlementConfirmedAt" TIMESTAMP(3);
ALTER TABLE "Project" ADD COLUMN IF NOT EXISTS "settlementPretax" INTEGER;
ALTER TABLE "Project" ADD COLUMN IF NOT EXISTS "settlementVat" INTEGER;
ALTER TABLE "Project" ADD COLUMN IF NOT EXISTS "settlementAfterTax" INTEGER;
