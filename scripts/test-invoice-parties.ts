import { prisma } from "@/shared/db";
import type { User } from "@/shared/auth/types";
import { listInvoiceParties } from "@/modules/projects/invoices";

const user = {
  id: "minh",
  capabilities: ["projects.view", "projects.update", "customers.view"],
} as User;

async function main() {
  const project = await prisma.project.findFirst({ select: { id: true } });
  if (!project) throw new Error("Không có công trình");
  const rows = await listInvoiceParties(user, project.id, "");
  console.log("parties", rows.length, rows.slice(0, 3));
  if (rows.length === 0) throw new Error("Danh sách trống");
  const needle = rows[0].name.slice(0, Math.min(3, rows[0].name.length));
  const filtered = await listInvoiceParties(user, project.id, needle);
  console.log("search", needle, filtered.length);
  console.log("OK parties");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
