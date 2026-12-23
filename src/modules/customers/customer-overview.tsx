"use client";

import { useState } from "react";
import { Building2, FileText, Pencil, Trash2 } from "lucide-react";
import { ActionBadge } from "@/shared/components/action-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";
import { cn } from "@/shared/lib/cn";
import { ArchiveButton } from "@/modules/customers/contact-panel";
import { customerTypeLabel, internalLabel, projectStageLabel } from "@/modules/customers/labels";
import { formatVnd } from "@/shared/lib/money";

const tabs = ["Thông tin chung", "Công trình", "Báo giá"] as const;

type Tab = (typeof tabs)[number];

export function CustomerOverview({
  customer,
  canUpdate,
  canDelete,
  canQuote,
  canProject,
  onEdit,
  onDelete,
  onQuote,
  onProject,
  onChanged,
}: {
  customer: {
    id: string;
    name: string;
    code: string;
    type: string;
    status: string;
    address: string;
    phone: string;
    fax: string;
    email: string;
    altPhone: string;
    taxCode: string;
    invoiceAddress: string;
    representativeName: string;
    representativeTitle: string;
    executorName: string;
    executorTitle: string;
    invoiceEmail: string;
    note: string;
    bankAccounts: { id: string; bankName: string; accountNumber: string; isPrimary: boolean }[];
    projects: { id: string; code: string; name: string; stage: string }[];
    quotations: { id: string; code: string; status: string; total: number }[];
  };
  canUpdate: boolean;
  canDelete: boolean;
  canQuote: boolean;
  canProject: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onQuote: () => void;
  onProject: () => void;
  onChanged?: () => void;
}) {
  const [tab, setTab] = useState<Tab>("Thông tin chung");
  const typeLabel = customerTypeLabel[customer.type as keyof typeof customerTypeLabel] ?? customer.type;

  return (
    <div className="space-y-4">
      <div className="flex gap-1 overflow-x-auto border-b border-line">
        {tabs.map((item) => (
          <button
            key={item}
            type="button"
            className={cn(
              "shrink-0 border-b-2 px-3 py-2 text-sm font-medium",
              tab === item ? "border-primary text-primary" : "border-transparent text-muted hover:text-ink",
            )}
            onClick={() => setTab(item)}
          >
            {item}
          </button>
        ))}
      </div>
      {tab === "Thông tin chung" ? (
        <div className="space-y-4 rounded-xl bg-soft p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-2xl font-semibold text-ink">{customer.name}</h2>
                <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-primary">{typeLabel}</span>
              </div>
              <p className="mt-1 text-sm text-muted">{customer.code}</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {canQuote && customer.status === "dang_dung" ? (
                <ActionBadge tone="primary" onClick={onQuote}>
                  <FileText className="size-3.5" aria-hidden /> Lập báo giá
                </ActionBadge>
              ) : null}
              {canProject && customer.status === "dang_dung" ? (
                <ActionBadge tone="primary" onClick={onProject}>
                  <Building2 className="size-3.5" aria-hidden /> Tạo công trình
                </ActionBadge>
              ) : null}
              {canUpdate ? (
                <ActionBadge onClick={onEdit}>
                  <Pencil className="size-3.5" aria-hidden /> Sửa
                </ActionBadge>
              ) : null}
              {canDelete ? (
                <ActionBadge tone="danger" onClick={onDelete}>
                  <Trash2 className="size-3.5" aria-hidden /> Xóa
                </ActionBadge>
              ) : null}
              {customer.status === "dang_dung" && canDelete ? <ArchiveButton id={customer.id} onDone={onChanged} /> : null}
            </div>
          </div>
          <section className="rounded-xl border border-line bg-white p-4">
            <BangThongTin
              rows={[
                { label: "Địa chỉ liên lạc", value: customer.address, wide: true },
                { label: "Email liên lạc", value: customer.email },
                { label: "Số điện thoại liên lạc", value: customer.altPhone },
              ]}
            />
          </section>
          <section className="rounded-xl border border-line bg-white p-4">
            <h3 className="text-sm font-semibold text-ink">Thông tin ký kết hợp đồng và xuất hóa đơn</h3>
            <div className="mt-3">
              <BangThongTin
                rows={[
                  { label: "Mã số thuế", value: customer.taxCode },
                  { label: "Địa chỉ đăng ký kinh doanh", value: customer.invoiceAddress },
                  { label: "Số điện thoại", value: customer.phone },
                  { label: "Số fax", value: customer.fax },
                  { label: "Người đại diện", value: customer.representativeName },
                  { label: "Chức vụ", value: customer.representativeTitle },
                  { label: "Người thực hiện hợp đồng", value: customer.executorName },
                  { label: "Chức vụ ", value: customer.executorTitle },
                ]}
              />
            </div>
            {customer.bankAccounts.length > 0 ? (
              <div className="mt-4 border-t border-line pt-3">
                <h4 className="text-sm font-semibold text-ink">Tài khoản ngân hàng</h4>
                <ul className="mt-2 space-y-1 text-sm text-ink">
                  {customer.bankAccounts.map((item) => (
                    <li key={item.id}>
                      {item.accountNumber} · {item.bankName}
                      {item.isPrimary ? " · Chính" : ""}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className="mt-4 border-t border-line pt-3">
              <BangThongTin
                rows={[
                  { label: "Email nhận hóa đơn", value: customer.invoiceEmail },
                  { label: "Ghi chú", value: customer.note },
                ]}
              />
            </div>
          </section>
          <div className="grid gap-3 sm:grid-cols-2">
            <article className="rounded-xl border border-line bg-white px-4 py-3">
              <p className="text-sm text-muted">Tổng công trình</p>
              <p className="mt-1 text-[28px] font-semibold leading-none text-ink">{customer.projects.length}</p>
            </article>
            <article className="rounded-xl border border-line bg-white px-4 py-3">
              <p className="text-sm text-muted">Tổng báo giá</p>
              <p className="mt-1 text-[28px] font-semibold leading-none text-ink">{customer.quotations.length}</p>
            </article>
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            <BangCongTrinh projects={customer.projects} />
            <BangBaoGia quotations={customer.quotations} />
          </div>
        </div>
      ) : tab === "Công trình" ? (
        <BangCongTrinh projects={customer.projects} />
      ) : (
        <BangBaoGia quotations={customer.quotations} />
      )}
    </div>
  );
}

function BangThongTin({ rows }: { rows: { label: string; value: string; wide?: boolean }[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {rows.map((row, index) => (
        <div key={`${row.label}-${index}`} className={row.wide ? "sm:col-span-2" : undefined}>
          <dt className="text-xs text-muted">{row.label.trim()}</dt>
          <dd className="mt-0.5 text-sm text-ink">{row.value.trim() || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

function BangCongTrinh({ projects }: { projects: { id: string; code: string; name: string; stage: string }[] }) {
  return (
    <section className="overflow-hidden rounded-xl border border-line bg-white">
      <h3 className="border-b border-line px-4 py-3 text-sm font-semibold text-ink">Công trình</h3>
      <Table>
        <TableHeader>
          <TableRow className="bg-soft hover:bg-soft">
            <TableHead>Mã</TableHead>
            <TableHead>Tên</TableHead>
            <TableHead>Trạng thái</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {projects.length === 0 ? (
            <TableRow>
              <TableCell colSpan={3} className="py-8 text-center text-sm text-muted">Chưa có công trình.</TableCell>
            </TableRow>
          ) : projects.map((item) => (
            <TableRow key={item.id}>
              <TableCell>{item.code}</TableCell>
              <TableCell>
                <a className="font-medium text-primary" href={`/cong-trinh?mo=xem&ho-so=${item.id}`}>{item.name}</a>
              </TableCell>
              <TableCell>{projectStageLabel[item.stage as keyof typeof projectStageLabel] ?? item.stage}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}

function BangBaoGia({ quotations }: { quotations: { id: string; code: string; status: string; total: number }[] }) {
  return (
    <section className="overflow-hidden rounded-xl border border-line bg-white">
      <h3 className="border-b border-line px-4 py-3 text-sm font-semibold text-ink">Báo giá</h3>
      <Table>
        <TableHeader>
          <TableRow className="bg-soft hover:bg-soft">
            <TableHead>Mã</TableHead>
            <TableHead>Trạng thái nội bộ</TableHead>
            <TableHead className="text-right">Giá trị sau thuế</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {quotations.length === 0 ? (
            <TableRow>
              <TableCell colSpan={3} className="py-8 text-center text-sm text-muted">Chưa có báo giá.</TableCell>
            </TableRow>
          ) : quotations.map((item) => (
            <TableRow key={item.id}>
              <TableCell>
                <a className="font-medium text-primary" href={`/bao-gia?mo=sua&id=${item.id}`}>{item.code}</a>
              </TableCell>
              <TableCell>{internalLabel[item.status as keyof typeof internalLabel] ?? item.status}</TableCell>
              <TableCell className="text-right tabular-nums">{formatVnd(item.total)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}
