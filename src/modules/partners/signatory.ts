import { AppError } from "@/shared/errors";

/** Tên ô người đại diện đối tác dùng khi ký hợp đồng. */
export const partnerSignatoryNameField = "representativeName";
export const partnerSignatoryTitleField = "representativeTitle";

export const partnerSignatoryNameLabel = "Người đại diện";
export const partnerSignatoryTitleLabel = "Chức vụ";

/** Chức vụ mặc định trên mẫu hợp đồng khi chưa nhập. */
export const partnerSignatoryDefaultTitle = "Giám đốc";

/**
 * Danh sách chức vụ người đại diện đối tác ký hợp đồng.
 * Sửa tại đây khi cần thêm hoặc đổi tên chức vụ.
 */
export const partnerSignatoryTitles = [
  "Giám đốc",
  "Phó giám đốc",
  "Tổng giám đốc",
  "Chủ tịch hội đồng quản trị",
  "Chủ tịch hội đồng thành viên",
] as const;

export type PartnerSignatoryTitle = (typeof partnerSignatoryTitles)[number];

export function parsePartnerSignatoryTitle(value: string, previous = "") {
  const name = value.trim().replace(/\s+/g, " ");
  if (!name) return "";
  const found = partnerSignatoryTitles.find((item) => item.toLocaleLowerCase("vi") === name.toLocaleLowerCase("vi"));
  if (found) return found;
  if (previous && previous.toLocaleLowerCase("vi") === name.toLocaleLowerCase("vi")) return previous;
  throw new AppError("Chức vụ không có trong danh sách ký hợp đồng.", 400);
}
