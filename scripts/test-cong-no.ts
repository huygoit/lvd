import { prisma } from "@/shared/db";
import type { User } from "@/shared/auth/types";
import { listCongNo } from "@/modules/finance/cong-no";
import { chuanNoiDungHopDong } from "@/modules/contracts/document";
import { tachVatDonHang } from "@/modules/projects/overview";

const user = {
  id: "test",
  capabilities: [
    "finance.receivables.view",
    "finance.cashflow.view",
    "projects.view",
    "contracts.view",
  ],
} as User;

async function main() {
  const data = await listCongNo(user);
  console.log("summary", {
    tongPhaiThu: data.tongPhaiThu,
    tongPhaiTra: data.tongPhaiTra,
    soPhaiThu: data.soPhaiThu,
    soPhaiTra: data.soPhaiTra,
    rows: data.rows.length,
  });

  // Đối chiếu 1 dòng phải thu với HĐ + đợt đã thu.
  const thu = data.rows.find((r) => r.side === "phai_thu");
  if (thu) {
    const hop = await prisma.contract.findUniqueOrThrow({
      where: { id: thu.sourceId },
      select: {
        contentJson: true,
        payments: { where: { status: "da_thu" }, select: { amount: true } },
      },
    });
    const content = chuanNoiDungHopDong(hop.contentJson);
    const goc = Math.max(0, Math.round(Number(content?.gia_tri_sau_thue || 0)));
    const daThu = hop.payments.reduce((t, p) => t + Number(p.amount ?? 0), 0);
    if (thu.goc !== goc) throw new Error(`Sai gốc phải thu ${thu.sourceCode}: ${thu.goc} != ${goc}`);
    if (thu.daThanhToan !== daThu) throw new Error(`Sai đã thu ${thu.sourceCode}`);
    if (thu.conLai !== goc - daThu) throw new Error(`Sai còn lại phải thu ${thu.sourceCode}`);
    console.log("doi chieu phai thu ok", thu.sourceCode, { goc, daThu, conLai: thu.conLai });
  } else {
    console.log("bo qua doi chieu phai thu — chưa có HĐ có giá trị");
  }

  // Đối chiếu 1 đơn mua phải trả.
  const traDon = data.rows.find((r) => r.side === "phai_tra" && r.sourceKind === "don_hang");
  if (traDon) {
    const order = await prisma.projectOrder.findUniqueOrThrow({
      where: { id: traDon.sourceId },
      select: {
        kind: true,
        vatMode: true,
        vatInline: true,
        vatTongDaTinh: true,
        vatTongTien: true,
        lines: {
          select: {
            totalGrams: true,
            quantityMilli: true,
            unitPrice: true,
            lengthMm: true,
            barCount: true,
            taxBps: true,
            gramsPerMeter: true,
          },
        },
        surcharges: { select: { quantityMilli: true, unitPrice: true, taxBps: true } },
        payments: { where: { status: "da_chi" }, select: { amount: true } },
      },
    });
    const tach = tachVatDonHang(order);
    const goc = tach.truocThue + tach.vat;
    const daChi = order.payments.reduce((t, p) => t + Number(p.amount ?? 0), 0);
    if (traDon.goc !== goc) throw new Error(`Sai gốc đơn ${traDon.sourceCode}`);
    if (traDon.daThanhToan !== daChi) throw new Error(`Sai đã chi đơn ${traDon.sourceCode}`);
    if (traDon.conLai !== goc - daChi) throw new Error(`Sai còn lại đơn ${traDon.sourceCode}`);
    console.log("doi chieu phai tra don ok", traDon.sourceCode, { goc, daChi, conLai: traDon.conLai });
  } else {
    console.log("bo qua doi chieu don — chưa có đơn đã lưu có tiền");
  }

  // Bảo đảm không đụng hóa đơn: đổi HĐ không được làm lệch công nợ trong test này
  // (công nợ tính độc lập). Chỉ kiểm tra service không đọc ProjectInvoice.
  const src = await import("fs").then((fs) =>
    fs.readFileSync("src/modules/finance/cong-no.ts", "utf8"),
  );
  if (src.includes("projectInvoice") || src.includes("ProjectInvoice")) {
    throw new Error("Công nợ không được đọc sổ hóa đơn");
  }
  console.log("khong dung hoa don ok");
  console.log("OK cong no thuc te");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
