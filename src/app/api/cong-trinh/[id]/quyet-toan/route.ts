import { actor, readJson, run } from "@/shared/http";
import { AppError } from "@/shared/errors";
import {
  chotSettlement,
  copySettlementFromItems,
  listSettlement,
  replaceSettlement,
  syncSettlementFromItems,
} from "@/modules/projects/settlement";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id } = await context.params;
    return listSettlement(user, id);
  });
}

/**
 * Lưu / đồng bộ bảng quyết toán.
 * - body.items → thay toàn bộ
 * - body.tuHangMuc → chép full từ hạng mục (ghi đè)
 * - body.dongBoHangMuc → chỉ thêm hạng mục mới
 */
export async function PUT(request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id } = await context.params;
    const body = await readJson(request);
    if (body?.dongBoHangMuc === true) return syncSettlementFromItems(user, id);
    if (body?.tuHangMuc === true) return copySettlementFromItems(user, id);
    if (body?.chot === true) return chotSettlement(user, id);
    const items = Array.isArray(body?.items) ? body.items : Array.isArray(body) ? body : null;
    if (!items) throw new AppError("Cần gửi danh sách dòng quyết toán.", 400);
    return replaceSettlement(user, id, items);
  });
}
