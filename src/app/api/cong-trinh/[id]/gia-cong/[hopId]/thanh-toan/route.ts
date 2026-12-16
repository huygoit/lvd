import { actor, readJson, run } from "@/shared/http";
import { createFabricationPayment, listFabricationPayments } from "@/modules/fabrication/payments";

type Context = { params: Promise<{ id: string; hopId: string }> };

/** Danh sách đợt chi gia công — lần đầu có thể chuyển từ tạm ứng cũ. */
export async function GET(_request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id, hopId } = await context.params;
    return listFabricationPayments(user, id, hopId);
  });
}

/** Thêm một đợt chi. */
export async function POST(request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id, hopId } = await context.params;
    return createFabricationPayment(user, id, hopId, await readJson(request));
  });
}
