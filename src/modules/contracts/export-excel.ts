import * as XLSX from "xlsx";
import { vanBanHopDong, type ContractContent } from "@/modules/contracts/document";

/** Tạo file .xlsx hợp đồng: sheet văn bản + sheet biến. */
export function buildContractExcel(content: ContractContent, meta: { code: string; name: string }) {
  const wb = XLSX.utils.book_new();
  const vanBan = vanBanHopDong(content).map((dong) => [dong]);
  const wsVanBan = XLSX.utils.aoa_to_sheet([["Nội dung hợp đồng"], ...vanBan]);
  wsVanBan["!cols"] = [{ wch: 110 }];
  XLSX.utils.book_append_sheet(wb, wsVanBan, "HopDong");

  const bien: [string, string][] = [
    ["so_hd", content.so_hd],
    ["noi_dung_hd", content.noi_dung_hd],
    ["ngay_ky", content.ngay_ky],
    ["thang_ky", content.thang_ky],
    ["nam_ky", content.nam_ky],
    ["noi_ky", content.noi_ky],
    ["ten_ben_a", content.ten_ben_a],
    ["dia_chi_a", content.dia_chi_a],
    ["nhan_dinh_danh_a", content.nhan_dinh_danh_a],
    ["so_dinh_danh_a", content.so_dinh_danh_a],
    ["dien_thoai_a", content.dien_thoai_a],
    ["dai_dien_a", content.dai_dien_a],
    ["chuc_vu_a", content.chuc_vu_a],
    ["tai_khoan_a", content.tai_khoan_a],
    ["ten_ben_b", content.ten_ben_b],
    ["dia_chi_b", content.dia_chi_b],
    ["mst_b", content.mst_b],
    ["dien_thoai_b", content.dien_thoai_b],
    ["email_b", content.email_b],
    ["dai_dien_b", content.dai_dien_b],
    ["chuc_vu_b", content.chuc_vu_b],
    ["tai_khoan_b", content.tai_khoan_b],
    ["linh_vuc_b", content.linh_vuc_b],
    ["dia_diem_thi_cong", content.dia_diem_thi_cong],
    ["dong_gia_tri_1", content.dong_gia_tri_1],
    ["dong_gia_tri_2", content.dong_gia_tri_2],
    ["dong_gia_tri_3", content.dong_gia_tri_3],
    ["gia_tri_sau_thue", String(content.gia_tri_sau_thue)],
    ["thoi_gian_thuc_hien", content.thoi_gian_thuc_hien],
    ["ngay_khao_sat", content.ngay_khao_sat],
    ["thong_so_ky_thuat", content.thong_so_ky_thuat],
    ["hinh_thuc_thanh_toan", content.hinh_thuc_thanh_toan],
    ["ho_so_thanh_toan", content.ho_so_thanh_toan],
    ["ngay_cham_tt", content.ngay_cham_tt],
    ["muc_phat_tt", content.muc_phat_tt],
    ["tran_phat_tt", content.tran_phat_tt],
    ["ngay_phan_hoi_nt", content.ngay_phan_hoi_nt],
    ["muc_phat_tien_do", content.muc_phat_tien_do],
    ["tran_phat_tien_do", content.tran_phat_tien_do],
    ["thang_bao_hanh", content.thang_bao_hanh],
    ["gio_xac_nhan_bh", content.gio_xac_nhan_bh],
    ["ngay_khac_phuc_bh", content.ngay_khac_phuc_bh],
    ["ngay_thuong_luong", content.ngay_thuong_luong],
    ["co_quan_giai_quyet", content.co_quan_giai_quyet],
    ["gio_thong_bao_bkk", content.gio_thong_bao_bkk],
    ["ngay_ho_so_bkk", content.ngay_ho_so_bkk],
    ["tong_so_ban", content.tong_so_ban],
    ["so_ban_moi_ben", content.so_ban_moi_ben],
    ["nguoi_ky_a", content.nguoi_ky_a],
    ["nguoi_ky_b", content.nguoi_ky_b],
    ["ma_hop_dong", meta.code],
    ["ten_hop_dong", meta.name],
  ];
  const wsBien = XLSX.utils.aoa_to_sheet([["Bien", "GiaTri"], ...bien]);
  wsBien["!cols"] = [{ wch: 28 }, { wch: 80 }];
  XLSX.utils.book_append_sheet(wb, wsBien, "Bien");

  const payment = [
    ["STT", "NoiDung", "TyLe_%"],
    ...content.paymentTerms.map((row, index) => [index + 1, row.content, row.value]),
  ];
  const wsTt = XLSX.utils.aoa_to_sheet(payment);
  wsTt["!cols"] = [{ wch: 6 }, { wch: 70 }, { wch: 10 }];
  XLSX.utils.book_append_sheet(wb, wsTt, "ThanhToan");

  const bytes = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  const safe = (meta.code || "hop-dong").replace(/[^\w.-]+/g, "_");
  return {
    bytes,
    fileName: `${safe}.xlsx`,
  };
}
