import { actor, readJson, run } from "@/shared/http";
import { deleteProjectInvoice, updateProjectInvoice } from "@/modules/projects/invoices";

type Context = { params: Promise<{ id: string; invoiceId: string }> };

export async function PATCH(request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id, invoiceId } = await context.params;
    return updateProjectInvoice(user, id, invoiceId, await readJson(request));
  });
}

export async function DELETE(_request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id, invoiceId } = await context.params;
    return deleteProjectInvoice(user, id, invoiceId);
  });
}
