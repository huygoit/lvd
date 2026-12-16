import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { forbidden } from "next/navigation";
import { hasCapability } from "@/shared/auth/types";
import { requireUser } from "@/shared/auth/session";
import { routes } from "@/shared/config/routes";
import { listFixedTemplates } from "@/modules/settings/fixed-templates";
import { TemplatesHub } from "@/modules/settings/templates-hub";

export const metadata: Metadata = { title: "Cài đặt biểu mẫu" };

export default function Page() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Đang tải biểu mẫu...</p>}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const user = await requireUser();
  if (!hasCapability(user, "settings.manage")) forbidden();
  const fixed = await listFixedTemplates();
  return (
    <div className="space-y-4">
      <div>
        <Link href={routes.settings} className="text-sm font-medium text-primary">
          Cài đặt
        </Link>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">Cài đặt biểu mẫu</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted">
          Nạp / đổi file Excel tại đây. Báo giá và hợp đồng mở trang chi tiết; tạm ứng, bàn giao, quyết toán–thanh lý nạp
          ngay trên danh sách.
        </p>
      </div>
      <TemplatesHub fixed={fixed} />
    </div>
  );
}
