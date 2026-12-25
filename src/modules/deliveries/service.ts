// Giao từ đơn đã lưu: trừ tồn nhà cung cấp, chuyển sang đang giao, xác nhận rồi mới vào nơi nhận.
// Giao từ kho: trừ kho ngay, chuyển sang đang giao, xác nhận rồi mới vào nơi nhận.
import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Prisma } from "@prisma/client";
import type { User } from "@/shared/auth/types";
import { hasAnyCapability, hasCapability } from "@/shared/auth/types";
import { isGlassMaterial } from "@/shared/catalog/materials";
import { nhanContractStatus } from "@/shared/catalog/contract-status";
import { formatStockQty } from "@/shared/catalog/stock";
import { prisma } from "@/shared/db";
import { AppError } from "@/shared/errors";
import { writeAudit } from "@/modules/system/audit";
import { assertAny, assertOwn } from "@/modules/system/access";
import { nextCode } from "@/modules/system/codes";
import { todayYmd } from "@/shared/lib/dates";
import { teamRoleLabel, type TeamRole } from "@/modules/projects/team";
import { nccRef } from "@/modules/stock/order-hold";

const photoRoot = path.join(process.cwd(), "storage", "giao-hang");

// HĐ gia công còn được giao vật tư ra xưởng.
const hopDongGiaoXuong = ["da_ky", "co_hieu_luc", "dang_thuc_hien"] as const;

type ProjectCard = { id: string; code: string; name: string; ownerId: string };

type DraftLine = {
  materialId: string;
  documentQty: number;
  receivedQty: number;
  note: string;
  lengthMm: number | null;
  barCount: number;
  sortOrder: number;
  orderLineId?: string;
};

function assertSee(user: User, ownerId: string) {
  if (hasCapability(user, "settings.manage") || hasCapability(user, "projects.view")) return;
  if (ownerId === user.id) return;
  if (hasCapability(user, "receive.site") && hasCapability(user, "projects.view.assigned") && ownerId === user.id) return;
  throw new AppError("Bạn không có quyền xem phiếu giao này.", 403);
}

async function assertConfirmSlip(user: User, slip: { toKind: string; toRef: string; receiverUserId?: string; project: { ownerId: string } | null }) {
  if (hasCapability(user, "settings.manage")) return;
  if (slip.receiverUserId && slip.receiverUserId === user.id) return;
  if (slip.toKind === "kho" || slip.toKind === "ncc") {
    if (!hasCapability(user, "receive.warehouse")) throw new AppError(slip.toKind === "ncc" ? "Bạn không có quyền xác nhận trả hàng nhà cung cấp." : "Bạn không có quyền nhận hàng tại kho.", 403);
    return;
  }
  if (slip.toKind === "xuong") {
    const contact = await prisma.workshopContact.findUnique({ where: { id: slip.toRef }, select: { userId: true } });
    if (contact?.userId !== user.id || !hasCapability(user, "receive.workshop")) throw new AppError("Bạn không có quyền nhận hàng tại xưởng này.", 403);
    return;
  }
  const ownerId = slip.project?.ownerId ?? "";
  const thay = hasCapability(user, "projects.view") || ownerId === user.id;
  if (!hasCapability(user, "receive.site") || !thay) throw new AppError("Bạn không có quyền nhận hàng tại công trình này.", 403);
}

async function whereDeliveries(user: User, noi: "cong_trinh" | "kho" | "xuong"): Promise<Prisma.StockSlipWhereInput> {
  if (noi === "kho") {
    // Phiếu trả nhà cung cấp xác nhận tại kho, cùng lối nhận hàng kho.
    if (hasCapability(user, "receive.warehouse") || hasCapability(user, "settings.manage")) return { kind: "giao_hang", toKind: { in: ["kho", "ncc"] } };
    return { kind: "giao_hang", toKind: { in: ["kho", "ncc"] }, receiverUserId: user.id };
  }
  if (noi === "xuong") {
    if (hasCapability(user, "settings.manage")) return { kind: "giao_hang", toKind: "xuong" };
    const mine = hasCapability(user, "receive.workshop")
      ? await prisma.workshopContact.findMany({ where: { userId: user.id }, select: { id: true } })
      : [];
    return {
      kind: "giao_hang",
      toKind: "xuong",
      OR: [{ toRef: { in: mine.map((row) => row.id) } }, { receiverUserId: user.id }],
    };
  }
  if (hasCapability(user, "projects.view") || hasCapability(user, "settings.manage")) return { kind: "giao_hang", toKind: { in: ["cong_trinh", ""] } };
  return {
    kind: "giao_hang",
    toKind: { in: ["cong_trinh", ""] },
    OR: [{ project: { ownerId: user.id } }, { receiverUserId: user.id }],
  };
}

function positiveMilli(value: unknown) {
  const raw = String(value ?? "").trim().replace(",", ".");
  const amount = Number(raw);
  if (!raw || !Number.isFinite(amount) || amount <= 0) throw new AppError("Số lượng phải lớn hơn 0.", 400);
  const qty = Math.round(amount * 1000);
  if (qty <= 0 || qty > 1_000_000_000) throw new AppError("Số lượng không hợp lệ.", 400);
  return qty;
}

function receivedMilli(value: unknown) {
  const raw = String(value ?? "").trim().replace(",", ".");
  if (!raw) return 0;
  const amount = Number(raw);
  if (!Number.isFinite(amount) || amount < 0) throw new AppError("Số lượng thực nhận không hợp lệ.", 400);
  const qty = Math.round(amount * 1000);
  if (qty > 1_000_000_000) throw new AppError("Số lượng thực nhận không hợp lệ.", 400);
  return qty;
}

async function onHand(tx: Prisma.TransactionClient, materialId: string, placeKind: string, placeRef: string) {
  const rows = await tx.stockMove.groupBy({
    by: ["direction"],
    where: { materialId, placeKind, placeRef },
    _sum: { qty: true },
  });
  const inbound = rows.find((row) => row.direction === "vao")?._sum.qty ?? 0;
  const outbound = rows.find((row) => row.direction === "ra")?._sum.qty ?? 0;
  return inbound - outbound;
}

async function accounts(tx: Prisma.TransactionClient) {
  return tx.loginAccount.findMany({
    where: { active: true, staff: { active: true } },
    select: {
      id: true,
      staff: { select: { roleLinks: { select: { role: { select: { active: true, capabilities: true } } } } } },
    },
  });
}

function capsOf(row: Awaited<ReturnType<typeof accounts>>[number]) {
  return row.staff.roleLinks.filter((link) => link.role.active).flatMap((link) => link.role.capabilities);
}

function coNhan(caps: string[], quyen: string) {
  return caps.includes(quyen) || (quyen === "receive.site" && caps.includes("orders.confirm"));
}

function hienGio(date: Date) {
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

export function gioDuKien(value: unknown) {
  const raw = String(value ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw)) throw new AppError("Cần ngày và giờ hàng tới.", 400);
  const [ngay, gio] = raw.split("T");
  const [year, month, day] = ngay.split("-").map(Number);
  const [hour, minute] = gio.split(":").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, hour - 7, minute));
  if (Number.isNaN(date.getTime())) throw new AppError("Ngày giờ hàng tới không hợp lệ.", 400);
  return date;
}

async function notify(tx: Prisma.TransactionClient, userIds: string[], notice: { title: string; body: string; href: string; kind: string }) {
  const ids = [...new Set(userIds)];
  if (!ids.length) return;
  await tx.notice.createMany({ data: ids.map((userId) => ({ userId, ...notice })) });
}

function sourceLabel(fromKind: string, orderCode: string) {
  if (fromKind === "kho") return "Từ kho";
  if (orderCode) return `Từ đơn · ${orderCode}`;
  return "Giao thẳng từ nhà cung cấp";
}

const slipInclude = {
  project: { select: { id: true, code: true, name: true, ownerId: true } },
  partner: { select: { id: true, name: true } },
  order: { select: { code: true } },
  fabricationContract: { select: { id: true, code: true, name: true, status: true, partner: { select: { name: true } } } },
  lines: {
    orderBy: { sortOrder: "asc" as const },
    include: { material: { select: { code: true, name: true, stockUnit: true } } },
  },
  photos: { orderBy: { createdAt: "asc" as const }, select: { id: true } },
};

function presentSlip(slip: Prisma.StockSlipGetPayload<{ include: typeof slipInclude }>) {
  return {
    id: slip.id,
    code: slip.code,
    status: slip.status,
    projectCode: slip.project?.code ?? "",
    projectName: slip.project?.name || slip.partner?.name || "",
    sourceLabel: sourceLabel(slip.fromKind, slip.order?.code ?? ""),
    toKind: slip.toKind || "cong_trinh",
    toRef: slip.toRef,
    fabricationContractId: slip.fabricationContractId ?? "",
    fabricationContractCode: slip.fabricationContract?.code ?? "",
    fabricationContractName: slip.fabricationContract?.name ?? "",
    fabricationContractStatus: slip.fabricationContract ? nhanContractStatus(slip.fabricationContract.status) : "",
    workshopName: slip.fabricationContract?.partner.name ?? "",
    expectedAt: slip.expectedAt?.toISOString() ?? "",
    createdAt: slip.createdAt.toISOString(),
    lines: slip.lines.map((line) => ({
      id: line.id,
      code: line.material.code,
      name: line.material.name,
      unit: line.note || line.material.stockUnit,
      lengthMm: line.lengthMm ?? 0,
      documentQty: line.documentQty,
      receivedQty: line.receivedQty,
      receiveReason: line.receiveReason,
    })),
    photos: slip.photos.map((photo) => ({ id: photo.id, url: `/api/hien-truong/giao/${slip.id}/anh/${photo.id}` })),
  };
}

async function createDelivery(
  user: User,
  input: {
    project: ProjectCard | null;
    orderId: string | null;
    partnerId: string | null;
    fromKind: string;
    fromRef?: string;
    lines: DraftLine[];
    moveFromKho: boolean;
    moveFromNcc?: boolean;
    toKind?: string;
    toRef?: string;
    expectedAt?: Date | null;
    workshopUserId?: string | null;
    fabricationContractId?: string | null;
    carrierId?: string | null;
    freightAmount?: bigint | null;
    /** Nhân viên giao — dùng khi giao hàng hóa khác. */
    shipperId?: string;
    /** Người giao trên đơn: đại diện hoặc người liên lạc nhà cung cấp. */
    shipperName?: string;
    shipperPhone?: string;
    shipperTitle?: string;
    /** Người nhận đã chọn trên form — ký biên bản bên nhận. */
    receiverName?: string;
    receiverPhone?: string;
    receiverTitle?: string;
    /** Tài khoản người nhận — nhận thông báo xác nhận hàng. */
    receiverUserId?: string;
    /** Nội dung tự do — dùng khi giao hàng hóa khác (không gắn đơn). */
    note?: string;
  },
) {
  const slip = await prisma.$transaction(async (tx) => {
    if (input.moveFromKho) {
      for (const line of input.lines) {
        const have = await onHand(tx, line.materialId, "kho", "");
        if (have < line.documentQty) {
          const material = await tx.material.findUnique({ where: { id: line.materialId }, select: { code: true } });
          throw new AppError(`Không đủ ${material?.code ?? "vật tư"} trong kho. Đang có ${formatStockQty(have)}.`, 400);
        }
      }
    }
    if (input.moveFromNcc) {
      const ref = input.fromRef ?? "";
      for (const line of input.lines) {
        const have = await onHand(tx, line.materialId, "ncc", ref);
        if (have < line.documentQty) {
          const material = await tx.material.findUnique({ where: { id: line.materialId }, select: { code: true } });
          throw new AppError(`Không đủ ${material?.code ?? "vật tư"} tại nhà cung cấp. Đang có ${formatStockQty(have)}.`, 400);
        }
      }
    }
    const code = await nextCode(tx, "GH", new Date());
    const created = await tx.stockSlip.create({
      data: {
        code,
        kind: "giao_hang",
        status: "cho_nhan",
        projectId: input.project?.id ?? null,
        partnerId: input.partnerId,
        orderId: input.orderId,
        fabricationContractId: input.fabricationContractId || null,
        fromKind: input.fromKind,
        fromRef: input.fromRef ?? "",
        toKind: input.toKind || "cong_trinh",
        toRef: input.toRef ?? input.project?.id ?? "",
        expectedAt: input.expectedAt ?? null,
        carrierId: input.carrierId ?? null,
        freightAmount: input.freightAmount ?? null,
        shipperId: input.shipperId ?? "",
        shipperName: input.shipperName ?? "",
        shipperPhone: input.shipperPhone ?? "",
        shipperTitle: input.shipperTitle ?? "",
        receiverName: input.receiverName ?? "",
        receiverPhone: input.receiverPhone ?? "",
        receiverTitle: input.receiverTitle ?? "",
        receiverUserId: input.receiverUserId ?? "",
        note: input.note ?? "",
        lines: { create: input.lines.map((line) => ({ ...line, orderLineId: line.orderLineId ?? "" })) },
      },
      include: { lines: true },
    });
    if (input.moveFromKho || input.moveFromNcc) {
      const moves: Prisma.StockMoveCreateManyInput[] = [];
      const fromKind = input.moveFromNcc ? "ncc" : "kho";
      const fromRef = input.moveFromNcc ? (input.fromRef ?? "") : "";
      for (const line of created.lines) {
        moves.push({ slipId: created.id, lineId: line.id, materialId: line.materialId, placeKind: fromKind, placeRef: fromRef, direction: "ra", qty: line.documentQty });
        moves.push({ slipId: created.id, lineId: line.id, materialId: line.materialId, placeKind: "dang_giao", placeRef: input.project?.id || input.toRef || "", direction: "vao", qty: line.documentQty });
      }
      if (moves.length) await tx.stockMove.createMany({ data: moves });
    }
    const noi = input.toKind || "cong_trinh";
    const gio = input.expectedAt ? `\nDự kiến ${hienGio(input.expectedAt)}` : "";
    // Thông báo gửi đúng người nhận đã chọn, không gửi người phụ trách công trình.
    const nguoiNhanTaiKhoan = input.receiverUserId || "";
    let recipients = nguoiNhanTaiKhoan
      ? [nguoiNhanTaiKhoan]
      : noi === "xuong" && input.workshopUserId
        ? [input.workshopUserId]
        : [];
    // Trả nhà cung cấp: người nhận thường không có tài khoản, báo người kho xác nhận.
    if (!recipients.length && noi === "ncc") {
      const people = await accounts(tx);
      recipients = people.filter((row) => coNhan(capsOf(row), "receive.warehouse") || capsOf(row).includes("settings.manage")).map((row) => row.id);
    }
    const thongBao = noi === "kho"
      ? { title: "Vật tư đang được giao về kho", href: `/kho/nhan?phieu=${created.id}` }
      : noi === "xuong"
        ? { title: "Vật tư đang được giao đến xưởng", href: `/xuong/nhan?phieu=${created.id}` }
        : noi === "ncc"
          ? { title: "Vật tư đang được trả nhà cung cấp", href: `/kho/nhan?phieu=${created.id}` }
          : { title: "Vật tư đang được giao đến công trình", href: `/hien-truong?viec=xac-nhan&phieu=${created.id}` };
    const noiDen = input.project ? `${input.project.code} · ${input.project.name}` : "Trả nhà cung cấp";
    await notify(tx, recipients, {
      title: thongBao.title,
      body: `Xin vui lòng xác nhận khi nhận hàng.\n${noiDen}${gio}`,
      href: thongBao.href,
      kind: "giao",
    });
    await writeAudit(tx, user.id, "giao", "phieu_kho", created.id, `Giao ${created.code} đến ${noi}`);
    return created;
  });
  return { id: slip.id, code: slip.code };
}

function khoaDong(kind: string, materialId: string, lengthMm: number) {
  return kind === "nhom" ? `${materialId}:${lengthMm}` : materialId;
}

function daGiu(status: string, documentQty: number, receivedQty: number) {
  return status === "cho_nhan" ? documentQty : receivedQty;
}

type MucGiao = { site: number; kho: number; xuong: number; dangGiao: number };

function mucTrong(): MucGiao {
  return { site: 0, kho: 0, xuong: 0, dangGiao: 0 };
}

// Phiếu chờ nhận giữ số trên chứng từ. Đã nhận thì chỉ giữ số thực nhận, phần lệch được giao bù.
export function phanBoGiao(
  kind: string,
  lines: { id: string; materialId: string | null; barCount: number; lengthMm: number; quantityMilli: number }[],
  slips: { status: string; toKind: string; lines: { orderLineId: string; materialId: string; lengthMm: number | null; documentQty: number; receivedQty: number }[] }[],
) {
  const theoDong = new Map<string, MucGiao>();
  const theoKhoa = new Map<string, MucGiao>();
  const cong = (map: Map<string, MucGiao>, key: string, noi: keyof MucGiao, qty: number) => {
    const row = map.get(key) ?? mucTrong();
    row[noi] += qty;
    map.set(key, row);
  };
  for (const slip of slips) {
    const noi: keyof MucGiao = slip.status === "cho_nhan" ? "dangGiao" : slip.toKind === "kho" ? "kho" : slip.toKind === "xuong" ? "xuong" : "site";
    for (const line of slip.lines) {
      const qty = daGiu(slip.status, line.documentQty, line.receivedQty);
      if (line.orderLineId) cong(theoDong, line.orderLineId, noi, qty);
      else cong(theoKhoa, khoaDong(kind, line.materialId, line.lengthMm ?? 0), noi, qty);
    }
  }
  const conLai = new Map([...theoKhoa.entries()].map(([key, row]) => [key, { ...row }]));
  return lines.flatMap((line) => {
    if (!line.materialId) return [];
    const ordered = kind === "nhom" ? line.barCount * 1000 : line.quantityMilli;
    if (ordered <= 0) return [];
    const rieng = theoDong.get(line.id) ?? mucTrong();
    const bucket = conLai.get(khoaDong(kind, line.materialId, line.lengthMm)) ?? mucTrong();
    const da = { ...rieng };
    let room = Math.max(0, ordered - (da.site + da.kho + da.xuong + da.dangGiao));
    for (const field of ["site", "kho", "xuong", "dangGiao"] as const) {
      const take = Math.min(room, bucket[field]);
      da[field] += take;
      bucket[field] -= take;
      room -= take;
    }
    const received = da.site + da.kho + da.xuong;
    return [{
      lineId: line.id,
      ordered,
      site: da.site,
      kho: da.kho,
      xuong: da.xuong,
      shipping: da.dangGiao,
      remaining: Math.max(0, ordered - received - da.dangGiao),
    }];
  });
}

export async function deliveryPlan(user: User, projectId: string, orderId: string) {
  if (!hasAnyCapability(user, ["projects.update", "projects.create"])) throw new AppError("Bạn không có quyền giao hàng.", 403);
  const order = await prisma.projectOrder.findFirst({
    where: { id: orderId, projectId },
    include: { lines: { orderBy: { sortOrder: "asc" } }, project: { select: { id: true, code: true, name: true, ownerId: true } } },
  });
  if (!order) throw new AppError("Không tìm thấy đơn hàng.", 404);
  assertOwn(user, "projects.view", "projects.view.assigned", order.project.ownerId);
  const slips = await prisma.stockSlip.findMany({
    where: { orderId, kind: "giao_hang", status: { in: ["cho_nhan", "da_nhan"] } },
    select: { status: true, toKind: true, lines: { select: { orderLineId: true, materialId: true, lengthMm: true, documentQty: true, receivedQty: true } } },
  });
  const [workshops, contracts, carriers] = await Promise.all([
    danhXuong(),
    prisma.fabricationContract.findMany({
      where: { projectId, status: { in: [...hopDongGiaoXuong] } },
      select: { id: true, code: true, name: true, status: true, partnerId: true, partner: { select: { name: true } } },
      orderBy: [{ updatedAt: "desc" }],
    }),
    prisma.partner.findMany({
      where: { status: "dang_dung", roles: { some: { role: "van_tai" } } },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);
  const allocated = new Map(phanBoGiao(order.kind, order.lines, slips).map((line) => [line.lineId, line]));
  return {
    code: order.code,
    lines: order.lines.flatMap((line) => {
      const share = allocated.get(line.id);
      if (!share) return [];
      return [{
        lineId: line.id,
        code: line.materialCode,
        name: line.name,
        unit: order.kind === "nhom" ? "thanh" : order.kind === "kinh" ? "tấm" : line.unit || "cái",
        lengthMm: order.kind === "nhom" ? line.lengthMm : 0,
        ordered: share.ordered,
        site: share.site,
        kho: share.kho,
        xuong: share.xuong,
        shipping: share.shipping,
        remaining: share.remaining,
      }];
    }),
    workshops,
    carriers,
    shippers: await danhNguoiGiaoDon(order),
    contracts: contracts.map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      status: row.status,
      statusLabel: nhanContractStatus(row.status),
      partnerId: row.partnerId,
      partnerName: row.partner.name,
    })),
  };
}

async function danhXuong() {
  const [partners, contacts, accounts] = await Promise.all([
    prisma.partner.findMany({
      where: { status: "dang_dung", roles: { some: { role: "xuong_gia_cong" } } },
      select: {
        id: true,
        name: true,
        phone: true,
        representativeName: true,
        representativeTitle: true,
        contacts: {
          where: { isPrimary: true },
          take: 1,
          select: { name: true, title: true, phone: true },
        },
      },
      orderBy: { name: "asc" },
    }),
    prisma.workshopContact.findMany(),
    prisma.loginAccount.findMany({
      where: { active: true },
      select: { id: true, staff: { select: { roleLinks: { select: { role: { select: { active: true, capabilities: true } } } } } } },
    }),
  ]);
  const contact = new Map(contacts.map((row) => [row.id, row.userId]));
  const duoc = new Set(accounts.filter((row) => coNhan(capsOf(row), "receive.workshop")).map((row) => row.id));
  return partners.map((row) => {
    const userId = contact.get(row.id) ?? "";
    const lienLac = row.contacts[0];
    return {
      id: row.id,
      name: row.name,
      ready: Boolean(userId) && duoc.has(userId),
      phone: row.phone,
      representativeName: row.representativeName,
      representativeTitle: row.representativeTitle,
      contactName: lienLac?.name ?? "",
      contactTitle: lienLac?.title ?? "",
      contactPhone: lienLac?.phone ?? "",
    };
  });
}

type NguoiNhanPhieu = { name: string; phone: string; title: string; userId: string };

/** Tài khoản đăng nhập của nhân viên, nếu còn dùng. */
async function taiKhoanNhan(staffId: string) {
  if (!staffId) return "";
  const account = await prisma.loginAccount.findFirst({
    where: { id: staffId, active: true, staff: { active: true } },
    select: { id: true },
  });
  return account?.id ?? "";
}

function dangLamTeam(endedOn: string, today: string) {
  return !endedOn || endedOn >= today;
}

/** Người nhận theo nơi hàng đến: team công trình, nhân viên kho, hoặc đại diện / liên lạc xưởng hoặc nhà cung cấp. */
async function nguoiNhanGiao(projectId: string, destination: string, workshopId: string, receiverId: unknown): Promise<NguoiNhanPhieu> {
  const id = String(receiverId ?? "").trim();
  if (!id) throw new AppError("Chọn người nhận.", 400);

  if (destination === "kho") {
    const staff = await prisma.staff.findFirst({
      where: { id, active: true },
      select: { name: true, phone: true, position: { select: { name: true } } },
    });
    if (!staff) throw new AppError("Người nhận không hợp lệ hoặc đã ngừng.", 400);
    return { name: staff.name, phone: staff.phone, title: staff.position?.name ?? "", userId: await taiKhoanNhan(id) };
  }

  if (destination === "cong_trinh") {
    const today = todayYmd(new Date());
    const row = await prisma.projectTeamMember.findFirst({
      where: { id, projectId },
      include: {
        staff: { select: { name: true, phone: true } },
        partner: { select: { name: true, phone: true } },
      },
    });
    if (!row) throw new AppError("Người nhận không thuộc team thi công.", 400);
    if (!dangLamTeam(row.endedOn, today)) throw new AppError("Người nhận đã ra khỏi team thi công.", 400);
    const name = row.kind === "khoan" ? row.partner?.name ?? "" : row.staff?.name ?? "";
    if (!name) throw new AppError("Người nhận không hợp lệ.", 400);
    const role = row.role as TeamRole;
    return {
      name,
      phone: row.kind === "khoan" ? row.partner?.phone ?? "" : row.staff?.phone ?? "",
      title: teamRoleLabel[role] ?? row.role,
      userId: row.kind === "khoan" ? "" : await taiKhoanNhan(row.staffId ?? ""),
    };
  }

  const partner = await prisma.partner.findUnique({
    where: { id: workshopId },
    select: {
      phone: true,
      representativeName: true,
      representativeTitle: true,
      contacts: {
        where: { isPrimary: true },
        take: 1,
        select: { name: true, title: true, phone: true },
      },
    },
  });
  const tenNoi = destination === "ncc" ? "Nhà cung cấp" : "Xưởng";
  if (!partner) throw new AppError(destination === "ncc" ? "Chọn nhà cung cấp nhận hàng trả." : "Chọn xưởng nhận hàng.", 400);
  if (id === "dai_dien") {
    if (!partner.representativeName.trim()) throw new AppError(`${tenNoi} chưa có người đại diện.`, 400);
    return {
      name: partner.representativeName.trim(),
      phone: partner.phone,
      title: partner.representativeTitle.trim() || "Người đại diện",
      userId: "",
    };
  }
  if (id === "lien_lac") {
    const lienLac = partner.contacts[0];
    if (!lienLac?.name.trim()) throw new AppError(`${tenNoi} chưa có người liên lạc.`, 400);
    return {
      name: lienLac.name.trim(),
      phone: lienLac.phone,
      title: lienLac.title.trim() || "Người liên lạc",
      userId: "",
    };
  }
  throw new AppError("Chọn người nhận.", 400);
}

export async function dispatchOrder(user: User, projectId: string, orderId: string, input: Record<string, unknown>) {
  const plan = await deliveryPlan(user, projectId, orderId);
  const order = await prisma.projectOrder.findFirst({
    where: { id: orderId, projectId },
    include: { lines: true, project: { select: { id: true, code: true, name: true, ownerId: true } } },
  });
  if (!order) throw new AppError("Không tìm thấy đơn hàng.", 404);
  const destination = String(input.destination ?? "");
  if (destination !== "cong_trinh" && destination !== "kho" && destination !== "xuong") throw new AppError("Chọn nơi hàng đến.", 400);
  const expectedAt = gioDuKien(input.expectedAt);
  let toRef = order.project.id;
  let workshopUserId: string | null = null;
  let fabricationContractId: string | null = null;
  if (destination === "kho") toRef = "";
  if (destination === "xuong") {
    const workshopId = String(input.workshopId ?? "");
    const workshop = plan.workshops.find((row) => row.id === workshopId);
    if (!workshop) throw new AppError("Chọn xưởng nhận hàng.", 400);
    if (!workshop.ready) throw new AppError("Xưởng này chưa có người liên hệ được quyền nhận hàng.", 400);
    const contact = await prisma.workshopContact.findUnique({ where: { id: workshopId }, select: { userId: true } });
    toRef = workshopId;
    workshopUserId = contact?.userId ?? null;
    const hopId = String(input.fabricationContractId ?? "").trim();
    if (!hopId) throw new AppError("Chọn hợp đồng gia công để biết phiếu thuộc hợp đồng nào.", 400);
    const hop = plan.contracts.find((row) => row.id === hopId && row.partnerId === workshopId);
    if (!hop) throw new AppError("Hợp đồng gia công không thuộc xưởng đã chọn hoặc không còn hiệu lực giao.", 400);
    fabricationContractId = hop.id;
  }
  const sent = new Map<string, number>();
  const raw = Array.isArray(input.lines) ? input.lines : [];
  for (const item of raw) {
    const row = item as { lineId?: unknown; qty?: unknown };
    const lineId = String(row.lineId ?? "");
    if (!lineId) continue;
    sent.set(lineId, positiveMilli(row.qty));
  }
  const byId = new Map(order.lines.map((line) => [line.id, line]));
  const lines = [...sent.entries()].flatMap(([lineId, qty], index) => {
    const source = byId.get(lineId);
    const planLine = plan.lines.find((line) => line.lineId === lineId);
    if (!source?.materialId || !planLine) throw new AppError("Dòng giao không thuộc đơn này.", 400);
    if (qty > planLine.remaining) throw new AppError(`${planLine.code} chỉ còn ${formatStockQty(planLine.remaining)} chưa giao.`, 400);
    return [{
      materialId: source.materialId,
      documentQty: qty,
      receivedQty: 0,
      note: planLine.unit,
      lengthMm: order.kind === "nhom" ? source.lengthMm : null,
      barCount: order.kind === "nhom" ? Math.round(qty / 1000) : 0,
      sortOrder: index + 1,
      orderLineId: source.id,
    }];
  });
  if (!lines.length) throw new AppError("Chọn ít nhất một mã để giao.", 400);
  const carrierId = await doiTacGiao(input.carrierId);
  const freightAmount = cuocVanChuyen(input.freightAmount);
  const nguoiGiao = await nguoiGiaoDon(order, input.shipperId);
  const nguoiNhan = await nguoiNhanGiao(projectId, destination, String(input.workshopId ?? ""), input.receiverId);
  return createDelivery(user, {
    project: order.project,
    orderId: order.id,
    partnerId: order.partnerId,
    fromKind: "ncc",
    fromRef: order.partnerId ? nccRef(order.project.id, order.partnerId) : "",
    lines,
    moveFromKho: false,
    moveFromNcc: Boolean(order.partnerId),
    toKind: destination,
    toRef,
    expectedAt,
    workshopUserId,
    fabricationContractId,
    carrierId,
    freightAmount,
    shipperId: "",
    shipperName: nguoiGiao.name,
    shipperPhone: nguoiGiao.phone,
    shipperTitle: nguoiGiao.title,
    receiverName: nguoiNhan.name,
    receiverPhone: nguoiNhan.phone,
    receiverTitle: nguoiNhan.title,
    receiverUserId: nguoiNhan.userId,
  });
}

/** Meta form giao hàng hóa khác (không gắn đơn): xưởng / HĐ / đối tác vận tải. */
export async function otherDeliveryMeta(user: User, projectId: string) {
  if (!hasAnyCapability(user, ["projects.update", "projects.create"])) throw new AppError("Bạn không có quyền giao hàng.", 403);
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, ownerId: true },
  });
  if (!project) throw new AppError("Không tìm thấy công trình.", 404);
  assertOwn(user, "projects.view", "projects.view.assigned", project.ownerId);
  const [workshops, contracts, carriers] = await Promise.all([
    danhXuong(),
    prisma.fabricationContract.findMany({
      where: { projectId, status: { in: [...hopDongGiaoXuong] } },
      select: { id: true, code: true, name: true, status: true, partnerId: true, partner: { select: { name: true } } },
      orderBy: [{ updatedAt: "desc" }],
    }),
    prisma.partner.findMany({
      where: { status: "dang_dung", roles: { some: { role: "van_tai" } } },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);
  return {
    workshops,
    carriers,
    contracts: contracts.map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      status: row.status,
      statusLabel: nhanContractStatus(row.status),
      partnerId: row.partnerId,
      partnerName: row.partner.name,
    })),
  };
}

/** Giao hàng hóa khác: chỉ lưu nội dung trên phiếu, không gắn đơn / dòng vật tư. */
export async function dispatchOtherGoods(user: User, projectId: string, input: Record<string, unknown>) {
  if (!hasAnyCapability(user, ["projects.update", "projects.create"])) throw new AppError("Bạn không có quyền giao hàng.", 403);
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, code: true, name: true, ownerId: true },
  });
  if (!project) throw new AppError("Không tìm thấy công trình.", 404);
  assertOwn(user, "projects.view", "projects.view.assigned", project.ownerId);

  const note = String(input.content ?? input.note ?? "").trim();
  if (!note) throw new AppError("Nhập nội dung hàng hóa.", 400);
  if (note.length > 2000) throw new AppError("Nội dung tối đa 2000 ký tự.", 400);

  const destination = String(input.destination ?? "");
  if (destination !== "cong_trinh" && destination !== "kho" && destination !== "xuong") {
    throw new AppError("Chọn nơi hàng đến.", 400);
  }
  const expectedAt = gioDuKien(input.expectedAt);
  const meta = await otherDeliveryMeta(user, projectId);

  let toRef = project.id;
  let workshopUserId: string | null = null;
  let fabricationContractId: string | null = null;
  if (destination === "kho") toRef = "";
  if (destination === "xuong") {
    const workshopId = String(input.workshopId ?? "");
    const workshop = meta.workshops.find((row) => row.id === workshopId);
    if (!workshop) throw new AppError("Chọn xưởng nhận hàng.", 400);
    if (!workshop.ready) throw new AppError("Xưởng này chưa có người liên hệ được quyền nhận hàng.", 400);
    const contact = await prisma.workshopContact.findUnique({ where: { id: workshopId }, select: { userId: true } });
    toRef = workshopId;
    workshopUserId = contact?.userId ?? null;
    const hopId = String(input.fabricationContractId ?? "").trim();
    if (!hopId) throw new AppError("Chọn hợp đồng gia công để biết phiếu thuộc hợp đồng nào.", 400);
    const hop = meta.contracts.find((row) => row.id === hopId && row.partnerId === workshopId);
    if (!hop) throw new AppError("Hợp đồng gia công không thuộc xưởng đã chọn hoặc không còn hiệu lực giao.", 400);
    fabricationContractId = hop.id;
  }

  const carrierId = await doiTacGiao(input.carrierId);
  const freightAmount = cuocVanChuyen(input.freightAmount);
  const shipperId = await nhanVienGiao(input.shipperId);
  const nguoiNhan = await nguoiNhanGiao(projectId, destination, String(input.workshopId ?? ""), input.receiverId);
  return createDelivery(user, {
    project,
    orderId: null,
    partnerId: null,
    fromKind: "",
    lines: [],
    moveFromKho: false,
    toKind: destination,
    toRef,
    expectedAt,
    workshopUserId,
    fabricationContractId,
    carrierId,
    freightAmount,
    shipperId,
    receiverName: nguoiNhan.name,
    receiverPhone: nguoiNhan.phone,
    receiverTitle: nguoiNhan.title,
    receiverUserId: nguoiNhan.userId,
    note,
  });
}

type DonCoNguoiGiao = {
  partnerId: string | null;
  supplierRepresentativeName: string;
  supplierRepresentativeTitle: string;
  supplierPhone: string;
};

/** Người đại diện và người liên lạc của nhà cung cấp trên đơn. */
async function danhNguoiGiaoDon(order: DonCoNguoiGiao) {
  const partner = order.partnerId
    ? await prisma.partner.findUnique({
        where: { id: order.partnerId },
        select: {
          phone: true,
          representativeName: true,
          representativeTitle: true,
          contacts: {
            where: { isPrimary: true },
            take: 1,
            select: { name: true, title: true, phone: true },
          },
        },
      })
    : null;
  const daiDien = (partner?.representativeName || order.supplierRepresentativeName).trim();
  const lienLac = partner?.contacts[0];
  const rows: { id: "dai_dien" | "lien_lac"; name: string; title: string; phone: string }[] = [];
  if (daiDien) {
    rows.push({
      id: "dai_dien",
      name: daiDien,
      title: (partner?.representativeTitle || order.supplierRepresentativeTitle).trim() || "Người đại diện",
      phone: (partner?.phone || order.supplierPhone).trim(),
    });
  }
  if (lienLac?.name.trim()) {
    rows.push({
      id: "lien_lac",
      name: lienLac.name.trim(),
      title: lienLac.title.trim() || "Người liên lạc",
      phone: lienLac.phone,
    });
  }
  return rows;
}

/** Người giao khi bấm giao từ đơn hàng. */
async function nguoiGiaoDon(order: DonCoNguoiGiao, choice: unknown) {
  const id = String(choice ?? "").trim();
  const chon = (await danhNguoiGiaoDon(order)).find((row) => row.id === id);
  if (!chon) throw new AppError("Chọn người giao hàng.", 400);
  return chon;
}

/** Nhân viên giao hàng — bắt buộc chọn từ danh sách đang dùng. */
async function nhanVienGiao(value: unknown) {
  const id = String(value ?? "").trim();
  if (!id) throw new AppError("Chọn người giao hàng.", 400);
  const staff = await prisma.staff.findFirst({
    where: { id, active: true },
    select: { id: true },
  });
  if (!staff) throw new AppError("Người giao không hợp lệ hoặc đã ngừng.", 400);
  return staff.id;
}

/** Đối tác giao hàng: bỏ trống được. Nếu chọn thì phải đang dùng và có vai trò vận tải. */
async function doiTacGiao(value: unknown) {
  const id = String(value ?? "").trim();
  if (!id) return null;
  const partner = await prisma.partner.findFirst({
    where: { id, status: "dang_dung", roles: { some: { role: "van_tai" } } },
    select: { id: true },
  });
  if (!partner) throw new AppError("Chọn đối tác đang dùng, có vai trò vận tải.", 400);
  return partner.id;
}

function cuocVanChuyen(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 0) {
    throw new AppError("Cước phí vận chuyển phải là số nguyên không âm hoặc để trống.", 400);
  }
  return BigInt(number);
}

async function tonKhoCongTy() {
  const [inbound, outbound] = await Promise.all([
    prisma.stockMove.groupBy({ by: ["materialId"], where: { direction: "vao", placeKind: "kho", placeRef: "" }, _sum: { qty: true } }),
    prisma.stockMove.groupBy({ by: ["materialId"], where: { direction: "ra", placeKind: "kho", placeRef: "" }, _sum: { qty: true } }),
  ]);
  const qty = new Map<string, number>();
  for (const row of inbound) qty.set(row.materialId, row._sum.qty ?? 0);
  for (const row of outbound) qty.set(row.materialId, (qty.get(row.materialId) ?? 0) - (row._sum.qty ?? 0));
  const ids = [...qty.entries()].filter(([, value]) => value > 0).map(([id]) => id);
  if (!ids.length) return [];
  const materials = await prisma.material.findMany({
    where: { id: { in: ids } },
    select: { id: true, code: true, name: true, stockUnit: true },
    orderBy: { code: "asc" },
  });
  return materials.flatMap((material) => {
    if (isGlassMaterial(material)) return [];
    return [{
      materialId: material.id,
      code: material.code,
      name: material.name,
      unit: material.stockUnit || "cái",
      qty: qty.get(material.id) ?? 0,
    }];
  });
}

async function danhNhaCungCap() {
  const rows = await prisma.partner.findMany({
    where: { status: "dang_dung", roles: { some: { role: "nha_cung_cap" } } },
    select: {
      id: true,
      name: true,
      phone: true,
      representativeName: true,
      representativeTitle: true,
      contacts: {
        where: { isPrimary: true },
        take: 1,
        select: { name: true, title: true, phone: true },
      },
    },
    orderBy: { name: "asc" },
  });
  return rows.map((row) => {
    const lienLac = row.contacts[0];
    return {
      id: row.id,
      name: row.name,
      phone: row.phone,
      representativeName: row.representativeName,
      representativeTitle: row.representativeTitle,
      contactName: lienLac?.name ?? "",
      contactTitle: lienLac?.title ?? "",
      contactPhone: lienLac?.phone ?? "",
    };
  });
}

async function teamCongTrinh(projectId: string) {
  const rows = await prisma.projectTeamMember.findMany({
    where: { projectId },
    orderBy: { sortOrder: "asc" },
    include: {
      staff: { select: { name: true, phone: true } },
      partner: { select: { name: true, phone: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    name: row.kind === "khoan" ? row.partner?.name ?? "" : row.staff?.name ?? "",
    phone: row.kind === "khoan" ? row.partner?.phone ?? "" : row.staff?.phone ?? "",
    role: row.role,
    roleLabel: teamRoleLabel[row.role as TeamRole] ?? row.role,
    endedOn: row.endedOn,
  }));
}

async function hopDongXuong(projectId: string) {
  const contracts = await prisma.fabricationContract.findMany({
    where: { projectId, status: { in: [...hopDongGiaoXuong] } },
    select: { id: true, code: true, name: true, status: true, partnerId: true, partner: { select: { name: true } } },
    orderBy: [{ updatedAt: "desc" }],
  });
  return contracts.map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    status: row.status,
    statusLabel: nhanContractStatus(row.status),
    partnerId: row.partnerId,
    partnerName: row.partner.name,
  }));
}

/** Meta form giao hàng từ tồn kho công ty. */
export async function warehouseShipMeta(user: User, projectId = "") {
  assertAny(user, ["inventory.create"]);
  const [lines, projects, workshops, suppliers, carriers, staff] = await Promise.all([
    tonKhoCongTy(),
    prisma.project.findMany({ select: { id: true, code: true, name: true }, orderBy: { code: "desc" }, take: 200 }),
    danhXuong(),
    danhNhaCungCap(),
    prisma.partner.findMany({
      where: { status: "dang_dung", roles: { some: { role: "van_tai" } } },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.staff.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const id = projectId.trim();
  const [team, contracts] = id
    ? await Promise.all([teamCongTrinh(id), hopDongXuong(id)])
    : [[], []];
  return { lines, projects, workshops, suppliers, carriers, staff, team, contracts };
}

/** Lịch sử giao hàng xuất từ kho công ty: đến công trình, xưởng, hoặc trả nhà cung cấp. */
export async function listWarehouseDeliveryHistory(user: User) {
  assertAny(user, ["inventory.view"]);
  const slips = await prisma.stockSlip.findMany({
    where: { kind: "giao_hang", fromKind: "kho", status: { in: ["cho_nhan", "da_nhan"] } },
    orderBy: [{ createdAt: "desc" }],
    select: {
      id: true,
      code: true,
      status: true,
      toKind: true,
      projectId: true,
      expectedAt: true,
      postedAt: true,
      createdAt: true,
      shipperId: true,
      shipperName: true,
      receiverName: true,
      partner: { select: { name: true } },
      project: { select: { name: true } },
      carrier: { select: { name: true } },
      freightAmount: true,
      fabricationContract: { select: { partner: { select: { name: true } } } },
      photos: { orderBy: { createdAt: "asc" as const }, select: { id: true } },
      lines: {
        orderBy: { sortOrder: "asc" },
        select: {
          id: true,
          documentQty: true,
          receivedQty: true,
          receiveReason: true,
          note: true,
          material: { select: { code: true, name: true, stockUnit: true } },
        },
      },
    },
  });
  const slipIds = slips.map((row) => row.id);
  const audits = slipIds.length
    ? await prisma.auditLog.findMany({
        where: { entityType: "phieu_kho", entityId: { in: slipIds }, action: { in: ["giao", "nhan"] } },
        orderBy: { createdAt: "asc" },
        select: { entityId: true, action: true, actorId: true },
      })
    : [];
  const shipperIds = [...new Set(slips.map((row) => row.shipperId).filter(Boolean))];
  const actorIds = [...new Set([...audits.map((row) => row.actorId), ...shipperIds])];
  const staff = actorIds.length
    ? await prisma.staff.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } })
    : [];
  const tenNhanVien = new Map(staff.map((row) => [row.id, row.name]));
  const giaoBoi = new Map<string, string>();
  const nhanBoi = new Map<string, string>();
  for (const row of audits) {
    const ten = tenNhanVien.get(row.actorId) || "";
    if (row.action === "giao" && !giaoBoi.has(row.entityId)) giaoBoi.set(row.entityId, ten);
    if (row.action === "nhan") nhanBoi.set(row.entityId, ten);
  }
  return {
    deliveries: slips.map((phieu) => {
      const workshopName = phieu.fabricationContract?.partner.name || "";
      const noiDen = phieu.toKind === "ncc"
        ? (phieu.partner?.name ? `Trả nhà cung cấp · ${phieu.partner.name}` : "Trả nhà cung cấp")
        : nhanNoiNhan(phieu.toKind || "cong_trinh", phieu.project?.name || "", workshopName);
      const lines = phieu.lines.map((dong) => ({
        id: dong.id,
        code: dong.material.code,
        name: dong.material.name,
        unit: dong.note || dong.material.stockUnit,
        documentQty: dong.documentQty,
        receivedQty: dong.receivedQty,
        receiveReason: dong.receiveReason,
      }));
      return {
        id: phieu.id,
        code: phieu.code,
        status: phieu.status,
        statusLabel: nhanTrangThaiPhieu(phieu.status),
        projectId: phieu.projectId ?? "",
        occurredAt: (phieu.postedAt ?? phieu.createdAt).toISOString(),
        destinationLabel: noiDen,
        shipperName: phieu.shipperName || (phieu.shipperId && tenNhanVien.get(phieu.shipperId)) || giaoBoi.get(phieu.id) || "",
        receiverName: phieu.receiverName || nhanBoi.get(phieu.id) || "",
        carrierName: phieu.carrier?.name || "",
        freightAmount: phieu.freightAmount === null ? null : Number(phieu.freightAmount),
        lineCount: lines.length,
        photos: phieu.photos.map((anh) => ({
          id: anh.id,
          url: `/api/hien-truong/giao/${phieu.id}/anh/${anh.id}`,
        })),
        lines,
      };
    }),
  };
}

/** Giao vật tư từ kho công ty: đến công trình, đến xưởng, hoặc trả nhà cung cấp. */
export async function dispatchWarehouse(user: User, input: Record<string, unknown>) {
  assertAny(user, ["inventory.create"]);
  const destination = String(input.destination ?? "");
  if (destination !== "cong_trinh" && destination !== "xuong" && destination !== "ncc") {
    throw new AppError("Chọn nơi hàng đến.", 400);
  }
  const expectedAt = gioDuKien(input.expectedAt);
  const raw = Array.isArray(input.lines) ? input.lines : [];
  if (!raw.length) throw new AppError("Chọn ít nhất một vật tư.", 400);
  if (raw.length > 40) throw new AppError("Một phiếu tối đa 40 dòng.", 400);
  const parsed: { materialId: string; qty: number }[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const row = item as { materialId?: unknown; qty?: unknown };
    const materialId = String(row.materialId ?? "").trim();
    if (!materialId) throw new AppError("Chọn vật tư cho từng dòng.", 400);
    if (seen.has(materialId)) throw new AppError("Mỗi vật tư chỉ một dòng.", 400);
    seen.add(materialId);
    parsed.push({ materialId, qty: positiveMilli(row.qty) });
  }
  const materials = await prisma.material.findMany({
    where: { id: { in: parsed.map((row) => row.materialId) } },
    select: { id: true, code: true, name: true, stockUnit: true },
  });
  const card = new Map(materials.map((row) => [row.id, row]));
  const ton = new Map((await tonKhoCongTy()).map((row) => [row.materialId, row.qty]));
  const lines = parsed.map((row, index) => {
    const material = card.get(row.materialId);
    if (!material) throw new AppError("Không tìm thấy vật tư.", 404);
    if (isGlassMaterial(material)) throw new AppError(`Kính ${material.code} chưa giao từ kho theo lối này.`, 400);
    const have = ton.get(material.id) ?? 0;
    if (row.qty > have) throw new AppError(`${material.code} chỉ còn ${formatStockQty(have)} trong kho.`, 400);
    return {
      materialId: material.id,
      documentQty: row.qty,
      receivedQty: 0,
      note: material.stockUnit || "cái",
      lengthMm: null,
      barCount: 0,
      sortOrder: index + 1,
    };
  });

  let project: ProjectCard | null = null;
  let partnerId: string | null = null;
  let toRef = "";
  let workshopUserId: string | null = null;
  let fabricationContractId: string | null = null;
  let receiverKey = "";

  if (destination === "ncc") {
    const supplierId = String(input.supplierId ?? "").trim();
    const supplier = (await danhNhaCungCap()).find((row) => row.id === supplierId);
    if (!supplier) throw new AppError("Chọn nhà cung cấp để trả hàng.", 400);
    partnerId = supplier.id;
    toRef = supplier.id;
    receiverKey = supplier.id;
  } else {
    const projectId = String(input.projectId ?? "").trim();
    if (!projectId) throw new AppError("Chọn công trình.", 400);
    project = await prisma.project.findUnique({ where: { id: projectId }, select: { id: true, code: true, name: true, ownerId: true } });
    if (!project) throw new AppError("Không tìm thấy công trình.", 404);
    toRef = project.id;
    if (destination === "xuong") {
      const workshopId = String(input.workshopId ?? "").trim();
      const workshop = (await danhXuong()).find((row) => row.id === workshopId);
      if (!workshop) throw new AppError("Chọn xưởng nhận hàng.", 400);
      if (!workshop.ready) throw new AppError("Xưởng này chưa có người liên hệ được quyền nhận hàng.", 400);
      const contact = await prisma.workshopContact.findUnique({ where: { id: workshopId }, select: { userId: true } });
      toRef = workshopId;
      workshopUserId = contact?.userId ?? null;
      receiverKey = workshopId;
      const hopId = String(input.fabricationContractId ?? "").trim();
      if (!hopId) throw new AppError("Chọn hợp đồng gia công để biết phiếu thuộc hợp đồng nào.", 400);
      const hop = (await hopDongXuong(project.id)).find((row) => row.id === hopId && row.partnerId === workshopId);
      if (!hop) throw new AppError("Hợp đồng gia công không thuộc xưởng đã chọn hoặc không còn hiệu lực giao.", 400);
      fabricationContractId = hop.id;
    }
  }

  const carrierId = await doiTacGiao(input.carrierId);
  const freightAmount = cuocVanChuyen(input.freightAmount);
  const shipperId = await nhanVienGiao(input.shipperId);
  const nguoiNhan = await nguoiNhanGiao(project?.id ?? "", destination, receiverKey, input.receiverId);
  return createDelivery(user, {
    project,
    orderId: null,
    partnerId,
    fromKind: "kho",
    lines,
    moveFromKho: true,
    toKind: destination,
    toRef,
    expectedAt,
    workshopUserId,
    fabricationContractId,
    carrierId,
    freightAmount,
    shipperId,
    receiverName: nguoiNhan.name,
    receiverPhone: nguoiNhan.phone,
    receiverTitle: nguoiNhan.title,
    receiverUserId: nguoiNhan.userId,
  });
}

/** Người nhận đã được chọn trên phiếu giao tới nơi này. */
export async function coPhieuNhan(userId: string, noi: "cong_trinh" | "kho" | "xuong") {
  const toKind = noi === "cong_trinh" ? { in: ["cong_trinh", ""] } : noi === "kho" ? { in: ["kho", "ncc"] } : noi;
  const row = await prisma.stockSlip.findFirst({
    where: { kind: "giao_hang", toKind, receiverUserId: userId },
    select: { id: true },
  });
  return Boolean(row);
}

export async function canOpenReceive(user: User) {
  if (hasCapability(user, "installation.view") || hasCapability(user, "receive.site") || hasCapability(user, "receive.warehouse") || hasCapability(user, "receive.workshop") || hasCapability(user, "settings.manage") || hasCapability(user, "projects.view")) return true;
  const owned = await prisma.project.findFirst({ where: { ownerId: user.id }, select: { id: true } });
  return Boolean(owned);
}

export async function listDeliveries(user: User, noi: "cong_trinh" | "kho" | "xuong" = "cong_trinh") {
  const where = await whereDeliveries(user, noi);
  const rows = await prisma.stockSlip.findMany({
    where,
    include: { project: { select: { code: true, name: true } }, partner: { select: { name: true } }, order: { select: { code: true } }, _count: { select: { lines: true } } },
    orderBy: { createdAt: "desc" },
    take: 40,
  });
  const card = (row: (typeof rows)[number]) => ({
    id: row.id,
    code: row.code,
    status: row.status,
    projectCode: row.project?.code ?? "",
    projectName: row.project?.name || row.partner?.name || "",
    sourceLabel: sourceLabel(row.fromKind, row.order?.code ?? ""),
    toKind: row.toKind || "cong_trinh",
    expectedAt: row.expectedAt?.toISOString() ?? "",
    lineCount: row._count.lines,
    createdAt: row.createdAt.toISOString(),
  });
  return {
    waiting: rows.filter((row) => row.status === "cho_nhan").map(card),
    recent: rows.filter((row) => row.status === "da_nhan").slice(0, 8).map(card),
  };
}

export async function getDelivery(user: User, id: string) {
  const slip = await prisma.stockSlip.findFirst({ where: { id, kind: "giao_hang" }, include: slipInclude });
  if (!slip) throw new AppError("Không tìm thấy phiếu giao.", 404);
  if (slip.receiverUserId && slip.receiverUserId === user.id) {
    return presentSlip(slip);
  }
  if (slip.toKind === "kho" || slip.toKind === "ncc") {
    if (!hasCapability(user, "receive.warehouse") && !hasCapability(user, "settings.manage") && !hasCapability(user, "projects.view") && !hasCapability(user, "inventory.view")) throw new AppError("Bạn không có quyền xem phiếu giao này.", 403);
  } else if (slip.toKind === "xuong") {
    const contact = await prisma.workshopContact.findUnique({ where: { id: slip.toRef }, select: { userId: true } });
    const duoc = hasCapability(user, "settings.manage") || (contact?.userId === user.id && hasCapability(user, "receive.workshop"));
    if (!duoc && !hasCapability(user, "projects.view")) throw new AppError("Bạn không có quyền xem phiếu giao này.", 403);
  } else if (slip.project) {
    assertSee(user, slip.project.ownerId);
  } else throw new AppError("Không tìm thấy phiếu giao.", 404);
  return presentSlip(slip);
}

function extOf(file: File) {
  const type = file.type.toLowerCase();
  if (type === "image/jpeg" || type === "image/jpg") return "jpg";
  if (type === "image/png") return "png";
  if (type === "image/webp") return "webp";
  const name = file.name.toLowerCase();
  if (name.endsWith(".png")) return "png";
  if (name.endsWith(".webp")) return "webp";
  if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return "jpg";
  throw new AppError("Chỉ nhận ảnh JPG, PNG hoặc WEBP.", 400);
}

export async function addDeliveryPhoto(user: User, id: string, file: File) {
  const slip = await prisma.stockSlip.findFirst({ where: { id, kind: "giao_hang" }, include: { project: { select: { id: true, ownerId: true } }, _count: { select: { photos: true } } } });
  if (!slip) throw new AppError("Không tìm thấy phiếu giao.", 404);
  await assertConfirmSlip(user, slip);
  if (slip.status !== "cho_nhan") throw new AppError("Phiếu này đã được xác nhận.", 400);
  if (slip._count.photos >= 6) throw new AppError("Mỗi phiếu tối đa 6 ảnh.", 400);
  if (file.size <= 0 || file.size > 5 * 1024 * 1024) throw new AppError("Ảnh cần nhỏ hơn 5 MB.", 400);
  const ext = extOf(file);
  const photoId = randomUUID();
  const storedName = `giao-hang/${id}/${photoId}.${ext}`;
  await mkdir(path.join(photoRoot, id), { recursive: true });
  await writeFile(path.join(process.cwd(), "storage", storedName), Buffer.from(await file.arrayBuffer()));
  try {
    await prisma.stockSlipPhoto.create({ data: { id: photoId, slipId: id, storedName } });
  } catch (error) {
    await unlink(path.join(process.cwd(), "storage", storedName)).catch(() => undefined);
    throw error;
  }
  return { id: photoId, url: `/api/hien-truong/giao/${id}/anh/${photoId}` };
}

export async function readDeliveryPhoto(user: User, id: string, photoId: string) {
  const photo = await prisma.stockSlipPhoto.findFirst({
    where: { id: photoId, slipId: id },
    include: { slip: { select: { receiverUserId: true, project: { select: { ownerId: true } } } } },
  });
  if (!photo) throw new AppError("Không tìm thấy ảnh.", 404);
  if (photo.slip.receiverUserId !== user.id) {
    if (photo.slip.project) assertSee(user, photo.slip.project.ownerId);
    else if (!hasCapability(user, "receive.warehouse") && !hasCapability(user, "settings.manage") && !hasCapability(user, "inventory.view")) {
      throw new AppError("Không tìm thấy ảnh.", 404);
    }
  }
  if (!photo.storedName.startsWith(`giao-hang/${id}/`) || photo.storedName.includes("..")) throw new AppError("Không tìm thấy ảnh.", 404);
  const bytes = await readFile(path.join(process.cwd(), "storage", photo.storedName));
  const type = photo.storedName.endsWith(".png") ? "image/png" : photo.storedName.endsWith(".webp") ? "image/webp" : "image/jpeg";
  return { bytes, type };
}

export async function confirmDelivery(user: User, id: string, input: { lines?: unknown }) {
  const slip = await prisma.stockSlip.findFirst({
    where: { id, kind: "giao_hang" },
    include: { project: { select: { id: true, code: true, name: true, ownerId: true } }, lines: true },
  });
  if (!slip) throw new AppError("Không tìm thấy phiếu giao.", 404);
  await assertConfirmSlip(user, slip);
  if (slip.status !== "cho_nhan") throw new AppError("Phiếu này đã được xác nhận.", 409);
  const raw = Array.isArray(input.lines) ? input.lines : [];
  const sent = new Map<string, { received: number; reason: string }>();
  for (const item of raw) {
    const row = item as { id?: unknown; received?: unknown; reason?: unknown };
    const lineId = String(row.id ?? "");
    if (!lineId) continue;
    sent.set(lineId, { received: receivedMilli(row.received), reason: String(row.reason ?? "").trim() });
  }
  for (const line of slip.lines) {
    const nhan = sent.get(line.id);
    if (!nhan) throw new AppError("Thiếu dòng trên phiếu.", 400);
    if (nhan.received > line.documentQty) throw new AppError("Không nhận nhiều hơn số trên phiếu.", 400);
    // Nhận thiếu thì bắt buộc ghi lý do, để đối chiếu sau này.
    if (nhan.received < line.documentQty && !nhan.reason) throw new AppError("Nhập lý do khi nhận không đủ số lượng.", 400);
    if (nhan.reason.length > 300) throw new AppError("Lý do nhận thiếu tối đa 300 ký tự.", 400);
  }
  const photos = await prisma.stockSlipPhoto.count({ where: { slipId: id } });
  const toiCongTrinh = slip.toKind !== "kho" && slip.toKind !== "xuong" && slip.toKind !== "ncc";
  if (toiCongTrinh && photos < 1) throw new AppError("Cần ít nhất một ảnh hàng đã nhận.", 400);
  const mismatch = slip.lines.some((line) => (sent.get(line.id)?.received ?? 0) !== line.documentQty);
  const project = slip.project;
  await prisma.$transaction(async (tx) => {
    const locked = await tx.stockSlip.updateMany({
      where: { id, status: "cho_nhan" },
      data: { status: "da_nhan", postedAt: new Date(), revision: { increment: 1 } },
    });
    if (locked.count === 0) throw new AppError("Phiếu này đã được xác nhận.", 409);
    const moves: Prisma.StockMoveCreateManyInput[] = [];
    const outbound = new Map<string, { materialId: string; qty: number }>();
    const dangGiaoRef = project?.id || slip.toRef || "";
    const tuKhoHoacNcc = slip.fromKind === "kho" || slip.fromKind === "ncc";
    for (const line of slip.lines) {
      const nhan = sent.get(line.id);
      const received = nhan?.received ?? 0;
      await tx.stockSlipLine.update({
        where: { id: line.id },
        data: { receivedQty: received, receiveReason: received < line.documentQty ? (nhan?.reason ?? "") : "" },
      });
      const thieu = line.documentQty - received;
      if (tuKhoHoacNcc && (received > 0 || (slip.fromKind === "ncc" && thieu > 0))) {
        const ra = slip.fromKind === "ncc" ? line.documentQty : received;
        if (ra > 0) {
          moves.push({ slipId: id, lineId: line.id, materialId: line.materialId, placeKind: "dang_giao", placeRef: dangGiaoRef, direction: "ra", qty: ra });
          const row = outbound.get(line.materialId) ?? { materialId: line.materialId, qty: 0 };
          row.qty += ra;
          outbound.set(line.materialId, row);
        }
        // Nhận thiếu từ đơn: phần chưa nhận trả về nhà cung cấp.
        if (slip.fromKind === "ncc" && thieu > 0) {
          moves.push({ slipId: id, lineId: line.id, materialId: line.materialId, placeKind: "ncc", placeRef: slip.fromRef, direction: "vao", qty: thieu });
        }
      }
      if (received <= 0) continue;
      const place = slip.toKind === "kho"
        ? { kind: "kho", ref: "" }
        : slip.toKind === "xuong"
          ? { kind: "xuong", ref: slip.toRef }
          : slip.toKind === "ncc"
            ? { kind: "ncc", ref: slip.toRef }
            : { kind: "cong_trinh", ref: project?.id ?? "" };
      moves.push({ slipId: id, lineId: line.id, materialId: line.materialId, placeKind: place.kind, placeRef: place.ref, direction: "vao", qty: received });
    }
    for (const row of outbound.values()) {
      const have = await onHand(tx, row.materialId, "dang_giao", dangGiaoRef);
      if (have < row.qty) {
        const material = await tx.material.findUnique({ where: { id: row.materialId }, select: { code: true } });
        throw new AppError(`Không đủ ${material?.code ?? "vật tư"} đang giao.`, 400);
      }
    }
    if (moves.length) await tx.stockMove.createMany({ data: moves });
    const people = await accounts(tx);
    const leaders = people.filter((row) => capsOf(row).includes("settings.manage")).map((row) => row.id);
    await notify(tx, leaders, {
      title: slip.toKind === "kho" ? "Đã nhận hàng tại kho" : slip.toKind === "xuong" ? "Đã nhận hàng tại xưởng" : slip.toKind === "ncc" ? "Đã xác nhận trả nhà cung cấp" : "Đã nhận hàng tại công trình",
      body: mismatch ? `Có lệch số lượng.\n${project?.code ?? ""} · ${project?.name ?? ""}` : `${project?.code ?? ""} · ${project?.name ?? ""}`,
      href: slip.toKind === "kho" || slip.toKind === "ncc" ? `/kho/nhan?phieu=${id}` : slip.toKind === "xuong" ? `/xuong/nhan?phieu=${id}` : `/hien-truong?viec=xac-nhan&phieu=${id}`,
      kind: "nhan",
    });
    await writeAudit(tx, user.id, "nhan", "phieu_kho", id, `Xác nhận nhận ${slip.code}`);
  });
  return getDelivery(user, id);
}

export async function listNotices(user: User) {
  const rows = await prisma.notice.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 20 });
  return {
    notices: rows.map((row) => ({
      id: row.id,
      title: row.title,
      body: row.body,
      href: row.href,
      kind: row.kind,
      read: Boolean(row.readAt),
      createdAt: row.createdAt.toISOString(),
    })),
  };
}

export async function markNoticeRead(user: User, id: string) {
  const current = await prisma.notice.findFirst({ where: { id, userId: user.id }, select: { id: true } });
  if (!current) throw new AppError("Không tìm thấy thông báo.", 404);
  await prisma.notice.updateMany({ where: { id, userId: user.id, readAt: null }, data: { readAt: new Date() } });
  return { ok: true };
}

function nhanTrangThaiPhieu(status: string) {
  if (status === "cho_nhan") return "Chờ nhận";
  if (status === "da_nhan") return "Đã nhận";
  return status;
}

// Nơi nhận theo toKind phiếu giao.
function nhanNoiNhan(toKind: string, projectName: string, workshopName: string) {
  if (toKind === "kho") return "Kho công ty";
  if (toKind === "xuong") return workshopName ? `Xưởng · ${workshopName}` : "Xưởng gia công";
  if (toKind === "ncc") return "Trả nhà cung cấp";
  return projectName ? `Công trình · ${projectName}` : "Công trình";
}

type DongDonGia = {
  id: string;
  totalGrams: number;
  gramsPerMeter: number;
  quantityMilli: number;
  unitPrice: number;
  lengthMm: number;
  barCount: number;
  taxBps: number;
};

// Thành tiền theo SL giao (milli), cùng công thức đơn hàng — không import orders để tránh vòng phụ thuộc.
function tienTheoSlGiao(
  kind: string,
  line: DongDonGia,
  qtyMilli: number,
  vatMode: string,
  vatInline: boolean,
  vatTongDaTinh = false,
) {
  if (!line.unitPrice || qtyMilli <= 0) return 0;
  let tien = 0;
  if (kind === "kinh") {
    // Cùng công thức đơn hàng: làm tròn(rộng × cao × tấm × giá / 1e6).
    const tam = qtyMilli / 1000;
    tien = Math.round((line.lengthMm * line.barCount * tam * line.unitPrice) / 1_000_000);
  } else if (kind === "nhom") {
    const thanhGiao = qtyMilli / 1000;
    if (thanhGiao <= 0) return 0;
    // Cùng đơn hàng: thanh × dài_mm × kg/m_milli × giá / 1e6.
    if (line.lengthMm > 0 && line.gramsPerMeter > 0) {
      tien = Math.round((thanhGiao * line.lengthMm * line.gramsPerMeter * line.unitPrice) / 1_000_000);
    } else {
      const ordered = line.barCount * 1000;
      if (ordered <= 0) return 0;
      const grams = Math.round((line.totalGrams * qtyMilli) / ordered);
      tien = Math.round((grams * line.unitPrice) / 1000);
    }
  } else {
    tien = Math.round((qtyMilli * line.unitPrice) / 1000);
  }
  if (vatMode === "khong_ro") return tien;
  // Giá đã gồm VAT → không cộng thêm. Chưa gồm → cộng theo %.
  if (!vatInline && vatMode === "gom_vat") return tien;
  if (!tien || !line.taxBps) return tien;
  return tien + Math.round((tien * line.taxBps) / 10000);
}

/** Lịch sử mọi đợt giao của công trình — tab Vận chuyển. */
export async function listProjectDeliveryHistory(user: User, projectId: string) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, code: true, name: true, ownerId: true },
  });
  if (!project) throw new AppError("Không tìm thấy công trình.", 404);
  assertOwn(user, "projects.view", "projects.view.assigned", project.ownerId);

  const slips = await prisma.stockSlip.findMany({
    where: { projectId, kind: "giao_hang", status: { in: ["cho_nhan", "da_nhan"] } },
    orderBy: [{ createdAt: "desc" }],
    select: {
      id: true,
      code: true,
      status: true,
      toKind: true,
      fromKind: true,
      note: true,
      expectedAt: true,
      postedAt: true,
      createdAt: true,
      orderId: true,
      shipperId: true,
      shipperName: true,
      receiverName: true,
      partner: { select: { name: true } },
      carrier: { select: { name: true } },
      freightAmount: true,
      fabricationContract: { select: { partner: { select: { name: true } } } },
      order: {
        select: {
          id: true,
          code: true,
          kind: true,
          vatMode: true,
          vatInline: true,
          vatTongDaTinh: true,
          supplierName: true,
          lines: {
            select: {
              id: true,
              totalGrams: true,
              gramsPerMeter: true,
              quantityMilli: true,
              unitPrice: true,
              lengthMm: true,
              barCount: true,
              taxBps: true,
            },
          },
        },
      },
      photos: { orderBy: { createdAt: "asc" as const }, select: { id: true } },
      lines: {
        orderBy: { sortOrder: "asc" },
        select: {
          id: true,
          orderLineId: true,
          documentQty: true,
          receivedQty: true,
          receiveReason: true,
          lengthMm: true,
          note: true,
          material: { select: { code: true, name: true, groupName: true, stockUnit: true } },
        },
      },
    },
  });

  const slipIds = slips.map((row) => row.id);
  const audits = slipIds.length
    ? await prisma.auditLog.findMany({
        where: { entityType: "phieu_kho", entityId: { in: slipIds }, action: { in: ["giao", "nhan"] } },
        orderBy: { createdAt: "asc" },
        select: { entityId: true, action: true, actorId: true },
      })
    : [];
  const shipperIds = [...new Set(slips.map((row) => row.shipperId).filter(Boolean))];
  const actorIds = [...new Set([...audits.map((row) => row.actorId), ...shipperIds])];
  const staff = actorIds.length
    ? await prisma.staff.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } })
    : [];
  const tenNhanVien = new Map(staff.map((row) => [row.id, row.name]));
  const giaoBoi = new Map<string, string>();
  const nhanBoi = new Map<string, string>();
  for (const row of audits) {
    const ten = tenNhanVien.get(row.actorId) || "";
    if (row.action === "giao" && !giaoBoi.has(row.entityId)) giaoBoi.set(row.entityId, ten);
    if (row.action === "nhan") nhanBoi.set(row.entityId, ten);
  }

  return {
    projectId: project.id,
    projectName: project.name,
    deliveries: slips.map((phieu) => {
      const order = phieu.order;
      const dongDon = new Map((order?.lines ?? []).map((dong) => [dong.id, dong]));
      const workshopName = phieu.fabricationContract?.partner.name || "";
      const lines = phieu.lines.map((dong) => {
        const goc = dong.orderLineId ? dongDon.get(dong.orderLineId) : undefined;
        const amount =
          goc && order
            ? tienTheoSlGiao(order.kind, goc, dong.documentQty, order.vatMode, order.vatInline, order.vatTongDaTinh)
            : 0;
        return {
          id: dong.id,
          code: dong.material.code,
          name: dong.material.name,
          groupName: dong.material.groupName,
          unit: dong.note || dong.material.stockUnit,
          lengthMm: dong.lengthMm ?? 0,
          documentQty: dong.documentQty,
          receivedQty: dong.receivedQty,
          receiveReason: dong.receiveReason,
          amount,
        };
      });
      const hangKhac = !order && Boolean(phieu.note.trim());
      return {
        id: phieu.id,
        code: phieu.code,
        status: phieu.status,
        statusLabel: nhanTrangThaiPhieu(phieu.status),
        orderId: order?.id ?? "",
        orderCode: hangKhac ? "Hàng hóa khác" : (order?.code ?? "—"),
        sourceLabel: hangKhac ? "Hàng hóa khác" : sourceLabel(phieu.fromKind, order?.code ?? ""),
        note: phieu.note,
        occurredAt: (phieu.postedAt ?? phieu.createdAt).toISOString(),
        createdAt: phieu.createdAt.toISOString(),
        postedAt: phieu.postedAt?.toISOString() ?? "",
        expectedAt: phieu.expectedAt?.toISOString() ?? "",
        destinationLabel: nhanNoiNhan(phieu.toKind || "cong_trinh", project.name, workshopName),
        // Ưu tiên nhân viên đã chọn trên phiếu; không có thì lấy nhật ký tạo phiếu.
        shipperName: phieu.shipperName || (phieu.shipperId && tenNhanVien.get(phieu.shipperId)) || giaoBoi.get(phieu.id) || "",
        receiverName: phieu.receiverName || nhanBoi.get(phieu.id) || "",
        supplierName: order?.supplierName || phieu.partner?.name || "",
        carrierName: phieu.carrier?.name || "",
        freightAmount: phieu.freightAmount === null ? null : Number(phieu.freightAmount),
        lineCount: lines.length,
        amount: lines.reduce((tong, dong) => tong + dong.amount, 0),
        photos: phieu.photos.map((anh) => ({
          id: anh.id,
          url: `/api/hien-truong/giao/${phieu.id}/anh/${anh.id}`,
        })),
        lines,
      };
    }),
  };
}

// Lịch sử các đợt giao của một đơn: người giao/nhận lấy từ nhật ký.
export async function listOrderDeliveryHistory(user: User, projectId: string, orderId: string) {
  const order = await prisma.projectOrder.findFirst({
    where: { id: orderId, projectId },
    select: {
      id: true,
      code: true,
      kind: true,
      vatMode: true,
      vatInline: true,
      vatTongDaTinh: true,
      project: { select: { id: true, code: true, name: true, ownerId: true } },
      lines: {
        select: {
          id: true,
          totalGrams: true,
          gramsPerMeter: true,
          quantityMilli: true,
          unitPrice: true,
          lengthMm: true,
          barCount: true,
          taxBps: true,
        },
      },
    },
  });
  if (!order) throw new AppError("Không tìm thấy đơn hàng.", 404);
  assertSee(user, order.project.ownerId);
  const dongDon = new Map(order.lines.map((dong) => [dong.id, dong]));

  const slips = await prisma.stockSlip.findMany({
    where: { orderId, kind: "giao_hang", status: { in: ["cho_nhan", "da_nhan"] } },
    orderBy: [{ createdAt: "desc" }],
    select: {
      id: true,
      code: true,
      status: true,
      toKind: true,
      shipperId: true,
      shipperName: true,
      receiverName: true,
      expectedAt: true,
      postedAt: true,
      createdAt: true,
      partner: { select: { name: true } },
      carrier: { select: { name: true } },
      freightAmount: true,
      fabricationContract: { select: { partner: { select: { name: true } } } },
      // Ảnh nhận hàng = chứng từ đính kèm phiếu.
      photos: { orderBy: { createdAt: "asc" as const }, select: { id: true } },
      lines: {
        orderBy: { sortOrder: "asc" },
        select: {
          id: true,
          orderLineId: true,
          documentQty: true,
          receivedQty: true,
          receiveReason: true,
          lengthMm: true,
          note: true,
          material: { select: { code: true, name: true, groupName: true, stockUnit: true } },
        },
      },
    },
  });

  const slipIds = slips.map((row) => row.id);
  const audits = slipIds.length
    ? await prisma.auditLog.findMany({
        where: { entityType: "phieu_kho", entityId: { in: slipIds }, action: { in: ["giao", "nhan"] } },
        orderBy: { createdAt: "asc" },
        select: { entityId: true, action: true, actorId: true },
      })
    : [];
  const shipperIds = [...new Set(slips.map((row) => row.shipperId).filter(Boolean))];
  const actorIds = [...new Set([...audits.map((row) => row.actorId), ...shipperIds])];
  const staff = actorIds.length
    ? await prisma.staff.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } })
    : [];
  const tenNhanVien = new Map(staff.map((row) => [row.id, row.name]));

  // Mỗi phiếu: lần giao đầu = người giao, lần nhận cuối = người nhận.
  const giaoBoi = new Map<string, string>();
  const nhanBoi = new Map<string, string>();
  for (const row of audits) {
    const ten = tenNhanVien.get(row.actorId) || "";
    if (row.action === "giao" && !giaoBoi.has(row.entityId)) giaoBoi.set(row.entityId, ten);
    if (row.action === "nhan") nhanBoi.set(row.entityId, ten);
  }

  return {
    orderId: order.id,
    orderCode: order.code,
    projectName: order.project.name,
    deliveries: slips.map((phieu) => {
      const workshopName = phieu.fabricationContract?.partner.name || "";
      const lines = phieu.lines.map((dong) => {
        const goc = dong.orderLineId ? dongDon.get(dong.orderLineId) : undefined;
        // Giá trị theo SL trên phiếu giao (documentQty).
        const amount = goc
          ? tienTheoSlGiao(order.kind, goc, dong.documentQty, order.vatMode, order.vatInline, order.vatTongDaTinh)
          : 0;
        return {
          id: dong.id,
          code: dong.material.code,
          name: dong.material.name,
          groupName: dong.material.groupName,
          unit: dong.note || dong.material.stockUnit,
          lengthMm: dong.lengthMm ?? 0,
          documentQty: dong.documentQty,
          receivedQty: dong.receivedQty,
          receiveReason: dong.receiveReason,
          amount,
        };
      });
      return {
        id: phieu.id,
        code: phieu.code,
        status: phieu.status,
        statusLabel: nhanTrangThaiPhieu(phieu.status),
        orderCode: order.code,
        occurredAt: (phieu.postedAt ?? phieu.createdAt).toISOString(),
        createdAt: phieu.createdAt.toISOString(),
        postedAt: phieu.postedAt?.toISOString() ?? "",
        expectedAt: phieu.expectedAt?.toISOString() ?? "",
        destinationLabel: nhanNoiNhan(phieu.toKind || "cong_trinh", order.project.name, workshopName),
        shipperName: phieu.shipperName || (phieu.shipperId && tenNhanVien.get(phieu.shipperId)) || giaoBoi.get(phieu.id) || "",
        receiverName: phieu.receiverName || nhanBoi.get(phieu.id) || "",
        supplierName: phieu.partner?.name || "",
        carrierName: phieu.carrier?.name || "",
        freightAmount: phieu.freightAmount === null ? null : Number(phieu.freightAmount),
        lineCount: lines.length,
        amount: lines.reduce((tong, dong) => tong + dong.amount, 0),
        photos: phieu.photos.map((anh) => ({
          id: anh.id,
          url: `/api/hien-truong/giao/${phieu.id}/anh/${anh.id}`,
        })),
        lines,
      };
    }),
  };
}
