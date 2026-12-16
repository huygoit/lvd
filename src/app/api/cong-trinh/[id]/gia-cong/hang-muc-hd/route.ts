import { actor, run } from "@/shared/http";
import { listHangMucHopDongGiaCong } from "@/modules/fabrication/service";

/** Hạng mục hợp đồng khách — nguồn đổ khối lượng gia công. */
export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  return run(async () => {
    const user = await actor();
    const { id } = await context.params;
    return listHangMucHopDongGiaCong(user, id);
  });
}
