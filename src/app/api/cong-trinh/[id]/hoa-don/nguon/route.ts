import { actor, run } from "@/shared/http";
import { listInvoiceSources } from "@/modules/projects/invoices";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id } = await context.params;
    const params = new URL(request.url).searchParams;
    return listInvoiceSources(user, id, params.get("loai") ?? "", params.get("q") ?? "");
  });
}
