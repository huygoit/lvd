// Số Tổng quan công trình — lãi lỗ quản trị theo feedback:
// (1) VAT đầu ra · (2) VAT đầu vào · (A) LN trước thuế · (B) VAT phải nộp · LN ròng = (A)−(B)−TNDN
// Giá trị trước thuế lấy theo cơ sở đang xem. VAT ưu tiên sổ hóa đơn khi đã có HĐ.

export const GHI_CHU_GIA_TRI = "Chưa chốt thì xem theo hợp đồng. Đã chốt thì mặc định xem theo quyết toán.";
export const GHI_CHU_LOI_NHUAN_RONG = "Chưa trừ thuế thu nhập doanh nghiệp.";
export const GHI_CHU_DA_TRU_THUE = "Đã trừ VAT phải nộp và thuế thu nhập doanh nghiệp.";

export type NhomChiPhi = {
  nhom: string;
  nhan: string;
  tien: number;
};

/** Nguồn số VAT đang dùng trên Tổng quan. */
export type VatNguon = "hoa_don" | "cam_ket";

/** Tổng hợp sổ hóa đơn công trình (Phase 3). */
export type HoaDonTongQuan = {
  soDauRa: number;
  vatDauRa: number;
  truocThueDauRa: number;
  sauThueDauRa: number;
  soDauVao: number;
  vatDauVao: number;
  truocThueDauVao: number;
  sauThueDauVao: number;
};

export type SoTongQuan = {
  soHangMuc: number;
  truocThue: number | null;
  vatPercent: number | null;
  /** (1) VAT đầu ra đang dùng: theo hóa đơn nếu có, không thì theo hạng mục × %. */
  vatDauRa: number | null;
  sauThue: number | null;
  thieuSauThue: string | null;
  chiPhiChung: number | null;
  /** Chi phí trước thuế từng nguồn (chi phí chung không VAT). */
  tienDonHangTruocThue: number;
  vatDonHang: number;
  tienCongTrinh: number;
  tienGiaCongTruocThue: number;
  vatGiaCong: number;
  tienVanChuyenTruocThue: number;
  vatVanChuyen: number;
  /** Σ CP trước thuế. */
  cpTruocThue: number | null;
  /** (2) VAT đầu vào đang dùng: theo hóa đơn nếu có, không thì theo đơn/HĐ. */
  vatDauVao: number;
  /** Σ CP sau thuế = CP trước thuế + VAT đầu vào. */
  cpSauThue: number | null;
  thieuChiPhi: string | null;
  /** (B) VAT phải nộp = (1) − (2). */
  vatPhaiNop: number | null;
  thueTndnBps: number | null;
  thueTndn: number | null;
  thieuThueTndn: string | null;
  /** (A) Lợi nhuận trước thuế = Σ giá trị trước thuế − Σ CP trước thuế. */
  loiNhuanTruocThue: number | null;
  thieuLoiNhuan: string | null;
  /** Lợi nhuận ròng = (A) − (B) − TNDN. */
  loiNhuanRong: number | null;
  thieuLoiNhuanRong: string | null;
  ghiChuRong: string;
  // Alias tương thích UI cũ / chỗ gọi cũ.
  tienThue: number | null;
  tienDonHang: number;
  tienGiaCong: number;
  tienVanChuyen: number;
  tongChiPhi: number | null;
  loiNhuan: number | null;
  /** Phase 3 — nguồn VAT và số cam kết để đối chiếu. */
  vatDauRaNguon: VatNguon | null;
  vatDauVaoNguon: VatNguon;
  vatDauRaCamKet: number | null;
  vatDauVaoCamKet: number;
  soHoaDonDauRa: number;
  soHoaDonDauVao: number;
};

function ghepThieu(mot: string | null, hai: string | null) {
  if (mot && hai) return `${mot}, ${hai.charAt(0).toLocaleLowerCase("vi")}${hai.slice(1)}`;
  return mot ?? hai;
}

export function tinhSoTongQuan(input: {
  vatPercent: number | null;
  thanhTien: number[];
  tyLeChungBps: number[];
  /** Trước thuế đơn hàng (mặc định = tienDonHang nếu chỉ truyền một số). */
  tienDonHangTruocThue?: number;
  vatDonHang?: number;
  /** Alias: coi là trước thuế, VAT đơn = 0 nếu không truyền vatDonHang. */
  tienDonHang?: number;
  tienCongTrinh: number;
  tienGiaCongTruocThue?: number;
  vatGiaCong?: number;
  tienGiaCong?: number;
  tienVanChuyenTruocThue?: number;
  vatVanChuyen?: number;
  tienVanChuyen?: number;
  thueTndnBps?: number | null;
  /** Sổ hóa đơn — có HĐ thì VAT trên Tổng quan lấy từ đây. */
  hoaDon?: HoaDonTongQuan | null;
}): SoTongQuan {
  const tienDonHangTruocThue = input.tienDonHangTruocThue ?? input.tienDonHang ?? 0;
  const vatDonHang = input.vatDonHang ?? 0;
  const tienGiaCongTruocThue = input.tienGiaCongTruocThue ?? input.tienGiaCong ?? 0;
  const vatGiaCong = input.vatGiaCong ?? 0;
  const tienVanChuyenTruocThue = input.tienVanChuyenTruocThue ?? input.tienVanChuyen ?? 0;
  const vatVanChuyen = input.vatVanChuyen ?? 0;
  const hoaDon = input.hoaDon ?? null;

  const soHangMuc = input.thanhTien.length;
  const truocThue = soHangMuc === 0 ? null : input.thanhTien.reduce((tong, tien) => tong + tien, 0);

  // VAT đầu ra cam kết = giá trị trước thuế × % (khi chưa có hóa đơn đầu ra).
  let vatDauRaCamKet: number | null = null;
  let thieuSauThue: string | null = null;
  if (soHangMuc === 0) {
    thieuSauThue = "Chưa có hạng mục";
  } else if (input.vatPercent === null || truocThue === null) {
    thieuSauThue = "Chưa nhập thuế";
  } else {
    vatDauRaCamKet = Math.round((truocThue * input.vatPercent) / 100);
  }

  const soHoaDonDauRa = hoaDon?.soDauRa ?? 0;
  const soHoaDonDauVao = hoaDon?.soDauVao ?? 0;
  const dungVatDauRaHoaDon = soHoaDonDauRa > 0;
  const dungVatDauVaoHoaDon = soHoaDonDauVao > 0;

  let vatDauRa: number | null = null;
  let vatDauRaNguon: VatNguon | null = null;
  if (dungVatDauRaHoaDon) {
    vatDauRa = hoaDon!.vatDauRa;
    vatDauRaNguon = "hoa_don";
    thieuSauThue = null;
  } else if (vatDauRaCamKet !== null) {
    vatDauRa = vatDauRaCamKet;
    vatDauRaNguon = "cam_ket";
  }

  const sauThue = truocThue === null || vatDauRa === null ? null : truocThue + vatDauRa;

  // Chi phí chung = % × doanh thu trước thuế của cơ sở đang xem. Không VAT.
  let chiPhiChung: number | null = 0;
  let thieuChiPhi: string | null = null;
  if (input.tyLeChungBps.length > 0 && truocThue === null) {
    chiPhiChung = null;
    thieuChiPhi = "Chưa có doanh thu trước thuế để tính chi phí chung";
  } else {
    chiPhiChung = input.tyLeChungBps.reduce((tong, bps) => tong + Math.round(((truocThue ?? 0) * bps) / 10000), 0);
  }

  const vatDauVaoCamKet = vatDonHang + vatGiaCong + vatVanChuyen;
  const vatDauVao = dungVatDauVaoHoaDon ? hoaDon!.vatDauVao : vatDauVaoCamKet;
  const vatDauVaoNguon: VatNguon = dungVatDauVaoHoaDon ? "hoa_don" : "cam_ket";

  const cpTruocThue =
    chiPhiChung === null
      ? null
      : chiPhiChung + tienDonHangTruocThue + input.tienCongTrinh + tienGiaCongTruocThue + tienVanChuyenTruocThue;
  const cpSauThue = cpTruocThue === null ? null : cpTruocThue + vatDauVao;

  // (A) không cần VAT đầu ra — chỉ cần doanh thu trước thuế và CP trước thuế.
  const loiNhuanTruocThue =
    truocThue === null || cpTruocThue === null ? null : truocThue - cpTruocThue;
  const thieuLoiNhuan =
    loiNhuanTruocThue !== null
      ? null
      : soHangMuc === 0
        ? "Chưa có hạng mục"
        : thieuChiPhi;

  const vatPhaiNop = vatDauRa === null ? null : vatDauRa - vatDauVao;

  const tyLeTndn = input.thueTndnBps ?? null;
  let thueTndn: number | null = null;
  let thieuThueTndn: string | null = null;
  if (tyLeTndn === null) {
    thieuThueTndn = "Chưa chốt thuế thu nhập doanh nghiệp";
  } else if (loiNhuanTruocThue === null) {
    thieuThueTndn = thieuLoiNhuan ?? "Chưa có lợi nhuận trước thuế";
  } else {
    thueTndn = Math.round((loiNhuanTruocThue * tyLeTndn) / 10000);
  }

  // LN ròng = (A) − (B) − TNDN. Cần đủ (A), (B), TNDN.
  let loiNhuanRong: number | null = null;
  let thieuLoiNhuanRong: string | null = null;
  if (loiNhuanTruocThue === null) {
    thieuLoiNhuanRong = thieuLoiNhuan;
  } else if (vatPhaiNop === null) {
    thieuLoiNhuanRong = thieuSauThue ?? "Chưa có VAT đầu ra";
  } else if (thueTndn === null) {
    thieuLoiNhuanRong = thieuThueTndn;
  } else {
    loiNhuanRong = loiNhuanTruocThue - vatPhaiNop - thueTndn;
  }

  const tienDonHangSau = tienDonHangTruocThue + vatDonHang;
  const tienGiaCongSau = tienGiaCongTruocThue + vatGiaCong;
  const tienVanChuyenSau = tienVanChuyenTruocThue + vatVanChuyen;

  return {
    soHangMuc,
    truocThue,
    vatPercent: input.vatPercent,
    vatDauRa,
    sauThue,
    thieuSauThue,
    chiPhiChung,
    tienDonHangTruocThue,
    vatDonHang,
    tienCongTrinh: input.tienCongTrinh,
    tienGiaCongTruocThue,
    vatGiaCong,
    tienVanChuyenTruocThue,
    vatVanChuyen,
    cpTruocThue,
    vatDauVao,
    cpSauThue,
    thieuChiPhi,
    vatPhaiNop,
    thueTndnBps: tyLeTndn,
    thueTndn,
    thieuThueTndn,
    loiNhuanTruocThue,
    thieuLoiNhuan,
    loiNhuanRong,
    thieuLoiNhuanRong,
    ghiChuRong: thueTndn === null || vatPhaiNop === null ? GHI_CHU_LOI_NHUAN_RONG : GHI_CHU_DA_TRU_THUE,
    tienThue: vatDauRa,
    tienDonHang: tienDonHangSau,
    tienGiaCong: tienGiaCongSau,
    tienVanChuyen: tienVanChuyenSau,
    tongChiPhi: cpSauThue,
    loiNhuan: loiNhuanTruocThue,
    vatDauRaNguon,
    vatDauVaoNguon,
    vatDauRaCamKet,
    vatDauVaoCamKet,
    soHoaDonDauRa,
    soHoaDonDauVao,
  };
}

/** Cộng sổ hóa đơn thành khối dùng cho Tổng quan. */
export function congHoaDonTongQuan(
  rows: { kind: string; amountPreTax: number | bigint; vatAmount: number | bigint; amountWithTax: number | bigint }[],
): HoaDonTongQuan {
  let soDauRa = 0;
  let vatDauRa = 0;
  let truocThueDauRa = 0;
  let sauThueDauRa = 0;
  let soDauVao = 0;
  let vatDauVao = 0;
  let truocThueDauVao = 0;
  let sauThueDauVao = 0;
  for (const row of rows) {
    const truoc = Number(row.amountPreTax);
    const vat = Number(row.vatAmount);
    const sau = Number(row.amountWithTax);
    if (row.kind === "dau_ra") {
      soDauRa += 1;
      vatDauRa += vat;
      truocThueDauRa += truoc;
      sauThueDauRa += sau;
    } else if (row.kind === "dau_vao") {
      soDauVao += 1;
      vatDauVao += vat;
      truocThueDauVao += truoc;
      sauThueDauVao += sau;
    }
  }
  return {
    soDauRa,
    vatDauRa,
    truocThueDauRa,
    sauThueDauRa,
    soDauVao,
    vatDauVao,
    truocThueDauVao,
    sauThueDauVao,
  };
}
