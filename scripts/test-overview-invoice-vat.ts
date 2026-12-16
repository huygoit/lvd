import { prisma } from "@/shared/db";
import type { User } from "@/shared/auth/types";
import { congHoaDonTongQuan } from "@/modules/projects/overview-figures";
import { readProjectOverview } from "@/modules/projects/overview";
import {
  createProjectInvoice,
  deleteProjectInvoice,
  listInvoiceSources,
} from "@/modules/projects/invoices";

const user = {
  id: "test",
  capabilities: ["projects.view", "projects.update", "projects.create", "customers.view"],
} as User;

async function main() {
  const project = await prisma.project.findFirst({
    select: { id: true, code: true, vatPercent: true },
  });
  if (!project) throw new Error("Không có công trình.");
  console.log("project", project.code, "vat%", project.vatPercent);

  const truoc = await readProjectOverview(user, project.id);
  console.log("truoc", {
    vatDauRa: truoc.vatDauRa,
    vatDauRaNguon: truoc.vatDauRaNguon,
    vatDauVao: truoc.vatDauVao,
    vatDauVaoNguon: truoc.vatDauVaoNguon,
    soHoaDonDauRa: truoc.soHoaDonDauRa,
    soHoaDonDauVao: truoc.soHoaDonDauVao,
    vatPhaiNop: truoc.vatPhaiNop,
  });

  const sourcesVao = await listInvoiceSources(user, project.id, "dau_vao");
  const sourcesRa = await listInvoiceSources(user, project.id, "dau_ra");
  const nguonVao = sourcesVao.find((r) => r.partyHint);
  const nguonRa = sourcesRa.find((r) => r.partyHint);
  if (!nguonVao?.partyHint || !nguonRa?.partyHint) {
    throw new Error("Cần nguồn đầu vào + đầu ra có bên liên quan để test Phase 3.");
  }

  const hdVao = await createProjectInvoice(user, project.id, {
    kind: "dau_vao",
    invoiceNo: "OV-VAT-IN",
    issuedOn: "2026-12-15",
    sourceKind: nguonVao.kind,
    sourceId: nguonVao.id,
    content: "Test VAT dau vao tong quan",
    amountPreTax: "250000",
    vatAmount: "20000",
    matchStatus: "chua_doi_chieu",
  });
  const hdRa = await createProjectInvoice(user, project.id, {
    kind: "dau_ra",
    invoiceNo: "OV-VAT-OUT",
    issuedOn: "2026-12-15",
    sourceKind: nguonRa.kind,
    sourceId: nguonRa.id,
    content: "Test VAT dau ra tong quan",
    amountPreTax: "800000",
    vatAmount: "64000",
    matchStatus: "khop",
  });
  console.log("tao", hdVao.code, hdRa.code);

  const sau = await readProjectOverview(user, project.id);
  console.log("sau", {
    vatDauRa: sau.vatDauRa,
    vatDauRaNguon: sau.vatDauRaNguon,
    vatDauRaCamKet: sau.vatDauRaCamKet,
    vatDauVao: sau.vatDauVao,
    vatDauVaoNguon: sau.vatDauVaoNguon,
    vatDauVaoCamKet: sau.vatDauVaoCamKet,
    soHoaDonDauRa: sau.soHoaDonDauRa,
    soHoaDonDauVao: sau.soHoaDonDauVao,
    vatPhaiNop: sau.vatPhaiNop,
  });

  // Cộng lại từ DB để chắc overview khớp sổ.
  const rows = await prisma.projectInvoice.findMany({
    where: { projectId: project.id },
    select: { kind: true, amountPreTax: true, vatAmount: true, amountWithTax: true },
  });
  const tong = congHoaDonTongQuan(rows);
  if (sau.vatDauRaNguon !== "hoa_don") throw new Error("Phải dùng VAT đầu ra theo hóa đơn");
  if (sau.vatDauVaoNguon !== "hoa_don") throw new Error("Phải dùng VAT đầu vào theo hóa đơn");
  if (sau.vatDauRa !== tong.vatDauRa) throw new Error(`Sai VAT đầu ra: overview=${sau.vatDauRa} sổ=${tong.vatDauRa}`);
  if (sau.vatDauVao !== tong.vatDauVao) throw new Error(`Sai VAT đầu vào: overview=${sau.vatDauVao} sổ=${tong.vatDauVao}`);
  if (sau.vatPhaiNop !== tong.vatDauRa - tong.vatDauVao) {
    throw new Error(`Sai VAT phải nộp: ${sau.vatPhaiNop} != ${tong.vatDauRa - tong.vatDauVao}`);
  }
  if (sau.soHoaDonDauRa !== tong.soDauRa || sau.soHoaDonDauVao !== tong.soDauVao) {
    throw new Error("Sai số lượng hóa đơn trên tổng quan");
  }
  console.log("khop so hoa don ok", tong);

  await deleteProjectInvoice(user, project.id, hdVao.id);
  await deleteProjectInvoice(user, project.id, hdRa.id);

  const after = await readProjectOverview(user, project.id);
  // Sau khi xóa HĐ test: nếu không còn HĐ nào thì về cam kết.
  const conLai = await prisma.projectInvoice.count({ where: { projectId: project.id } });
  console.log("sau xoa test", {
    conLai,
    vatDauRaNguon: after.vatDauRaNguon,
    vatDauVaoNguon: after.vatDauVaoNguon,
  });
  if (conLai === 0) {
    if (after.vatDauRaNguon === "hoa_don") throw new Error("Hết HĐ đầu ra phải về cam kết");
    if (after.vatDauVaoNguon === "hoa_don") throw new Error("Hết HĐ đầu vào phải về cam kết");
  }
  console.log("OK overview invoice VAT phase 3");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
