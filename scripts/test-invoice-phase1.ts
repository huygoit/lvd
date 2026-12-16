import { prisma } from "@/shared/db";
import type { User } from "@/shared/auth/types";
import {
  createProjectInvoice,
  deleteProjectInvoice,
  listInvoiceSources,
  listProjectInvoices,
  updateProjectInvoice,
} from "@/modules/projects/invoices";

const user = { id: "test", capabilities: ["projects.view", "projects.update", "projects.create", "customers.view"] } as User;

async function main() {
  const project = await prisma.project.findFirst({ select: { id: true, code: true, name: true } });
  if (!project) throw new Error("Không có công trình để test.");
  console.log("project", project.code, project.id);

  const sourcesVao = await listInvoiceSources(user, project.id, "dau_vao");
  const sourcesRa = await listInvoiceSources(user, project.id, "dau_ra");
  const nguonVao = sourcesVao.find((r) => r.partyHint);
  const nguonRa = sourcesRa.find((r) => r.partyHint);
  if (!nguonVao) throw new Error("Cần ít nhất 1 chứng từ nguồn đầu vào có đối tác.");
  if (!nguonRa) throw new Error("Cần ít nhất 1 HĐ khách để test đầu ra.");

  const created = await createProjectInvoice(user, project.id, {
    kind: "dau_vao",
    invoiceNo: "TEST-001",
    series: "C26T",
    issuedOn: "2026-12-15",
    sourceKind: nguonVao.kind,
    sourceId: nguonVao.id,
    content: "Vat tu nhom kinh test",
    amountPreTax: "1000000",
    vatAmount: "80000",
    matchStatus: "chua_doi_chieu",
  });
  console.log("create", created.code, created.amountWithTax, created.partyName);
  if (created.amountWithTax !== 1_080_000) throw new Error("Sai sau thuế");
  if (created.partyId !== nguonVao.partyHint!.partyId) throw new Error("Sai đối tác lấy từ nguồn");

  const listed = await listProjectInvoices(user, project.id, "dau_vao");
  if (!listed.some((row) => row.id === created.id)) throw new Error("List không thấy hóa đơn vừa tạo");
  console.log("list dau_vao ok", listed.length);

  const updated = await updateProjectInvoice(user, project.id, created.id, {
    kind: "dau_vao",
    invoiceNo: "TEST-001",
    series: "C26T",
    issuedOn: "2026-12-15",
    sourceKind: nguonVao.kind,
    sourceId: nguonVao.id,
    content: "Vat tu nhom kinh test (sua)",
    amountPreTax: "1000000",
    vatAmount: "80000",
    matchStatus: "lech",
    matchNote: "Lech so luong so voi don",
  });
  if (updated.matchStatus !== "lech") throw new Error("Update matchStatus thất bại");
  console.log("update ok");

  await deleteProjectInvoice(user, project.id, created.id);
  const after = await listProjectInvoices(user, project.id);
  if (after.some((row) => row.id === created.id)) throw new Error("Xóa thất bại");
  console.log("delete ok");

  const createdRa = await createProjectInvoice(user, project.id, {
    kind: "dau_ra",
    invoiceNo: "OUT-99",
    series: "",
    issuedOn: "2026-12-14",
    sourceKind: nguonRa.kind,
    sourceId: nguonRa.id,
    content: "Xuat hoa don nghiem thu",
    amountPreTax: "5000000",
    vatAmount: "400000",
    matchStatus: "khop",
  });
  console.log("create ra", createdRa.code, createdRa.kindLabel, createdRa.partyName);
  await deleteProjectInvoice(user, project.id, createdRa.id);

  // Validate lỗi lệch không lý do
  let loi = false;
  try {
    await createProjectInvoice(user, project.id, {
      kind: "dau_vao",
      invoiceNo: "X",
      issuedOn: "2026-12-15",
      sourceKind: nguonVao.kind,
      sourceId: nguonVao.id,
      content: "B",
      amountPreTax: "1",
      vatAmount: "0",
      matchStatus: "lech",
      matchNote: "",
    });
  } catch {
    loi = true;
  }
  if (!loi) throw new Error("Thiếu validate lý do lệch");
  console.log("validate lech ok");
  console.log("OK all invoice CRUD");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
