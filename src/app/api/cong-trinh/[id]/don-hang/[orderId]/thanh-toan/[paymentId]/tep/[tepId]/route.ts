import { NextResponse } from "next/server";
import { actor, run } from "@/shared/http";
import { deleteOrderPaymentFile, downloadOrderPaymentFile } from "@/modules/projects/order-payments";

type Context = { params: Promise<{ id: string; orderId: string; paymentId: string; tepId: string }> };

export async function GET(_request: Request, context: Context) {
  try {
    const user = await actor();
    const { id, orderId, paymentId, tepId } = await context.params;
    const file = await downloadOrderPaymentFile(user, id, orderId, paymentId, tepId);
    return new NextResponse(new Uint8Array(file.bytes), {
      headers: {
        "Content-Type": file.mime,
        "Content-Disposition": file.disposition,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return run(async () => {
      throw error;
    });
  }
}

export async function DELETE(_request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id, orderId, paymentId, tepId } = await context.params;
    return deleteOrderPaymentFile(user, id, orderId, paymentId, tepId);
  });
}
