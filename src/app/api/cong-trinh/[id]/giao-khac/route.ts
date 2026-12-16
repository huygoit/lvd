import { actor, readJson, run } from "@/shared/http";
import { dispatchOtherGoods, otherDeliveryMeta } from "@/modules/deliveries/service";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id } = await context.params;
    return otherDeliveryMeta(user, id);
  });
}

export async function POST(request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id } = await context.params;
    return dispatchOtherGoods(user, id, await readJson(request));
  });
}
