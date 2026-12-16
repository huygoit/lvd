"use client";

import { useEffect, useRef, useState } from "react";
import { FileSpreadsheet, FileUp, Loader2, Plus, Printer, Trash2, Wallet } from "lucide-react";
import { callApi } from "@/shared/client/api";
import {
  tableCellInputClass,
  tableCellInputRightClass,
  tableCellPadClass,
  tableCellSelectClass,
  tableHeadClass,
  tableHeadRightClass,
} from "@/shared/components/controls";
import { Button } from "@/shared/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/shared/components/ui/sheet";
import {
  paymentFormTemplateLabel,
  paymentFormTemplates,
  paymentStatuses,
  paymentStatusLabel,
} from "@/modules/contracts/labels";
import { cn } from "@/shared/lib/cn";
import { digitsVnd, formatCount, formatVnd } from "@/shared/lib/money";

type PaymentFile = {
  id: string;
  fileName: string;
  size: number;
  kind: string;
  createdAt: string;
};

type PaymentRow = {
  id: string;
  name: string;
  percent: number | null;
  amount: number | null;
  formTemplate: string;
  status: string;
  note: string;
  sortOrder: number;
  files: PaymentFile[];
};

type Bundle = {
  contractId: string;
  code: string;
  name: string;
  giaTriSauThue: number;
  payments: PaymentRow[];
};

function gianCaoTextarea(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = "0";
  el.style.height = `${Math.max(36, el.scrollHeight)}px`;
}

function nhanTrangThai(status: string) {
  if (status === "da_thu") return "bg-emerald-50 text-emerald-800";
  if (status === "dang_xu_ly") return "bg-amber-50 text-amber-800";
  if (status === "huy") return "bg-rose-50 text-rose-800";
  return "";
}

export function ContractPaymentsButton({
  contractId,
  code,
  name,
  canEdit,
}: {
  contractId: string;
  code: string;
  name: string;
  canEdit: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
        onClick={() => setOpen(true)}
      >
        <Wallet className="size-3.5" aria-hidden />
        Đợt thanh toán
      </button>
      <ContractPaymentsSheet
        open={open}
        onOpenChange={setOpen}
        contractId={contractId}
        code={code}
        name={name}
        canEdit={canEdit}
      />
    </>
  );
}

export function ContractPaymentsPanel({
  contractId,
  canEdit,
  lap = false,
}: {
  contractId: string;
  canEdit: boolean;
  /** Nhúng trong trang: bảng cao theo nội dung, không khoá chiều cao như sheet. */
  lap?: boolean;
}) {
  const [rows, setRows] = useState<PaymentRow[]>([]);
  const [giaTriSauThue, setGiaTriSauThue] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const fileRefs = useRef<Record<string, HTMLInputElement | null>>({});

  async function taiDanhSach() {
    setLoading(true);
    setError("");
    try {
      const data = await callApi<Bundle>(`/api/hop-dong/${contractId}/thanh-toan`);
      setRows(data.payments);
      setGiaTriSauThue(data.giaTriSauThue);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không tải được đợt thanh toán.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const huy = new AbortController();
    callApi<Bundle>(`/api/hop-dong/${contractId}/thanh-toan`, { signal: huy.signal })
      .then((data) => {
        if (huy.signal.aborted) return;
        setRows(data.payments);
        setGiaTriSauThue(data.giaTriSauThue);
        setError("");
        setLoading(false);
      })
      .catch((caught: unknown) => {
        if (huy.signal.aborted) return;
        setError(caught instanceof Error ? caught.message : "Không tải được đợt thanh toán.");
        setLoading(false);
      });
    return () => huy.abort();
  }, [contractId]);

  async function themDot() {
    if (!canEdit) return;
    setBusyId("them");
    setError("");
    try {
      const created = await callApi<PaymentRow>(`/api/hop-dong/${contractId}/thanh-toan`, {
        method: "POST",
        body: JSON.stringify({
          name: "Đợt thanh toán mới",
          percent: null,
          amount: null,
          formTemplate: "thanh_toan",
          status: "chua_thu",
        }),
      });
      setRows((current) => [...current, created]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không thêm được đợt.");
    } finally {
      setBusyId("");
    }
  }

  async function luuDot(id: string, patch: Record<string, unknown>) {
    if (!canEdit) return;
    setBusyId(id);
    setError("");
    try {
      const updated = await callApi<PaymentRow>(`/api/hop-dong/${contractId}/thanh-toan/${id}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      setRows((current) => current.map((row) => (row.id === id ? updated : row)));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không lưu được đợt.");
      await taiDanhSach();
    } finally {
      setBusyId("");
    }
  }

  async function xoaDot(id: string) {
    if (!canEdit) return;
    if (!window.confirm("Xóa đợt thanh toán này và toàn bộ chứng từ kèm theo?")) return;
    setBusyId(id);
    setError("");
    try {
      await callApi(`/api/hop-dong/${contractId}/thanh-toan/${id}`, { method: "DELETE" });
      setRows((current) =>
        current.filter((row) => row.id !== id).map((row, index) => ({ ...row, sortOrder: index + 1 })),
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không xóa được đợt.");
    } finally {
      setBusyId("");
    }
  }

  async function taiChungTu(paymentId: string, fileList: FileList | null) {
    if (!canEdit || !fileList?.length) return;
    setBusyId(paymentId);
    setError("");
    try {
      const form = new FormData();
      Array.from(fileList).forEach((file) => form.append("tep", file));
      const updated = await callApi<PaymentRow>(`/api/hop-dong/${contractId}/thanh-toan/${paymentId}/tep`, {
        method: "POST",
        body: form,
      });
      setRows((current) => current.map((row) => (row.id === paymentId ? updated : row)));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không tải được chứng từ.");
    } finally {
      setBusyId("");
      const input = fileRefs.current[paymentId];
      if (input) input.value = "";
    }
  }

  async function xoaChungTu(paymentId: string, fileId: string) {
    if (!canEdit) return;
    setBusyId(paymentId);
    setError("");
    try {
      await callApi(`/api/hop-dong/${contractId}/thanh-toan/${paymentId}/tep/${fileId}`, { method: "DELETE" });
      setRows((current) =>
        current.map((row) =>
          row.id === paymentId ? { ...row, files: row.files.filter((file) => file.id !== fileId) } : row,
        ),
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không xóa được chứng từ.");
    } finally {
      setBusyId("");
    }
  }

  function capNhatLocal(id: string, patch: Partial<PaymentRow>) {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  // Chỉ đợt còn hiệu lực (không tính hủy).
  const hieuLuc = rows.filter((row) => row.status !== "huy");
  const tongPhanTram = hieuLuc.reduce((sum, row) => sum + (row.percent ?? 0), 0);
  const tongKeHoach = hieuLuc.reduce((sum, row) => sum + (row.amount ?? 0), 0);
  const daThu = rows
    .filter((row) => row.status === "da_thu")
    .reduce((sum, row) => sum + (row.amount ?? 0), 0);
  const soDangXuLy = rows.filter((row) => row.status === "dang_xu_ly").length;
  // Còn lại = cơ sở − đã thu. Không tách ô tiền theo trạng thái chưa chốt — dễ trùng số với còn lại.
  const coSoConLai = giaTriSauThue > 0 ? giaTriSauThue : tongKeHoach;
  const conLai = Math.max(0, coSoConLai - daThu);
  const tyLeThu = coSoConLai > 0 ? Math.min(100, Math.round((daThu / coSoConLai) * 100)) : 0;

  return (
        <div className={lap ? "flex flex-col gap-3" : "flex min-h-0 flex-1 flex-col gap-3 overflow-hidden px-5 py-4"}>
          {!loading && rows.length > 0 ? (
            <div className="shrink-0 rounded-xl border border-line bg-gradient-to-br from-soft via-white to-soft/70 px-4 py-3 shadow-[var(--shadow-card)]">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <div className="min-w-0 text-sm">
                  <p className="text-ink">
                    <span className="text-muted">Tổng thu </span>
                    <span className="font-semibold tabular-nums">{formatVnd(daThu)}</span>
                    <span className="text-muted"> đạt </span>
                    <span className="font-semibold tabular-nums">{tyLeThu}%</span>
                    <span className="text-muted"> của kế hoạch </span>
                    <span className="font-semibold tabular-nums">{formatVnd(tongKeHoach)}</span>
                    <span className="text-muted"> ({tongPhanTram}%)</span>
                    {soDangXuLy > 0 ? (
                      <span className="text-[11px] font-medium text-amber-700"> · {soDangXuLy} đợt đang xử lý</span>
                    ) : null}
                  </p>
                </div>
                <p className="ml-auto text-right text-sm">
                  <span className="text-muted">Còn lại </span>
                  <span className="font-semibold tabular-nums text-primary">{formatVnd(conLai)}</span>
                </p>
              </div>
              <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/90 ring-1 ring-line/60">
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-300"
                  style={{ width: `${tyLeThu}%` }}
                />
              </div>
            </div>
          ) : null}

          {error ? <p className="text-sm text-danger">{error}</p> : null}

          {loading ? (
            <p className="flex items-center gap-2 text-sm text-muted">
              <Loader2 className="size-4 animate-spin" aria-hidden /> Đang tải đợt thanh toán…
            </p>
          ) : rows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line bg-soft/40 px-4 py-10 text-center">
              <p className="text-sm text-muted">Chưa có đợt thanh toán.</p>
              {canEdit ? (
                <Button type="button" className="mt-3" size="sm" onClick={() => void themDot()}>
                  <Plus className="size-4" aria-hidden /> Thêm đợt đầu tiên
                </Button>
              ) : null}
            </div>
          ) : (
            <div className={lap ? "overflow-x-auto rounded-xl border border-line" : "min-h-0 flex-1 overflow-auto rounded-xl border border-line"}>
              <table className="w-full min-w-[860px] border-collapse text-sm">
                <thead className="sticky top-0 z-10 bg-soft">
                  <tr>
                    <th className={cn(tableHeadClass, "w-10 text-center")}>STT</th>
                    <th className={cn(tableHeadClass, "min-w-[180px]")}>Nội dung tạm ứng</th>
                    <th className={cn(tableHeadRightClass, "w-14")}>%</th>
                    <th className={cn(tableHeadRightClass, "w-36")}>Số tiền</th>
                    <th className={cn(tableHeadClass, "w-36")}>Loại thanh toán</th>
                    <th className={cn(tableHeadClass, "w-36")}>Biểu mẫu</th>
                    <th className={cn(tableHeadClass, "w-32")}>Trạng thái</th>
                    <th className={cn(tableHeadClass, "min-w-[140px]")}>Chứng từ</th>
                    {canEdit ? <th className="h-10 w-10 p-0" /> : null}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, index) => {
                    const dangXuLy = busyId === row.id;
                    return (
                      <tr key={row.id} className="border-t border-line/70 hover:bg-soft/30">
                        <td className={tableCellPadClass}>
                          <span className="flex h-9 items-center justify-center px-2 tabular-nums text-muted">{index + 1}</span>
                        </td>
                        <td className={tableCellPadClass}>
                          <textarea
                            className={cn(tableCellInputClass, "min-h-9 resize-none overflow-hidden py-1.5 [field-sizing:content]")}
                            rows={1}
                            value={row.name}
                            disabled={!canEdit || dangXuLy}
                            aria-label={`Nội dung đợt ${index + 1}`}
                            ref={(el) => gianCaoTextarea(el)}
                            onInput={(event) => gianCaoTextarea(event.currentTarget)}
                            onChange={(event) => {
                              const el = event.currentTarget;
                              capNhatLocal(row.id, { name: event.target.value });
                              requestAnimationFrame(() => gianCaoTextarea(el));
                            }}
                            onBlur={(event) => {
                              const next = event.target.value.trim();
                              if (!next) {
                                void taiDanhSach();
                                return;
                              }
                              void luuDot(row.id, { name: next });
                            }}
                          />
                        </td>
                        <td className={tableCellPadClass}>
                          <input
                            className={tableCellInputRightClass}
                            inputMode="numeric"
                            value={row.percent ?? ""}
                            disabled={!canEdit || dangXuLy}
                            placeholder="—"
                            aria-label={`Phần trăm đợt ${index + 1}`}
                            onChange={(event) => {
                              const digits = event.target.value.replace(/\D/g, "").slice(0, 3);
                              const percent = digits === "" ? null : Math.min(100, Number(digits));
                              const amount =
                                percent !== null && giaTriSauThue > 0
                                  ? Math.round((giaTriSauThue * percent) / 100)
                                  : row.amount;
                              capNhatLocal(row.id, { percent, amount });
                            }}
                            onBlur={(event) => {
                              const digits = event.target.value.replace(/\D/g, "").slice(0, 3);
                              const percent = digits === "" ? null : Math.min(100, Number(digits));
                              const amount =
                                percent !== null && giaTriSauThue > 0
                                  ? Math.round((giaTriSauThue * percent) / 100)
                                  : row.amount;
                              void luuDot(row.id, { percent, amount });
                            }}
                          />
                        </td>
                        <td className={tableCellPadClass}>
                          <input
                            className={tableCellInputRightClass}
                            inputMode="numeric"
                            value={row.amount == null ? "" : formatCount(row.amount)}
                            disabled={!canEdit || dangXuLy}
                            placeholder="—"
                            aria-label={`Số tiền đợt ${index + 1}`}
                            onChange={(event) => {
                              const digits = digitsVnd(event.target.value);
                              capNhatLocal(row.id, { amount: digits === "" ? null : Number(digits) });
                            }}
                            onBlur={(event) => {
                              const digits = digitsVnd(event.target.value);
                              void luuDot(row.id, { amount: digits === "" ? null : Number(digits) });
                            }}
                          />
                        </td>
                        <td className={tableCellPadClass}>
                          <select
                            className={tableCellSelectClass}
                            value={row.formTemplate}
                            disabled={!canEdit || dangXuLy}
                            aria-label={`Loại thanh toán đợt ${index + 1}`}
                            onChange={(event) => {
                              const formTemplate = event.target.value;
                              capNhatLocal(row.id, { formTemplate });
                              void luuDot(row.id, { formTemplate });
                            }}
                          >
                            {paymentFormTemplates.map((key) => (
                              <option key={key} value={key}>
                                {paymentFormTemplateLabel[key]}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className={tableCellPadClass}>
                          <div className="flex h-9 items-center justify-start gap-2 whitespace-nowrap px-2">
                            <a
                              href={`/api/hop-dong/${contractId}/thanh-toan/${row.id}/bieu-mau?dinh-dang=xlsx`}
                              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary hover:underline"
                              title={row.amount == null ? "Cần nhập số tiền trước khi tải" : "Tải Excel"}
                            >
                              <FileSpreadsheet className="size-3.5" aria-hidden />
                              Excel
                            </a>
                            <a
                              href={`/in/hop-dong/${contractId}/thanh-toan/${row.id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary hover:underline"
                              title={row.amount == null ? "Cần nhập số tiền trước khi in" : "In / lưu PDF"}
                            >
                              <Printer className="size-3.5" aria-hidden />
                              PDF
                            </a>
                          </div>
                        </td>
                        <td className={tableCellPadClass}>
                          <select
                            className={cn(tableCellSelectClass, nhanTrangThai(row.status))}
                            value={row.status}
                            disabled={!canEdit || dangXuLy}
                            aria-label={`Trạng thái đợt ${index + 1}`}
                            onChange={(event) => {
                              const status = event.target.value;
                              capNhatLocal(row.id, { status });
                              void luuDot(row.id, { status });
                            }}
                          >
                            {paymentStatuses.map((key) => (
                              <option key={key} value={key}>
                                {paymentStatusLabel[key]}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className={tableCellPadClass}>
                          <div className="space-y-1 px-2 py-1.5">
                            {row.files.map((file) => (
                              <div key={file.id} className="flex items-center gap-1 text-xs">
                                <a
                                  href={`/api/hop-dong/${contractId}/thanh-toan/${row.id}/tep/${file.id}`}
                                  className="min-w-0 truncate font-medium text-primary hover:underline"
                                  title={file.fileName}
                                >
                                  {file.fileName}
                                </a>
                                {canEdit ? (
                                  <button
                                    type="button"
                                    className="shrink-0 text-danger"
                                    title="Xóa chứng từ"
                                    aria-label={`Xóa ${file.fileName}`}
                                    disabled={dangXuLy}
                                    onClick={() => void xoaChungTu(row.id, file.id)}
                                  >
                                    <Trash2 className="size-3.5" aria-hidden />
                                  </button>
                                ) : null}
                              </div>
                            ))}
                            {canEdit ? (
                              <>
                                <input
                                  ref={(el) => {
                                    fileRefs.current[row.id] = el;
                                  }}
                                  type="file"
                                  className="hidden"
                                  multiple
                                  onChange={(event) => void taiChungTu(row.id, event.target.files)}
                                />
                                <button
                                  type="button"
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary"
                                  disabled={dangXuLy}
                                  onClick={() => fileRefs.current[row.id]?.click()}
                                >
                                  {dangXuLy ? (
                                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                                  ) : (
                                    <FileUp className="size-3.5" aria-hidden />
                                  )}
                                  Tải lên
                                </button>
                              </>
                            ) : row.files.length === 0 ? (
                              <span className="text-xs text-muted">—</span>
                            ) : null}
                          </div>
                        </td>
                        {canEdit ? (
                          <td className={tableCellPadClass}>
                            <button
                              type="button"
                              className="inline-flex h-9 w-10 items-center justify-center text-danger disabled:opacity-40"
                              title="Xóa đợt"
                              aria-label={`Xóa đợt ${index + 1}`}
                              disabled={dangXuLy}
                              onClick={() => void xoaDot(row.id)}
                            >
                              <Trash2 className="size-4" aria-hidden />
                            </button>
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {canEdit && !loading && rows.length > 0 ? (
            <div className="shrink-0">
              <Button type="button" size="sm" variant="outline" disabled={busyId === "them"} onClick={() => void themDot()}>
                {busyId === "them" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Plus className="size-4" aria-hidden />}
                Thêm đợt
              </Button>
            </div>
          ) : null}
        </div>
  );
}

function ContractPaymentsSheet({
  open,
  onOpenChange,
  contractId,
  code,
  name,
  canEdit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contractId: string;
  code: string;
  name: string;
  canEdit: boolean;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:w-3/4 sm:max-w-none">
        <SheetHeader>
          <SheetTitle>Thanh toán hợp đồng</SheetTitle>
          <SheetDescription>
            {code} · {name || "Chưa đặt tên"}. Đợt thu vận hành — có thể thêm/sửa/xóa độc lập điều khoản trên văn bản HĐ.
          </SheetDescription>
        </SheetHeader>
        {open ? (
          <ContractPaymentsPanel key={contractId} contractId={contractId} canEdit={canEdit} />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
