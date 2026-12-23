import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/shared/auth/session";
import { rethrowPage } from "@/shared/page";
import { layDuLieuBienBanBanGiao } from "@/modules/deliveries/handover-export";
import { HandoverPrint } from "@/modules/deliveries/handover-print";

export const metadata: Metadata = { title: "In biên bản bàn giao vật tư" };

export default function Page({
  params,
}: {
  params: Promise<{ projectId: string; slipId: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <Body params={params} />
    </Suspense>
  );
}

async function Body({ params }: { params: Promise<{ projectId: string; slipId: string }> }) {
  const user = await requireUser();
  const { projectId, slipId } = await params;
  let data: Awaited<ReturnType<typeof layDuLieuBienBanBanGiao>> | null = null;
  try {
    data = await layDuLieuBienBanBanGiao(user, projectId, slipId);
  } catch (error) {
    rethrowPage(error);
  }
  if (!data) notFound();
  return (
    <HandoverPrint
      data={data}
      backHref={`/cong-trinh?mo=xem&ho-so=${encodeURIComponent(projectId)}`}
    />
  );
}
