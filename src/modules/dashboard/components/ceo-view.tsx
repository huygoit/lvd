import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  Building2,
  ChevronRight,
  CircleCheck,
  FileSignature,
  FileText,
  HandCoins,
  LayoutDashboard,
  PiggyBank,
  Receipt,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { cn, focusRing } from "@/shared/lib/cn";
import { routes } from "@/shared/config/routes";
import {
  BieuDoBienLn,
  BieuDoCoCau,
  BieuDoDoanhSo,
  BieuDoDongTien,
  BieuDoThanhNgang,
  Sparkline,
} from "@/modules/dashboard/components/ceo-charts";
import { gonTien } from "@/modules/dashboard/components/ceo-format";
import type { CeoDashboard, CongTrinhDanhMuc, KyBaoCao, TheKpi } from "@/modules/dashboard/services/ceo";

const KY: { id: KyBaoCao; nhan: string }[] = [
  { id: "thang", nhan: "Tháng này" },
  { id: "quy", nhan: "Quý này" },
  { id: "nam", nhan: "Năm nay" },
];

const ICON_KPI = {
  "doanh-so": FileSignature,
  thu: HandCoins,
  chi: Wallet,
  rong: Banknote,
  "phai-thu": Receipt,
  "phai-tra": PiggyBank,
  "loi-nhuan": TrendingUp,
  pipeline: FileText,
} as const;

const MAU_KPI: Record<string, string> = {
  "doanh-so": "#0087b3",
  thu: "#0ea5a4",
  chi: "#f97366",
  rong: "#08384a",
};

export function CeoView({ data }: { data: CeoDashboard }) {
  const tienTe = data.kpis.slice(0, 4);
  const viThe = data.kpis.slice(4);

  return (
    <div className="space-y-5 pb-6">
      <Hero data={data} />

      {data.thieuQuyen.length ? (
        <p className="rounded-[14px] border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900">
          Tài khoản chưa có quyền xem {data.thieuQuyen.join(", ")} — các ô liên quan để trống.
        </p>
      ) : null}

      <section aria-label="Chỉ số tài chính trong kỳ" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {tienTe.map((k) => (
          <KpiCard key={k.id} item={k} kyTruoc={data.nhanKyTruoc} />
        ))}
      </section>
      <section aria-label="Vị thế hiện tại" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {viThe.map((k) => (
          <KpiCard key={k.id} item={k} kyTruoc={data.nhanKyTruoc} gon />
        ))}
      </section>

      <div className="grid gap-5 xl:grid-cols-3">
        <Khung
          className="xl:col-span-2"
          tieuDe="Dòng tiền 12 tháng"
          moTa="Tiền thực thu và thực chi từng tháng; đường đậm là dòng tiền ròng lũy kế."
          href={routes.cashflow}
        >
          <BieuDoDongTien data={data.thang} />
        </Khung>
        <Khung tieuDe="Cơ cấu chi" moTa={`Tiền đã chi theo nhóm · ${data.nhanKy}`} href={routes.cashflow}>
          <BieuDoCoCau data={data.coCauChi} />
        </Khung>
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <Khung
          className="xl:col-span-2"
          tieuDe="Doanh số ký và tiền thu"
          moTa="Khoảng cách giữa hai đường là tiền còn nằm ở khách."
          href={routes.contracts}
        >
          <BieuDoDoanhSo data={data.thang} />
        </Khung>
        <Khung
          tieuDe="Phễu báo giá → hợp đồng"
          moTa={`Báo giá lập trong ${data.nhanKy.toLocaleLowerCase("vi")}`}
          href={routes.quotations}
        >
          <Pheu data={data} />
        </Khung>
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <Khung
          className="xl:col-span-2"
          tieuDe="Danh mục công trình đang chạy"
          moTa="Xếp theo giá trị. Sức khỏe dựa trên biên lợi nhuận và chênh lệch thu – chi."
          href={routes.projects}
        >
          <BangDanhMuc rows={data.danhMuc} />
        </Khung>
        <Khung tieuDe="Cần anh/chị chú ý" moTa="Việc cần quyết hoặc theo dõi ngay.">
          <CanhBao data={data} />
        </Khung>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Khung tieuDe="Biên lợi nhuận theo công trình" moTa="Đỏ: lỗ · Cam: dưới 10% · Xanh: tốt" href={routes.projects}>
          <BieuDoBienLn
            data={data.danhMuc
              .filter((r) => r.bienLn != null)
              .slice(0, 8)
              .map((r) => ({ nhan: catTen(r.ten), bien: Math.round((r.bienLn ?? 0) * 10) / 10 }))}
          />
        </Khung>
        <Khung tieuDe="Khách hàng còn nợ nhiều nhất" moTa="Giá trị hợp đồng sau thuế trừ đã thu" href={routes.receivables}>
          <BieuDoThanhNgang data={data.khachNo.map((d) => ({ nhan: catTen(d.nhan), giaTri: d.giaTri }))} mau="#0a6d8c" />
        </Khung>
      </div>

      <p className="text-center text-[12px] text-muted">
        Số liệu lấy trực tiếp từ hợp đồng, sổ thu chi, công nợ và tổng quan công trình. Cập nhật {data.capNhat}.
      </p>
    </div>
  );
}

function Hero({ data }: { data: CeoDashboard }) {
  const quyMo = [
    { nhan: "Công trình đang chạy", giaTri: data.quyMo.congTrinhDangChay, icon: Building2 },
    { nhan: "Hợp đồng hiệu lực", giaTri: data.quyMo.hopDongHieuLuc, icon: FileSignature },
    { nhan: "Báo giá đang mở", giaTri: data.quyMo.baoGiaMo, icon: FileText },
    { nhan: "Khách hàng", giaTri: data.quyMo.khachHang, icon: Users },
  ];
  return (
    <section className="relative overflow-hidden rounded-[22px] text-white" style={{ background: "linear-gradient(120deg,#04293a 0%,#08384a 35%,#0a6d8c 75%,#0087b3 100%)" }}>
      <div className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-sky/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 left-1/4 size-72 rounded-full bg-bright/20 blur-3xl" />
      <div className="relative flex flex-col gap-6 p-5 sm:p-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[12px] font-medium ring-1 ring-white/20">
            <LayoutDashboard className="size-3.5" /> Bảng điều hành · {data.nhanKy}
          </p>
          <h1 className="mt-3 text-[26px] font-semibold tracking-tight sm:text-[30px]">{data.chao}</h1>
          <p className="mt-1 text-sm text-white/75">Toàn cảnh kinh doanh, dòng tiền và công trình của Liên Việt Door.</p>
          <div className="mt-4 inline-flex rounded-[12px] bg-white/10 p-1 ring-1 ring-white/15">
            {KY.map((k) => (
              <Link
                key={k.id}
                href={`${routes.home}?ky=${k.id}`}
                className={cn(
                  "rounded-[9px] px-3 py-1.5 text-[13px] font-semibold transition",
                  focusRing,
                  data.ky === k.id ? "bg-white text-navy shadow" : "text-white/80 hover:text-white",
                )}
              >
                {k.nhan}
              </Link>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:w-[560px]">
          {quyMo.map((q) => (
            <div key={q.nhan} className="rounded-[14px] bg-white/10 p-3 ring-1 ring-white/15 backdrop-blur">
              <q.icon className="size-4 text-sky" />
              <p className="mt-2 text-2xl font-semibold tabular-nums">{q.giaTri.toLocaleString("vi-VN")}</p>
              <p className="text-[12px] text-white/70">{q.nhan}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="relative flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-5 py-2.5 text-[12px] text-white/65 sm:px-6">
        <span>Cập nhật {data.capNhat}</span>
        <Link href={`${routes.home}?xem=van-hanh`} className={cn("font-semibold text-white/85 hover:text-white", focusRing)}>
          Xem bảng vận hành →
        </Link>
      </div>
    </section>
  );
}

function KpiCard({ item, kyTruoc, gon = false }: { item: TheKpi; kyTruoc: string; gon?: boolean }) {
  const Icon = ICON_KPI[item.id as keyof typeof ICON_KPI] ?? FileText;
  const tot = item.thayDoi == null ? null : item.thayDoi >= 0 === item.tangLaTot;
  const am = item.giaTri != null && item.giaTri < 0;
  const noiDung = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span className="grid size-9 place-items-center rounded-[11px] bg-soft text-primary">
          <Icon className="size-[18px]" aria-hidden="true" />
        </span>
        {item.thayDoi != null ? (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[12px] font-semibold tabular-nums",
              tot ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700",
            )}
            title={`So với ${kyTruoc}`}
          >
            {item.thayDoi >= 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
            {Math.abs(item.thayDoi).toLocaleString("vi-VN", { maximumFractionDigits: 0 })}%
          </span>
        ) : null}
      </div>
      <p className="mt-3 text-[13px] font-medium text-muted">{item.nhan}</p>
      <p className={cn("mt-0.5 text-[28px] font-semibold tabular-nums tracking-tight", am ? "text-red-700" : "text-ink")}>
        {item.giaTri == null ? "—" : gonTien(item.giaTri)}
      </p>
      <p className="mt-0.5 text-[12px] leading-5 text-muted">{item.ghiChu}</p>
      {gon ? null : <Sparkline data={item.spark} mau={MAU_KPI[item.id]} />}
    </>
  );
  const lop = "group block rounded-[18px] border border-line bg-white p-4 shadow-[var(--shadow-card)] transition hover:-translate-y-0.5 hover:shadow-lg";
  return item.href ? (
    <Link href={item.href} className={cn(lop, focusRing)}>
      {noiDung}
    </Link>
  ) : (
    <article className={lop}>{noiDung}</article>
  );
}

function Khung({
  tieuDe,
  moTa,
  href,
  className,
  children,
}: {
  tieuDe: string;
  moTa?: string;
  href?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("rounded-[18px] border border-line bg-white p-5 shadow-[var(--shadow-card)]", className)}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">{tieuDe}</h2>
          {moTa ? <p className="mt-0.5 text-[12px] leading-5 text-muted">{moTa}</p> : null}
        </div>
        {href ? (
          <Link href={href} className={cn("inline-flex shrink-0 items-center text-[12px] font-semibold text-primary", focusRing)}>
            Chi tiết <ChevronRight className="size-3.5" />
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function Pheu({ data }: { data: CeoDashboard }) {
  const dau = data.pheu[0]?.soLuong ?? 0;
  if (dau === 0) return <p className="grid h-56 place-items-center text-sm text-muted">Chưa có báo giá lập trong kỳ.</p>;
  const mau = ["#08384a", "#0a6d8c", "#0087b3", "#00a7e1", "#0ea5a4"];
  return (
    <div>
      <ol className="space-y-2.5">
        {data.pheu.map((b, i) => {
          const pt = dau ? (b.soLuong / dau) * 100 : 0;
          return (
            <li key={b.nhan}>
              <div className="mb-1 flex items-baseline justify-between gap-2 text-[12px]">
                <span className="font-medium text-ink">{b.nhan}</span>
                <span className="tabular-nums text-muted">
                  <span className="font-semibold text-ink">{b.soLuong}</span> · {gonTien(b.giaTri)}
                </span>
              </div>
              <div className="h-7 rounded-[8px] bg-soft">
                <div
                  className="flex h-7 items-center justify-end rounded-[8px] px-2 text-[11px] font-semibold text-white"
                  style={{ width: `${Math.max(pt, 8)}%`, background: mau[i] }}
                >
                  {Math.round(pt)}%
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="mt-4 grid grid-cols-2 gap-3 rounded-[14px] bg-soft p-3 text-center">
        <div>
          <p className="text-[11px] uppercase tracking-wide text-muted">Tỷ lệ thắng</p>
          <p className="text-lg font-semibold tabular-nums text-ink">{data.tyLeThang == null ? "—" : `${Math.round(data.tyLeThang)}%`}</p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-wide text-muted">Chuyển thành HĐ</p>
          <p className="text-lg font-semibold tabular-nums text-ink">{Math.round(((data.pheu[4]?.soLuong ?? 0) / dau) * 100)}%</p>
        </div>
      </div>
    </div>
  );
}

const SUC_KHOE: Record<CongTrinhDanhMuc["sucKhoe"], { nhan: string; lop: string }> = {
  on: { nhan: "Ổn", lop: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  theo_doi: { nhan: "Theo dõi", lop: "bg-amber-50 text-amber-800 ring-amber-200" },
  rui_ro: { nhan: "Rủi ro", lop: "bg-red-50 text-red-700 ring-red-200" },
};

function ThanhTienDo({ value, mau }: { value: number | null; mau: string }) {
  if (value == null) return <span className="text-muted">—</span>;
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-16 rounded-full bg-slate-100">
        <div className="h-1.5 rounded-full" style={{ width: `${v}%`, background: mau }} />
      </div>
      <span className="w-9 text-right tabular-nums text-[12px] text-ink">{Math.round(value)}%</span>
    </div>
  );
}

function BangDanhMuc({ rows }: { rows: CongTrinhDanhMuc[] }) {
  if (rows.length === 0) return <p className="py-10 text-center text-sm text-muted">Chưa có công trình đã chốt triển khai.</p>;
  return (
    <div className="-mx-5 overflow-x-auto">
      <table className="w-full min-w-[760px] text-[13px]">
        <thead>
          <tr className="border-b border-line text-[11px] uppercase tracking-wide text-muted">
            <th className="px-5 pb-2 text-left font-semibold">Công trình</th>
            <th className="px-2 pb-2 text-right font-semibold">Giá trị</th>
            <th className="px-2 pb-2 text-left font-semibold">Tiến độ</th>
            <th className="px-2 pb-2 text-left font-semibold">Đã thu</th>
            <th className="px-2 pb-2 text-right font-semibold">Lợi nhuận</th>
            <th className="px-5 pb-2 text-left font-semibold">Sức khỏe</th>
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, 10).map((r) => (
            <tr key={r.id} className="border-b border-line/70 last:border-0 hover:bg-soft/60">
              <td className="px-5 py-2.5">
                <Link href={`/cong-trinh/${r.id}`} className={cn("font-semibold text-ink hover:text-primary", focusRing)}>
                  {r.ten}
                </Link>
                <p className="text-[12px] text-muted">
                  {r.ma} · {r.khach}
                </p>
              </td>
              <td className="px-2 py-2.5 text-right font-semibold tabular-nums">{gonTien(r.giaTri)}</td>
              <td className="px-2 py-2.5">
                <ThanhTienDo value={r.tienDo} mau="#0087b3" />
              </td>
              <td className="px-2 py-2.5">
                <ThanhTienDo value={r.tyLeThu} mau="#0ea5a4" />
              </td>
              <td className="px-2 py-2.5 text-right tabular-nums">
                <span className={cn("font-semibold", (r.loiNhuan ?? 0) < 0 ? "text-red-700" : "text-ink")}>
                  {r.loiNhuan == null ? "—" : gonTien(r.loiNhuan)}
                </span>
                {r.bienLn != null ? (
                  <span className="block text-[11px] text-muted">{r.bienLn.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%</span>
                ) : null}
              </td>
              <td className="px-5 py-2.5">
                <span
                  className={cn("inline-flex rounded-full px-2 py-0.5 text-[12px] font-semibold ring-1", SUC_KHOE[r.sucKhoe].lop)}
                  title={r.lyDo}
                >
                  {SUC_KHOE[r.sucKhoe].nhan}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CanhBao({ data }: { data: CeoDashboard }) {
  if (data.canhBao.length === 0) {
    return (
      <div className="grid place-items-center gap-2 py-10 text-center">
        <CircleCheck className="size-10 text-emerald-500" />
        <p className="text-sm font-semibold text-ink">Mọi thứ đang trong tầm kiểm soát</p>
        <p className="text-[12px] text-muted">Không có công trình rủi ro hay việc tồn đọng.</p>
      </div>
    );
  }
  return (
    <ul className="space-y-2.5">
      {data.canhBao.map((c) => (
        <li key={c.id}>
          <Link
            href={c.href}
            className={cn(
              "flex items-start gap-3 rounded-[14px] border p-3 transition hover:shadow-md",
              focusRing,
              c.muc === "cao" ? "border-red-200 bg-red-50/60" : "border-amber-200 bg-amber-50/60",
            )}
          >
            <AlertTriangle className={cn("mt-0.5 size-4 shrink-0", c.muc === "cao" ? "text-red-600" : "text-amber-600")} />
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-semibold text-ink">{c.tieuDe}</span>
              <span className="block text-[12px] text-muted">{c.moTa}</span>
            </span>
            <ChevronRight className="ml-auto mt-0.5 size-4 shrink-0 text-muted" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function catTen(tenGoc: string) {
  // Bỏ tiền tố loại hình doanh nghiệp để nhãn trục đủ chỗ.
  const ten = tenGoc.replace(/^(công ty|cty)\s+(tnhh|cổ phần|cp)(\s+mtv)?\s+/i, "");
  return ten.length > 20 ? `${ten.slice(0, 19).trim()}…` : ten;
}
