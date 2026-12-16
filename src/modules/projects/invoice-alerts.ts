import type { User } from "@/shared/auth/types";
import { contractStatusTinhChiPhi } from "@/shared/catalog/contract-status";
import { prisma } from "@/shared/db";
import { AppError } from "@/shared/errors";
import { chuanNoiDungHopDong } from "@/modules/contracts/document";
import { assertOwn } from "@/modules/system/access";
import {
  invoiceSourceKindLabel,
  type InvoiceKind,
  type InvoiceSourceKind,
} from "@/modules/projects/invoice-fields";
import { tachVatDonHang } from "@/modules/projects/overview";

/** Sai số cho phép khi đối chiếu sau thuế (làm tròn VAT). */
const SAI_SO_DONG = 10;

export type InvoiceAlertType = "thieu" | "lech";

export type InvoiceAlert = {
  id: string;
  type: InvoiceAlertType;
  typeLabel: string;
  invoiceKind: InvoiceKind;
  invoiceKindLabel: string;
  sourceKind: InvoiceSourceKind;
  sourceKindLabel: string;
  sourceId: string;
  sourceCode: string;
  sourceLabel: string;
  partyName: string;
  message: string;
  /** Giá trị sau thuế trên chứng từ nguồn; null = chưa tính được. */
  sourceAmount: number | null;
  amountPreTax: number | null;
  vatAmount: number | null;
  contentHint: string;
  /** Tổng sau thuế các hóa đơn đã gắn. */
  invoiceAmount: number;
  chenhLech: number | null;
  invoiceCount: number;
};

export type InvoiceAlertSummary = {
  thieu: number;
  lech: number;
  tong: number;
  alerts: InvoiceAlert[];
};

type SourceRow = {
  sourceKind: InvoiceSourceKind;
  sourceId: string;
  sourceCode: string;
  partyName: string;
  sourceLabel: string;
  invoiceKind: InvoiceKind;
  /** Sau thuế trên chứng từ; null = bỏ đối chiếu lệch tiền. */
  sourceAmount: number | null;
  amountPreTax: number | null;
  vatAmount: number | null;
  contentHint: string;
};

function visibleProject(user: User, projectId: string) {
  return prisma.project.findUnique({ where: { id: projectId } }).then(async (project) => {
    if (!project) throw new AppError("Không tìm thấy công trình.", 404);
    assertOwn(user, "projects.view", "projects.view.assigned", project.ownerId);
    return project;
  });
}

async function docNguonCanhBao(projectId: string): Promise<SourceRow[]> {
  const rows: SourceRow[] = [];
  const statusChiPhi = [...contractStatusTinhChiPhi];

  const [orders, fabs, vans, hops] = await Promise.all([
    prisma.projectOrder.findMany({
      where: { projectId, status: "da_luu" },
      select: {
        id: true,
        code: true,
        kind: true,
        vatMode: true,
        vatInline: true,
        vatTongDaTinh: true,
        vatTongTien: true,
        supplierName: true,
        partner: { select: { name: true } },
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
      orderBy: { createdAt: "desc" },
    }),
    prisma.fabricationContract.findMany({
      where: { projectId, status: { in: statusChiPhi } },
      select: {
        id: true,
        code: true,
        name: true,
        partner: { select: { name: true } },
        lines: { select: { amount: true, taxBps: true } },
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.transportContract.findMany({
      where: { projectId, status: { in: statusChiPhi } },
      select: {
        id: true,
        code: true,
        name: true,
        partner: { select: { name: true } },
        lines: { select: { amount: true } },
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.contract.findMany({
      where: { projectId, internalStatus: { not: "nhap" } },
      select: {
        id: true,
        code: true,
        name: true,
        contentJson: true,
        customer: { select: { name: true } },
      },
      orderBy: { updatedAt: "desc" },
    }),
  ]);

  for (const order of orders) {
    const ten = order.partner?.name || order.supplierName || "Chưa rõ NCC";
    const tach = tachVatDonHang(order);
    const sau = tach.truocThue + tach.vat;
    const loaiDon = order.kind === "nhom" ? "Đơn nhôm" : order.kind === "kinh" ? "Đơn kính" : "Đơn mua";
    rows.push({
      sourceKind: "don_hang",
      sourceId: order.id,
      sourceCode: order.code,
      partyName: ten,
      sourceLabel: `${order.code} · ${ten}`,
      invoiceKind: "dau_vao",
      sourceAmount: sau > 0 ? sau : null,
      amountPreTax: tach.truocThue > 0 ? tach.truocThue : null,
      vatAmount: tach.vat > 0 || tach.truocThue > 0 ? tach.vat : null,
      contentHint: `${loaiDon} ${order.code} · ${ten}`,
    });
  }

  for (const hop of fabs) {
    let truoc = 0;
    let vat = 0;
    for (const line of hop.lines) {
      truoc += line.amount;
      vat += Math.round((line.amount * line.taxBps) / 10000);
    }
    const sau = truoc + vat;
    const ten = hop.partner.name;
    rows.push({
      sourceKind: "gia_cong",
      sourceId: hop.id,
      sourceCode: hop.code,
      partyName: ten,
      sourceLabel: `${hop.code} · ${ten}`,
      invoiceKind: "dau_vao",
      sourceAmount: sau > 0 ? sau : null,
      amountPreTax: truoc > 0 ? truoc : null,
      vatAmount: vat > 0 || truoc > 0 ? vat : null,
      contentHint: hop.name?.trim() || `Gia công ${hop.code} · ${ten}`,
    });
  }

  for (const hop of vans) {
    const truoc = hop.lines.reduce((t, line) => t + line.amount, 0);
    const ten = hop.partner.name;
    rows.push({
      sourceKind: "van_chuyen",
      sourceId: hop.id,
      sourceCode: hop.code,
      partyName: ten,
      sourceLabel: `${hop.code} · ${ten}`,
      invoiceKind: "dau_vao",
      sourceAmount: truoc > 0 ? truoc : null,
      amountPreTax: truoc > 0 ? truoc : null,
      vatAmount: truoc > 0 ? 0 : null,
      contentHint: hop.name?.trim() || `Vận chuyển ${hop.code} · ${ten}`,
    });
  }

  for (const hop of hops) {
    const content = chuanNoiDungHopDong(hop.contentJson);
    const truoc = content ? Math.max(0, Math.round(Number(content.gia_tri_truoc_thue || 0))) : 0;
    const vat = content ? Math.max(0, Math.round(Number(content.thue_gtgt || 0))) : 0;
    const sau = content
      ? Math.max(0, Math.round(Number(content.gia_tri_sau_thue || 0))) || (truoc + vat)
      : 0;
    const ten = hop.customer.name;
    rows.push({
      sourceKind: "hop_dong",
      sourceId: hop.id,
      sourceCode: hop.code,
      partyName: ten,
      sourceLabel: `${hop.code} · ${ten}`,
      invoiceKind: "dau_ra",
      sourceAmount: sau > 0 ? sau : null,
      amountPreTax: truoc > 0 ? truoc : null,
      vatAmount: vat > 0 || truoc > 0 ? vat : null,
      contentHint: hop.name?.trim() || `Hợp đồng ${hop.code} · ${ten}`,
    });
  }

  return rows;
}

/** Cảnh báo thiếu hóa đơn / lệch tiền so với chứng từ nguồn trên công trình. */
export async function listInvoiceAlerts(user: User, projectId: string, loai?: string): Promise<InvoiceAlertSummary> {
  await visibleProject(user, projectId);
  const loc = loai === "dau_vao" || loai === "dau_ra" ? loai : undefined;

  const [sources, invoices] = await Promise.all([
    docNguonCanhBao(projectId),
    prisma.projectInvoice.findMany({
      where: { projectId, sourceId: { not: "" } },
      select: {
        id: true,
        kind: true,
        sourceKind: true,
        sourceId: true,
        amountWithTax: true,
      },
    }),
  ]);

  const theoNguon = new Map<string, { count: number; amount: number }>();
  for (const inv of invoices) {
    const key = `${inv.sourceKind}:${inv.sourceId}`;
    const san = theoNguon.get(key) ?? { count: 0, amount: 0 };
    san.count += 1;
    san.amount += Number(inv.amountWithTax);
    theoNguon.set(key, san);
  }

  const alerts: InvoiceAlert[] = [];

  for (const src of sources) {
    if (loc && src.invoiceKind !== loc) continue;
    const key = `${src.sourceKind}:${src.sourceId}`;
    const gop = theoNguon.get(key) ?? { count: 0, amount: 0 };
    const kindLabel = src.invoiceKind === "dau_ra" ? "Đầu ra" : "Đầu vào";
    const sourceKindLabel = invoiceSourceKindLabel[src.sourceKind];

    if (gop.count === 0) {
      alerts.push({
        id: `thieu:${key}`,
        type: "thieu",
        typeLabel: "Thiếu hóa đơn",
        invoiceKind: src.invoiceKind,
        invoiceKindLabel: kindLabel,
        sourceKind: src.sourceKind,
        sourceKindLabel,
        sourceId: src.sourceId,
        sourceCode: src.sourceCode,
        sourceLabel: src.sourceLabel,
        partyName: src.partyName,
        message: src.invoiceKind === "dau_ra"
          ? `Hợp đồng khách ${src.sourceCode} chưa có hóa đơn đầu ra.`
          : `${sourceKindLabel} ${src.sourceCode} chưa có hóa đơn đầu vào.`,
        sourceAmount: src.sourceAmount,
        amountPreTax: src.amountPreTax,
        vatAmount: src.vatAmount,
        contentHint: src.contentHint,
        invoiceAmount: 0,
        chenhLech: src.sourceAmount,
        invoiceCount: 0,
      });
      continue;
    }

    if (src.sourceAmount === null) continue;
    const chenh = gop.amount - src.sourceAmount;
    if (Math.abs(chenh) <= SAI_SO_DONG) continue;

    const thieuTien = chenh < 0;
    alerts.push({
      id: `lech:${key}`,
      type: "lech",
      typeLabel: thieuTien ? "Thiếu tiền hóa đơn" : "Thừa tiền hóa đơn",
      invoiceKind: src.invoiceKind,
      invoiceKindLabel: kindLabel,
      sourceKind: src.sourceKind,
      sourceKindLabel,
      sourceId: src.sourceId,
      sourceCode: src.sourceCode,
      sourceLabel: src.sourceLabel,
      partyName: src.partyName,
      message: thieuTien
        ? `${sourceKindLabel} ${src.sourceCode}: tổng hóa đơn thấp hơn chứng từ ${formatCanhBao(Math.abs(chenh))} ₫.`
        : `${sourceKindLabel} ${src.sourceCode}: tổng hóa đơn cao hơn chứng từ ${formatCanhBao(Math.abs(chenh))} ₫.`,
      sourceAmount: src.sourceAmount,
      amountPreTax: src.amountPreTax,
      vatAmount: src.vatAmount,
      contentHint: src.contentHint,
      invoiceAmount: gop.amount,
      chenhLech: chenh,
      invoiceCount: gop.count,
    });
  }

  // Thiếu trước, lệch sau; trong nhóm xếp theo |chênh| giảm dần.
  alerts.sort((a, b) => {
    if (a.type !== b.type) return a.type === "thieu" ? -1 : 1;
    return Math.abs(b.chenhLech ?? 0) - Math.abs(a.chenhLech ?? 0);
  });

  const thieu = alerts.filter((a) => a.type === "thieu").length;
  const lech = alerts.filter((a) => a.type === "lech").length;
  return { thieu, lech, tong: alerts.length, alerts };
}

function formatCanhBao(n: number) {
  return new Intl.NumberFormat("vi-VN").format(n);
}
