"use client";

import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { callApi } from "@/shared/client/api";
import { cn } from "@/shared/lib/cn";

type GiaiDoan = {
  key: string;
  nhan: string;
  nguon: string;
  trongSo: number;
  tyLe: number;
  diem: number;
};

type TienDo = {
  projectId: string;
  percent: number;
  giaiDoan: GiaiDoan[];
};

function hienPhanTram(value: number) {
  return `${Math.round(value)}%`;
}

function hienTyLeGiaiDoan(tyLe: number) {
  return hienPhanTram(tyLe * 100);
}

/** Thanh tiến độ gọn (danh sách / header). */
export function ProjectProgress({
  percent,
  large = false,
}: {
  percent: number;
  large?: boolean;
}) {
  const anToan = Number.isFinite(percent) ? Math.max(0, Math.min(100, percent)) : 0;
  return (
    <div className={large ? "max-w-md" : "min-w-[180px]"}>
      <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
        <span className="font-medium text-ink">Tiến độ</span>
        <span className="font-semibold tabular-nums text-primary">{hienPhanTram(anToan)}</span>
      </div>
      <div
        className={large ? "h-2.5 overflow-hidden rounded-full bg-white/80" : "h-2 overflow-hidden rounded-full bg-soft"}
        role="progressbar"
        aria-valuenow={anToan}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Tiến độ công trình"
      >
        <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${anToan}%` }} />
      </div>
    </div>
  );
}

/** Khối tiến độ trên tab Tổng quan — mặc định gọn, bấm mới xem từng giai đoạn. */
export function ProjectProgressPanel({ projectId }: { projectId: string }) {
  const [data, setData] = useState<TienDo | null>(null);
  const [moChiTiet, setMoChiTiet] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setMoChiTiet(false);
    setError("");
    const huy = new AbortController();
    callApi<TienDo>(`/api/cong-trinh/${projectId}/tien-do`, { signal: huy.signal })
      .then((row) => {
        if (!huy.signal.aborted) setData(row);
      })
      .catch((caught: unknown) => {
        if (huy.signal.aborted) return;
        setError(caught instanceof Error ? caught.message : "Không tải được tiến độ.");
      });
    return () => huy.abort();
  }, [projectId]);

  return (
    <section className="rounded-xl border border-line bg-white shadow-[var(--shadow-card)]">
      <button
        type="button"
        className="flex w-full items-start gap-3 p-4 text-left hover:bg-soft/40"
        aria-expanded={moChiTiet}
        onClick={() => setMoChiTiet((hien) => !hien)}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">Tiến độ công trình</h2>
            {data ? (
              <span className="text-xl font-semibold tabular-nums text-primary">{hienPhanTram(data.percent)}</span>
            ) : (
              <span className="text-sm text-muted">…</span>
            )}
          </div>
          {data ? (
            <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-soft">
              <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, data.percent)}%` }} />
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted">Đang tải tiến độ…</p>
          )}
          <p className="mt-2 text-xs text-muted">
            {moChiTiet ? "Thu gọn chi tiết giai đoạn" : "Bấm để xem chi tiết từng giai đoạn"}
          </p>
        </div>
        <ChevronDown
          className={cn("mt-1 size-4 shrink-0 text-muted transition-transform", moChiTiet && "rotate-180")}
          aria-hidden
        />
      </button>

      {error ? (
        <p className="border-t border-line px-4 py-3 text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}

      {moChiTiet && data ? (
        <ul className="space-y-2 border-t border-line px-4 pb-4 pt-3">
          {data.giaiDoan.map((row) => (
            <li key={row.key} className="rounded-lg border border-line/80 bg-soft/40 px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-ink">{row.nhan}</p>
                  <p className="text-xs text-muted">
                    Trọng số {row.trongSo}% · Nguồn: {row.nguon}
                  </p>
                </div>
                <div className="text-right tabular-nums">
                  <p className="font-semibold text-ink">{hienTyLeGiaiDoan(row.tyLe)}</p>
                    <p className="text-xs text-muted">+{hienPhanTram(row.diem)}</p>
                </div>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white">
                <div
                  className={cn("h-full rounded-full", row.tyLe >= 1 ? "bg-emerald-500" : "bg-primary/80")}
                  style={{ width: `${Math.min(100, row.tyLe * 100)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
