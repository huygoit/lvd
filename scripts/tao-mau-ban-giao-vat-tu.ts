/**
 * Tạo file mẫu Excel «Biên bản bàn giao vật tư» (đọc được bằng ExcelJS).
 * Biến theo danh mục trong Mau_ban_giao_co_bien.xlsx của người dùng.
 */
import ExcelJS from "exceljs";
import path from "path";

async function main() {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Lien Viet Door";
  const ws = wb.addWorksheet("Mau bien", {
    properties: { defaultRowHeight: 18 },
    views: [{ showGridLines: false }],
  });

  ws.getColumn(1).width = 56;
  ws.getColumn(2).width = 14;
  ws.getColumn(3).width = 36;
  ws.getColumn(4).width = 10;
  ws.getColumn(5).width = 28;
  ws.getColumn(6).width = 14;
  ws.getColumn(7).width = 16;
  ws.getColumn(8).width = 18;

  const set = (row: number, col: number, value: string, style?: Partial<ExcelJS.Style>) => {
    const cell = ws.getCell(row, col);
    cell.value = value;
    if (style) Object.assign(cell, { style: { ...cell.style, ...style } });
  };

  const dam = { font: { bold: true, name: "Times New Roman", size: 12 } } as const;
  const thuong = { font: { name: "Times New Roman", size: 11 } } as const;
  const tieuDe = {
    font: { bold: true, name: "Times New Roman", size: 14 },
    alignment: { horizontal: "center" as const },
  };

  set(1, 1, "{{ben_giao_ten}}", { ...dam, alignment: { horizontal: "center" } });
  ws.mergeCells(1, 1, 1, 8);
  set(2, 1, "PHIẾU XUẤT KHO KIÊM BIÊN BẢN BÀN GIAO VẬT TƯ", tieuDe);
  ws.mergeCells(2, 1, 2, 8);
  set(3, 1, "({{loai_vat_tu}})", { ...thuong, alignment: { horizontal: "center" }, font: { ...thuong.font, italic: true } });
  ws.mergeCells(3, 1, 3, 8);
  set(4, 1, "Số PXK: {{so_pxk}}", thuong);
  set(4, 5, "{{ngay_lap}}", { ...thuong, alignment: { horizontal: "right" } });
  ws.mergeCells(4, 5, 4, 8);

  set(5, 1, "I. THÔNG TIN CÁC BÊN", dam);
  ws.mergeCells(5, 1, 5, 8);
  set(6, 1, "1. BÊN GIAO / BÊN XUẤT KHO: {{ben_giao_ten}}", thuong);
  ws.mergeCells(6, 1, 6, 8);
  set(7, 1, "Địa chỉ: {{ben_giao_dia_chi}}", thuong);
  ws.mergeCells(7, 1, 7, 8);
  set(8, 1, "Đại diện: {{ben_giao_dai_dien}}", thuong);
  set(8, 5, "Chức vụ: {{ben_giao_chuc_vu}}", thuong);
  set(9, 1, "Điện thoại: {{ben_giao_dien_thoai}}", thuong);
  ws.mergeCells(9, 1, 9, 8);

  set(10, 1, "2. BÊN NHẬN: {{ben_nhan_ten}}", thuong);
  ws.mergeCells(10, 1, 10, 8);
  set(11, 1, "Địa chỉ: {{ben_nhan_dia_chi}}", thuong);
  ws.mergeCells(11, 1, 11, 8);
  set(12, 1, "Đại diện: {{ben_nhan_dai_dien}}", thuong);
  set(12, 5, "Chức vụ: {{ben_nhan_chuc_vu}}", thuong);
  set(13, 1, "Điện thoại: {{ben_nhan_dien_thoai}}", thuong);
  ws.mergeCells(13, 1, 13, 8);

  set(14, 1, "II. CĂN CỨ VÀ NỘI DUNG BÀN GIAO", dam);
  ws.mergeCells(14, 1, 14, 8);
  set(15, 1, "Căn cứ: {{can_cu}}", thuong);
  ws.mergeCells(15, 1, 15, 8);
  set(16, 1, "Công trình: {{cong_trinh}}", thuong);
  ws.mergeCells(16, 1, 16, 8);
  set(17, 1, "Gói thầu: {{goi_thau}}", thuong);
  ws.mergeCells(17, 1, 17, 8);
  set(18, 1, "{{noi_dung_ban_giao}}", thuong);
  ws.mergeCells(18, 1, 18, 8);

  // Dòng neo bảng — service sẽ thay bằng header + dòng vật tư.
  set(19, 1, "{{bang_vat_tu}}", thuong);

  set(20, 1, "III. XÁC NHẬN BÀN GIAO", dam);
  ws.mergeCells(20, 1, 20, 8);
  set(
    21,
    1,
    "Hai bên đã cùng kiểm tra chủng loại, quy cách và số lượng vật tư tại thời điểm bàn giao. Các sai lệch (nếu có) được ghi nhận tại đây:",
    thuong,
  );
  ws.mergeCells(21, 1, 21, 8);
  set(22, 1, "{{sai_lech}}", thuong);
  ws.mergeCells(22, 1, 22, 8);
  set(23, 1, "Biên bản được lập thành {{so_ban}} bản có giá trị như nhau, mỗi bên giữ {{so_ban_moi_ben}} bản.", thuong);
  ws.mergeCells(23, 1, 23, 8);

  set(25, 1, "ĐẠI DIỆN BÊN GIAO / XUẤT KHO", { ...dam, alignment: { horizontal: "center" } });
  ws.mergeCells(25, 1, 25, 3);
  set(25, 5, "ĐẠI DIỆN BÊN NHẬN / NHẬN BÀN GIAO", { ...dam, alignment: { horizontal: "center" } });
  ws.mergeCells(25, 5, 25, 8);
  set(26, 1, "(Ký, ghi rõ họ tên)", { ...thuong, alignment: { horizontal: "center" }, font: { ...thuong.font, italic: true } });
  ws.mergeCells(26, 1, 26, 3);
  set(26, 5, "(Ký, ghi rõ họ tên)", { ...thuong, alignment: { horizontal: "center" }, font: { ...thuong.font, italic: true } });
  ws.mergeCells(26, 5, 26, 8);
  set(28, 1, "{{nguoi_ky_giao}}", { ...thuong, alignment: { horizontal: "center" } });
  ws.mergeCells(28, 1, 28, 3);
  set(28, 5, "{{nguoi_ky_nhan}}", { ...thuong, alignment: { horizontal: "center" } });
  ws.mergeCells(28, 5, 28, 8);

  const dm = wb.addWorksheet("Danh muc bien");
  dm.getColumn(1).width = 28;
  dm.getColumn(2).width = 40;
  dm.addRow(["Biến trên mẫu", "Ý nghĩa"]);
  const bien = [
    ["{{ben_giao_ten}}", "Tên đơn vị xuất kho"],
    ["{{loai_vat_tu}}", "Loại vật tư"],
    ["{{so_pxk}}", "Số phiếu xuất kho"],
    ["{{ngay_lap}}", "Ngày lập (Ngày … tháng … năm …)"],
    ["{{ben_giao_dia_chi}}", "Địa chỉ bên giao"],
    ["{{ben_giao_dai_dien}}", "Đại diện bên giao"],
    ["{{ben_giao_chuc_vu}}", "Chức vụ bên giao"],
    ["{{ben_giao_dien_thoai}}", "Điện thoại bên giao"],
    ["{{ben_nhan_ten}}", "Tên bên nhận"],
    ["{{ben_nhan_dia_chi}}", "Địa chỉ bên nhận"],
    ["{{ben_nhan_dai_dien}}", "Đại diện bên nhận"],
    ["{{ben_nhan_chuc_vu}}", "Chức vụ bên nhận"],
    ["{{ben_nhan_dien_thoai}}", "Điện thoại bên nhận"],
    ["{{can_cu}}", "Hợp đồng hoặc căn cứ khác"],
    ["{{cong_trinh}}", "Tên và địa điểm công trình"],
    ["{{goi_thau}}", "Tên gói thầu"],
    ["{{noi_dung_ban_giao}}", "Nội dung trước bảng vật tư"],
    ["{{bang_vat_tu}}", "Neo bảng vật tư (STT…Ghi chú)"],
    ["{{sai_lech}}", "Sai lệch khi bàn giao"],
    ["{{so_ban}}", "Tổng số bản"],
    ["{{so_ban_moi_ben}}", "Số bản mỗi bên giữ"],
    ["{{nguoi_ky_giao}}", "Người ký bên giao"],
    ["{{nguoi_ky_nhan}}", "Người ký bên nhận"],
  ];
  for (const row of bien) dm.addRow(row);

  const out = path.join(process.cwd(), "templates", "giao-hang", "mau-ban-giao-vat-tu.xlsx");
  await wb.xlsx.writeFile(out);
  console.log("OK", out);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
