import { actor, run } from "@/shared/http";
import { AppError } from "@/shared/errors";
import { uploadFabricationPaymentFile } from "@/modules/fabrication/payments";

type Context = { params: Promise<{ id: string; hopId: string; paymentId: string }> };

const tongToiDa = 10 * 20 * 1024 * 1024 + 2 * 1024 * 1024;

/** Tải chứng từ lên đợt chi gia công (FormData field `tep`). */
export async function POST(request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id, hopId, paymentId } = await context.params;
    const length = Number(request.headers.get("content-length") ?? "0");
    if (Number.isFinite(length) && length > tongToiDa) throw new AppError("Tổng dung lượng một lần tải lên quá lớn.", 413);
    const form = await request.formData();
    const files = form.getAll("tep").filter((item): item is File => item instanceof File);
    return uploadFabricationPaymentFile(user, id, hopId, paymentId, files);
  });
}
