/** Trọng số tiến độ công trình (tổng 100). */
export const TIEN_DO_TRONG_SO = {
  khoi_tao: 5,
  bao_gia: 5,
  khach_chot: 5,
  hop_dong: 5,
  giao_vat_tu: 10,
  gia_cong: 30,
  lap_dat: 30,
  quyet_toan: 10,
} as const;

export type TienDoGiaiDoanKey = keyof typeof TIEN_DO_TRONG_SO;

export const TIEN_DO_NHAN: Record<TienDoGiaiDoanKey, string> = {
  khoi_tao: "Khởi tạo công trình",
  bao_gia: "Lập báo giá",
  khach_chot: "Khách chốt báo giá",
  hop_dong: "Ký hợp đồng",
  giao_vat_tu: "Giao vật tư",
  gia_cong: "Gia công",
  lap_dat: "Thi công lắp đặt",
  quyet_toan: "Thanh quyết toán",
};

export const TIEN_DO_NGUON: Record<TienDoGiaiDoanKey, string> = {
  khoi_tao: "Hệ thống",
  bao_gia: "Hệ thống",
  khach_chot: "Hệ thống",
  hop_dong: "Hệ thống",
  giao_vat_tu: "Phiếu giao / đơn hàng",
  gia_cong: "Báo cáo xưởng gia công",
  lap_dat: "Báo cáo đội trưởng (hiện trường)",
  quyet_toan: "Đợt thu loại quyết toán",
};

export type TienDoGiaiDoan = {
  key: TienDoGiaiDoanKey;
  nhan: string;
  nguon: string;
  trongSo: number;
  /** 0..1 mức hoàn thành giai đoạn. */
  tyLe: number;
  /** Điểm đóng góp vào tổng (trongSo × tyLe). */
  diem: number;
};

export type TienDoTong = {
  percent: number;
  giaiDoan: TienDoGiaiDoan[];
};

export type TienDoDauVao = {
  /** Công trình đã tạo. */
  daKhoiTao: boolean;
  /** Có ít nhất một báo giá. */
  coBaoGia: boolean;
  /** Khách đã chấp thuận báo giá. */
  khachChot: boolean;
  /** Đã ký hợp đồng với khách. */
  daKyHopDong: boolean;
  /** Khối lượng đã giao (milli hoặc đơn vị thống nhất). */
  giaoDa: number;
  /** Khối lượng kế hoạch giao. */
  giaoKeHoach: number;
  /** Tỷ lệ gia công 0..1 từ báo cáo xưởng. */
  giaCongTyLe: number;
  /** Khối lượng đã lắp (milli). */
  lapDatDa: number;
  /** Khối lượng kế hoạch lắp. */
  lapDatKeHoach: number;
  /** Tỷ lệ thanh quyết toán 0..1. */
  quyetToanTyLe: number;
};

function kep(value: number) {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function tyLeKhoiLuong(da: number, keHoach: number) {
  if (!Number.isFinite(keHoach) || keHoach <= 0) return 0;
  if (!Number.isFinite(da) || da <= 0) return 0;
  return kep(da / keHoach);
}

/** Tính tiến độ tổng từ tỷ lệ từng giai đoạn × trọng số. */
export function tinhTienDo(input: TienDoDauVao): TienDoTong {
  const tyLeTheoKey: Record<TienDoGiaiDoanKey, number> = {
    khoi_tao: input.daKhoiTao ? 1 : 0,
    bao_gia: input.coBaoGia ? 1 : 0,
    khach_chot: input.khachChot ? 1 : 0,
    hop_dong: input.daKyHopDong ? 1 : 0,
    giao_vat_tu: tyLeKhoiLuong(input.giaoDa, input.giaoKeHoach),
    gia_cong: kep(input.giaCongTyLe),
    lap_dat: tyLeKhoiLuong(input.lapDatDa, input.lapDatKeHoach),
    quyet_toan: kep(input.quyetToanTyLe),
  };

  const giaiDoan = (Object.keys(TIEN_DO_TRONG_SO) as TienDoGiaiDoanKey[]).map((key) => {
    const trongSo = TIEN_DO_TRONG_SO[key];
    const tyLe = tyLeTheoKey[key];
    return {
      key,
      nhan: TIEN_DO_NHAN[key],
      nguon: TIEN_DO_NGUON[key],
      trongSo,
      tyLe,
      diem: trongSo * tyLe,
    };
  });

  const tongDiem = giaiDoan.reduce((sum, row) => sum + row.diem, 0);
  // Làm tròn số nguyên %.
  const percent = Math.round(tongDiem);
  return { percent, giaiDoan };
}
