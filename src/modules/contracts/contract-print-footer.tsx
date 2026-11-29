"use client";

import Link from "next/link";
import { ArrowLeft, Download } from "lucide-react";

/** Chân trang trang in hợp đồng: quay lại + tải PDF. */
export function ContractPrintFooter({ backHref }: { backHref: string }) {
  return (
    <div className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 px-4 py-3 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] backdrop-blur">
      <div className="mx-auto flex max-w-[210mm] flex-wrap items-center justify-between gap-3">
        <Link
          href={backHref}
          className="inline-flex h-10 items-center gap-2 rounded-[12px] border border-line bg-white px-4 text-sm font-semibold text-ink"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Quay lại
        </Link>
        <button
          type="button"
          className="inline-flex h-10 items-center gap-2 rounded-[12px] bg-primary px-4 text-sm font-semibold text-white"
          onClick={() => window.print()}
        >
          <Download className="size-4" aria-hidden />
          Tải PDF
        </button>
      </div>
    </div>
  );
}
