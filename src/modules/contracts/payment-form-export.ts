import type { User } from "@/shared/auth/types";
import { prisma } from "@/shared/db";
import { AppError } from "@/shared/errors";
import { assertOwn } from "@/modules/system/access";
import { chuanNoiDungHopDong } from "@/modules/contracts/document";
import { chuanLoaiThanhToan, paymentFormTemplateLabel } from "@/modules/contracts/labels";
import { docFixedTemplateBytes } from "@/modules/settings/fixed-templates";
import { doBienVaoWorkbook } from "@/modules/contracts/template-scan";
import { formatCount } from "@/shared/lib/money";
import { readVnd } from "@/shared/lib/vnd-words";
import { todayYmd } from "@/shared/lib/dates";

function chuoi(value: unknown, duPhong = "") {
  const text = String(value ?? "").trim();
  return text || duPhong;
}

function tachNgay(ymd: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return { ngay: "……", thang: "……", nam: "……" };
  return { ngay: m[3], thang: m[2], nam: m[1] };
}

function tieuDeBieuMau(loai: string) {
  if (loai === "thanh_toan") return "ĐỀ NGHỊ THANH TOÁN";
  if (loai === "quyet_toan") return "ĐỀ NGHỊ QUYẾT TOÁN";
  return "ĐỀ NGHỊ TẠM ỨNG";
}

function nhanSoTien(loai: string) {
  if (loai === "thanh_toan") return "Số tiền đề nghị thanh toán (đồng)";
  if (loai === "quyet_toan") return "Số tiền đề nghị quyết toán (đồng)";
  return "Số tiền đề nghị tạm ứng (đồng)";
}

function maPhieu(soHd: string, loai: string) {
  const ma = soHd.replace(/[^\w.-]+/g, "").slice(0, 24) || "HD";
  const maLoai = loai === "thanh_toan" ? "DNTT" : loai === "quyet_toan" ? "DNQT" : "DNTU";
  return `${ma}/${maLoai}-LVD`;
}

function dongMoDau(loai: string, tenB: string) {
  if (loai === "thanh_toan") {
    return `Theo thỏa thuận tại hợp đồng, ${tenB} đề nghị Quý Công ty thanh toán cho chúng tôi như sau:`;
  }
  if (loai === "quyet_toan") {
    return `Theo thỏa thuận tại hợp đồng, ${tenB} đề nghị Quý Công ty quyết toán cho chúng tôi như sau:`;
  }
  return `Theo thỏa thuận tại hợp đồng, ${tenB} đề nghị Quý Công ty tạm ứng cho chúng tôi như sau:`;
}

function maFileLoai(loai: string) {
  if (loai === "thanh_toan") return "DNTT";
  if (loai === "quyet_toan") return "DNQT";
  return "DNTU";
}

/** Dữ liệu đổ vào biểu mẫu tạm ứng / thanh toán. */
export async function layDuLieuBieuMauThanhToan(user: User, contractId: string, paymentId: string) {
  const hopDong = await prisma.contract.findUnique({
    where: { id: contractId },
    select: {
      id: true,
      code: true,
      name: true,
      ownerId: true,
      signedOn: true,
      contentJson: true,
      customer: { select: { name: true } },
    },
  });
  if (!hopDong) throw new AppError("Không tìm thấy hợp đồng.", 404);
  assertOwn(user, "contracts.view", "contracts.view.assigned", hopDong.ownerId);

  const payment = await prisma.contractPayment.findFirst({
    where: { id: paymentId, contractId },
  });
  if (!payment) throw new AppError("Không tìm thấy đợt thanh toán.", 404);
  if (payment.amount == null || payment.amount < 0n) {
    throw new AppError("Đợt thanh toán chưa có số tiền — hãy nhập số tiền trước khi tải biểu mẫu.", 400);
  }

  const content = chuanNoiDungHopDong(hopDong.contentJson);
  if (!content) throw new AppError("Hợp đồng chưa có nội dung để đổ biểu mẫu.", 400);

  const ngayGoc = hopDong.signedOn || todayYmd(new Date());
  const ngay = tachNgay(ngayGoc);
  const tenA = chuoi(content.ten_ben_a, hopDong.customer.name);
  const tenB = chuoi(content.ten_ben_b, "CÔNG TY TNHH LIÊN VIỆT DOOR");
  const soHd = chuoi(content.so_hd, hopDong.code);
  const noiDung = chuoi(content.noi_dung_hd, hopDong.name);
  const giaTri = Number(content.gia_tri_sau_thue || 0);
  const soTien = Number(payment.amount);
  const bangChu = readVnd(soTien);
  const loai = chuanLoaiThanhToan(payment.formTemplate);
  const tieuDe = tieuDeBieuMau(loai);
  const loaiNhan = paymentFormTemplateLabel[loai];
  const vv = chuoi(payment.name, loaiNhan);
  const noiKy = chuoi(content.noi_ky, "Đà Nẵng");
  const taiKhoan = chuoi(content.tai_khoan_b, "................................");
  const thoiHanMacDinh =
    loai === "tam_ung"
      ? "Thời hạn tạm ứng: trong vòng 3 ngày làm việc kể từ ngày ký hợp đồng."
      : "Thời hạn: trong vòng 3 ngày làm việc kể từ ngày đề nghị.";
  const thoiHan = chuoi(
    payment.note,
    chuoi(content.ngay_cham_tt)
      ? `Thời hạn: trong vòng ${content.ngay_cham_tt} ngày làm việc kể từ ngày đề nghị.`
      : thoiHanMacDinh,
  );

  const canCu =
    `Căn cứ Hợp đồng số ${soHd} ngày ${ngay.ngay}/${ngay.thang}/${ngay.nam}` +
    ` về việc ${noiDung} giữa ${tenA} (Bên A) và ${tenB} (Bên B);`;

  const moDau = dongMoDau(loai, tenB);
  const daiDien = [chuoi(content.chuc_vu_b, "Giám đốc"), chuoi(content.dai_dien_b)].filter(Boolean).join(" ");

  return {
    contractId: hopDong.id,
    paymentId: payment.id,
    code: hopDong.code,
    paymentName: payment.name,
    formTemplate: loai,
    tieuDe,
    soPhieu: maPhieu(soHd, loai),
    tenBenA: tenA,
    tenBenB: tenB,
    soHd,
    noiDung,
    ngayDong: `${noiKy}, ngày ${ngay.ngay} tháng ${ngay.thang} năm ${ngay.nam}`,
    vv: `V/v: ${vv} theo Hợp đồng số ${soHd}`,
    kinhGui: `Kính gửi: ${tenA}`,
    canCu,
    moDau,
    nhanGiaTri: "Giá trị hợp đồng sau thuế (đồng)",
    giaTriSauThue: giaTri,
    giaTriSauThueHien: formatCount(giaTri),
    nhanSoTien: nhanSoTien(loai),
    soTien,
    soTienHien: formatCount(soTien),
    bangChu: `Bằng chữ: ${bangChu}.`,
    thoiHan: thoiHan.startsWith("Thời hạn") ? thoiHan : `Thời hạn: ${thoiHan}`,
    chuyenKhoan: `Đề nghị chuyển khoản vào tài khoản: ${taiKhoan}.`,
    ket: "Kính đề nghị Quý Công ty xem xét, giải quyết. Trân trọng cảm ơn!",
    daiDienBenB: "ĐẠI DIỆN BÊN B",
    kyTen: "(Ký, ghi rõ họ tên, đóng dấu)",
    chuKy: daiDien || "Giám đốc",
    noiNhan: "Nơi nhận: - Như trên;  - Lưu: Phòng Kế toán.",
    fileStem: `${soHd || hopDong.code}-${maFileLoai(loai)}`.replace(/[^\w.-]+/g, "_"),
  };
}

export type PaymentFormData = Awaited<ReturnType<typeof layDuLieuBieuMauThanhToan>>;

/** Xuất Excel đề nghị quyết toán — mẫu riêng, layout 6 dòng số tiền. */
async function xuatExcelDeNghiQuyetToan(user: User, contractId: string, paymentId: string) {
  const data = await layDuLieuBieuMauThanhToan(user, contractId, paymentId);

  const cacDot = await prisma.contractPayment.findMany({
    where: { contractId },
    select: { id: true, formTemplate: true, amount: true, status: true },
  });
  let daTamUng = 0;
  let daThanhToan = 0;
  for (const d of cacDot) {
    if (d.id === paymentId) continue;
    if (d.status !== "da_thu" || d.amount == null) continue;
    const so = Number(d.amount);
    const loai = chuanLoaiThanhToan(d.formTemplate);
    if (loai === "tam_ung") daTamUng += so;
    else if (loai === "thanh_toan") daThanhToan += so;
  }

  const hopDong = await prisma.contract.findUnique({
    where: { id: contractId },
    select: { contentJson: true },
  });
  const content = hopDong ? chuanNoiDungHopDong(hopDong.contentJson) : null;
  const gtSauThue = Number(content?.gia_tri_sau_thue || data.giaTriSauThue || 0);
  const gtTruocThue = Number(content?.gia_tri_truoc_thue || 0) || Math.round(gtSauThue / 1.08);
  const thue = Math.max(0, gtSauThue - gtTruocThue);
  const conLai = Math.max(0, data.soTien > 0 ? data.soTien : gtSauThue - daTamUng - daThanhToan);

  const mau = await docFixedTemplateBytes("de-nghi-quyet-toan");
  const values: Record<string, string> = {
    ben_b_ten: data.tenBenB.toLocaleUpperCase("vi"),
    so_phieu: data.soPhieu,
    ngay_dong: data.ngayDong,
    tieu_de: "ĐỀ NGHỊ QUYẾT TOÁN",
    vv: data.vv.includes("Quyết toán") ? data.vv : `V/v: Quyết toán giá trị Hợp đồng số ${data.soHd}`,
    kinh_gui: data.kinhGui,
    can_cu: data.canCu,
    mo_dau:
      "Công việc theo hợp đồng đã hoàn thành và được nghiệm thu bàn giao. " +
      `${data.tenBenB} đề nghị Quý Công ty quyết toán như sau:`,
    nhan_dong_1: "Giá trị quyết toán trước thuế (đồng)",
    gia_dong_1: formatCount(gtTruocThue),
    nhan_dong_2: "Thuế giá trị gia tăng (đồng)",
    gia_dong_2: formatCount(thue),
    nhan_dong_3: "Giá trị quyết toán sau thuế (đồng)",
    gia_dong_3: formatCount(gtSauThue),
    nhan_dong_4: "Đã tạm ứng (đồng)",
    gia_dong_4: formatCount(daTamUng),
    nhan_dong_5: "Đã thanh toán (đồng)",
    gia_dong_5: formatCount(daThanhToan),
    nhan_dong_6: "Giá trị còn lại đề nghị thanh toán (đồng)",
    gia_dong_6: formatCount(conLai),
    bang_chu: readVnd(conLai),
    de_nghi:
      "Đề nghị hai bên ký Biên bản quyết toán giá trị, thanh lý hợp đồng và Bên A thanh toán phần còn lại theo thỏa thuận.",
    ket: data.ket,
    chu_ky: data.chuKy,
  };

  const out = await doBienVaoWorkbook(mau.bytes, values);
  return { bytes: out, fileName: `${data.fileStem}.xlsx`, data };
}

/** Xuất Excel đề nghị tạm ứng/thanh toán từ mẫu cố định. */
export async function xuatExcelBieuMauThanhToan(user: User, contractId: string, paymentId: string) {
  const data = await layDuLieuBieuMauThanhToan(user, contractId, paymentId);
  if (data.formTemplate === "quyet_toan") {
    return xuatExcelDeNghiQuyetToan(user, contractId, paymentId);
  }

  // Ưu tiên file đã nạp tại Cài đặt biểu mẫu.
  const mau = await docFixedTemplateBytes("tam-ung");

  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  // ExcelJS typings lệch với Buffer Node hiện tại.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (wb.xlsx as any).load(mau.bytes);
  const ws = wb.worksheets[0];
  if (!ws) throw new AppError("File mẫu tạm ứng không có sheet.", 500);

  // Ghi vào ô góc trên-trái của vùng merge (giữ style mẫu).
  const set = (addr: string, value: string | number) => {
    ws.getCell(addr).value = value;
  };

  set("A1", data.tenBenB.toLocaleUpperCase("vi"));
  set("A2", `Số: ${data.soPhieu}`);
  set("D4", data.ngayDong);
  set("A6", data.tieuDe);
  set("A7", data.vv);
  set("A9", data.kinhGui);
  set("A10", data.canCu);
  set("A11", data.moDau);
  set("A12", data.nhanGiaTri);
  set("E12", data.giaTriSauThue);
  set("A13", data.nhanSoTien);
  set("E13", data.soTien);
  set("A14", data.bangChu);
  set("A15", data.thoiHan);
  set("A16", data.chuyenKhoan);
  set("A17", data.ket);
  set("D19", data.daiDienBenB);
  set("D20", data.kyTen);
  set("D22", data.chuKy);
  set("A24", data.noiNhan);

  const out = Buffer.from(await wb.xlsx.writeBuffer());
  return {
    bytes: out,
    fileName: `${data.fileStem}.xlsx`,
    data,
  };
}
