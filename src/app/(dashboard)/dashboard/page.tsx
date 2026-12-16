import { Suspense } from "react";
import type { Metadata } from "next";
import { requireUser } from "@/shared/auth/session";
import { hasCapability } from "@/shared/auth/types";
import { getDataSource } from "@/shared/config/env";
import { toSearchParams } from "@/shared/lib/search-params";
import { DashboardSkeleton, HomeView } from "@/modules/dashboard/components/home-view";
import { CeoView } from "@/modules/dashboard/components/ceo-view";
import { loadDashboard } from "@/modules/dashboard/services/load";
import { loadCeoDashboard, parseKy } from "@/modules/dashboard/services/ceo";

export const metadata: Metadata = { title: "Tổng quan" };

export default function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const params = toSearchParams(await searchParams);
  // Giám đốc / CEO (quyền xem báo cáo) thấy bảng điều hành; ?xem=van-hanh mở lại bảng vận hành.
  if (hasCapability(user, "reports.view") && getDataSource() === "live" && params.get("xem") !== "van-hanh") {
    const data = await loadCeoDashboard(user, parseKy(params.get("ky")));
    return <CeoView data={data} />;
  }
  const view = await loadDashboard(user, params);
  return <HomeView view={view} />;
}
