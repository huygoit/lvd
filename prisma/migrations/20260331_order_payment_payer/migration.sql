-- Đổi paidBy (text) → payerId (id nhân viên).
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'OrderPayment' AND column_name = 'paidBy'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'OrderPayment' AND column_name = 'payerId'
  ) THEN
    ALTER TABLE "OrderPayment" RENAME COLUMN "paidBy" TO "payerId";
  END IF;
END $$;

ALTER TABLE "OrderPayment" ADD COLUMN IF NOT EXISTS "payerId" TEXT NOT NULL DEFAULT '';
