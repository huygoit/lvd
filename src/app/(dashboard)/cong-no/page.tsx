import { Suspense } from "react";
import type { Metadata } from "next";
import { requireUser } from "@/shared/auth/session";
import { rethrowPage } from "@/shared/page";
import { CongNoBoard } from "@/modules/finance/cong-no-board";
import { listCongNo } from "@/modules/finance/cong-no";

export const metadata: Metadata = { title: "Công nợ" };

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Đang tải công nợ...</p>}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

function one(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  const query = await searchParams;
  const side = one(query.loai);
  const q = one(query.q);
  let data: Awaited<ReturnType<typeof listCongNo>>;
  try {
    data = await listCongNo(user, { side, q });
  } catch (error) {
    rethrowPage(error);
  }
  return (
    <CongNoBoard
      rows={data.rows}
      tongPhaiThu={data.tongPhaiThu}
      tongPhaiTra={data.tongPhaiTra}
      soPhaiThu={data.soPhaiThu}
      soPhaiTra={data.soPhaiTra}
    />
  );
}
