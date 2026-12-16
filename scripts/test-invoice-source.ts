import { prisma } from "@/shared/db";
import type { User } from "@/shared/auth/types";
import {
  createProjectInvoice,
  deleteProjectInvoice,
  listInvoiceSources,
  updateProjectInvoice,
} from "@/modules/projects/invoices";

const user = { id: "test", capabilities: ["projects.view", "projects.update", "projects.create", "customers.view"] } as User;

async function main() {
  const project = await prisma.project.findFirst({ select: { id: true, code: true } });
  if (!project) throw new Error("Không có công trình để test.");
  console.log("project", project.code);

  const sourcesVao = await listInvoiceSources(user, project.id, "dau_vao");
  const sourcesRa = await listInvoiceSources(user, project.id, "dau_ra");
  console.log("nguon dau_vao", sourcesVao.length, sourcesVao.slice(0, 3).map((r) => `${r.kind}:${r.code}`));
  console.log("nguon dau_ra", sourcesRa.length, sourcesRa.slice(0, 3).map((r) => `${r.kind}:${r.code}`));

  const partner = await prisma.partner.findFirst({ where: { status: "dang_dung" }, select: { id: true, name: true } });
  if (!partner) throw new Error("Cần đối tác đang dùng.");

  // Không gắn nguồn → phải lỗi.
  let batBuocNguon = false;
  try {
    await createProjectInvoice(user, project.id, {
      kind: "dau_vao",
      invoiceNo: "SRC-NONE",
      issuedOn: "2026-12-15",
      partyKind: "doi_tac",
      partyId: partner.id,
      content: "Hoa don khong gan nguon",
      amountPreTax: "100000",
      vatAmount: "0",
      matchStatus: "chua_doi_chieu",
    });
  } catch {
    batBuocNguon = true;
  }
  if (!batBuocNguon) throw new Error("Phải bắt buộc gắn chứng từ nguồn");
  console.log("bat buoc nguon ok");

  // Gắn nguồn đầu vào — không gửi party; server lấy từ chứng từ.
  const nguonVao = sourcesVao.find((r) => r.partyHint) ?? sourcesVao[0];
  if (nguonVao?.partyHint) {
    const created = await createProjectInvoice(user, project.id, {
      kind: "dau_vao",
      invoiceNo: "SRC-IN",
      issuedOn: "2026-12-15",
      sourceKind: nguonVao.kind,
      sourceId: nguonVao.id,
      content: "Hoa don gan nguon dau vao",
      amountPreTax: "200000",
      vatAmount: "16000",
      matchStatus: "chua_doi_chieu",
    });
    if (created.sourceKind !== nguonVao.kind || created.sourceId !== nguonVao.id) {
      throw new Error("Sai sourceKind/sourceId sau khi tạo");
    }
    if (created.partyId !== nguonVao.partyHint.partyId) throw new Error("Party phải lấy từ nguồn");
    if (!created.sourceLabel) throw new Error("Thiếu sourceLabel");
    console.log("gan dau_vao ok", created.sourceKind, created.partyName);

    // Đầu vào không được gắn HĐ khách.
    let chanSai = false;
    try {
      await updateProjectInvoice(user, project.id, created.id, {
        kind: "dau_vao",
        invoiceNo: "SRC-IN",
        issuedOn: "2026-12-15",
        sourceKind: "hop_dong",
        sourceId: sourcesRa[0]?.id ?? "fake",
        content: "Thu gan sai loai",
        amountPreTax: "200000",
        vatAmount: "16000",
        matchStatus: "chua_doi_chieu",
      });
    } catch {
      chanSai = true;
    }
    if (!chanSai) throw new Error("Phải chặn gắn HĐ khách vào hóa đơn đầu vào");
    console.log("chan sai loai nguon ok");
    await deleteProjectInvoice(user, project.id, created.id);
  } else {
    console.log("bo qua gan dau_vao — chưa có chứng từ nguồn có đối tác");
  }

  // Gắn nguồn đầu ra — không gửi party.
  const nguonRa = sourcesRa.find((r) => r.partyHint) ?? sourcesRa[0];
  if (nguonRa?.partyHint) {
    const created = await createProjectInvoice(user, project.id, {
      kind: "dau_ra",
      invoiceNo: "SRC-OUT",
      issuedOn: "2026-12-15",
      sourceKind: nguonRa.kind,
      sourceId: nguonRa.id,
      content: "Hoa don gan hop dong khach",
      amountPreTax: "1000000",
      vatAmount: "80000",
      matchStatus: "khop",
    });
    if (created.sourceKind !== "hop_dong" || created.sourceId !== nguonRa.id) {
      throw new Error("Sai nguồn đầu ra");
    }
    if (created.partyId !== nguonRa.partyHint.partyId) throw new Error("Khách phải lấy từ HĐ");
    console.log("gan dau_ra ok", created.sourceLabel, created.partyName);
    await deleteProjectInvoice(user, project.id, created.id);
  } else {
    console.log("bo qua gan dau_ra — chưa có HĐ khách trên công trình");
  }

  console.log("OK invoice source 2a");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
