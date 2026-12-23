"use client";

import { useEffect, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Building2,
  Calculator,
  CircleDollarSign,
  Package,
  Percent,
  PiggyBank,
  Receipt,
  Scale,
  Truck,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { callApi } from "@/shared/client/api";
import { cn } from "@/shared/lib/cn";
import { formatCount, formatVnd } from "@/shared/lib/money";
import { type NhomChiPhi, type SoTongQuan } from "@/modules/projects/overview-figures";
import type { NguonTongQuan, ThuChiTongQuan, XemTongQuan } from "@/modules/projects/overview";

type Bang = SoTongQuan & {
  nhomChiPhi: NhomChiPhi[];
  khoanChung: { name: string; rateBps: number }[];
  hienChiPhiChung: boolean;
  thuChi: ThuChiTongQuan;
  nguonMacDinh: NguonTongQuan;
  nguonHopDong: "hop_dong" | "hang_muc";
  hopDongDaKy: boolean;
  theoNguon: {
    hop_dong: XemTongQuan;
    quyet_toan: XemTongQuan | null;
  };
  hopDongSauThue: number | null;
  hopDongMa: string | null;
  quyetToanSauThue: number | null;
};

type HoSo = {
  id: string;
  code: string;
  name: string;
  customerName: string;
  ownerName: string;
  stage: string;
  location: string;
  venture: string;
  bidPackage: string;
  startedOn: string;
  endedOn: string;
};

function hienTyLe(rateBps: number) {
  const tram = rateBps / 100;
  const text = Number.isInteger(tram) ? String(tram) : tram.toFixed(2).replace(/0$/, "").replace(".", ",");
  return `${text}%`;
}

function mauLoi(value: number | null) {
  if (value === null) return "text-muted";
  if (value > 0) return "text-success";
  if (value < 0) return "text-danger";
  return "text-ink";
}

function soHien(value: number | null, thieu?: string | null) {
  if (value === null) return thieu || "—";
  return formatVnd(value);
}

/** Hai tab chọn cơ sở xem Tổng quan: hợp đồng, hoặc quyết toán đã chốt. */
function TabNguonGiaTri({
  hopDong,
  hopDongMa,
  hopDongDaKy,
  quyetToan,
  dangXem,
  onChon,
}: {
  hopDong: number | null;
  hopDongMa: string | null;
  hopDongDaKy: boolean;
  quyetToan: number | null;
  dangXem: NguonTongQuan;
  onChon: (nguon: NguonTongQuan) => void;
}) {
  const chenh = hopDong != null && quyetToan != null ? quyetToan - hopDong : null;
  const nhanHopDong = hopDongDaKy
    ? `Hợp đồng đã ký${hopDongMa ? ` · ${hopDongMa}` : ""}`
    : "Hợp đồng";
  return (
    <div className="mb-3">
      <div className="grid gap-2 sm:grid-cols-2" role="tablist" aria-label="Cơ sở giá trị tổng quan">
        <button
          type="button"
          role="tab"
          aria-selected={dangXem === "hop_dong"}
          className={cn(
            "rounded-2xl border px-4 py-3 text-left shadow-[var(--shadow-card)]",
            dangXem === "hop_dong" ? "border-primary bg-primary/5" : "border-line bg-white hover:border-primary/40",
          )}
          onClick={() => onChon("hop_dong")}
        >
          <p className="text-xs text-muted">{nhanHopDong}</p>
          <p className="mt-0.5 text-sm font-semibold tabular-nums text-ink">
            {hopDong == null ? "Chưa ký" : formatVnd(hopDong)}
          </p>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={dangXem === "quyet_toan"}
          disabled={quyetToan == null}
          className={cn(
            "rounded-2xl border px-4 py-3 text-left shadow-[var(--shadow-card)]",
            quyetToan == null
              ? "cursor-not-allowed border-line bg-white opacity-70"
              : dangXem === "quyet_toan"
                ? "border-primary bg-primary/5"
                : "border-line bg-white hover:border-primary/40",
          )}
          onClick={() => onChon("quyet_toan")}
        >
          <p className="text-xs text-muted">Quyết toán đã chốt</p>
          <p className="mt-0.5 text-sm font-semibold tabular-nums text-ink">{quyetToan == null ? "Chưa chốt" : formatVnd(quyetToan)}</p>
        </button>
      </div>
      {chenh != null ? (
        <p className="mt-2 text-xs text-muted">
          Chênh lệch quyết toán so với hợp đồng:{" "}
          <span className={cn("font-semibold tabular-nums", mauLoi(chenh))}>
            {chenh > 0 ? "+" : ""}
            {formatVnd(chenh)}
          </span>
        </p>
      ) : null}
    </div>
  );
}

function DauPhepTinh({ kyHieu }: { kyHieu: string }) {
  return (
    <span
      className="grid size-6 shrink-0 place-items-center rounded-full bg-white/15 text-sm text-white ring-1 ring-white/25"
      aria-hidden
    >
      {kyHieu}
    </span>
  );
}

type OPhepTinh = { kyHieu?: string; nhan: string; value: number | null; thieu: string; chip?: string };

/** Thẻ phép tính dạng hoá đơn: các dòng cộng/trừ rồi ra kết quả, dùng cho doanh thu, chi phí, lợi nhuận. */
function TheTongThue({
  nhom,
  tieuDe,
  icon: Icon,
  nen,
  bong,
  mauKetQua,
  mauSo = "text-ink",
  nhanPhu,
  dong,
  sau,
  ghiChu,
}: {
  nhom: string;
  tieuDe: string;
  icon: LucideIcon;
  nen: string;
  bong: string;
  mauKetQua: string;
  mauSo?: string;
  nhanPhu: string;
  dong: OPhepTinh[];
  sau: OPhepTinh;
  ghiChu?: string | null;
}) {
  return (
    <article className="relative flex flex-col overflow-hidden rounded-[20px] p-5 text-white sm:p-6" style={{ background: nen, boxShadow: bong }}>
      {/* Hoạ tiết vòng sáng trang trí */}
      <div className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-white/10 blur-2xl" aria-hidden />
      <div className="pointer-events-none absolute -bottom-28 left-1/3 size-64 rounded-full bg-white/10 blur-3xl" aria-hidden />

      <div className="relative flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/30 backdrop-blur">
            <Icon className="size-5" strokeWidth={1.8} aria-hidden />
          </span>
          <div>
            <p className="text-[11px] font-semibold tracking-[0.18em] text-white/70 uppercase">{nhom}</p>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h3 className="text-lg font-semibold tracking-tight">{tieuDe}</h3>
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-medium ring-1 ring-white/25 backdrop-blur">
                {nhanPhu}
              </span>
            </div>
          </div>
        </div>
      </div>

      <dl className="relative mt-auto space-y-3 pt-6">
        {dong.map((o) => (
          <div key={o.nhan} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <dt className="flex items-center gap-2 text-sm text-white/80">
              <DauPhepTinh kyHieu={o.kyHieu ?? ""} />
              {o.nhan}
              {o.chip ? (
                <span className="rounded-full bg-white/20 px-2 py-px text-[10px] font-semibold text-white tabular-nums">{o.chip}</span>
              ) : null}
            </dt>
            <dd className="text-lg font-semibold tracking-tight tabular-nums sm:text-xl">
              {o.value === null ? o.thieu : formatVnd(o.value)}
            </dd>
          </div>
        ))}

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-2xl bg-white px-4 py-3.5 text-ink shadow-[0_10px_30px_rgba(5,54,70,0.25)]">
          <dt className={cn("flex items-center gap-2 text-sm font-semibold", mauKetQua)}>
            <span className="grid size-6 place-items-center rounded-full bg-current/10 text-sm" aria-hidden>
              =
            </span>
            {sau.nhan}
          </dt>
          <dd
            className={cn(
              "font-bold tracking-tight tabular-nums",
              sau.value === null ? "text-base text-muted" : cn("text-2xl sm:text-[26px]", mauSo),
            )}
          >
            {sau.value === null ? sau.thieu : formatVnd(sau.value)}
          </dd>
        </div>
      </dl>

      {ghiChu ? <p className="relative mt-5 text-xs text-white/80">{ghiChu}</p> : null}
    </article>
  );
}

function Dong({
  nhan,
  giaTri,
  dam,
  icon: Icon,
}: {
  nhan: string;
  giaTri: string;
  dam?: boolean;
  icon?: LucideIcon;
}) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4 border-b border-line/80 py-2.5 last:border-b-0", dam && "pt-3")}>
      <dt className="flex min-w-0 items-center gap-2 text-sm text-muted">
        {Icon ? <Icon className="size-3.5 shrink-0 text-muted" aria-hidden /> : null}
        <span className="truncate">{nhan}</span>
      </dt>
      <dd className={cn("shrink-0 text-right text-sm tabular-nums text-ink", dam && "text-base font-semibold")}>{giaTri}</dd>
    </div>
  );
}

export function ProjectFinanceOverview({ project }: { project: HoSo }) {
  const [tai, setTai] = useState<{ id: string; bang: Bang | null; loi: string } | null>(null);
  const [nguonChon, setNguonChon] = useState<NguonTongQuan | null>(null);
  const khop = tai?.id === project.id ? tai : null;
  const bang = khop?.bang ?? null;
  const loi = khop?.loi ?? "";
  const dangXem = bang
    ? nguonChon === "quyet_toan" && bang.theoNguon.quyet_toan
      ? "quyet_toan"
      : nguonChon ?? bang.nguonMacDinh
    : "hop_dong";
  const xem = bang ? (dangXem === "quyet_toan" && bang.theoNguon.quyet_toan ? bang.theoNguon.quyet_toan : bang.theoNguon.hop_dong) : null;
  const theoQuyetToan = dangXem === "quyet_toan";
  const theoHopDong = !theoQuyetToan && bang?.nguonHopDong === "hop_dong";
  const tenGiaTri = theoQuyetToan ? "Giá trị quyết toán" : theoHopDong ? "Giá trị hợp đồng" : "Giá trị hạng mục";
  const nguonGiaTri = theoQuyetToan
    ? "Theo bảng quyết toán đã chốt"
    : theoHopDong
      ? bang?.hopDongDaKy
        ? "Theo hợp đồng đã ký"
        : "Theo hợp đồng"
      : "Hạng mục đang ghi trên công trình";

  useEffect(() => {
    const huy = new AbortController();
    const id = project.id;
    setNguonChon(null);
    callApi<Bang>(`/api/cong-trinh/${id}/tong-quan`, { signal: huy.signal })
      .then((data) => {
        if (!huy.signal.aborted) {
          setTai({ id, bang: data, loi: "" });
          setNguonChon(data.nguonMacDinh);
        }
      })
      .catch((error: unknown) => {
        if (huy.signal.aborted) return;
        setTai({ id, bang: null, loi: error instanceof Error ? error.message : "Không tải được số tổng quan." });
      });
    return () => huy.abort();
  }, [project.id]);

  return (
    <section className="rounded-[18px] bg-page px-5 py-6 text-ink sm:px-8 sm:py-8">
      {loi ? (
        <p className="text-sm text-danger" role="alert">
          {loi}
        </p>
      ) : null}

      {!bang && !loi ? (
        <div className="space-y-3">
          <div className="grid gap-3 lg:grid-cols-2">
            <div className="h-56 animate-pulse rounded-[20px] bg-primary/15" />
            <div className="h-56 animate-pulse rounded-[20px] bg-[#c2410c]/10" />
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            <div className="h-56 animate-pulse rounded-[20px] bg-success/10" />
            <div className="h-56 animate-pulse rounded-[20px] bg-[#5b21b6]/10" />
          </div>
        </div>
      ) : null}

      {bang && xem ? (
        <>
          <TabNguonGiaTri
            hopDong={bang.hopDongSauThue}
            hopDongMa={bang.hopDongMa}
            hopDongDaKy={bang.hopDongDaKy}
            quyetToan={bang.quyetToanSauThue}
            dangXem={dangXem}
            onChon={setNguonChon}
          />
          {/* Doanh thu và chi phí: trước thuế + VAT = sau thuế */}
          <div className="grid gap-3 lg:grid-cols-2">
            <TheTongThue
              nhom="Doanh thu"
              tieuDe={tenGiaTri}
              icon={Banknote}
              nen="var(--gradient-brand)"
              bong="0 20px 44px rgba(6, 122, 158, 0.28)"
              mauKetQua="text-primary"
              nhanPhu={nguonGiaTri}
              dong={[
                {
                  nhan: `${tenGiaTri} trước thuế`,
                  value: xem.truocThue,
                  thieu: xem.truocThue === null ? "Chưa có giá trị" : "—",
                },
                {
                  kyHieu: "+",
                  nhan: xem.vatDauRaNguon === "hoa_don"
                    ? `Thuế VAT đầu ra (1) · theo hóa đơn (${formatCount(xem.soHoaDonDauRa)})`
                    : `Thuế VAT đầu ra (1) · theo ${theoQuyetToan ? "quyết toán" : theoHopDong ? "hợp đồng" : "hạng mục"}`,
                  value: xem.vatDauRa,
                  thieu: xem.thieuSauThue ?? "—",
                  chip: xem.vatDauRaNguon === "hoa_don"
                    ? undefined
                    : xem.vatPercent !== null
                      ? `${xem.vatPercent}%`
                      : undefined,
                },
              ]}
              sau={{
                nhan: `${tenGiaTri} sau thuế`,
                value: xem.sauThue,
                thieu: xem.thieuSauThue ?? "—",
              }}
              ghiChu={
                xem.vatDauRaNguon === "hoa_don"
                  ? xem.vatDauRaCamKet !== null && xem.vatDauRa !== xem.vatDauRaCamKet
                    ? `VAT theo sổ hóa đơn. Cam kết ${theoQuyetToan ? "quyết toán" : theoHopDong ? "hợp đồng" : "hạng mục"}: ${formatVnd(xem.vatDauRaCamKet)}.`
                    : "VAT đầu ra lấy từ sổ hóa đơn công trình."
                  : xem.sauThue === null && xem.thieuSauThue === "Chưa nhập thuế"
                    ? "Cần nhập thuế GTGT trên hồ sơ công trình, hoặc thêm hóa đơn đầu ra."
                    : xem.soHoaDonDauRa === 0
                      ? `Chưa có hóa đơn đầu ra — đang dùng VAT theo % ${theoQuyetToan ? "quyết toán" : theoHopDong ? "hợp đồng" : "hạng mục"}.`
                      : null
              }
            />
            <TheTongThue
              nhom="Chi phí cam kết"
              tieuDe="Tổng chi phí"
              icon={Wallet}
              nen="linear-gradient(118deg, #5a1d0c 0%, #b4400f 38%, #ea7a2a 70%, #fdc58f 100%)"
              bong="0 20px 44px rgba(194, 65, 12, 0.25)"
              mauKetQua="text-[#c2410c]"
              nhanPhu="Đơn hàng · gia công · vận chuyển · chi phí chung"
              dong={[
                { nhan: "Tổng chi phí trước thuế", value: xem.cpTruocThue, thieu: xem.thieuChiPhi ?? "—" },
                {
                  kyHieu: "+",
                  nhan: xem.vatDauVaoNguon === "hoa_don"
                    ? `VAT đầu vào (2) · theo hóa đơn (${formatCount(xem.soHoaDonDauVao)})`
                    : "VAT đầu vào (2) · theo đơn/HĐ",
                  value: xem.vatDauVao,
                  thieu: "—",
                },
              ]}
              sau={{ nhan: "Tổng chi phí sau thuế", value: xem.cpSauThue, thieu: xem.thieuChiPhi ?? "—" }}
              ghiChu={
                xem.cpSauThue === null
                  ? xem.thieuChiPhi
                  : xem.vatDauVaoNguon === "hoa_don"
                    ? xem.vatDauVao !== xem.vatDauVaoCamKet
                      ? `VAT theo sổ hóa đơn. Cam kết đơn/HĐ: ${formatVnd(xem.vatDauVaoCamKet)}.`
                      : "VAT đầu vào lấy từ sổ hóa đơn công trình."
                    : xem.soHoaDonDauVao === 0
                      ? "Chưa có hóa đơn đầu vào — đang dùng VAT trên đơn mua / gia công / vận chuyển."
                      : null
              }
            />
          </div>
          {/* Lợi nhuận: (A) trước thuế và ròng sau thuế */}
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            <TheTongThue
              nhom="Lợi nhuận (A)"
              tieuDe="Lợi nhuận trước thuế"
              icon={TrendingUp}
              nen="linear-gradient(118deg, #03261d 0%, #046c4e 38%, #10a874 70%, #8ee6bd 100%)"
              bong="0 20px 44px rgba(4, 120, 87, 0.25)"
              mauKetQua="text-success"
              mauSo={mauLoi(xem.loiNhuanTruocThue)}
              nhanPhu="Trước VAT phải nộp và thuế TNDN"
              dong={[
                {
                  nhan: `${tenGiaTri} trước thuế`,
                  value: xem.truocThue,
                  thieu: xem.truocThue === null ? "Chưa có giá trị" : "—",
                },
                { kyHieu: "−", nhan: "Tổng chi phí trước thuế", value: xem.cpTruocThue, thieu: xem.thieuChiPhi ?? "—" },
              ]}
              sau={{ nhan: "Lợi nhuận trước thuế (A)", value: xem.loiNhuanTruocThue, thieu: xem.thieuLoiNhuan ?? "—" }}
            />
            <TheTongThue
              nhom="Lợi nhuận sau thuế"
              tieuDe="Lợi nhuận ròng"
              icon={PiggyBank}
              nen="linear-gradient(118deg, #1e0b4b 0%, #4c1d95 38%, #7c4ddb 70%, #c9b6fb 100%)"
              bong="0 20px 44px rgba(91, 33, 182, 0.25)"
              mauKetQua="text-[#5b21b6]"
              mauSo={mauLoi(xem.loiNhuanRong)}
              nhanPhu="Sau VAT phải nộp và thuế TNDN"
              dong={[
                { nhan: "Lợi nhuận trước thuế (A)", value: xem.loiNhuanTruocThue, thieu: xem.thieuLoiNhuan ?? "—" },
                { kyHieu: "−", nhan: "VAT phải nộp (B)", value: xem.vatPhaiNop, thieu: xem.thieuSauThue ?? "—" },
                {
                  kyHieu: "−",
                  nhan: "Thuế TNDN",
                  value: xem.thueTndn,
                  thieu: xem.thieuThueTndn ?? "—",
                  chip: xem.thueTndnBps !== null ? hienTyLe(xem.thueTndnBps) : undefined,
                },
              ]}
              sau={{ nhan: "Lợi nhuận ròng", value: xem.loiNhuanRong, thieu: xem.thieuLoiNhuanRong ?? "—" }}
            />
          </div>

          {/* Thu chi công trình — ngay sau lãi lỗ */}
          <div className="mt-5">
            <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
              <div className="flex items-center gap-2">
                <CircleDollarSign className="size-4 text-primary" aria-hidden />
                <h3 className="text-sm font-semibold text-ink">Thu chi công trình</h3>
              </div>
              <p className="text-xs text-muted">Dự kiến / cam kết so với tiền đã thu · đã chi thực tế</p>
            </div>
            <div className="grid gap-3 lg:grid-cols-2">
              {/* Cột thu */}
              <article className="overflow-hidden rounded-2xl border border-line bg-white shadow-[var(--shadow-card)]">
                <div className="flex items-center gap-2 border-b border-line bg-primary/5 px-4 py-3">
                  <span className="grid size-8 place-items-center rounded-xl bg-primary/10 text-primary">
                    <ArrowDownLeft className="size-4" aria-hidden />
                  </span>
                  <div>
                    <h4 className="text-sm font-semibold text-ink">Thu từ khách</h4>
                    <p className="text-[11px] text-muted">
                      {theoQuyetToan ? "Quyết toán sau thuế" : theoHopDong ? "Hợp đồng sau thuế" : "Hạng mục sau thuế"} · đợt thanh toán
                    </p>
                  </div>
                </div>
                <div className="space-y-3 px-4 py-4">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm text-muted">Dự kiến thu</span>
                    <span className="text-sm font-semibold tabular-nums text-ink">
                      {xem.thuChi.thuDuKien === null ? "—" : formatVnd(xem.thuChi.thuDuKien)}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm text-muted">Đã thu</span>
                    <span className="text-sm font-semibold tabular-nums text-success">{formatVnd(xem.thuChi.thuThucTe)}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-soft ring-1 ring-line/50">
                    <div
                      className="h-full rounded-full bg-primary transition-[width]"
                      style={{
                        width: `${
                          xem.thuChi.thuDuKien && xem.thuChi.thuDuKien > 0
                            ? Math.min(100, Math.round((xem.thuChi.thuThucTe / xem.thuChi.thuDuKien) * 100))
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                  <div className="flex items-baseline justify-between gap-3 border-t border-line pt-3">
                    <span className="text-sm font-medium text-ink">Còn phải thu</span>
                    <span className="text-base font-semibold tabular-nums text-primary">
                      {xem.thuChi.thuConLai === null ? "—" : formatVnd(xem.thuChi.thuConLai)}
                    </span>
                  </div>
                </div>
              </article>

              {/* Cột chi */}
              <article className="overflow-hidden rounded-2xl border border-line bg-white shadow-[var(--shadow-card)]">
                <div className="flex items-center gap-2 border-b border-line bg-[#fff4e8]/60 px-4 py-3">
                  <span className="grid size-8 place-items-center rounded-xl bg-[#fff4e8] text-[#c2410c]">
                    <ArrowUpRight className="size-4" aria-hidden />
                  </span>
                  <div>
                    <h4 className="text-sm font-semibold text-ink">Chi ra ngoài</h4>
                    <p className="text-[11px] text-muted">Đơn hàng · gia công · vận chuyển · chi phí CT</p>
                  </div>
                </div>
                <div className="space-y-3 px-4 py-4">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm text-muted">Cam kết chi</span>
                    <span className="text-sm font-semibold tabular-nums text-ink">{formatVnd(xem.thuChi.chiCamKet)}</span>
                  </div>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm text-muted">Đã chi</span>
                    <span className="text-sm font-semibold tabular-nums text-[#c2410c]">{formatVnd(xem.thuChi.chiThucTe)}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-soft ring-1 ring-line/50">
                    <div
                      className="h-full rounded-full bg-[#ea580c] transition-[width]"
                      style={{
                        width: `${
                          xem.thuChi.chiCamKet > 0
                            ? Math.min(100, Math.round((xem.thuChi.chiThucTe / xem.thuChi.chiCamKet) * 100))
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                  <p className="text-[11px] leading-4 text-muted">
                    Đã chi: đơn {formatVnd(xem.thuChi.chiThucTeDonHang)} · GC {formatVnd(xem.thuChi.chiThucTeGiaCong)} · VC{" "}
                    {formatVnd(xem.thuChi.chiThucTeVanChuyen)}
                  </p>
                  <div className="flex items-baseline justify-between gap-3 border-t border-line pt-3">
                    <span className="text-sm font-medium text-ink">Còn phải chi</span>
                    <span className="text-base font-semibold tabular-nums text-[#c2410c]">{formatVnd(xem.thuChi.chiConLai)}</span>
                  </div>
                </div>
              </article>
            </div>
          </div>

          {/* Chi tiết hai cột */}
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <section className="rounded-2xl border border-line bg-white px-5 py-5 shadow-[var(--shadow-card)]">
              <div className="flex items-center gap-2">
                <span className="grid size-8 place-items-center rounded-xl bg-primary/10 text-primary">
                  <Building2 className="size-4" aria-hidden />
                </span>
                <div>
                  <h3 className="text-base font-semibold">Nguồn giá trị</h3>
                  <p className="text-xs text-muted">
                    {nguonGiaTri}
                  </p>
                </div>
              </div>
              <dl className="mt-4">
                <Dong nhan="Số hạng mục" giaTri={formatCount(xem.soHangMuc)} icon={Calculator} />
                <Dong
                  nhan="Thành tiền trước thuế"
                  giaTri={xem.truocThue === null ? "Chưa có giá trị" : formatVnd(xem.truocThue)}
                  icon={Banknote}
                />
                <Dong
                  nhan={
                    xem.vatDauRaNguon === "hoa_don"
                      ? `VAT đầu ra (1) · hóa đơn (${formatCount(xem.soHoaDonDauRa)})`
                      : xem.vatPercent === null
                        ? "VAT đầu ra (1) · cam kết"
                        : `VAT đầu ra (1) · cam kết ${xem.vatPercent}%`
                  }
                  giaTri={xem.vatDauRa === null ? xem.thieuSauThue ?? "—" : formatVnd(xem.vatDauRa)}
                  icon={Percent}
                />
                {xem.vatDauRaNguon === "hoa_don" && xem.vatDauRaCamKet !== null ? (
                  <Dong
                    nhan="VAT đầu ra cam kết"
                    giaTri={formatVnd(xem.vatDauRaCamKet)}
                    icon={Calculator}
                  />
                ) : null}
                <Dong
                  nhan="Sau thuế"
                  giaTri={xem.sauThue === null ? xem.thieuSauThue ?? "—" : formatVnd(xem.sauThue)}
                  dam
                  icon={Receipt}
                />
              </dl>
            </section>

            <section className="rounded-2xl border border-line bg-white px-5 py-5 shadow-[var(--shadow-card)]">
              <div className="flex items-center gap-2">
                <span className="grid size-8 place-items-center rounded-xl bg-[#fff4e8] text-[#c2410c]">
                  <Wallet className="size-4" aria-hidden />
                </span>
                <div>
                  <h3 className="text-base font-semibold">Nguồn chi phí</h3>
                  <p className="text-xs text-muted">
                    {xem.vatDauVaoNguon === "hoa_don"
                      ? "Trước thuế theo đơn/HĐ · VAT đầu vào theo hóa đơn"
                      : "Trước thuế + VAT đầu vào theo đơn/HĐ · chi phí chung không VAT"}
                  </p>
                </div>
              </div>
              <dl className="mt-4">
                {bang.hienChiPhiChung ? (
                  <Dong
                    nhan={
                      bang.khoanChung.length
                        ? `Chi phí chung · ${bang.khoanChung.map((k) => `${k.name} ${hienTyLe(k.rateBps)}`).join(", ")}`
                        : "Chi phí chung"
                    }
                    giaTri={xem.chiPhiChung === null ? "—" : formatVnd(xem.chiPhiChung)}
                    icon={Percent}
                  />
                ) : null}
                <Dong
                  nhan="Đơn hàng (trước thuế)"
                  giaTri={formatVnd(xem.tienDonHangTruocThue)}
                  icon={Package}
                />
                <Dong nhan="VAT đơn hàng" giaTri={formatVnd(xem.vatDonHang)} icon={Receipt} />
                <Dong
                  nhan="Gia công (trước thuế)"
                  giaTri={formatVnd(xem.tienGiaCongTruocThue)}
                  icon={Building2}
                />
                <Dong nhan="VAT gia công" giaTri={formatVnd(xem.vatGiaCong)} icon={Receipt} />
                <Dong
                  nhan="Vận chuyển"
                  giaTri={formatVnd(xem.tienVanChuyenTruocThue)}
                  icon={Truck}
                />
                <Dong nhan="Chi phí công trình" giaTri={formatVnd(xem.tienCongTrinh)} icon={Wallet} />
                <Dong
                  nhan="Σ CP trước thuế"
                  giaTri={xem.cpTruocThue === null ? xem.thieuChiPhi ?? "—" : formatVnd(xem.cpTruocThue)}
                  dam
                  icon={Calculator}
                />
                <Dong
                  nhan={
                    xem.vatDauVaoNguon === "hoa_don"
                      ? `VAT đầu vào (2) · hóa đơn (${formatCount(xem.soHoaDonDauVao)})`
                      : "VAT đầu vào (2) · cam kết đơn/HĐ"
                  }
                  giaTri={formatVnd(xem.vatDauVao)}
                  icon={ArrowDownLeft}
                />
                {xem.vatDauVaoNguon === "hoa_don" ? (
                  <Dong
                    nhan="VAT đầu vào cam kết (đơn/HĐ)"
                    giaTri={formatVnd(xem.vatDauVaoCamKet)}
                    icon={Calculator}
                  />
                ) : null}
                <Dong
                  nhan="Σ CP sau thuế"
                  giaTri={xem.cpSauThue === null ? xem.thieuChiPhi ?? "—" : formatVnd(xem.cpSauThue)}
                  dam
                  icon={Scale}
                />
              </dl>
              {bang.nhomChiPhi.length > 0 ? (
                <ul className="mt-3 space-y-2 border-t border-line pt-3">
                  {bang.nhomChiPhi.map((nhom) => (
                    <li key={nhom.nhom} className="flex items-baseline justify-between gap-6 text-sm">
                      <span className="text-muted">{nhom.nhan}</span>
                      <span className="tabular-nums text-ink">{formatVnd(nhom.tien)}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          </div>

          {/* Thuế: một dòng gọn cho kế toán */}
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-xl border border-line bg-white px-4 py-2.5 text-xs text-muted">
            <span className="flex items-center gap-1.5 font-semibold text-ink">
              <Scale className="size-3.5 text-primary" aria-hidden /> Thuế
            </span>
            {[
              {
                nhan: xem.vatDauRaNguon === "hoa_don"
                  ? `VAT đầu ra (1) · hóa đơn`
                  : xem.vatPercent === null
                    ? "VAT đầu ra (1) · cam kết"
                    : `VAT đầu ra (1) · cam kết ${xem.vatPercent}%`,
                value: xem.vatDauRa,
                thieu: xem.thieuSauThue,
              },
              {
                nhan: xem.vatDauVaoNguon === "hoa_don" ? "VAT đầu vào (2) · hóa đơn" : "VAT đầu vào (2) · cam kết",
                value: xem.vatDauVao,
                thieu: null,
              },
              { nhan: "VAT phải nộp (B)", value: xem.vatPhaiNop, thieu: xem.thieuSauThue },
              {
                nhan: xem.thueTndnBps === null ? "Thuế TNDN" : `Thuế TNDN · ${hienTyLe(xem.thueTndnBps)}`,
                value: xem.thueTndn,
                thieu: xem.thieuThueTndn,
              },
            ].map((o) => (
              <span key={o.nhan} className="flex items-baseline gap-1.5">
                {o.nhan}
                <span className={cn("font-semibold tabular-nums", o.value === null ? "text-muted" : "text-ink")}>
                  {soHien(o.value, o.thieu)}
                </span>
              </span>
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
}
