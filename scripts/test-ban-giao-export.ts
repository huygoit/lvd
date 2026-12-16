import { prisma } from "@/shared/db";
import type { User } from "@/shared/auth/types";
import { xuatExcelBienBanBanGiao } from "@/modules/deliveries/handover-export";

const user = {
  id: "test",
  capabilities: ["projects.view", "projects.update"],
} as User;

async function main() {
  const slip = await prisma.stockSlip.findFirst({
    where: { kind: "giao_hang", status: { in: ["cho_nhan", "da_nhan"] } },
    select: { id: true, code: true, projectId: true },
    orderBy: { createdAt: "desc" },
  });
  if (!slip) {
    console.log("bo qua — chưa có phiếu giao");
    return;
  }
  console.log("slip", slip.code);
  const file = await xuatExcelBienBanBanGiao(user, slip.projectId!, slip.id);
  console.log("OK", file.fileName, "bytes", file.bytes.length, "hang", file.data.hang.length);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
