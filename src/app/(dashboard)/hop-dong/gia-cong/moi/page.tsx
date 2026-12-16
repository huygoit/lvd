import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { forbidden } from "next/navigation";
import { hasAnyCapability } from "@/shared/auth/types";
import { requireUser } from "@/shared/auth/session";
import { rethrowPage } from "@/shared/page";
import { FabricationCreateForm } from "@/modules/fabrication/create-form";
import { listWorkshopPartners } from "@/modules/fabrication/service";
import { listProjects } from "@/modules/projects/service";

export const metadata: Metadata = { title: "Thêm hợp đồng gia công" };

export default function Page() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Đang tải...</p>}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const user = await requireUser();
  if (!hasAnyCapability(user, ["fabrication.create", "projects.update", "projects.create"])) forbidden();
  let projects: Awaited<ReturnType<typeof listProjects>> = [];
  let workshops: Awaited<ReturnType<typeof listWorkshopPartners>> = [];
  try {
    [projects, workshops] = await Promise.all([listProjects(user, {}), listWorkshopPartners(user)]);
  } catch (error) {
    rethrowPage(error);
  }
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link href="/hop-dong?loai=gia-cong" className="text-sm font-semibold text-primary">
        Hợp đồng gia công
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Thêm hợp đồng gia công</h1>
        <p className="mt-1 text-sm text-muted">Chọn công trình và xưởng. Khối lượng gia công bổ sung sau trong công trình.</p>
      </div>
      <FabricationCreateForm
        projects={projects.map((item) => ({ id: item.id, code: item.code, name: item.name }))}
        workshops={workshops}
      />
    </div>
  );
}
