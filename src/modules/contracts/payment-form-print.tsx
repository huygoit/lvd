"use client";

import { Printer, X } from "lucide-react";
import Link from "next/link";
import { buttonGhost, buttonPrimary } from "@/shared/components/controls";
import type { PaymentFormData } from "@/modules/contracts/payment-form-export";

/** Trang in PDF đề nghị tạm ứng / thanh toán (Save as PDF từ trình duyệt). */
export function PaymentFormPrint({ data, backHref }: { data: PaymentFormData; backHref: string }) {
  return (
    <main className="mx-auto min-h-screen max-w-[210mm] bg-[#f5f2ea] px-3 py-6 pb-28 print:min-h-0 print:max-w-none print:bg-white print:px-0 print:py-0 print:pb-0">
      <style>{`
        @media print {
          @page { size: A4; margin: 14mm 12mm; }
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

      <div className="no-print mb-4 flex flex-wrap items-center justify-center gap-2">
        <Link href={backHref} className={buttonGhost}>
          <X className="size-4" aria-hidden /> Đóng
        </Link>
        <button type="button" className={buttonPrimary} onClick={() => window.print()}>
          <Printer className="size-4" aria-hidden /> In / Lưu PDF
        </button>
      </div>

      <article className="phieu rounded-sm border border-[#d6d3d1] bg-white px-8 py-7 text-[13px] leading-relaxed text-[#1c1917] shadow-sm">
        <header className="grid grid-cols-2 gap-4 text-center">
          <div>
            <p className="text-[12px] font-bold uppercase tracking-wide">{data.tenBenB}</p>
            <p className="mt-2 text-[12px]">Số: {data.soPhieu}</p>
          </div>
          <div>
            <p className="text-[12px] font-bold uppercase">Cộng hòa xã hội chủ nghĩa Việt Nam</p>
            <p className="mt-1 text-[12px] font-semibold italic">Độc lập – Tự do – Hạnh phúc</p>
            <p className="mx-auto mt-1 w-28 border-b border-[#1c1917]" />
            <p className="mt-2 text-[12px]">{data.ngayDong}</p>
          </div>
        </header>

        <h1 className="mt-6 text-center text-[18px] font-bold uppercase tracking-wide">{data.tieuDe}</h1>
        <p className="mt-1 text-center text-[13px] italic">{data.vv}</p>

        <p className="mt-5 font-semibold">{data.kinhGui}</p>
        <p className="mt-3 text-justify">{data.canCu}</p>
        <p className="mt-3 text-justify">{data.moDau}</p>

        <table className="mt-4 w-full border-collapse text-[13px]">
          <tbody>
            <tr className="border border-[#a8a29e]">
              <td className="border border-[#a8a29e] px-3 py-2">{data.nhanGiaTri}</td>
              <td className="border border-[#a8a29e] px-3 py-2 text-right font-semibold tabular-nums">
                {data.giaTriSauThueHien}
              </td>
            </tr>
            <tr className="border border-[#a8a29e]">
              <td className="border border-[#a8a29e] px-3 py-2">{data.nhanSoTien}</td>
              <td className="border border-[#a8a29e] px-3 py-2 text-right font-semibold tabular-nums">
                {data.soTienHien}
              </td>
            </tr>
          </tbody>
        </table>

        <p className="mt-3 italic">{data.bangChu}</p>
        <p className="mt-2">{data.thoiHan}</p>
        <p className="mt-2">{data.chuyenKhoan}</p>
        <p className="mt-3">{data.ket}</p>

        <div className="mt-8 grid grid-cols-2 gap-4">
          <div />
          <div className="text-center">
            <p className="font-bold">{data.daiDienBenB}</p>
            <p className="mt-1 text-[12px] italic">{data.kyTen}</p>
            <p className="mt-16 font-semibold">{data.chuKy}</p>
          </div>
        </div>

        <p className="mt-10 text-[12px] text-[#57534e]">{data.noiNhan}</p>
      </article>
    </main>
  );
}
