import type { User } from "@/shared/auth/types";
import { prisma } from "@/shared/db";
import { AppError } from "@/shared/errors";
import { assertOwn } from "@/modules/system/access";
import { costCategoryLabel, type CostCategory } from "@/modules/projects/cost-fields";
import { tongTienHangMuc } from "@/modules/projects/items";
import { chuanNoiDungHopDong } from "@/modules/contracts/document";
import {
  donGomVat,
  orderLineAmount,
  orderLinePayable,
  orderSurchargeAmount,
  orderSurchargePayable,
} from "@/modules/projects/orders";
import { tongChiPhiGiaCongChiTiet } from "@/modules/fabrication/service";
import { tongChiPhiVanChuyen } from "@/modules/transport/service";
import { thayChiPhiChung } from "@/modules/projects/shared-costs";
import {
  congHoaDonTongQuan,
  tinhSoTongQuan,
  type NhomChiPhi,
  type SoTongQuan,
} from "@/modules/projects/overview-figures";

const HO_SO_CONG_TY = "mac-dinh";

/** Cơ sở đang xem trên Tổng quan: hợp đồng, hoặc quyết toán đã chốt. */
export type NguonTongQuan = "hop_dong" | "quyet_toan";

/** Thu chi vận hành trên Tổng quan — tách khỏi lãi lỗ. */
export type ThuChiTongQuan = {
  /** Dự kiến thu = giá trị sau thuế của cơ sở đang xem. */
  thuDuKien: number | null;
  /** Đã thu qua đợt thanh toán HĐ (status da_thu). */
  thuThucTe: number;
  /** Còn phải thu. */
  thuConLai: number | null;
  /** Cam kết chi = đơn + gia công + vận chuyển + chi phí CT (không gồm chi phí chung). */
  chiCamKet: number;
  /** Đã chi: đợt chi đơn + đợt chi GC + tạm ứng VC. */
  chiThucTe: number;
  /** Còn phải chi. */
  chiConLai: number;
  /** Chi tiết đã chi theo nguồn. */
  chiThucTeDonHang: number;
  chiThucTeGiaCong: number;
  chiThucTeVanChuyen: number;
};

/** Số một cơ sở: hợp đồng hoặc quyết toán. */
export type XemTongQuan = SoTongQuan & {
  thuChi: ThuChiTongQuan;
};

export type BangTongQuan = SoTongQuan & {
  nhomChiPhi: NhomChiPhi[];
  khoanChung: { name: string; rateBps: number }[];
  hienChiPhiChung: boolean;
  thuChi: ThuChiTongQuan;
  /** Cơ sở mặc định: quyết toán nếu đã chốt, còn lại là hợp đồng. */
  nguonMacDinh: NguonTongQuan;
  /** Tab hợp đồng lấy số hợp đồng đã ký, hoặc hạng mục khi chưa ký. */
  nguonHopDong: "hop_dong" | "hang_muc";
  hopDongDaKy: boolean;
  theoNguon: {
    hop_dong: XemTongQuan;
    quyet_toan: XemTongQuan | null;
  };
  /** Giá trị hợp đồng sau thuế. Chưa có hợp đồng thì null. */
  hopDongSauThue: number | null;
  hopDongMa: string | null;
  /** Giá trị quyết toán đã chốt, sau thuế. Chưa chốt thì null. */
  quyetToanSauThue: number | null;
};

function soTien(amount: bigint) {
  const tien = Number(amount);
  if (!Number.isSafeInteger(tien)) throw new AppError("Số tiền chi phí không đọc được.", 500);
  return tien;
}

function nhanNhom(nhom: string) {
  if (nhom in costCategoryLabel) return costCategoryLabel[nhom as CostCategory];
  return nhom;
}

type HopDongXem = {
  code: string;
  signedOn: string | null;
  createdAt: Date;
  contentJson: unknown;
  status: string;
  signStatus: string;
};

function hopDongDaKy(row: HopDongXem) {
  return row.status === "da_ky" || row.status === "da_thanh_ly" || row.signStatus === "da_ky";
}

function sapHopDong(a: HopDongXem, b: HopDongXem) {
  const ngay = (b.signedOn ?? "").localeCompare(a.signedOn ?? "");
  if (ngay !== 0) return ngay;
  return b.createdAt.getTime() - a.createdAt.getTime();
}

/** Chỉ lấy hợp đồng đã ký. Chưa ký thì Tổng quan giữ hạng mục. */
function chonHopDong(rows: HopDongXem[]) {
  return [...rows].sort(sapHopDong).find(hopDongDaKy) ?? null;
}

function giaTriHopDong(contentJson: unknown) {
  const noi = chuanNoiDungHopDong(contentJson);
  const truoc = Math.round(Number(noi?.gia_tri_truoc_thue ?? 0));
  const sau = Math.round(Number(noi?.gia_tri_sau_thue ?? 0));
  return {
    truoc: truoc > 0 ? truoc : null,
    sau: sau > 0 ? sau : null,
  };
}

type DongDon = {
  totalGrams: number;
  quantityMilli: number;
  unitPrice: number;
  lengthMm: number;
  barCount: number;
  taxBps: number;
  gramsPerMeter?: number;
};

type PhuDon = { quantityMilli: number; unitPrice: number; taxBps: number };

/**
 * Tách trước thuế / VAT đầu vào một đơn đã lưu.
 * khong_ro: cả số vào trước thuế, VAT = 0 (chưa xác nhận).
 */
export function tachVatDonHang(don: {
  kind: string;
  vatMode: string;
  vatInline: boolean;
  vatTongDaTinh: boolean;
  vatTongTien: number;
  lines: DongDon[];
  surcharges: PhuDon[];
}) {
  const sau =
    don.lines.reduce((tong, line) => tong + orderLinePayable(don.kind, line, don.vatMode, don.vatInline, don.vatTongDaTinh), 0) +
    don.surcharges.reduce((tong, row) => tong + orderSurchargePayable(row, don.vatMode, don.vatInline, don.vatTongDaTinh), 0);

  if (don.vatMode === "khong_ro") {
    return { truocThue: sau, vat: 0 };
  }

  // Có khối VAT tổng dưới bảng PDF — lấy đúng số đó.
  if (don.vatTongDaTinh && don.vatTongTien > 0) {
    return { truocThue: Math.max(0, sau - don.vatTongTien), vat: don.vatTongTien };
  }

  let truocThue = 0;
  let vat = 0;

  for (const line of don.lines) {
    const tien = orderLineAmount(don.kind, line);
    if (!tien) continue;
    if (donGomVat(don.vatMode, don.vatInline, don.vatTongDaTinh)) {
      if (line.taxBps > 0) {
        const net = Math.round((tien * 10000) / (10000 + line.taxBps));
        truocThue += net;
        vat += tien - net;
      } else {
        truocThue += tien;
      }
    } else {
      // chua_vat / vatInline: đơn giá là net.
      const thue = line.taxBps > 0 ? Math.round((tien * line.taxBps) / 10000) : 0;
      truocThue += tien;
      vat += thue;
    }
  }

  for (const row of don.surcharges) {
    const tien = orderSurchargeAmount(row);
    if (!tien) continue;
    if (donGomVat(don.vatMode, don.vatInline, don.vatTongDaTinh)) {
      if (row.taxBps > 0) {
        const net = Math.round((tien * 10000) / (10000 + row.taxBps));
        truocThue += net;
        vat += tien - net;
      } else {
        truocThue += tien;
      }
    } else {
      const thue = row.taxBps > 0 ? Math.round((tien * row.taxBps) / 10000) : 0;
      truocThue += tien;
      vat += thue;
    }
  }

  return { truocThue, vat };
}

export async function readProjectOverview(user: User, projectId: string): Promise<BangTongQuan> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      id: true,
      ownerId: true,
      vatPercent: true,
      settlementStatus: true,
      settlementPretax: true,
      settlementAfterTax: true,
    },
  });
  if (!project) throw new AppError("Không tìm thấy công trình.", 404);
  assertOwn(user, "projects.view", "projects.view.assigned", project.ownerId);
  const vatPercent = project.vatPercent;

  const [hangMuc, chiPhi, donHang, chung, hoSo, giaCong, tienVanChuyen, thuThucTe, chiDon, chiGc, chiVc, hoaDonRows, hopDongKy] =
    await Promise.all([
      prisma.projectItem.findMany({
        where: { projectId },
        select: {
          unitPrice: true,
          quantityMilli: true,
          quantity: true,
          widthMm: true,
          heightMm: true,
          accessories: true,
          kind: true,
        },
      }),
      prisma.projectCost.findMany({
        where: { projectId },
        select: { category: true, amount: true },
      }),
      prisma.projectOrder.findMany({
        where: { projectId, status: "da_luu" },
        select: {
          kind: true,
          vatMode: true,
          vatInline: true,
          vatTongDaTinh: true,
          vatTongTien: true,
          lines: {
            select: {
              totalGrams: true,
              quantityMilli: true,
              unitPrice: true,
              lengthMm: true,
              barCount: true,
              taxBps: true,
              gramsPerMeter: true,
            },
          },
          surcharges: { select: { quantityMilli: true, unitPrice: true, taxBps: true } },
        },
      }),
      prisma.projectSharedCost.findMany({
        where: { projectId },
        select: { name: true, rateBps: true },
        orderBy: { name: "asc" },
      }),
      prisma.companyProfile.findUnique({ where: { id: HO_SO_CONG_TY }, select: { incomeTaxBps: true } }),
      tongChiPhiGiaCongChiTiet(projectId),
      tongChiPhiVanChuyen(projectId),
      // Đã thu từ đợt thanh toán HĐ khách.
      prisma.contractPayment.aggregate({
        where: { status: "da_thu", contract: { projectId } },
        _sum: { amount: true },
      }),
      // Đã chi đơn hàng.
      prisma.orderPayment.aggregate({
        where: { status: "da_chi", order: { projectId } },
        _sum: { amount: true },
      }),
      // Đã chi gia công (đợt mới); nếu chưa có đợt thì cộng tạm ứng cũ.
      prisma.fabricationPayment.aggregate({
        where: { status: "da_chi", contract: { projectId } },
        _sum: { amount: true },
      }),
      prisma.transportAdvance.aggregate({
        where: { contract: { projectId } },
        _sum: { amount: true },
      }),
      // Phase 3: VAT thực từ sổ hóa đơn công trình.
      prisma.projectInvoice.findMany({
        where: { projectId },
        select: {
          kind: true,
          amountPreTax: true,
          vatAmount: true,
          amountWithTax: true,
        },
      }),
      prisma.contract.findMany({
        where: { projectId },
        select: { code: true, signedOn: true, createdAt: true, contentJson: true, status: true, signStatus: true },
      }),
    ]);

  const theoNhom = new Map<string, number>();
  const tienChi = chiPhi.map((dong) => {
    const tien = soTien(dong.amount);
    theoNhom.set(dong.category, (theoNhom.get(dong.category) ?? 0) + tien);
    return tien;
  });

  const nhomChiPhi = [...theoNhom.entries()]
    .map(([nhom, tien]) => ({ nhom, nhan: nhanNhom(nhom), tien }))
    .sort((a, b) => b.tien - a.tien || a.nhan.localeCompare(b.nhan, "vi"));

  let tienDonHangTruocThue = 0;
  let vatDonHang = 0;
  for (const don of donHang) {
    const tach = tachVatDonHang(don);
    tienDonHangTruocThue += tach.truocThue;
    vatDonHang += tach.vat;
  }

  const thay = thayChiPhiChung(user);
  const tienCongTrinh = tienChi.reduce((tong, tien) => tong + tien, 0);
  const hoaDon = congHoaDonTongQuan(hoaDonRows);
  const tyLeChungBps = thay ? chung.map((dong) => dong.rateBps) : [];

  const daThu = Number(thuThucTe._sum.amount ?? 0);
  let daChiGiaCong = chiGc._sum.amount ?? 0;
  if (daChiGiaCong === 0) {
    // Chưa mở đợt chi mới — lấy tạm ứng cũ nếu còn.
    const cu = await prisma.fabricationAdvance.aggregate({
      where: { contract: { projectId } },
      _sum: { amount: true },
    });
    daChiGiaCong = cu._sum.amount ?? 0;
  }
  const chiThucTeDonHang = chiDon._sum.amount ?? 0;
  const chiThucTeVanChuyen = chiVc._sum.amount ?? 0;
  const chiThucTe = chiThucTeDonHang + daChiGiaCong + chiThucTeVanChuyen;
  // Cam kết chi NCC/xưởng/xe + chi phí CT đã ghi (không gồm chi phí chung phân bổ).
  const chiCamKet =
    tienDonHangTruocThue +
    vatDonHang +
    giaCong.truocThue +
    giaCong.vat +
    tienVanChuyen +
    tienCongTrinh;

  function xemTheo(tienTruocThue: number): XemTongQuan {
    const so = tinhSoTongQuan({
      vatPercent,
      thanhTien: [tienTruocThue],
      tyLeChungBps,
      tienDonHangTruocThue,
      vatDonHang,
      tienCongTrinh,
      tienGiaCongTruocThue: giaCong.truocThue,
      vatGiaCong: giaCong.vat,
      tienVanChuyenTruocThue: tienVanChuyen,
      vatVanChuyen: 0,
      thueTndnBps: hoSo?.incomeTaxBps ?? null,
      hoaDon,
    });
    const thuDuKien = so.sauThue;
    return {
      ...so,
      soHangMuc: hangMuc.filter((dong) => dong.kind !== "nhom").length,
      thuChi: {
        thuDuKien,
        thuThucTe: daThu,
        thuConLai: thuDuKien === null ? null : Math.max(0, thuDuKien - daThu),
        chiCamKet,
        chiThucTe,
        chiConLai: Math.max(0, chiCamKet - chiThucTe),
        chiThucTeDonHang,
        chiThucTeGiaCong: daChiGiaCong,
        chiThucTeVanChuyen,
      },
    };
  }

  const hopDong = chonHopDong(hopDongKy);
  const giaHopDong = giaTriHopDong(hopDong?.contentJson);
  const tienHangMuc = tongTienHangMuc(hangMuc);
  // Chưa ký hoặc hợp đồng chưa có giá trị thì giữ hạng mục.
  const nguonHopDong = giaHopDong.truoc != null ? "hop_dong" : "hang_muc";
  const xemHopDong = xemTheo(giaHopDong.truoc ?? tienHangMuc);
  const daChot = project.settlementStatus === "da_chot" && (project.settlementPretax ?? 0) > 0;
  const xemQuyetToan = daChot ? xemTheo(project.settlementPretax ?? 0) : null;
  const nguonMacDinh: NguonTongQuan = xemQuyetToan ? "quyet_toan" : "hop_dong";
  const xemMacDinh = xemQuyetToan ?? xemHopDong;
  const hopDongSauThue = giaHopDong.sau;
  const quyetToanSauThue =
    daChot && (project.settlementAfterTax ?? 0) > 0 ? project.settlementAfterTax : null;

  return {
    ...xemMacDinh,
    nguonMacDinh,
    nguonHopDong,
    hopDongDaKy: hopDong ? hopDongDaKy(hopDong) : false,
    theoNguon: { hop_dong: xemHopDong, quyet_toan: xemQuyetToan },
    hopDongSauThue,
    hopDongMa: hopDong?.code ?? null,
    quyetToanSauThue,
    nhomChiPhi,
    khoanChung: thay ? chung.map((dong) => ({ name: dong.name, rateBps: dong.rateBps })) : [],
    hienChiPhiChung: thay,
  };
}
