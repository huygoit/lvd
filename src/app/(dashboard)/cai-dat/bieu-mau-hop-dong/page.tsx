import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { forbidden } from "next/navigation";
import { hasCapability } from "@/shared/auth/types";
import { requireUser } from "@/shared/auth/session";
import { routes } from "@/shared/config/routes";
import { getContractTemplateBundle } from "@/modules/contracts/contract-templates";
import { ContractTemplateScreen } from "@/modules/settings/contract-template-screen";

export const metadata: Metadata = { title: "Mẫu hợp đồng Excel" };

export default function Page() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Đang tải mẫu hợp đồng...</p>}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const user = await requireUser();
  if (!hasCapability(user, "settings.manage")) forbidden();
  const bundle = await getContractTemplateBundle();
  return (
    <div className="space-y-4">
      <div>
        <Link href={routes.templatesSettings} className="text-sm font-semibold text-primary">
          ← Cài đặt biểu mẫu
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-ink">Mẫu hợp đồng (Excel)</h1>
        <p className="mt-1 text-sm text-muted">
          Nạp Excel có <code className="text-ink">{"{{bien}}"}</code> — không cần sheet danh mục. Quét biến vào DB, rồi
          chỉnh kiểu nhập trên bảng: <strong>Số</strong> / <strong>Chuỗi</strong> / <strong>Đoạn văn</strong>.
        </p>
      </div>
      <ContractTemplateScreen initial={bundle} />
    </div>
  );
}
