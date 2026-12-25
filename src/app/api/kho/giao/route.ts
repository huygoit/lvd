import { actor, readJson, run } from "@/shared/http";
import { dispatchWarehouse, warehouseShipMeta } from "@/modules/deliveries/service";

export async function GET(request: Request) {
  return run(async () => {
    const user = await actor();
    const projectId = new URL(request.url).searchParams.get("projectId") ?? "";
    return warehouseShipMeta(user, projectId);
  });
}

export async function POST(request: Request) {
  return run(async () => {
    const user = await actor();
    return dispatchWarehouse(user, await readJson(request));
  });
}
