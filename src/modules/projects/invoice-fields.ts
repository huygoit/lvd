import { isYmd } from "@/shared/lib/dates";
import { AppError } from "@/shared/errors";

export const invoiceKindLabel = {
  dau_vao: "Đầu vào",
  dau_ra: "Đầu ra",
} as const;

export type InvoiceKind = keyof typeof invoiceKindLabel;

export const invoiceMatchLabel = {
  chua_doi_chieu: "Chưa đối chiếu",
  khop: "Khớp",
  lech: "Lệch",
} as const;

export type InvoiceMatchStatus = keyof typeof invoiceMatchLabel;

/** Chứng từ gốc gắn hóa đơn (Phase 2a). */
export const invoiceSourceKindLabel = {
  don_hang: "Đơn mua vật tư",
  gia_cong: "Hợp đồng gia công",
  van_chuyen: "Hợp đồng vận chuyển",
  hop_dong: "Hợp đồng khách",
} as const;

export type InvoiceSourceKind = keyof typeof invoiceSourceKindLabel;

export const invoiceSourceByInvoiceKind: Record<InvoiceKind, InvoiceSourceKind[]> = {
  dau_vao: ["don_hang", "gia_cong", "van_chuyen"],
  dau_ra: ["hop_dong"],
};

export function parseInvoiceSourceKind(value: unknown): InvoiceSourceKind | "" {
  const text = String(value ?? "").trim();
  if (!text) return "";
  if (!(text in invoiceSourceKindLabel)) throw new AppError("Loại nguồn hóa đơn không hợp lệ.", 400);
  return text as InvoiceSourceKind;
}

export function parseInvoiceKind(value: unknown): InvoiceKind {
  const text = String(value ?? "").trim();
  if (text !== "dau_vao" && text !== "dau_ra") throw new AppError("Chọn loại hóa đơn đầu vào hoặc đầu ra.", 400);
  return text;
}

export function parseInvoiceMatch(value: unknown): InvoiceMatchStatus {
  const text = String(value ?? "").trim() || "chua_doi_chieu";
  if (text !== "chua_doi_chieu" && text !== "khop" && text !== "lech") {
    throw new AppError("Trạng thái đối chiếu không hợp lệ.", 400);
  }
  return text;
}

export function parseInvoiceDate(value: unknown) {
  const text = String(value ?? "").trim();
  if (!isYmd(text)) throw new AppError("Ngày hóa đơn không hợp lệ.", 400);
  return text;
}

/** Số tiền ≥ 0 (VAT có thể 0). */
export function parseInvoiceMoney(value: unknown, label: string) {
  const raw = String(value ?? "").trim().replace(/[^\d]/g, "");
  if (!raw) throw new AppError(`Cần nhập ${label}.`, 400);
  if (!/^\d{1,15}$/.test(raw)) throw new AppError(`${label} không hợp lệ.`, 400);
  const amount = BigInt(raw);
  if (amount > BigInt(Number.MAX_SAFE_INTEGER)) throw new AppError(`${label} quá lớn.`, 400);
  return amount;
}
