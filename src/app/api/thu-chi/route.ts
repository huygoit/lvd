import { actor, run } from "@/shared/http";
import { listThuChi } from "@/modules/finance/thu-chi";

export async function GET(request: Request) {
  return run(async () => {
    const user = await actor();
    const params = new URL(request.url).searchParams;
    return listThuChi(user, {
      side: params.get("loai") ?? "",
      q: params.get("q") ?? "",
    });
  });
}
