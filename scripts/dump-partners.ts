import { prisma } from "@/shared/db";

async function main() {
  const partners = await prisma.partner.findMany({
    take: 15,
    select: { id: true, code: true, name: true, shortName: true },
  });
  console.log("partners", partners);

  const projectId = "cmwog58zv0002w374j07vtv5k";
  const orders = await prisma.projectOrder.findMany({
    where: { projectId },
    select: {
      code: true,
      supplierName: true,
      partner: { select: { code: true, name: true, shortName: true } },
    },
  });
  console.log("orders", orders);

  const fab = await prisma.fabricationContract.findMany({
    where: { projectId },
    select: {
      code: true,
      name: true,
      partner: { select: { code: true, name: true } },
    },
  });
  console.log("fab", fab);

  const contracts = await prisma.contract.findMany({
    where: { projectId },
    select: {
      code: true,
      name: true,
      customer: { select: { code: true, name: true } },
    },
  });
  console.log("contracts", contracts);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
