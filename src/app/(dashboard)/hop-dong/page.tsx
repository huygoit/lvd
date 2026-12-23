import { Filter } from "lucide-react";
import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { hasAnyCapability, hasCapability } from "@/shared/auth/types";
import { requireUser } from "@/shared/auth/session";
import { buttonPrimary, inputClass, panelClass } from "@/shared/components/controls";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";
import { rethrowPage } from "@/shared/page";
import { cn } from "@/shared/lib/cn";
import { formatVnd } from "@/shared/lib/money";
import { nhanContractStatus } from "@/shared/catalog/contract-status";
import { contractWorkStatusLabel, type ContractWorkStatus } from "@/modules/contracts/labels";
import { ContractPaymentsButton } from "@/modules/contracts/contract-payments-sheet";
import { ContractTemplateButtons } from "@/modules/contracts/contract-template-buttons";
import { listContracts } from "@/modules/contracts/service";
import { listFabricationContracts } from "@/modules/fabrication/service";
import { listTransportContracts } from "@/modules/transport/service";

export const metadata: Metadata = { title: "Hợp đồng" };

type LoaiTab = "thi-cong" | "gia-cong" | "van-chuyen";

const tabs: { id: LoaiTab; label: string }[] = [
  { id: "thi-cong", label: "Hợp đồng thi công" },
  { id: "gia-cong", label: "Hợp đồng gia công" },
  { id: "van-chuyen", label: "Hợp đồng vận chuyển" },
];

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Đang tải hợp đồng...</p>}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

function one(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function mauTrangThai(status: ContractWorkStatus) {
  if (status === "cho_ky") return "bg-amber-50 text-amber-800";
  if (status === "da_ky") return "bg-sky-50 text-sky-800";
  if (status === "da_thanh_ly") return "bg-emerald-50 text-emerald-800";
  return "bg-slate-100 text-slate-700";
}

function chuanLoai(value: string): LoaiTab {
  if (value === "gia-cong" || value === "van-chuyen") return value;
  return "thi-cong";
}

function tabHref(loai: LoaiTab, q: string) {
  const params = new URLSearchParams();
  if (loai !== "thi-cong") params.set("loai", loai);
  if (q) params.set("q", q);
  const text = params.toString();
  return text ? `/hop-dong?${text}` : "/hop-dong";
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  const query = await searchParams;
  const q = one(query.q);
  const loai = chuanLoai(one(query.loai));
  const canEditPayment = hasAnyCapability(user, ["contracts.update", "contracts.create"]);
  const canCreate = hasCapability(user, "contracts.create");
  const canCreateFab = hasAnyCapability(user, ["fabrication.create", "projects.update", "projects.create"]);
  const canCreateTransport = hasAnyCapability(user, ["transport.create", "projects.update", "projects.create"]);

  let thiCong: Awaited<ReturnType<typeof listContracts>> = [];
  let giaCong: Awaited<ReturnType<typeof listFabricationContracts>> = [];
  let vanChuyen: Awaited<ReturnType<typeof listTransportContracts>> = [];
  try {
    if (loai === "thi-cong") thiCong = await listContracts(user, { q });
    else if (loai === "gia-cong") giaCong = await listFabricationContracts(user, { q });
    else vanChuyen = await listTransportContracts(user, { q });
  } catch (error) {
    rethrowPage(error);
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-1 overflow-x-auto border-b border-line">
        {tabs.map((tab) => (
          <Link
            key={tab.id}
            href={tabHref(tab.id, q)}
            className={cn(
              "shrink-0 border-b-2 px-3 py-2 text-sm font-semibold",
              loai === tab.id ? "border-primary text-primary" : "border-transparent text-muted hover:text-ink",
            )}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <form className="flex min-w-0 flex-1 flex-nowrap items-center gap-2" action="/hop-dong">
          {loai !== "thi-cong" ? <input type="hidden" name="loai" value={loai} /> : null}
          <input
            name="q"
            defaultValue={q}
            placeholder={
              loai === "thi-cong"
                ? "Số HĐ, tên, công trình, khách, báo giá"
                : loai === "gia-cong"
                  ? "Mã HĐ, tên, xưởng, công trình"
                  : "Mã HĐ, tên, nhà xe, công trình"
            }
            className={`${inputClass} max-w-sm min-w-0`}
          />
          <button type="submit" className={`${buttonPrimary} shrink-0`}>
            <Filter className="size-4" aria-hidden /> Lọc
          </button>
        </form>
        {loai === "thi-cong" && canCreate ? (
          <Link href="/hop-dong/moi" className={`${buttonPrimary} ml-auto shrink-0`}>
            Thêm hợp đồng thi công
          </Link>
        ) : null}
        {loai === "gia-cong" && canCreateFab ? (
          <Link href="/hop-dong/gia-cong/moi" className={`${buttonPrimary} ml-auto shrink-0`}>
            Thêm hợp đồng gia công
          </Link>
        ) : null}
        {loai === "van-chuyen" && canCreateTransport ? (
          <Link href="/hop-dong/van-chuyen/moi" className={`${buttonPrimary} ml-auto shrink-0`}>
            Thêm hợp đồng vận chuyển
          </Link>
        ) : null}
      </div>

      <div className={panelClass}>
        {loai === "thi-cong" ? (
          thiCong.length === 0 ? (
            <p className="p-4 text-sm text-muted">Chưa có hợp đồng thi công.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-soft hover:bg-soft">
                  <TableHead>Tên hợp đồng</TableHead>
                  <TableHead>Công trình</TableHead>
                  <TableHead>Khách hàng</TableHead>
                  <TableHead className="min-w-[9.5rem]">Thanh toán</TableHead>
                  <TableHead className="min-w-[8rem] whitespace-nowrap">Báo giá</TableHead>
                  <TableHead className="whitespace-nowrap">Ngày ký</TableHead>
                  <TableHead className="whitespace-nowrap">Trạng thái</TableHead>
                  <TableHead className="min-w-[8.5rem] whitespace-nowrap">Biểu mẫu</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {thiCong.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="whitespace-normal">
                      <Link href={`/hop-dong/${row.id}`} className="block text-left">
                        <span className="block font-medium text-ink">{row.name}</span>
                        <span className="text-xs text-primary">{row.code}</span>
                      </Link>
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      <Link
                        href={`/cong-trinh?mo=xem&ho-so=${encodeURIComponent(row.project.id)}`}
                        className="font-medium text-primary"
                      >
                        {row.project.code} · {row.project.name}
                      </Link>
                    </TableCell>
                    <TableCell>{row.customer.name}</TableCell>
                    <TableCell>
                      <ContractPaymentsButton
                        contractId={row.id}
                        code={row.code}
                        name={row.name}
                        canEdit={canEditPayment}
                      />
                    </TableCell>
                    <TableCell className="min-w-[8rem] whitespace-nowrap">
                      {row.quotation ? (
                        <Link
                          href={`/bao-gia?mo=sua&id=${row.quotation.id}&v=${row.quotation.versionId}`}
                          className="text-primary"
                        >
                          {row.quotation.code}
                        </Link>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{row.signedOn || "—"}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-semibold", mauTrangThai(row.status))}>
                        {contractWorkStatusLabel[row.status] ?? row.status}
                      </span>
                    </TableCell>
                    <TableCell>
                      <ContractTemplateButtons
                        contractId={row.id}
                        customerFileName={row.customerTemplate?.fileName}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )
        ) : null}

        {loai === "gia-cong" ? (
          giaCong.length === 0 ? (
            <p className="p-4 text-sm text-muted">Chưa có hợp đồng gia công.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-soft hover:bg-soft">
                  <TableHead>Tên hợp đồng</TableHead>
                  <TableHead>Công trình</TableHead>
                  <TableHead>Xưởng gia công</TableHead>
                  <TableHead className="text-right">Giá trị</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead>Ngày ký</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {giaCong.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="whitespace-normal">
                      <span className="block font-medium text-ink">{row.name}</span>
                      <span className="text-xs text-primary">{row.code}</span>
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      <Link
                        href={`/cong-trinh?mo=xem&ho-so=${encodeURIComponent(row.project.id)}`}
                        className="font-medium text-primary"
                      >
                        {row.project.code} · {row.project.name}
                      </Link>
                    </TableCell>
                    <TableCell>{row.partnerName}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatVnd(row.tongHopDong)}</TableCell>
                    <TableCell>{nhanContractStatus(row.status)}</TableCell>
                    <TableCell>{row.signedOn || "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )
        ) : null}

        {loai === "van-chuyen" ? (
          vanChuyen.length === 0 ? (
            <p className="p-4 text-sm text-muted">Chưa có hợp đồng vận chuyển.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-soft hover:bg-soft">
                  <TableHead>Tên hợp đồng</TableHead>
                  <TableHead>Công trình</TableHead>
                  <TableHead>Đơn vị vận tải</TableHead>
                  <TableHead className="text-right">Giá trị</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead>Ngày ký</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {vanChuyen.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="whitespace-normal">
                      <span className="block font-medium text-ink">{row.name}</span>
                      <span className="text-xs text-primary">{row.code}</span>
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      <Link
                        href={`/cong-trinh?mo=xem&ho-so=${encodeURIComponent(row.project.id)}`}
                        className="font-medium text-primary"
                      >
                        {row.project.code} · {row.project.name}
                      </Link>
                    </TableCell>
                    <TableCell>{row.partnerName}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatVnd(row.tongHopDong)}</TableCell>
                    <TableCell>{nhanContractStatus(row.status)}</TableCell>
                    <TableCell>{row.signedOn || "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )
        ) : null}
      </div>
    </div>
  );
}
