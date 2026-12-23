import type { Prisma } from "@prisma/client";
import type { User } from "@/shared/auth/types";
import { prisma } from "@/shared/db";
import { AppError } from "@/shared/errors";
import { writeAudit } from "@/modules/system/audit";
import { assertAny, assertOwn, listOwner } from "@/modules/system/access";
import { nextCode } from "@/modules/system/codes";
import { rejectAdminPayload, seesAdminPrice } from "@/modules/contracts/guard";
import {
  chuanTrangThaiHopDong,
  contractKindLabel,
  hopDongKhoaNoiDung,
  laTrangThaiHopDong,
  scopeKindLabel,
  type ContractWorkStatus,
} from "@/modules/contracts/labels";
import { linePretax, placementError, sumLeaves, type ScopeLine } from "@/modules/contracts/money";
import { currentQuantity, fabricationOver } from "@/modules/contracts/quantity";
import { dongBoTrangThaiTuHopDong } from "@/modules/projects/stage";
import { isYmd, todayYmd } from "@/shared/lib/dates";
import {
  apGiaTriVaoNoiDung,
  chuanNoiDungHopDong,
  dongGiaTriHienThi,
  seedContractContent,
  type ContractContent,
} from "@/modules/contracts/document";
import { applyTax } from "@/modules/quotations/calc";
import { chuanDotThanhToan } from "@/modules/quotations/document";

const include = {
  project: { select: { id: true, code: true, name: true, ownerId: true, vatPercent: true } },
  customer: { select: { id: true, code: true, name: true } },
  quotationVersion: { select: { id: true, number: true, quotation: { select: { id: true, code: true } } } },
  lines: { orderBy: { sortOrder: "asc" as const } },
  milestones: { orderBy: { sortOrder: "asc" as const } },
  payments: { orderBy: { sortOrder: "asc" as const } },
  changes: { orderBy: { createdAt: "asc" as const } },
} satisfies Prisma.ContractInclude;

/** VAT trên công trình → taxBps cho applyTax. null = chưa chốt (không tính thuế). */
function taxBpsTuCongTrinh(vatPercent: number | null | undefined) {
  if (vatPercent === null || vatPercent === undefined) return -1;
  return Math.round(Number(vatPercent)) * 100;
}

type ContractRow = Prisma.ContractGetPayload<{ include: typeof include }>;

function optionalInt(value: unknown, label: string) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0) throw new AppError(`${label} phải là số nguyên không âm hoặc để trống.`, 400);
  return number;
}

function optionalDelta(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  if (!Number.isInteger(number)) throw new AppError("Chênh số bộ phải là số nguyên hoặc để trống.", 400);
  return number;
}

/** Một công trình chỉ được có một hợp đồng khách. */
async function assertCongTrinhChuaCoHopDong(
  db: { contract: { findFirst: typeof prisma.contract.findFirst } },
  projectId: string,
) {
  const daCo = await db.contract.findFirst({
    where: { projectId },
    select: { code: true },
    orderBy: { createdAt: "asc" },
  });
  if (daCo) throw new AppError(`Công trình đã có hợp đồng ${daCo.code}. Mỗi công trình chỉ có một hợp đồng.`, 400);
}

function frozen(row: { status: string; signStatus: string; effectStatus: string }) {
  return hopDongKhoaNoiDung(row.status) || row.signStatus === "da_ky" || row.effectStatus !== "chua_hieu_luc";
}

function assertDraft(row: { status: string; signStatus: string; effectStatus: string }) {
  if (frozen(row)) throw new AppError("Hợp đồng đã ký hoặc đã hiệu lực. Đổi phạm vi và giá phải qua đề xuất phát sinh.", 400);
}

function docTrangThai(value: unknown, fallback: string): ContractWorkStatus {
  const text = String(value ?? "").trim() || fallback;
  if (!laTrangThaiHopDong(text)) throw new AppError("Trạng thái hợp đồng không hợp lệ.", 400);
  return text;
}

/** Đồng bộ chiều ký / thanh lý cũ để báo cáo vẫn đọc được. */
function dongBoTrangThai(status: ContractWorkStatus, executionHienTai: string) {
  const daKy = status === "da_ky" || status === "da_thanh_ly";
  return {
    status,
    signStatus: daKy ? "da_ky" : "chua_ky",
    executionStatus:
      status === "da_thanh_ly" ? "da_thanh_ly" : executionHienTai === "da_thanh_ly" ? "dang_thuc_hien" : executionHienTai,
  };
}

async function load(user: User, id: string) {
  const row = await prisma.contract.findUnique({ where: { id }, include });
  if (!row) throw new AppError("Không tìm thấy hợp đồng.", 404);
  assertOwn(user, "contracts.view", "contracts.view.assigned", row.ownerId);
  return row;
}

function toScope(row: ContractRow): ScopeLine[] {
  return row.lines.map((line) => ({
    id: line.id,
    parentId: line.parentId,
    kind: line.kind,
    quantity: line.quantity,
    signedUnitPrice: line.signedUnitPrice,
    adminUnitPrice: line.adminUnitPrice,
    widthMm: line.widthMm,
    heightMm: line.heightMm,
    taxBps: line.taxBps,
  }));
}

export function presentContract(user: User, row: ContractRow) {
  const admin = seesAdminPrice(user);
  const effectiveDeltas = new Map<string, Array<number | null>>();
  for (const change of row.changes) {
    if (change.status !== "hieu_luc" || !change.lineId) continue;
    const list = effectiveDeltas.get(change.lineId) ?? [];
    list.push(change.deltaQuantity);
    effectiveDeltas.set(change.lineId, list);
  }
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    kind: row.kind,
    project: row.project,
    customer: row.customer,
    quotation: row.quotationVersion
      ? {
          id: row.quotationVersion.quotation.id,
          code: row.quotationVersion.quotation.code,
          versionId: row.quotationVersion.id,
          number: row.quotationVersion.number,
        }
      : null,
    signedOn: row.signedOn,
    status: chuanTrangThaiHopDong(row.status),
    customerTemplate: row.customerTemplateKey
      ? { fileName: row.customerTemplateFileName, kind: row.customerTemplateKind }
      : null,
    internalStatus: row.internalStatus,
    signStatus: row.signStatus,
    effectStatus: row.effectStatus,
    executionStatus: row.executionStatus,
    ownerId: row.ownerId,
    revision: row.revision,
    content: chuanNoiDungHopDong(row.contentJson),
    canSeeAdmin: admin,
    // Giữ cấu trúc cũ cho API phụ (phạm vi / mốc) — UI chính không dùng.
    lines: row.lines.map((line) => mapLine(line, admin, effectiveDeltas)),
    milestones: row.milestones,
    payments: row.payments.map((item) => ({
      ...item,
      amount: item.amount === null ? null : Number(item.amount),
      collected: null as null,
      source: "Kế hoạch thu.",
    })),
    changes: row.changes.map((item) => ({
      id: item.id,
      lineId: item.lineId,
      title: item.title,
      reason: item.reason,
      deltaQuantity: item.deltaQuantity,
      status: item.status,
    })),
  };
}

function mapLine(
  line: ContractRow["lines"][number],
  admin: boolean,
  deltas: Map<string, Array<number | null>>,
) {
  return {
    id: line.id,
    parentId: line.parentId,
    kind: line.kind,
    code: line.code,
    name: line.name,
    unit: line.unit,
    widthMm: line.widthMm,
    heightMm: line.heightMm,
    quantity: line.quantity,
    currentQuantity: currentQuantity(line.quantity, deltas.get(line.id) ?? []),
    signedUnitPrice: line.signedUnitPrice,
    signedAmount: linePretax(line.quantity, line.signedUnitPrice, line.widthMm, line.heightMm),
    adminUnitPrice: admin ? line.adminUnitPrice : null,
    adminAmount: admin ? linePretax(line.quantity, line.adminUnitPrice, line.widthMm, line.heightMm) : null,
    taxBps: line.taxBps,
    note: line.note,
  };
}

export async function listContracts(user: User, filters: { q?: string; projectId?: string }) {
  const owner = listOwner(user, "contracts.view", "contracts.view.assigned");
  const q = filters.q?.trim();
  const rows = await prisma.contract.findMany({
    where: {
      ...(owner ? { ownerId: owner } : {}),
      ...(filters.projectId ? { projectId: filters.projectId } : {}),
      ...(q
        ? {
            OR: [
              { code: { contains: q } },
              { name: { contains: q } },
              { customer: { name: { contains: q } } },
              { project: { name: { contains: q } } },
              { quotationVersion: { quotation: { code: { contains: q } } } },
            ],
          }
        : {}),
    },
    include,
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return rows.map((row) => presentContract(user, row));
}

export async function getContract(user: User, id: string) {
  const row = await load(user, id);
  const presented = presentContract(user, row);
  // Luôn chạy ensure: vá snapshot thiếu + đổ lại 3 dòng giá trị từ báo giá nếu trống.
  presented.content = await ensureContractContent(user, id);
  return presented;
}

export async function createContract(
  user: User,
  input: { projectId: string; customerId?: string; kind?: string; name?: string; signedOn?: string; quotationVersionId?: string },
  now = new Date(),
) {
  assertAny(user, ["contracts.create"]);
  if (input.quotationVersionId) {
    return createFromQuotation(user, input.quotationVersionId, {
      kind: input.kind,
      name: input.name,
      signedOn: input.signedOn,
    }, now);
  }
  const kind = input.kind && input.kind in contractKindLabel ? input.kind : "thi_cong";
  const project = await prisma.project.findUnique({ where: { id: input.projectId } });
  if (!project) throw new AppError("Không tìm thấy công trình.", 404);
  assertOwn(user, "projects.view", "projects.view.assigned", project.ownerId);
  const customerId = input.customerId || project.customerId;
  const customer = await prisma.customer.findUnique({ where: { id: customerId } });
  if (!customer || customer.status !== "dang_dung") throw new AppError("Đối tác không còn dùng được.", 400);
  const name = (input.name ?? "").trim() || `Hợp đồng ${project.name}`;
  const signedOn = String(input.signedOn ?? "").trim();
  if (signedOn && !isYmd(signedOn)) throw new AppError("Ngày ký không hợp lệ.", 400);
  return prisma.$transaction(async (tx) => {
    await assertCongTrinhChuaCoHopDong(tx, project.id);
    const code = await nextCode(tx, "HD", now);
    const contract = await tx.contract.create({
      data: {
        code,
        kind,
        name,
        projectId: project.id,
        customerId: customer.id,
        signedOn: signedOn || null,
        status: "dang_soan",
        signStatus: "chua_ky",
        ownerId: user.id,
      },
    });
    await dongBoTrangThaiTuHopDong(tx, project.id);
    await writeAudit(tx, user.id, "tao", "hop_dong", contract.id, `Tạo hợp đồng ${code}`);
    return contract;
  });
}

export async function createFromQuotation(
  user: User,
  versionId: string,
  input: { kind?: string; name?: string; signedOn?: string } | string = "thi_cong",
  now = new Date(),
) {
  assertAny(user, ["contracts.create", "quotations.create"]);
  const opts = typeof input === "string" ? { kind: input } : input;
  const loai = opts.kind && opts.kind in contractKindLabel ? opts.kind : "thi_cong";
  const signedOn = String(opts.signedOn ?? "").trim();
  if (signedOn && !isYmd(signedOn)) throw new AppError("Ngày ký không hợp lệ.", 400);
  const version = await prisma.quotationVersion.findUnique({
    where: { id: versionId },
    include: {
      quotation: true,
      contract: { select: { id: true } },
      items: { orderBy: { sortOrder: "asc" } },
    },
  });
  if (!version) throw new AppError("Không tìm thấy phiên bản báo giá.", 404);
  // Báo giá đã duyệt nội bộ là đủ để lập HĐ.
  if (version.internalStatus !== "da_duyet") throw new AppError("Chỉ lập hợp đồng từ báo giá đã duyệt.", 400);
  if (version.contract) return prisma.contract.findUniqueOrThrow({ where: { id: version.contract.id } });
  await assertCongTrinhChuaCoHopDong(prisma, version.quotation.projectId);
  assertOwn(user, "projects.view", "projects.view.assigned", version.ownerId);

  const { areaFromSizeMilli, normalizeAccessories } = await import("@/modules/quotations/calc");
  const ngay = todayYmd(now);
  const pretax = version.items
    .filter((item) => item.calcMethod !== "nhom")
    .reduce((sum, item) => sum + Number(item.pretax), 0);
  // Thuế GTGT lấy từ công trình, không lấy taxBps báo giá.
  const congTrinh = await prisma.project.findUnique({
    where: { id: version.quotation.projectId },
    select: { vatPercent: true, name: true, location: true },
  });
  const totals = applyTax(pretax, taxBpsTuCongTrinh(congTrinh?.vatPercent));
  const bank = await prisma.companyBankAccount.findFirst({
    where: { profileId: "mac-dinh" },
    orderBy: { sortOrder: "asc" },
  });
  const profile = await prisma.companyProfile.findUnique({ where: { id: "mac-dinh" } });
  const bankLine = bank
    ? [bank.accountNumber, bank.bankName, bank.branch].filter(Boolean).join(" — ")
    : "";

  return prisma.$transaction(async (tx) => {
    const again = await tx.contract.findUnique({ where: { quotationVersionId: version.id } });
    if (again) return again;
    await assertCongTrinhChuaCoHopDong(tx, version.quotation.projectId);
    const code = await nextCode(tx, "HD", now);
    const name = (opts.name ?? "").trim() || version.title.trim() || `Hợp đồng ${version.projectName || code}`;
    const content = seedContractContent({
      code,
      name,
      signedOn: signedOn || ngay,
      customer: {
        name: version.customerName,
        address: version.customerAddress,
        taxCode: version.customerTaxCode,
        phone: version.customerPhone,
        representativeName: version.customerRepresentativeName,
        representativeTitle: version.customerRepresentativeTitle,
      },
      company: {
        name: version.companyName || profile?.name || "",
        address: version.companyAddress || profile?.address || "",
        taxCode: version.companyTaxCode || profile?.taxCode || "",
        phone: version.companyPhone || profile?.phone || "",
        email: version.companyEmail || profile?.email || "",
        representativeName: version.representativeName || profile?.representativeName || "",
        representativeTitle: version.representativeTitle || profile?.representativeTitle || "",
        fieldLine: profile?.fieldLine || "",
        bankLine,
      },
      project: {
        name: congTrinh?.name || version.projectName,
        location: congTrinh?.location || version.projectLocation,
      },
      pretax: totals.pretax,
      taxAmount: totals.tax,
      posttax: totals.posttax,
      taxPercent: totals.retail ? null : totals.taxBps / 100,
      retail: totals.retail,
      paymentMilestones: chuanDotThanhToan(version.paymentMilestones),
      warrantyMonths: version.warrantyMonths,
    });
    const contract = await tx.contract.create({
      data: {
        code,
        kind: loai,
        name,
        projectId: version.quotation.projectId,
        customerId: version.quotation.customerId,
        quotationVersionId: version.id,
        signedOn: signedOn || null,
        status: "dang_soan",
        signStatus: "chua_ky",
        ownerId: user.id,
        contentJson: content,
      },
    });

    // Ghi nhận khách đồng ý nếu chưa có — lập HĐ đồng nghĩa đã chốt với khách.
    if (version.customerStatus !== "chap_thuan") {
      await tx.quotationVersion.updateMany({
        where: { quotationId: version.quotationId, customerStatus: "chap_thuan", id: { not: version.id } },
        data: { customerStatus: "da_thay_the" },
      });
      await tx.quotationVersion.update({
        where: { id: version.id },
        data: { customerStatus: "chap_thuan", acceptedOn: ngay, revision: { increment: 1 } },
      });
    }
    await dongBoTrangThaiTuHopDong(tx, version.quotation.projectId);

    // Hạng mục báo giá → phạm vi HĐ (ContractLine) + hạng mục công trình.
    let lineSort = 1;
    for (const item of version.items) {
      const laNhom = item.calcMethod === "nhom";
      // Nhóm chỉ để nhóm UI báo giá — không đưa vào phạm vi gia công.
      if (laNhom) continue;
      await tx.contractLine.create({
        data: {
          contractId: contract.id,
          kind: "ky_hieu",
          code: item.positionCode || "",
          name: item.name,
          unit: item.unit || "bộ",
          widthMm: item.widthMm,
          heightMm: item.heightMm,
          quantity: item.quantity || 0,
          signedUnitPrice: Number(item.mainUnitPrice) || null,
          taxBps: null,
          sortOrder: lineSort,
          note: item.note || `Từ báo giá ${version.quotation.code} v${version.number}`,
        },
      });
      lineSort += 1;
    }

    // Công trình đã có hạng mục thì giữ nguyên, không chép thêm từ báo giá kẻo cộng trùng.
    const daCoHangMuc = await tx.projectItem.count({ where: { projectId: version.quotation.projectId } });
    const cuoi = await tx.projectItem.findFirst({
      where: { projectId: version.quotation.projectId },
      orderBy: { sortOrder: "desc" },
      select: { sortOrder: true },
    });
    let sortOrder = (cuoi?.sortOrder ?? 0) + 1;
    for (const item of daCoHangMuc > 0 ? [] : version.items) {
      const laNhom = item.calcMethod === "nhom";
      let quantityMilli = 0;
      if (!laNhom) {
        if (item.areaOverrideMilli != null && item.areaOverrideMilli > 0) {
          quantityMilli = item.areaOverrideMilli;
        } else if (item.widthMm && item.heightMm && item.quantity) {
          quantityMilli = areaFromSizeMilli(item.widthMm, item.heightMm, item.quantity);
        } else if (item.quantity > 0) {
          quantityMilli = item.quantity * 1000;
        }
      }
      const accessories = laNhom ? [] : normalizeAccessories(item.accessories);
      await tx.projectItem.create({
        data: {
          projectId: version.quotation.projectId,
          sortOrder,
          kind: laNhom ? "nhom" : "item",
          symbol: item.positionCode || "",
          name: item.name,
          spec: item.spec || "",
          unit: item.unit || "bộ",
          widthMm: laNhom ? null : item.widthMm,
          heightMm: laNhom ? null : item.heightMm,
          quantity: laNhom ? 0 : item.quantity || 0,
          quantityMilli,
          // QuotationItem.mainUnitPrice là BigInt — ProjectItem.unitPrice vẫn Int.
          unitPrice: laNhom ? 0 : Number(item.mainUnitPrice),
          accessories,
          ownerId: version.ownerId || user.id,
          note: item.note || (laNhom ? "Nhóm từ báo giá" : `Từ báo giá ${version.quotationId}`),
        },
      });
      sortOrder += 1;
    }

    await writeAudit(tx, user.id, "tao", "hop_dong", contract.id, `Tạo ${code} từ báo giá ${version.quotationId} phiên bản ${version.number}`);
    return contract;
  });
}

export async function updateContract(user: User, id: string, body: Record<string, unknown>) {
  assertAny(user, ["contracts.update", "contracts.create"]);
  rejectAdminPayload(user, body);
  const current = await load(user, id);
  const revision = Number(body.revision);
  if (current.revision !== revision) throw new AppError("Hợp đồng vừa được cập nhật. Hãy tải lại.", 409);
  const name = String(body.name ?? current.name).trim() || current.name;
  const signedOnRaw = body.signedOn === undefined ? current.signedOn ?? "" : String(body.signedOn ?? "").trim();
  if (signedOnRaw && !isYmd(signedOnRaw)) throw new AppError("Ngày ký không hợp lệ.", 400);
  const content = body.content !== undefined ? chuanNoiDungHopDong(body.content) : null;
  if (body.content !== undefined && !content) throw new AppError("Nội dung hợp đồng không hợp lệ.", 400);
  if (content && hopDongKhoaNoiDung(current.status)) {
    throw new AppError("Hợp đồng đã ký. Nội dung thương mại không sửa trực tiếp.", 400);
  }
  const status = body.status === undefined ? chuanTrangThaiHopDong(current.status) : docTrangThai(body.status, current.status);
  if ((status === "da_ky" || status === "da_thanh_ly") && !signedOnRaw) {
    throw new AppError("Cần ngày ký trước khi ghi Đã ký hoặc Đã thanh lý.", 400);
  }
  if (status === "da_thanh_ly" && current.status !== "da_ky" && current.status !== "da_thanh_ly") {
    throw new AppError("Chỉ thanh lý hợp đồng đã ký.", 400);
  }
  const data: Prisma.ContractUpdateManyMutationInput = {
    name,
    signedOn: signedOnRaw || null,
    ...dongBoTrangThai(status, current.executionStatus),
    revision: { increment: 1 },
    ...(content ? { contentJson: content } : {}),
  };
  const updated = await prisma.contract.updateMany({ where: { id, revision }, data });
  if (updated.count === 0) throw new AppError("Hợp đồng vừa được cập nhật. Hãy tải lại.", 409);
  if (status !== current.status) {
    await dongBoTrangThaiTuHopDong(prisma, current.projectId);
  }
  await prisma.auditLog.create({ data: { actorId: user.id, action: "sua", entityType: "hop_dong", entityId: id, summary: `Cập nhật ${current.code}` } });
  return getContract(user, id);
}

/**
 * Tiền hàng từ báo giá + thuế GTGT từ công trình (project.vatPercent).
 */
async function tongTienHopDong(
  quotationVersionId: string | null | undefined,
  vatPercentCongTrinh: number | null | undefined,
) {
  if (!quotationVersionId) return null;
  const version = await prisma.quotationVersion.findUnique({
    where: { id: quotationVersionId },
    include: { items: true },
  });
  if (!version) return null;
  const pretax = version.items
    .filter((item) => item.calcMethod !== "nhom")
    .reduce((sum, item) => sum + Number(item.pretax), 0);
  const totals = applyTax(pretax, taxBpsTuCongTrinh(vatPercentCongTrinh));
  return {
    version,
    totals,
    taxPercent: totals.retail ? null : totals.taxBps / 100,
  };
}

/** Bổ sung nội dung HĐ; giá trị + VAT luôn bám báo giá (tiền) và công trình (thuế). */
export async function ensureContractContent(user: User, id: string): Promise<ContractContent> {
  const row = await load(user, id);
  const existing = chuanNoiDungHopDong(row.contentJson);
  const baoGia = await tongTienHopDong(row.quotationVersionId, row.project.vatPercent);

  if (existing && (existing.so_hd || existing.noi_dung_hd || existing.paymentTerms.length)) {
    // Có tiền từ BG → luôn cập nhật lại 3 dòng (VAT theo công trình).
    if (baoGia && baoGia.totals.pretax > 0) {
      const filled = apGiaTriVaoNoiDung(existing, {
        pretax: baoGia.totals.pretax,
        tax: baoGia.totals.tax,
        posttax: baoGia.totals.posttax,
        taxPercent: baoGia.taxPercent,
        retail: baoGia.totals.retail,
      });
      if (
        filled.gia_tri_truoc_thue !== existing.gia_tri_truoc_thue ||
        filled.thue_gtgt !== existing.thue_gtgt ||
        filled.gia_tri_sau_thue !== existing.gia_tri_sau_thue ||
        filled.thue_phan_tram !== existing.thue_phan_tram ||
        filled.gia_ban_le !== existing.gia_ban_le ||
        filled.dong_gia_tri_1 !== existing.dong_gia_tri_1 ||
        filled.dong_gia_tri_2 !== existing.dong_gia_tri_2 ||
        filled.dong_gia_tri_3 !== existing.dong_gia_tri_3
      ) {
        await prisma.contract.update({ where: { id: row.id }, data: { contentJson: filled } });
        return filled;
      }
      return filled;
    }
    // Không BG: nếu đã có trước thuế thì tính lại thuế theo công trình.
    if (existing.gia_tri_truoc_thue > 0) {
      const totals = applyTax(existing.gia_tri_truoc_thue, taxBpsTuCongTrinh(row.project.vatPercent));
      const filled = apGiaTriVaoNoiDung(existing, {
        pretax: totals.pretax,
        tax: totals.tax,
        posttax: totals.posttax,
        taxPercent: totals.retail ? null : totals.taxBps / 100,
        retail: totals.retail,
      });
      if (
        filled.dong_gia_tri_2 !== existing.dong_gia_tri_2 ||
        filled.dong_gia_tri_3 !== existing.dong_gia_tri_3 ||
        filled.thue_gtgt !== existing.thue_gtgt
      ) {
        await prisma.contract.update({ where: { id: row.id }, data: { contentJson: filled } });
        return filled;
      }
    }
    return existing;
  }

  const version = baoGia?.version ?? null;
  const profile = await prisma.companyProfile.findUnique({ where: { id: "mac-dinh" } });
  const bank = await prisma.companyBankAccount.findFirst({
    where: { profileId: "mac-dinh" },
    orderBy: { sortOrder: "asc" },
  });
  const bankLine = bank
    ? [bank.accountNumber, bank.bankName, bank.branch].filter(Boolean).join(" — ")
    : "";
  const totals = baoGia?.totals ?? applyTax(0, taxBpsTuCongTrinh(row.project.vatPercent));
  const content = seedContractContent({
    code: row.code,
    name: row.name,
    signedOn: row.signedOn,
    customer: {
      name: version?.customerName || row.customer.name,
      address: version?.customerAddress || "",
      taxCode: version?.customerTaxCode || "",
      phone: version?.customerPhone || "",
      representativeName: version?.customerRepresentativeName || "",
      representativeTitle: version?.customerRepresentativeTitle || "",
    },
    company: {
      name: version?.companyName || profile?.name || "",
      address: version?.companyAddress || profile?.address || "",
      taxCode: version?.companyTaxCode || profile?.taxCode || "",
      phone: version?.companyPhone || profile?.phone || "",
      email: version?.companyEmail || profile?.email || "",
      representativeName: version?.representativeName || profile?.representativeName || "",
      representativeTitle: version?.representativeTitle || profile?.representativeTitle || "",
      fieldLine: profile?.fieldLine || "",
      bankLine,
    },
    project: {
      name: version?.projectName || row.project.name,
      location: version?.projectLocation || "",
    },
    pretax: totals.pretax,
    taxAmount: totals.tax,
    posttax: totals.posttax,
    taxPercent: totals.retail ? null : totals.taxBps / 100,
    retail: totals.retail,
    paymentMilestones: chuanDotThanhToan(version?.paymentMilestones),
  });
  await prisma.contract.update({ where: { id: row.id }, data: { contentJson: content } });
  return content;
}

export async function addLine(user: User, id: string, body: Record<string, unknown>) {
  assertAny(user, ["contracts.update", "contracts.create"]);
  rejectAdminPayload(user, body);
  const current = await load(user, id);
  assertDraft(current);
  const kind = String(body.kind ?? "ky_hieu");
  if (!(kind in scopeKindLabel)) throw new AppError("Loại phạm vi không hợp lệ.", 400);
  const name = String(body.name ?? "").trim();
  if (!name) throw new AppError("Cần tên điểm, nhà hoặc ký hiệu.", 400);
  const parentId = typeof body.parentId === "string" && body.parentId ? body.parentId : null;
  const parent = parentId ? current.lines.find((line) => line.id === parentId) : null;
  if (parentId && !parent) throw new AppError("Nhánh cha không thuộc hợp đồng này.", 400);
  const place = placementError(kind, parent?.kind ?? null);
  if (place) throw new AppError(place, 400);
  const sortOrder = current.lines.length + 1;
  await prisma.contractLine.create({
    data: {
      contractId: id,
      parentId,
      kind,
      code: String(body.code ?? "").trim(),
      name,
      unit: String(body.unit ?? "bộ").trim() || "bộ",
      widthMm: optionalInt(body.widthMm, "Rộng"),
      heightMm: optionalInt(body.heightMm, "Cao"),
      quantity: optionalInt(body.quantity, "Số bộ"),
      signedUnitPrice: optionalInt(body.signedUnitPrice, "Đơn giá ký"),
      adminUnitPrice: seesAdminPrice(user) ? optionalInt(body.adminUnitPrice, "Đơn giá quản trị") : null,
      taxBps: body.taxBps === undefined || body.taxBps === "" || body.taxBps === null ? null : optionalInt(body.taxBps, "Thuế suất"),
      sortOrder,
      note: String(body.note ?? ""),
    },
  });
  await prisma.contract.update({ where: { id }, data: { revision: { increment: 1 } } });
  return getContract(user, id);
}

export async function moveLine(user: User, id: string, body: Record<string, unknown>) {
  assertAny(user, ["contracts.update", "contracts.create"]);
  const current = await load(user, id);
  assertDraft(current);
  const line = current.lines.find((item) => item.id === String(body.lineId ?? ""));
  if (!line) throw new AppError("Không tìm thấy dòng phạm vi.", 404);
  const parentId = typeof body.parentId === "string" && body.parentId ? body.parentId : null;
  const parent = parentId ? current.lines.find((item) => item.id === parentId) : null;
  if (parentId && !parent) throw new AppError("Nhánh cha không thuộc hợp đồng này.", 400);
  if (parentId === line.id) throw new AppError("Không gắn một nhánh vào chính nó.", 400);
  const place = placementError(line.kind, parent?.kind ?? null);
  if (place) throw new AppError(place, 400);
  const descendants = new Set<string>();
  const walk = (nodeId: string) => {
    for (const child of current.lines) {
      if (child.parentId !== nodeId || descendants.has(child.id)) continue;
      descendants.add(child.id);
      walk(child.id);
    }
  };
  walk(line.id);
  if (parentId && descendants.has(parentId)) throw new AppError("Không đưa nhánh vào bên trong chính nó.", 400);
  await prisma.contractLine.update({ where: { id: line.id }, data: { parentId } });
  await prisma.contract.update({ where: { id }, data: { revision: { increment: 1 } } });
  return getContract(user, id);
}

export async function addMilestone(user: User, id: string, body: Record<string, unknown>) {
  assertAny(user, ["contracts.update", "contracts.create"]);
  const current = await load(user, id);
  const name = String(body.name ?? "").trim();
  if (!name) throw new AppError("Cần tên mốc.", 400);
  await prisma.contractMilestone.create({
    data: {
      contractId: id,
      name,
      planOn: String(body.planOn ?? "").trim() || null,
      note: String(body.note ?? "Mốc nội bộ, không sửa hạn cam kết trên hợp đồng đã ký."),
      sortOrder: current.milestones.length + 1,
    },
  });
  return getContract(user, id);
}

/** Thêm đợt thu vận hành (độc lập điều khoản HĐ). Giữ API cũ trả về cả hợp đồng. */
export async function addPayment(user: User, id: string, body: Record<string, unknown>) {
  const { createContractPayment } = await import("@/modules/contracts/payments");
  await createContractPayment(user, id, body);
  return getContract(user, id);
}

export async function addChange(user: User, id: string, body: Record<string, unknown>) {
  assertAny(user, ["contracts.update", "contracts.create"]);
  const current = await load(user, id);
  const title = String(body.title ?? "").trim();
  if (!title) throw new AppError("Cần nội dung phát sinh.", 400);
  const lineId = typeof body.lineId === "string" && body.lineId ? body.lineId : null;
  if (lineId && !current.lines.some((line) => line.id === lineId)) throw new AppError("Ký hiệu không thuộc hợp đồng này.", 400);
  await prisma.contractChange.create({
    data: {
      contractId: id,
      lineId,
      title,
      reason: String(body.reason ?? ""),
      deltaQuantity: optionalDelta(body.deltaQuantity),
      status: "nhap",
    },
  });
  return getContract(user, id);
}

export async function actContract(user: User, id: string, action: string, body: Record<string, unknown>) {
  const current = await load(user, id);
  if (action === "gui-duyet") {
    assertAny(user, ["contracts.submit", "contracts.create"]);
    if (current.internalStatus !== "nhap" && current.internalStatus !== "yeu_cau_chinh") throw new AppError("Chỉ gửi duyệt từ bản nháp.", 400);
    if (!current.name.trim()) throw new AppError("Cần tên hợp đồng trước khi gửi duyệt.", 400);
    await prisma.contract.update({ where: { id }, data: { internalStatus: "cho_duyet", revision: { increment: 1 } } });
  } else if (action === "duyet") {
    assertAny(user, ["contracts.approve"]);
    if (current.ownerId === user.id) throw new AppError("Người lập không tự duyệt hợp đồng của mình. Chính sách duyệt chưa được khách chốt thêm cấp.", 400);
    if (current.internalStatus !== "cho_duyet") throw new AppError("Hợp đồng không đang chờ duyệt.", 400);
    await prisma.contract.update({ where: { id }, data: { internalStatus: "da_duyet", revision: { increment: 1 } } });
  } else if (action === "yeu-cau-sua") {
    assertAny(user, ["contracts.approve"]);
    if (current.ownerId === user.id) throw new AppError("Người lập không tự yêu cầu chỉnh hợp đồng đang chờ mình duyệt.", 400);
    if (current.internalStatus !== "cho_duyet") throw new AppError("Hợp đồng không đang chờ duyệt.", 400);
    await prisma.contract.update({ where: { id }, data: { internalStatus: "yeu_cau_chinh", revision: { increment: 1 } } });
  } else if (action === "rut-nhap") {
    assertAny(user, ["contracts.submit", "contracts.update"]);
    if (current.internalStatus !== "cho_duyet") throw new AppError("Chỉ rút bản đang chờ duyệt.", 400);
    await prisma.contract.update({ where: { id }, data: { internalStatus: "nhap", revision: { increment: 1 } } });
  } else if (action === "ghi-ky") {
    assertAny(user, ["contracts.sign"]);
    if (current.internalStatus !== "da_duyet") throw new AppError("Nội bộ chưa duyệt thì chưa ghi nhận ký.", 400);
    const signedOn = String(body.signedOn ?? "").trim();
    if (!signedOn) throw new AppError("Cần ngày ký.", 400);
    await prisma.contract.update({
      where: { id },
      data: { status: "da_ky", signStatus: "da_ky", signedOn, revision: { increment: 1 } },
    });
    await dongBoTrangThaiTuHopDong(prisma, current.projectId);
  } else if (action === "ghi-hieu-luc") {
    assertAny(user, ["contracts.effect"]);
    if (current.signStatus !== "da_ky") throw new AppError("Chưa ghi nhận ký thì chưa đặt hiệu lực.", 400);
    const effectiveOn = String(body.effectiveOn ?? "").trim();
    if (!effectiveOn) throw new AppError("Cần ngày hiệu lực.", 400);
    await prisma.contract.update({
      where: { id },
      data: { effectStatus: "co_hieu_luc", executionStatus: "dang_thuc_hien", revision: { increment: 1 } },
    });
    void effectiveOn;
  } else if (action === "hieu-luc-phu-luc") {
    assertAny(user, ["contracts.effect"]);
    const changeId = String(body.changeId ?? "");
    const change = current.changes.find((item) => item.id === changeId);
    if (!change || change.status !== "chap_thuan") throw new AppError("Chỉ ghi hiệu lực phụ lục đã được chấp thuận nội bộ.", 400);
    if (change.lineId && change.deltaQuantity !== null) {
      const line = current.lines.find((item) => item.id === change.lineId);
      const base = line?.quantity ?? null;
      const applied = current.changes.filter((item) => item.lineId === change.lineId && item.status === "hieu_luc").map((item) => item.deltaQuantity);
      const next = currentQuantity(base, [...applied, change.deltaQuantity]);
      if (next !== null && next < 0) throw new AppError("Giảm phạm vi xuống dưới 0. Chưa có nghiệm thu để đối chiếu; không xóa lịch sử.", 400);
    }
    await prisma.contractChange.update({ where: { id: change.id }, data: { status: "hieu_luc" } });
  } else if (action === "chap-thuan-phat-sinh") {
    assertAny(user, ["contracts.approve"]);
    if (current.ownerId === user.id) throw new AppError("Người lập không tự duyệt phát sinh của mình.", 400);
    const change = current.changes.find((item) => item.id === String(body.changeId ?? ""));
    if (!change || (change.status !== "nhap" && change.status !== "cho_duyet")) throw new AppError("Phát sinh không ở trạng thái chờ xử lý.", 400);
    await prisma.contractChange.update({ where: { id: change.id }, data: { status: "chap_thuan" } });
  } else {
    throw new AppError("Thao tác không hợp lệ.", 400);
  }
  await prisma.auditLog.create({ data: { actorId: user.id, action, entityType: "hop_dong", entityId: id, summary: `${action} ${current.code}` } });
  return getContract(user, id);
}

export async function checkQuantity(user: User, id: string, body: Record<string, unknown>) {
  const current = await load(user, id);
  const line = current.lines.find((item) => item.id === String(body.lineId ?? ""));
  if (!line) throw new AppError("Không tìm thấy ký hiệu.", 404);
  if (body.daGiao === undefined || body.them === undefined) throw new AppError("Cần số đã giao và số định giao thêm từ phân hệ gia công.", 400);
  const assigned = Number(body.daGiao);
  const adding = Number(body.them);
  if (!Number.isInteger(assigned) || !Number.isInteger(adding) || assigned < 0 || adding < 0) throw new AppError("Khối lượng kiểm tra phải là số nguyên không âm.", 400);
  const scope = toScope(current);
  const base = scope.find((item) => item.id === line.id)?.quantity ?? null;
  const deltas = current.changes.filter((item) => item.lineId === line.id && item.status === "hieu_luc").map((item) => item.deltaQuantity);
  const contractQty = currentQuantity(base, deltas);
  if (contractQty === null) return { known: false, message: "Chưa có số bộ hợp đồng cho ký hiệu này." };
  const result = fabricationOver(contractQty, assigned, adding);
  return { known: true, contractQty, ...result, message: result.over > 0 ? `Vượt ${result.over} so với khối lượng hợp đồng hiện hành.` : "Chưa vượt khối lượng hợp đồng." };
}
