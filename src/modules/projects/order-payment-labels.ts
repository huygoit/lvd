/** Loại đợt chi trên đơn đặt hàng — cùng mã với đợt thu HĐ. */
export const orderPaymentKinds = ["tam_ung", "thanh_toan", "quyet_toan"] as const;

export const orderPaymentKindLabel = {
  tam_ung: "Tạm ứng",
  thanh_toan: "Thanh toán",
  quyet_toan: "Quyết toán",
} as const;

export function chuanLoaiChi(raw: string | null | undefined) {
  const value = String(raw ?? "").trim();
  if (value === "tam_ung") return "tam_ung" as const;
  if (value === "thanh_toan") return "thanh_toan" as const;
  if (value === "quyet_toan") return "quyet_toan" as const;
  return "tam_ung" as const;
}

/** Trạng thái chi thực tế của đợt. */
export const orderPaymentStatuses = ["chua_chi", "da_chi", "huy"] as const;

export const orderPaymentStatusLabel = {
  chua_chi: "Chưa chi",
  da_chi: "Đã chi",
  huy: "Hủy",
} as const;
