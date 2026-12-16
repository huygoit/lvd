import { readFileSync } from "fs";
import { prisma } from "@/shared/db";
import type { User } from "@/shared/auth/types";
import { listThuChi } from "@/modules/finance/thu-chi";

const user = {
  id: "test",
  capabilities: [
    "finance.cashflow.view",
    "finance.receivables.view",
    "projects.view",
  ],
} as User;

async function main() {
  const data = await listThuChi(user);
  console.log("summary", {
    tongThu: data.tongThu,
    tongChi: data.tongChi,
    chenLech: data.chenLech,
    soThu: data.soThu,
    soChi: data.soChi,
    rows: data.rows.length,
  });

  const thu = data.rows.find((r) => r.side === "thu");
  if (thu) {
    const paymentId = thu.id.replace("thu:hd:", "");
    const dot = await prisma.contractPayment.findUniqueOrThrow({
      where: { id: paymentId },
      select: { amount: true, status: true },
    });
    if (dot.status !== "da_thu") throw new Error("Dòng thu phải là da_thu");
    if (thu.soTien !== Number(dot.amount ?? 0)) throw new Error(`Sai số thu ${thu.id}`);
    console.log("doi chieu thu ok", thu.sourceCode, thu.soTien);
  } else {
    console.log("bo qua doi chieu thu — chưa có đợt da_thu");
  }

  const chiDon = data.rows.find((r) => r.side === "chi" && r.sourceKind === "don_hang");
  if (chiDon) {
    const paymentId = chiDon.id.replace("chi:don:", "");
    const dot = await prisma.orderPayment.findUniqueOrThrow({
      where: { id: paymentId },
      select: { amount: true, status: true },
    });
    if (dot.status !== "da_chi") throw new Error("Dòng chi đơn phải là da_chi");
    if (chiDon.soTien !== Number(dot.amount ?? 0)) throw new Error(`Sai số chi đơn ${chiDon.id}`);
    console.log("doi chieu chi don ok", chiDon.sourceCode, chiDon.soTien);
  } else {
    console.log("bo qua doi chieu chi don — chưa có đợt da_chi");
  }

  const chiCp = data.rows.find((r) => r.side === "chi" && r.sourceKind === "chi_phi_khac");
  if (chiCp) {
    const costId = chiCp.id.replace("chi:cp:", "");
    const row = await prisma.projectCost.findUniqueOrThrow({
      where: { id: costId },
      select: { amount: true, code: true },
    });
    if (chiCp.soTien !== Number(row.amount ?? 0)) throw new Error(`Sai số chi phí khác ${chiCp.id}`);
    if (chiCp.sourceCode !== row.code) throw new Error(`Sai mã chi phí khác ${chiCp.id}`);
    console.log("doi chieu chi phi khac ok", chiCp.sourceCode, chiCp.soTien);
  } else {
    console.log("bo qua doi chieu chi phi khac — chưa có khoản CP");
  }

  const src = readFileSync("src/modules/finance/thu-chi.ts", "utf8");
  if (src.includes("projectInvoice") || src.includes("ProjectInvoice")) {
    throw new Error("Thu chi không được đọc sổ hóa đơn");
  }
  console.log("khong dung hoa don ok");
  console.log("OK thu chi thuc te");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
