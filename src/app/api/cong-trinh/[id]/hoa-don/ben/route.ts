import { actor, run } from "@/shared/http";
import { listInvoiceParties } from "@/modules/projects/invoices";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id } = await context.params;
    const q = new URL(request.url).searchParams.get("q") ?? "";
    return listInvoiceParties(user, id, q);
  });
}
