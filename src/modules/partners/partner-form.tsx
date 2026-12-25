"use client";

import { ChevronDown, Save, X } from "lucide-react";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { callApi, formDataOf } from "@/shared/client/api";
import { Field, inputClass } from "@/shared/components/controls";
import { cn } from "@/shared/lib/cn";
import { Button } from "@/shared/components/ui/button";
import { partnerRoleHint, partnerRoleLabel, partnerRoles, type PartnerRole } from "@/modules/partners/roles";
import {
  partnerSignatoryNameField,
  partnerSignatoryNameLabel,
  partnerSignatoryTitleField,
  partnerSignatoryTitleLabel,
  partnerSignatoryTitles,
} from "@/modules/partners/signatory";
import { JobTitleField } from "@/modules/settings/job-title-field";
import { Badge } from "@/shared/components/ui/badge";

export type PartnerDraft = {
  code: string;
  name: string;
  shortName: string;
  taxCode: string;
  phone: string;
  email: string;
  website: string;
  bankName: string;
  accountNumber: string;
  address: string;
  representativeName: string;
  representativeTitle: string;
  note: string;
  roles: PartnerRole[];
  contactName?: string;
  contactPhone?: string;
  revision?: number;
};

type Warning = { kind: "doi_tac" | "khach_hang"; id: string; code: string; name: string };

/** Chỉ giữ chữ số khi gõ điện thoại hoặc số tài khoản. */
function chiNhapSo(event: FormEvent<HTMLInputElement>, max: number) {
  const input = event.currentTarget;
  input.value = input.value.replace(/\D/g, "").slice(0, max);
}

/** Kiểm tra form đối tác và trả thông báo tiếng Việt. */
function loiDoiTac(form: FormData, roles: string[]) {
  if (roles.length === 0) return "Chọn ít nhất một vai trò.";
  if (!String(form.get("name") ?? "").trim()) return "Nhập tên pháp nhân.";
  if (!String(form.get("representativeName") ?? "").trim()) return "Nhập người đại diện.";
  const taxCode = String(form.get("taxCode") ?? "").replace(/\D/g, "");
  if (taxCode && !/^\d{10}(\d{3})?$/.test(taxCode)) return "Mã số thuế cần 10 hoặc 13 chữ số.";
  const phone = String(form.get("phone") ?? "").replace(/\D/g, "");
  if (phone && phone.length !== 10) return "Điện thoại cần đúng 10 chữ số.";
  const email = String(form.get("email") ?? "").trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Email không đúng định dạng.";
  const bankName = String(form.get("bankName") ?? "").trim();
  const accountNumber = String(form.get("accountNumber") ?? "").replace(/\D/g, "");
  if ((bankName || accountNumber) && !bankName) return "Cần nhập tên ngân hàng.";
  if ((bankName || accountNumber) && !/^\d{6,20}$/.test(accountNumber)) return "Số tài khoản cần từ 6 đến 20 chữ số.";
  const contactName = String(form.get("contactName") ?? "").trim();
  const contactPhone = String(form.get("contactPhone") ?? "").replace(/\D/g, "");
  if (!contactName) return "Nhập người liên lạc.";
  if (!contactPhone) return "Nhập số điện thoại người liên lạc.";
  if (contactPhone.length !== 10) return "Số điện thoại người liên lạc cần đúng 10 chữ số.";
  return "";
}

/** Dropdown chọn nhiều vai trò đối tác, hiện badge các mục đã chọn. */
function RoleMultiSelect({ initial }: { initial: PartnerRole[] }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [roles, setRoles] = useState<PartnerRole[]>(initial);

  useEffect(() => {
    function close(event: MouseEvent) {
      if (!boxRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  function toggle(role: PartnerRole) {
    setRoles((current) => (current.includes(role) ? current.filter((item) => item !== role) : [...current, role]));
  }

  return (
    <div ref={boxRef} className="relative">
      {roles.map((role) => (
        <input key={role} type="hidden" name="roles" value={role} />
      ))}
      <button
        type="button"
        className={cn(inputClass, "flex h-auto min-h-9 items-center justify-between gap-2 py-1.5 text-left")}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((value) => !value)}
      >
        {roles.length > 0 ? (
          <span className="flex min-w-0 flex-1 flex-wrap gap-1">
            {roles.map((role) => (
              <Badge key={role} variant="secondary">
                {partnerRoleLabel[role]}
              </Badge>
            ))}
          </span>
        ) : (
          <span className="text-muted">Chọn vai trò đối tác</span>
        )}
        <ChevronDown className="size-4 shrink-0 text-muted" aria-hidden />
      </button>
      {open ? (
        <div className="absolute z-20 mt-1 w-full rounded-md border border-line bg-white p-1 shadow-[var(--shadow-card)]" role="listbox" aria-multiselectable>
          {partnerRoles.map((role) => {
            const checked = roles.includes(role);
            return (
              <label key={role} className="flex cursor-pointer gap-2 rounded-md px-2 py-2 hover:bg-soft">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggle(role)}
                  className="mt-0.5 size-4 accent-primary"
                />
                <span>
                  <span className="block text-sm font-medium text-ink">{partnerRoleLabel[role]}</span>
                  <span className="block text-xs text-muted">{partnerRoleHint[role]}</span>
                </span>
              </label>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

export function PartnerForm({
  mode,
  initial,
  partnerId,
  inSheet = false,
  onSaved,
  onClose,
  onOpenPartner,
}: {
  mode: "create" | "edit";
  initial: PartnerDraft;
  partnerId?: string;
  inSheet?: boolean;
  onSaved?: () => void;
  onClose?: () => void;
  onOpenPartner?: (id: string) => void;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState("");
  const [busy, setBusy] = useState(false);
  const [warnings, setWarnings] = useState<Warning[]>([]);
  const [savedId, setSavedId] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savedId) return;
    const form = formDataOf(event);
    setBusy(true);
    setError("");
    setConflict("");
    const roles = form.getAll("roles").map(String);
    const loi = loiDoiTac(form, roles);
    if (loi) {
      setError(loi);
      setBusy(false);
      return;
    }
    const body = {
      // Mã đối tác sinh ngầm trên máy chủ; khi sửa giữ mã cũ.
      code: mode === "create" ? "" : initial.code,
      name: String(form.get("name") ?? ""),
      // Ẩn tên gọi ngắn trên form; khi sửa vẫn giữ giá trị cũ để không xóa dữ liệu.
      shortName: mode === "create" ? "" : initial.shortName,
      taxCode: String(form.get("taxCode") ?? ""),
      phone: String(form.get("phone") ?? ""),
      email: String(form.get("email") ?? ""),
      website: String(form.get("website") ?? ""),
      bankName: String(form.get("bankName") ?? ""),
      accountNumber: String(form.get("accountNumber") ?? ""),
      address: String(form.get("address") ?? ""),
      representativeName: String(form.get(partnerSignatoryNameField) ?? ""),
      representativeTitle: String(form.get(partnerSignatoryTitleField) ?? ""),
      note: String(form.get("note") ?? ""),
      revision: form.get("revision") ? Number(form.get("revision")) : undefined,
      roles,
      contactName: String(form.get("contactName") ?? ""),
      contactPhone: String(form.get("contactPhone") ?? ""),
    };
    try {
      const result = await callApi<{ partner: { id: string }; warnings: Warning[] }>(
        mode === "create" ? "/api/doi-tac" : `/api/doi-tac/${partnerId}`,
        {
          method: mode === "create" ? "POST" : "PATCH",
          body: JSON.stringify(body),
        },
      );
      if (result.warnings.length > 0) {
        setWarnings(result.warnings);
        setSavedId(result.partner.id);
        router.refresh();
        setBusy(false);
        return;
      }
      if (onSaved) onSaved();
      else router.push("/doi-tac");
    } catch (caught) {
      const details = (caught as { details?: { partnerId?: string } }).details;
      setConflict(details?.partnerId ?? "");
      setError(caught instanceof Error ? caught.message : "Không lưu được.");
      setBusy(false);
    }
  }

  return (
    <form noValidate onSubmit={onSubmit} className={inSheet ? "flex min-h-0 flex-1 flex-col" : "space-y-5 rounded-[18px] border border-line bg-white p-4 shadow-[var(--shadow-card)] sm:p-5"}>
      <div className={inSheet ? "min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4" : "space-y-5"}>
      <input type="hidden" name="revision" value={initial.revision ?? ""} />
      <Field label="Vai trò đối tác" required>
        <RoleMultiSelect initial={initial.roles} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tên pháp nhân" required>
          <input name="name" defaultValue={initial.name} className={inputClass} required placeholder="Công ty TNHH ..." />
        </Field>
        <Field label="Mã số thuế">
          <input
            name="taxCode"
            defaultValue={initial.taxCode.replace(/\D/g, "").slice(0, 13)}
            className={inputClass}
            inputMode="numeric"
            maxLength={13}
            placeholder="10 hoặc 13 số"
            onInput={(event) => chiNhapSo(event, 13)}
          />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Địa chỉ">
            <input name="address" defaultValue={initial.address} className={inputClass} />
          </Field>
        </div>
        <Field label="Điện thoại">
          <input
            name="phone"
            defaultValue={initial.phone.replace(/\D/g, "")}
            className={inputClass}
            inputMode="numeric"
            maxLength={10}
            placeholder="10 chữ số"
            onInput={(event) => chiNhapSo(event, 10)}
          />
        </Field>
        <Field label="Email">
          <input name="email" type="email" defaultValue={initial.email} className={inputClass} />
        </Field>
        <Field label="Tên ngân hàng">
          <input name="bankName" defaultValue={initial.bankName} className={inputClass} placeholder="Vietcombank" />
        </Field>
        <Field label="Số tài khoản">
          <input
            name="accountNumber"
            defaultValue={initial.accountNumber.replace(/\D/g, "")}
            className={inputClass}
            inputMode="numeric"
            maxLength={20}
            placeholder="Chỉ nhập số"
            onInput={(event) => chiNhapSo(event, 20)}
          />
        </Field>
        <Field label={partnerSignatoryNameLabel} required>
          <input name={partnerSignatoryNameField} defaultValue={initial.representativeName} className={inputClass} required />
        </Field>
        <JobTitleField
          name={partnerSignatoryTitleField}
          label={partnerSignatoryTitleLabel}
          titles={[...partnerSignatoryTitles]}
          value={initial.representativeTitle}
        />
        <Field label="Người liên lạc" required>
          <input name="contactName" defaultValue={initial.contactName ?? ""} className={inputClass} required placeholder="Nguyễn Văn A" />
        </Field>
        <Field label="Số điện thoại người liên lạc" required>
          <input
            name="contactPhone"
            defaultValue={(initial.contactPhone ?? "").replace(/\D/g, "")}
            className={inputClass}
            inputMode="numeric"
            maxLength={10}
            required
            placeholder="10 chữ số"
            onInput={(event) => chiNhapSo(event, 10)}
          />
        </Field>
      </div>
      {/* Website và ghi chú nằm trong panel thu gọn, vẫn gửi kèm form khi đóng. */}
      <details className="rounded-xl border border-line bg-soft/40 p-3">
        <summary className="cursor-pointer text-sm font-semibold text-ink">Thông tin mạng xã hội</summary>
        <div className="mt-3 grid gap-4">
          <Field label="Website nhà cung cấp">
            <input name="website" defaultValue={initial.website} className={inputClass} placeholder="https://" />
          </Field>
          <Field label="Ghi chú">
            <textarea name="note" defaultValue={initial.note} rows={2} className={cn(inputClass, "h-16 resize-none py-2")} />
          </Field>
        </div>
      </details>
      {warnings.length > 0 ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-ink">
          <p className="font-medium">Đã lưu. Có hồ sơ trùng tên, số điện thoại hoặc mã số thuế.</p>
          <ul className="mt-2 space-y-1">
            {warnings.map((item) => (
              <li key={`${item.kind}-${item.id}`}>
                {item.kind === "doi_tac" && onOpenPartner ? (
                  <button type="button" className="font-semibold text-primary" onClick={() => onOpenPartner(item.id)}>
                    {item.kind === "khach_hang" ? `${item.code} · ${item.name}` : item.name}
                  </button>
                ) : (
                  <Link className="font-semibold text-primary" href={item.kind === "khach_hang" ? `/khach-hang/${item.id}` : `/doi-tac/${item.id}`}>
                    {item.kind === "khach_hang" ? `${item.code} · ${item.name}` : item.name}
                  </Link>
                )}
                <span className="text-muted">{item.kind === "khach_hang" ? " · đang là khách hàng, hai hồ sơ vẫn tách riêng" : " · đối tác khác"}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {error ? (
        <p className="text-sm text-danger" role="alert">
          {error}
          {conflict ? (
            <>
              {" "}
              {onOpenPartner ? (
                <button type="button" className="font-semibold underline" onClick={() => onOpenPartner(conflict)}>Mở hồ sơ đã có</button>
              ) : (
                <Link className="font-semibold underline" href={`/doi-tac/${conflict}`}>Mở hồ sơ đã có</Link>
              )}
            </>
          ) : null}
        </p>
      ) : null}
      </div>
      <div className="sticky bottom-0 z-10 flex shrink-0 justify-end gap-2 border-t border-line bg-white px-5 py-3">
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => (onClose ? onClose() : router.push("/doi-tac"))}
        >
          <X className="size-4" aria-hidden /> Đóng
        </Button>
        <Button type="submit" disabled={busy || Boolean(savedId)}>
          <Save className="size-4" aria-hidden /> {busy ? "Đang lưu" : "Lưu"}
        </Button>
      </div>
    </form>
  );
}
