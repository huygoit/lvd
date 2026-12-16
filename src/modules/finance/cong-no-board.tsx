"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Building2, Receipt, Search, Users } from "lucide-react";
import { listPanelClass } from "@/shared/components/action-badge";
import { inputClass } from "@/shared/components/controls";
import { cn } from "@/shared/lib/cn";
import { formatCount, formatVnd } from "@/shared/lib/money";
import { routes } from "@/shared/config/routes";
import type { CongNoRow, CongNoSide } from "@/modules/finance/cong-no";

type Loc = "tat_ca" | CongNoSide;

type Props = {
  rows: CongNoRow[];
  tongPhaiThu: number;
  tongPhaiTra: number;
  soPhaiThu: number;
  soPhaiTra: number;
};

export function CongNoBoard({ rows, tongPhaiThu, tongPhaiTra, soPhaiThu, soPhaiTra }: Props) {
  const [loc, setLoc] = useState<Loc>("tat_ca");
  const [q, setQ] = useState("");
  const [chiConLai, setChiConLai] = useState(true);

  const locRows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    // Chỉ lọc chữ khi đủ ≥3 ký tự — tránh lọc nhầm khi gõ dở.
    const dangTim = needle.length >= 3;
    return rows.filter((row) => {
      if (loc !== "tat_ca" && row.side !== loc) return false;
      if (chiConLai && row.conLai <= 0) return false;
      if (!dangTim) return true;
      return `${row.partyName} ${row.partyCode} ${row.projectName} ${row.projectCode} ${row.sourceCode} ${row.sourceLabel}`
        .toLowerCase()
        .includes(needle);
    });
  }, [rows, loc, q, chiConLai]);

  const tongThuLoc = locRows.filter((r) => r.side === "phai_thu").reduce((t, r) => t + Math.max(0, r.conLai), 0);
  const tongTraLoc = locRows.filter((r) => r.side === "phai_tra").reduce((t, r) => t + Math.max(0, r.conLai), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Công nợ</h1>
          <p className="mt-1 text-sm text-muted">
            Công nợ thực tế theo hợp đồng / đơn hàng và đã thu · đã chi — không lấy từ hóa đơn.
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <TheSo
          icon={ArrowDownLeft}
          nhan="Còn phải thu"
          giaTri={formatVnd(tongPhaiThu)}
          phu={`${soPhaiThu} chứng từ còn nợ`}
          mau="text-primary"
          nen="bg-primary/10 text-primary"
        />
        <TheSo
          icon={ArrowUpRight}
          nhan="Còn phải trả"
          giaTri={formatVnd(tongPhaiTra)}
          phu={`${soPhaiTra} chứng từ còn nợ`}
          mau="text-[#c2410c]"
          nen="bg-[#fff4e8] text-[#c2410c]"
        />
        <TheSo
          icon={Users}
          nhan="Đang xem"
          giaTri={formatCount(locRows.length)}
          phu={chiConLai ? "Chỉ dòng còn nợ" : "Gồm cả đã tất toán"}
          mau="text-ink"
          nen="bg-soft text-muted"
        />
        <TheSo
          icon={Receipt}
          nhan="Lọc hiện tại"
          giaTri={loc === "phai_tra" ? formatVnd(tongTraLoc) : loc === "phai_thu" ? formatVnd(tongThuLoc) : formatVnd(tongThuLoc + tongTraLoc)}
          phu={loc === "tat_ca" ? "Thu + trả (còn lại)" : loc === "phai_thu" ? "Phải thu còn lại" : "Phải trả còn lại"}
          mau="text-ink"
          nen="bg-soft text-muted"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-xl border border-line bg-soft/60 p-1">
          {([
            ["tat_ca", "Tất cả"],
            ["phai_thu", "Phải thu"],
            ["phai_tra", "Phải trả"],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setLoc(id)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-sm font-medium",
                loc === id ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={chiConLai}
              onChange={(event) => setChiConLai(event.target.checked)}
              className="size-4 rounded border-line"
            />
            Chỉ còn nợ
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <input
              className={cn(inputClass, "w-64 pl-9")}
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Tìm khách, NCC, CT, mã…"
            />
          </div>
        </div>
      </div>

      <div className={listPanelClass}>
        {locRows.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <Receipt className="mx-auto size-9 text-muted/40" aria-hidden />
            <p className="mt-3 text-sm font-medium text-ink">Không có dòng công nợ phù hợp</p>
            <p className="mt-1 text-xs text-muted">
              {loc === "phai_thu"
                ? "Chưa có hợp đồng khách có giá trị còn nợ theo bộ lọc hiện tại."
                : loc === "phai_tra"
                  ? "Chưa có đơn / gia công / vận chuyển còn nợ theo bộ lọc hiện tại."
                  : "Chưa có chứng từ gốc có giá trị còn nợ theo bộ lọc hiện tại."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1080px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-line bg-soft/80 text-muted">
                  <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Loại</th>
                  <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Đối tượng</th>
                  <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Công trình</th>
                  <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Chứng từ gốc</th>
                  <th className="h-11 px-3 text-right text-xs font-semibold uppercase tracking-wide">Giá trị gốc</th>
                  <th className="h-11 px-3 text-right text-xs font-semibold uppercase tracking-wide">
                    {loc === "phai_thu" ? "Đã thu" : loc === "phai_tra" ? "Đã chi" : "Đã thu / Đã chi"}
                  </th>
                  <th className="h-11 px-3 text-right text-xs font-semibold uppercase tracking-wide">Còn lại</th>
                </tr>
              </thead>
              <tbody>
                {locRows.map((row) => (
                  <tr key={row.id} className="border-b border-line bg-white hover:bg-soft/70">
                    <td className="px-3 py-3 align-middle">
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold",
                          row.side === "phai_thu" ? "bg-sky-100 text-sky-800" : "bg-amber-100 text-amber-900",
                        )}
                      >
                        {row.sideLabel}
                      </span>
                    </td>
                    <td className="px-3 py-3 align-middle">
                      <span className="font-medium text-ink">{row.partyName}</span>
                      <span className="mt-0.5 block text-xs text-muted">
                        {row.partyKindLabel}
                        {row.partyCode ? ` · ${row.partyCode}` : ""}
                      </span>
                    </td>
                    <td className="px-3 py-3 align-middle">
                      <Link
                        href={`${routes.projects}?mo=xem&ho-so=${encodeURIComponent(row.projectId)}`}
                        className="font-medium text-primary hover:underline"
                      >
                        {row.projectName}
                      </Link>
                      <span className="mt-0.5 block text-xs tabular-nums text-muted">{row.projectCode}</span>
                    </td>
                    <td className="px-3 py-3 align-middle">
                      <span className="text-ink">{row.sourceLabel}</span>
                      <span className="mt-0.5 block text-xs text-muted">
                        {row.sourceKindLabel} · {row.sourceCode}
                      </span>
                    </td>
                    <td className="px-3 py-3 align-middle text-right tabular-nums text-ink">{formatCount(row.goc)}</td>
                    <td className="px-3 py-3 align-middle text-right tabular-nums text-muted">{formatCount(row.daThanhToan)}</td>
                    <td
                      className={cn(
                        "px-3 py-3 align-middle text-right font-semibold tabular-nums",
                        row.conLai > 0
                          ? row.side === "phai_thu"
                            ? "text-primary"
                            : "text-[#c2410c]"
                          : row.conLai < 0
                            ? "text-success"
                            : "text-muted",
                      )}
                    >
                      {formatCount(row.conLai)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function TheSo({
  icon: Icon,
  nhan,
  giaTri,
  phu,
  mau,
  nen,
}: {
  icon: typeof Building2;
  nhan: string;
  giaTri: string;
  phu: string;
  mau: string;
  nen: string;
}) {
  return (
    <div className="rounded-2xl border border-line bg-white px-4 py-3.5 shadow-[var(--shadow-card)]">
      <div className="flex items-start gap-3">
        <span className={cn("grid size-9 place-items-center rounded-xl", nen)}>
          <Icon className="size-4" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted">{nhan}</p>
          <p className={cn("mt-0.5 text-lg font-semibold tabular-nums", mau)}>{giaTri}</p>
          <p className="mt-0.5 text-xs text-muted">{phu}</p>
        </div>
      </div>
    </div>
  );
}
