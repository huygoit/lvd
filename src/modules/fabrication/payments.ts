import type { User } from "@/shared/auth/types";
import { hasAnyCapability, hasCapability } from "@/shared/auth/types";
import { prisma } from "@/shared/db";
import { AppError } from "@/shared/errors";
import { assertOwn } from "@/modules/system/access";
import { writeAudit } from "@/modules/system/audit";
import {
  chuanLoaiChi,
  orderPaymentKinds,
  orderPaymentStatuses,
} from "@/modules/projects/order-payment-labels";
import { kiemMotTep, loaiNoiDung, tieuDeTaiXuong } from "@/modules/projects/document-check";
import { docTep, ghiTep, khoaMoi, noiLuuHienTai, xoaTep, type NoiLuu } from "@/modules/projects/document-store";

export type FabPaymentKind = (typeof orderPaymentKinds)[number];
export type FabPaymentStatus = (typeof orderPaymentStatuses)[number];

function batXem(user: User) {
  if (!hasCapability(user, "fabrication.view") && !hasAnyCapability(user, ["projects.view", "projects.view.assigned", "projects.update", "projects.create"])) {
    throw new AppError("Bạn không có quyền xem hợp đồng gia công.", 403);
  }
}

function batSua(user: User) {
  if (!hasAnyCapability(user, ["fabrication.create", "fabrication.update", "projects.update", "projects.create"])) {
    throw new AppError("Bạn không có quyền sửa hợp đồng gia công.", 403);
  }
}

function laLoai(value: unknown): value is FabPaymentKind {
  return typeof value === "string" && (orderPaymentKinds as readonly string[]).includes(value);
}

function laTrangThai(value: unknown): value is FabPaymentStatus {
  return typeof value === "string" && (orderPaymentStatuses as readonly string[]).includes(value);
}

function optionalPercent(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0 || number > 100) {
    throw new AppError("% phải là số nguyên 0–100 hoặc để trống.", 400);
  }
  return number;
}

function optionalAmount(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0) {
    throw new AppError("Số tiền phải là số nguyên không âm hoặc để trống.", 400);
  }
  return number;
}

function optionalPaidOn(value: unknown) {
  if (value === null || value === undefined) return "";
  const text = String(value).trim();
  if (!text) return "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    throw new AppError("Ngày chi phải dạng YYYY-MM-DD hoặc để trống.", 400);
  }
  return text;
}

function noiCuaBanGhi(store: string): NoiLuu {
  return store === "s3" ? "s3" : "may_chu";
}

function mapPayment<T extends {
  id: string;
  name: string;
  percent: number | null;
  amount: number | null;
  formTemplate: string;
  status: string;
  paidOn: string;
  payerId: string;
  note: string;
  sortOrder: number;
  files: Array<{ id: string; fileName: string; size: number; kind: string; createdAt: Date }>;
}>(row: T) {
  return {
    id: row.id,
    name: row.name,
    percent: row.percent,
    amount: row.amount,
    formTemplate: chuanLoaiChi(row.formTemplate),
    status: laTrangThai(row.status) ? row.status : "chua_chi",
    paidOn: row.paidOn,
    payerId: row.payerId,
    note: row.note,
    sortOrder: row.sortOrder,
    files: row.files.map((file) => ({
      id: file.id,
      fileName: file.fileName,
      size: file.size,
      kind: file.kind,
      createdAt: file.createdAt.toISOString(),
    })),
  };
}

async function loadHop(
  user: User,
  projectId: string,
  contractId: string,
) {
  batXem(user);
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, ownerId: true, code: true },
  });
  if (!project) throw new AppError("Không tìm thấy công trình.", 404);
  assertOwn(user, "projects.view", "projects.view.assigned", project.ownerId);

  const contract = await prisma.fabricationContract.findFirst({
    where: { id: contractId, projectId },
    select: {
      id: true,
      code: true,
      name: true,
      partner: { select: { name: true } },
      lines: { select: { amount: true, taxBps: true } },
      advances: {
        orderBy: [{ occurredOn: "asc" }, { createdAt: "asc" }],
        select: { occurredOn: true, amount: true, payerId: true, note: true },
      },
      payments: {
        orderBy: { sortOrder: "asc" },
        include: { files: { orderBy: { createdAt: "asc" } } },
      },
    },
  });
  if (!contract) throw new AppError("Không tìm thấy hợp đồng gia công.", 404);
  return { project, contract };
}

function giaTriHopDong(lines: { amount: number; taxBps: number }[]) {
  const truocThue = lines.reduce((tong, dong) => tong + dong.amount, 0);
  const tienThue = lines.reduce((tong, dong) => tong + Math.round((dong.amount * dong.taxBps) / 10000), 0);
  return truocThue + tienThue;
}

/**
 * Lần đầu mở: nếu chưa có đợt chi nhưng đã có tạm ứng cũ → chuyển thành đợt đã chi.
 */
async function damBaoDotTuTamUng(contract: {
  id: string;
  payments: unknown[];
  advances: { occurredOn: string; amount: number; payerId: string; note: string }[];
}) {
  if (contract.payments.length > 0 || contract.advances.length === 0) return;
  await prisma.fabricationPayment.createMany({
    data: contract.advances.map((dong, index) => ({
      contractId: contract.id,
      name: dong.note.trim() || `Thanh toán ${index + 1}`,
      percent: null,
      amount: dong.amount,
      formTemplate: index === 0 ? "tam_ung" : "thanh_toan",
      status: "da_chi",
      paidOn: dong.occurredOn || "",
      payerId: dong.payerId || "",
      note: dong.note || "",
      sortOrder: index + 1,
    })),
  });
}

async function chuanPayerId(value: unknown) {
  const payerId = String(value ?? "").trim();
  if (!payerId) return "";
  const staff = await prisma.staff.findFirst({ where: { id: payerId, active: true }, select: { id: true } });
  if (!staff) throw new AppError("Chọn người chi trong danh sách nhân viên.", 400);
  return staff.id;
}

export async function listFabricationPayments(user: User, projectId: string, contractId: string) {
  const { contract } = await loadHop(user, projectId, contractId);
  await damBaoDotTuTamUng(contract);
  const fresh =
    contract.payments.length === 0 ? (await loadHop(user, projectId, contractId)).contract : contract;
  return {
    contractId: fresh.id,
    code: fresh.code,
    partnerName: fresh.partner.name,
    name: fresh.name,
    giaTriHopDong: giaTriHopDong(fresh.lines),
    payments: fresh.payments.map(mapPayment),
  };
}

export async function createFabricationPayment(
  user: User,
  projectId: string,
  contractId: string,
  body: Record<string, unknown>,
) {
  batSua(user);
  const { contract } = await loadHop(user, projectId, contractId);
  await damBaoDotTuTamUng(contract);

  const name = String(body.name ?? "").trim();
  if (!name) throw new AppError("Cần nội dung đợt chi.", 400);
  const percent = optionalPercent(body.percent);
  const amount = optionalAmount(body.amount);
  const formTemplate = laLoai(body.formTemplate) ? body.formTemplate : "tam_ung";
  const status = laTrangThai(body.status) ? body.status : "chua_chi";
  const paidOn = body.paidOn !== undefined ? optionalPaidOn(body.paidOn) : "";
  const payerId = body.payerId !== undefined ? await chuanPayerId(body.payerId) : "";

  const cuoi = await prisma.fabricationPayment.findFirst({
    where: { contractId },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });
  const row = await prisma.fabricationPayment.create({
    data: {
      contractId,
      name,
      percent,
      amount,
      formTemplate,
      status,
      paidOn,
      payerId,
      note: String(body.note ?? ""),
      sortOrder: (cuoi?.sortOrder ?? 0) + 1,
    },
    include: { files: true },
  });
  await writeAudit(prisma, user.id, "them", "dot_chi_gia_cong", row.id, `Thêm đợt chi ${name} cho ${contract.code}`);
  return mapPayment(row);
}

export async function updateFabricationPayment(
  user: User,
  projectId: string,
  contractId: string,
  paymentId: string,
  body: Record<string, unknown>,
) {
  batSua(user);
  await loadHop(user, projectId, contractId);
  const row = await prisma.fabricationPayment.findFirst({ where: { id: paymentId, contractId } });
  if (!row) throw new AppError("Không tìm thấy đợt chi.", 404);

  const data: {
    name?: string;
    percent?: number | null;
    amount?: number | null;
    formTemplate?: string;
    status?: string;
    paidOn?: string;
    payerId?: string;
    note?: string;
    sortOrder?: number;
  } = {};

  if (body.name !== undefined) {
    const name = String(body.name ?? "").trim();
    if (!name) throw new AppError("Cần nội dung đợt chi.", 400);
    data.name = name;
  }
  if (body.percent !== undefined) data.percent = optionalPercent(body.percent);
  if (body.amount !== undefined) data.amount = optionalAmount(body.amount);
  if (body.formTemplate !== undefined) {
    if (!laLoai(body.formTemplate)) throw new AppError("Loại thanh toán không hợp lệ.", 400);
    data.formTemplate = body.formTemplate;
  }
  if (body.status !== undefined) {
    if (!laTrangThai(body.status)) throw new AppError("Trạng thái không hợp lệ.", 400);
    data.status = body.status;
  }
  if (body.paidOn !== undefined) data.paidOn = optionalPaidOn(body.paidOn);
  if (body.payerId !== undefined) data.payerId = await chuanPayerId(body.payerId);
  if (body.note !== undefined) data.note = String(body.note ?? "");
  if (body.sortOrder !== undefined) {
    const sortOrder = Number(body.sortOrder);
    if (!Number.isInteger(sortOrder) || sortOrder < 1) throw new AppError("Thứ tự không hợp lệ.", 400);
    data.sortOrder = sortOrder;
  }

  const updated = await prisma.fabricationPayment.update({
    where: { id: row.id },
    data,
    include: { files: { orderBy: { createdAt: "asc" } } },
  });
  return mapPayment(updated);
}

export async function deleteFabricationPayment(
  user: User,
  projectId: string,
  contractId: string,
  paymentId: string,
) {
  batSua(user);
  const { contract } = await loadHop(user, projectId, contractId);
  const row = await prisma.fabricationPayment.findFirst({
    where: { id: paymentId, contractId },
    include: { files: true },
  });
  if (!row) throw new AppError("Không tìm thấy đợt chi.", 404);

  for (const file of row.files) {
    await xoaTep(noiCuaBanGhi(file.store), file.storageKey).catch(() => undefined);
  }
  await prisma.fabricationPayment.delete({ where: { id: row.id } });
  await writeAudit(prisma, user.id, "xoa", "dot_chi_gia_cong", row.id, `Xóa đợt chi ${row.name} của ${contract.code}`);

  const conLai = await prisma.fabricationPayment.findMany({
    where: { contractId },
    orderBy: { sortOrder: "asc" },
    select: { id: true },
  });
  await prisma.$transaction(
    conLai.map((item, index) =>
      prisma.fabricationPayment.update({ where: { id: item.id }, data: { sortOrder: index + 1 } }),
    ),
  );
  return { ok: true as const };
}

export async function uploadFabricationPaymentFile(
  user: User,
  projectId: string,
  contractId: string,
  paymentId: string,
  files: File[],
) {
  batSua(user);
  const { contract } = await loadHop(user, projectId, contractId);
  const payment = await prisma.fabricationPayment.findFirst({ where: { id: paymentId, contractId } });
  if (!payment) throw new AppError("Không tìm thấy đợt chi.", 404);
  if (files.length === 0) throw new AppError("Chọn ít nhất một file chứng từ.", 400);
  if (files.length > 10) throw new AppError("Mỗi lần chỉ tải tối đa 10 file.", 400);

  const checked = [];
  for (const file of files) {
    const bytes = Buffer.from(await file.arrayBuffer());
    checked.push({ ...kiemMotTep(file.name, file.size, bytes), bytes });
  }

  const noi = noiLuuHienTai();
  const staged: { fileName: string; kind: string; size: number; storageKey: string }[] = [];
  try {
    for (const item of checked) {
      const storageKey = khoaMoi(noi);
      await ghiTep(noi, storageKey, item.bytes, loaiNoiDung(item.kind));
      staged.push({ fileName: item.fileName, kind: item.kind, size: item.size, storageKey });
    }
    await prisma.$transaction(async (tx) => {
      for (const item of staged) {
        await tx.fabricationPaymentFile.create({
          data: {
            paymentId: payment.id,
            fileName: item.fileName,
            kind: item.kind,
            size: item.size,
            store: noi,
            storageKey: item.storageKey,
          },
        });
      }
      await writeAudit(
        tx,
        user.id,
        "tai_len",
        "chung_tu_chi_gia_cong",
        payment.id,
        `Tải ${staged.length} chứng từ đợt chi của ${contract.code}`,
      );
    });
  } catch (error) {
    await Promise.all(staged.map((item) => xoaTep(noi, item.storageKey).catch(() => undefined)));
    throw error;
  }

  const updated = await prisma.fabricationPayment.findUniqueOrThrow({
    where: { id: payment.id },
    include: { files: { orderBy: { createdAt: "asc" } } },
  });
  return mapPayment(updated);
}

export async function downloadFabricationPaymentFile(
  user: User,
  projectId: string,
  contractId: string,
  paymentId: string,
  fileId: string,
) {
  await loadHop(user, projectId, contractId);
  const row = await prisma.fabricationPaymentFile.findFirst({
    where: { id: fileId, paymentId, payment: { contractId } },
  });
  if (!row) throw new AppError("Không tìm thấy chứng từ.", 404);
  const bytes = await docTep(noiCuaBanGhi(row.store), row.storageKey);
  return {
    fileName: row.fileName,
    mime: loaiNoiDung(row.kind),
    bytes,
    disposition: tieuDeTaiXuong(row.fileName),
  };
}

export async function deleteFabricationPaymentFile(
  user: User,
  projectId: string,
  contractId: string,
  paymentId: string,
  fileId: string,
) {
  batSua(user);
  const { contract } = await loadHop(user, projectId, contractId);
  const row = await prisma.fabricationPaymentFile.findFirst({
    where: { id: fileId, paymentId, payment: { contractId } },
  });
  if (!row) throw new AppError("Không tìm thấy chứng từ.", 404);
  await xoaTep(noiCuaBanGhi(row.store), row.storageKey).catch(() => undefined);
  await prisma.fabricationPaymentFile.delete({ where: { id: row.id } });
  await writeAudit(prisma, user.id, "xoa", "chung_tu_chi_gia_cong", row.id, `Xóa chứng từ ${row.fileName} của ${contract.code}`);
  return { ok: true as const };
}
