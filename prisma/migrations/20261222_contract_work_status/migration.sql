-- Trạng thái làm việc của hợp đồng thi công.
ALTER TABLE "Contract" ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'dang_soan';

-- Hợp đồng đã thanh lý giữ trạng thái thanh lý.
UPDATE "Contract"
SET "status" = 'da_thanh_ly'
WHERE "executionStatus" = 'da_thanh_ly';

-- Chỉ hợp đồng đã ghi nhận ký mới chuyển sang Đã ký. Có ngày ký chưa đủ.
UPDATE "Contract"
SET "status" = 'da_ky'
WHERE "status" = 'dang_soan'
  AND "signStatus" = 'da_ky';
