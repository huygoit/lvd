-- Số tiền đợt thu hợp đồng vượt INT4 (~2,1 tỷ đồng).
ALTER TABLE "ContractPayment" ALTER COLUMN "amount" TYPE BIGINT;
