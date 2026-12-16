import { NextResponse } from "next/server";
import { AppError, isAppError } from "@/shared/errors";
import { actor, json } from "@/shared/http";
import { xuatExcelChiTietQuyetToan } from "@/modules/projects/settlement-detail-export";

type Context = { params: Promise<{ id: string }> };

/** Tải Excel Chi tiết giá trị quyết toán từ bảng QT / hạng mục. */
export async function GET(_request: Request, context: Context) {
  try {
    const user = await actor();
    const { id } = await context.params;
    const file = await xuatExcelChiTietQuyetToan(user, id);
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
    return json({ message: "Không xuất được chi tiết quyết toán." }, 500);
  }
}