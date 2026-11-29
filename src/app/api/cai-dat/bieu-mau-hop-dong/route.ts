import { actor, run } from "@/shared/http";
import { AppError } from "@/shared/errors";
import {
  getContractTemplateBundle,
  uploadContractTemplate,
} from "@/modules/contracts/contract-templates";
import { assertAny } from "@/modules/system/access";

export async function GET() {
  return run(async () => {
    const user = await actor();
    assertAny(user, ["settings.manage", "contracts.view", "contracts.view.assigned", "contracts.update", "contracts.create"]);
    return getContractTemplateBundle();
  });
}

export async function POST(request: Request) {
  return run(async () => {
    const user = await actor();
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new AppError("Chọn file Excel .xlsx.", 400);
    const name = form.get("name");
    const kind = form.get("kind");
    return uploadContractTemplate(
      user,
      file,
      typeof name === "string" ? name : undefined,
      typeof kind === "string" && kind.trim() ? kind.trim() : "thi_cong",
    );
  });
}
