"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FileSignature } from "lucide-react";
import { callApi } from "@/shared/client/api";
import { buttonGhost, buttonPrimary, Field, inputClass } from "@/shared/components/controls";
import { NgayNhap } from "@/shared/components/ngay-nhap";

/** Popup tạo hợp đồng thi công từ báo giá đã duyệt — chỉ hỏi tên, lưu là có HĐ. */
export function CreateContractFromQuoteDialog({
  open,
  versionId,
  defaultName,
  quoteLabel,
  onClose,
}: {
  open: boolean;
  versionId: string;
  defaultName: string;
  quoteLabel: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(defaultName);
  const [signedOn, setSignedOn] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setName(defaultName);
    setSignedOn("");
    setError("");
    setBusy(false);
  }, [open, defaultName]);

  if (!open) return null;

  async function luu() {
    const ten = name.trim();
    if (!ten) {
      setError("Cần tên hợp đồng.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await callApi<{ id: string }>("/api/hop-dong", {
        method: "POST",
        body: JSON.stringify({
          quotationVersionId: versionId,
          kind: "thi_cong",
          name: ten,
          signedOn: signedOn.trim() || undefined,
        }),
      });
      // Lưu xong về danh sách HĐ, không mở chi tiết.
      router.push("/hop-dong");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không tạo được hợp đồng.");
      setBusy(false);
    }
  }

  return (
    <div className="no-print fixed inset-0 z-50 grid place-items-center bg-navy/50 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tao-hd-tu-bao-gia"
        className="w-full max-w-md space-y-4 rounded-[18px] bg-white p-5 shadow-[var(--shadow-card)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div>
          <h2 id="tao-hd-tu-bao-gia" className="text-lg font-semibold text-ink">
            Tạo hợp đồng
          </h2>
          <p className="mt-1 text-sm text-muted">{quoteLabel}. Số HĐ tự cấp. Khách, công trình và hạng mục lấy từ báo giá.</p>
        </div>
        <Field label="Tên hợp đồng">
          <input
            className={inputClass}
            value={name}
            autoFocus
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void luu();
              }
            }}
          />
        </Field>
        <Field label="Ngày ký (không bắt buộc)">
          <NgayNhap value={signedOn} className={inputClass} onChange={setSignedOn} />
        </Field>
        {error ? <p className="text-sm text-danger">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <button type="button" className={buttonGhost} disabled={busy} onClick={onClose}>
            Hủy
          </button>
          <button type="button" className={buttonPrimary} disabled={busy} onClick={() => void luu()}>
            <FileSignature className="size-4" aria-hidden />
            {busy ? "Đang lưu…" : "Lưu hợp đồng"}
          </button>
        </div>
      </div>
    </div>
  );
}
