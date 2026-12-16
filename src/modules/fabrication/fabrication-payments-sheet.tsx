"use client";

import { useEffect, useRef, useState } from "react";
import { FileUp, Loader2, Plus, Trash2, Wallet, X } from "lucide-react";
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
import { hienNgay, LichNgay, raYmd, tuYmd } from "@/shared/components/lich-ngay";
import {
  orderPaymentKindLabel,
  orderPaymentKinds,
  orderPaymentStatuses,
  orderPaymentStatusLabel,
} from "@/modules/projects/order-payment-labels";
import { cn } from "@/shared/lib/cn";
import { digitsVnd, formatCount, formatVnd } from "@/shared/lib/money";

type PaymentFile = {
  id: string;
  fileName: string;
  size: number;
  kind: string;
  createdAt: string;
};

type Staff = { id: string; name: string };

type PaymentRow = {
  id: string;
  name: string;
  percent: number | null;
  amount: number | null;
  formTemplate: string;
  status: string;
  paidOn: string;
  payerId: string;
  note: string;
  sortOrder: number;
  files: PaymentFile[];
};

type Bundle = {
  contractId: string;
  code: string;
  partnerName: string;
  giaTriHopDong: number;
  payments: PaymentRow[];
};

function gianCaoTextarea(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = "0";
  el.style.height = `${Math.max(36, el.scrollHeight)}px`;
}

/** Ô ngày trong bảng: hiện dd/mm/yyyy, click mở lịch, không icon. */
function ONgayChi({
  value,
  disabled,
  onChange,
  "aria-label": ariaLabel,
}: {
  value: string;
  disabled?: boolean;
  onChange: (ymd: string) => void;
  "aria-label"?: string;
}) {
  const [mo, setMo] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const ngay = tuYmd(value);

  useEffect(() => {
    if (!mo) return;
    function ngoai(event: MouseEvent) {
      if (!wrapRef.current?.contains(event.target as Node)) setMo(false);
    }
    document.addEventListener("mousedown", ngoai);
    return () => document.removeEventListener("mousedown", ngoai);
  }, [mo]);

  return (
    <div ref={wrapRef} className="relative w-full">
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={mo}
        className={cn(
          tableCellInputRightClass,
          // Cùng mép phải với header (px-2 + text-right).
          "block w-full cursor-pointer text-right disabled:cursor-default",
        )}
        onClick={() => {
          if (!disabled) setMo((current) => !current);
        }}
      >
        <span className={cn("block w-full text-right tabular-nums", ngay ? "text-ink" : "text-muted")}>
          {ngay ? hienNgay(ngay) : "dd/mm/yyyy"}
        </span>
      </button>
      {mo ? (
        <div className="absolute right-0 top-full z-50">
          <LichNgay
            ngay={ngay}
            onChon={(ngayChon) => {
              onChange(raYmd(ngayChon));
              setMo(false);
            }}
          />
        </div>
      ) : null}
    </div>
  );
}

function nhanTrangThai(status: string) {
  if (status === "da_chi") return "bg-emerald-50 text-emerald-800";
  if (status === "huy") return "bg-rose-50 text-rose-800";
  return "";
}

function apiGoc(projectId: string, contractId: string) {
  return `/api/cong-trinh/${projectId}/gia-cong/${contractId}/thanh-toan`;
}

export function FabricationPaymentsButton({
  projectId,
  contractId,
  code,
  partnerName,
  staff,
  canEdit,
  onChanged,
}: {
  projectId: string;
  contractId: string;
  code: string;
  partnerName: string;
  staff: Staff[];
  canEdit: boolean;
  /** Gọi khi đóng sheet — để danh sách cập nhật cột đã chi. */
  onChanged?: () => void;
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
        Đợt chi
      </button>
      <FabricationPaymentsSheet
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) onChanged?.();
        }}
        projectId={projectId}
        contractId={contractId}
        code={code}
        partnerName={partnerName}
        staff={staff}
        canEdit={canEdit}
      />
    </>
  );
}

function FabricationPaymentsSheet({
  open,
  onOpenChange,
  projectId,
  contractId,
  code,
  partnerName,
  staff,
  canEdit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  contractId: string;
  code: string;
  partnerName: string;
  staff: Staff[];
  canEdit: boolean;
}) {
  const [rows, setRows] = useState<PaymentRow[]>([]);
  const [giaTriHopDong, setGiaTriHopDong] = useState(0);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const fileRefs = useRef<Record<string, HTMLInputElement | null>>({});

  async function taiDanhSach() {
    setLoading(true);
    setError("");
    try {
      const data = await callApi<Bundle>(apiGoc(projectId, contractId));
      setRows(data.payments);
      setGiaTriHopDong(data.giaTriHopDong);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không tải được đợt chi.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!open) return;
    void taiDanhSach();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ tải khi mở sheet / đổi đơn
  }, [open, projectId, contractId]);

  async function themDot() {
    if (!canEdit) return;
    setBusyId("them");
    setError("");
    try {
      const created = await callApi<PaymentRow>(apiGoc(projectId, contractId), {
        method: "POST",
        body: JSON.stringify({
          name: "Đợt chi mới",
          percent: null,
          amount: null,
          formTemplate: "thanh_toan",
          status: "chua_chi",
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
      const updated = await callApi<PaymentRow>(`${apiGoc(projectId, contractId)}/${id}`, {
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
    if (!window.confirm("Xóa đợt chi này và toàn bộ chứng từ kèm theo?")) return;
    setBusyId(id);
    setError("");
    try {
      await callApi(`${apiGoc(projectId, contractId)}/${id}`, { method: "DELETE" });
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
      const updated = await callApi<PaymentRow>(`${apiGoc(projectId, contractId)}/${paymentId}/tep`, {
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
      await callApi(`${apiGoc(projectId, contractId)}/${paymentId}/tep/${fileId}`, { method: "DELETE" });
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

  const hieuLuc = rows.filter((row) => row.status !== "huy");
  const tongPhanTram = hieuLuc.reduce((sum, row) => sum + (row.percent ?? 0), 0);
  const tongKeHoach = hieuLuc.reduce((sum, row) => sum + (row.amount ?? 0), 0);
  const daChi = rows
    .filter((row) => row.status === "da_chi")
    .reduce((sum, row) => sum + (row.amount ?? 0), 0);
  const coSoConLai = giaTriHopDong > 0 ? giaTriHopDong : tongKeHoach;
  const conLai = Math.max(0, coSoConLai - daChi);
  const tyLeChi = coSoConLai > 0 ? Math.min(100, Math.round((daChi / coSoConLai) * 100)) : 0;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:w-3/4 sm:max-w-none">
        <SheetHeader>
          <SheetTitle>Đợt chi gia công</SheetTitle>
          <SheetDescription>
            {code} · {partnerName || "Chưa rõ xưởng"}. Chi cho xưởng gia công — lịch và thực chi theo hợp đồng thuê.
          </SheetDescription>
        </SheetHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden px-5 py-4">
          {!loading && rows.length > 0 ? (
            <div className="shrink-0 rounded-xl border border-line bg-gradient-to-br from-soft via-white to-soft/70 px-4 py-3 shadow-[var(--shadow-card)]">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <div className="min-w-0 text-sm">
                  <p className="text-ink">
                    <span className="text-muted">Tổng chi </span>
                    <span className="font-semibold tabular-nums">{formatVnd(daChi)}</span>
                    <span className="text-muted"> đạt </span>
                    <span className="font-semibold tabular-nums">{tyLeChi}%</span>
                    <span className="text-muted"> của kế hoạch </span>
                    <span className="font-semibold tabular-nums">{formatVnd(tongKeHoach)}</span>
                    <span className="text-muted"> ({tongPhanTram}%)</span>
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
                  style={{ width: `${tyLeChi}%` }}
                />
              </div>
            </div>
          ) : null}

          {error ? <p className="text-sm text-danger">{error}</p> : null}

          {loading ? (
            <p className="flex items-center gap-2 text-sm text-muted">
              <Loader2 className="size-4 animate-spin" aria-hidden /> Đang tải đợt chi…
            </p>
          ) : rows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line bg-soft/40 px-4 py-10 text-center">
              <p className="text-sm text-muted">Chưa có đợt chi.</p>
              {canEdit ? (
                <Button type="button" className="mt-3" size="sm" onClick={() => void themDot()}>
                  <Plus className="size-4" aria-hidden /> Thêm đợt đầu tiên
                </Button>
              ) : null}
            </div>
          ) : (
            <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto rounded-xl border border-line">
              <table className="w-full table-fixed border-collapse text-sm">
                <colgroup>
                  <col className="w-9" />
                  <col />
                  <col className="w-12" />
                  <col className="w-28" />
                  <col className="w-[7.5rem]" />
                  <col className="w-24" />
                  <col className="w-[7.25rem]" />
                  <col className="w-36" />
                  <col className="w-44" />
                  {canEdit ? <col className="w-9" /> : null}
                </colgroup>
                <thead className="sticky top-0 z-10 bg-soft">
                  <tr>
                    <th className={cn(tableHeadClass, "text-center")}>STT</th>
                    <th className={tableHeadClass}>Nội dung</th>
                    <th className={tableHeadRightClass}>%</th>
                    <th className={tableHeadRightClass}>Số tiền</th>
                    <th className={tableHeadClass}>Loại</th>
                    <th className={tableHeadClass}>Trạng thái</th>
                    <th className={tableHeadRightClass}>Ngày chi</th>
                    <th className={tableHeadClass}>Người chi</th>
                    <th className={tableHeadClass}>Chứng từ</th>
                    {canEdit ? <th className="h-10 p-0" /> : null}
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
                                percent !== null && giaTriHopDong > 0
                                  ? Math.round((giaTriHopDong * percent) / 100)
                                  : row.amount;
                              capNhatLocal(row.id, { percent, amount });
                            }}
                            onBlur={(event) => {
                              const digits = event.target.value.replace(/\D/g, "").slice(0, 3);
                              const percent = digits === "" ? null : Math.min(100, Number(digits));
                              const amount =
                                percent !== null && giaTriHopDong > 0
                                  ? Math.round((giaTriHopDong * percent) / 100)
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
                            className={cn(tableCellSelectClass, "max-w-full")}
                            value={row.formTemplate}
                            disabled={!canEdit || dangXuLy}
                            aria-label={`Loại đợt ${index + 1}`}
                            onChange={(event) => {
                              const formTemplate = event.target.value;
                              capNhatLocal(row.id, { formTemplate });
                              void luuDot(row.id, { formTemplate });
                            }}
                          >
                            {orderPaymentKinds.map((key) => (
                              <option key={key} value={key}>
                                {orderPaymentKindLabel[key]}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className={tableCellPadClass}>
                          <select
                            className={cn(tableCellSelectClass, "max-w-full", nhanTrangThai(row.status))}
                            value={row.status}
                            disabled={!canEdit || dangXuLy}
                            aria-label={`Trạng thái đợt ${index + 1}`}
                            onChange={(event) => {
                              const status = event.target.value;
                              capNhatLocal(row.id, { status });
                              void luuDot(row.id, { status });
                            }}
                          >
                            {orderPaymentStatuses.map((key) => (
                              <option key={key} value={key}>
                                {orderPaymentStatusLabel[key]}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className={tableCellPadClass}>
                          <ONgayChi
                            value={row.paidOn}
                            disabled={!canEdit || dangXuLy}
                            aria-label={`Ngày chi đợt ${index + 1}`}
                            onChange={(paidOn) => {
                              capNhatLocal(row.id, { paidOn });
                              void luuDot(row.id, { paidOn });
                            }}
                          />
                        </td>
                        <td className={tableCellPadClass}>
                          <select
                            className={cn(tableCellSelectClass, "max-w-full")}
                            value={row.payerId}
                            disabled={!canEdit || dangXuLy}
                            aria-label={`Người chi đợt ${index + 1}`}
                            onChange={(event) => {
                              const payerId = event.target.value;
                              capNhatLocal(row.id, { payerId });
                              void luuDot(row.id, { payerId });
                            }}
                          >
                            <option value="">Chọn người chi</option>
                            {staff.map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className={tableCellPadClass}>
                          <div className="min-w-0 space-y-1 overflow-hidden px-2 py-1.5">
                            {row.files.map((file) => (
                              <div key={file.id} className="flex min-w-0 items-center gap-1 text-xs">
                                <a
                                  href={`${apiGoc(projectId, contractId)}/${row.id}/tep/${file.id}`}
                                  className="min-w-0 truncate font-medium text-primary hover:underline"
                                  title={file.fileName}
                                >
                                  {file.fileName}
                                </a>
                                {canEdit ? (
                                  <button
                                    type="button"
                                    className="shrink-0 rounded p-0.5 text-muted hover:bg-danger/10 hover:text-danger"
                                    title="Gỡ chứng từ"
                                    aria-label={`Gỡ ${file.fileName}`}
                                    disabled={dangXuLy}
                                    onClick={() => void xoaChungTu(row.id, file.id)}
                                  >
                                    <X className="size-3.5" aria-hidden />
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
                                  Thêm file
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
      </SheetContent>
    </Sheet>
  );
}
