import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";

type Db = Prisma.TransactionClient | typeof prisma;

/** Công trình đang dừng hẳn thì không tự đổi trạng thái theo báo giá hay hợp đồng. */
async function dangDung(db: Db, projectId: string) {
  const current = await db.project.findUnique({ where: { id: projectId }, select: { stage: true } });
  return !current || current.stage === "khong_trien_khai";
}

/**
 * Đồng bộ trạng thái công trình theo hợp đồng xa nhất.
 * Công trình cũ có thể còn nhiều hợp đồng nên lấy bước tiến nhất, không lấy riêng hợp đồng vừa lưu.
 * Bảng quyết toán đã chốt thì giữ Đã quyết toán, không kéo lùi khi lưu lại hợp đồng.
 */
export async function dongBoTrangThaiTuHopDong(db: Db, projectId: string) {
  if (await dangDung(db, projectId)) return;
  const project = await db.project.findUnique({
    where: { id: projectId },
    select: { settlementStatus: true },
  });
  if (project?.settlementStatus === "da_chot") {
    await db.project.update({ where: { id: projectId }, data: { stage: "da_quyet_toan" } });
    return;
  }
  const contracts = await db.contract.findMany({
    where: { projectId },
    select: { status: true },
  });
  if (contracts.length === 0) return;
  const stage = contracts.some((item) => item.status === "da_thanh_ly")
    ? "da_quyet_toan"
    : contracts.some((item) => item.status === "da_ky")
      ? "dang_thi_cong"
      : "dang_soan_hop_dong";
  await db.project.update({ where: { id: projectId }, data: { stage } });
}

/** Chốt bảng quyết toán thì chuyển trạng thái công trình sang Đã quyết toán. */
export async function nangKhiChotQuyetToan(db: Db, projectId: string) {
  if (await dangDung(db, projectId)) return;
  await db.project.update({ where: { id: projectId }, data: { stage: "da_quyet_toan" } });
}

/** Có báo giá thì chuyển từ khảo sát sang đang báo giá. Không kéo lùi bước sau. */
export async function nangKhiCoBaoGia(db: Db, projectId: string) {
  const current = await db.project.findUnique({ where: { id: projectId }, select: { stage: true } });
  if (!current || current.stage !== "dang_khao_sat") return;
  await db.project.update({ where: { id: projectId }, data: { stage: "dang_bao_gia" } });
}
