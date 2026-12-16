import { prisma } from "@/shared/db";
import type { User } from "@/shared/auth/types";
import { listInvoiceSources } from "@/modules/projects/invoices";

const user = {
  id: "test",
  capabilities: ["projects.view", "projects.update", "customers.view"],
} as User;

async function main() {
  const project = await prisma.project.findFirst({ select: { id: true, code: true } });
  if (!project) throw new Error("Không có công trình.");

  const vao = await listInvoiceSources(user, project.id, "dau_vao");
  const ra = await listInvoiceSources(user, project.id, "dau_ra");
  console.log(
    "dau_vao",
    vao.map((r) => ({
      code: r.code,
      amountHint: r.amountHint,
    })),
  );
  console.log(
    "dau_ra",
    ra.map((r) => ({
      code: r.code,
      amountHint: r.amountHint,
    })),
  );

  const coTien = [...vao, ...ra].filter((r) => r.amountHint && r.amountHint.amountPreTax > 0);
  if (coTien.length === 0) {
    console.log("WARN: chưa có nguồn nào có tiền để autofill — vẫn OK về shape");
  } else {
    for (const row of coTien) {
      if (!row.amountHint) throw new Error("missing hint");
      if (typeof row.amountHint.vatAmount !== "number") throw new Error("vatAmount sai kiểu");
      if (!row.amountHint.content) throw new Error("thiếu content hint");
    }
    console.log("autofill hint ok", coTien.length);
  }
  console.log("OK invoice source autofill");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
