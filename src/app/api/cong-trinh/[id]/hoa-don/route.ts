import { actor, readJson, run } from "@/shared/http";
import { createProjectInvoice, listProjectInvoices } from "@/modules/projects/invoices";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id } = await context.params;
    const kind = new URL(request.url).searchParams.get("loai") ?? "";
    return listProjectInvoices(user, id, kind);
  });
}

export async function POST(request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id } = await context.params;
    return createProjectInvoice(user, id, await readJson(request));
  });
}
