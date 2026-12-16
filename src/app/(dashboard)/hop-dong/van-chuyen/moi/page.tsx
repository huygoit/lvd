import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { forbidden } from "next/navigation";
import { hasAnyCapability } from "@/shared/auth/types";
import { requireUser } from "@/shared/auth/session";
import { rethrowPage } from "@/shared/page";
import { TransportCreateForm } from "@/modules/transport/create-form";
import { listTransportPartners } from "@/modules/transport/service";
import { listProjects } from "@/modules/projects/service";

export const metadata: Metadata = { title: "Thêm hợp đồng vận chuyển" };

export default function Page() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Đang tải...</p>}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const user = await requireUser();
  if (!hasAnyCapability(user, ["transport.create", "projects.update", "projects.create"])) forbidden();
  let projects: Awaited<ReturnType<typeof listProjects>> = [];
  let carriers: Awaited<ReturnType<typeof listTransportPartners>> = [];
  try {
    [projects, carriers] = await Promise.all([listProjects(user, {}), listTransportPartners(user)]);
  } catch (error) {
    rethrowPage(error);
  }
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <Link href="/hop-dong?loai=van-chuyen" className="text-sm font-semibold text-primary">
        Hợp đồng vận chuyển
      </Link>
      <TransportCreateForm
        projects={projects.map((item) => ({ id: item.id, code: item.code, name: item.name }))}
        carriers={carriers}
      />
    </div>
  );
}
