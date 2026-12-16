import { actor, run } from "@/shared/http";
import { listCongNo } from "@/modules/finance/cong-no";

export async function GET(request: Request) {
  return run(async () => {
    const user = await actor();
    const params = new URL(request.url).searchParams;
    return listCongNo(user, {
      side: params.get("loai") ?? "",
      q: params.get("q") ?? "",
    });
  });
}
