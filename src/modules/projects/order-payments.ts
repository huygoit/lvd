import type { User } from "@/shared/auth/types";
import { prisma } from "@/shared/db";
import { AppError } from "@/shared/errors";
import { assertAny, assertOwn } from "@/modules/system/access";
import { writeAudit } from "@/modules/system/audit";
import {
  chuanLoaiChi,
  orderPaymentKinds,
  orderPaymentStatuses,
} from "@/modules/projects/order-payment-labels";
import {
  orderLinePayable,
  orderSurchargePayable,
} from "@/modules/projects/orders";
import { kiemMotTep, loaiNoiDung, tieuDeTaiXuong } from "@/modules/projects/document-check";
import { docTep, ghiTep, khoaMoi, noiLuuHienTai, xoaTep, type NoiLuu } from "@/modules/projects/document-store";

export type OrderPaymentKind = (typeof orderPaymentKinds)[number];
export type OrderPaymentStatus = (typeof orderPaymentStatuses)[number];

function laLoai(value: unknown): value is OrderPaymentKind {
  return typeof value === "string" && (orderPaymentKinds as readonly string[]).includes(value);
}

function laTrangThai(value: unknown): value is OrderPaymentStatus {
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

/** Ngày chi: YYYY-MM-DD hoặc rỗng. */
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

async function loadDon(user: User, projectId: string, orderId: string) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, ownerId: true },
  });
  if (!project) throw new AppError("Không tìm thấy công trình.", 404);
  assertOwn(user, "projects.view", "projects.view.assigned", project.ownerId);

  const order = await prisma.projectOrder.findFirst({
    where: { id: orderId, projectId },
    select: {
      id: true,
      code: true,
      kind: true,
      supplierName: true,
      vatMode: true,
      vatInline: true,
      depositPercentBps: true,
      depositAmount: true,
      depositNote: true,
      partner: { select: { name: true } },
      lines: {
        select: {
          totalGrams: true,
          quantityMilli: true,
          unitPrice: true,
          lengthMm: true,
          barCount: true,
          taxBps: true,
        },
      },
      surcharges: {
        select: { quantityMilli: true, unitPrice: true, taxBps: true },
      },
      payments: {
        orderBy: { sortOrder: "asc" },
        include: { files: { orderBy: { createdAt: "asc" } } },
      },
    },
  });
  if (!order) throw new AppError("Không tìm thấy đơn đặt hàng.", 404);
  return { project, order };
}

function tongThanhToanDon(order: {
  kind: string;
  vatMode: string;
  vatInline: boolean;
  lines: {
    totalGrams: number;
    quantityMilli: number;
    unitPrice: number;
    lengthMm: number;
    barCount: number;
    taxBps: number;
  }[];
  surcharges: { quantityMilli: number; unitPrice: number; taxBps: number }[];
}) {
  const tienDong = order.lines.reduce(
    (sum, line) => sum + orderLinePayable(order.kind, line, order.vatMode, order.vatInline),
    0,
  );
  const tienPhu = order.surcharges.reduce(
    (sum, row) => sum + orderSurchargePayable(row, order.vatMode, order.vatInline),
    0,
  );
  return tienDong + tienPhu;
}

/**
 * Lần đầu mở: nếu chưa có đợt và đơn có đặt cọc → tạo một đợt tạm ứng.
 * Sau đó độc lập — không đụng lại deposit* trên đơn.
 */
async function damBaoDotTuDatCoc(order: {
  id: string;
  depositPercentBps: number;
  depositAmount: number;
  depositNote: string;
  payments: unknown[];
  kind: string;
  vatMode: string;
  vatInline: boolean;
  lines: {
    totalGrams: number;
    quantityMilli: number;
    unitPrice: number;
    lengthMm: number;
    barCount: number;
    taxBps: number;
  }[];
  surcharges: { quantityMilli: number; unitPrice: number; taxBps: number }[];
}) {
  if (order.payments.length > 0) return;
  const percent =
    order.depositPercentBps > 0 ? Math.min(100, Math.round(order.depositPercentBps / 100)) : null;
  let amount = order.depositAmount > 0 ? order.depositAmount : null;
  const tong = tongThanhToanDon(order);
  if (amount === null && percent !== null && tong > 0) {
    amount = Math.round((tong * percent) / 100);
  }
  if (percent === null && amount === null) return;
  const name = order.depositNote.trim() || "Tạm ứng / đặt cọc";
  await prisma.orderPayment.create({
    data: {
      orderId: order.id,
      name,
      percent,
      amount,
      formTemplate: "tam_ung",
      status: "chua_chi",
      paidOn: "",
      payerId: "",
      note: "",
      sortOrder: 1,
    },
  });
}

async function chuanPayerId(value: unknown) {
  const payerId = String(value ?? "").trim();
  if (!payerId) return "";
  const staff = await prisma.staff.findFirst({ where: { id: payerId, active: true }, select: { id: true } });
  if (!staff) throw new AppError("Chọn người chi trong danh sách nhân viên.", 400);
  return staff.id;
}

export async function listOrderPayments(user: User, projectId: string, orderId: string) {
  const { order } = await loadDon(user, projectId, orderId);
  await damBaoDotTuDatCoc(order);
  const fresh =
    order.payments.length === 0 ? (await loadDon(user, projectId, orderId)).order : order;
  return {
    orderId: fresh.id,
    code: fresh.code,
    supplierName: fresh.partner?.name || fresh.supplierName,
    giaTriDon: tongThanhToanDon(fresh),
    payments: fresh.payments.map(mapPayment),
  };
}

export async function createOrderPayment(
  user: User,
  projectId: string,
  orderId: string,
  body: Record<string, unknown>,
) {
  assertAny(user, ["projects.update", "projects.create"]);
  const { order } = await loadDon(user, projectId, orderId);
  await damBaoDotTuDatCoc(order);

  const name = String(body.name ?? "").trim();
  if (!name) throw new AppError("Cần nội dung đợt chi.", 400);
  const percent = optionalPercent(body.percent);
  const amount = optionalAmount(body.amount);
  const formTemplate = laLoai(body.formTemplate) ? body.formTemplate : "tam_ung";
  const status = laTrangThai(body.status) ? body.status : "chua_chi";
  const paidOn = body.paidOn !== undefined ? optionalPaidOn(body.paidOn) : "";
  const payerId = body.payerId !== undefined ? await chuanPayerId(body.payerId) : "";

  const cuoi = await prisma.orderPayment.findFirst({
    where: { orderId },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });
  const row = await prisma.orderPayment.create({
    data: {
      orderId,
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
  await writeAudit(prisma, user.id, "them", "dot_chi_don", row.id, `Thêm đợt chi ${name} cho ${order.code}`);
  return mapPayment(row);
}

export async function updateOrderPayment(
  user: User,
  projectId: string,
  orderId: string,
  paymentId: string,
  body: Record<string, unknown>,
) {
  assertAny(user, ["projects.update", "projects.create"]);
  await loadDon(user, projectId, orderId);
  const row = await prisma.orderPayment.findFirst({ where: { id: paymentId, orderId } });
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

  const updated = await prisma.orderPayment.update({
    where: { id: row.id },
    data,
    include: { files: { orderBy: { createdAt: "asc" } } },
  });
  return mapPayment(updated);
}

export async function deleteOrderPayment(user: User, projectId: string, orderId: string, paymentId: string) {
  assertAny(user, ["projects.update", "projects.create"]);
  const { order } = await loadDon(user, projectId, orderId);
  const row = await prisma.orderPayment.findFirst({
    where: { id: paymentId, orderId },
    include: { files: true },
  });
  if (!row) throw new AppError("Không tìm thấy đợt chi.", 404);

  for (const file of row.files) {
    await xoaTep(noiCuaBanGhi(file.store), file.storageKey).catch(() => undefined);
  }
  await prisma.orderPayment.delete({ where: { id: row.id } });
  await writeAudit(prisma, user.id, "xoa", "dot_chi_don", row.id, `Xóa đợt chi ${row.name} của ${order.code}`);

  const conLai = await prisma.orderPayment.findMany({
    where: { orderId },
    orderBy: { sortOrder: "asc" },
    select: { id: true },
  });
  await prisma.$transaction(
    conLai.map((item, index) =>
      prisma.orderPayment.update({ where: { id: item.id }, data: { sortOrder: index + 1 } }),
    ),
  );
  return { ok: true as const };
}

export async function uploadOrderPaymentFile(
  user: User,
  projectId: string,
  orderId: string,
  paymentId: string,
  files: File[],
) {
  assertAny(user, ["projects.update", "projects.create"]);
  const { order } = await loadDon(user, projectId, orderId);
  const payment = await prisma.orderPayment.findFirst({ where: { id: paymentId, orderId } });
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
        await tx.orderPaymentFile.create({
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
        "chung_tu_chi",
        payment.id,
        `Tải ${staged.length} chứng từ đợt chi của ${order.code}`,
      );
    });
  } catch (error) {
    await Promise.all(staged.map((item) => xoaTep(noi, item.storageKey).catch(() => undefined)));
    throw error;
  }

  const updated = await prisma.orderPayment.findUniqueOrThrow({
    where: { id: payment.id },
    include: { files: { orderBy: { createdAt: "asc" } } },
  });
  return mapPayment(updated);
}

export async function downloadOrderPaymentFile(
  user: User,
  projectId: string,
  orderId: string,
  paymentId: string,
  fileId: string,
) {
  await loadDon(user, projectId, orderId);
  const row = await prisma.orderPaymentFile.findFirst({
    where: { id: fileId, paymentId, payment: { orderId } },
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

export async function deleteOrderPaymentFile(
  user: User,
  projectId: string,
  orderId: string,
  paymentId: string,
  fileId: string,
) {
  assertAny(user, ["projects.update", "projects.create"]);
  const { order } = await loadDon(user, projectId, orderId);
  const row = await prisma.orderPaymentFile.findFirst({
    where: { id: fileId, paymentId, payment: { orderId } },
  });
  if (!row) throw new AppError("Không tìm thấy chứng từ.", 404);
  await xoaTep(noiCuaBanGhi(row.store), row.storageKey).catch(() => undefined);
  await prisma.orderPaymentFile.delete({ where: { id: row.id } });
  await writeAudit(prisma, user.id, "xoa", "chung_tu_chi", row.id, `Xóa chứng từ ${row.fileName} của ${order.code}`);
  return { ok: true as const };
}
