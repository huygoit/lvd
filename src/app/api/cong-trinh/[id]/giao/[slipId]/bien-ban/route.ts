import { NextResponse } from "next/server";
import { AppError, isAppError } from "@/shared/errors";
import { actor, json } from "@/shared/http";
import { xuatExcelBienBanBanGiao } from "@/modules/deliveries/handover-export";

type Context = { params: Promise<{ id: string; slipId: string }> };

/** Tải Excel biên bản bàn giao vật tư (đổ từ phiếu giao + mẫu cố định). */
export async function GET(request: Request, context: Context) {
  try {
    const user = await actor();
    const { id, slipId } = await context.params;
    const dinhDang = new URL(request.url).searchParams.get("dinh-dang") || "xlsx";
    if (dinhDang !== "xlsx") {
      throw new AppError("Định dạng không hỗ trợ. Dùng xlsx hoặc trang in PDF.", 400);
    }
    const file = await xuatExcelBienBanBanGiao(user, id, slipId);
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
    return json({ message: "Không xuất được biên bản bàn giao." }, 500);
  }
}
