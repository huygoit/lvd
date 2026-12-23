/**
 * Số liệu Dashboard điều hành (Giám đốc / CEO).
 * Tái dùng sổ thu chi, sổ công nợ và Tổng quan công trình để số khớp các màn hình chi tiết.
 */
import type { User } from "@/shared/auth/types";
import { hasCapability } from "@/shared/auth/types";
import { prisma } from "@/shared/db";
import { routes } from "@/shared/config/routes";
import { todayYmd } from "@/shared/lib/dates";
import { chuanNoiDungHopDong } from "@/modules/contracts/document";
import { listThuChi, type ThuChiRow } from "@/modules/finance/thu-chi";
import { listCongNo, type CongNoRow } from "@/modules/finance/cong-no";
import { readProjectOverview } from "@/modules/projects/overview";
import { mapTienDoPhanTram } from "@/modules/projects/progress";

export type KyBaoCao = "thang" | "quy" | "nam";

export type DiemThang = { thang: string; nhan: string; thu: number; chi: number; rong: number; luyKe: number; doanhSo: number };

export type TheKpi = {
  id: string;
  nhan: string;
  giaTri: number | null;
  /** % thay đổi so với kỳ trước; null khi không so được. */
  thayDoi: number | null;
  /** Tăng là tốt (thu, doanh số) hay xấu (chi, phải trả). */
  tangLaTot: boolean;
  ghiChu: string;
  spark: number[];
  href: string | null;
};

export type BuocPheu = { nhan: string; soLuong: number; giaTri: number };

export type CongTrinhDanhMuc = {
  id: string;
  ma: string;
  ten: string;
  khach: string;
  giaTri: number;
  loiNhuan: number | null;
  bienLn: number | null;
  daThu: number;
  tyLeThu: number | null;
  daChi: number;
  tienDo: number | null;
  sucKhoe: "on" | "theo_doi" | "rui_ro";
  lyDo: string;
};

export type CanhBao = { id: string; muc: "cao" | "vua"; tieuDe: string; moTa: string; href: string };

export type CeoDashboard = {
  ky: KyBaoCao;
  nhanKy: string;
  nhanKyTruoc: string;
  capNhat: string;
  chao: string;
  quyMo: { congTrinhDangChay: number; khachHang: number; baoGiaMo: number; hopDongHieuLuc: number };
  kpis: TheKpi[];
  thang: DiemThang[];
  coCauChi: { nhan: string; giaTri: number }[];
  pheu: BuocPheu[];
  tyLeThang: number | null;
  danhMuc: CongTrinhDanhMuc[];
  khachNo: { nhan: string; giaTri: number }[];
  canhBao: CanhBao[];
  thieuQuyen: string[];
};

type Khoang = { tu: string; den: string };

function ymd(d: Date) {
  return todayYmd(d);
}

/** Khoảng kỳ hiện tại và kỳ trước cùng độ dài. */
function khoangKy(ky: KyBaoCao, now: Date): { nay: Khoang; truoc: Khoang; nhan: string; nhanTruoc: string } {
  const y = now.getFullYear();
  const m = now.getMonth();
  if (ky === "thang") {
    return {
      nay: { tu: ymd(new Date(y, m, 1)), den: ymd(new Date(y, m + 1, 0)) },
      truoc: { tu: ymd(new Date(y, m - 1, 1)), den: ymd(new Date(y, m, 0)) },
      nhan: `Tháng ${m + 1}/${y}`,
      nhanTruoc: "tháng trước",
    };
  }
  if (ky === "quy") {
    const q = Math.floor(m / 3);
    return {
      nay: { tu: ymd(new Date(y, q * 3, 1)), den: ymd(new Date(y, q * 3 + 3, 0)) },
      truoc: { tu: ymd(new Date(y, q * 3 - 3, 1)), den: ymd(new Date(y, q * 3, 0)) },
      nhan: `Quý ${q + 1}/${y}`,
      nhanTruoc: "quý trước",
    };
  }
  return {
    nay: { tu: `${y}-01-01`, den: `${y}-12-31` },
    truoc: { tu: `${y - 1}-01-01`, den: `${y - 1}-12-31` },
    nhan: `Năm ${y}`,
    nhanTruoc: "năm trước",
  };
}

function trong(ngay: string | null | undefined, k: Khoang) {
  return !!ngay && ngay >= k.tu && ngay <= k.den;
}

function thayDoi(nay: number, truoc: number) {
  if (!truoc) return null;
  return ((nay - truoc) / Math.abs(truoc)) * 100;
}

function soTien(value: unknown) {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

/** 12 tháng gần nhất, kết thúc ở tháng hiện tại. */
function khungThang(now: Date): DiemThang[] {
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
    return {
      thang: ymd(d).slice(0, 7),
      nhan: `T${d.getMonth() + 1}/${String(d.getFullYear()).slice(2)}`,
      thu: 0,
      chi: 0,
      rong: 0,
      luyKe: 0,
      doanhSo: 0,
    };
  });
}

function loiChao(user: User, now: Date) {
  const gio = now.getHours();
  const buoi = gio < 11 ? "Chào buổi sáng" : gio < 14 ? "Chào buổi trưa" : gio < 18 ? "Chào buổi chiều" : "Chào buổi tối";
  return `${buoi}, ${user.givenName || user.name}`;
}

const NHAN_NGUON_CHI: Record<ThuChiRow["sourceKind"], string> = {
  hop_dong: "Khác",
  don_hang: "Vật tư",
  gia_cong: "Gia công",
  van_chuyen: "Vận chuyển",
  chi_phi_khac: "Chi phí công trình",
};

export function parseKy(value: string | null): KyBaoCao {
  return value === "thang" || value === "quy" ? value : "nam";
}

export async function loadCeoDashboard(user: User, ky: KyBaoCao, now = new Date()): Promise<CeoDashboard> {
  const k = khoangKy(ky, now);
  const thieuQuyen: string[] = [];
  const xemTien = hasCapability(user, "finance.cashflow.view") || hasCapability(user, "finance.receivables.view");
  if (!xemTien) thieuQuyen.push("thu chi, công nợ");

  const [thuChi, congNo, hopDongs, baoGias, projects, khachHang, hoaDonLech] = await Promise.all([
    xemTien ? listThuChi(user) : null,
    xemTien ? listCongNo(user) : null,
    prisma.contract.findMany({
      select: {
        id: true,
        signedOn: true,
        signStatus: true,
        internalStatus: true,
        effectStatus: true,
        executionStatus: true,
        contentJson: true,
        code: true,
      },
    }),
    prisma.quotation.findMany({
      select: {
        id: true,
        versions: {
          orderBy: { number: "desc" },
          take: 1,
          select: {
            quoteDate: true,
            internalStatus: true,
            customerStatus: true,
            items: { select: { pretax: true } },
            contract: { select: { signedOn: true } },
          },
        },
      },
    }),
    prisma.project.findMany({
      where: { stage: { not: "khong_trien_khai" } },
      select: { id: true, code: true, name: true, stage: true, customer: { select: { name: true } } },
    }),
    prisma.customer.count({ where: { status: "dang_dung" } }),
    prisma.projectInvoice.count({ where: { matchStatus: "lech" } }),
  ]);

  // ——— Doanh số ký hợp đồng ———
  const thang = khungThang(now);
  const viTriThang = new Map(thang.map((d, i) => [d.thang, i]));
  let doanhSoNay = 0;
  let doanhSoTruoc = 0;
  let hopDongHieuLuc = 0;
  let hopDongChoKy = 0;
  for (const hd of hopDongs) {
    const giaTri = soTien(chuanNoiDungHopDong(hd.contentJson)?.gia_tri_sau_thue);
    if (hd.signStatus !== "da_ky") hopDongChoKy += 1;
    if (hd.signStatus === "da_ky" && hd.executionStatus !== "da_thanh_ly") hopDongHieuLuc += 1;
    if (!hd.signedOn) continue;
    if (trong(hd.signedOn, k.nay)) doanhSoNay += giaTri;
    if (trong(hd.signedOn, k.truoc)) doanhSoTruoc += giaTri;
    const i = viTriThang.get(hd.signedOn.slice(0, 7));
    if (i !== undefined) thang[i].doanhSo += giaTri;
  }

  // ——— Dòng tiền ———
  let thuNay = 0;
  let thuTruoc = 0;
  let chiNay = 0;
  let chiTruoc = 0;
  const coCau = new Map<string, number>();
  for (const row of thuChi?.rows ?? []) {
    const i = viTriThang.get(row.ngay.slice(0, 7));
    if (row.side === "thu") {
      if (trong(row.ngay, k.nay)) thuNay += row.soTien;
      if (trong(row.ngay, k.truoc)) thuTruoc += row.soTien;
      if (i !== undefined) thang[i].thu += row.soTien;
    } else {
      if (trong(row.ngay, k.nay)) {
        chiNay += row.soTien;
        const nhan = NHAN_NGUON_CHI[row.sourceKind];
        coCau.set(nhan, (coCau.get(nhan) ?? 0) + row.soTien);
      }
      if (trong(row.ngay, k.truoc)) chiTruoc += row.soTien;
      if (i !== undefined) thang[i].chi += row.soTien;
    }
  }
  let luyKe = 0;
  for (const d of thang) {
    d.rong = d.thu - d.chi;
    luyKe += d.rong;
    d.luyKe = luyKe;
  }

  // ——— Phễu báo giá (bản hiện hành, lập trong kỳ) ———
  const pheu: BuocPheu[] = [
    { nhan: "Báo giá đã lập", soLuong: 0, giaTri: 0 },
    { nhan: "Đã gửi khách", soLuong: 0, giaTri: 0 },
    { nhan: "Khách phản hồi", soLuong: 0, giaTri: 0 },
    { nhan: "Khách chấp thuận", soLuong: 0, giaTri: 0 },
    { nhan: "Đã ký hợp đồng", soLuong: 0, giaTri: 0 },
  ];
  let thang_ = 0;
  let thua = 0;
  let pipeline = 0;
  let soPipeline = 0;
  let choDuyet = 0;
  for (const bg of baoGias) {
    const v = bg.versions[0];
    if (!v) continue;
    const giaTri = v.items.reduce((t, it) => t + soTien(it.pretax), 0);
    const mo = v.customerStatus !== "tu_choi" && v.customerStatus !== "da_thay_the" && !v.contract?.signedOn;
    if (mo && v.customerStatus !== "chap_thuan") {
      pipeline += giaTri;
      soPipeline += 1;
    }
    if (v.internalStatus === "cho_duyet") choDuyet += 1;
    if (!trong(v.quoteDate, k.nay)) continue;
    const buoc = [
      true,
      v.customerStatus !== "chua_gui",
      ["dang_thuong_luong", "chap_thuan", "tu_choi"].includes(v.customerStatus),
      v.customerStatus === "chap_thuan",
      !!v.contract?.signedOn,
    ];
    buoc.forEach((dat, i) => {
      if (!dat) return;
      pheu[i].soLuong += 1;
      pheu[i].giaTri += giaTri;
    });
    if (v.customerStatus === "chap_thuan") thang_ += 1;
    if (v.customerStatus === "tu_choi") thua += 1;
  }
  const tyLeThang = thang_ + thua > 0 ? (thang_ / (thang_ + thua)) * 100 : null;

  // ——— Danh mục công trình đã chốt ———
  const dangChay = projects.filter((p) => p.stage === "dang_thi_cong" || p.stage === "da_chot");
  const tienDo = await mapTienDoPhanTram(dangChay.map((p) => p.id)).catch(() => new Map<string, number>());
  const danhMuc: CongTrinhDanhMuc[] = [];
  await Promise.all(
    dangChay.map(async (p) => {
      try {
        const so = await readProjectOverview(user, p.id);
        const giaTri = so.sauThue ?? so.truocThue ?? 0;
        const loiNhuan = so.loiNhuanTruocThue;
        const bienLn = loiNhuan != null && so.truocThue ? (loiNhuan / so.truocThue) * 100 : null;
        const daThu = so.thuChi.thuThucTe;
        const daChi = so.thuChi.chiThucTe;
        const tyLeThu = giaTri > 0 ? (daThu / giaTri) * 100 : null;
        let sucKhoe: CongTrinhDanhMuc["sucKhoe"] = "on";
        let lyDo = "Biên lợi nhuận và dòng tiền ổn định";
        if (loiNhuan != null && loiNhuan < 0) {
          sucKhoe = "rui_ro";
          lyDo = "Chi phí vượt giá trị — đang lỗ";
        } else if (daChi > daThu && daChi - daThu > giaTri * 0.2) {
          sucKhoe = "rui_ro";
          lyDo = "Chi vượt thu hơn 20% giá trị";
        } else if (bienLn != null && bienLn < 10) {
          sucKhoe = "theo_doi";
          lyDo = "Biên lợi nhuận dưới 10%";
        } else if (daChi > daThu) {
          sucKhoe = "theo_doi";
          lyDo = "Đang ứng vốn: chi nhiều hơn thu";
        }
        danhMuc.push({
          id: p.id,
          ma: p.code,
          ten: p.name,
          khach: p.customer.name,
          giaTri,
          loiNhuan,
          bienLn,
          daThu,
          tyLeThu,
          daChi,
          tienDo: tienDo.get(p.id) ?? null,
          sucKhoe,
          lyDo,
        });
      } catch {
        /* Công trình không đọc được (thiếu quyền / dữ liệu lỗi) — bỏ qua khỏi danh mục. */
      }
    }),
  );
  danhMuc.sort((a, b) => b.giaTri - a.giaTri);
  const tongLn = danhMuc.reduce((t, r) => t + (r.loiNhuan ?? 0), 0);
  const tongGiaTri = danhMuc.reduce((t, r) => t + r.giaTri, 0);

  // ——— Công nợ ———
  const khachNoMap = new Map<string, number>();
  for (const row of (congNo?.rows ?? []) as CongNoRow[]) {
    if (row.side !== "phai_thu" || row.conLai <= 0) continue;
    khachNoMap.set(row.partyName, (khachNoMap.get(row.partyName) ?? 0) + row.conLai);
  }
  const khachNo = [...khachNoMap.entries()]
    .map(([nhan, giaTri]) => ({ nhan, giaTri }))
    .sort((a, b) => b.giaTri - a.giaTri)
    .slice(0, 6);

  // ——— Cảnh báo cần quyết ———
  const canhBao: CanhBao[] = [];
  for (const r of danhMuc.filter((x) => x.sucKhoe === "rui_ro").slice(0, 4)) {
    canhBao.push({ id: `ct-${r.id}`, muc: "cao", tieuDe: r.ten, moTa: r.lyDo, href: `/cong-trinh/${r.id}` });
  }
  if (choDuyet > 0) {
    canhBao.push({
      id: "bg-duyet",
      muc: "vua",
      tieuDe: `${choDuyet} báo giá chờ duyệt`,
      moTa: "Duyệt sớm để kịp gửi khách",
      href: routes.quotations,
    });
  }
  if (hopDongChoKy > 0) {
    canhBao.push({
      id: "hd-ky",
      muc: "vua",
      tieuDe: `${hopDongChoKy} hợp đồng chưa ký`,
      moTa: "Theo dõi để chuyển thành doanh số",
      href: routes.contracts,
    });
  }
  if (hoaDonLech > 0) {
    canhBao.push({
      id: "hd-lech",
      muc: "vua",
      tieuDe: `${hoaDonLech} hóa đơn lệch chứng từ`,
      moTa: "Cần đối chiếu lại với hợp đồng / đơn hàng",
      href: routes.projects,
    });
  }
  const phaiThu = congNo?.tongPhaiThu ?? null;
  if (phaiThu != null && khachNo[0] && phaiThu > 0 && khachNo[0].giaTri / phaiThu > 0.4) {
    canhBao.push({
      id: "no-tap-trung",
      muc: "vua",
      tieuDe: `Công nợ tập trung: ${khachNo[0].nhan}`,
      moTa: `Chiếm ${Math.round((khachNo[0].giaTri / phaiThu) * 100)}% tổng phải thu`,
      href: routes.receivables,
    });
  }

  const spark = (chon: (d: DiemThang) => number) => thang.map(chon);
  const kpis: TheKpi[] = [
    {
      id: "doanh-so",
      nhan: "Doanh số ký hợp đồng",
      giaTri: doanhSoNay,
      thayDoi: thayDoi(doanhSoNay, doanhSoTruoc),
      tangLaTot: true,
      ghiChu: "Giá trị sau thuế, theo ngày ký",
      spark: spark((d) => d.doanhSo),
      href: routes.contracts,
    },
    {
      id: "thu",
      nhan: "Tiền thu về",
      giaTri: thuChi ? thuNay : null,
      thayDoi: thayDoi(thuNay, thuTruoc),
      tangLaTot: true,
      ghiChu: "Các đợt khách đã thanh toán",
      spark: spark((d) => d.thu),
      href: routes.cashflow,
    },
    {
      id: "chi",
      nhan: "Tiền chi ra",
      giaTri: thuChi ? chiNay : null,
      thayDoi: thayDoi(chiNay, chiTruoc),
      tangLaTot: false,
      ghiChu: "Vật tư, gia công, vận chuyển, chi phí",
      spark: spark((d) => d.chi),
      href: routes.cashflow,
    },
    {
      id: "rong",
      nhan: "Dòng tiền ròng",
      giaTri: thuChi ? thuNay - chiNay : null,
      thayDoi: thayDoi(thuNay - chiNay, thuTruoc - chiTruoc),
      tangLaTot: true,
      ghiChu: "Thu trừ chi trong kỳ",
      spark: spark((d) => d.rong),
      href: routes.cashflow,
    },
    {
      id: "phai-thu",
      nhan: "Phải thu khách hàng",
      giaTri: phaiThu,
      thayDoi: null,
      tangLaTot: false,
      ghiChu: `${congNo?.soPhaiThu ?? 0} hợp đồng còn nợ · hiện tại`,
      spark: [],
      href: routes.receivables,
    },
    {
      id: "phai-tra",
      nhan: "Phải trả nhà cung cấp",
      giaTri: congNo?.tongPhaiTra ?? null,
      thayDoi: null,
      tangLaTot: false,
      ghiChu: `${congNo?.soPhaiTra ?? 0} chứng từ còn nợ · hiện tại`,
      spark: [],
      href: routes.receivables,
    },
    {
      id: "loi-nhuan",
      nhan: "Lợi nhuận dự kiến",
      giaTri: danhMuc.length ? tongLn : null,
      thayDoi: null,
      tangLaTot: true,
      ghiChu: tongGiaTri
        ? `Biên ${((tongLn / tongGiaTri) * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}% trên ${danhMuc.length} công trình đang chạy`
        : "Chưa có công trình đang chạy",
      spark: [],
      href: routes.projects,
    },
    {
      id: "pipeline",
      nhan: "Báo giá chờ chốt",
      giaTri: pipeline,
      thayDoi: null,
      tangLaTot: true,
      ghiChu: `${soPipeline} báo giá đang mở${tyLeThang != null ? ` · tỷ lệ thắng ${Math.round(tyLeThang)}%` : ""}`,
      spark: [],
      href: routes.quotations,
    },
  ];

  return {
    ky,
    nhanKy: k.nhan,
    nhanKyTruoc: k.nhanTruoc,
    capNhat: now.toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" }),
    chao: loiChao(user, now),
    quyMo: {
      congTrinhDangChay: dangChay.length,
      khachHang,
      baoGiaMo: soPipeline,
      hopDongHieuLuc,
    },
    kpis,
    thang,
    coCauChi: [...coCau.entries()].map(([nhan, giaTri]) => ({ nhan, giaTri })).sort((a, b) => b.giaTri - a.giaTri),
    pheu,
    tyLeThang,
    danhMuc,
    khachNo,
    canhBao,
    thieuQuyen,
  };
}
