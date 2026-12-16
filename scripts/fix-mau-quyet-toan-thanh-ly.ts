/**
 * Gắn {{bien}} vào mẫu Biên bản quyết toán giá trị và thanh lý hợp đồng — giữ nguyên layout/merge/style file gốc.
 * Chỉ thay ô công thức (liên kết file ngoài) bằng biến; chữ tĩnh giữ nguyên.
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
    "quyet-toan-thanh-ly.xlsx",
  );
  const goc = path.join(process.cwd(), "templates", "hop-dong", "mau-quyet-toan-thanh-ly-goc.xlsx");
  const out = path.join(process.cwd(), "templates", "hop-dong", "mau-quyet-toan-thanh-ly.xlsx");
  const stored = path.join(process.cwd(), "storage", "bieu-mau", "co-dinh", "quyet-toan-thanh-ly.xlsx");

  await mkdir(path.dirname(goc), { recursive: true });
  await copyFile(gocNguon, goc);

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(goc);
  const ws = wb.worksheets[0];
  if (!ws) throw new Error("Thiếu sheet.");

  // ExcelJS hay lỗi ghi conditional formatting từ file Excel phức tạp — gỡ CF, giữ layout.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (ws as any).conditionalFormattings = [];

  // Chỉ ghi ô góc vùng merge — giữ font/border/merge gốc.
  const set = (o: string, value: string) => {
    ws.getCell(o).value = value;
  };

  set("A6", "Hợp đồng số: {{so_hd}} ngày {{ngay_hd}}");
  set("A9", "{{hom_nay}}");

  set("A11", "BÊN A (BÊN GIAO THẦU): {{ben_a_ten}}");
  set("A12", "Địa chỉ: {{ben_a_dia_chi}}");
  set("A13", "{{dong_mst_a}}");
  set("A14", "{{dong_dai_dien_a}}");

  set("A17", "BÊN B (BÊN NHẬN THẦU): {{ben_b_ten}}");
  set("A18", "Địa chỉ: {{ben_b_dia_chi}}");
  set("A19", "Mã số thuế: {{ben_b_mst}}        Điện thoại: {{ben_b_dien_thoai}}");
  set("A20", "Email: {{ben_b_email}}");
  set("A21", "Đại diện: {{ben_b_dai_dien}}        Chức vụ: {{ben_b_chuc_vu}}");

  set("A27", "{{cong_viec}}");

  // Khối số tiền — nhãn + giá trị (KH lẻ 4 dòng, doanh nghiệp 6 dòng).
  for (let i = 1; i <= 6; i++) {
    set(`A${27 + i}`, `{{nhan_dong_${i}}}`);
    set(`E${27 + i}`, `{{gia_dong_${i}}}`);
  }

  set("A34", "Bằng chữ: {{bang_chu_con_lai}}.");
  set("A35", "{{hoa_don}}");
  set("A39", "{{bao_hanh}}");

  set("A45", "{{ky_ben_a}}");
  set("D45", "{{ky_ben_b}}");

  // Sheet danh mục biến (tham chiếu, không in).
  const sheetBien = wb.getWorksheet("Biến") ?? wb.addWorksheet("Biến");
  sheetBien.spliceRows(1, sheetBien.rowCount);
  const danhSach: [string, string][] = [
    ["{{so_hd}}", "Số hợp đồng"],
    ["{{ngay_hd}}", "Ngày ký hợp đồng (dd/mm/yyyy)"],
    ["{{hom_nay}}", "Câu «Hôm nay, ngày … tại …, chúng tôi gồm:»"],
    ["{{ben_a_ten}}", "Tên bên A (in hoa)"],
    ["{{ben_a_dia_chi}}", "Địa chỉ bên A"],
    ["{{dong_mst_a}}", "Dòng MST/CCCD + điện thoại bên A"],
    ["{{dong_dai_dien_a}}", "Dòng đại diện + chức vụ bên A"],
    ["{{ben_b_ten}}", "Tên bên B (in hoa)"],
    ["{{ben_b_dia_chi}}", "Địa chỉ bên B"],
    ["{{ben_b_mst}}", "MST bên B"],
    ["{{ben_b_dien_thoai}}", "Điện thoại bên B"],
    ["{{ben_b_email}}", "Email bên B"],
    ["{{ben_b_dai_dien}}", "Đại diện bên B"],
    ["{{ben_b_chuc_vu}}", "Chức vụ bên B"],
    ["{{cong_viec}}", "Dòng công việc + ngày nghiệm thu"],
    ["{{nhan_dong_1}}…{{nhan_dong_6}}", "Nhãn dòng số tiền"],
    ["{{gia_dong_1}}…{{gia_dong_6}}", "Số tiền từng dòng"],
    ["{{bang_chu_con_lai}}", "Số còn lại bằng chữ"],
    ["{{hoa_don}}", "Dòng hóa đơn GTGT (trống với KH lẻ)"],
    ["{{bao_hanh}}", "Điều 2.3 bảo hành"],
    ["{{ky_ben_a}}", "Người ký bên A"],
    ["{{ky_ben_b}}", "Người ký bên B"],
  ];
  sheetBien.getCell(1, 1).value = "Biến";
  sheetBien.getCell(1, 2).value = "Mô tả";
  danhSach.forEach(([k, moTa], i) => {
    sheetBien.getCell(i + 2, 1).value = k;
    sheetBien.getCell(i + 2, 2).value = moTa;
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
