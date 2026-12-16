import { actor, readJson, run } from "@/shared/http";
import { deleteOrderPayment, updateOrderPayment } from "@/modules/projects/order-payments";

type Context = { params: Promise<{ id: string; orderId: string; paymentId: string }> };

export async function PATCH(request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id, orderId, paymentId } = await context.params;
    return updateOrderPayment(user, id, orderId, paymentId, await readJson(request));
  });
}

export async function DELETE(_request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id, orderId, paymentId } = await context.params;
    return deleteOrderPayment(user, id, orderId, paymentId);
  });
}
