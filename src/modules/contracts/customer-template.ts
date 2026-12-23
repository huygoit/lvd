import type { User } from "@/shared/auth/types";
import { prisma } from "@/shared/db";
import { AppError } from "@/shared/errors";
import { assertAny, assertOwn } from "@/modules/system/access";
import { hopDongKhoaNoiDung } from "@/modules/contracts/labels";
import { kiemMotTep, loaiNoiDung, tieuDeTaiXuong } from "@/modules/projects/document-check";
import { docTep, ghiTep, khoaMoi, noiLuuHienTai, xoaTep, type NoiLuu } from "@/modules/projects/document-store";

const duoiMauKhach = new Set(["pdf", "doc", "docx", "xls", "xlsx"]);

function noiCuaBanGhi(store: string): NoiLuu {
  return store === "s3" ? "s3" : "may_chu";
}

async function loadHopDong(user: User, id: string) {
  const row = await prisma.contract.findUnique({
    where: { id },
    select: {
      id: true,
      code: true,
      ownerId: true,
      status: true,
      customerTemplateFileName: true,
      customerTemplateKind: true,
      customerTemplateStore: true,
      customerTemplateKey: true,
    },
  });
  if (!row) throw new AppError("Không tìm thấy hợp đồng.", 404);
  assertOwn(user, "contracts.view", "contracts.view.assigned", row.ownerId);
  return row;
}

/** Tải file mẫu khách. Một hợp đồng chỉ giữ một file; tải lại thì thay file cũ. */
export async function uploadCustomerTemplate(user: User, contractId: string, file: File | null) {
  assertAny(user, ["contracts.update", "contracts.create"]);
  const hopDong = await loadHopDong(user, contractId);
  if (hopDongKhoaNoiDung(hopDong.status)) throw new AppError("Hợp đồng đã ký. Không thay mẫu khách.", 400);
  if (!file) throw new AppError("Chọn file mẫu hợp đồng của khách.", 400);
  const bytes = Buffer.from(await file.arrayBuffer());
  const checked = kiemMotTep(file.name, file.size, bytes);
  if (!duoiMauKhach.has(checked.kind)) {
    throw new AppError("Mẫu khách chỉ nhận PDF, Word hoặc Excel.", 400);
  }

  const noi = noiLuuHienTai();
  const storageKey = khoaMoi(noi);
  await ghiTep(noi, storageKey, bytes, loaiNoiDung(checked.kind));
  try {
    await prisma.contract.update({
      where: { id: contractId },
      data: {
        customerTemplateFileName: checked.fileName,
        customerTemplateKind: checked.kind,
        customerTemplateStore: noi,
        customerTemplateKey: storageKey,
      },
    });
    await prisma.auditLog.create({
      data: {
        actorId: user.id,
        action: "tai_len",
        entityType: "hop_dong",
        entityId: contractId,
        summary: `Tải mẫu khách ${checked.fileName} cho ${hopDong.code}`,
      },
    });
  } catch (error) {
    await xoaTep(noi, storageKey).catch(() => undefined);
    throw error;
  }

  if (hopDong.customerTemplateKey) {
    await xoaTep(noiCuaBanGhi(hopDong.customerTemplateStore), hopDong.customerTemplateKey).catch(() => undefined);
  }

  return {
    fileName: checked.fileName,
    kind: checked.kind,
  };
}

export async function downloadCustomerTemplate(user: User, contractId: string) {
  const hopDong = await loadHopDong(user, contractId);
  if (!hopDong.customerTemplateKey) throw new AppError("Hợp đồng chưa có mẫu khách hàng.", 404);
  const bytes = await docTep(noiCuaBanGhi(hopDong.customerTemplateStore), hopDong.customerTemplateKey);
  return {
    fileName: hopDong.customerTemplateFileName || "mau-khach",
    mime: loaiNoiDung(hopDong.customerTemplateKind),
    bytes,
    disposition: tieuDeTaiXuong(hopDong.customerTemplateFileName || "mau-khach"),
  };
}

/** Xóa mẫu khách để hợp đồng quay về mẫu Liên Việt Door. */
export async function deleteCustomerTemplate(user: User, contractId: string) {
  assertAny(user, ["contracts.update", "contracts.create"]);
  const hopDong = await loadHopDong(user, contractId);
  if (hopDongKhoaNoiDung(hopDong.status)) throw new AppError("Hợp đồng đã ký. Không xóa mẫu khách.", 400);
  if (!hopDong.customerTemplateKey) throw new AppError("Hợp đồng chưa có mẫu khách hàng.", 404);
  await prisma.contract.update({
    where: { id: contractId },
    data: {
      customerTemplateFileName: "",
      customerTemplateKind: "",
      customerTemplateStore: "",
      customerTemplateKey: "",
    },
  });
  await xoaTep(noiCuaBanGhi(hopDong.customerTemplateStore), hopDong.customerTemplateKey).catch(() => undefined);
  await prisma.auditLog.create({
    data: {
      actorId: user.id,
      action: "xoa",
      entityType: "hop_dong",
      entityId: contractId,
      summary: `Xóa mẫu khách của ${hopDong.code}`,
    },
  });
  return { ok: true as const };
}
