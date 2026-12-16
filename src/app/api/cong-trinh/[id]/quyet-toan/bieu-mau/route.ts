import { NextResponse } from "next/server";
import { AppError, isAppError } from "@/shared/errors";
import { actor, json } from "@/shared/http";
import { xuatExcelChiTietQuyetToan } from "@/modules/projects/settlement-detail-export";
import {
  xuatExcelBienBanThanhLyCongTrinh,
  xuatExcelDeNghiQuyetToanCongTrinh,
} from "@/modules/projects/settlement-forms-export";

type Context = { params: Promise<{ id: string }> };

const loaiHopLe = ["de-nghi", "chi-tiet", "thanh-ly"] as const;
type Loai = (typeof loaiHopLe)[number];

function laLoai(value: string | null): value is Loai {
  return !!value && (loaiHopLe as readonly string[]).includes(value);
}

/** Tải Excel biểu mẫu quyết toán: ?loai=de-nghi|chi-tiet|thanh-ly */
export async function GET(request: Request, context: Context) {
  try {
    const user = await actor();
    const { id } = await context.params;
    const loai = new URL(request.url).searchParams.get("loai");
    if (!laLoai(loai)) {
      throw new AppError("Thiếu hoặc sai loai (de-nghi | chi-tiet | thanh-ly).", 400);
    }

    const file =
      loai === "de-nghi"
        ? await xuatExcelDeNghiQuyetToanCongTrinh(user, id)
        : loai === "thanh-ly"
          ? await xuatExcelBienBanThanhLyCongTrinh(user, id)
          : await xuatExcelChiTietQuyetToan(user, id);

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
    return json({ message: "Không xuất được biểu mẫu quyết toán." }, 500);
  }
}
