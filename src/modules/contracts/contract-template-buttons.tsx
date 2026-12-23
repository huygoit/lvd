"use client";

import { useState } from "react";
import { Download, FileDown, FileSpreadsheet } from "lucide-react";

const nutClass =
  "inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline disabled:opacity-60";

async function taiFile(url: string, fallback: string) {
  const res = await fetch(url, { credentials: "same-origin" });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { message?: string } | null;
    throw new Error(body?.message || "Không tải được biểu mẫu.");
  }
  const blob = await res.blob();
  const cd = res.headers.get("Content-Disposition") || "";
  const utf = /filename\*=UTF-8''([^;]+)/i.exec(cd);
  const ascii = /filename="([^"]+)"/i.exec(cd);
  const ten = utf?.[1] ? decodeURIComponent(utf[1]) : ascii?.[1] || fallback;
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = ten;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(href);
}

/** Nút tải biểu mẫu trên danh sách. Có mẫu khách thì tải đúng file khách. */
export function ContractTemplateButtons({
  contractId,
  customerFileName,
}: {
  contractId: string;
  customerFileName?: string | null;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function tai(url: string, fallback: string) {
    setBusy(true);
    setError("");
    try {
      await taiFile(url, fallback);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không tải được biểu mẫu.");
    } finally {
      setBusy(false);
    }
  }

  if (customerFileName) {
    return (
      <div className="space-y-1">
        <button
          type="button"
          className={nutClass}
          disabled={busy}
          onClick={() => void tai(`/api/hop-dong/${contractId}/mau-khach`, customerFileName)}
        >
          <Download className="size-3.5" aria-hidden />
          {busy ? "Đang tải…" : "Biểu mẫu KH"}
        </button>
        {error ? <p className="max-w-[12rem] text-xs font-normal text-danger">{error}</p> : null}
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-3 whitespace-nowrap">
        <button
          type="button"
          className={nutClass}
          disabled={busy}
          onClick={() => void tai(`/api/hop-dong/${contractId}/xuat-excel`, "hop-dong.xlsx")}
        >
          <FileSpreadsheet className="size-3.5" aria-hidden />
          {busy ? "Đang tải…" : "Excel"}
        </button>
        <a
          href={`/in/hop-dong/${contractId}`}
          target="_blank"
          rel="noopener noreferrer"
          className={nutClass}
        >
          <FileDown className="size-3.5" aria-hidden />
          PDF
        </a>
      </div>
      {error ? <p className="max-w-[12rem] text-xs font-normal text-danger">{error}</p> : null}
    </div>
  );
}
