import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import type { User } from "@/shared/auth/types";
import { prisma } from "@/shared/db";
import { AppError } from "@/shared/errors";
import { assertAny } from "@/modules/system/access";
import { writeAudit } from "@/modules/system/audit";

const storageRoot = path.join(process.cwd(), "storage");

export const fixedTemplateKinds = [
  "tam-ung",
  "ban-giao-vat-tu",
  "quyet-toan-thanh-ly",
  "de-nghi-quyet-toan",
  "chi-tiet-quyet-toan",
] as const;
export type FixedTemplateKind = (typeof fixedTemplateKinds)[number];

type Meta = {
  kind: FixedTemplateKind;
  ten: string;
  nhom: string;
  moTa: string;
  seed: string;
  /** Đường tương đối trong storage/ khi đã nạp đè. */
  stored: string;
  download: string;
};

const catalog: Record<FixedTemplateKind, Meta> = {
  "tam-ung": {
    kind: "tam-ung",
    ten: "Đề nghị tạm ứng / thanh toán",
    nhom: "Tài chính",
    moTa: "Mẫu Excel đề nghị tạm ứng / thanh toán từ đợt thu HĐ.",
    seed: path.join(process.cwd(), "templates", "hop-dong", "mau-de-nghi-tam-ung.xlsx"),
    stored: "bieu-mau/co-dinh/tam-ung.xlsx",
    download: "mau-de-nghi-tam-ung.xlsx",
  },
  "ban-giao-vat-tu": {
    kind: "ban-giao-vat-tu",
    ten: "Biên bản bàn giao / Hàng hóa vận chuyển",
    nhom: "Hàng hóa vận chuyển",
    moTa: "Biên bản bàn giao vật tư / hàng hóa vận chuyển — xuất PDF từ đợt giao.",
    seed: path.join(process.cwd(), "templates", "giao-hang", "mau-ban-giao-vat-tu.xlsx"),
    stored: "bieu-mau/co-dinh/ban-giao-vat-tu.xlsx",
    download: "mau-ban-giao-vat-tu.xlsx",
  },
  "quyet-toan-thanh-ly": {
    kind: "quyet-toan-thanh-ly",
    ten: "Biên bản quyết toán & thanh lý hợp đồng",
    nhom: "Tài chính",
    moTa: "Biên bản quyết toán giá trị và thanh lý hợp đồng với khách — biến {{…}} đổ từ HĐ / đợt thu.",
    seed: path.join(process.cwd(), "templates", "hop-dong", "mau-quyet-toan-thanh-ly.xlsx"),
    stored: "bieu-mau/co-dinh/quyet-toan-thanh-ly.xlsx",
    download: "mau-quyet-toan-thanh-ly.xlsx",
  },
  "de-nghi-quyet-toan": {
    kind: "de-nghi-quyet-toan",
    ten: "Đề nghị quyết toán",
    nhom: "Tài chính",
    moTa: "Mẫu Excel đề nghị quyết toán giá trị HĐ — biến {{…}} đổ từ HĐ / đợt thu quyết toán.",
    seed: path.join(process.cwd(), "templates", "hop-dong", "mau-de-nghi-quyet-toan.xlsx"),
    stored: "bieu-mau/co-dinh/de-nghi-quyet-toan.xlsx",
    download: "mau-de-nghi-quyet-toan.xlsx",
  },
  "chi-tiet-quyet-toan": {
    kind: "chi-tiet-quyet-toan",
    ten: "Chi tiết giá trị quyết toán",
    nhom: "Tài chính",
    moTa: "Bảng chi tiết QT in cho khách — bảng hàng từ tab Bảng quyết toán (hoặc hạng mục nếu QT trống).",
    seed: path.join(process.cwd(), "templates", "hop-dong", "mau-chi-tiet-quyet-toan.xlsx"),
    stored: "bieu-mau/co-dinh/chi-tiet-quyet-toan.xlsx",
    download: "mau-chi-tiet-quyet-toan.xlsx",
  },
};

export function laFixedTemplateKind(value: string): value is FixedTemplateKind {
  return value in catalog;
}

export function metaFixedTemplate(kind: FixedTemplateKind) {
  return catalog[kind];
}

async function coFile(p: string) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

/** Bytes mẫu đang dùng: ưu tiên bản nạp trên storage, không có thì lấy seed. */
export async function docFixedTemplateBytes(kind: FixedTemplateKind) {
  const meta = catalog[kind];
  const override = path.join(storageRoot, meta.stored);
  if (await coFile(override)) {
    return { bytes: await readFile(override), source: "uploaded" as const, fileName: meta.download };
  }
  try {
    return { bytes: await readFile(meta.seed), source: "seed" as const, fileName: meta.download };
  } catch {
    throw new AppError(`Thiếu file mẫu ${meta.download}.`, 500);
  }
}

export async function trangThaiFixedTemplate(kind: FixedTemplateKind) {
  const meta = catalog[kind];
  const override = path.join(storageRoot, meta.stored);
  if (await coFile(override)) {
    const info = await stat(override);
    return {
      kind,
      ten: meta.ten,
      nhom: meta.nhom,
      moTa: meta.moTa,
      source: "uploaded" as const,
      trangThai: "Đã nạp file tùy chỉnh",
      updatedAt: info.mtime.toISOString(),
      size: info.size,
    };
  }
  const coSeed = await coFile(meta.seed);
  return {
    kind,
    ten: meta.ten,
    nhom: meta.nhom,
    moTa: meta.moTa,
    source: coSeed ? ("seed" as const) : ("missing" as const),
    trangThai: coSeed ? "Đang dùng mẫu mặc định hệ thống" : "Thiếu file mẫu",
    updatedAt: "",
    size: 0,
  };
}

export async function listFixedTemplates() {
  return Promise.all(fixedTemplateKinds.map((kind) => trangThaiFixedTemplate(kind)));
}

/** Nạp / thay file mẫu cố định (.xlsx). */
export async function uploadFixedTemplate(user: User, kind: FixedTemplateKind, file: File) {
  assertAny(user, ["settings.manage"]);
  if (!file.name.toLowerCase().endsWith(".xlsx")) throw new AppError("Chỉ nhận file .xlsx.", 400);
  const meta = catalog[kind];
  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.length < 64) throw new AppError("File mẫu quá nhỏ hoặc trống.", 400);
  const dest = path.join(storageRoot, meta.stored);
  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, bytes);
  await writeAudit(prisma, user.id, "sua", "bieu_mau_co_dinh", kind, `Nạp mẫu ${meta.ten}: ${file.name}`);
  return trangThaiFixedTemplate(kind);
}
