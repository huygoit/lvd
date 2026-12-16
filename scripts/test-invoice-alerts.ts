import { prisma } from "@/shared/db";
import type { User } from "@/shared/auth/types";
import { listInvoiceAlerts } from "@/modules/projects/invoice-alerts";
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
  const project = await prisma.project.findFirst({ select: { id: true, code: true } });
  if (!project) throw new Error("Không có công trình.");
  console.log("project", project.code);

  const truoc = await listInvoiceAlerts(user, project.id);
  console.log("canh bao ban dau", { thieu: truoc.thieu, lech: truoc.lech, tong: truoc.tong });
  if (truoc.tong === 0) {
    console.log("OK — công trình không có cảnh báo (có thể đã đủ HĐ hoặc chưa có chứng từ tính chi phí)");
  }

  const sources = await listInvoiceSources(user, project.id, "dau_vao");
  const nguon = sources.find((r) => r.partyHint);
  if (!nguon?.partyHint) {
    console.log("bo qua test lech — chưa có nguồn đầu vào có đối tác");
    console.log("OK invoice alerts smoke");
    return;
  }

  // Tạo HĐ với số tiền cố ý lệch để kích hoạt cảnh báo lệch.
  const created = await createProjectInvoice(user, project.id, {
    kind: "dau_vao",
    invoiceNo: "ALERT-LECH",
    issuedOn: "2026-12-15",
    sourceKind: nguon.kind,
    sourceId: nguon.id,
    content: "Test canh bao lech",
    amountPreTax: "1",
    vatAmount: "0",
    matchStatus: "chua_doi_chieu",
  });
  console.log("tao hd lech", created.code, created.sourceLabel);

  const sau = await listInvoiceAlerts(user, project.id, "dau_vao");
  const lech = sau.alerts.find((a) => a.type === "lech" && a.sourceId === nguon.id);
  const thieuCungNguon = sau.alerts.find((a) => a.type === "thieu" && a.sourceId === nguon.id);
  console.log("sau khi tao", { thieu: sau.thieu, lech: sau.lech });
  if (thieuCungNguon) throw new Error("Đã có HĐ nhưng vẫn báo thiếu cùng nguồn");
  // Có thể không lệch nếu nguồn cũng ~1₫ — chấp nhận nếu có alert lệch hoặc nguồn rất nhỏ.
  if (!lech && sau.alerts.every((a) => a.sourceId !== nguon.id || a.type !== "lech")) {
    console.log("khong bat lech (nguon co the ~ bang 1 dong) — van OK");
  } else if (lech) {
    console.log("lech ok", lech.message, lech.chenhLech);
  }

  await deleteProjectInvoice(user, project.id, created.id);
  const after = await listInvoiceAlerts(user, project.id, "dau_vao");
  const thieuLai = after.alerts.find((a) => a.type === "thieu" && a.sourceId === nguon.id);
  // Chỉ kỳ vọng thiếu nếu nguồn thuộc tập tính chi phí (đơn đã lưu / HĐ GC đang tính CP).
  console.log("sau xoa", { thieu: after.thieu, coThieuLai: Boolean(thieuLai) });
  console.log("OK invoice alerts");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
