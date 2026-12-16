"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, AlertTriangle, ChevronsUpDown, FileText, FileUp, Link2, Pencil, Plus, Trash2, X } from "lucide-react";
import { callApi } from "@/shared/client/api";
import { listPanelClass } from "@/shared/components/action-badge";
import { Field, inputClass, selectClass } from "@/shared/components/controls";
import { NgayNhap } from "@/shared/components/ngay-nhap";
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/shared/components/ui/alert-dialog";
import { Button } from "@/shared/components/ui/button";
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle } from "@/shared/components/ui/sheet";
import { cn } from "@/shared/lib/cn";
import { todayYmd } from "@/shared/lib/dates";
import { digitsVnd, formatCount, formatVnd } from "@/shared/lib/money";
import {
  invoiceKindLabel,
  invoiceMatchLabel,
  type InvoiceKind,
  type InvoiceMatchStatus,
  type InvoiceSourceKind,
} from "@/modules/projects/invoice-fields";

type CanhBao = {
  id: string;
  type: "thieu" | "lech";
  typeLabel: string;
  invoiceKind: InvoiceKind;
  invoiceKindLabel: string;
  sourceKind: InvoiceSourceKind;
  sourceKindLabel: string;
  sourceId: string;
  sourceCode: string;
  sourceLabel: string;
  partyName: string;
  message: string;
  sourceAmount: number | null;
  amountPreTax: number | null;
  vatAmount: number | null;
  contentHint: string;
  invoiceAmount: number;
  chenhLech: number | null;
  invoiceCount: number;
};

type CanhBaoTong = {
  thieu: number;
  lech: number;
  tong: number;
  alerts: CanhBao[];
};

type Loc = "tat_ca" | InvoiceKind;
type HoaDon = {
  id: string;
  code: string;
  kind: InvoiceKind;
  kindLabel: string;
  invoiceNo: string;
  series: string;
  issuedOn: string;
  partyKind: string;
  partyId: string;
  partyName: string;
  sourceKind: InvoiceSourceKind | "";
  sourceId: string;
  sourceLabel: string;
  sourceKindLabel: string;
  content: string;
  amountPreTax: number;
  vatAmount: number;
  amountWithTax: number;
  matchStatus: InvoiceMatchStatus;
  matchLabel: string;
  matchNote: string;
  note: string;
};

type SourceOption = {
  id: string;
  kind: InvoiceSourceKind;
  kindLabel: string;
  code: string;
  title: string;
  subtitle: string;
  label: string;
  partyHint: {
    partyKind: "doi_tac" | "khach_hang";
    partyId: string;
    partyName: string;
  } | null;
  amountHint: {
    amountPreTax: number;
    vatAmount: number;
    content: string;
  } | null;
};

type FormState = {
  kind: InvoiceKind;
  invoiceNo: string;
  series: string;
  issuedOn: string;
  sourceKind: InvoiceSourceKind | "";
  sourceId: string;
  sourceLabel: string;
  content: string;
  amountPreTax: string;
  vatAmount: string;
  matchStatus: InvoiceMatchStatus;
  matchNote: string;
  note: string;
};

function ngay(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return "—";
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function formTrong(kind: InvoiceKind = "dau_vao"): FormState {
  return {
    kind,
    invoiceNo: "",
    series: "",
    issuedOn: todayYmd(new Date()),
    sourceKind: "",
    sourceId: "",
    sourceLabel: "",
    content: "",
    amountPreTax: "",
    vatAmount: "",
    matchStatus: "chua_doi_chieu",
    matchNote: "",
    note: "",
  };
}

function formTuDong(row: HoaDon): FormState {
  return {
    kind: row.kind,
    invoiceNo: row.invoiceNo,
    series: row.series,
    issuedOn: row.issuedOn,
    sourceKind: row.sourceKind || "",
    sourceId: row.sourceId || "",
    sourceLabel: row.sourceLabel || "",
    content: row.content,
    amountPreTax: String(row.amountPreTax),
    vatAmount: String(row.vatAmount),
    matchStatus: row.matchStatus,
    matchNote: row.matchNote,
    note: row.note,
  };
}

/** Dropdown tìm kiếm chứng từ nguồn gắn hóa đơn. */
function SourceSearch({
  projectId,
  invoiceKind,
  sourceId,
  sourceLabel,
  onPick,
}: {
  projectId: string;
  invoiceKind: InvoiceKind;
  sourceId: string;
  sourceLabel: string;
  onPick: (row: SourceOption | null) => void;
}) {
  const [mo, setMo] = useState(false);
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<SourceOption[] | null>(null);
  const [loi, setLoi] = useState("");
  const hopRef = useRef<HTMLDivElement>(null);
  const timRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!mo) return;
    const huy = new AbortController();
    const timer = window.setTimeout(() => {
      callApi<SourceOption[]>(
        `/api/cong-trinh/${projectId}/hoa-don/nguon?loai=${encodeURIComponent(invoiceKind)}&q=${encodeURIComponent(q)}`,
        { signal: huy.signal },
      )
        .then((data) => {
          if (huy.signal.aborted) return;
          setRows(data);
          setLoi("");
        })
        .catch((caught: unknown) => {
          if (huy.signal.aborted) return;
          setRows([]);
          setLoi(caught instanceof Error ? caught.message : "Không tải được chứng từ nguồn.");
        });
    }, 200);
    return () => {
      huy.abort();
      window.clearTimeout(timer);
    };
  }, [mo, projectId, invoiceKind, q]);

  useEffect(() => {
    if (!mo) return;
    requestAnimationFrame(() => timRef.current?.focus());
    function clickNgoai(event: MouseEvent) {
      if (!hopRef.current?.contains(event.target as Node)) setMo(false);
    }
    document.addEventListener("mousedown", clickNgoai);
    return () => document.removeEventListener("mousedown", clickNgoai);
  }, [mo]);

  const goiY = invoiceKind === "dau_ra"
    ? "Chọn hợp đồng khách…"
    : "Chọn đơn mua / HĐ gia công / vận chuyển…";

  // Nhóm theo loại chứng từ để dễ quét mắt khi danh sách dài.
  const nhom: { kind: InvoiceSourceKind; label: string; items: SourceOption[] }[] = [];
  if (rows) {
    for (const row of rows) {
      const san = nhom.find((n) => n.kind === row.kind);
      if (san) san.items.push(row);
      else nhom.push({ kind: row.kind, label: row.kindLabel, items: [row] });
    }
  }

  return (
    <div ref={hopRef} className="relative">
      <button
        type="button"
        className={cn(inputClass, "flex items-center justify-between gap-2 text-left")}
        onClick={() => {
          setMo((hien) => !hien);
          setQ("");
          setRows(null);
        }}
      >
        <span className="flex min-w-0 items-center gap-2">
          <Link2 className="size-4 shrink-0 text-muted" aria-hidden />
          <span className={cn("truncate", sourceId ? "text-ink" : "text-muted")}>
            {sourceId ? sourceLabel : goiY}
          </span>
        </span>
        <ChevronsUpDown className="size-4 shrink-0 text-muted" aria-hidden />
      </button>
      {mo ? (
        <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl border border-line bg-white shadow-[var(--shadow-card)]">
          <div className="border-b border-line p-2">
            <input
              ref={timRef}
              className={cn(inputClass, "h-9")}
              value={q}
              placeholder={invoiceKind === "dau_ra" ? "Tìm mã HĐ, tên khách…" : "Tìm mã, tên đối tác…"}
              onChange={(event) => setQ(event.target.value)}
            />
          </div>
          <div className="max-h-64 overflow-y-auto py-1">
            {loi ? <p className="px-3 py-2 text-sm text-danger">{loi}</p> : null}
            {!rows && !loi ? <p className="px-3 py-2 text-sm text-muted">Đang tải…</p> : null}
            {rows && rows.length === 0 ? (
              <p className="px-3 py-2 text-sm text-muted">
                {invoiceKind === "dau_ra"
                  ? "Chưa có hợp đồng khách trên công trình này."
                  : "Chưa có đơn mua / HĐ gia công / vận chuyển phù hợp."}
              </p>
            ) : null}
            {nhom.map((nhomItem) => (
              <div key={nhomItem.kind}>
                {nhom.length > 1 ? (
                  <p className="sticky top-0 bg-soft/95 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
                    {nhomItem.label}
                  </p>
                ) : null}
                {nhomItem.items.map((row) => {
                  const tenBen = row.partyHint?.partyName || row.title;
                  const nhanBen = row.partyHint?.partyKind === "khach_hang"
                    ? "Khách hàng"
                    : row.kind === "hop_dong"
                      ? "Khách hàng"
                      : "Đối tác";
                  return (
                    <button
                      key={`${row.kind}-${row.id}`}
                      type="button"
                      className={cn(
                        "flex w-full flex-col gap-0.5 px-3 py-2.5 text-left hover:bg-soft",
                        sourceId === row.id ? "bg-primary/5" : "",
                      )}
                      onClick={() => {
                        onPick(row);
                        setMo(false);
                      }}
                    >
                      <span className="text-sm font-semibold text-ink">
                        {nhanBen}: {tenBen || "Chưa rõ"}
                      </span>
                      <span className="text-xs text-muted">{row.subtitle}</span>
                      {row.amountHint && (row.amountHint.amountPreTax > 0 || row.amountHint.vatAmount > 0) ? (
                        <span className="text-xs tabular-nums text-muted">
                          Trước thuế {formatCount(row.amountHint.amountPreTax)} ₫
                          {row.amountHint.vatAmount > 0
                            ? ` · VAT ${formatCount(row.amountHint.vatAmount)} ₫`
                            : ""}
                        </span>
                      ) : (
                        <span className="text-xs text-muted">Chưa có giá trị trên chứng từ — nhập tay</span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          {sourceId ? (
            <button
              type="button"
              className="w-full border-t border-line px-3 py-2 text-left text-sm text-muted hover:bg-soft"
              onClick={() => {
                onPick(null);
                setMo(false);
              }}
            >
              Bỏ gắn nguồn
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function soHien(value: string) {
  const digits = digitsVnd(value);
  return digits === "" ? "" : formatCount(Number(digits));
}

function mauTrangThai(status: InvoiceMatchStatus) {
  if (status === "khop") return "bg-emerald-100 text-emerald-700";
  if (status === "lech") return "bg-amber-100 text-amber-800";
  return "bg-soft text-muted";
}

/** Tab Hóa đơn công trình — sổ đầu vào / đầu ra + cảnh báo thiếu / lệch. */
export function ProjectInvoices({ projectId, canEdit }: { projectId: string; canEdit: boolean }) {
  const [loc, setLoc] = useState<Loc>("tat_ca");
  const [rows, setRows] = useState<HoaDon[] | null>(null);
  const [canhBao, setCanhBao] = useState<CanhBaoTong | null>(null);
  const [moCanhBao, setMoCanhBao] = useState(true);
  const [loi, setLoi] = useState("");
  const [moForm, setMoForm] = useState(false);
  const [suaId, setSuaId] = useState("");
  const [form, setForm] = useState<FormState>(formTrong());
  const [loiForm, setLoiForm] = useState("");
  const [dangLuu, setDangLuu] = useState(false);
  const [xoaRow, setXoaRow] = useState<HoaDon | null>(null);
  const [dangXoa, setDangXoa] = useState(false);

  function taiCanhBao(signal?: AbortSignal) {
    const qs = loc === "tat_ca" ? "" : `?loai=${loc}`;
    return callApi<CanhBaoTong>(`/api/cong-trinh/${projectId}/hoa-don/canh-bao${qs}`, { signal })
      .then((data) => {
        if (signal?.aborted) return;
        setCanhBao(data);
      })
      .catch(() => {
        if (signal?.aborted) return;
        setCanhBao({ thieu: 0, lech: 0, tong: 0, alerts: [] });
      });
  }

  function tai() {
    const qs = loc === "tat_ca" ? "" : `?loai=${loc}`;
    callApi<HoaDon[]>(`/api/cong-trinh/${projectId}/hoa-don${qs}`)
      .then((data) => {
        setRows(data);
        setLoi("");
      })
      .catch((caught: unknown) => setLoi(caught instanceof Error ? caught.message : "Không tải được hóa đơn."));
    void taiCanhBao();
  }

  useEffect(() => {
    const huy = new AbortController();
    const qs = loc === "tat_ca" ? "" : `?loai=${loc}`;
    callApi<HoaDon[]>(`/api/cong-trinh/${projectId}/hoa-don${qs}`, { signal: huy.signal })
      .then((data) => {
        if (huy.signal.aborted) return;
        setRows(data);
        setLoi("");
      })
      .catch((caught: unknown) => {
        if (huy.signal.aborted) return;
        setLoi(caught instanceof Error ? caught.message : "Không tải được hóa đơn.");
      });
    void taiCanhBao(huy.signal);
    return () => huy.abort();
  }, [projectId, loc]);

  function moThem(kind: InvoiceKind = "dau_vao") {
    setSuaId("");
    setForm(formTrong(kind));
    setLoiForm("");
    setMoForm(true);
  }

  /** Từ cảnh báo → mở form đã gắn nguồn + đổ sẵn tiền/VAT/nội dung nếu có. */
  function moThemTuCanhBao(alert: CanhBao) {
    setSuaId("");
    setForm({
      ...formTrong(alert.invoiceKind),
      sourceKind: alert.sourceKind,
      sourceId: alert.sourceId,
      sourceLabel: alert.sourceLabel,
      content: alert.contentHint || "",
      amountPreTax: alert.amountPreTax != null && alert.amountPreTax > 0 ? String(alert.amountPreTax) : "",
      vatAmount: alert.vatAmount != null && alert.vatAmount > 0 ? String(alert.vatAmount) : "",
    });
    setLoiForm("");
    setMoForm(true);
  }

  function moSua(row: HoaDon) {
    setSuaId(row.id);
    setForm(formTuDong(row));
    setLoiForm("");
    setMoForm(true);
  }

  async function luu() {
    setDangLuu(true);
    setLoiForm("");
    if (!form.sourceId || !form.sourceKind) {
      setLoiForm(form.kind === "dau_ra"
        ? "Chọn hợp đồng khách làm chứng từ nguồn."
        : "Chọn đơn mua / HĐ gia công / HĐ vận chuyển làm chứng từ nguồn.");
      setDangLuu(false);
      return;
    }
    const body = {
      kind: form.kind,
      invoiceNo: form.invoiceNo,
      series: form.series,
      issuedOn: form.issuedOn,
      sourceKind: form.sourceKind,
      sourceId: form.sourceId,
      content: form.content,
      amountPreTax: digitsVnd(form.amountPreTax),
      vatAmount: digitsVnd(form.vatAmount) || "0",
      matchStatus: form.matchStatus,
      matchNote: form.matchNote,
      note: form.note,
    };
    try {
      if (suaId) {
        await callApi(`/api/cong-trinh/${projectId}/hoa-don/${suaId}`, { method: "PATCH", body: JSON.stringify(body) });
      } else {
        await callApi(`/api/cong-trinh/${projectId}/hoa-don`, { method: "POST", body: JSON.stringify(body) });
      }
      setMoForm(false);
      tai();
    } catch (caught) {
      setLoiForm(caught instanceof Error ? caught.message : "Không lưu được hóa đơn.");
    } finally {
      setDangLuu(false);
    }
  }

  async function xacNhanXoa() {
    if (!xoaRow) return;
    setDangXoa(true);
    try {
      await callApi(`/api/cong-trinh/${projectId}/hoa-don/${xoaRow.id}`, { method: "DELETE" });
      setXoaRow(null);
      tai();
    } catch (caught) {
      setLoi(caught instanceof Error ? caught.message : "Không xóa được hóa đơn.");
      setXoaRow(null);
    } finally {
      setDangXoa(false);
    }
  }

  const tongTruoc = (rows ?? []).reduce((t, r) => t + r.amountPreTax, 0);
  const tongVat = (rows ?? []).reduce((t, r) => t + r.vatAmount, 0);
  const tongSau = (rows ?? []).reduce((t, r) => t + r.amountWithTax, 0);
  const sauThue = (() => {
    const truoc = Number(digitsVnd(form.amountPreTax) || "0");
    const vat = Number(digitsVnd(form.vatAmount) || "0");
    return formatVnd(truoc + vat);
  })();

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-xl border border-line bg-soft/60 p-1">
          {([
            ["tat_ca", "Tất cả"],
            ["dau_vao", "Đầu vào"],
            ["dau_ra", "Đầu ra"],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setRows(null);
                setLoc(id);
              }}
              className={cn(
                "rounded-lg px-3 py-1.5 text-sm font-medium",
                loc === id ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {canEdit ? (
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => moThem("dau_vao")}>
              <Plus className="size-4" aria-hidden /> Thêm đầu vào
            </Button>
            <Button type="button" onClick={() => moThem("dau_ra")}>
              <Plus className="size-4" aria-hidden /> Thêm đầu ra
            </Button>
            {/* Chỗ giữ — khảo sát yêu cầu khách rồi nối import file sau. */}
            <Button type="button" variant="outline" disabled title="Sẽ làm sau khi khảo sát yêu cầu khách">
              <FileUp className="size-4" aria-hidden /> Thêm hóa đơn từ file
            </Button>
          </div>
        ) : null}
      </div>

      {loi ? (
        <p className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">
          {loi}
        </p>
      ) : null}

      {canhBao && canhBao.tong > 0 ? (
        <div
          className={cn(
            "overflow-hidden rounded-xl border shadow-[var(--shadow-card)]",
            canhBao.lech > 0
              ? "border-danger/40 bg-danger/10"
              : "border-amber-300/90 bg-amber-50",
          )}
          role="region"
          aria-label="Cảnh báo hóa đơn"
        >
          <button
            type="button"
            className="flex w-full items-start gap-3 px-3.5 py-3 text-left"
            onClick={() => setMoCanhBao((hien) => !hien)}
          >
            <span
              className={cn(
                "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full",
                canhBao.lech > 0 ? "bg-danger/15 text-danger" : "bg-amber-200/80 text-amber-800",
              )}
            >
              {canhBao.lech > 0
                ? <AlertCircle className="size-4" aria-hidden />
                : <AlertTriangle className="size-4" aria-hidden />}
            </span>
            <span className="min-w-0 flex-1">
              <span className={cn("block text-sm font-semibold", canhBao.lech > 0 ? "text-danger" : "text-amber-900")}>
                {canhBao.tong} cảnh báo cần xử lý
              </span>
              <span className={cn("mt-0.5 block text-xs", canhBao.lech > 0 ? "text-danger/80" : "text-amber-800/80")}>
                {[
                  canhBao.thieu > 0 ? `${canhBao.thieu} chứng từ chưa có hóa đơn` : null,
                  canhBao.lech > 0 ? `${canhBao.lech} lệch số tiền so với nguồn` : null,
                ].filter(Boolean).join(" · ")}
              </span>
            </span>
            <span className={cn("shrink-0 text-xs font-medium", canhBao.lech > 0 ? "text-danger/70" : "text-amber-800/70")}>
              {moCanhBao ? "Thu gọn" : "Xem chi tiết"}
            </span>
          </button>
          {moCanhBao ? (
            <ul className="space-y-2 border-t border-black/5 bg-white/80 px-3 py-3">
              {canhBao.alerts.map((alert) => (
                <li
                  key={alert.id}
                  className={cn(
                    "flex flex-wrap items-start gap-3 rounded-xl border px-3 py-2.5",
                    alert.type === "lech"
                      ? "border-danger/30 bg-danger/5"
                      : "border-amber-200 bg-amber-50/80",
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full",
                      alert.type === "lech" ? "bg-danger/15 text-danger" : "bg-amber-200/90 text-amber-800",
                    )}
                    aria-hidden
                  >
                    {alert.type === "lech"
                      ? <AlertCircle className="size-3.5" />
                      : <AlertTriangle className="size-3.5" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold",
                          alert.type === "lech" ? "bg-danger/15 text-danger" : "bg-amber-200/80 text-amber-900",
                        )}
                      >
                        {alert.typeLabel}
                      </span>
                      <span className="text-[11px] text-muted">{alert.invoiceKindLabel}</span>
                    </div>
                    <p className="mt-1 text-sm font-medium text-ink">{alert.message}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      {alert.sourceKindLabel} · {alert.partyName}
                    </p>
                    {alert.type === "lech" && alert.sourceAmount !== null ? (
                      <p className="mt-1.5 text-xs tabular-nums text-muted">
                        Nguồn {formatCount(alert.sourceAmount)} ₫
                        {" · "}
                        Hóa đơn {formatCount(alert.invoiceAmount)} ₫
                        {" · "}
                        <span className="font-semibold text-danger">
                          Chênh {alert.chenhLech !== null && alert.chenhLech > 0 ? "+" : ""}
                          {formatCount(alert.chenhLech ?? 0)} ₫
                        </span>
                      </p>
                    ) : null}
                    {alert.type === "thieu" && alert.sourceAmount !== null ? (
                      <p className="mt-1.5 text-xs tabular-nums text-muted">
                        Giá trị chứng từ {formatCount(alert.sourceAmount)} ₫
                      </p>
                    ) : null}
                  </div>
                  {canEdit ? (
                    <Button
                      type="button"
                      size="sm"
                      variant={alert.type === "thieu" ? "default" : "outline"}
                      className="shrink-0"
                      onClick={() => moThemTuCanhBao(alert)}
                    >
                      <Plus className="size-3.5" aria-hidden />
                      {alert.type === "thieu" ? "Thêm hóa đơn" : "Bổ sung HĐ"}
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {rows && rows.length > 0 ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-xl border border-line bg-white px-3 py-2.5 shadow-[var(--shadow-card)]">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Số hóa đơn</p>
            <p className="mt-0.5 text-lg font-semibold tabular-nums text-ink">{rows.length}</p>
          </div>
          <div className="rounded-xl border border-line bg-white px-3 py-2.5 shadow-[var(--shadow-card)]">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Trước thuế</p>
            <p className="mt-0.5 text-lg font-semibold tabular-nums text-ink">{formatCount(tongTruoc)} ₫</p>
          </div>
          <div className="rounded-xl border border-line bg-white px-3 py-2.5 shadow-[var(--shadow-card)]">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted">VAT</p>
            <p className="mt-0.5 text-lg font-semibold tabular-nums text-ink">{formatCount(tongVat)} ₫</p>
          </div>
          <div className="rounded-xl border border-line bg-white px-3 py-2.5 shadow-[var(--shadow-card)]">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Sau thuế</p>
            <p className="mt-0.5 text-lg font-semibold tabular-nums text-ink">{formatCount(tongSau)} ₫</p>
          </div>
        </div>
      ) : null}

      <div className={listPanelClass}>
        {!rows && !loi ? (
          <p className="px-4 py-10 text-center text-sm text-muted">Đang tải hóa đơn...</p>
        ) : rows && rows.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <FileText className="mx-auto size-9 text-muted/40" aria-hidden />
            <p className="mt-3 text-sm font-medium text-ink">Chưa có hóa đơn</p>
            <p className="mt-1 text-xs text-muted">Thêm hóa đơn đầu vào hoặc đầu ra của công trình.</p>
          </div>
        ) : rows ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-line bg-soft/80 text-muted">
                  <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Loại</th>
                  <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Số / Ký hiệu</th>
                  <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Ngày</th>
                  <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Đối tác</th>
                  <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Nguồn</th>
                  <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Nội dung</th>
                  <th className="h-11 px-3 text-right text-xs font-semibold uppercase tracking-wide">Sau thuế</th>
                  <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Đối chiếu</th>
                  {canEdit ? <th className="h-11 px-3 text-right text-xs font-semibold uppercase tracking-wide"> </th> : null}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-line bg-white hover:bg-soft/70">
                    <td className="px-3 py-3 align-middle">
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium",
                          row.kind === "dau_ra" ? "bg-sky-100 text-sky-800" : "bg-violet-100 text-violet-800",
                        )}
                      >
                        {row.kindLabel}
                      </span>
                      <span className="mt-1 block text-xs tabular-nums text-muted">{row.code}</span>
                    </td>
                    <td className="px-3 py-3 align-middle">
                      <span className="font-semibold tabular-nums text-ink">{row.invoiceNo}</span>
                      {row.series ? <span className="mt-0.5 block text-xs text-muted">{row.series}</span> : null}
                    </td>
                    <td className="px-3 py-3 align-middle tabular-nums text-muted">{ngay(row.issuedOn)}</td>
                    <td className="px-3 py-3 align-middle">
                      <span className="text-ink">{row.partyName}</span>
                      {row.partyKind ? (
                        <span className="mt-0.5 block text-xs text-muted">
                          {row.partyKind === "khach_hang" ? "Khách hàng" : "Đối tác"}
                        </span>
                      ) : null}
                    </td>
                    <td className="max-w-[12rem] px-3 py-3 align-middle">
                      {row.sourceLabel ? (
                        <>
                          <span className="line-clamp-1 text-ink">{row.sourceLabel}</span>
                          {row.sourceKindLabel ? (
                            <span className="mt-0.5 block text-xs text-muted">{row.sourceKindLabel}</span>
                          ) : null}
                        </>
                      ) : (
                        <span className="text-xs text-muted">Chưa gắn</span>
                      )}
                    </td>
                    <td className="max-w-[14rem] px-3 py-3 align-middle">
                      <span className="line-clamp-2 text-ink">{row.content}</span>
                    </td>
                    <td className="px-3 py-3 align-middle text-right font-semibold tabular-nums text-ink">
                      {formatCount(row.amountWithTax)}
                    </td>
                    <td className="px-3 py-3 align-middle">
                      <span className={cn("inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium", mauTrangThai(row.matchStatus))}>
                        {row.matchLabel}
                      </span>
                    </td>
                    {canEdit ? (
                      <td className="px-3 py-3 align-middle text-right">
                        <div className="inline-flex gap-1">
                          <Button type="button" size="sm" variant="outline" onClick={() => moSua(row)}>
                            <Pencil className="size-3.5" aria-hidden />
                          </Button>
                          <Button type="button" size="sm" variant="outline" onClick={() => setXoaRow(row)}>
                            <Trash2 className="size-3.5" aria-hidden />
                          </Button>
                        </div>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>

      <Sheet open={moForm} onOpenChange={setMoForm}>
        <SheetContent className="z-[60] sm:w-1/2 sm:max-w-none">
          <SheetHeader className="shrink-0 py-3">
            <SheetTitle>{suaId ? "Sửa hóa đơn" : "Thêm hóa đơn"}</SheetTitle>
          </SheetHeader>
          <div className="min-h-0 flex-1 space-y-2.5 overflow-visible px-5 py-3">
            {loiForm ? (
              <p className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">
                {loiForm}
              </p>
            ) : null}
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Field label="Loại">
                <select
                  className={selectClass}
                  value={form.kind}
                  onChange={(event) => {
                    const kind = event.target.value as InvoiceKind;
                    setForm((hien) => ({
                      ...hien,
                      kind,
                      // Đổi loại → bỏ nguồn cũ (đầu vào / đầu ra khác tập chứng từ).
                      sourceKind: "",
                      sourceId: "",
                      sourceLabel: "",
                    }));
                  }}
                >
                  {(Object.entries(invoiceKindLabel) as [InvoiceKind, string][]).map(([id, label]) => (
                    <option key={id} value={id}>{label}</option>
                  ))}
                </select>
              </Field>
              <Field label="Ngày hóa đơn">
                <NgayNhap
                  className={inputClass}
                  value={form.issuedOn}
                  onChange={(ymd) => setForm((hien) => ({ ...hien, issuedOn: ymd }))}
                />
              </Field>
              <Field label="Số hóa đơn">
                <input
                  className={inputClass}
                  value={form.invoiceNo}
                  onChange={(event) => setForm((hien) => ({ ...hien, invoiceNo: event.target.value }))}
                  placeholder="VD: 0000123"
                />
              </Field>
              <Field label="Ký hiệu">
                <input
                  className={inputClass}
                  value={form.series}
                  onChange={(event) => setForm((hien) => ({ ...hien, series: event.target.value }))}
                  placeholder="Không bắt buộc"
                />
              </Field>
            </div>
            <Field
              label="Chứng từ nguồn"
              hint={form.kind === "dau_ra"
                ? "Bắt buộc — chọn HĐ khách; hệ thống đổ sẵn tiền/VAT từ HĐ nếu có."
                : "Bắt buộc — chọn nguồn; hệ thống đổ sẵn tiền/VAT từ đơn hoặc HĐ nếu có."}
            >
              <SourceSearch
                projectId={projectId}
                invoiceKind={form.kind}
                sourceId={form.sourceId}
                sourceLabel={form.sourceLabel}
                onPick={(row) => {
                  if (!row) {
                    setForm((hien) => ({
                      ...hien,
                      sourceKind: "",
                      sourceId: "",
                      sourceLabel: "",
                    }));
                    return;
                  }
                  const hint = row.amountHint;
                  // Đổi nguồn → luôn cập nhật lại (có số thì đổ, không có thì xóa số cũ để khỏi lẫn).
                  setForm((hien) => ({
                    ...hien,
                    sourceKind: row.kind,
                    sourceId: row.id,
                    sourceLabel: row.label,
                    amountPreTax: hint && hint.amountPreTax > 0 ? String(hint.amountPreTax) : "",
                    vatAmount: hint ? String(Math.max(0, hint.vatAmount)) : "",
                    content: hint?.content?.trim() || "",
                  }));
                }}
              />
            </Field>
            <Field label="Nội dung">
              <input
                className={inputClass}
                value={form.content}
                onChange={(event) => setForm((hien) => ({ ...hien, content: event.target.value }))}
                placeholder="Nội dung trên hóa đơn"
              />
            </Field>
            <div className="grid gap-2.5 sm:grid-cols-3">
              <Field label="Trước thuế">
                <input
                  className={cn(inputClass, "text-right tabular-nums")}
                  inputMode="numeric"
                  value={soHien(form.amountPreTax)}
                  onChange={(event) => setForm((hien) => ({ ...hien, amountPreTax: digitsVnd(event.target.value) }))}
                />
              </Field>
              <Field label="VAT">
                <input
                  className={cn(inputClass, "text-right tabular-nums")}
                  inputMode="numeric"
                  value={soHien(form.vatAmount)}
                  onChange={(event) => setForm((hien) => ({ ...hien, vatAmount: digitsVnd(event.target.value) }))}
                />
              </Field>
              <div className="flex flex-col justify-end">
                <span className="mb-1.5 block text-sm font-medium text-ink">Sau thuế</span>
                <p className="flex h-10 items-center justify-end rounded-lg border border-dashed border-line bg-soft px-3 text-sm font-semibold tabular-nums text-ink">
                  {sauThue}
                </p>
              </div>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Field label="Đối chiếu">
                <select
                  className={selectClass}
                  value={form.matchStatus}
                  onChange={(event) => setForm((hien) => ({ ...hien, matchStatus: event.target.value as InvoiceMatchStatus }))}
                >
                  {(Object.entries(invoiceMatchLabel) as [InvoiceMatchStatus, string][]).map(([id, label]) => (
                    <option key={id} value={id}>{label}</option>
                  ))}
                </select>
              </Field>
              <Field label="Ghi chú">
                <input
                  className={inputClass}
                  value={form.note}
                  onChange={(event) => setForm((hien) => ({ ...hien, note: event.target.value }))}
                  placeholder="Không bắt buộc"
                />
              </Field>
            </div>
            {form.matchStatus === "lech" ? (
              <Field label="Lý do lệch">
                <input
                  className={inputClass}
                  value={form.matchNote}
                  onChange={(event) => setForm((hien) => ({ ...hien, matchNote: event.target.value }))}
                />
              </Field>
            ) : null}
          </div>
          <SheetFooter className="shrink-0 flex items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setMoForm(false)}>
              <X className="size-4" aria-hidden /> Đóng
            </Button>
            <Button type="button" disabled={dangLuu} onClick={() => void luu()}>
              {dangLuu ? "Đang lưu…" : "Lưu hóa đơn"}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <AlertDialog open={xoaRow !== null} onOpenChange={(open) => { if (!open) setXoaRow(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa hóa đơn?</AlertDialogTitle>
            <AlertDialogDescription>
              {xoaRow ? `Xóa ${xoaRow.code} · số ${xoaRow.invoiceNo}. Thao tác không hoàn tác.` : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <Button type="button" variant="outline" onClick={() => setXoaRow(null)}>Hủy</Button>
            <Button type="button" variant="destructive" disabled={dangXoa} onClick={() => void xacNhanXoa()}>
              {dangXoa ? "Đang xóa…" : "Xóa"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
