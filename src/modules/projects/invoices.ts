import type { User } from "@/shared/auth/types";
import { hasCapability } from "@/shared/auth/types";
import { prisma } from "@/shared/db";
import { AppError } from "@/shared/errors";
import { writeAudit } from "@/modules/system/audit";
import { assertAny, assertOwn, listOwner } from "@/modules/system/access";
import { nextCode } from "@/modules/system/codes";
import {
  invoiceKindLabel,
  invoiceMatchLabel,
  invoiceSourceByInvoiceKind,
  invoiceSourceKindLabel,
  parseInvoiceDate,
  parseInvoiceKind,
  parseInvoiceMatch,
  parseInvoiceMoney,
  parseInvoiceSourceKind,
  type InvoiceKind,
  type InvoiceMatchStatus,
  type InvoiceSourceKind,
} from "@/modules/projects/invoice-fields";
import { chuanNoiDungHopDong } from "@/modules/contracts/document";
import { isPartnerRole, partnerRoleLabel } from "@/modules/partners/roles";
import { tachVatDonHang } from "@/modules/projects/overview";
import { nhanContractStatus } from "@/shared/catalog/contract-status";

function nhanVaiTroDoiTac(roles: { role: string }[]) {
  const labels = roles
    .map((row) => row.role)
    .filter(isPartnerRole)
    .map((role) => partnerRoleLabel[role]);
  if (labels.length === 0) return "Đối tác";
  return labels.join(" · ");
}

export type InvoiceInput = {
  kind?: unknown;
  invoiceNo?: unknown;
  series?: unknown;
  issuedOn?: unknown;
  partyKind?: unknown;
  partyId?: unknown;
  partyName?: unknown;
  sourceKind?: unknown;
  sourceId?: unknown;
  content?: unknown;
  amountPreTax?: unknown;
  vatAmount?: unknown;
  amountWithTax?: unknown;
  matchStatus?: unknown;
  matchNote?: unknown;
  note?: unknown;
};

export type InvoiceSourceOption = {
  id: string;
  kind: InvoiceSourceKind;
  kindLabel: string;
  code: string;
  title: string;
  subtitle: string;
  label: string;
  /** Gợi ý đổ sẵn bên liên quan khi chọn nguồn. */
  partyHint: { partyKind: "doi_tac" | "khach_hang"; partyId: string; partyName: string } | null;
  /** Gợi ý đổ sẵn số tiền + nội dung từ chứng từ nguồn. */
  amountHint: {
    amountPreTax: number;
    vatAmount: number;
    content: string;
  } | null;
};

async function visibleProject(user: User, projectId: string) {
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) throw new AppError("Không tìm thấy công trình.", 404);
  assertOwn(user, "projects.view", "projects.view.assigned", project.ownerId);
  return project;
}

function present(row: {
  id: string;
  code: string;
  kind: string;
  invoiceNo: string;
  series: string;
  issuedOn: string;
  partyKind: string;
  partyId: string;
  partyName: string;
  sourceKind: string;
  sourceId: string;
  sourceLabel: string;
  content: string;
  amountPreTax: bigint;
  vatAmount: bigint;
  amountWithTax: bigint;
  matchStatus: string;
  matchNote: string;
  note: string;
}) {
  const kind = row.kind as InvoiceKind;
  const matchStatus = row.matchStatus as InvoiceMatchStatus;
  const sourceKind = row.sourceKind as InvoiceSourceKind | "";
  return {
    id: row.id,
    code: row.code,
    kind: row.kind,
    kindLabel: invoiceKindLabel[kind] ?? row.kind,
    invoiceNo: row.invoiceNo,
    series: row.series,
    issuedOn: row.issuedOn,
    partyKind: row.partyKind,
    partyId: row.partyId,
    partyName: row.partyName,
    sourceKind: row.sourceKind,
    sourceId: row.sourceId,
    sourceLabel: row.sourceLabel,
    sourceKindLabel: sourceKind && sourceKind in invoiceSourceKindLabel
      ? invoiceSourceKindLabel[sourceKind]
      : "",
    content: row.content,
    amountPreTax: Number(row.amountPreTax),
    vatAmount: Number(row.vatAmount),
    amountWithTax: Number(row.amountWithTax),
    matchStatus: row.matchStatus,
    matchLabel: invoiceMatchLabel[matchStatus] ?? row.matchStatus,
    matchNote: row.matchNote,
    note: row.note,
  };
}

type PartyResolved = {
  partyKind: "doi_tac" | "khach_hang";
  partyId: string;
  partyName: string;
  taxCode: string;
};

type SourceResolved = {
  sourceKind: string;
  sourceId: string;
  sourceLabel: string;
  /** Bên trên chứng từ nguồn — dùng thay cho chọn thủ công trên form. */
  party: PartyResolved | null;
};

async function docNguon(projectId: string, invoiceKind: InvoiceKind, input: InvoiceInput): Promise<SourceResolved> {
  const sourceKind = parseInvoiceSourceKind(input.sourceKind);
  const sourceId = String(input.sourceId ?? "").trim();
  if (!sourceKind || !sourceId) {
    throw new AppError(
      invoiceKind === "dau_ra"
        ? "Chọn hợp đồng khách làm chứng từ nguồn."
        : "Chọn đơn mua / HĐ gia công / HĐ vận chuyển làm chứng từ nguồn.",
      400,
    );
  }
  if (!invoiceSourceByInvoiceKind[invoiceKind].includes(sourceKind)) {
    throw new AppError(
      invoiceKind === "dau_vao"
        ? "Hóa đơn đầu vào chỉ gắn đơn mua, HĐ gia công hoặc HĐ vận chuyển."
        : "Hóa đơn đầu ra chỉ gắn hợp đồng khách.",
      400,
    );
  }

  if (sourceKind === "don_hang") {
    const order = await prisma.projectOrder.findFirst({
      where: { id: sourceId, projectId },
      select: {
        id: true,
        code: true,
        supplierName: true,
        partner: { select: { id: true, name: true } },
      },
    });
    if (!order) throw new AppError("Không tìm thấy đơn mua trên công trình này.", 400);
    const ten = order.partner?.name || order.supplierName || "Chưa rõ NCC";
    return {
      sourceKind,
      sourceId: order.id,
      sourceLabel: `${order.code} · ${ten}`,
      party: order.partner
        ? { partyKind: "doi_tac", partyId: order.partner.id, partyName: order.partner.name, taxCode: "" }
        : null,
    };
  }
  if (sourceKind === "gia_cong") {
    const hop = await prisma.fabricationContract.findFirst({
      where: { id: sourceId, projectId },
      select: { id: true, code: true, name: true, partner: { select: { id: true, name: true } } },
    });
    if (!hop) throw new AppError("Không tìm thấy HĐ gia công trên công trình này.", 400);
    return {
      sourceKind,
      sourceId: hop.id,
      sourceLabel: `${hop.code} · ${hop.name || hop.partner.name}`,
      party: { partyKind: "doi_tac", partyId: hop.partner.id, partyName: hop.partner.name, taxCode: "" },
    };
  }
  if (sourceKind === "van_chuyen") {
    const hop = await prisma.transportContract.findFirst({
      where: { id: sourceId, projectId },
      select: { id: true, code: true, name: true, partner: { select: { id: true, name: true } } },
    });
    if (!hop) throw new AppError("Không tìm thấy HĐ vận chuyển trên công trình này.", 400);
    return {
      sourceKind,
      sourceId: hop.id,
      sourceLabel: `${hop.code} · ${hop.name || hop.partner.name}`,
      party: { partyKind: "doi_tac", partyId: hop.partner.id, partyName: hop.partner.name, taxCode: "" },
    };
  }
  const hop = await prisma.contract.findFirst({
    where: { id: sourceId, projectId },
    select: { id: true, code: true, name: true, customer: { select: { id: true, name: true } } },
  });
  if (!hop) throw new AppError("Không tìm thấy hợp đồng khách trên công trình này.", 400);
  return {
    sourceKind,
    sourceId: hop.id,
    sourceLabel: `${hop.code} · ${hop.name || hop.customer.name}`,
    party: { partyKind: "khach_hang", partyId: hop.customer.id, partyName: hop.customer.name, taxCode: "" },
  };
}

async function readInput(input: InvoiceInput, projectId: string) {
  const kind = parseInvoiceKind(input.kind);
  const invoiceNo = String(input.invoiceNo ?? "").trim();
  if (!invoiceNo) throw new AppError("Nhập số hóa đơn.", 400);
  const series = String(input.series ?? "").trim();
  const issuedOn = parseInvoiceDate(input.issuedOn);
  // Bên trên hóa đơn luôn lấy từ chứng từ nguồn (không chọn lại trên form).
  const source = await docNguon(projectId, kind, input);
  if (!source.party) {
    throw new AppError("Chứng từ nguồn chưa gắn đối tác/khách hàng — cập nhật chứng từ gốc trước.", 400);
  }
  const party = source.party;
  const content = String(input.content ?? "").trim();
  if (!content) throw new AppError("Nhập nội dung trên hóa đơn.", 400);
  const amountPreTax = parseInvoiceMoney(input.amountPreTax, "tiền trước thuế");
  const vatAmount = parseInvoiceMoney(input.vatAmount, "tiền VAT");
  // Nếu client gửi sau thuế thì dùng; không thì tự cộng.
  let amountWithTax: bigint;
  const rawAfter = String(input.amountWithTax ?? "").trim();
  if (rawAfter) {
    amountWithTax = parseInvoiceMoney(input.amountWithTax, "tiền sau thuế");
  } else {
    amountWithTax = amountPreTax + vatAmount;
  }
  const matchStatus = parseInvoiceMatch(input.matchStatus);
  const matchNote = String(input.matchNote ?? "").trim();
  if (matchStatus === "lech" && !matchNote) throw new AppError("Ghi lý do khi hóa đơn lệch.", 400);
  const { party: _boPartyTrenNguon, ...sourceFields } = source;
  return {
    kind,
    invoiceNo,
    series,
    issuedOn,
    ...party,
    ...sourceFields,
    content,
    amountPreTax,
    vatAmount,
    amountWithTax,
    matchStatus,
    matchNote,
    note: String(input.note ?? "").trim(),
  };
}

/** Danh sách chứng từ nguồn để gắn hóa đơn — lọc theo đầu vào / đầu ra. */
export async function listInvoiceSources(user: User, projectId: string, invoiceKindRaw?: string, q?: string) {
  await visibleProject(user, projectId);
  const invoiceKind = invoiceKindRaw === "dau_ra" || invoiceKindRaw === "dau_vao"
    ? invoiceKindRaw
    : "dau_vao";
  const allowed = invoiceSourceByInvoiceKind[invoiceKind];
  const needle = String(q ?? "").trim().toLowerCase();
  const rows: InvoiceSourceOption[] = [];

  if (allowed.includes("don_hang")) {
    const orders = await prisma.projectOrder.findMany({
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
        partnerId: true,
        partner: { select: { id: true, name: true } },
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
      take: 50,
    });
    for (const order of orders) {
      const ten = order.partner?.name || order.supplierName || "Chưa rõ NCC";
      const loaiDon = order.kind === "nhom" ? "Đơn nhôm" : order.kind === "kinh" ? "Đơn kính" : "Đơn mua";
      const title = ten;
      const subtitle = `${order.code} · ${loaiDon}`;
      const label = `${order.code} · ${ten}`;
      if (needle && !`${ten} ${order.code} ${loaiDon}`.toLowerCase().includes(needle)) continue;
      const tach = tachVatDonHang(order);
      rows.push({
        id: order.id,
        kind: "don_hang",
        kindLabel: invoiceSourceKindLabel.don_hang,
        code: order.code,
        title,
        subtitle,
        label,
        partyHint: order.partner
          ? { partyKind: "doi_tac", partyId: order.partner.id, partyName: order.partner.name }
          : null,
        amountHint: tach.truocThue > 0 || tach.vat > 0
          ? {
              amountPreTax: tach.truocThue,
              vatAmount: tach.vat,
              content: `${loaiDon} ${order.code} · ${ten}`,
            }
          : null,
      });
    }
  }

  if (allowed.includes("gia_cong")) {
    const hops = await prisma.fabricationContract.findMany({
      where: { projectId },
      select: {
        id: true,
        code: true,
        name: true,
        status: true,
        partner: { select: { id: true, name: true } },
        lines: { select: { amount: true, taxBps: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 50,
    });
    for (const hop of hops) {
      const ten = hop.partner.name;
      const title = ten;
      // Dòng phụ: mã · tên HĐ (nếu có) · trạng thái — không nhét lại tên đối tác.
      const parts = [hop.code, hop.name?.trim() || "", nhanContractStatus(hop.status)].filter(Boolean);
      const subtitle = parts.join(" · ");
      const label = `${hop.code} · ${ten}`;
      if (needle && !`${ten} ${hop.code} ${hop.name ?? ""}`.toLowerCase().includes(needle)) continue;
      let truoc = 0;
      let vat = 0;
      for (const line of hop.lines) {
        truoc += line.amount;
        vat += Math.round((line.amount * line.taxBps) / 10000);
      }
      rows.push({
        id: hop.id,
        kind: "gia_cong",
        kindLabel: invoiceSourceKindLabel.gia_cong,
        code: hop.code,
        title,
        subtitle,
        label,
        partyHint: { partyKind: "doi_tac", partyId: hop.partner.id, partyName: hop.partner.name },
        amountHint: truoc > 0 || vat > 0
          ? {
              amountPreTax: truoc,
              vatAmount: vat,
              content: hop.name?.trim() || `Gia công ${hop.code} · ${ten}`,
            }
          : null,
      });
    }
  }

  if (allowed.includes("van_chuyen")) {
    const hops = await prisma.transportContract.findMany({
      where: { projectId },
      select: {
        id: true,
        code: true,
        name: true,
        status: true,
        partner: { select: { id: true, name: true } },
        lines: { select: { amount: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 50,
    });
    for (const hop of hops) {
      const ten = hop.partner.name;
      const title = ten;
      const parts = [hop.code, hop.name?.trim() || "", nhanContractStatus(hop.status)].filter(Boolean);
      const subtitle = parts.join(" · ");
      const label = `${hop.code} · ${ten}`;
      if (needle && !`${ten} ${hop.code} ${hop.name ?? ""}`.toLowerCase().includes(needle)) continue;
      const truoc = hop.lines.reduce((t, line) => t + line.amount, 0);
      rows.push({
        id: hop.id,
        kind: "van_chuyen",
        kindLabel: invoiceSourceKindLabel.van_chuyen,
        code: hop.code,
        title,
        subtitle,
        label,
        partyHint: { partyKind: "doi_tac", partyId: hop.partner.id, partyName: hop.partner.name },
        amountHint: truoc > 0
          ? {
              amountPreTax: truoc,
              vatAmount: 0,
              content: hop.name?.trim() || `Vận chuyển ${hop.code} · ${ten}`,
            }
          : null,
      });
    }
  }

  if (allowed.includes("hop_dong")) {
    const hops = await prisma.contract.findMany({
      where: { projectId },
      select: {
        id: true,
        code: true,
        name: true,
        kind: true,
        contentJson: true,
        customer: { select: { id: true, name: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 50,
    });
    for (const hop of hops) {
      const ten = hop.customer.name;
      const loaiHd = hop.kind === "mua_ban" ? "Mua bán" : "Thi công";
      const title = ten;
      const parts = [hop.code, hop.name?.trim() || "", loaiHd].filter(Boolean);
      const subtitle = parts.join(" · ");
      const label = `${hop.code} · ${ten}`;
      if (needle && !`${ten} ${hop.code} ${hop.name ?? ""} ${loaiHd}`.toLowerCase().includes(needle)) continue;
      const content = chuanNoiDungHopDong(hop.contentJson);
      const truoc = content ? Math.max(0, Math.round(Number(content.gia_tri_truoc_thue || 0))) : 0;
      const vat = content ? Math.max(0, Math.round(Number(content.thue_gtgt || 0))) : 0;
      rows.push({
        id: hop.id,
        kind: "hop_dong",
        kindLabel: invoiceSourceKindLabel.hop_dong,
        code: hop.code,
        title,
        subtitle,
        label,
        partyHint: { partyKind: "khach_hang", partyId: hop.customer.id, partyName: hop.customer.name },
        amountHint: truoc > 0 || vat > 0
          ? {
              amountPreTax: truoc,
              vatAmount: vat,
              content: hop.name?.trim() || `Hợp đồng ${hop.code} · ${ten}`,
            }
          : null,
      });
    }
  }

  return rows;
}

/** Gợi ý chọn đối tác + khách hàng cho form hóa đơn công trình. */
export async function listInvoiceParties(user: User, projectId: string, q?: string) {
  await visibleProject(user, projectId);
  const needle = String(q ?? "").trim();
  const partnerWhere = {
    status: "dang_dung",
    ...(needle
      ? {
          OR: [
            { code: { contains: needle, mode: "insensitive" as const } },
            { name: { contains: needle, mode: "insensitive" as const } },
            { shortName: { contains: needle, mode: "insensitive" as const } },
            { taxCode: { contains: needle } },
          ],
        }
      : {}),
  };
  const partners = await prisma.partner.findMany({
    where: partnerWhere,
    select: { id: true, code: true, name: true, roles: { select: { role: true } } },
    orderBy: { name: "asc" },
    take: 30,
  });

  const rows: { id: string; kind: "doi_tac" | "khach_hang"; kindLabel: string; code: string; name: string }[] = partners.map((row) => ({
    id: row.id,
    kind: "doi_tac",
    kindLabel: nhanVaiTroDoiTac(row.roles),
    code: row.code,
    name: row.name,
  }));

  if (hasCapability(user, "customers.view") || hasCapability(user, "customers.view.assigned")) {
    const scope = listOwner(user, "customers.view", "customers.view.assigned");
    const customers = await prisma.customer.findMany({
      where: {
        status: "dang_dung",
        ...(scope ? { ownerId: scope } : {}),
        ...(needle
          ? {
              OR: [
                { code: { contains: needle } },
                { name: { contains: needle } },
                { taxCode: { contains: needle } },
                { phone: { contains: needle } },
              ],
            }
          : {}),
      },
      select: { id: true, code: true, name: true },
      orderBy: { name: "asc" },
      take: 30,
    });
    for (const row of customers) {
      rows.push({
        id: row.id,
        kind: "khach_hang",
        kindLabel: "Khách hàng",
        code: row.code,
        name: row.name,
      });
    }
  }

  return rows.sort((a, b) => a.name.localeCompare(b.name, "vi"));
}

export async function listProjectInvoices(user: User, projectId: string, kind?: string) {
  await visibleProject(user, projectId);
  const loc = kind === "dau_vao" || kind === "dau_ra" ? kind : undefined;
  const rows = await prisma.projectInvoice.findMany({
    where: { projectId, ...(loc ? { kind: loc } : {}) },
    orderBy: [{ issuedOn: "desc" }, { createdAt: "desc" }],
  });
  return rows.map(present);
}

export async function createProjectInvoice(user: User, projectId: string, input: InvoiceInput, now = new Date()) {
  assertAny(user, ["projects.update", "projects.create"]);
  const project = await visibleProject(user, projectId);
  const data = await readInput(input, project.id);
  const row = await prisma.$transaction(async (tx) => {
    const code = await nextCode(tx, "HDN", now);
    const created = await tx.projectInvoice.create({
      data: { ...data, code, projectId: project.id },
    });
    await writeAudit(tx, user.id, "tao", "hoa_don", created.id, `Tạo hóa đơn ${created.code} · ${invoiceKindLabel[data.kind]}`);
    return created;
  });
  return present(row);
}

export async function updateProjectInvoice(user: User, projectId: string, invoiceId: string, input: InvoiceInput) {
  assertAny(user, ["projects.update", "projects.create"]);
  await visibleProject(user, projectId);
  const current = await prisma.projectInvoice.findFirst({ where: { id: invoiceId, projectId } });
  if (!current) throw new AppError("Không tìm thấy hóa đơn.", 404);
  const data = await readInput(input, projectId);
  const row = await prisma.$transaction(async (tx) => {
    const updated = await tx.projectInvoice.update({ where: { id: current.id }, data });
    await writeAudit(tx, user.id, "sua", "hoa_don", updated.id, `Sửa hóa đơn ${updated.code}`);
    return updated;
  });
  return present(row);
}

export async function deleteProjectInvoice(user: User, projectId: string, invoiceId: string) {
  assertAny(user, ["projects.update", "projects.create"]);
  await visibleProject(user, projectId);
  const current = await prisma.projectInvoice.findFirst({ where: { id: invoiceId, projectId } });
  if (!current) throw new AppError("Không tìm thấy hóa đơn.", 404);
  await prisma.$transaction(async (tx) => {
    await tx.projectInvoice.delete({ where: { id: current.id } });
    await writeAudit(tx, user.id, "xoa", "hoa_don", current.id, `Xóa hóa đơn ${current.code}`);
  });
  return { ok: true };
}
