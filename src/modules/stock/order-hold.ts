import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { AppError } from "@/shared/errors";
import { nextCode } from "@/modules/system/codes";

type Tx = Prisma.TransactionClient;

export function nccRef(projectId: string, partnerId: string) {
  return `${projectId}|${partnerId}`;
}

function qtyDong(kind: string, line: { barCount: number; quantityMilli: number }) {
  return kind === "nhom" ? line.barCount * 1000 : line.quantityMilli;
}

async function slipGiuDon(tx: Tx, orderId: string) {
  return tx.stockSlip.findFirst({
    where: { orderId, kind: "dat_hang" },
    select: { id: true },
  });
}

/** Xóa phiếu giữ hàng nhà cung cấp của đơn. */
export async function clearOrderHold(tx: Tx, orderId: string) {
  const slip = await slipGiuDon(tx, orderId);
  if (!slip) return;
  await tx.stockSlip.delete({ where: { id: slip.id } });
}

async function daLayKhoiNcc(tx: Tx, orderId: string) {
  const slips = await tx.stockSlip.findMany({
    where: { orderId, kind: "giao_hang", status: { in: ["cho_nhan", "da_nhan"] } },
    select: { status: true, lines: { select: { materialId: true, documentQty: true, receivedQty: true } } },
  });
  const taken = new Map<string, number>();
  for (const slip of slips) {
    for (const line of slip.lines) {
      const qty = slip.status === "cho_nhan" ? line.documentQty : line.receivedQty;
      taken.set(line.materialId, (taken.get(line.materialId) ?? 0) + qty);
    }
  }
  return taken;
}

/** Lưu đơn thì ghi tồn đang nằm ở nhà cung cấp. Sửa đơn thì ghi lại theo số mới. */
export async function syncOrderHold(tx: Tx, orderId: string) {
  const order = await tx.projectOrder.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      code: true,
      kind: true,
      status: true,
      projectId: true,
      partnerId: true,
      lines: { select: { id: true, materialId: true, barCount: true, quantityMilli: true, sortOrder: true } },
    },
  });
  if (!order || order.status !== "da_luu" || !order.partnerId) {
    await clearOrderHold(tx, orderId);
    return;
  }

  const ordered = new Map<string, { qty: number; lineId: string; sortOrder: number }>();
  for (const line of order.lines) {
    if (!line.materialId) continue;
    const qty = qtyDong(order.kind, line);
    if (qty <= 0) continue;
    const current = ordered.get(line.materialId);
    if (current) current.qty += qty;
    else ordered.set(line.materialId, { qty, lineId: line.id, sortOrder: line.sortOrder });
  }

  const daGiao = await tx.stockSlip.findFirst({
    where: { orderId, kind: "giao_hang" },
    select: { id: true },
  });
  if (daGiao) {
    const hold = await tx.stockSlip.findFirst({
      where: { orderId, kind: "dat_hang" },
      select: { partnerId: true },
    });
    if (hold?.partnerId && hold.partnerId !== order.partnerId) {
      throw new AppError("Đơn đã giao, không đổi nhà cung cấp.", 400);
    }
  }

  const taken = await daLayKhoiNcc(tx, orderId);
  for (const [materialId, qty] of taken) {
    const have = ordered.get(materialId)?.qty ?? 0;
    if (have < qty) {
      const material = await tx.material.findUnique({ where: { id: materialId }, select: { code: true } });
      throw new AppError(`${material?.code ?? "Vật tư"} đã giao ${qty / 1000}, không giảm đơn xuống dưới số đã giao.`, 400);
    }
  }

  await clearOrderHold(tx, orderId);
  if (!ordered.size) return;

  const code = await nextCode(tx, "PK", new Date());
  const ref = nccRef(order.projectId, order.partnerId);
  const slip = await tx.stockSlip.create({
    data: {
      code,
      kind: "dat_hang",
      status: "da_ghi",
      partnerId: order.partnerId,
      projectId: order.projectId,
      orderId: order.id,
      fromKind: "",
      toKind: "ncc",
      toRef: ref,
      note: `Giữ hàng theo đơn ${order.code}`,
      postedAt: new Date(),
      lines: {
        create: [...ordered.entries()].map(([materialId, row], index) => ({
          materialId,
          documentQty: row.qty,
          receivedQty: row.qty,
          orderLineId: row.lineId,
          sortOrder: index + 1,
        })),
      },
    },
    include: { lines: true },
  });
  await tx.stockMove.createMany({
    data: slip.lines.map((line) => ({
      slipId: slip.id,
      lineId: line.id,
      materialId: line.materialId,
      placeKind: "ncc",
      placeRef: ref,
      direction: "vao",
      qty: line.receivedQty,
    })),
  });
}

/** Bù tồn nhà cung cấp cho đơn đã lưu trước khi có sổ này. */
export async function backfillOrderHolds() {
  const orders = await prisma.projectOrder.findMany({
    where: { status: "da_luu", partnerId: { not: null } },
    select: { id: true },
  });
  for (const order of orders) {
    const existing = await prisma.stockSlip.findFirst({ where: { orderId: order.id, kind: "dat_hang" }, select: { id: true } });
    if (existing) continue;
    await prisma.$transaction(async (tx) => {
      await syncOrderHold(tx, order.id);
    });
  }

  const deliveries = await prisma.stockSlip.findMany({
    where: { kind: "giao_hang", orderId: { not: null }, fromKind: "" },
    include: { lines: true, order: { select: { projectId: true, partnerId: true } } },
  });
  for (const slip of deliveries) {
    const projectId = slip.projectId || slip.order?.projectId || "";
    const partnerId = slip.partnerId || slip.order?.partnerId || "";
    if (!projectId || !partnerId) continue;
    const ref = nccRef(projectId, partnerId);
    await prisma.$transaction(async (tx) => {
      const moves: Prisma.StockMoveCreateManyInput[] = [];
      for (const line of slip.lines) {
        const qty = slip.status === "cho_nhan" ? line.documentQty : line.receivedQty;
        if (qty <= 0) continue;
        moves.push({ slipId: slip.id, lineId: line.id, materialId: line.materialId, placeKind: "ncc", placeRef: ref, direction: "ra", qty });
        if (slip.status === "cho_nhan") {
          moves.push({ slipId: slip.id, lineId: line.id, materialId: line.materialId, placeKind: "dang_giao", placeRef: projectId, direction: "vao", qty });
        }
      }
      if (moves.length) await tx.stockMove.createMany({ data: moves });
      await tx.stockSlip.update({
        where: { id: slip.id },
        data: { fromKind: "ncc", fromRef: ref },
      });
    });
  }
}
