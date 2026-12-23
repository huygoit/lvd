import { formatCount } from "@/shared/lib/money";
import { readVnd } from "@/shared/lib/vnd-words";
import { chuanDotThanhToan, type PaymentMilestone } from "@/modules/quotations/document";

/** Một đợt thanh toán trên hợp đồng — lấy từ báo giá, sửa/xóa được. */
export type ContractPaymentTerm = {
  content: string;
  value: string;
};

/** Snapshot nội dung hợp đồng kinh tế (mẫu thi công) theo biến Excel. */
export type ContractContent = {
  so_hd: string;
  noi_dung_hd: string;
  ngay_ky: string;
  thang_ky: string;
  nam_ky: string;
  noi_ky: string;
  ten_ben_a: string;
  dia_chi_a: string;
  nhan_dinh_danh_a: string;
  so_dinh_danh_a: string;
  dien_thoai_a: string;
  dai_dien_a: string;
  chuc_vu_a: string;
  tai_khoan_a: string;
  ten_ben_b: string;
  dia_chi_b: string;
  mst_b: string;
  dien_thoai_b: string;
  email_b: string;
  dai_dien_b: string;
  chuc_vu_b: string;
  tai_khoan_b: string;
  linh_vuc_b: string;
  dia_diem_thi_cong: string;
  /** Dòng in: trước thuế / VAT / sau thuế — hệ thống ghép từ số bên dưới. */
  dong_gia_tri_1: string;
  dong_gia_tri_2: string;
  dong_gia_tri_3: string;
  /** Số tiền lấy từ báo giá khi lập HĐ. */
  gia_tri_truoc_thue: number;
  thue_gtgt: number;
  /** Tổng sau thuế dùng tính tiền từng đợt. */
  gia_tri_sau_thue: number;
  /** % VAT; null = giá bán lẻ / chưa chốt thuế. */
  thue_phan_tram: number | null;
  gia_ban_le: boolean;
  thoi_gian_thuc_hien: string;
  ngay_khao_sat: string;
  thong_so_ky_thuat: string;
  hinh_thuc_thanh_toan: string;
  paymentTerms: ContractPaymentTerm[];
  ho_so_thanh_toan: string;
  ngay_cham_tt: string;
  muc_phat_tt: string;
  tran_phat_tt: string;
  ngay_phan_hoi_nt: string;
  muc_phat_tien_do: string;
  tran_phat_tien_do: string;
  /** Số tháng bảo hành (Điều 7.1). */
  thang_bao_hanh: string;
  /** Số giờ xác nhận tiếp nhận yêu cầu BH (Điều 7.3). */
  gio_xac_nhan_bh: string;
  /** Số ngày làm việc khắc phục BH tối đa (Điều 7.3). */
  ngay_khac_phuc_bh: string;
  ngay_thuong_luong: string;
  co_quan_giai_quyet: string;
  gio_thong_bao_bkk: string;
  ngay_ho_so_bkk: string;
  tong_so_ban: string;
  so_ban_moi_ben: string;
  nguoi_ky_a: string;
  nguoi_ky_b: string;
  /**
   * Biến mới từ mẫu Excel (chưa có trong type cố định).
   * Form động đọc/ghi vào đây; xuất Excel gộp chung valueMap.
   */
  extras: Record<string, string>;
};

export type ContractContentSeed = {
  code: string;
  name: string;
  signedOn?: string | null;
  noiKy?: string;
  customer: {
    name: string;
    address?: string;
    taxCode?: string;
    phone?: string;
    representativeName?: string;
    representativeTitle?: string;
    bankName?: string;
    accountNumber?: string;
  };
  company: {
    name: string;
    address?: string;
    taxCode?: string;
    phone?: string;
    email?: string;
    representativeName?: string;
    representativeTitle?: string;
    fieldLine?: string;
    bankLine?: string;
  };
  project: { name: string; location?: string };
  pretax?: number;
  taxAmount?: number;
  posttax?: number;
  taxPercent?: number | null;
  retail?: boolean;
  paymentMilestones?: PaymentMilestone[];
  warrantyMonths?: number;
};

function chuoi(value: unknown, fallback = "") {
  const text = String(value ?? "").trim();
  return text || fallback;
}

function tachNgay(ymd: string | null | undefined) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd ?? "").trim());
  if (!match) return { ngay: "..", thang: "..", nam: "...." };
  return { ngay: match[3], thang: match[2], nam: match[1] };
}

function taiKhoan(so: string, nganHang: string) {
  const a = so.trim();
  const b = nganHang.trim();
  if (a && b) return `${a} — ${b}`;
  return a || b || "................................";
}

function dongTien(label: string, amount: number) {
  // Dùng formatCount — tránh «₫ đồng» chồng từ formatVnd.
  return `- ${label}: ${formatCount(amount)} đồng.`;
}

/**
 * Ghép 3 dòng giá trị HĐ đúng mapping mẫu:
 * dong_gia_tri_1 = trước thuế, _2 = VAT, _3 = sau thuế.
 */
export function taoDongGiaTri(input: {
  pretax: number;
  tax: number;
  posttax: number;
  taxPercent?: number | null;
  retail?: boolean;
}) {
  const pretax = Math.max(0, Math.round(Number(input.pretax ?? 0)));
  const tax = Math.max(0, Math.round(Number(input.tax ?? 0)));
  const retail = Boolean(input.retail);
  const posttax = Math.max(
    0,
    Math.round(Number(input.posttax ?? (retail ? pretax : pretax + tax))),
  );
  const taxPercent = input.taxPercent;
  const sauThue = retail ? pretax : posttax;

  let dong2: string;
  if (retail || taxPercent === null || taxPercent === undefined) {
    dong2 = "- Thuế giá trị gia tăng: chưa bao gồm / theo quy định tại thời điểm xuất hóa đơn.";
  } else {
    dong2 = dongTien(`Thuế giá trị gia tăng (${taxPercent}%)`, tax);
  }

  return {
    dong_gia_tri_1: dongTien("Giá trị Hợp đồng trước thuế", pretax),
    dong_gia_tri_2: dong2,
    dong_gia_tri_3: `- Giá trị Hợp đồng sau thuế: ${formatCount(sauThue)} đồng (Bằng chữ: ${sauThue > 0 ? readVnd(sauThue) : "Không đồng chẵn"}).`,
    gia_tri_sau_thue: sauThue,
  };
}

/** Ghi số tiền + 3 dòng in vào nội dung HĐ. */
export function apGiaTriVaoNoiDung(
  c: ContractContent,
  totals: { pretax: number; tax: number; posttax: number; taxPercent?: number | null; retail?: boolean },
): ContractContent {
  const dong = taoDongGiaTri(totals);
  return {
    ...c,
    gia_tri_truoc_thue: Math.max(0, Math.round(totals.pretax)),
    thue_gtgt: Math.max(0, Math.round(totals.tax)),
    gia_tri_sau_thue: dong.gia_tri_sau_thue,
    thue_phan_tram: totals.retail ? null : totals.taxPercent ?? null,
    gia_ban_le: Boolean(totals.retail),
    dong_gia_tri_1: dong.dong_gia_tri_1,
    dong_gia_tri_2: dong.dong_gia_tri_2,
    dong_gia_tri_3: dong.dong_gia_tri_3,
  };
}

/** Lấy 3 dòng để in; thieu=true khi HĐ chưa có số tiền. */
export function dongGiaTriHienThi(c: ContractContent): {
  dong_gia_tri_1: string;
  dong_gia_tri_2: string;
  dong_gia_tri_3: string;
  thieu: boolean;
} {
  const pretax = Math.max(0, Math.round(Number(c.gia_tri_truoc_thue ?? 0)));
  const tax = Math.max(0, Math.round(Number(c.thue_gtgt ?? 0)));
  const posttax = Math.max(0, Math.round(Number(c.gia_tri_sau_thue ?? 0)));
  // Có số trước thuế → luôn ghép lại đúng mapping (trước thuế / VAT / sau thuế).
  if (pretax > 0) {
    const dong = taoDongGiaTri({
      pretax,
      tax,
      posttax: posttax || pretax + tax,
      taxPercent: c.thue_phan_tram,
      retail: c.gia_ban_le,
    });
    return { ...dong, thieu: false };
  }
  return { dong_gia_tri_1: "", dong_gia_tri_2: "", dong_gia_tri_3: "", thieu: true };
}

/** Bỏ tiền tố «V/v:» / «Vv:» — mẫu Excel đã có chữ V/v trước {{noi_dung_hd}}. */
export function boNhanVv(text: string) {
  return String(text ?? "")
    .replace(/^\s*V\s*\/?\s*v\s*:\s*/i, "")
    .trim();
}

/** Gắn nhãn V/v (chỉ khi cần in dòng standalone, không nhét vào {{noi_dung_hd}}). */
export function ganNhanVv(text: string) {
  const core = boNhanVv(text);
  return core ? `V/v: ${core}` : "V/v: ";
}

/** Ghép điều khoản thanh toán in ra hợp đồng (mỗi đợt một dòng). */
export function dieuKhoanThanhToan(
  terms: ContractPaymentTerm[],
  tongSauThue: number,
): string[] {
  const list = chuanDotThanhToan(terms);
  if (!list.length) return [];
  let luyKe = 0;
  return list.map((term) => {
    const percent = Number(String(term.value).replace(/\D/g, "")) || 0;
    luyKe += percent;
    const amount = Math.round((tongSauThue * percent) / 100);
    const bangChu = amount > 0 ? readVnd(amount) : "Không đồng chẵn";
    return `${term.content || "Đợt thanh toán"}: ${percent}% giá trị Hợp đồng (lũy kế ${luyKe}%), tương ứng ${formatCount(amount)} đồng (Bằng chữ: ${bangChu}).`;
  });
}

/** Toàn văn hợp đồng dạng dòng chữ — dùng xuất Excel / đối chiếu. */
export function vanBanHopDong(c: ContractContent): string[] {
  const tt = dieuKhoanThanhToan(c.paymentTerms, c.gia_tri_sau_thue);
  return [
    "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM",
    "Độc lập – Tự do – Hạnh phúc",
    "",
    "HỢP ĐỒNG KINH TẾ",
    `Số: ${c.so_hd}`,
    c.noi_dung_hd,
    "",
    "Căn cứ Bộ luật Dân sự số 91/2015/QH13 ngày 24/11/2015;",
    "Căn cứ Luật Thương mại số 36/2005/QH11 ngày 14/06/2005;",
    "Căn cứ nhu cầu và khả năng của hai bên.",
    `Hôm nay, ngày ${c.ngay_ky} tháng ${c.thang_ky} năm ${c.nam_ky}, tại ${c.noi_ky}, chúng tôi gồm:`,
    "",
    `BÊN A (BÊN GIAO THẦU): ${c.ten_ben_a}`,
    `Địa chỉ: ${c.dia_chi_a}`,
    `Mã số thuế: ${c.so_dinh_danh_a}    Điện thoại: ${c.dien_thoai_a}`,
    `Đại diện: ${c.dai_dien_a}    Chức vụ: ${c.chuc_vu_a}`,
    `Tài khoản: ${c.tai_khoan_a}`,
    "",
    `BÊN B (BÊN NHẬN THẦU): ${c.ten_ben_b}`,
    `Địa chỉ: ${c.dia_chi_b}`,
    `Mã số thuế: ${c.mst_b}    Điện thoại: ${c.dien_thoai_b}`,
    `Email: ${c.email_b}`,
    `Đại diện: ${c.dai_dien_b}    Chức vụ: ${c.chuc_vu_b}`,
    `Tài khoản: ${c.tai_khoan_b}`,
    `Lĩnh vực hoạt động của Bên B: ${c.linh_vuc_b}`,
    "",
    "Hai bên thống nhất ký kết hợp đồng với các điều khoản sau:",
    "",
    "ĐIỀU 1: PHẠM VI HỢP ĐỒNG",
    `1.1. Bên B nhận thực hiện cho Bên A công việc: ${boNhanVv(c.noi_dung_hd)}, tại địa điểm: ${c.dia_diem_thi_cong}, theo đúng Hợp đồng này, bản vẽ sản xuất và mẫu vật tư được Bên A phê duyệt.`,
    "1.2. Khối lượng, chủng loại, quy cách được thể hiện chi tiết theo Báo giá/Phụ lục đính kèm, là phần không tách rời của Hợp đồng này.",
    "",
    "ĐIỀU 2: GIÁ TRỊ HỢP ĐỒNG VÀ THỜI GIAN THỰC HIỆN",
    "2.1. Giá trị Hợp đồng:",
    c.dong_gia_tri_1,
    c.dong_gia_tri_2,
    c.dong_gia_tri_3,
    "- Giá trị Hợp đồng đã bao gồm chi phí vật tư, nhân công, phụ kiện đồng bộ, vận chuyển và lắp đặt hoàn thiện tại công trình.",
    "- Đơn giá là giá cố định trong suốt thời gian thực hiện Hợp đồng. Khối lượng quyết toán là khối lượng thực tế bàn giao, được đại diện hợp pháp của hai Bên ký nghiệm thu.",
    `2.2. Thời gian thực hiện: ${c.thoi_gian_thuc_hien}.`,
    `- Trong vòng ${c.ngay_khao_sat} ngày kể từ ngày ký Hợp đồng, Bên B khảo sát thực tế tại công trình và trình bản vẽ sản xuất cho Bên A.`,
    `2.3. ${c.thong_so_ky_thuat}`,
    "",
    "ĐIỀU 3: THANH TOÁN",
    `3.1. Giá trị Hợp đồng được thanh toán bằng VNĐ, bằng ${c.hinh_thuc_thanh_toan} vào tài khoản của Bên B nêu ở phần đầu Hợp đồng. Các đợt thanh toán như sau:`,
    ...(tt.length ? tt : ["(Chưa có đợt thanh toán.)"]),
    `3.2. Hồ sơ thanh toán gồm: ${c.ho_so_thanh_toan}.`,
    "",
    "ĐIỀU 4: QUYỀN SỞ HỮU HÀNG HÓA",
    "4.1. Quyền sở hữu hàng hóa chỉ chuyển từ Bên B sang Bên A sau khi Bên B nhận đủ 100% giá trị Hợp đồng hoặc giá trị quyết toán thực tế theo Điều 3.",
    "4.2. Khi Bên A chưa thanh toán đủ, Bên A không được tháo dỡ, chuyển nhượng, bán, thế chấp hoặc định đoạt hàng hóa; Bên A phối hợp cùng Bên B bảo quản hàng hóa an toàn tại công trình.",
    "",
    "ĐIỀU 5: QUYỀN VÀ TRÁCH NHIỆM CỦA BÊN A",
    "5.1. Quyền:",
    "- Giám sát quá trình sản xuất, giao hàng và lắp đặt của Bên B tại công trình.",
    "- Từ chối nhận hàng, nghiệm thu hoặc yêu cầu làm lại nếu sản phẩm không đúng chủng loại, quy cách, kích thước, màu sắc đã thỏa thuận, hoặc bị lỗi, trầy xước do vận chuyển, lắp đặt.",
    "- Tạm dừng thanh toán nếu Bên B vi phạm nghiêm trọng về tiến độ hoặc chất lượng đã cam kết.",
    "5.2. Trách nhiệm:",
    "- Bàn giao mặt bằng, xác nhận bản vẽ sản xuất và hỗ trợ nguồn điện phục vụ lắp đặt.",
    `- Thanh toán đúng hạn theo Điều 3. Nếu chậm thanh toán quá ${c.ngay_cham_tt} ngày kể từ ngày đến hạn mà không có lý do chính đáng được chấp thuận bằng văn bản, Bên A chịu phạt vi phạm ${c.muc_phat_tt} giá trị Hợp đồng cho mỗi ngày chậm, tổng mức phạt không quá ${c.tran_phat_tt} giá trị phần nghĩa vụ bị vi phạm.`,
    `- Phối hợp nghiệm thu đúng thời hạn. Quá ${c.ngay_phan_hoi_nt} ngày kể từ ngày nhận thông báo của Bên B mà Bên A không tổ chức nghiệm thu và không có văn bản phản hồi lý do chính đáng, sản phẩm được coi là đạt chất lượng để tiếp tục công việc.`,
    "",
    "ĐIỀU 6: QUYỀN VÀ TRÁCH NHIỆM CỦA BÊN B",
    "6.1. Quyền:",
    "- Yêu cầu Bên A thanh toán đúng và đầy đủ theo các đợt tại Điều 3.",
    "- Tạm dừng thi công và được kéo dài thời gian hoàn thành tương ứng nếu Bên A chậm thanh toán đợt trước.",
    "6.2. Trách nhiệm:",
    `- Cung cấp, lắp đặt đúng chất lượng, chủng loại, tiến độ theo Điều 2.2. Nếu chậm giao hàng hoặc chậm hoàn thành lắp đặt không do bất khả kháng, Bên B chịu phạt vi phạm ${c.muc_phat_tien_do} giá trị Hợp đồng cho mỗi ngày chậm, tổng mức phạt không quá ${c.tran_phat_tien_do} giá trị phần nghĩa vụ bị vi phạm.`,
    "- Tự chịu trách nhiệm về biện pháp thi công, dụng cụ kỹ thuật và an toàn lao động cho nhân sự của mình tại công trình; dọn dẹp, vệ sinh khu vực lắp đặt trước khi bàn giao.",
    "",
    "ĐIỀU 7: BẢO HÀNH",
    `7.1. Bên B bảo hành sản phẩm, công trình ${c.thang_bao_hanh} tháng kể từ ngày nghiệm thu bàn giao. Nội dung bảo hành gồm khắc phục, sửa chữa, thay thế phần hư hỏng, khiếm khuyết do lỗi sản phẩm hoặc thi công của Bên B.`,
    "7.2. Bên B từ chối bảo hành khi: hết thời hạn bảo hành; Bên A hoặc người sử dụng tự ý tháo dỡ, thay thế, sửa chữa mà chưa thông báo cho Bên B; lỗi do người sử dụng hoặc bên thứ ba gây ra; sự kiện bất khả kháng theo Điều 9.",
    `7.3. Trong vòng ${c.gio_xac_nhan_bh} giờ kể từ khi nhận thông báo của Bên A, Bên B xác nhận tiếp nhận yêu cầu bảo hành; với lỗi thuộc trách nhiệm của Bên B, Bên B khắc phục trong thời gian hợp lý, không quá ${c.ngay_khac_phuc_bh} ngày làm việc, trừ trường hợp phải đặt hàng/thay thế linh kiện hoặc có lý do kỹ thuật chính đáng đã thông báo cho Bên A.`,
    "",
    "ĐIỀU 8: GIẢI QUYẾT TRANH CHẤP",
    `Tranh chấp phát sinh được hai Bên ưu tiên giải quyết bằng thương lượng, hòa giải. Nếu không giải quyết được trong ${c.ngay_thuong_luong} ngày kể từ ngày một Bên đưa ra yêu cầu, một trong hai Bên có quyền khởi kiện tại ${c.co_quan_giai_quyet}. Án phí và chi phí tố tụng do Tòa án quyết định theo quy định pháp luật.`,
    "",
    "ĐIỀU 9: BẤT KHẢ KHÁNG",
    "Bất khả kháng là sự kiện khách quan, nằm ngoài tầm kiểm soát của các Bên như bão lớn, lũ lụt, động đất, sét đánh, hỏa hoạn, chiến tranh, dịch bệnh và các thảm họa khác chưa lường hết được. Việc một Bên không hoàn thành nghĩa vụ do bất khả kháng không là cơ sở để Bên kia chấm dứt Hợp đồng.",
    `Bên bị ảnh hưởng phải thực hiện các biện pháp hợp lý để hạn chế thiệt hại, thông báo ngay cho Bên kia trong vòng ${c.gio_thong_bao_bkk} giờ kể từ khi sự kiện xảy ra và gửi văn bản kèm căn cứ xác định thời gian bị ảnh hưởng trong vòng ${c.ngay_ho_so_bkk} ngày. Thời gian thực hiện Hợp đồng được kéo dài bằng thời gian sự kiện bất khả kháng diễn ra.`,
    "",
    "ĐIỀU 10: ĐIỀU KHOẢN CHUNG",
    "10.1. Nếu Hợp đồng phải dừng hoặc chấm dứt do lỗi của Bên A, hai Bên xác nhận khối lượng thực tế đã thực hiện và nghiệm thu; Bên A thanh toán phần giá trị đã thực hiện, nghiệm thu và các chi phí hợp lý phát sinh do lỗi của Bên A (nếu có).",
    "10.2. Nếu Hợp đồng phải dừng hoặc chấm dứt do lỗi của Bên B, Bên B hoàn trả phần tiền đã nhận tương ứng với công việc chưa thực hiện hoặc chưa được nghiệm thu, đồng thời chịu phạt vi phạm, bồi thường thiệt hại theo Hợp đồng và quy định pháp luật.",
    "10.3. Hai Bên bảo mật Hợp đồng và các tài liệu, thông tin liên quan theo quy định hiện hành.",
    "10.4. Hợp đồng có hiệu lực từ ngày ký và được thanh lý khi Bên B hoàn thành giao hàng, lắp đặt, nghiệm thu và Bên A thanh toán đủ theo Điều 3.",
    `10.5. Hợp đồng được lập thành ${c.tong_so_ban} bản có giá trị pháp lý như nhau, mỗi Bên giữ ${c.so_ban_moi_ben} bản.`,
    "",
    "Đại diện bên A                                      Đại diện bên B",
    "(Ký, ghi rõ họ tên, đóng dấu)                      (Ký, ghi rõ họ tên, đóng dấu)",
    "",
    "",
    `${c.nguoi_ky_a}                                      ${c.nguoi_ky_b}`,
  ];
}

/** Giá trị mẫu hợp lệ để điền sẵn — dùng tiếp khi lưu hợp đồng. */
export function mauNoiDungHopDong(): Omit<
  ContractContent,
  | "so_hd"
  | "noi_dung_hd"
  | "ten_ben_a"
  | "dia_chi_a"
  | "so_dinh_danh_a"
  | "dien_thoai_a"
  | "dai_dien_a"
  | "chuc_vu_a"
  | "tai_khoan_a"
  | "ten_ben_b"
  | "dia_chi_b"
  | "mst_b"
  | "dien_thoai_b"
  | "email_b"
  | "dai_dien_b"
  | "chuc_vu_b"
  | "tai_khoan_b"
  | "linh_vuc_b"
  | "dia_diem_thi_cong"
  | "dong_gia_tri_1"
  | "dong_gia_tri_2"
  | "dong_gia_tri_3"
  | "gia_tri_truoc_thue"
  | "thue_gtgt"
  | "gia_tri_sau_thue"
  | "thue_phan_tram"
  | "gia_ban_le"
  | "paymentTerms"
  | "nguoi_ky_a"
  | "nguoi_ky_b"
  | "ngay_ky"
  | "thang_ky"
  | "nam_ky"
> {
  return {
    noi_ky: "TP. Đà Nẵng",
    nhan_dinh_danh_a: "Mã số thuế",
    thoi_gian_thuc_hien: "30 ngày kể từ ngày ký Hợp đồng",
    ngay_khao_sat: "02",
    thong_so_ky_thuat:
      "Thông số kỹ thuật: theo Báo giá/Phụ lục đính kèm và bản vẽ sản xuất được Bên A phê duyệt.",
    hinh_thuc_thanh_toan: "chuyển khoản",
    ho_so_thanh_toan:
      "hóa đơn GTGT (nếu có), biên bản nghiệm thu/bàn giao và đề nghị thanh toán của Bên B",
    ngay_cham_tt: "07",
    muc_phat_tt: "1%",
    tran_phat_tt: "8%",
    ngay_phan_hoi_nt: "05",
    muc_phat_tien_do: "1%",
    tran_phat_tien_do: "8%",
    thang_bao_hanh: "12",
    gio_xac_nhan_bh: "24",
    ngay_khac_phuc_bh: "03",
    ngay_thuong_luong: "30",
    co_quan_giai_quyet: "Tòa án nhân dân có thẩm quyền tại TP. Đà Nẵng",
    gio_thong_bao_bkk: "48",
    ngay_ho_so_bkk: "07",
    tong_so_ban: "02",
    so_ban_moi_ben: "01",
    extras: {},
  };
}

export function seedContractContent(input: ContractContentSeed): ContractContent {
  const mau = mauNoiDungHopDong();
  const ngay = tachNgay(input.signedOn);
  const paymentTerms = chuanDotThanhToan(input.paymentMilestones).map((row) => ({
    content: row.content,
    value: row.value,
  }));

  const daiDienA = chuoi(input.customer.representativeName, "Ông/Bà ........................");
  const daiDienB = chuoi(input.company.representativeName, "Ông Trần Quang Dũng");

  const base: ContractContent = {
    ...mau,
    so_hd: chuoi(input.code),
    // Chỉ lưu phần việc; nhãn «V/v:» nằm sẵn trên dòng mẫu Excel.
    noi_dung_hd: boNhanVv(chuoi(input.name, chuoi(input.project.name, "Thi công lắp đặt cửa"))),
    ngay_ky: ngay.ngay,
    thang_ky: ngay.thang,
    nam_ky: ngay.nam,
    ten_ben_a: chuoi(input.customer.name).toLocaleUpperCase("vi"),
    dia_chi_a: chuoi(input.customer.address, "................................"),
    so_dinh_danh_a: chuoi(input.customer.taxCode, "................................"),
    dien_thoai_a: chuoi(input.customer.phone, "................................"),
    dai_dien_a: daiDienA,
    chuc_vu_a: chuoi(input.customer.representativeTitle, "Giám đốc"),
    tai_khoan_a: taiKhoan(chuoi(input.customer.accountNumber), chuoi(input.customer.bankName)),
    ten_ben_b: chuoi(input.company.name, "CÔNG TY TNHH LIÊN VIỆT DOOR").toLocaleUpperCase("vi"),
    dia_chi_b: chuoi(input.company.address, "07 Phước Hòa 2, P. Cẩm Lệ, TP. Đà Nẵng"),
    mst_b: chuoi(input.company.taxCode, "0401511308"),
    dien_thoai_b: chuoi(input.company.phone, "0945698468"),
    email_b: chuoi(input.company.email, "lienvietdoor.co@gmail.com"),
    dai_dien_b: daiDienB,
    chuc_vu_b: chuoi(input.company.representativeTitle, "Giám đốc"),
    tai_khoan_b: chuoi(input.company.bankLine, "................................"),
    linh_vuc_b: chuoi(
      input.company.fieldLine,
      "Cung cấp, thi công lắp đặt cửa nhôm kính, cửa cuốn, cửa chống cháy, cửa composite, lan can kính và các hạng mục liên quan.",
    ),
    dia_diem_thi_cong: chuoi(input.project.location, chuoi(input.project.name)),
    dong_gia_tri_1: "",
    dong_gia_tri_2: "",
    dong_gia_tri_3: "",
    gia_tri_truoc_thue: 0,
    thue_gtgt: 0,
    gia_tri_sau_thue: 0,
    thue_phan_tram: null,
    gia_ban_le: false,
    paymentTerms:
      paymentTerms.length > 0
        ? paymentTerms
        : [
            { content: "Tạm ứng, ngay sau khi ký kết hợp đồng", value: "40" },
            { content: "Ngay khi tập kết vật tư xuống công trình", value: "30" },
            { content: "Quyết toán còn lại", value: "30" },
          ],
    thang_bao_hanh: (() => {
      const months = Math.max(0, Math.round(Number(input.warrantyMonths ?? 0)));
      return months > 0 ? String(months).padStart(2, "0") : mau.thang_bao_hanh;
    })(),
    nguoi_ky_a: daiDienA,
    nguoi_ky_b: daiDienB,
    extras: {},
  };

  return apGiaTriVaoNoiDung(base, {
    pretax: Number(input.pretax ?? 0),
    tax: Number(input.taxAmount ?? 0),
    posttax: Number(input.posttax ?? 0),
    taxPercent: input.taxPercent,
    retail: input.retail,
  });
}

const KHOA_CO_DINH = new Set([
  "paymentTerms",
  "gia_tri_truoc_thue",
  "thue_gtgt",
  "gia_tri_sau_thue",
  "thue_phan_tram",
  "gia_ban_le",
  "extras",
  "so_hd",
  "noi_dung_hd",
  "ngay_ky",
  "thang_ky",
  "nam_ky",
  "noi_ky",
  "ten_ben_a",
  "dia_chi_a",
  "nhan_dinh_danh_a",
  "so_dinh_danh_a",
  "dien_thoai_a",
  "dai_dien_a",
  "chuc_vu_a",
  "tai_khoan_a",
  "ten_ben_b",
  "dia_chi_b",
  "mst_b",
  "dien_thoai_b",
  "email_b",
  "dai_dien_b",
  "chuc_vu_b",
  "tai_khoan_b",
  "linh_vuc_b",
  "dia_diem_thi_cong",
  "dong_gia_tri_1",
  "dong_gia_tri_2",
  "dong_gia_tri_3",
  "thoi_gian_thuc_hien",
  "ngay_khao_sat",
  "thong_so_ky_thuat",
  "hinh_thuc_thanh_toan",
  "ho_so_thanh_toan",
  "ngay_cham_tt",
  "muc_phat_tt",
  "tran_phat_tt",
  "ngay_phan_hoi_nt",
  "muc_phat_tien_do",
  "tran_phat_tien_do",
  "thang_bao_hanh",
  "gio_xac_nhan_bh",
  "ngay_khac_phuc_bh",
  "ngay_thuong_luong",
  "co_quan_giai_quyet",
  "gio_thong_bao_bkk",
  "ngay_ho_so_bkk",
  "tong_so_ban",
  "so_ban_moi_ben",
  "nguoi_ky_a",
  "nguoi_ky_b",
]);

/** Map phẳng để đổ {{bien}} Excel / preview. */
export function valueMapHopDong(c: ContractContent): Record<string, string> {
  const out: Record<string, string> = { ...(c.extras ?? {}) };
  for (const key of KHOA_CO_DINH) {
    if (
      key === "paymentTerms" ||
      key === "gia_tri_truoc_thue" ||
      key === "thue_gtgt" ||
      key === "gia_tri_sau_thue" ||
      key === "thue_phan_tram" ||
      key === "gia_ban_le" ||
      key === "extras"
    ) {
      continue;
    }
    const value = (c as Record<string, unknown>)[key];
    if (typeof value === "string") out[key] = value;
  }
  // Mẫu có «V/v: {{noi_dung_hd}}» và điều 1.1 dùng cùng biến — luôn đổ phần lõi.
  out.noi_dung_hd = boNhanVv(c.noi_dung_hd);
  const gia = dongGiaTriHienThi(c);
  out.dong_gia_tri_1 = gia.dong_gia_tri_1;
  out.dong_gia_tri_2 = gia.dong_gia_tri_2;
  out.dong_gia_tri_3 = gia.dong_gia_tri_3;
  out.dieu_khoan_thanh_toan = dieuKhoanThanhToan(c.paymentTerms, c.gia_tri_sau_thue).join("\n");
  return out;
}

/** Ghi một biến (cố định hoặc extras mới từ mẫu). */
export function setBienHopDong(c: ContractContent, key: string, value: string): ContractContent {
  if (
    key === "paymentTerms" ||
    key === "gia_tri_truoc_thue" ||
    key === "thue_gtgt" ||
    key === "gia_tri_sau_thue" ||
    key === "thue_phan_tram" ||
    key === "gia_ban_le" ||
    key === "extras" ||
    key === "dieu_khoan_thanh_toan" ||
    key === "dong_gia_tri_1" ||
    key === "dong_gia_tri_2" ||
    key === "dong_gia_tri_3"
  ) {
    return c;
  }
  if (key === "noi_dung_hd") {
    return { ...c, noi_dung_hd: boNhanVv(value) };
  }
  if (KHOA_CO_DINH.has(key)) {
    return { ...c, [key]: value } as ContractContent;
  }
  return { ...c, extras: { ...(c.extras ?? {}), [key]: value } };
}

/** Đảm bảo mọi biến mẫu đều có chỗ lưu (biến mới → extras). */
export function damBaoBienMau(
  c: ContractContent,
  keys: string[],
): ContractContent {
  let extras = { ...(c.extras ?? {}) };
  let changed = false;
  for (const key of keys) {
    if (key === "dieu_khoan_thanh_toan") continue;
    if (KHOA_CO_DINH.has(key)) continue;
    if (extras[key] === undefined) {
      extras[key] = "";
      changed = true;
    }
  }
  return changed ? { ...c, extras } : { ...c, extras };
}

export function chuanNoiDungHopDong(raw: unknown): ContractContent | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const row = raw as Record<string, unknown>;
  if (!("so_hd" in row) && !("paymentTerms" in row) && !("noi_dung_hd" in row) && !("extras" in row)) {
    return null;
  }
  const mau = mauNoiDungHopDong();
  const paymentTerms = chuanDotThanhToan(row.paymentTerms).map((item) => ({
    content: item.content,
    value: item.value,
  }));
  const extrasRaw = row.extras;
  const extras: Record<string, string> = {};
  if (extrasRaw && typeof extrasRaw === "object" && !Array.isArray(extrasRaw)) {
    for (const [key, value] of Object.entries(extrasRaw as Record<string, unknown>)) {
      if (!KHOA_CO_DINH.has(key) && key !== "dieu_khoan_thanh_toan") {
        extras[key] = String(value ?? "");
      }
    }
  }
  // Bản cũ: field lạ nằm thẳng trên root → extras.
  for (const [key, value] of Object.entries(row)) {
    if (KHOA_CO_DINH.has(key) || key === "dieu_khoan_thanh_toan") continue;
    if (typeof value === "string" || typeof value === "number") {
      extras[key] = String(value);
    }
  }
  return {
    ...mau,
    so_hd: chuoi(row.so_hd),
    noi_dung_hd: boNhanVv(chuoi(row.noi_dung_hd)),
    ngay_ky: chuoi(row.ngay_ky, ".."),
    thang_ky: chuoi(row.thang_ky, ".."),
    nam_ky: chuoi(row.nam_ky, "...."),
    noi_ky: chuoi(row.noi_ky, mau.noi_ky),
    ten_ben_a: chuoi(row.ten_ben_a),
    dia_chi_a: chuoi(row.dia_chi_a),
    nhan_dinh_danh_a: chuoi(row.nhan_dinh_danh_a, mau.nhan_dinh_danh_a),
    so_dinh_danh_a: chuoi(row.so_dinh_danh_a),
    dien_thoai_a: chuoi(row.dien_thoai_a),
    dai_dien_a: chuoi(row.dai_dien_a),
    chuc_vu_a: chuoi(row.chuc_vu_a),
    tai_khoan_a: chuoi(row.tai_khoan_a),
    ten_ben_b: chuoi(row.ten_ben_b),
    dia_chi_b: chuoi(row.dia_chi_b),
    mst_b: chuoi(row.mst_b),
    dien_thoai_b: chuoi(row.dien_thoai_b),
    email_b: chuoi(row.email_b),
    dai_dien_b: chuoi(row.dai_dien_b),
    chuc_vu_b: chuoi(row.chuc_vu_b),
    tai_khoan_b: chuoi(row.tai_khoan_b),
    linh_vuc_b: chuoi(row.linh_vuc_b),
    dia_diem_thi_cong: chuoi(row.dia_diem_thi_cong),
    dong_gia_tri_1: chuoi(row.dong_gia_tri_1),
    dong_gia_tri_2: chuoi(row.dong_gia_tri_2),
    dong_gia_tri_3: chuoi(row.dong_gia_tri_3),
    gia_tri_truoc_thue: Math.max(0, Math.round(Number(row.gia_tri_truoc_thue ?? 0)) || 0),
    thue_gtgt: Math.max(0, Math.round(Number(row.thue_gtgt ?? 0)) || 0),
    gia_tri_sau_thue: Math.max(0, Math.round(Number(row.gia_tri_sau_thue ?? 0)) || 0),
    thue_phan_tram:
      row.thue_phan_tram === null || row.thue_phan_tram === undefined || row.thue_phan_tram === ""
        ? null
        : Number(row.thue_phan_tram),
    gia_ban_le: Boolean(row.gia_ban_le),
    thoi_gian_thuc_hien: chuoi(row.thoi_gian_thuc_hien, mau.thoi_gian_thuc_hien),
    ngay_khao_sat: chuoi(row.ngay_khao_sat, mau.ngay_khao_sat),
    thong_so_ky_thuat: chuoi(row.thong_so_ky_thuat, mau.thong_so_ky_thuat),
    hinh_thuc_thanh_toan: chuoi(row.hinh_thuc_thanh_toan, mau.hinh_thuc_thanh_toan),
    paymentTerms,
    ho_so_thanh_toan: chuoi(row.ho_so_thanh_toan, mau.ho_so_thanh_toan),
    ngay_cham_tt: chuoi(row.ngay_cham_tt, mau.ngay_cham_tt),
    muc_phat_tt: chuoi(row.muc_phat_tt, mau.muc_phat_tt),
    tran_phat_tt: chuoi(row.tran_phat_tt, mau.tran_phat_tt),
    ngay_phan_hoi_nt: chuoi(row.ngay_phan_hoi_nt, mau.ngay_phan_hoi_nt),
    muc_phat_tien_do: chuoi(row.muc_phat_tien_do, mau.muc_phat_tien_do),
    tran_phat_tien_do: chuoi(row.tran_phat_tien_do, mau.tran_phat_tien_do),
    thang_bao_hanh: chuoi(row.thang_bao_hanh, mau.thang_bao_hanh),
    gio_xac_nhan_bh: chuoi(row.gio_xac_nhan_bh, mau.gio_xac_nhan_bh),
    ngay_khac_phuc_bh: chuoi(row.ngay_khac_phuc_bh, mau.ngay_khac_phuc_bh),
    ngay_thuong_luong: chuoi(row.ngay_thuong_luong, mau.ngay_thuong_luong),
    co_quan_giai_quyet: chuoi(row.co_quan_giai_quyet, mau.co_quan_giai_quyet),
    gio_thong_bao_bkk: chuoi(row.gio_thong_bao_bkk, mau.gio_thong_bao_bkk),
    ngay_ho_so_bkk: chuoi(row.ngay_ho_so_bkk, mau.ngay_ho_so_bkk),
    tong_so_ban: chuoi(row.tong_so_ban, mau.tong_so_ban),
    so_ban_moi_ben: chuoi(row.so_ban_moi_ben, mau.so_ban_moi_ben),
    nguoi_ky_a: chuoi(row.nguoi_ky_a),
    nguoi_ky_b: chuoi(row.nguoi_ky_b),
    extras,
  };
}
