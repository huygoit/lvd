import { actor, run } from "@/shared/http";
import { layTienDoCongTrinh } from "@/modules/projects/progress";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id } = await context.params;
    return layTienDoCongTrinh(user, id);
  });
}
