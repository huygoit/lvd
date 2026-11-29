import { actor, readJson, run } from "@/shared/http";
import { deleteContractPayment, updateContractPayment } from "@/modules/contracts/payments";

type Context = { params: Promise<{ id: string; paymentId: string }> };

export async function PATCH(request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id, paymentId } = await context.params;
    return updateContractPayment(user, id, paymentId, await readJson(request));
  });
}

export async function DELETE(_request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id, paymentId } = await context.params;
    return deleteContractPayment(user, id, paymentId);
  });
}
