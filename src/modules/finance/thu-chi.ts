import type { User } from "@/shared/auth/types";
import { contractStatusTinhChiPhi } from "@/shared/catalog/contract-status";
import { prisma } from "@/shared/db";
import { paymentFormTemplateLabel, chuanLoaiThanhToan } from "@/modules/contracts/labels";
import { costCategoryLabel } from "@/modules/projects/cost-fields";
import { orderPaymentKindLabel, chuanLoaiChi } from "@/modules/projects/order-payment-labels";
import { assertAny, listOwner } from "@/modules/system/access";

export type ThuChiSide = "thu" | "chi";

/** File chứng từ đính kèm đợt — dùng để tải về. */
export type ThuChiFile = {
  id: string;
  fileName: string;
  href: string;
};

export type ThuChiRow = {
  id: string;
  side: ThuChiSide;
  sideLabel: string;
  /** Ngày phát sinh thực tế (YYYY-MM-DD), rỗng nếu chưa ghi. */
  ngay: string;
  partyKind: "khach_hang" | "doi_tac" | "nhan_vien";
  partyKindLabel: string;
  partyId: string;
  partyCode: string;
  partyName: string;
  projectId: string;
  projectCode: string;
  projectName: string;
  /** Nguồn nghiệp vụ (HĐ / đơn / chi phí khác) — không phải file chứng từ. */
  sourceKind: "hop_dong" | "don_hang" | "gia_cong" | "van_chuyen" | "chi_phi_khac";
  sourceKindLabel: string;
  sourceId: string;
  sourceCode: string;
  sourceLabel: string;
  /** Diễn giải đợt / loại (tạm ứng, thanh toán…). */
  noiDung: string;
  /** File chứng từ tải về (UNC / ủy nhiệm chi…). */
  files: ThuChiFile[];
  soTien: number;
};

export type ThuChiSummary = {
  tongThu: number;
  tongChi: number;
  chenLech: number;
  soThu: number;
  soChi: number;
  rows: ThuChiRow[];
};

function soTien(value: bigint | number | null | undefined) {
  if (value === null || value === undefined) return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

/** Chuẩn hóa ngày YYYY-MM-DD từ chuỗi hoặc Date. */
function ngayTu(raw: string | Date | null | undefined) {
  if (!raw) return "";
  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) return "";
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, "0");
    const d = String(raw.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  const text = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  return "";
}

/**
 * Sổ thu chi thực tế: từng đợt đã thu / đã chi (và tạm ứng vận hành cũ).
 * Không lấy từ hóa đơn; không phải sổ công nợ còn lại.
 */
export async function listThuChi(user: User, opts?: { side?: string; q?: string }): Promise<ThuChiSummary> {
  assertAny(user, ["finance.cashflow.view", "finance.receivables.view"]);

  const side = opts?.side === "thu" || opts?.side === "chi" ? opts.side : undefined;
  const qTho = String(opts?.q ?? "").trim().toLowerCase();
  const needle = qTho.length >= 3 ? qTho : "";

  const projectScope = listOwner(user, "projects.view", "projects.view.assigned");
  const projectWhere = projectScope ? { ownerId: projectScope } : {};
  const statusChiPhi = [...contractStatusTinhChiPhi];

  const rows: ThuChiRow[] = [];

  if (!side || side === "thu") {
    const dots = await prisma.contractPayment.findMany({
      where: {
        status: "da_thu",
        contract: { project: projectWhere },
      },
      select: {
        id: true,
        name: true,
        amount: true,
        formTemplate: true,
        updatedAt: true,
        files: { select: { id: true, fileName: true }, orderBy: { createdAt: "asc" } },
        contract: {
          select: {
            id: true,
            code: true,
            name: true,
            customer: { select: { id: true, code: true, name: true } },
            project: { select: { id: true, code: true, name: true } },
          },
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    for (const dot of dots) {
      const tien = soTien(dot.amount);
      if (tien <= 0) continue;
      const loai = chuanLoaiThanhToan(dot.formTemplate);
      rows.push({
        id: `thu:hd:${dot.id}`,
        side: "thu",
        sideLabel: "Thu",
        ngay: ngayTu(dot.updatedAt),
        partyKind: "khach_hang",
        partyKindLabel: "Khách hàng",
        partyId: dot.contract.customer.id,
        partyCode: dot.contract.customer.code,
        partyName: dot.contract.customer.name,
        projectId: dot.contract.project.id,
        projectCode: dot.contract.project.code,
        projectName: dot.contract.project.name,
        sourceKind: "hop_dong",
        sourceKindLabel: "Hợp đồng khách",
        sourceId: dot.contract.id,
        sourceCode: dot.contract.code,
        sourceLabel: dot.contract.name || dot.contract.code,
        noiDung: dot.name?.trim() || paymentFormTemplateLabel[loai],
        files: dot.files.map((file) => ({
          id: file.id,
          fileName: file.fileName,
          href: `/api/hop-dong/${dot.contract.id}/thanh-toan/${dot.id}/tep/${file.id}`,
        })),
        soTien: tien,
      });
    }
  }

  if (!side || side === "chi") {
    const [orderDots, fabDots, fabTams, vanTams, chiPhis] = await Promise.all([
      prisma.orderPayment.findMany({
        where: {
          status: "da_chi",
          order: { project: projectWhere },
        },
        select: {
          id: true,
          name: true,
          amount: true,
          formTemplate: true,
          paidOn: true,
          updatedAt: true,
          files: { select: { id: true, fileName: true }, orderBy: { createdAt: "asc" } },
          order: {
            select: {
              id: true,
              code: true,
              supplierName: true,
              partner: { select: { id: true, code: true, name: true } },
              project: { select: { id: true, code: true, name: true } },
            },
          },
        },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.fabricationPayment.findMany({
        where: {
          status: "da_chi",
          contract: { status: { in: statusChiPhi }, project: projectWhere },
        },
        select: {
          id: true,
          name: true,
          amount: true,
          formTemplate: true,
          paidOn: true,
          updatedAt: true,
          files: { select: { id: true, fileName: true }, orderBy: { createdAt: "asc" } },
          contract: {
            select: {
              id: true,
              code: true,
              name: true,
              partner: { select: { id: true, code: true, name: true } },
              project: { select: { id: true, code: true, name: true } },
            },
          },
        },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.fabricationAdvance.findMany({
        where: {
          contract: { status: { in: statusChiPhi }, project: projectWhere },
        },
        select: {
          id: true,
          amount: true,
          occurredOn: true,
          note: true,
          contract: {
            select: {
              id: true,
              code: true,
              name: true,
              partner: { select: { id: true, code: true, name: true } },
              project: { select: { id: true, code: true, name: true } },
              payments: { where: { status: "da_chi" }, select: { id: true }, take: 1 },
            },
          },
        },
        orderBy: { occurredOn: "desc" },
      }),
      prisma.transportAdvance.findMany({
        where: {
          contract: { status: { in: statusChiPhi }, project: projectWhere },
        },
        select: {
          id: true,
          amount: true,
          occurredOn: true,
          note: true,
          contract: {
            select: {
              id: true,
              code: true,
              name: true,
              partner: { select: { id: true, code: true, name: true } },
              project: { select: { id: true, code: true, name: true } },
            },
          },
        },
        orderBy: { occurredOn: "desc" },
      }),
      // Chi phí khác trên công trình — tiền đã chi thực tế (không gồm phân bổ %).
      prisma.projectCost.findMany({
        where: { project: projectWhere },
        select: {
          id: true,
          code: true,
          occurredOn: true,
          category: true,
          content: true,
          amount: true,
          payerId: true,
          note: true,
          project: { select: { id: true, code: true, name: true } },
        },
        orderBy: [{ occurredOn: "desc" }, { createdAt: "desc" }],
      }),
    ]);

    // Tra tên người chi cho chi phí khác.
    const payerIds = [...new Set(chiPhis.map((row) => row.payerId).filter(Boolean))];
    const staffRows =
      payerIds.length > 0
        ? await prisma.staff.findMany({
            where: { id: { in: payerIds } },
            select: { id: true, name: true },
          })
        : [];
    const tenNguoiChi = new Map(staffRows.map((row) => [row.id, row.name]));

    for (const dot of orderDots) {
      const tien = soTien(dot.amount);
      if (tien <= 0) continue;
      const loai = chuanLoaiChi(dot.formTemplate);
      const ten = dot.order.partner?.name || dot.order.supplierName || "Chưa rõ NCC";
      const projectId = dot.order.project.id;
      rows.push({
        id: `chi:don:${dot.id}`,
        side: "chi",
        sideLabel: "Chi",
        ngay: ngayTu(dot.paidOn) || ngayTu(dot.updatedAt),
        partyKind: "doi_tac",
        partyKindLabel: "Đối tác",
        partyId: dot.order.partner?.id || "",
        partyCode: dot.order.partner?.code || "",
        partyName: ten,
        projectId,
        projectCode: dot.order.project.code,
        projectName: dot.order.project.name,
        sourceKind: "don_hang",
        sourceKindLabel: "Đơn mua vật tư",
        sourceId: dot.order.id,
        sourceCode: dot.order.code,
        sourceLabel: `${dot.order.code} · ${ten}`,
        noiDung: dot.name?.trim() || orderPaymentKindLabel[loai],
        files: dot.files.map((file) => ({
          id: file.id,
          fileName: file.fileName,
          href: `/api/cong-trinh/${projectId}/don-hang/${dot.order.id}/thanh-toan/${dot.id}/tep/${file.id}`,
        })),
        soTien: tien,
      });
    }

    for (const dot of fabDots) {
      const tien = soTien(dot.amount);
      if (tien <= 0) continue;
      const loai = chuanLoaiChi(dot.formTemplate);
      const projectId = dot.contract.project.id;
      rows.push({
        id: `chi:gc:${dot.id}`,
        side: "chi",
        sideLabel: "Chi",
        ngay: ngayTu(dot.paidOn) || ngayTu(dot.updatedAt),
        partyKind: "doi_tac",
        partyKindLabel: "Đối tác",
        partyId: dot.contract.partner.id,
        partyCode: dot.contract.partner.code,
        partyName: dot.contract.partner.name,
        projectId,
        projectCode: dot.contract.project.code,
        projectName: dot.contract.project.name,
        sourceKind: "gia_cong",
        sourceKindLabel: "Hợp đồng gia công",
        sourceId: dot.contract.id,
        sourceCode: dot.contract.code,
        sourceLabel: dot.contract.name || dot.contract.code,
        noiDung: dot.name?.trim() || orderPaymentKindLabel[loai],
        files: dot.files.map((file) => ({
          id: file.id,
          fileName: file.fileName,
          href: `/api/cong-trinh/${projectId}/gia-cong/${dot.contract.id}/thanh-toan/${dot.id}/tep/${file.id}`,
        })),
        soTien: tien,
      });
    }

    // Tạm ứng gia công cũ: chỉ lấy khi chưa có đợt chi mới (tránh đếm đôi). Không có file đính kèm.
    for (const tam of fabTams) {
      if (tam.contract.payments.length > 0) continue;
      const tien = soTien(tam.amount);
      if (tien <= 0) continue;
      rows.push({
        id: `chi:gc-tam:${tam.id}`,
        side: "chi",
        sideLabel: "Chi",
        ngay: ngayTu(tam.occurredOn),
        partyKind: "doi_tac",
        partyKindLabel: "Đối tác",
        partyId: tam.contract.partner.id,
        partyCode: tam.contract.partner.code,
        partyName: tam.contract.partner.name,
        projectId: tam.contract.project.id,
        projectCode: tam.contract.project.code,
        projectName: tam.contract.project.name,
        sourceKind: "gia_cong",
        sourceKindLabel: "Hợp đồng gia công",
        sourceId: tam.contract.id,
        sourceCode: tam.contract.code,
        sourceLabel: tam.contract.name || tam.contract.code,
        noiDung: tam.note?.trim() || "Tạm ứng",
        files: [],
        soTien: tien,
      });
    }

    for (const tam of vanTams) {
      const tien = soTien(tam.amount);
      if (tien <= 0) continue;
      rows.push({
        id: `chi:vc:${tam.id}`,
        side: "chi",
        sideLabel: "Chi",
        ngay: ngayTu(tam.occurredOn),
        partyKind: "doi_tac",
        partyKindLabel: "Đối tác",
        partyId: tam.contract.partner.id,
        partyCode: tam.contract.partner.code,
        partyName: tam.contract.partner.name,
        projectId: tam.contract.project.id,
        projectCode: tam.contract.project.code,
        projectName: tam.contract.project.name,
        sourceKind: "van_chuyen",
        sourceKindLabel: "Hợp đồng vận chuyển",
        sourceId: tam.contract.id,
        sourceCode: tam.contract.code,
        sourceLabel: tam.contract.name || tam.contract.code,
        noiDung: tam.note?.trim() || "Tạm ứng / chi vận chuyển",
        files: [],
        soTien: tien,
      });
    }

    for (const cp of chiPhis) {
      const tien = soTien(cp.amount);
      if (tien <= 0) continue;
      const nhom =
        cp.category in costCategoryLabel
          ? costCategoryLabel[cp.category as keyof typeof costCategoryLabel]
          : "Khác";
      const noiDung = cp.content?.trim() || cp.note?.trim() || nhom;
      rows.push({
        id: `chi:cp:${cp.id}`,
        side: "chi",
        sideLabel: "Chi",
        ngay: ngayTu(cp.occurredOn),
        partyKind: "nhan_vien",
        partyKindLabel: "Người chi",
        partyId: cp.payerId,
        partyCode: "",
        partyName: tenNguoiChi.get(cp.payerId) || "Chưa rõ người chi",
        projectId: cp.project.id,
        projectCode: cp.project.code,
        projectName: cp.project.name,
        sourceKind: "chi_phi_khac",
        sourceKindLabel: "Chi phí khác",
        sourceId: cp.id,
        sourceCode: cp.code,
        sourceLabel: `${nhom} · ${cp.code}`,
        noiDung,
        files: [],
        soTien: tien,
      });
    }
  }

  const loc = needle
    ? rows.filter((row) =>
        `${row.partyName} ${row.partyCode} ${row.projectName} ${row.projectCode} ${row.sourceCode} ${row.sourceLabel} ${row.noiDung} ${row.files.map((f) => f.fileName).join(" ")}`
          .toLowerCase()
          .includes(needle),
      )
    : rows;

  loc.sort((a, b) => {
    if (a.ngay !== b.ngay) return b.ngay.localeCompare(a.ngay);
    return b.soTien - a.soTien;
  });

  const thu = loc.filter((r) => r.side === "thu");
  const chi = loc.filter((r) => r.side === "chi");
  const tongThu = thu.reduce((t, r) => t + r.soTien, 0);
  const tongChi = chi.reduce((t, r) => t + r.soTien, 0);
  return {
    tongThu,
    tongChi,
    chenLech: tongThu - tongChi,
    soThu: thu.length,
    soChi: chi.length,
    rows: loc,
  };
}
