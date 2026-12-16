"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, FileDown, Scale, Search, Wallet } from "lucide-react";
import { listPanelClass } from "@/shared/components/action-badge";
import { inputClass } from "@/shared/components/controls";
import { cn } from "@/shared/lib/cn";
import { formatCount, formatVnd } from "@/shared/lib/money";
import { routes } from "@/shared/config/routes";
import type { ThuChiRow, ThuChiSide } from "@/modules/finance/thu-chi";

type Loc = "tat_ca" | ThuChiSide;

type Props = {
  rows: ThuChiRow[];
  tongThu: number;
  tongChi: number;
  chenLech: number;
  soThu: number;
  soChi: number;
};

function hienNgay(ngay: string) {
  if (!ngay || ngay.length < 10) return "—";
  const [y, m, d] = ngay.slice(0, 10).split("-");
  if (!y || !m || !d) return ngay;
  return `${d}/${m}/${y}`;
}

export function ThuChiBoard({ rows, tongThu, tongChi, chenLech, soThu, soChi }: Props) {
  const [loc, setLoc] = useState<Loc>("tat_ca");
  const [q, setQ] = useState("");

  const locRows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const dangTim = needle.length >= 3;
    return rows.filter((row) => {
      if (loc !== "tat_ca" && row.side !== loc) return false;
      if (!dangTim) return true;
      return `${row.partyName} ${row.partyCode} ${row.projectName} ${row.projectCode} ${row.sourceCode} ${row.sourceLabel} ${row.noiDung} ${row.files.map((f) => f.fileName).join(" ")}`
        .toLowerCase()
        .includes(needle);
    });
  }, [rows, loc, q]);

  const tongThuLoc = locRows.filter((r) => r.side === "thu").reduce((t, r) => t + r.soTien, 0);
  const tongChiLoc = locRows.filter((r) => r.side === "chi").reduce((t, r) => t + r.soTien, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Thu chi</h1>
          <p className="mt-1 text-sm text-muted">
            Sổ tiền đã thu từ khách và đã chi cho đối tác theo từng đợt thực tế — không lấy từ hóa đơn.
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <TheSo
          icon={ArrowDownLeft}
          nhan="Tổng thu"
          giaTri={formatVnd(tongThu)}
          phu={`${soThu} đợt đã thu`}
          mau="text-primary"
          nen="bg-primary/10 text-primary"
        />
        <TheSo
          icon={ArrowUpRight}
          nhan="Tổng chi"
          giaTri={formatVnd(tongChi)}
          phu={`${soChi} đợt đã chi`}
          mau="text-[#c2410c]"
          nen="bg-[#fff4e8] text-[#c2410c]"
        />
        <TheSo
          icon={Scale}
          nhan="Thu − Chi"
          giaTri={formatVnd(chenLech)}
          phu={chenLech >= 0 ? "Thu nhiều hơn chi" : "Chi nhiều hơn thu"}
          mau={chenLech >= 0 ? "text-success" : "text-[#c2410c]"}
          nen={chenLech >= 0 ? "bg-emerald-50 text-emerald-700" : "bg-[#fff4e8] text-[#c2410c]"}
        />
        <TheSo
          icon={Wallet}
          nhan="Đang xem"
          giaTri={
            loc === "thu"
              ? formatVnd(tongThuLoc)
              : loc === "chi"
                ? formatVnd(tongChiLoc)
                : formatVnd(tongThuLoc - tongChiLoc)
          }
          phu={
            loc === "thu"
              ? `${locRows.length} dòng thu`
              : loc === "chi"
                ? `${locRows.length} dòng chi`
                : `${locRows.length} dòng · chênh lọc`
          }
          mau="text-ink"
          nen="bg-soft text-muted"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-xl border border-line bg-soft/60 p-1">
          {(
            [
              ["tat_ca", "Tất cả"],
              ["thu", "Thu"],
              ["chi", "Chi"],
            ] as const
          ).map(([id, label]) => (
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

      <div className={listPanelClass}>
        {locRows.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <Wallet className="mx-auto size-9 text-muted/40" aria-hidden />
            <p className="mt-3 text-sm font-medium text-ink">Chưa có dòng thu chi phù hợp</p>
            <p className="mt-1 text-xs text-muted">
              {loc === "thu"
                ? "Chưa có đợt đã thu từ khách theo bộ lọc hiện tại."
                : loc === "chi"
                  ? "Chưa có đợt đã chi / chi phí khác theo bộ lọc hiện tại."
                  : "Đánh dấu đợt Đã thu / Đã chi, hoặc ghi chi phí khác trên công trình."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1180px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-line bg-soft/80 text-muted">
                  <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Loại</th>
                  <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Ngày</th>
                  <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Đối tượng</th>
                  <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Công trình</th>
                  <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Nguồn</th>
                  <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Nội dung</th>
                  <th className="h-11 px-3 text-left text-xs font-semibold uppercase tracking-wide">Chứng từ</th>
                  <th className="h-11 px-3 text-right text-xs font-semibold uppercase tracking-wide">
                    {loc === "thu" ? "Số tiền thu" : loc === "chi" ? "Số tiền chi" : "Số tiền"}
                  </th>
                </tr>
              </thead>
              <tbody>
                {locRows.map((row) => (
                  <tr key={row.id} className="border-b border-line bg-white hover:bg-soft/70">
                    <td className="px-3 py-3 align-middle">
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold",
                          row.side === "thu" ? "bg-sky-100 text-sky-800" : "bg-amber-100 text-amber-900",
                        )}
                      >
                        {row.sideLabel}
                      </span>
                    </td>
                    <td className="px-3 py-3 align-middle tabular-nums text-ink">{hienNgay(row.ngay)}</td>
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
                    <td className="px-3 py-3 align-middle text-ink">{row.noiDung}</td>
                    <td className="px-3 py-3 align-middle">
                      {row.files.length === 0 ? (
                        <span className="text-xs text-muted">Chưa đính kèm</span>
                      ) : (
                        <ul className="space-y-1">
                          {row.files.map((file) => (
                            <li key={file.id}>
                              <a
                                href={file.href}
                                className="inline-flex max-w-[220px] items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                                title={file.fileName}
                              >
                                <FileDown className="size-3.5 shrink-0" aria-hidden />
                                <span className="truncate">{file.fileName}</span>
                              </a>
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td
                      className={cn(
                        "px-3 py-3 align-middle text-right font-semibold tabular-nums",
                        row.side === "thu" ? "text-primary" : "text-[#c2410c]",
                      )}
                    >
                      {row.side === "chi" ? `−${formatCount(row.soTien)}` : formatCount(row.soTien)}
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
  icon: typeof Wallet;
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
