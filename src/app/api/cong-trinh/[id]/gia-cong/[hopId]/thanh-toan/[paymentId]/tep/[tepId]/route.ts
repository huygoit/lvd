import { NextResponse } from "next/server";
import { actor, run } from "@/shared/http";
import { deleteFabricationPaymentFile, downloadFabricationPaymentFile } from "@/modules/fabrication/payments";

type Context = { params: Promise<{ id: string; hopId: string; paymentId: string; tepId: string }> };

export async function GET(_request: Request, context: Context) {
  try {
    const user = await actor();
    const { id, hopId, paymentId, tepId } = await context.params;
    const file = await downloadFabricationPaymentFile(user, id, hopId, paymentId, tepId);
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
    const { id, hopId, paymentId, tepId } = await context.params;
    return deleteFabricationPaymentFile(user, id, hopId, paymentId, tepId);
  });
}
