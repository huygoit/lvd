-- Đổi giai đoạn công trình sang bộ trạng thái theo dõi.
-- Không triển khai giữ nguyên. Các công trình còn lại suy từ hợp đồng, rồi báo giá.

UPDATE "Project" AS p
SET "stage" = 'da_quyet_toan'
WHERE p."stage" <> 'khong_trien_khai'
  AND EXISTS (
    SELECT 1 FROM "Contract" c
    WHERE c."projectId" = p."id" AND c."status" = 'da_thanh_ly'
  );

UPDATE "Project" AS p
SET "stage" = 'dang_thi_cong'
WHERE p."stage" <> 'khong_trien_khai'
  AND p."stage" <> 'da_quyet_toan'
  AND EXISTS (
    SELECT 1 FROM "Contract" c
    WHERE c."projectId" = p."id" AND c."status" = 'da_ky'
  );

UPDATE "Project" AS p
SET "stage" = 'dang_soan_hop_dong'
WHERE p."stage" <> 'khong_trien_khai'
  AND p."stage" NOT IN ('da_quyet_toan', 'dang_thi_cong')
  AND EXISTS (
    SELECT 1 FROM "Contract" c
    WHERE c."projectId" = p."id"
  );

UPDATE "Project" AS p
SET "stage" = 'dang_bao_gia'
WHERE p."stage" <> 'khong_trien_khai'
  AND p."stage" NOT IN ('da_quyet_toan', 'dang_thi_cong', 'dang_soan_hop_dong')
  AND EXISTS (
    SELECT 1 FROM "Quotation" q
    WHERE q."projectId" = p."id"
  );

UPDATE "Project"
SET "stage" = 'dang_khao_sat'
WHERE "stage" NOT IN (
  'dang_khao_sat',
  'dang_bao_gia',
  'dang_soan_hop_dong',
  'dang_thi_cong',
  'da_quyet_toan',
  'khong_trien_khai'
);
