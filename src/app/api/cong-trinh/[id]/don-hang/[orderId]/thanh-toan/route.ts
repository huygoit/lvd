import { actor, readJson, run } from "@/shared/http";
import { createOrderPayment, listOrderPayments } from "@/modules/projects/order-payments";

type Context = { params: Promise<{ id: string; orderId: string }> };

/** Danh sách đợt chi theo đơn — lần đầu có thể khởi tạo từ đặt cọc trên đơn. */
export async function GET(_request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id, orderId } = await context.params;
    return listOrderPayments(user, id, orderId);
  });
}

/** Thêm một đợt chi. */
export async function POST(request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id, orderId } = await context.params;
    return createOrderPayment(user, id, orderId, await readJson(request));
  });
}
