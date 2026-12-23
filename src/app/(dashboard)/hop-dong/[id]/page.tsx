import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasAnyCapability } from "@/shared/auth/types";
import { requireUser } from "@/shared/auth/session";
import { rethrowPage } from "@/shared/page";
import { ContractDetailTabs } from "@/modules/contracts/contract-detail-tabs";
import { getContractTemplateBundle } from "@/modules/contracts/contract-templates";
import { getContract } from "@/modules/contracts/service";

export const metadata: Metadata = { title: "Hợp đồng" };

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Đang tải hợp đồng...</p>}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  let contract: Awaited<ReturnType<typeof getContract>> | null = null;
  try {
    contract = await getContract(user, id);
  } catch (error) {
    rethrowPage(error);
  }
  if (!contract) notFound();
  const canEdit = hasAnyCapability(user, ["contracts.update", "contracts.create"]);
  if (!contract.content) {
    return <p className="p-4 text-sm text-muted">Chưa có nội dung hợp đồng để chỉnh sửa.</p>;
  }
  const mau = await getContractTemplateBundle();
  const mauKhach = contract.customerTemplate;
  return (
    <ContractDetailTabs
      id={contract.id}
      revision={contract.revision}
      canEdit={canEdit}
      name={contract.name}
      signedOn={contract.signedOn ?? ""}
      status={contract.status}
      content={contract.content}
      templateVars={mau.active?.vars ?? []}
      templateLines={mau.lines}
      customerFileName={mauKhach?.fileName ?? ""}
      customerKind={mauKhach?.kind ?? ""}
      defaultTab={mauKhach ? "khach" : "lvd"}
    />
  );
}
