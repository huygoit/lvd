"use client";

import { Fragment, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown, FileDown, Truck } from "lucide-react";
import { callApi } from "@/shared/client/api";
import { formatStockQty } from "@/shared/catalog/stock";
import { Button } from "@/shared/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/shared/components/ui/sheet";
import { cn } from "@/shared/lib/cn";
import { formatVnd } from "@/shared/lib/money";

type DeliveryLine = {
  id: string;
  code: string;
  name: string;
  unit: string;
  documentQty: number;
  receivedQty: number;
  receiveReason: string;
};

type Delivery = {
  id: string;
  code: string;
  status: string;
  statusLabel: string;
  projectId: string;
  occurredAt: string;
  destinationLabel: string;
  shipperName: string;
  receiverName: string;
  carrierName: string;
  freightAmount: number | null;
  lineCount: number;
  lines: DeliveryLine[];
};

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

/** Lịch sử các đợt giao xuất từ kho công ty. */
export function StockShipHistory({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [deliveries, setDeliveries] = useState<Delivery[] | null>(null);
  const [loi, setLoi] = useState("");
  const [phieuMoId, setPhieuMoId] = useState("");

  useEffect(() => {
    if (!open) return;
    const huy = new AbortController();
    setDeliveries(null);
    setLoi("");
    setPhieuMoId("");
    callApi<{ deliveries: Delivery[] }>("/api/kho/giao/lich-su", { signal: huy.signal })
      .then((data) => {
        if (!huy.signal.aborted) setDeliveries(data.deliveries);
      })
      .catch((caught: unknown) => {
        if (!huy.signal.aborted) setLoi(caught instanceof Error ? caught.message : "Không tải được lịch sử giao hàng.");
      });
    return () => huy.abort();
  }, [open]);

  return (
    <Sheet open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <SheetContent className="z-[60] sm:w-[980px] sm:max-w-none">
        <SheetHeader>
          <SheetTitle>Lịch sử giao hàng</SheetTitle>
          <SheetDescription>Các đợt xuất từ kho công ty: đến công trình, đến xưởng, hoặc trả nhà cung cấp.</SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {loi ? <p role="alert" className="rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">{loi}</p> : null}
          {!deliveries && !loi ? <p className="text-sm text-muted">Đang tải lịch sử giao hàng...</p> : null}
          {deliveries && deliveries.length === 0 ? (
            <div className="px-4 py-12 text-center">
              <Truck className="mx-auto size-9 text-muted/40" aria-hidden />
              <p className="mt-3 text-sm font-medium text-ink">Chưa có đợt giao từ kho</p>
              <p className="mt-1 text-xs text-muted">Bấm «Giao hàng» để tạo phiếu xuất kho.</p>
            </div>
          ) : null}
          {deliveries && deliveries.length > 0 ? (
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full min-w-[920px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-line bg-soft/80 text-muted">
                    <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Mã giao hàng</th>
                    <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Nơi đến</th>
                    <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Người giao</th>
                    <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Người nhận</th>
                    <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Thời gian</th>
                    <th className="h-11 px-3 text-center text-xs font-semibold uppercase tracking-wide">Biên bản</th>
                  </tr>
                </thead>
                <tbody>
                  {deliveries.map((phieu) => {
                    const moLuoi = phieuMoId === phieu.id;
                    const nguoiNhan = phieu.receiverName || (phieu.status === "cho_nhan" ? "Chưa nhận" : "—");
                    return (
                      <Fragment key={phieu.id}>
                        <tr
                          className={cn("cursor-pointer border-b border-line", moLuoi ? "bg-primary/[0.04]" : "bg-white hover:bg-soft/70")}
                          onClick={() => setPhieuMoId(moLuoi ? "" : phieu.id)}
                          aria-expanded={moLuoi}
                        >
                          <td className="px-3 py-3 align-middle">
                            <div className="space-y-1.5">
                              <span className="block font-semibold tabular-nums text-ink">{phieu.code}</span>
                              <span className={cn(
                                "inline-flex w-fit items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-medium",
                                phieu.status === "da_nhan" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800",
                              )}>
                                {phieu.statusLabel}
                                <ChevronDown className={cn("size-3 opacity-70 transition", moLuoi && "rotate-180")} aria-hidden />
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-3 align-middle text-ink">
                            <span className="block">{phieu.destinationLabel}</span>
                            {phieu.carrierName ? <span className="mt-1 block text-xs text-muted">Xe: {phieu.carrierName}</span> : null}
                            {phieu.freightAmount != null ? <span className="block text-xs tabular-nums text-muted">Cước {formatVnd(phieu.freightAmount)}</span> : null}
                          </td>
                          <td className="px-3 py-3 align-middle text-ink">{phieu.shipperName || "—"}</td>
                          <td className="px-3 py-3 align-middle text-ink">{nguoiNhan}</td>
                          <td className="px-3 py-3 align-middle tabular-nums text-muted">{gioLichSu(phieu.occurredAt)}</td>
                          <td className="px-3 py-3 align-middle text-center" onClick={(event) => event.stopPropagation()}>
                            <Button type="button" size="sm" variant="outline" className="gap-1.5 whitespace-nowrap" asChild>
                              <Link
                                href={`/in/kho/giao-hang/${encodeURIComponent(phieu.id)}`}
                                target="_blank"
                                rel="noreferrer"
                                title="Tải biên bản bàn giao PDF"
                              >
                                <FileDown className="size-3.5" aria-hidden />
                                Tải biên bản
                              </Link>
                            </Button>
                          </td>
                        </tr>
                        {moLuoi ? (
                          <tr className="border-b border-line bg-soft/50">
                            <td colSpan={6} className="px-3 py-3">
                              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Chi tiết vật tư giao · {phieu.lineCount} dòng</p>
                              <div className="overflow-hidden rounded-xl border border-line bg-white">
                                <table className="w-full text-sm">
                                  <thead>
                                    <tr className="border-b border-line bg-soft text-muted">
                                      <th className="h-9 px-2.5 text-left text-xs font-medium">Mã VT</th>
                                      <th className="h-9 px-2.5 text-left text-xs font-medium">Vật tư</th>
                                      <th className="h-9 px-2.5 text-right text-xs font-medium">SL giao</th>
                                      <th className="h-9 px-2.5 text-right text-xs font-medium">SL nhận</th>
                                      <th className="h-9 px-2.5 text-left text-xs font-medium">ĐVT</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {phieu.lines.map((dong) => (
                                      <tr key={dong.id} className="border-b border-line last:border-0">
                                        <td className="px-2.5 py-2 tabular-nums text-muted">{dong.code}</td>
                                        <td className="px-2.5 py-2 text-ink">
                                          <span className="font-medium">{dong.name}</span>
                                          {phieu.status === "da_nhan" && dong.receivedQty < dong.documentQty && dong.receiveReason ? (
                                            <span className="mt-0.5 block text-xs text-amber-800">Lý do nhận thiếu: {dong.receiveReason}</span>
                                          ) : null}
                                        </td>
                                        <td className="px-2.5 py-2 text-right tabular-nums">{formatStockQty(dong.documentQty)}</td>
                                        <td className="px-2.5 py-2 text-right tabular-nums">{phieu.status === "da_nhan" ? formatStockQty(dong.receivedQty) : "—"}</td>
                                        <td className="px-2.5 py-2 text-muted">{dong.unit}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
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
        <div className="flex justify-end border-t border-line px-5 py-3">
          <Button type="button" variant="outline" onClick={onClose}>Đóng</Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
