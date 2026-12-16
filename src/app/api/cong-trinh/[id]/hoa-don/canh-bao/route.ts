import { actor, run } from "@/shared/http";
import { listInvoiceAlerts } from "@/modules/projects/invoice-alerts";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id } = await context.params;
    const loai = new URL(request.url).searchParams.get("loai") ?? "";
    return listInvoiceAlerts(user, id, loai);
  });
}
