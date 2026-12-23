import type { User } from "@/shared/auth/types";
import { prisma } from "@/shared/db";
import { AppError } from "@/shared/errors";
import { assertAny, assertOwn } from "@/modules/system/access";
import { writeAudit } from "@/modules/system/audit";
import { chuanNoiDungHopDong } from "@/modules/contracts/document";
import { chuanLoaiThanhToan, paymentFormTemplates, paymentStatuses } from "@/modules/contracts/labels";
import { soPhanTramThanhToan } from "@/modules/quotations/document";
import { kiemMotTep, loaiNoiDung, tieuDeTaiXuong } from "@/modules/projects/document-check";
import { docTep, ghiTep, khoaMoi, noiLuuHienTai, xoaTep, type NoiLuu } from "@/modules/projects/document-store";

export type PaymentFormTemplate = (typeof paymentFormTemplates)[number];
export type PaymentStatus = (typeof paymentStatuses)[number];

function laBieuMau(value: unknown): value is PaymentFormTemplate {
  return typeof value === "string" && (paymentFormTemplates as readonly string[]).includes(value);
}

function laTrangThai(value: unknown): value is PaymentStatus {
  return typeof value === "string" && (paymentStatuses as readonly string[]).includes(value);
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
  if (!Number.isSafeInteger(number) || number < 0) {
    throw new AppError("Số tiền phải là số nguyên không âm hoặc để trống.", 400);
  }
  return BigInt(number);
}

function tienSo(value: bigint | null) {
  if (value === null) return null;
  const tien = Number(value);
  if (!Number.isSafeInteger(tien)) throw new AppError("Số tiền không đọc được.", 500);
  return tien;
}

function noiCuaBanGhi(store: string): NoiLuu {
  return store === "s3" ? "s3" : "may_chu";
}

function mapPayment<T extends {
  id: string;
  name: string;
  percent: number | null;
  amount: bigint | null;
  formTemplate: string;
  status: string;
  note: string;
  sortOrder: number;
  files: Array<{ id: string; fileName: string; size: number; kind: string; createdAt: Date }>;
}>(row: T) {
  return {
    id: row.id,
    name: row.name,
    percent: row.percent,
    amount: tienSo(row.amount),
    formTemplate: chuanLoaiThanhToan(row.formTemplate),
    status: laTrangThai(row.status) ? row.status : "chua_thu",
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

async function loadHopDong(user: User, contractId: string) {
  const row = await prisma.contract.findUnique({
    where: { id: contractId },
    select: {
      id: true,
      code: true,
      name: true,
      ownerId: true,
      contentJson: true,
      payments: {
        orderBy: { sortOrder: "asc" },
        include: { files: { orderBy: { createdAt: "asc" } } },
      },
    },
  });
  if (!row) throw new AppError("Không tìm thấy hợp đồng.", 404);
  assertOwn(user, "contracts.view", "contracts.view.assigned", row.ownerId);
  return row;
}

/**
 * Tiền một đợt đã thu. Ưu tiên số tiền đã ghi; nếu trống thì % × giá trị hợp đồng,
 * hợp đồng không có giá thì dùng giá trị quyết toán của công trình.
 */
export function tienDotDaThu(
  dot: { amount: bigint | number | null; percent: number | null },
  giaTriHopDong: number,
  giaTriQuyetToan: number,
) {
  const daGhi = Number(dot.amount ?? 0);
  if (daGhi > 0) return daGhi;
  const goc = giaTriHopDong > 0 ? giaTriHopDong : giaTriQuyetToan;
  if (dot.percent != null && dot.percent > 0 && goc > 0) return Math.round((goc * dot.percent) / 100);
  return 0;
}

/** Tạm ứng theo loại đợt; tên bắt đầu bằng «Tạm ứng» vẫn tính tạm ứng dù loại đang để thanh toán. */
export function laDotTamUng(formTemplate: string, name: string) {
  if (chuanLoaiThanhToan(formTemplate) === "tam_ung") return true;
  const ten = name.replace(/^[\s\-–]+/, "").trim().toLocaleLowerCase("vi");
  return ten.startsWith("tạm ứng");
}

/** Đợt đầu là tạm ứng. Đợt có chữ quyết toán thì gắn loại quyết toán để tiến độ theo dõi được. */
function loaiDotTuDieuKhoan(index: number, content: string) {
  if (index === 0) return "tam_ung";
  const ten = content.toLocaleLowerCase("vi");
  if (ten.includes("quyết toán") || ten.includes("quyet toan")) return "quyet_toan";
  return "thanh_toan";
}

/** Tính số tiền từ % × giá trị sau thuế trên nội dung HĐ (nếu có). */
function soTienTuPhanTram(percent: number | null, giaTriSauThue: number) {
  if (percent === null || giaTriSauThue <= 0) return null;
  const tien = Math.round((giaTriSauThue * percent) / 100);
  if (!Number.isSafeInteger(tien) || tien < 0) return null;
  return BigInt(tien);
}

/**
 * Lần đầu mở quản lý thu: nếu chưa có đợt vận hành thì khởi tạo từ điều khoản HĐ.
 * Sau đó độc lập — sửa/xóa không đụng contentJson.paymentTerms.
 */
async function damBaoDotTuDieuKhoan(contractId: string, contentJson: unknown, paymentsCount: number) {
  if (paymentsCount > 0) return;
  const content = chuanNoiDungHopDong(contentJson);
  const terms = content?.paymentTerms ?? [];
  if (terms.length === 0) return;
  const giaTri = Number(content?.gia_tri_sau_thue || 0);
  await prisma.contractPayment.createMany({
    data: terms.map((term, index) => {
      const percentRaw = soPhanTramThanhToan(term.value);
      const percent = percentRaw ? Number(percentRaw) : null;
      const safePercent = percent !== null && Number.isInteger(percent) && percent >= 0 && percent <= 100 ? percent : null;
      return {
        contractId,
        name: term.content.trim() || `Đợt ${index + 1}`,
        percent: safePercent,
        amount: soTienTuPhanTram(safePercent, giaTri),
        formTemplate: loaiDotTuDieuKhoan(index, term.content),
        status: "chua_thu",
        note: "",
        sortOrder: index + 1,
      };
    }),
  });
}

export async function listContractPayments(user: User, contractId: string) {
  const hopDong = await loadHopDong(user, contractId);
  await damBaoDotTuDieuKhoan(hopDong.id, hopDong.contentJson, hopDong.payments.length);
  const fresh = hopDong.payments.length === 0 ? await loadHopDong(user, contractId) : hopDong;
  const content = chuanNoiDungHopDong(fresh.contentJson);
  return {
    contractId: fresh.id,
    code: fresh.code,
    name: fresh.name,
    giaTriSauThue: Number(content?.gia_tri_sau_thue || 0),
    payments: fresh.payments.map(mapPayment),
  };
}

export async function createContractPayment(user: User, contractId: string, body: Record<string, unknown>) {
  assertAny(user, ["contracts.update", "contracts.create"]);
  const hopDong = await loadHopDong(user, contractId);
  await damBaoDotTuDieuKhoan(hopDong.id, hopDong.contentJson, hopDong.payments.length);
  const name = String(body.name ?? "").trim();
  if (!name) throw new AppError("Cần nội dung tạm ứng / đợt thanh toán.", 400);
  const percent = optionalPercent(body.percent);
  const amount = optionalAmount(body.amount);
  const formTemplate = laBieuMau(body.formTemplate) ? body.formTemplate : "tam_ung";
  const status = laTrangThai(body.status) ? body.status : "chua_thu";
  const cuoi = await prisma.contractPayment.findFirst({
    where: { contractId },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });
  const row = await prisma.contractPayment.create({
    data: {
      contractId,
      name,
      percent,
      amount,
      formTemplate,
      status,
      note: String(body.note ?? ""),
      sortOrder: (cuoi?.sortOrder ?? 0) + 1,
    },
    include: { files: true },
  });
  await writeAudit(prisma, user.id, "them", "dot_thanh_toan", row.id, `Thêm đợt thu ${name} cho ${hopDong.code}`);
  return mapPayment(row);
}

export async function updateContractPayment(
  user: User,
  contractId: string,
  paymentId: string,
  body: Record<string, unknown>,
) {
  assertAny(user, ["contracts.update", "contracts.create"]);
  await loadHopDong(user, contractId);
  const row = await prisma.contractPayment.findFirst({ where: { id: paymentId, contractId } });
  if (!row) throw new AppError("Không tìm thấy đợt thanh toán.", 404);

  const data: {
    name?: string;
    percent?: number | null;
    amount?: bigint | null;
    formTemplate?: string;
    status?: string;
    note?: string;
    sortOrder?: number;
  } = {};

  if (body.name !== undefined) {
    const name = String(body.name ?? "").trim();
    if (!name) throw new AppError("Cần nội dung tạm ứng / đợt thanh toán.", 400);
    data.name = name;
  }
  if (body.percent !== undefined) data.percent = optionalPercent(body.percent);
  if (body.amount !== undefined) data.amount = optionalAmount(body.amount);
  if (body.formTemplate !== undefined) {
    if (!laBieuMau(body.formTemplate)) throw new AppError("Loại thanh toán không hợp lệ.", 400);
    data.formTemplate = body.formTemplate;
  }
  if (body.status !== undefined) {
    if (!laTrangThai(body.status)) throw new AppError("Trạng thái không hợp lệ.", 400);
    data.status = body.status;
  }
  if (body.note !== undefined) data.note = String(body.note ?? "");
  if (body.sortOrder !== undefined) {
    const sortOrder = Number(body.sortOrder);
    if (!Number.isInteger(sortOrder) || sortOrder < 1) throw new AppError("Thứ tự không hợp lệ.", 400);
    data.sortOrder = sortOrder;
  }

  const updated = await prisma.contractPayment.update({
    where: { id: row.id },
    data,
    include: { files: { orderBy: { createdAt: "asc" } } },
  });
  return mapPayment(updated);
}

export async function deleteContractPayment(user: User, contractId: string, paymentId: string) {
  assertAny(user, ["contracts.update", "contracts.create"]);
  const hopDong = await loadHopDong(user, contractId);
  const row = await prisma.contractPayment.findFirst({
    where: { id: paymentId, contractId },
    include: { files: true },
  });
  if (!row) throw new AppError("Không tìm thấy đợt thanh toán.", 404);

  for (const file of row.files) {
    await xoaTep(noiCuaBanGhi(file.store), file.storageKey).catch(() => undefined);
  }
  await prisma.contractPayment.delete({ where: { id: row.id } });
  await writeAudit(prisma, user.id, "xoa", "dot_thanh_toan", row.id, `Xóa đợt thu ${row.name} của ${hopDong.code}`);

  // Đánh lại STT liền mạch.
  const conLai = await prisma.contractPayment.findMany({
    where: { contractId },
    orderBy: { sortOrder: "asc" },
    select: { id: true },
  });
  await prisma.$transaction(
    conLai.map((item, index) =>
      prisma.contractPayment.update({ where: { id: item.id }, data: { sortOrder: index + 1 } }),
    ),
  );
  return { ok: true as const };
}

export async function uploadContractPaymentFile(
  user: User,
  contractId: string,
  paymentId: string,
  files: File[],
) {
  assertAny(user, ["contracts.update", "contracts.create"]);
  const hopDong = await loadHopDong(user, contractId);
  const payment = await prisma.contractPayment.findFirst({ where: { id: paymentId, contractId } });
  if (!payment) throw new AppError("Không tìm thấy đợt thanh toán.", 404);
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
        await tx.contractPaymentFile.create({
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
        "chung_tu_thu",
        payment.id,
        `Tải ${staged.length} chứng từ đợt thu của ${hopDong.code}`,
      );
    });
  } catch (error) {
    await Promise.all(staged.map((item) => xoaTep(noi, item.storageKey).catch(() => undefined)));
    throw error;
  }

  const updated = await prisma.contractPayment.findUniqueOrThrow({
    where: { id: payment.id },
    include: { files: { orderBy: { createdAt: "asc" } } },
  });
  return mapPayment(updated);
}

export async function downloadContractPaymentFile(user: User, contractId: string, paymentId: string, fileId: string) {
  await loadHopDong(user, contractId);
  const row = await prisma.contractPaymentFile.findFirst({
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

export async function deleteContractPaymentFile(user: User, contractId: string, paymentId: string, fileId: string) {
  assertAny(user, ["contracts.update", "contracts.create"]);
  const hopDong = await loadHopDong(user, contractId);
  const row = await prisma.contractPaymentFile.findFirst({
    where: { id: fileId, paymentId, payment: { contractId } },
  });
  if (!row) throw new AppError("Không tìm thấy chứng từ.", 404);
  await xoaTep(noiCuaBanGhi(row.store), row.storageKey).catch(() => undefined);
  await prisma.contractPaymentFile.delete({ where: { id: row.id } });
  await writeAudit(prisma, user.id, "xoa", "chung_tu_thu", row.id, `Xóa chứng từ ${row.fileName} của ${hopDong.code}`);
  return { ok: true as const };
}
