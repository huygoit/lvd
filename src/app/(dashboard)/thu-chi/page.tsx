import { Suspense } from "react";
import type { Metadata } from "next";
import { requireUser } from "@/shared/auth/session";
import { rethrowPage } from "@/shared/page";
import { ThuChiBoard } from "@/modules/finance/thu-chi-board";
import { listThuChi } from "@/modules/finance/thu-chi";

export const metadata: Metadata = { title: "Thu chi" };

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Đang tải thu chi...</p>}>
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
  let data: Awaited<ReturnType<typeof listThuChi>>;
  try {
    data = await listThuChi(user, { side, q });
  } catch (error) {
    rethrowPage(error);
  }
  return (
    <ThuChiBoard
      rows={data.rows}
      tongThu={data.tongThu}
      tongChi={data.tongChi}
      chenLech={data.chenLech}
      soThu={data.soThu}
      soChi={data.soChi}
    />
  );
}
