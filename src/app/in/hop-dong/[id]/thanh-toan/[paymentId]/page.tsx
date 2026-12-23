import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/shared/auth/session";
import { rethrowPage } from "@/shared/page";
import { layDuLieuBieuMauThanhToan } from "@/modules/contracts/payment-form-export";
import { PaymentFormPrint } from "@/modules/contracts/payment-form-print";

export const metadata: Metadata = { title: "In đề nghị tạm ứng / thanh toán" };

export default function Page({
  params,
}: {
  params: Promise<{ id: string; paymentId: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <Body params={params} />
    </Suspense>
  );
}

async function Body({ params }: { params: Promise<{ id: string; paymentId: string }> }) {
  const user = await requireUser();
  const { id, paymentId } = await params;
  let data: Awaited<ReturnType<typeof layDuLieuBieuMauThanhToan>> | null = null;
  try {
    data = await layDuLieuBieuMauThanhToan(user, id, paymentId);
  } catch (error) {
    rethrowPage(error);
  }
  if (!data) notFound();
  return <PaymentFormPrint data={data} backHref={`/hop-dong`} />;
}
