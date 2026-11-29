import { randomUUID } from "node:crypto";
import { access, copyFile, mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import type { User } from "@/shared/auth/types";
import { prisma } from "@/shared/db";
import { AppError } from "@/shared/errors";
import { writeAudit } from "@/modules/system/audit";
import { assertAny } from "@/modules/system/access";
import {
  chuanKieuNhap,
  doBienVaoWorkbook,
  ghepBienMau,
  scanContractTemplate,
  type ContractTemplateVar,
} from "@/modules/contracts/template-scan";

const storageRoot = path.join(process.cwd(), "storage");
const seedFile = path.join(process.cwd(), "templates", "hop-dong", "mau-hop-dong-thi-cong-co-bien.xlsx");
const seedStored = "bieu-mau/hop-dong/mau-hop-dong-thi-cong.xlsx";

export type ContractTemplateRow = {
  id: string;
  name: string;
  fileName: string;
  storedName: string;
  sheetName: string;
  kind: string;
  active: boolean;
  note: string;
  vars: ContractTemplateVar[];
  createdAt: string;
  updatedAt: string;
  size: number | null;
};

function parseVars(raw: unknown): ContractTemplateVar[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const row = item as Record<string, unknown>;
      const key = String(row.key ?? "").trim();
      if (!key) return null;
      return {
        key,
        label: String(row.label ?? key).trim() || key,
        cell: String(row.cell ?? ""),
        input: chuanKieuNhap(row.input),
        computed: Boolean(row.computed) || undefined,
      };
    })
    .filter((item): item is ContractTemplateVar => Boolean(item));
}

function toRow(
  row: {
    id: string;
    name: string;
    fileName: string;
    storedName: string;
    sheetName: string;
    kind: string;
    active: boolean;
    note: string;
    varsJson: unknown;
    createdAt: Date;
    updatedAt: Date;
  },
  size: number | null,
): ContractTemplateRow {
  return {
    id: row.id,
    name: row.name,
    fileName: row.fileName,
    storedName: row.storedName,
    sheetName: row.sheetName,
    kind: row.kind,
    active: row.active,
    note: row.note,
    vars: parseVars(row.varsJson),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    size,
  };
}

async function fileSize(storedName: string) {
  try {
    const { stat } = await import("node:fs/promises");
    return (await stat(path.join(storageRoot, storedName))).size;
  } catch {
    return null;
  }
}

async function readStored(storedName: string) {
  return readFile(path.join(storageRoot, storedName));
}

/** Nạp mẫu mặc định từ templates/hop-dong nếu chưa có bản ghi. */
export async function ensureDefaultContractTemplate() {
  const count = await prisma.contractTemplate.count();
  if (count > 0) return;
  await access(seedFile).catch(() => {
    throw new AppError("Thiếu file mẫu templates/hop-dong/mau-hop-dong-thi-cong-co-bien.xlsx.", 500);
  });
  const bytes = await readFile(seedFile);
  const scanned = scanContractTemplate(bytes);
  const dest = path.join(storageRoot, seedStored);
  await mkdir(path.dirname(dest), { recursive: true });
  await copyFile(seedFile, dest);
  await prisma.contractTemplate.create({
    data: {
      id: "mau-hd-thi-cong-mac-dinh",
      name: "Hợp đồng kinh tế — thi công (Excel LVD)",
      fileName: "mau-hop-dong-thi-cong-co-bien.xlsx",
      storedName: seedStored,
      sheetName: scanned.sheetName,
      kind: "thi_cong",
      active: true,
      note: "Mẫu có {{bien}}. Đổi file mẫu → form HĐ tự thêm field biến mới.",
      varsJson: scanned.vars,
    },
  });
}

export async function listContractTemplates() {
  await ensureDefaultContractTemplate();
  const rows = await prisma.contractTemplate.findMany({
    orderBy: [{ active: "desc" }, { updatedAt: "desc" }],
  });
  const out: ContractTemplateRow[] = [];
  for (const row of rows) out.push(toRow(row, await fileSize(row.storedName)));
  return out;
}

export async function getActiveContractTemplate(kind = "thi_cong") {
  await ensureDefaultContractTemplate();
  const row =
    (await prisma.contractTemplate.findFirst({
      where: { active: true, kind },
      orderBy: { updatedAt: "desc" },
    })) ||
    (await prisma.contractTemplate.findFirst({
      where: { active: true },
      orderBy: { updatedAt: "desc" },
    })) ||
    (await prisma.contractTemplate.findFirst({ orderBy: { updatedAt: "desc" } }));
  if (!row) return null;
  return toRow(row, await fileSize(row.storedName));
}

/** Bundle cho màn cài đặt + editor. */
export async function getContractTemplateBundle() {
  const templates = await listContractTemplates();
  const active = templates.find((item) => item.active) ?? templates[0] ?? null;
  let lines: Awaited<ReturnType<typeof scanContractTemplate>>["lines"] = [];
  if (active) {
    try {
      const bytes = await readStored(active.storedName);
      lines = scanContractTemplate(bytes).lines;
    } catch {
      lines = [];
    }
  }
  return { templates, active, lines };
}

export async function uploadContractTemplate(user: User, file: File, name?: string, kind = "thi_cong") {
  assertAny(user, ["settings.manage"]);
  if (!file.name.toLowerCase().endsWith(".xlsx")) throw new AppError("Chỉ nhận file .xlsx.", 400);
  const bytes = Buffer.from(await file.arrayBuffer());
  const scanned = scanContractTemplate(bytes);
  const id = randomUUID();
  const storedName = `bieu-mau/hop-dong/${id}.xlsx`;
  await mkdir(path.join(storageRoot, "bieu-mau/hop-dong"), { recursive: true });
  await writeFile(path.join(storageRoot, storedName), bytes);
  await prisma.contractTemplate.updateMany({ where: { kind, active: true }, data: { active: false } });
  await prisma.contractTemplate.create({
    data: {
      id,
      name: (name ?? file.name.replace(/\.xlsx$/i, "")).trim() || "Mẫu hợp đồng",
      fileName: file.name,
      storedName,
      sheetName: scanned.sheetName,
      kind,
      active: true,
      note: `Đã quét ${scanned.vars.length} biến từ Excel.`,
      varsJson: scanned.vars,
    },
  });
  await writeAudit(prisma, user.id, "tao", "bieu_mau_hop_dong", id, `Nạp mẫu HĐ ${file.name}`);
  return getContractTemplateBundle();
}

export async function setActiveContractTemplate(user: User, id: string) {
  assertAny(user, ["settings.manage"]);
  const row = await prisma.contractTemplate.findUnique({ where: { id } });
  if (!row) throw new AppError("Không tìm thấy mẫu hợp đồng.", 404);
  await prisma.contractTemplate.updateMany({ where: { kind: row.kind, active: true }, data: { active: false } });
  await prisma.contractTemplate.update({ where: { id }, data: { active: true } });
  await writeAudit(prisma, user.id, "sua", "bieu_mau_hop_dong", id, `Chọn mẫu đang dùng: ${row.name}`);
  return getContractTemplateBundle();
}

/** Quét lại biến từ file đã lưu (giữ kiểu nhập / mô tả đã chỉnh trên web). */
export async function rescanContractTemplate(user: User, id: string) {
  assertAny(user, ["settings.manage"]);
  const row = await prisma.contractTemplate.findUnique({ where: { id } });
  if (!row) throw new AppError("Không tìm thấy mẫu hợp đồng.", 404);
  const bytes = await readStored(row.storedName);
  const scanned = scanContractTemplate(bytes);
  const vars = ghepBienMau(scanned.vars, parseVars(row.varsJson));
  await prisma.contractTemplate.update({
    where: { id },
    data: {
      sheetName: scanned.sheetName,
      varsJson: vars,
      note: `Đã quét lại ${vars.length} biến (giữ kiểu nhập đã chỉnh).`,
    },
  });
  return getContractTemplateBundle();
}

/** Lưu danh sách biến đã chỉnh (kiểu nhập, mô tả) trên màn Cài đặt. */
export async function updateContractTemplateVars(user: User, id: string, varsRaw: unknown) {
  assertAny(user, ["settings.manage"]);
  const row = await prisma.contractTemplate.findUnique({ where: { id } });
  if (!row) throw new AppError("Không tìm thấy mẫu hợp đồng.", 404);
  const hienTai = parseVars(row.varsJson);
  const theoKey = new Map(hienTai.map((item) => [item.key, item]));
  if (!Array.isArray(varsRaw)) throw new AppError("Danh sách biến không hợp lệ.", 400);

  const vars: ContractTemplateVar[] = hienTai.map((goc) => {
    const patch = varsRaw.find(
      (item) => item && typeof item === "object" && String((item as { key?: unknown }).key ?? "") === goc.key,
    ) as { label?: unknown; input?: unknown } | undefined;
    if (!patch) return goc;
    return {
      ...goc,
      label: String(patch.label ?? goc.label).trim() || goc.label,
      input: goc.computed ? goc.input : chuanKieuNhap(patch.input ?? goc.input),
    };
  });

  // Cho phép cập nhật đúng các key đã có; bỏ key lạ.
  for (const item of vars) theoKey.set(item.key, item);

  await prisma.contractTemplate.update({
    where: { id },
    data: {
      varsJson: [...theoKey.values()],
      note: `Đã cập nhật ${vars.length} biến mẫu.`,
    },
  });
  await writeAudit(prisma, user.id, "sua", "bieu_mau_hop_dong", id, `Sửa kiểu nhập biến mẫu ${row.name}`);
  return getContractTemplateBundle();
}

export async function downloadContractTemplate(user: User, id: string) {
  assertAny(user, ["settings.manage", "contracts.view", "contracts.view.assigned"]);
  const row = await prisma.contractTemplate.findUnique({ where: { id } });
  if (!row) throw new AppError("Không tìm thấy mẫu hợp đồng.", 404);
  const bytes = await readStored(row.storedName);
  return { bytes, fileName: row.fileName };
}

/** Đổi file Excel của mẫu đã có — giữ id, gộp kiểu nhập biến cũ. */
export async function replaceContractTemplateFile(user: User, id: string, file: File) {
  assertAny(user, ["settings.manage"]);
  if (!file.name.toLowerCase().endsWith(".xlsx")) throw new AppError("Chỉ nhận file .xlsx.", 400);
  const row = await prisma.contractTemplate.findUnique({ where: { id } });
  if (!row) throw new AppError("Không tìm thấy mẫu hợp đồng.", 404);

  const bytes = Buffer.from(await file.arrayBuffer());
  const scanned = scanContractTemplate(bytes);
  const vars = ghepBienMau(scanned.vars, parseVars(row.varsJson));
  await mkdir(path.dirname(path.join(storageRoot, row.storedName)), { recursive: true });
  await writeFile(path.join(storageRoot, row.storedName), bytes);
  await prisma.contractTemplate.update({
    where: { id },
    data: {
      fileName: file.name,
      sheetName: scanned.sheetName,
      varsJson: vars,
      note: `Đã đổi file ${file.name} · ${vars.length} biến (giữ kiểu nhập cũ nếu còn).`,
    },
  });
  await writeAudit(prisma, user.id, "sua", "bieu_mau_hop_dong", id, `Đổi file mẫu HĐ → ${file.name}`);
  return getContractTemplateBundle();
}

/** Xóa mẫu; nếu đang dùng thì chuyển active sang mẫu khác (cùng kind). */
export async function deleteContractTemplate(user: User, id: string) {
  assertAny(user, ["settings.manage"]);
  const row = await prisma.contractTemplate.findUnique({ where: { id } });
  if (!row) throw new AppError("Không tìm thấy mẫu hợp đồng.", 404);

  const dangDung = row.active;
  const kind = row.kind;
  await prisma.contractTemplate.delete({ where: { id } });
  await unlink(path.join(storageRoot, row.storedName)).catch(() => undefined);

  if (dangDung) {
    const ke = await prisma.contractTemplate.findFirst({
      where: { kind },
      orderBy: { updatedAt: "desc" },
    });
    if (ke) {
      await prisma.contractTemplate.update({ where: { id: ke.id }, data: { active: true } });
    }
  }

  await writeAudit(prisma, user.id, "xoa", "bieu_mau_hop_dong", id, `Xóa mẫu HĐ ${row.name}`);
  return getContractTemplateBundle();
}

/** Xuất HĐ: đổ biến vào file mẫu đang active (giữ format Excel biểu mẫu). */
export async function fillActiveContractExcel(values: Record<string, string>, kind = "thi_cong") {
  const active = await getActiveContractTemplate(kind);
  if (!active) throw new AppError("Chưa có mẫu hợp đồng Excel đang dùng.", 400);
  const bytes = await readStored(active.storedName);
  const out = await doBienVaoWorkbook(bytes, values);
  const safe = (values.so_hd || values.ten_ben_a || "hop-dong").replace(/[^\w.-]+/g, "_").slice(0, 80);
  return { bytes: out, fileName: `${safe || "hop-dong"}.xlsx`, template: active };
}

/** Dòng preview từ mẫu active (đã thay biến). */
export async function previewContractLines(values: Record<string, string>, kind = "thi_cong") {
  const bundle = await getContractTemplateBundle();
  const active = bundle.templates.find((t) => t.active && t.kind === kind) ?? bundle.active;
  if (!active) return { lines: [] as import("@/modules/contracts/template-scan").TemplateLine[], vars: [] as ContractTemplateVar[] };
  const { thayBienTrongChuoi } = await import("@/modules/contracts/template-scan");
  const lines = bundle.lines
    .map((line) => ({
      left: thayBienTrongChuoi(line.left, values),
      right: line.right != null ? thayBienTrongChuoi(line.right, values) : undefined,
    }))
    .filter((line, i, arr) => {
      const coNoi = Boolean(line.left.trim() || line.right?.trim());
      if (coNoi) return true;
      const next = arr[i + 1];
      return i < arr.length - 1 && Boolean(next?.left.trim() || next?.right?.trim());
    });
  return { lines, vars: active.vars, template: active };
}
