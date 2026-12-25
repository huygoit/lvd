import { actor, readJson, run } from "@/shared/http";
import { listProjectTeam, replaceProjectTeam } from "@/modules/projects/team";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id } = await context.params;
    return listProjectTeam(user, id);
  });
}

export async function PUT(request: Request, context: Context) {
  return run(async () => {
    const user = await actor();
    const { id } = await context.params;
    const body = await readJson(request);
    return replaceProjectTeam(user, id, body.members);
  });
}
