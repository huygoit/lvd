import type { User } from "@/shared/auth/types";
import { prisma } from "@/shared/db";
import { AppError } from "@/shared/errors";
import { assertOwn } from "@/modules/system/access";
import {
  tinhTienDo,
  type TienDoTong,
  type TienDoGiaiDoanKey,
} from "@/modules/projects/progress-figures";

/** Khối lượng giao: đã giao / đặt trên đơn đã lưu. */
async function soGiaoVatTu(projectId: string) {
  const orders = await prisma.projectOrder.findMany({
    where: { projectId, status: "da_luu" },
    select: {
      kind: true,
      lines: {
        select: {
          id: true,
          materialId: true,
          barCount: true,
          lengthMm: true,
          quantityMilli: true,
        },
      },
    },
  });
  let keHoach = 0;
  let da = 0;
  for (const order of orders) {
    for (const line of order.lines) {
      if (!line.materialId) continue;
      const ordered = order.kind === "nhom" ? line.barCount * 1000 : line.quantityMilli;
      if (ordered <= 0) continue;
      keHoach += ordered;
    }
  }
  if (keHoach <= 0) {
    const phieuKhac = await prisma.stockSlip.count({
      where: { projectId, kind: "giao_hang", status: { in: ["cho_nhan", "da_nhan"] }, orderId: null },
    });
    return { giaoDa: phieuKhac > 0 ? 1 : 0, giaoKeHoach: phieuKhac > 0 ? 2 : 0 };
  }

  const slips = await prisma.stockSlip.findMany({
    where: { projectId, kind: "giao_hang", status: { in: ["cho_nhan", "da_nhan"] } },
    select: {
      status: true,
      lines: { select: { orderLineId: true, documentQty: true, receivedQty: true } },
    },
  });
  const theoDong = new Map<string, number>();
  for (const slip of slips) {
    for (const line of slip.lines) {
      if (!line.orderLineId) continue;
      const qty = slip.status === "cho_nhan" ? line.documentQty : line.receivedQty;
      theoDong.set(line.orderLineId, (theoDong.get(line.orderLineId) ?? 0) + qty);
    }
  }
  for (const order of orders) {
    for (const line of order.lines) {
      if (!line.materialId) continue;
      const ordered = order.kind === "nhom" ? line.barCount * 1000 : line.quantityMilli;
      if (ordered <= 0) continue;
      da += Math.min(ordered, theoDong.get(line.id) ?? 0);
    }
  }
  return { giaoDa: da, giaoKeHoach: keHoach };
}

/** Lắp đặt: khối lượng mới nhất theo hạng mục từ báo cáo hiện trường (đội trưởng). */
async function soLapDat(projectId: string) {
  const items = await prisma.projectItem.findMany({
    where: { projectId, kind: "item" },
    select: { id: true, quantityMilli: true },
  });
  const keHoach = items.reduce((sum, row) => sum + Math.max(0, row.quantityMilli), 0);
  if (items.length === 0 || keHoach <= 0) return { lapDatDa: 0, lapDatKeHoach: 0 };

  const history = await prisma.fieldProgressLine.findMany({
    where: { itemId: { in: items.map((i) => i.id) }, report: { projectId } },
    orderBy: { report: { createdAt: "desc" } },
    select: { itemId: true, doneMilli: true },
  });
  const latest = new Map<string, number>();
  for (const line of history) {
    if (!latest.has(line.itemId)) latest.set(line.itemId, Math.max(0, line.doneMilli));
  }
  let da = 0;
  for (const item of items) {
    const done = latest.get(item.id);
    if (done == null) continue;
    da += Math.min(item.quantityMilli, done);
  }
  return { lapDatDa: da, lapDatKeHoach: keHoach };
}

/**
 * Thanh quyết toán: theo đợt thu HĐ khách loại quyết toán.
 * Có đợt QT đã thu / tổng đợt QT (không hủy). Chưa khai đợt QT → 0.
 */
async function tyLeQuyetToan(projectId: string) {
  const payments = await prisma.contractPayment.findMany({
    where: {
      formTemplate: "quyet_toan",
      status: { not: "huy" },
      contract: { projectId },
    },
    select: { status: true, amount: true },
  });
  if (payments.length === 0) return 0;

  const keHoachTien = payments.reduce((sum, row) => sum + Number(row.amount ?? 0), 0);
  if (keHoachTien > 0) {
    const daThuTien = payments
      .filter((row) => row.status === "da_thu")
      .reduce((sum, row) => sum + Number(row.amount ?? 0), 0);
    return Math.min(1, daThuTien / keHoachTien);
  }

  const daThu = payments.filter((row) => row.status === "da_thu").length;
  return Math.min(1, daThu / payments.length);
}

/**
 * Gia công: tạm thời theo báo cáo xưởng (ProjectProgressMark) nếu có.
 * Nguồn chuẩn sau này = báo cáo xưởng riêng — không nhập tay trên tổng quan.
 */
async function tyLeGiaCong(projectId: string) {
  const bang = (prisma as { projectProgressMark?: typeof prisma.projectProgressMark }).projectProgressMark;
  if (!bang) return 0;
  const moc = await bang.findFirst({
    where: { projectId, stageKey: "gia_cong" },
    orderBy: { createdAt: "desc" },
    select: { ratioBps: true },
  });
  return (moc?.ratioBps ?? 0) / 10000;
}

export type TienDoCongTrinh = TienDoTong & { projectId: string };

async function tinhChoProject(project: {
  id: string;
  stage: string;
  _count: { quotations: number };
  quotations: { versions: { id: string }[] }[];
  contracts: { id: string }[];
}): Promise<TienDoTong> {
  const [giao, lap, giaCongTyLe, quyetToanTyLe] = await Promise.all([
    soGiaoVatTu(project.id),
    soLapDat(project.id),
    tyLeGiaCong(project.id),
    tyLeQuyetToan(project.id),
  ]);

  return tinhTienDo({
    daKhoiTao: true,
    coBaoGia: project._count.quotations > 0,
    khachChot:
      project.stage === "dang_soan_hop_dong" ||
      project.stage === "dang_thi_cong" ||
      project.stage === "da_quyet_toan" ||
      project.stage === "da_chot" ||
      project.quotations.some((q) => q.versions.length > 0),
    daKyHopDong: project.contracts.length > 0,
    giaoDa: giao.giaoDa,
    giaoKeHoach: giao.giaoKeHoach,
    giaCongTyLe,
    lapDatDa: lap.lapDatDa,
    lapDatKeHoach: lap.lapDatKeHoach,
    quyetToanTyLe,
  });
}

const projectSelect = {
  id: true,
  ownerId: true,
  stage: true,
  _count: { select: { quotations: true } },
  quotations: {
    select: {
      versions: {
        where: { customerStatus: "chap_thuan" },
        select: { id: true },
        take: 1,
      },
    },
  },
  contracts: {
    where: {
      OR: [
        { signStatus: "da_ky" },
        { effectStatus: "co_hieu_luc" },
        { executionStatus: "dang_thuc_hien" },
      ],
    },
    select: { id: true },
    take: 1,
  },
} as const;

/** Tính tiến độ một công trình. */
export async function layTienDoCongTrinh(user: User, projectId: string): Promise<TienDoCongTrinh> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: projectSelect,
  });
  if (!project) throw new AppError("Không tìm thấy công trình.", 404);
  assertOwn(user, "projects.view", "projects.view.assigned", project.ownerId);

  const tong = await tinhChoProject(project);
  return { projectId: project.id, ...tong };
}

/** Tính % gọn cho danh sách công trình (batch). */
export async function mapTienDoPhanTram(projectIds: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (projectIds.length === 0) return out;

  const projects = await prisma.project.findMany({
    where: { id: { in: projectIds } },
    select: projectSelect,
  });

  await Promise.all(
    projects.map(async (project) => {
      const tong = await tinhChoProject(project);
      out.set(project.id, tong.percent);
    }),
  );
  return out;
}

export type { TienDoGiaiDoanKey };
