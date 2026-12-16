/**
 * Gắn {{bien}} vào mẫu Đề nghị quyết toán — giữ nguyên layout/merge/style file gốc.
 * Không recreate sheet (tránh bể form).
 */
import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";
import ExcelJS from "exceljs";

async function main() {
  const gocNguon = path.join(
    "G:",
    "My Drive",
    "workspace",
    "LienVietDoor",
    "tai-lieu-chung",
    "bieu-mau",
    "de-nghi-quyet-toan.xlsx",
  );
  const goc = path.join(process.cwd(), "templates", "hop-dong", "mau-de-nghi-quyet-toan-goc.xlsx");
  const out = path.join(process.cwd(), "templates", "hop-dong", "mau-de-nghi-quyet-toan.xlsx");
  const stored = path.join(process.cwd(), "storage", "bieu-mau", "co-dinh", "de-nghi-quyet-toan.xlsx");

  await mkdir(path.dirname(goc), { recursive: true });
  await copyFile(gocNguon, goc);
  await copyFile(goc, out);

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(out);
  const ws = wb.worksheets[0];
  if (!ws) throw new Error("Thiếu sheet.");

  // ExcelJS hay lỗi ghi conditional formatting từ file Excel phức tạp — gỡ CF, giữ layout.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sheetAny = ws as any;
  if (typeof sheetAny.removeConditionalFormatting === "function") {
    const rules = [...(sheetAny.conditionalFormattings ?? [])];
    for (const rule of rules) {
      try {
        sheetAny.removeConditionalFormatting(rule.ref);
      } catch {
        /* bỏ qua */
      }
    }
  }
  sheetAny.conditionalFormattings = [];

  // Chỉ ghi ô góc vùng merge — giữ font/border/merge gốc.
  const set = (r: number, c: number, value: string) => {
    const cell = ws.getCell(r, c);
    cell.value = value;
  };

  set(1, 1, "{{ben_b_ten}}");
  set(2, 1, "Số: {{so_phieu}}");
  // D1–D3 giữ quốc hiệu tĩnh.
  set(4, 4, "{{ngay_dong}}");

  set(6, 1, "{{tieu_de}}");
  set(7, 1, "{{vv}}");
  set(9, 1, "{{kinh_gui}}");
  set(10, 1, "{{can_cu}}");
  set(11, 1, "{{mo_dau}}");

  // Khối số tiền — nhãn + giá trị (đổ theo KH lẻ / doanh nghiệp).
  set(12, 1, "{{nhan_dong_1}}");
  set(12, 5, "{{gia_dong_1}}");
  set(13, 1, "{{nhan_dong_2}}");
  set(13, 5, "{{gia_dong_2}}");
  set(14, 1, "{{nhan_dong_3}}");
  set(14, 5, "{{gia_dong_3}}");
  set(15, 1, "{{nhan_dong_4}}");
  set(15, 5, "{{gia_dong_4}}");
  set(16, 1, "{{nhan_dong_5}}");
  set(16, 5, "{{gia_dong_5}}");
  set(17, 1, "{{nhan_dong_6}}");
  set(17, 5, "{{gia_dong_6}}");

  set(18, 1, "Bằng chữ: {{bang_chu}}.");
  set(19, 1, "{{de_nghi}}");
  set(20, 1, "{{ket}}");

  // Chữ ký bên B
  set(25, 4, "{{chu_ky}}");
  // R22–R23, R27 giữ nhãn tĩnh.

  // Sheet danh mục biến (tham chiếu, không in).
  let sheetBien = wb.getWorksheet("Biến");
  if (!sheetBien) sheetBien = wb.addWorksheet("Biến");
  sheetBien.spliceRows(1, sheetBien.rowCount);
  const danhSach: [string, string][] = [
    ["{{ben_b_ten}}", "Tên công ty bên B"],
    ["{{so_phieu}}", "Số phiếu ĐNQT"],
    ["{{ngay_dong}}", "Địa điểm, ngày tháng năm"],
    ["{{tieu_de}}", "Tiêu đề (ĐỀ NGHỊ QUYẾT TOÁN)"],
    ["{{vv}}", "Dòng V/v"],
    ["{{kinh_gui}}", "Kính gửi bên A"],
    ["{{can_cu}}", "Căn cứ hợp đồng"],
    ["{{mo_dau}}", "Đoạn mở đầu đề nghị"],
    ["{{nhan_dong_1}}…{{nhan_dong_6}}", "Nhãn dòng số tiền"],
    ["{{gia_dong_1}}…{{gia_dong_6}}", "Số tiền từng dòng"],
    ["{{bang_chu}}", "Số còn lại bằng chữ"],
    ["{{de_nghi}}", "Câu đề nghị ký BB / thanh toán"],
    ["{{ket}}", "Câu kết"],
    ["{{chu_ky}}", "Chức vụ + tên người ký bên B"],
  ];
  sheetBien.getCell(1, 1).value = "Biến";
  sheetBien.getCell(1, 2).value = "Mô tả";
  danhSach.forEach(([k, moTa], i) => {
    sheetBien!.getCell(i + 2, 1).value = k;
    sheetBien!.getCell(i + 2, 2).value = moTa;
  });
  sheetBien.getColumn(1).width = 36;
  sheetBien.getColumn(2).width = 48;
  sheetBien.state = "hidden";

  await wb.xlsx.writeFile(out);
  await mkdir(path.dirname(stored), { recursive: true });
  await copyFile(out, stored);
  console.log("OK", out);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
