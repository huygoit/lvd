"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Download, Trash2, Upload } from "lucide-react";
import { callApi } from "@/shared/client/api";
import { buttonGhost, buttonPrimary } from "@/shared/components/controls";
import { nhanLoai } from "@/modules/projects/document-check";

/** Tab mẫu khách: một chỗ tải file, file khách là gốc của hợp đồng. */
export function CustomerTemplatePanel({
  contractId,
  canEdit,
  fileName,
  kind,
}: {
  contractId: string;
  canEdit: boolean;
  fileName: string;
  kind: string;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function taiLen(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.set("tep", file);
      await callApi(`/api/hop-dong/${contractId}/mau-khach`, { method: "POST", body: form });
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không tải được mẫu khách.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function xoa() {
    if (!window.confirm("Xóa mẫu khách? Hợp đồng sẽ dùng lại mẫu Liên Việt Door.")) return;
    setBusy(true);
    setError("");
    try {
      await callApi(`/api/hop-dong/${contractId}/mau-khach`, { method: "DELETE" });
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không xóa được mẫu khách.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-[calc(100vh-12rem)] flex-col">
      <div className="flex-1 bg-[#f3f1eb] px-3 py-5 sm:px-6">
        <section className="mx-auto max-w-[210mm] rounded-sm border border-[#d6d0c4] bg-white px-5 py-5 sm:px-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-ink">Mẫu hợp đồng khách hàng</h2>
              <p className="mt-1 text-sm text-muted">Một file PDF, Word hoặc Excel. File này là bản hợp đồng gốc.</p>
            </div>
            {canEdit ? (
              <button type="button" className={buttonPrimary} disabled={busy} onClick={() => inputRef.current?.click()}>
                <Upload className="size-4" aria-hidden />
                {busy ? "Đang tải…" : fileName ? "Thay file" : "Tải file"}
              </button>
            ) : null}
          </div>

          <input
            ref={inputRef}
            type="file"
            accept=".pdf,.doc,.docx,.xls,.xlsx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="sr-only"
            disabled={busy}
            onChange={(event) => void taiLen(event.target.files?.[0])}
          />

          {fileName ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-soft px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-ink">{fileName}</p>
                <p className="text-xs text-muted">{nhanLoai(kind)}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <a className={buttonGhost} href={`/api/hop-dong/${contractId}/mau-khach`}>
                  <Download className="size-4" aria-hidden />
                  Tải mẫu
                </a>
                {canEdit ? (
                  <button type="button" className={buttonGhost} disabled={busy} onClick={() => void xoa()}>
                    <Trash2 className="size-4" aria-hidden />
                    Xóa mẫu
                  </button>
                ) : null}
              </div>
            </div>
          ) : (
            <p className="mt-4 rounded-md border border-dashed border-line px-4 py-6 text-center text-sm text-muted">
              Chưa có file. Hợp đồng đang dùng mẫu Liên Việt Door.
            </p>
          )}
          {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
        </section>
      </div>

      <footer className="sticky bottom-0 z-30 border-t border-line bg-white/95 px-4 py-3 shadow-[0_-8px_24px_rgba(15,23,42,0.06)] backdrop-blur supports-[backdrop-filter]:bg-white/90 sm:px-6">
        <div className="mx-auto flex max-w-[210mm] flex-wrap items-center gap-3">
          <Link href="/hop-dong" className={buttonGhost}>
            <ArrowLeft className="size-4" aria-hidden />
            Danh sách hợp đồng
          </Link>
        </div>
      </footer>
    </div>
  );
}
