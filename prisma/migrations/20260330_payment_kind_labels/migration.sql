-- Chuẩn hóa mã loại thanh toán đợt thu HĐ.
UPDATE "ContractPayment"
SET "formTemplate" = CASE "formTemplate"
  WHEN 'de_nghi_tam_ung' THEN 'tam_ung'
  WHEN 'de_nghi_thanh_toan' THEN 'thanh_toan'
  WHEN 'khac' THEN 'quyet_toan'
  ELSE "formTemplate"
END
WHERE "formTemplate" IN ('de_nghi_tam_ung', 'de_nghi_thanh_toan', 'khac');

ALTER TABLE "ContractPayment" ALTER COLUMN "formTemplate" SET DEFAULT 'tam_ung';
