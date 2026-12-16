import { actor, run } from "@/shared/http";
import { listProjectDeliveryHistory } from "@/modules/deliveries/service";

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  return run(async () => {
    const user = await actor();
    const { id } = await context.params;
    return listProjectDeliveryHistory(user, id);
  });
}
