"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { callApi } from "@/shared/client/api";
import { ContractPaymentsPanel } from "@/modules/contracts/contract-payments-sheet";

type HopDong = { id: string; code: string; name: string };

/** Đợt thu của các hợp đồng thuộc công trình — cùng dữ liệu với màn hợp đồng. */
export function ProjectContractPayments({ projectId, canEdit }: { projectId: string; canEdit: boolean }) {
  const [tai, setTai] = useState<{ id: string; rows: HopDong[] | null; loi: string } | null>(null);
  const khop = tai?.id === projectId ? tai : null;

  useEffect(() => {
    const huy = new AbortController();
    callApi<{ rows: HopDong[] }>(`/api/hop-dong?cong-trinh=${encodeURIComponent(projectId)}`, { signal: huy.signal })
      .then((data) => {
        if (!huy.signal.aborted) setTai({ id: projectId, rows: data.rows, loi: "" });
      })
      .catch((error: unknown) => {
        if (huy.signal.aborted) return;
        setTai({
          id: projectId,
          rows: null,
          loi: error instanceof Error ? error.message : "Không tải được hợp đồng.",
        });
      });
    return () => huy.abort();
  }, [projectId]);

  if (!khop || (khop.rows === null && !khop.loi)) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted">
        <Loader2 className="size-4 animate-spin" aria-hidden /> Đang tải đợt thanh toán…
      </p>
    );
  }

  if (khop.loi) {
    return (
      <p className="text-sm text-danger" role="alert">
        {khop.loi}
      </p>
    );
  }

  if (!khop.rows?.length) {
    return (
      <section className="rounded-xl border border-dashed border-line bg-soft px-4 py-16 text-center">
        <p className="text-sm text-muted">Công trình chưa có hợp đồng nên chưa có đợt thanh toán.</p>
      </section>
    );
  }

  return (
    <div className="space-y-8">
      {khop.rows.map((hop) => (
        <section key={hop.id} className="space-y-3">
          <div>
            <h3 className="text-base font-semibold text-ink">{hop.code}</h3>
            <p className="text-sm text-muted">{hop.name || "Chưa đặt tên"}</p>
          </div>
          <ContractPaymentsPanel key={hop.id} contractId={hop.id} canEdit={canEdit} lap />
        </section>
      ))}
    </div>
  );
}
