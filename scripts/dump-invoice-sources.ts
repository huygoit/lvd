import { prisma } from "@/shared/db";
import type { User } from "@/shared/auth/types";
import { listInvoiceSources } from "@/modules/projects/invoices";

const user = { id: "t", capabilities: ["projects.view", "projects.update", "customers.view"] } as User;

async function main() {
  const p = await prisma.project.findFirst({ select: { id: true, code: true } });
  if (!p) throw new Error("no project");
  const vao = await listInvoiceSources(user, p.id, "dau_vao");
  const ra = await listInvoiceSources(user, p.id, "dau_ra");
  console.log("project", p.code);
  console.log("vao", JSON.stringify(vao, null, 2));
  console.log("ra", JSON.stringify(ra, null, 2));
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
