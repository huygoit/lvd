import { NextResponse } from "next/server";
import { hasCapability } from "@/shared/auth/types";
import { AppError, isAppError } from "@/shared/errors";
import { actor, json } from "@/shared/http";
import {
  docFixedTemplateBytes,
  laFixedTemplateKind,
  metaFixedTemplate,
  uploadFixedTemplate,
} from "@/modules/settings/fixed-templates";

type Context = { params: Promise<{ loai: string }> };

/** Tải file mẫu đang dùng (bản nạp đè hoặc mặc định). */
export async function GET(_request: Request, context: Context) {
  try {
    const user = await actor();
    if (!hasCapability(user, "settings.manage")) throw new AppError("Không có quyền tải biểu mẫu.", 403);
    const { loai } = await context.params;
    if (!laFixedTemplateKind(loai)) throw new AppError("Loại biểu mẫu không hợp lệ.", 404);
    const file = await docFixedTemplateBytes(loai);
    const meta = metaFixedTemplate(loai);
    return new NextResponse(new Uint8Array(file.bytes), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${meta.download}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (isAppError(error)) return json({ message: error.message }, error.status);
    console.error(error);
    return json({ message: "Không tải được biểu mẫu." }, 500);
  }
}

/** Nạp / thay file mẫu cố định. */
export async function POST(request: Request, context: Context) {
  try {
    const user = await actor();
    const { loai } = await context.params;
    if (!laFixedTemplateKind(loai)) throw new AppError("Loại biểu mẫu không hợp lệ.", 404);
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new AppError("Chọn file .xlsx để nạp.", 400);
    const status = await uploadFixedTemplate(user, loai, file);
    return json(status);
  } catch (error) {
    if (isAppError(error)) return json({ message: error.message }, error.status);
    console.error(error);
    return json({ message: "Không nạp được biểu mẫu." }, 500);
  }
}
