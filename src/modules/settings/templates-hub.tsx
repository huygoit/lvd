"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Download, FileSpreadsheet, Settings2, Upload } from "lucide-react";
import { callApi } from "@/shared/client/api";
import { listPanelClass } from "@/shared/components/action-badge";
import { routes } from "@/shared/config/routes";
import { cn } from "@/shared/lib/cn";
import type { FixedTemplateKind } from "@/modules/settings/fixed-templates";

type FixedStatus = {
  kind: FixedTemplateKind;
  ten: string;
  nhom: string;
  moTa: string;
  source: "uploaded" | "seed" | "missing";
  trangThai: string;
  updatedAt: string;
  size: number;
};

type MucQuanLy = {
  id: string;
  ten: string;
  nhom: string;
  moTa: string;
  quanLyHref: string;
  trangThai: string;
};

const mucQuanLy: MucQuanLy[] = [
  {
    id: "bao-gia",
    ten: "Mẫu báo giá",
    nhom: "Kinh doanh",
    moTa: "Nạp / đổi file Excel, chọn mẫu đang dùng, khai báo biến đơn và bảng dong[].",
    quanLyHref: routes.quoteTemplate,
    trangThai: "Có trang nạp & chỉnh sửa",
  },
  {
    id: "hop-dong",
    ten: "Mẫu hợp đồng",
    nhom: "Kinh doanh",
    moTa: "Nạp Excel có {{bien}}, quét biến, đổi file, chọn kiểu nhập Số / Chuỗi / Đoạn văn.",
    quanLyHref: routes.contractTemplate,
    trangThai: "Có trang nạp & chỉnh sửa",
  },
];

type Props = { fixed: FixedStatus[] };

/** Danh sách biểu mẫu + nạp file (mẫu cố định) / mở trang quản lý (báo giá, HĐ). */
export function TemplatesHub({ fixed: initialFixed }: Props) {
  const [fixed, setFixed] = useState(initialFixed);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const fileRefs = useRef<Record<string, HTMLInputElement | null>>({});

  async function nap(kind: FixedTemplateKind) {
    const input = fileRefs.current[kind];
    const file = input?.files?.[0];
    if (!file) {
      setError("Chọn file .xlsx trước khi nạp.");
      return;
    }
    setBusy(kind);
    setError("");
    setOk("");
    try {
      const body = new FormData();
      body.set("file", file);
      const status = await callApi<FixedStatus>(`/api/cai-dat/bieu-mau/${kind}`, { method: "POST", body });
      setFixed((rows) => rows.map((row) => (row.kind === kind ? status : row)));
      setOk(`Đã nạp mẫu «${status.ten}». Xuất chứng từ sẽ dùng bản này.`);
      if (input) input.value = "";
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không nạp được mẫu.");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-3">
      {error ? (
        <p className="rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
      {ok ? (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800" role="status">
          {ok}
        </p>
      ) : null}

      <div className={listPanelClass}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-line bg-soft/80 text-muted">
                <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Biểu mẫu</th>
                <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Nhóm</th>
                <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Mô tả</th>
                <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Trạng thái</th>
                <th className="h-11 px-3 text-right text-xs font-semibold uppercase tracking-wide">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {mucQuanLy.map((muc) => (
                <tr key={muc.id} className="border-b border-line bg-white hover:bg-soft/60">
                  <td className="px-3 py-3 align-middle">
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 grid size-8 place-items-center rounded-lg bg-primary/10 text-primary">
                        <FileSpreadsheet className="size-4" aria-hidden />
                      </span>
                      <span className="font-medium text-ink">{muc.ten}</span>
                    </div>
                  </td>
                  <td className="px-3 py-3 align-middle text-muted">{muc.nhom}</td>
                  <td className="max-w-md px-3 py-3 align-middle text-muted">{muc.moTa}</td>
                  <td className="px-3 py-3 align-middle">
                    <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                      {muc.trangThai}
                    </span>
                  </td>
                  <td className="px-3 py-3 align-middle text-right">
                    <Link
                      href={muc.quanLyHref}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 py-1.5",
                        "text-xs font-semibold text-ink hover:border-primary hover:text-primary",
                      )}
                    >
                      <Settings2 className="size-3.5" aria-hidden />
                      Nạp / sửa mẫu
                    </Link>
                  </td>
                </tr>
              ))}

              {fixed.map((muc) => (
                <tr key={muc.kind} className="border-b border-line bg-white last:border-0 hover:bg-soft/60">
                  <td className="px-3 py-3 align-middle">
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 grid size-8 place-items-center rounded-lg bg-primary/10 text-primary">
                        <FileSpreadsheet className="size-4" aria-hidden />
                      </span>
                      <div>
                        <span className="font-medium text-ink">{muc.ten}</span>
                        <p className="mt-0.5 text-xs text-muted">
                          {muc.source === "uploaded"
                            ? "Đang dùng bản bạn đã nạp"
                            : muc.source === "seed"
                              ? "Đang dùng mẫu mặc định hệ thống"
                              : "Chưa có file"}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 align-middle text-muted">{muc.nhom}</td>
                  <td className="max-w-md px-3 py-3 align-middle text-muted">{muc.moTa}</td>
                  <td className="px-3 py-3 align-middle">
                    <span
                      className={cn(
                        "inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium",
                        muc.source === "uploaded"
                          ? "bg-emerald-50 text-emerald-800"
                          : muc.source === "missing"
                            ? "bg-danger/10 text-danger"
                            : "bg-soft text-muted",
                      )}
                    >
                      {muc.trangThai}
                    </span>
                  </td>
                  <td className="px-3 py-3 align-middle text-right">
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      <a
                        href={`/api/cai-dat/bieu-mau/${muc.kind}`}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 py-1.5",
                          "text-xs font-semibold text-ink hover:border-primary hover:text-primary",
                        )}
                      >
                        <Download className="size-3.5" aria-hidden />
                        Tải về
                      </a>
                      <input
                        ref={(node) => {
                          fileRefs.current[muc.kind] = node;
                        }}
                        type="file"
                        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                        className="hidden"
                        onChange={() => void nap(muc.kind)}
                      />
                      <button
                        type="button"
                        disabled={busy === muc.kind}
                        onClick={() => fileRefs.current[muc.kind]?.click()}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 py-1.5",
                          "text-xs font-semibold text-ink hover:border-primary hover:text-primary disabled:opacity-50",
                        )}
                      >
                        <Upload className="size-3.5" aria-hidden />
                        {busy === muc.kind ? "Đang nạp…" : "Nạp / đổi file"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
