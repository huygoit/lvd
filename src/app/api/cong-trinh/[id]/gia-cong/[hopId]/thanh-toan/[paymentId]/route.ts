import { actor, readJson, run } from "@/shared/http";
import { deleteFabricationPayment, updateFabricationPayment } from "@/modules/fabrication/payments";

type Context = { params: Promise<{ id: string; hopId: string; paymentId: string }> };

export async function PATCH(request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id, hopId, paymentId } = await context.params;
    return updateFabricationPayment(user, id, hopId, paymentId, await readJson(request));
  });
}

export async function DELETE(_request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id, hopId, paymentId } = await context.params;
    return deleteFabricationPayment(user, id, hopId, paymentId);
  });
}
