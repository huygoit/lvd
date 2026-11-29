import { NextResponse } from "next/server";
import { actor, json, run } from "@/shared/http";
import { AppError, isAppError } from "@/shared/errors";
import {
  deleteContractTemplate,
  downloadContractTemplate,
  replaceContractTemplateFile,
  rescanContractTemplate,
  setActiveContractTemplate,
  updateContractTemplateVars,
} from "@/modules/contracts/contract-templates";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  try {
    const user = await actor();
    const { id } = await context.params;
    const file = await downloadContractTemplate(user, id);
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
    return json({ message: "Không tải được mẫu hợp đồng." }, 500);
  }
}

export async function PATCH(request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as {
      action?: string;
      vars?: unknown;
    };
    if (body.action === "rescan") return rescanContractTemplate(user, id);
    if (body.action === "vars") return updateContractTemplateVars(user, id, body.vars);
    return setActiveContractTemplate(user, id);
  });
}

/** Đổi file Excel của mẫu (FormData field `file`). */
export async function PUT(request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id } = await context.params;
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new AppError("Chọn file Excel .xlsx.", 400);
    return replaceContractTemplateFile(user, id, file);
  });
}

export async function DELETE(_request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id } = await context.params;
    return deleteContractTemplate(user, id);
  });
}
