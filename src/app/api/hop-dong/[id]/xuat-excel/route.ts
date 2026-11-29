import { NextResponse } from "next/server";
import { AppError, isAppError } from "@/shared/errors";
import { actor, json } from "@/shared/http";
import { fillActiveContractExcel } from "@/modules/contracts/contract-templates";
import { valueMapHopDong } from "@/modules/contracts/document";
import { getContract } from "@/modules/contracts/service";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  try {
    const user = await actor();
    const { id } = await context.params;
    const contract = await getContract(user, id);
    if (!contract.content) throw new AppError("Chưa có nội dung hợp đồng để xuất.", 400);
    const values = valueMapHopDong(contract.content);
    const file = await fillActiveContractExcel(values, contract.kind || "thi_cong");
    return new NextResponse(new Uint8Array(file.bytes), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${file.fileName.replace(/"/g, "")}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (isAppError(error)) return json({ message: error.message }, error.status);
    console.error(error);
    return json({ message: "Không xuất được Excel hợp đồng." }, 500);
  }
}
