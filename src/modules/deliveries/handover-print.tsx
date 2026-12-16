"use client";

import { Printer, X } from "lucide-react";
import Link from "next/link";
import { buttonGhost, buttonPrimary } from "@/shared/components/controls";
import type { BanGiaoFormData } from "@/modules/deliveries/handover-export";

/** Trang in / lưu PDF biên bản bàn giao vật tư. */
export function HandoverPrint({
  data,
  backHref,
}: {
  data: BanGiaoFormData;
  backHref: string;
}) {
  return (
    <main className="mx-auto min-h-screen max-w-[210mm] bg-[#f5f2ea] px-3 py-6 pb-28 print:min-h-0 print:max-w-none print:bg-white print:px-0 print:py-0 print:pb-0">
      <style>{`
        @media print {
          @page { size: A4; margin: 12mm 10mm; }
          .no-print, nextjs-portal, [data-nextjs-dialog-overlay], [data-nextjs-toast] { display: none !important; }
          body { background: white !important; }
          .phieu {
            box-shadow: none !important;
            border: none !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
        }
      `}</style>

      {/* Thanh thao tác cố định khi cuộn — ẩn khi in. */}
      <div className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[210mm] flex-wrap items-center justify-center gap-2 px-4 py-3">
          <Link href={backHref} className={buttonGhost}>
            <X className="size-4" aria-hidden /> Đóng
          </Link>
          <button type="button" className={buttonPrimary} onClick={() => window.print()}>
            <Printer className="size-4" aria-hidden /> In / Lưu PDF
          </button>
        </div>
      </div>

      <article className="phieu rounded-sm border border-[#d6d3d1] bg-white px-7 py-6 text-[12.5px] leading-relaxed text-[#1c1917] shadow-sm">
        <header className="text-center">
          <p className="text-[12px] font-bold uppercase tracking-wide">{data.ben_giao_ten}</p>
          <h1 className="mt-3 text-[16px] font-bold uppercase tracking-wide">
            Phiếu xuất kho kiêm biên bản bàn giao vật tư
          </h1>
          <p className="mt-1 text-[12px] italic">({data.loai_vat_tu})</p>
          <div className="mt-2 flex flex-wrap justify-between gap-2 text-[12px]">
            <span>Số PXK: {data.so_pxk}</span>
            <span>{data.ngay_lap}</span>
          </div>
        </header>

        <section className="mt-5">
          <p className="font-bold">I. THÔNG TIN CÁC BÊN</p>
          <p className="mt-2">
            <span className="font-semibold">1. BÊN GIAO / BÊN XUẤT KHO:</span> {data.ben_giao_ten}
          </p>
          <p>Địa chỉ: {data.ben_giao_dia_chi}</p>
          <p>
            Đại diện: {data.ben_giao_dai_dien}
            <span className="ml-6">Chức vụ: {data.ben_giao_chuc_vu}</span>
          </p>
          <p>Điện thoại: {data.ben_giao_dien_thoai}</p>

          <p className="mt-3">
            <span className="font-semibold">2. BÊN NHẬN:</span> {data.ben_nhan_ten}
          </p>
          <p>Địa chỉ: {data.ben_nhan_dia_chi}</p>
          <p>
            Đại diện: {data.ben_nhan_dai_dien}
            <span className="ml-6">Chức vụ: {data.ben_nhan_chuc_vu}</span>
          </p>
          <p>Điện thoại: {data.ben_nhan_dien_thoai}</p>
        </section>

        <section className="mt-4">
          <p className="font-bold">II. CĂN CỨ VÀ NỘI DUNG BÀN GIAO</p>
          <p className="mt-2">Căn cứ: {data.can_cu}</p>
          <p>Công trình: {data.cong_trinh}</p>
          <p>Gói thầu: {data.goi_thau}</p>
          <p className="mt-2 text-justify">{data.noi_dung_ban_giao}</p>

          <table className="mt-3 w-full border-collapse text-[11.5px]">
            <thead>
              <tr className="bg-[#f5f5f4]">
                {["STT", "Mã hàng", "Tên / quy cách", "Màu", "SL", "Dài (m)", "KL (kg)", "Ghi chú"].map((h) => (
                  <th key={h} className="border border-[#a8a29e] px-1.5 py-1.5 text-left font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.hang.length === 0 ? (
                <tr>
                  <td colSpan={8} className="border border-[#a8a29e] px-2 py-3 text-center text-muted">
                    Không có dòng vật tư — xem nội dung phiếu.
                  </td>
                </tr>
              ) : (
                data.hang.map((dong) => (
                  <tr key={dong.stt}>
                    <td className="border border-[#a8a29e] px-1.5 py-1 text-center tabular-nums">{dong.stt}</td>
                    <td className="border border-[#a8a29e] px-1.5 py-1 tabular-nums">{dong.ma_hang}</td>
                    <td className="border border-[#a8a29e] px-1.5 py-1">{dong.ten_vat_tu}</td>
                    <td className="border border-[#a8a29e] px-1.5 py-1 text-center">{dong.mau || "—"}</td>
                    <td className="border border-[#a8a29e] px-1.5 py-1 text-right tabular-nums">{dong.so_luong}</td>
                    <td className="border border-[#a8a29e] px-1.5 py-1 text-right tabular-nums">{dong.do_dai || "—"}</td>
                    <td className="border border-[#a8a29e] px-1.5 py-1 text-right tabular-nums">{dong.khoi_luong || "—"}</td>
                    <td className="border border-[#a8a29e] px-1.5 py-1">{dong.ghi_chu}</td>
                  </tr>
                ))
              )}
              <tr>
                <td colSpan={4} className="border border-[#a8a29e] px-1.5 py-1.5 font-semibold">
                  TỔNG CỘNG (số dòng)
                </td>
                <td className="border border-[#a8a29e] px-1.5 py-1.5 text-right font-semibold tabular-nums">
                  {data.hang.length}
                </td>
                <td colSpan={3} className="border border-[#a8a29e]" />
              </tr>
            </tbody>
          </table>
        </section>

        <section className="mt-4">
          <p className="font-bold">III. XÁC NHẬN BÀN GIAO</p>
          <p className="mt-2 text-justify">
            Hai bên đã cùng kiểm tra chủng loại, quy cách và số lượng vật tư tại thời điểm bàn giao. Các sai lệch (nếu
            có) được ghi nhận tại đây:
          </p>
          <p className="mt-2 min-h-[2.5rem] border border-dashed border-[#a8a29e] px-2 py-2">{data.sai_lech}</p>
          <p className="mt-3">
            Biên bản được lập thành {data.so_ban} bản có giá trị như nhau, mỗi bên giữ {data.so_ban_moi_ben} bản.
          </p>
        </section>

        <div className="mt-8 grid grid-cols-2 gap-6 text-center">
          <div>
            <p className="font-bold uppercase">Đại diện bên giao / xuất kho</p>
            <p className="mt-1 text-[11px] italic">(Ký, ghi rõ họ tên)</p>
            <p className="mt-12 font-medium">{data.nguoi_ky_giao}</p>
          </div>
          <div>
            <p className="font-bold uppercase">Đại diện bên nhận / nhận bàn giao</p>
            <p className="mt-1 text-[11px] italic">(Ký, ghi rõ họ tên)</p>
            <p className="mt-12 font-medium">{data.nguoi_ky_nhan}</p>
          </div>
        </div>
      </article>
    </main>
  );
}
