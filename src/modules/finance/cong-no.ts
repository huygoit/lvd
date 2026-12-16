import type { User } from "@/shared/auth/types";
import { hasCapability } from "@/shared/auth/types";
import { contractStatusTinhChiPhi } from "@/shared/catalog/contract-status";
import { prisma } from "@/shared/db";
import { AppError } from "@/shared/errors";
import { chuanNoiDungHopDong } from "@/modules/contracts/document";
import { assertAny, listOwner } from "@/modules/system/access";
import { tachVatDonHang } from "@/modules/projects/overview";

export type CongNoSide = "phai_thu" | "phai_tra";

export type CongNoRow = {
  id: string;
  side: CongNoSide;
  sideLabel: string;
  partyKind: "khach_hang" | "doi_tac";
  partyKindLabel: string;
  partyId: string;
  partyCode: string;
  partyName: string;
  projectId: string;
  projectCode: string;
  projectName: string;
  sourceKind: "hop_dong" | "don_hang" | "gia_cong" | "van_chuyen";
  sourceKindLabel: string;
  sourceId: string;
  sourceCode: string;
  sourceLabel: string;
  /** Giá trị gốc thực tế (HĐ/đơn), không lấy từ hóa đơn. */
  goc: number;
  /** Đã thu (KH) hoặc đã chi (NCC). */
  daThanhToan: number;
  /** Còn lại = gốc − đã thanh toán. */
  conLai: number;
};

export type CongNoSummary = {
  tongPhaiThu: number;
  tongPhaiTra: number;
  soPhaiThu: number;
  soPhaiTra: number;
  rows: CongNoRow[];
};

function soTien(value: bigint | number | null | undefined) {
  if (value === null || value === undefined) return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Sổ công nợ thực tế theo chứng từ gốc + đã thu/đã chi.
 * Không dùng sổ hóa đơn.
 */
export async function listCongNo(user: User, opts?: { side?: string; q?: string }): Promise<CongNoSummary> {
  assertAny(user, ["finance.receivables.view", "finance.cashflow.view"]);

  const side = opts?.side === "phai_thu" || opts?.side === "phai_tra" ? opts.side : undefined;
  const qTho = String(opts?.q ?? "").trim().toLowerCase();
  // Chỉ áp dụng tìm khi ≥3 ký tự.
  const needle = qTho.length >= 3 ? qTho : "";

  // Phạm vi công trình: full hoặc chỉ công trình được giao.
  const projectScope = listOwner(user, "projects.view", "projects.view.assigned");
  const projectWhere = projectScope ? { ownerId: projectScope } : {};

  const statusChiPhi = [...contractStatusTinhChiPhi];
  const rows: CongNoRow[] = [];

  if (!side || side === "phai_thu") {
    // HĐ khách: lấy mọi bản có giá trị (kể cả nháp) — luồng duyệt nội bộ chưa bắt buộc trên UI.
    // Công nợ thực tế = giá trị sau thuế − đợt đã thu; không phụ thuộc sổ hóa đơn.
    const hops = await prisma.contract.findMany({
      where: {
        project: projectWhere,
      },
      select: {
        id: true,
        code: true,
        name: true,
        contentJson: true,
        customer: { select: { id: true, code: true, name: true } },
        project: { select: { id: true, code: true, name: true } },
        payments: {
          where: { status: "da_thu" },
          select: { amount: true },
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    for (const hop of hops) {
      const content = chuanNoiDungHopDong(hop.contentJson);
      const goc = content ? Math.max(0, Math.round(Number(content.gia_tri_sau_thue || 0))) : 0;
      if (goc <= 0) continue;
      const daThanhToan = hop.payments.reduce((t, p) => t + soTien(p.amount), 0);
      const conLai = goc - daThanhToan;
      rows.push({
        id: `thu:${hop.id}`,
        side: "phai_thu",
        sideLabel: "Phải thu",
        partyKind: "khach_hang",
        partyKindLabel: "Khách hàng",
        partyId: hop.customer.id,
        partyCode: hop.customer.code,
        partyName: hop.customer.name,
        projectId: hop.project.id,
        projectCode: hop.project.code,
        projectName: hop.project.name,
        sourceKind: "hop_dong",
        sourceKindLabel: "Hợp đồng khách",
        sourceId: hop.id,
        sourceCode: hop.code,
        sourceLabel: hop.name || hop.code,
        goc,
        daThanhToan,
        conLai,
      });
    }
  }

  if (!side || side === "phai_tra") {
    const [orders, fabs, vans] = await Promise.all([
      prisma.projectOrder.findMany({
        where: { status: "da_luu", project: projectWhere },
        select: {
          id: true,
          code: true,
          kind: true,
          vatMode: true,
          vatInline: true,
          vatTongDaTinh: true,
          vatTongTien: true,
          supplierName: true,
          partner: { select: { id: true, code: true, name: true } },
          project: { select: { id: true, code: true, name: true } },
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
          payments: {
            where: { status: "da_chi" },
            select: { amount: true },
          },
        },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.fabricationContract.findMany({
        where: { status: { in: statusChiPhi }, project: projectWhere },
        select: {
          id: true,
          code: true,
          name: true,
          partner: { select: { id: true, code: true, name: true } },
          project: { select: { id: true, code: true, name: true } },
          lines: { select: { amount: true, taxBps: true } },
          payments: {
            where: { status: "da_chi" },
            select: { amount: true },
          },
          advances: { select: { amount: true } },
        },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.transportContract.findMany({
        where: { status: { in: statusChiPhi }, project: projectWhere },
        select: {
          id: true,
          code: true,
          name: true,
          partner: { select: { id: true, code: true, name: true } },
          project: { select: { id: true, code: true, name: true } },
          lines: { select: { amount: true } },
          advances: { select: { amount: true } },
        },
        orderBy: { updatedAt: "desc" },
      }),
    ]);

    for (const order of orders) {
      const tach = tachVatDonHang(order);
      const goc = tach.truocThue + tach.vat;
      if (goc <= 0) continue;
      const daThanhToan = order.payments.reduce((t, p) => t + soTien(p.amount), 0);
      const ten = order.partner?.name || order.supplierName || "Chưa rõ NCC";
      const partyId = order.partner?.id || "";
      const partyCode = order.partner?.code || "";
      rows.push({
        id: `tra:don:${order.id}`,
        side: "phai_tra",
        sideLabel: "Phải trả",
        partyKind: "doi_tac",
        partyKindLabel: "Đối tác",
        partyId,
        partyCode,
        partyName: ten,
        projectId: order.project.id,
        projectCode: order.project.code,
        projectName: order.project.name,
        sourceKind: "don_hang",
        sourceKindLabel: "Đơn mua vật tư",
        sourceId: order.id,
        sourceCode: order.code,
        sourceLabel: `${order.code} · ${ten}`,
        goc,
        daThanhToan,
        conLai: goc - daThanhToan,
      });
    }

    for (const hop of fabs) {
      let truoc = 0;
      let vat = 0;
      for (const line of hop.lines) {
        truoc += line.amount;
        vat += Math.round((line.amount * line.taxBps) / 10000);
      }
      const goc = truoc + vat;
      if (goc <= 0) continue;
      const daChiDot = hop.payments.reduce((t, p) => t + soTien(p.amount), 0);
      const daChiTam = hop.advances.reduce((t, p) => t + soTien(p.amount), 0);
      // Ưu tiên đợt chi mới; nếu chưa có đợt thì lấy tạm ứng cũ.
      const daThanhToan = daChiDot > 0 ? daChiDot : daChiTam;
      rows.push({
        id: `tra:gc:${hop.id}`,
        side: "phai_tra",
        sideLabel: "Phải trả",
        partyKind: "doi_tac",
        partyKindLabel: "Đối tác",
        partyId: hop.partner.id,
        partyCode: hop.partner.code,
        partyName: hop.partner.name,
        projectId: hop.project.id,
        projectCode: hop.project.code,
        projectName: hop.project.name,
        sourceKind: "gia_cong",
        sourceKindLabel: "Hợp đồng gia công",
        sourceId: hop.id,
        sourceCode: hop.code,
        sourceLabel: hop.name || hop.code,
        goc,
        daThanhToan,
        conLai: goc - daThanhToan,
      });
    }

    for (const hop of vans) {
      const goc = hop.lines.reduce((t, line) => t + line.amount, 0);
      if (goc <= 0) continue;
      const daThanhToan = hop.advances.reduce((t, p) => t + soTien(p.amount), 0);
      rows.push({
        id: `tra:vc:${hop.id}`,
        side: "phai_tra",
        sideLabel: "Phải trả",
        partyKind: "doi_tac",
        partyKindLabel: "Đối tác",
        partyId: hop.partner.id,
        partyCode: hop.partner.code,
        partyName: hop.partner.name,
        projectId: hop.project.id,
        projectCode: hop.project.code,
        projectName: hop.project.name,
        sourceKind: "van_chuyen",
        sourceKindLabel: "Hợp đồng vận chuyển",
        sourceId: hop.id,
        sourceCode: hop.code,
        sourceLabel: hop.name || hop.code,
        goc,
        daThanhToan,
        conLai: goc - daThanhToan,
      });
    }
  }

  const loc = needle
    ? rows.filter((row) =>
        `${row.partyName} ${row.partyCode} ${row.projectName} ${row.projectCode} ${row.sourceCode} ${row.sourceLabel}`
          .toLowerCase()
          .includes(needle),
      )
    : rows;

  loc.sort((a, b) => {
    if (a.side !== b.side) return a.side === "phai_thu" ? -1 : 1;
    return Math.abs(b.conLai) - Math.abs(a.conLai);
  });

  const phaiThu = loc.filter((r) => r.side === "phai_thu");
  const phaiTra = loc.filter((r) => r.side === "phai_tra");
  return {
    tongPhaiThu: phaiThu.reduce((t, r) => t + Math.max(0, r.conLai), 0),
    tongPhaiTra: phaiTra.reduce((t, r) => t + Math.max(0, r.conLai), 0),
    soPhaiThu: phaiThu.filter((r) => r.conLai > 0).length,
    soPhaiTra: phaiTra.filter((r) => r.conLai > 0).length,
    rows: loc,
  };
}

/** Bảo vệ gọi nhầm không có quyền. */
export function assertCongNoView(user: User) {
  if (!hasCapability(user, "finance.receivables.view") && !hasCapability(user, "finance.cashflow.view")) {
    throw new AppError("Không có quyền xem công nợ.", 403);
  }
}
