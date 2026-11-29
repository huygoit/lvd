import { actor, readJson, run } from "@/shared/http";
import { createContractPayment, listContractPayments } from "@/modules/contracts/payments";

type Context = { params: Promise<{ id: string }> };

/** Danh sách đợt thu vận hành — lần đầu tự khởi tạo từ điều khoản HĐ. */
export async function GET(_request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id } = await context.params;
    return listContractPayments(user, id);
  });
}

/** Thêm một đợt thu vận hành. */
export async function POST(request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id } = await context.params;
    return createContractPayment(user, id, await readJson(request));
  });
}
