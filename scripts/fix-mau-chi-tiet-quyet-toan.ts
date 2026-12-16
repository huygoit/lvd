/**
 * Gắn {{bien}} lên mẫu Chi tiết giá trị quyết toán — giữ nguyên layout/cột/merge/in khổ gốc.
 * Đọc file gốc, không tạo lại bố cục mới.
 */
import ExcelJS from "exceljs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const goc = path.join(process.cwd(), "templates", "hop-dong", "mau-chi-tiet-quyet-toan-goc.xlsx");
const seed = path.join(process.cwd(), "templates", "hop-dong", "mau-chi-tiet-quyet-toan.xlsx");
const stored = path.join(process.cwd(), "storage", "bieu-mau", "co-dinh", "chi-tiet-quyet-toan.xlsx");

const HANG_NEO_BANG = 15;
const XOA_TU_DONG = 16;
const SO_DONG_XOA = 19; // 16..34

/** Ghi vào ô master của merge (nếu có) — cột 1-based. */
function ghiO(ws: ExcelJS.Worksheet, row: number, col: number, value: string) {
  const cell = ws.getCell(row, col);
  cell.value = value;
}

function ghiHangGop(ws: ExcelJS.Worksheet, row: number, value: string, col = 1) {
  ghiO(ws, row, col, value);
}

function xoaCongThucHang(ws: ExcelJS.Worksheet, row: number, tuCol = 1, denCol = 10) {
  for (let c = tuCol; c <= denCol; c++) {
    const cell = ws.getCell(row, c);
    const v = cell.value;
    if (v && typeof v === "object" && ("formula" in v || "sharedFormula" in v)) {
      if (c === 1 && row === HANG_NEO_BANG) continue;
      cell.value = null;
    }
  }
}

type Vung = { c1: string; r1: number; c2: string; r2: number };

function tachVung(range: string): Vung | null {
  const m = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(range);
  return m ? { c1: m[1], r1: Number(m[2]), c2: m[3], r2: Number(m[4]) } : null;
}

/** Xóa dòng nhưng giữ merge phía dưới — ExcelJS spliceRows tự làm rơi merge. */
function xoaDongGiuMerge(ws: ExcelJS.Worksheet, tuDong: number, soDong: number) {
  const duoi = ((ws.model.merges ?? []) as string[])
    .map(tachVung)
    .filter((v): v is Vung => !!v && v.r1 >= tuDong + soDong);
  for (const v of duoi) ws.unMergeCells(`${v.c1}${v.r1}:${v.c2}${v.r2}`);
  ws.spliceRows(tuDong, soDong);
  for (const v of duoi) ws.mergeCells(`${v.c1}${v.r1 - soDong}:${v.c2}${v.r2 - soDong}`);
}

function sheetBien(wb: ExcelJS.Workbook, bien: [string, string][]) {
  const old = wb.getWorksheet("Biến");
  if (old) wb.removeWorksheet(old.id);
  const ws = wb.addWorksheet("Biến");
  ws.getColumn(1).width = 36;
  ws.getColumn(2).width = 48;
  ws.getCell(1, 1).value = "Biến";
  ws.getCell(1, 2).value = "Mô tả";
  bien.forEach(([key, moTa], i) => {
    ws.getCell(i + 2, 1).value = key;
    ws.getCell(i + 2, 2).value = moTa;
  });
}

async function main() {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(goc);
  const ws = wb.worksheets[0];
  if (!ws) throw new Error("Thiếu sheet in.");

  // Dòng 1–2 chỉ phục vụ file Excel tổng — ẩn khi in từ ERP.
  ws.getRow(1).hidden = true;
  ws.getRow(2).hidden = true;
  for (let r = 1; r <= 2; r++) {
    for (let c = 1; c <= 10; c++) ws.getCell(r, c).value = null;
  }

  // Header công ty / khách — thay công thức cross-sheet.
  ghiHangGop(ws, 3, "{{ten_cong_ty}}");
  ghiHangGop(ws, 4, "{{dia_chi_cong_ty}}");
  ghiO(ws, 4, 6, "{{ngay_lap}}");
  ghiHangGop(ws, 5, "{{dong_mst_dien_thoai}}");
  ghiHangGop(ws, 6, "{{dong_email}}");

  ghiHangGop(ws, 9, "{{so_quyet_toan}}");
  ghiHangGop(ws, 11, "{{kinh_gui}}");
  ghiHangGop(ws, 12, "{{dia_chi_khach}}");
  ghiHangGop(ws, 13, "{{mo_ta_cong_trinh}}");

  // Bảng: giữ dòng tiêu đề 14, một dòng neo 15.
  for (let r = HANG_NEO_BANG; r <= 34; r++) xoaCongThucHang(ws, r);
  ghiO(ws, HANG_NEO_BANG, 1, "{{bang_chi_tiet_quyet_toan}}");
  xoaDongGiuMerge(ws, XOA_TU_DONG, SO_DONG_XOA);

  // Cột ĐVT và SL file gốc không đặt độ rộng → Excel co hẹp, chữ tiêu đề bị cắt.
  ws.getColumn(3).width = 10;
  ws.getColumn(6).width = 10;

  const hangChan = HANG_NEO_BANG + 1; // sau khi xóa 16–34, dòng 35 cũ = 16 (trống)
  const hangBangChu = HANG_NEO_BANG + 2; // 36 cũ
  const hangTongHop = hangBangChu + 1;
  const hangGt = hangBangChu + 2;
  const hangTamUng = hangBangChu + 3;
  const hangDaTt = hangBangChu + 4;
  const hangConLai = hangBangChu + 5;
  const hangKyCongTy = HANG_NEO_BANG + 11; // 45 cũ → sau khi xóa 19 dòng

  for (const r of [hangChan, hangBangChu, hangGt, hangTamUng, hangDaTt, hangConLai, hangKyCongTy]) {
    xoaCongThucHang(ws, r);
  }

  ghiHangGop(ws, hangBangChu, "Bằng chữ (giá trị quyết toán): {{bang_chu_gt_quyet_toan}}");
  ghiHangGop(ws, hangGt, "{{dong_gt_quyet_toan}}");
  ghiHangGop(ws, hangTamUng, "{{dong_da_tam_ung}}");
  ghiHangGop(ws, hangDaTt, "{{dong_da_thanh_toan}}");
  ghiHangGop(ws, hangConLai, "{{dong_con_lai_thanh_toan}}");
  ghiO(ws, hangKyCongTy, 6, "{{dai_dien_cong_ty}}");

  const cuoiIn = hangKyCongTy + 1;
  ws.pageSetup.printArea = `A3:J${cuoiIn}`;
  ws.pageSetup.fitToPage = true;
  ws.pageSetup.fitToWidth = 1;
  ws.pageSetup.fitToHeight = 0;
  ws.pageSetup.printTitlesRow = `${HANG_NEO_BANG - 1}:${HANG_NEO_BANG - 1}`;

  sheetBien(wb, [
    ["{{ten_cong_ty}}", "Tên công ty (header)"],
    ["{{dia_chi_cong_ty}}", "Địa chỉ công ty"],
    ["{{ngay_lap}}", "Đà Nẵng, ngày …"],
    ["{{dong_mst_dien_thoai}}", "MST và điện thoại công ty"],
    ["{{dong_email}}", "Email công ty"],
    ["{{so_quyet_toan}}", "Số biên bản QT-KH…/LVD"],
    ["{{kinh_gui}}", "Kính gửi khách hàng"],
    ["{{dia_chi_khach}}", "Địa chỉ khách"],
    ["{{mo_ta_cong_trinh}}", "Đoạn mở đầu + tên/địa điểm công trình"],
    ["{{bang_chi_tiet_quyet_toan}}", "Neo bảng — sinh dòng từ quyết toán/hạng mục"],
    ["{{bang_chu_gt_quyet_toan}}", "Bằng chữ giá trị quyết toán"],
    ["{{dong_gt_quyet_toan}}", "Dòng giá trị quyết toán"],
    ["{{dong_da_tam_ung}}", "Đã tạm ứng"],
    ["{{dong_da_thanh_toan}}", "Đã thanh toán"],
    ["{{dong_con_lai_thanh_toan}}", "Còn lại phải thanh toán"],
    ["{{dai_dien_cong_ty}}", "Đại diện công ty ký"],
  ]);

  await mkdir(path.dirname(seed), { recursive: true });
  await mkdir(path.dirname(stored), { recursive: true });
  const buf = Buffer.from(await wb.xlsx.writeBuffer());
  await writeFile(seed, buf);
  await writeFile(stored, buf);
  console.log("Đã ghi:", seed);
  console.log("Đã ghi:", stored);
  console.log("Vùng in:", ws.pageSetup.printArea, "neo bảng:", HANG_NEO_BANG);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});