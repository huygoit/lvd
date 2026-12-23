export const contractKindLabel = {
  thi_cong: "Hợp đồng thi công",
  mua_ban: "Hợp đồng mua bán",
  mau_khach: "Hợp đồng theo mẫu khách hàng",
} as const;

export const contractInternalLabel = {
  nhap: "Nháp",
  cho_duyet: "Chờ duyệt",
  da_duyet: "Đã duyệt nội bộ",
  yeu_cau_chinh: "Yêu cầu chỉnh sửa",
} as const;

export const signLabel = {
  chua_ky: "Chưa ký",
  da_ky: "Đã ký",
} as const;

/** Trạng thái làm việc trên danh sách và form chi tiết hợp đồng thi công. */
export const contractWorkStatuses = ["dang_soan", "cho_ky", "da_ky", "da_thanh_ly"] as const;

export type ContractWorkStatus = (typeof contractWorkStatuses)[number];

export const contractWorkStatusLabel: Record<ContractWorkStatus, string> = {
  dang_soan: "Đang soạn",
  cho_ky: "Chờ ký",
  da_ky: "Đã ký",
  da_thanh_ly: "Đã thanh lý",
};

export function laTrangThaiHopDong(value: string): value is ContractWorkStatus {
  return (contractWorkStatuses as readonly string[]).includes(value);
}

/** Đã ký hoặc đã thanh lý thì khóa nội dung thương mại và file mẫu khách. */
export function hopDongKhoaNoiDung(status: string) {
  return status === "da_ky" || status === "da_thanh_ly";
}

export function chuanTrangThaiHopDong(value: string | null | undefined): ContractWorkStatus {
  const text = String(value ?? "").trim();
  return laTrangThaiHopDong(text) ? text : "dang_soan";
}

export const effectLabel = {
  chua_hieu_luc: "Chưa hiệu lực",
  co_hieu_luc: "Có hiệu lực",
  tam_ngung: "Tạm ngừng",
  cham_dut: "Chấm dứt",
} as const;

export const executionLabel = {
  chua_trien_khai: "Chưa triển khai",
  dang_thuc_hien: "Đang thực hiện",
  hoan_thanh_pham_vi: "Hoàn thành phạm vi",
  da_quyet_toan: "Đã quyết toán",
  da_thanh_ly: "Đã thanh lý",
} as const;

export const priceBasisLabel = {
  chua_xac_nhan: "Chưa xác nhận cơ sở giá",
  tron_goi: "Trọn gói",
  don_gia: "Đơn giá",
} as const;

export const scopeKindLabel = {
  diem: "Gói/Điểm",
  nha: "Hạng mục/Nhà",
  ky_hieu: "Ký hiệu cửa",
  bo: "Bộ",
} as const;

export const changeStatusLabel = {
  nhap: "Nháp",
  cho_duyet: "Chờ duyệt",
  chap_thuan: "Chấp thuận nội bộ",
  tu_choi: "Từ chối",
  hieu_luc: "Phụ lục có hiệu lực",
} as const;

export const paymentBasisLabel = {
  chua_xac_nhan: "Chưa xác nhận cơ sở thu",
  gia_tri_ban_dau: "Giá trị hợp đồng ban đầu",
  gia_tri_hien_hanh: "Giá trị hiện hành",
  nghiem_thu: "Nghiệm thu",
} as const;

/** Loại thanh toán của đợt thu vận hành. */
export const paymentFormTemplates = ["tam_ung", "thanh_toan", "quyet_toan"] as const;

export const paymentFormTemplateLabel = {
  tam_ung: "Tạm ứng",
  thanh_toan: "Thanh toán",
  quyet_toan: "Quyết toán",
} as const;

/** Map mã cũ → mã loại thanh toán hiện hành. */
export function chuanLoaiThanhToan(raw: string | null | undefined) {
  const value = String(raw ?? "").trim();
  if (value === "tam_ung" || value === "de_nghi_tam_ung") return "tam_ung" as const;
  if (value === "thanh_toan" || value === "de_nghi_thanh_toan") return "thanh_toan" as const;
  if (value === "quyet_toan" || value === "khac") return "quyet_toan" as const;
  return "tam_ung" as const;
}

/** Trạng thái thu thực tế của đợt. */
export const paymentStatuses = ["chua_thu", "dang_xu_ly", "da_thu", "huy"] as const;

export const paymentStatusLabel = {
  chua_thu: "Chưa thu",
  dang_xu_ly: "Đang xử lý",
  da_thu: "Đã thu",
  huy: "Hủy",
} as const;
