import { NextResponse } from "next/server";
import { actor, run } from "@/shared/http";
import { AppError } from "@/shared/errors";
import {
  deleteCustomerTemplate,
  downloadCustomerTemplate,
  uploadCustomerTemplate,
} from "@/modules/contracts/customer-template";

type Context = { params: Promise<{ id: string }> };

const gioiHan = 20 * 1024 * 1024 + 1024 * 1024;

export async function GET(_request: Request, context: Context) {
  try {
    const user = await actor();
    const { id } = await context.params;
    const file = await downloadCustomerTemplate(user, id);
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

/** Tải một file mẫu hợp đồng khách hàng. */
export async function POST(request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id } = await context.params;
    const length = Number(request.headers.get("content-length") ?? "0");
    if (Number.isFinite(length) && length > gioiHan) throw new AppError("File mẫu khách quá lớn.", 413);
    const form = await request.formData();
    const file = form.get("tep");
    return uploadCustomerTemplate(user, id, file instanceof File ? file : null);
  });
}

export async function DELETE(_request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id } = await context.params;
    return deleteCustomerTemplate(user, id);
  });
}
