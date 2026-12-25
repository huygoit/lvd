-- Tài khoản người nhận trên phiếu giao, để gửi thông báo đúng người.
ALTER TABLE "StockSlip" ADD COLUMN IF NOT EXISTS "receiverUserId" TEXT NOT NULL DEFAULT '';
