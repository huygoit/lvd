import type { User } from "@/shared/auth/types";
import { prisma } from "@/shared/db";
import { AppError } from "@/shared/errors";
import { assertAny, assertOwn } from "@/modules/system/access";
import {
  areaFromSizeMilli,
  formatAreaMilli,
  normalizeAccessories,
  priceItem,
  sumAccessories,
  type AccessoryInput,
} from "@/modules/quotations/calc";
import {
  hangMucAmount,
  parseItemUnit,
  parseQuantityMilli,
  parseSortOrder,
  parseUnitPrice,
} from "@/modules/projects/item-fields";
import { nangKhiChotQuyetToan } from "@/modules/projects/stage";

export type SettlementLineInput = {
  sortOrder?: unknown;
  kind?: unknown;
  symbol?: unknown;
  name?: unknown;
  spec?: unknown;
  unit?: unknown;
  widthMm?: unknown;
  heightMm?: unknown;
  pieceCount?: unknown;
  quantity?: unknown;
  unitPrice?: unknown;
  accessories?: unknown;
  note?: unknown;
  sourceItemId?: unknown;
};

type Row = {
  id: string;
  sortOrder: number;
  kind: string;
  symbol: string;
  name: string;
  spec: string;
  unit: string;
  widthMm: number | null;
  heightMm: number | null;
  quantity: number;
  quantityMilli: number;
  unitPrice: number;
  accessories: unknown;
  note: string;
  sourceItemId: string;
};

async function visibleProject(user: User, projectId: string) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      id: true,
      ownerId: true,
      vatPercent: true,
      settlementStatus: true,
      settlementPretax: true,
    },
  });
  if (!project) throw new AppError("Không tìm thấy công trình.", 404);
  assertOwn(user, "projects.view", "projects.view.assigned", project.ownerId);
  return project;
}

function soNguyenKhongAm(value: unknown, nhan: string) {
  if (value === null || value === undefined || String(value).trim() === "") return null;
  const so = Number(value);
  if (!Number.isInteger(so) || so < 0) throw new AppError(`${nhan} không hợp lệ.`, 400);
  return so;
}

function tinhKhoiLuong(input: {
  widthMm: number | null;
  heightMm: number | null;
  pieceCount: number;
  quantityRaw: unknown;
}) {
  const raw = String(input.quantityRaw ?? "").trim();
  if (raw) {
    try {
      return parseQuantityMilli(raw);
    } catch {
      // fall through
    }
  }
  if (input.widthMm && input.heightMm && input.pieceCount > 0) {
    return areaFromSizeMilli(input.widthMm, input.heightMm, input.pieceCount);
  }
  return 0;
}

function present(row: Row) {
  const accessories = normalizeAccessories(row.accessories);
  const kind = row.kind === "nhom" ? "nhom" : "item";
  let amount = 0;
  if (kind === "item") {
    try {
      const areaM2 = row.quantityMilli > 0 ? row.quantityMilli / 1000 : null;
      const priced = priceItem({
        name: row.name,
        quantity: row.quantity > 0 ? row.quantity : 1,
        mainUnitPrice: row.unitPrice,
        widthMm: areaM2 != null && areaM2 > 0 ? null : row.widthMm,
        heightMm: areaM2 != null && areaM2 > 0 ? null : row.heightMm,
        areaOverride: areaM2,
        accessories,
      });
      amount = priced.pretax;
    } catch {
      amount = hangMucAmount(row.unitPrice, row.quantityMilli) + sumAccessories(accessories);
    }
  }
  return {
    id: row.id,
    sortOrder: row.sortOrder,
    kind,
    symbol: row.symbol,
    name: row.name,
    spec: row.spec,
    unit: row.unit,
    widthMm: row.widthMm,
    heightMm: row.heightMm,
    quantity: row.quantity,
    quantityMilli: row.quantityMilli,
    areaText: formatAreaMilli(row.quantityMilli),
    unitPrice: row.unitPrice,
    accessories,
    amount,
    note: row.note,
    sourceItemId: row.sourceItemId,
  };
}

function readInput(input: SettlementLineInput) {
  const name = String(input.name ?? "").trim();
  if (!name) throw new AppError("Cần nhập nội dung dòng quyết toán.", 400);
  const kind = String(input.kind ?? "item").trim() === "nhom" ? "nhom" : "item";
  const widthMm = soNguyenKhongAm(input.widthMm, "Chiều rộng");
  const heightMm = soNguyenKhongAm(input.heightMm, "Chiều cao");
  const pieceCount = soNguyenKhongAm(input.pieceCount, "Số lượng") ?? 0;
  const quantityMilli =
    kind === "nhom"
      ? 0
      : tinhKhoiLuong({
          widthMm,
          heightMm,
          pieceCount,
          quantityRaw: input.quantity,
        });
  const accessories = kind === "nhom" ? ([] as AccessoryInput[]) : normalizeAccessories(input.accessories);
  const unitPrice = kind === "nhom" ? 0 : parseUnitPrice(input.unitPrice);
  return {
    sortOrder: parseSortOrder(input.sortOrder),
    kind,
    symbol: String(input.symbol ?? "").trim().slice(0, 120),
    name,
    spec: String(input.spec ?? "").trim(),
    unit: parseItemUnit(input.unit),
    widthMm,
    heightMm,
    quantity: pieceCount,
    quantityMilli,
    unitPrice,
    accessories,
    note: String(input.note ?? "").trim(),
    sourceItemId: String(input.sourceItemId ?? "").trim(),
  };
}

export async function listSettlement(user: User, projectId: string) {
  const project = await visibleProject(user, projectId);
  const rows = await prisma.projectSettlementLine.findMany({
    where: { projectId },
    orderBy: { sortOrder: "asc" },
  });
  const lines = rows.map((row) => present(row as Row));
  const tongTruocThue = lines.reduce((sum, row) => sum + row.amount, 0);
  const vat =
    project.vatPercent != null && project.vatPercent >= 0
      ? Math.round((tongTruocThue * project.vatPercent) / 100)
      : 0;
  const tongSauThue = project.vatPercent != null ? tongTruocThue + vat : tongTruocThue;
  return {
    vatPercent: project.vatPercent,
    lines,
    tongTruocThue,
    vat: project.vatPercent != null ? vat : null,
    tongSauThue: project.vatPercent != null ? tongSauThue : null,
    daChot: project.settlementStatus === "da_chot",
  };
}

/** Thay toàn bộ bảng quyết toán. */
export async function replaceSettlement(user: User, projectId: string, inputs: SettlementLineInput[]) {
  assertAny(user, ["projects.update", "projects.create"]);
  const project = await visibleProject(user, projectId);

  if (!Array.isArray(inputs)) throw new AppError("Cần gửi danh sách dòng quyết toán.", 400);
  if (inputs.length > 500) throw new AppError("Tối đa 500 dòng quyết toán.", 400);

  const parsed = inputs.map((row) => readInput(row));
  const orders = parsed.map((row) => row.sortOrder);
  if (new Set(orders).size !== orders.length) throw new AppError("Số thứ tự bị trùng.", 400);

  await prisma.$transaction(async (tx) => {
    await tx.projectSettlementLine.deleteMany({ where: { projectId: project.id } });
    if (parsed.length === 0) return;
    const now = new Date();
    await tx.projectSettlementLine.createMany({
      data: parsed.map((row) => ({
        projectId: project.id,
        sortOrder: row.sortOrder,
        kind: row.kind,
        symbol: row.symbol,
        name: row.name,
        spec: row.spec,
        unit: row.unit,
        widthMm: row.widthMm,
        heightMm: row.heightMm,
        quantity: row.quantity,
        quantityMilli: row.quantityMilli,
        unitPrice: row.unitPrice,
        accessories: row.accessories,
        note: row.note,
        sourceItemId: row.sourceItemId,
        updatedAt: now,
      })),
    });
  });

  return listSettlement(user, projectId);
}

function khoaHangMuc(symbol: string, name: string) {
  return `${symbol.trim().toLocaleLowerCase("vi")}\n${name.trim().toLocaleLowerCase("vi")}`;
}

/** Sao chép toàn bộ hạng mục → bảng quyết toán (ghi đè). Dùng lần đầu bảng trống. */
export async function copySettlementFromItems(user: User, projectId: string) {
  assertAny(user, ["projects.update", "projects.create"]);
  const project = await visibleProject(user, projectId);
  const items = await prisma.projectItem.findMany({
    where: { projectId: project.id },
    orderBy: { sortOrder: "asc" },
  });
  if (items.length === 0) throw new AppError("Công trình chưa có hạng mục để chép.", 400);

  const inputs: SettlementLineInput[] = items.map((row) => ({
    sortOrder: row.sortOrder,
    kind: row.kind,
    symbol: row.symbol,
    name: row.name,
    spec: row.spec,
    unit: row.unit,
    widthMm: row.widthMm,
    heightMm: row.heightMm,
    pieceCount: row.quantity,
    quantity: row.quantityMilli > 0 ? row.quantityMilli / 1000 : "",
    unitPrice: row.unitPrice,
    accessories: row.accessories,
    note: row.note,
    sourceItemId: row.id,
  }));

  return replaceSettlement(user, projectId, inputs);
}

/**
 * Đồng bộ hạng mục → quyết toán: chỉ thêm hạng mục chưa có.
 * Đã có (sourceItemId = projectItem.id, hoặc symbol+name) → giữ nguyên, không ghi đè.
 */
export async function syncSettlementFromItems(user: User, projectId: string) {
  assertAny(user, ["projects.update", "projects.create"]);
  const project = await visibleProject(user, projectId);
  const [items, hienCo] = await Promise.all([
    prisma.projectItem.findMany({
      where: { projectId: project.id },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.projectSettlementLine.findMany({
      where: { projectId: project.id },
      orderBy: { sortOrder: "asc" },
    }),
  ]);
  if (items.length === 0) throw new AppError("Công trình chưa có hạng mục để đồng bộ.", 400);

  // Bảng trống → chép full như lần đầu.
  if (hienCo.length === 0) return copySettlementFromItems(user, projectId);

  const idDaCo = new Set(hienCo.map((row) => row.sourceItemId).filter(Boolean));
  const khoaDaCo = new Set(hienCo.map((row) => khoaHangMuc(row.symbol, row.name)));

  const moi = items.filter((row) => {
    if (idDaCo.has(row.id)) return false;
    if (khoaDaCo.has(khoaHangMuc(row.symbol, row.name))) return false;
    return true;
  });

  if (moi.length === 0) return listSettlement(user, projectId);

  let sortOrder = hienCo.reduce((m, row) => Math.max(m, row.sortOrder), 0);
  const now = new Date();
  await prisma.projectSettlementLine.createMany({
    data: moi.map((row) => {
      sortOrder += 1;
      const quantityMilli = row.quantityMilli > 0 ? row.quantityMilli : 0;
      return {
        projectId: project.id,
        sortOrder,
        kind: row.kind === "nhom" ? "nhom" : "item",
        symbol: row.symbol,
        name: row.name,
        spec: row.spec,
        unit: row.unit,
        widthMm: row.widthMm,
        heightMm: row.heightMm,
        quantity: row.quantity,
        quantityMilli,
        unitPrice: row.unitPrice,
        accessories: row.accessories ?? [],
        note: row.note,
        sourceItemId: row.id,
        updatedAt: now,
      };
    }),
  });

  return listSettlement(user, projectId);
}

/** Chốt số quyết toán đã lưu. Sau bước này Tổng quan dùng giá trị quyết toán. */
export async function chotSettlement(user: User, projectId: string) {
  assertAny(user, ["projects.update", "projects.create"]);
  const project = await visibleProject(user, projectId);
  const bang = await listSettlement(user, projectId);
  if (bang.lines.length === 0 || bang.tongTruocThue <= 0) {
    throw new AppError("Cần lưu bảng quyết toán có giá trị trước khi chốt.", 400);
  }
  // Chốt số và trạng thái công trình cùng một lần ghi.
  await prisma.$transaction(async (tx) => {
    await tx.project.update({
      where: { id: project.id },
      data: {
        settlementStatus: "da_chot",
        settlementConfirmedAt: new Date(),
        settlementPretax: bang.tongTruocThue,
        settlementVat: bang.vat,
        settlementAfterTax: bang.tongSauThue ?? bang.tongTruocThue,
      },
    });
    await nangKhiChotQuyetToan(tx, project.id);
  });
  return listSettlement(user, projectId);
}
