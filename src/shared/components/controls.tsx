import type { FormEvent } from "react";
import { buttonVariants } from "@/shared/components/ui/button";
import { cn, focusRing } from "@/shared/lib/cn";

export const inputClass = cn(
  "h-9 w-full rounded-md border border-input bg-white px-3 text-sm text-ink shadow-xs outline-none",
  "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
);

export const selectClass = inputClass;

export const buttonPrimary = buttonVariants();

export const buttonGhost = buttonVariants({ variant: "outline" });

// Khung danh sách — đồng bộ với thẻ đơn đặt hàng (rounded-2xl + border-line).
export const panelClass = "overflow-hidden rounded-2xl border border-line bg-white";

/**
 * Ô editable trong bảng: cùng padding với tiêu đề cột (px-2).
 * Không dùng inputClass — inputClass có px-3 làm lệch header/value.
 * Ô td/th: p-0; căn bằng class trên input/th, không nhồi padding ô ngoài.
 */
export const tableCellInputClass =
  "box-border h-9 w-full rounded-md border border-transparent bg-transparent px-2 py-0 text-sm text-ink outline-none hover:border-line focus:border-primary focus:bg-white";

export const tableCellInputRightClass = cn(tableCellInputClass, "text-right tabular-nums");

/** Select trong bảng: bỏ style native để chữ dóng header (cùng px-2). */
export const tableCellSelectClass = cn(
  tableCellInputClass,
  "appearance-none bg-[url('data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%2378716c%22 stroke-width=%222%22%3E%3Cpath d=%22m6 9 6 6 6-6%22/%3E%3C/svg%3E')] bg-[length:12px] bg-[right_0.5rem_center] bg-no-repeat pr-7",
);

export const tableHeadClass = "h-10 px-2 text-left align-middle text-sm font-medium text-muted";

export const tableHeadRightClass = cn(tableHeadClass, "text-right tabular-nums");

/** Ô td chứa input editable — bỏ padding, để input tự px-2. */
export const tableCellPadClass = "p-0 align-middle";

export function Field({
  label,
  children,
  hint,
  required = false,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
  required?: boolean;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-ink">
        {label}
        {required ? <span className="text-danger"> *</span> : null}
      </span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

/** Props cho input type=email — đổi bubble validate trình duyệt sang tiếng Việt. */
export function emailValidationProps(label = "Email") {
  return {
    type: "email" as const,
    onInvalid: (event: FormEvent<HTMLInputElement>) => {
      const input = event.currentTarget;
      if (input.validity.valueMissing) input.setCustomValidity(`Nhập ${label.toLowerCase()}.`);
      else if (input.validity.typeMismatch) input.setCustomValidity(`${label} không đúng định dạng.`);
      else input.setCustomValidity("");
    },
    onInput: (event: FormEvent<HTMLInputElement>) => {
      event.currentTarget.setCustomValidity("");
    },
  };
}

export { focusRing };
