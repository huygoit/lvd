"use client";

import { Fragment, useEffect, useState } from "react";
import { ChevronDown, FileDown, Images, Plus, Truck } from "lucide-react";
import { callApi } from "@/shared/client/api";
import { listPanelClass } from "@/shared/components/action-badge";
import { ChungTuSlide, type ChungTuAnh } from "@/shared/components/chung-tu-slide";
import { Button } from "@/shared/components/ui/button";
import { Sheet, SheetContent } from "@/shared/components/ui/sheet";
import { formatStockQty } from "@/shared/catalog/stock";
import { cn } from "@/shared/lib/cn";
import { formatCount, formatVnd } from "@/shared/lib/money";
import { ProjectShip } from "@/modules/projects/project-ship";

type DeliveryLine = {
  id: string;
  code: string;
  name: string;
  groupName: string;
  unit: string;
  lengthMm: number;
  documentQty: number;
  receivedQty: number;
  amount: number;
};

type Delivery = {
  id: string;
  code: string;
  status: string;
  statusLabel: string;
  orderId: string;
  orderCode: string;
  note: string;
  occurredAt: string;
  destinationLabel: string;
  shipperName: string;
  receiverName: string;
  supplierName: string;
  carrierName: string;
  freightAmount: number | null;
  lineCount: number;
  amount: number;
  photos: ChungTuAnh[];
  lines: DeliveryLine[];
};

type Bundle = {
  projectId: string;
  projectName: string;
  deliveries: Delivery[];
};

type XemChungTu = { code: string; photos: ChungTuAnh[]; index: number };

function gioLichSu(iso: string) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  });
}

/** Tab Vận chuyển công trình: lịch sử giao hàng + thêm đợt giao. */
export function ProjectTransport({
  projectId,
  canEdit,
}: {
  projectId: string;
  canEdit: boolean;
}) {
  const [bundle, setBundle] = useState<Bundle | null>(null);
  const [loi, setLoi] = useState("");
  const [phieuMoId, setPhieuMoId] = useState("");
  const [xemChungTu, setXemChungTu] = useState<XemChungTu | null>(null);
  const [moGiao, setMoGiao] = useState(false);
  const [phienGiao, setPhienGiao] = useState(0);

  function tai() {
    callApi<Bundle>(`/api/cong-trinh/${projectId}/lich-su-giao`)
      .then((data) => {
        setBundle(data);
        setLoi("");
      })
      .catch((caught: unknown) => setLoi(caught instanceof Error ? caught.message : "Không tải được lịch sử giao hàng."));
  }

  useEffect(() => {
    const huy = new AbortController();
    callApi<Bundle>(`/api/cong-trinh/${projectId}/lich-su-giao`, { signal: huy.signal })
      .then((data) => {
        if (huy.signal.aborted) return;
        setBundle(data);
        setLoi("");
        setPhieuMoId("");
      })
      .catch((caught: unknown) => {
        if (huy.signal.aborted) return;
        setLoi(caught instanceof Error ? caught.message : "Không tải được lịch sử giao hàng.");
      });
    return () => huy.abort();
  }, [projectId]);

  const deliveries = bundle?.deliveries ?? [];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Các đợt giao hàng của công trình — đồng bộ từ lịch sử giao trên đơn mua vật tư.</p>
        {canEdit ? (
          <Button
            type="button"
            onClick={() => {
              setPhienGiao((n) => n + 1);
              setMoGiao(true);
            }}
          >
            <Plus className="size-4" aria-hidden /> Thêm đợt giao hàng
          </Button>
        ) : null}
      </div>

      {loi ? (
        <p className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">
          {loi}
        </p>
      ) : null}

      {bundle && deliveries.length > 0 ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-xl border border-line bg-white px-3 py-2.5 shadow-[var(--shadow-card)]">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Số đợt giao</p>
            <p className="mt-0.5 text-lg font-semibold tabular-nums text-ink">{deliveries.length}</p>
          </div>
          <div className="rounded-xl border border-line bg-white px-3 py-2.5 shadow-[var(--shadow-card)]">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Đã nhận</p>
            <p className="mt-0.5 text-lg font-semibold tabular-nums text-emerald-700">
              {deliveries.filter((item) => item.status === "da_nhan").length}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-white px-3 py-2.5 shadow-[var(--shadow-card)]">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Tổng giá trị giao</p>
            <p className="mt-0.5 text-lg font-semibold tabular-nums text-ink">
              {formatCount(deliveries.reduce((tong, item) => tong + item.amount, 0))} ₫
            </p>
          </div>
          <div className="rounded-xl border border-line bg-white px-3 py-2.5 shadow-[var(--shadow-card)]">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Tổng cước</p>
            <p className="mt-0.5 text-lg font-semibold tabular-nums text-ink">
              {formatVnd(deliveries.reduce((tong, item) => tong + (item.freightAmount ?? 0), 0))}
            </p>
          </div>
        </div>
      ) : null}

      <div className={listPanelClass}>
        {!bundle && !loi ? (
          <p className="px-4 py-10 text-center text-sm text-muted">Đang tải lịch sử giao hàng...</p>
        ) : deliveries.length === 0 && !loi ? (
          <div className="px-4 py-12 text-center">
            <Truck className="mx-auto size-9 text-muted/40" aria-hidden />
            <p className="mt-3 text-sm font-medium text-ink">Chưa có đợt giao hàng</p>
            <p className="mt-1 text-xs text-muted">Bấm «Thêm đợt giao hàng» hoặc giao từ tab Mua vật tư.</p>
          </div>
        ) : deliveries.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-line bg-soft/80 text-muted">
                  <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Mã giao hàng</th>
                  <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Đơn đặt hàng</th>
                  <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Người giao</th>
                  <th className="h-11 min-w-[10rem] max-w-[14rem] px-3 text-left text-xs font-semibold uppercase tracking-wide">Nơi đến</th>
                  <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Người nhận</th>
                  <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Thời gian</th>
                  <th className="h-11 px-3 text-right text-xs font-semibold uppercase tracking-wide">Tổng giá trị</th>
                  <th className="h-11 px-3 text-center text-xs font-semibold uppercase tracking-wide">Chứng từ</th>
                  <th className="h-11 px-3 text-center text-xs font-semibold uppercase tracking-wide">Biên bản</th>
                </tr>
              </thead>
              <tbody>
                {deliveries.map((phieu) => {
                  const moLuoi = phieuMoId === phieu.id;
                  const nguoiNhan = phieu.receiverName || (phieu.status === "cho_nhan" ? "Chưa nhận" : "—");
                  const anh = phieu.photos ?? [];
                  const hrefPdf = `/in/giao-hang/${encodeURIComponent(projectId)}/${encodeURIComponent(phieu.id)}`;
                  return (
                    <Fragment key={phieu.id}>
                      <tr
                        className={cn(
                          "cursor-pointer border-b border-line transition-colors",
                          moLuoi ? "bg-primary/[0.04]" : "bg-white hover:bg-soft/70",
                        )}
                        onClick={() => setPhieuMoId(moLuoi ? "" : phieu.id)}
                        aria-expanded={moLuoi}
                      >
                        <td className="px-3 py-3 align-middle">
                          <div className="space-y-1.5">
                            <span className="block font-semibold tabular-nums text-ink">{phieu.code}</span>
                            <span
                              className={cn(
                                "inline-flex w-fit items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-medium",
                                phieu.status === "da_nhan" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800",
                              )}
                            >
                              {phieu.statusLabel}
                              <ChevronDown className={cn("size-3 opacity-70 transition", moLuoi && "rotate-180")} aria-hidden />
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-3 align-middle">
                          <span className="inline-flex items-center rounded-lg border border-line bg-soft px-2.5 py-1 text-xs font-semibold tabular-nums text-ink">
                            {phieu.orderCode}
                          </span>
                        </td>
                        <td className="px-3 py-3 align-middle text-ink">{phieu.shipperName || "—"}</td>
                        <td className="min-w-[10rem] max-w-[14rem] px-3 py-3 align-middle">
                          <span className="block whitespace-normal break-words leading-5 text-ink">{phieu.destinationLabel}</span>
                          {phieu.carrierName ? <span className="mt-1 block text-xs text-muted">Xe: {phieu.carrierName}</span> : null}
                          {phieu.freightAmount != null ? (
                            <span className="block text-xs tabular-nums text-muted">Cước {formatVnd(phieu.freightAmount)}</span>
                          ) : null}
                        </td>
                        <td className="px-3 py-3 align-middle text-ink">{nguoiNhan}</td>
                        <td className="px-3 py-3 align-middle tabular-nums text-muted">{gioLichSu(phieu.occurredAt)}</td>
                        <td className="px-3 py-3 align-middle text-right font-semibold tabular-nums text-ink">{formatCount(phieu.amount)}</td>
                        <td className="px-3 py-3 align-middle text-center" onClick={(event) => event.stopPropagation()}>
                          {anh.length === 0 ? (
                            <span className="text-xs text-muted">—</span>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="gap-1.5"
                              onClick={() => setXemChungTu({ code: phieu.code, photos: anh, index: 0 })}
                            >
                              <Images className="size-3.5" aria-hidden />
                              Xem
                              <span className="tabular-nums text-muted">({anh.length})</span>
                            </Button>
                          )}
                        </td>
                        <td className="px-3 py-3 align-middle text-center" onClick={(event) => event.stopPropagation()}>
                          <a
                            href={hrefPdf}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-line bg-white px-2 py-1.5 text-xs font-medium text-ink hover:border-primary hover:text-primary"
                            title="Tải biên bản bàn giao PDF"
                          >
                            <FileDown className="size-3.5" aria-hidden />
                            PDF
                          </a>
                        </td>
                      </tr>
                      {moLuoi ? (
                        <tr className="border-b border-line bg-soft/50">
                          <td colSpan={9} className="p-0">
                            <div className="border-t border-line/70 space-y-3 px-3 py-3">
                              <div className="flex flex-wrap items-center justify-end gap-2">
                                <a
                                  href={hrefPdf}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs font-semibold text-ink hover:border-primary hover:text-primary"
                                >
                                  <FileDown className="size-3.5" aria-hidden />
                                  Tải biên bản bàn giao
                                </a>
                              </div>
                              {phieu.note && phieu.lines.length === 0 ? (
                                <div className="rounded-xl border border-line bg-white px-3 py-3">
                                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">Nội dung</p>
                                  <p className="mt-1 whitespace-pre-wrap text-sm text-ink">{phieu.note}</p>
                                </div>
                              ) : (
                              <>
                              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                <p className="text-xs font-semibold uppercase tracking-wide text-muted">Chi tiết vật tư giao</p>
                                <p className="text-xs text-muted">{phieu.lineCount} dòng</p>
                              </div>
                              {phieu.lines.length === 0 ? (
                                <p className="rounded-xl border border-dashed border-line bg-white px-3 py-4 text-center text-sm text-muted">
                                  Phiếu không có dòng vật tư.
                                </p>
                              ) : (
                                <div className="overflow-hidden rounded-xl border border-line bg-white">
                                  <table className="w-full min-w-[700px] text-sm">
                                    <thead>
                                      <tr className="border-b border-line bg-soft text-muted">
                                        <th className="h-9 px-2.5 text-left text-xs font-medium">Mã VT</th>
                                        <th className="h-9 px-2.5 text-left text-xs font-medium">Vật tư</th>
                                        <th className="h-9 px-2.5 text-left text-xs font-medium">Loại</th>
                                        <th className="h-9 px-2.5 text-right text-xs font-medium tabular-nums">SL giao</th>
                                        <th className="h-9 px-2.5 text-right text-xs font-medium tabular-nums">SL nhận</th>
                                        <th className="h-9 px-2.5 text-left text-xs font-medium">ĐVT</th>
                                        <th className="h-9 px-2.5 text-right text-xs font-medium tabular-nums">Thành tiền</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {phieu.lines.map((dong) => (
                                        <tr key={dong.id} className="border-b border-line last:border-0">
                                          <td className="px-2.5 py-2 align-top tabular-nums text-muted">{dong.code}</td>
                                          <td className="px-2.5 py-2 align-top text-ink">
                                            <span className="font-medium">{dong.name}</span>
                                            {dong.lengthMm ? (
                                              <span className="mt-0.5 block text-xs text-muted">
                                                Dài {(Math.round(dong.lengthMm / 10) / 100).toString().replace(".", ",")} m
                                              </span>
                                            ) : null}
                                          </td>
                                          <td className="px-2.5 py-2 align-top text-muted">{dong.groupName || "—"}</td>
                                          <td className="px-2.5 py-2 align-top text-right tabular-nums text-ink">
                                            {formatStockQty(dong.documentQty)}
                                          </td>
                                          <td className="px-2.5 py-2 align-top text-right tabular-nums text-ink">
                                            {phieu.status === "da_nhan" ? formatStockQty(dong.receivedQty) : "—"}
                                          </td>
                                          <td className="px-2.5 py-2 align-top text-muted">{dong.unit}</td>
                                          <td className="px-2.5 py-2 align-top text-right font-medium tabular-nums text-ink">
                                            {formatCount(dong.amount)}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                              </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>

      <ProjectShip
        key={phienGiao}
        projectId={projectId}
        open={moGiao}
        chonDon
        onClose={() => setMoGiao(false)}
        onDone={() => {
          setMoGiao(false);
          tai();
        }}
      />

      <Sheet open={xemChungTu !== null} onOpenChange={(open) => { if (!open) setXemChungTu(null); }}>
        <SheetContent className="z-[70] flex w-full flex-col gap-0 border-0 bg-slate-950 p-0 text-white sm:max-w-3xl">
          {xemChungTu ? (
            <ChungTuSlide
              code={xemChungTu.code}
              photos={xemChungTu.photos}
              index={xemChungTu.index}
              onIndex={(index) => setXemChungTu((hien) => (hien ? { ...hien, index } : hien))}
              onStep={(delta) =>
                setXemChungTu((hien) => {
                  if (!hien || hien.photos.length < 2) return hien;
                  const n = hien.photos.length;
                  return { ...hien, index: (hien.index + delta + n) % n };
                })
              }
            />
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}
