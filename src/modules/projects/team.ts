import type { User } from "@/shared/auth/types";
import { prisma } from "@/shared/db";
import { AppError } from "@/shared/errors";
import { isYmd, todayYmd } from "@/shared/lib/dates";
import { writeAudit } from "@/modules/system/audit";
import { assertAny, assertOwn } from "@/modules/system/access";

export const teamRoleLabel = {
  doi_truong: "Đội trưởng",
  tho: "Thợ",
  phu_viec: "Phụ việc",
  doi_khoan: "Đội khoán",
} as const;

export type TeamRole = keyof typeof teamRoleLabel;
export type TeamKind = "noi_bo" | "khoan";

type TeamInput = {
  id?: unknown;
  kind?: unknown;
  staffId?: unknown;
  partnerId?: unknown;
  role?: unknown;
  startedOn?: unknown;
  endedOn?: unknown;
  note?: unknown;
};

function text(value: unknown) {
  return String(value ?? "").trim();
}

async function visibleProject(user: User, projectId: string) {
  const project = await prisma.project.findUnique({ where: { id: projectId }, select: { id: true, code: true, ownerId: true } });
  if (!project) throw new AppError("Không tìm thấy công trình.", 404);
  assertOwn(user, "projects.view", "projects.view.assigned", project.ownerId);
  return project;
}

function dangLam(endedOn: string, today: string) {
  return !endedOn || endedOn >= today;
}

async function present(projectId: string) {
  const rows = await prisma.projectTeamMember.findMany({
    where: { projectId },
    orderBy: { sortOrder: "asc" },
    include: {
      staff: { select: { id: true, name: true, phone: true, active: true } },
      partner: { select: { id: true, code: true, name: true, phone: true, status: true } },
    },
  });
  const staffIds = new Set(rows.map((row) => row.staffId).filter((id): id is string => Boolean(id)));
  const partnerIds = new Set(rows.map((row) => row.partnerId).filter((id): id is string => Boolean(id)));
  const [staff, partners] = await Promise.all([
    prisma.staff.findMany({
      where: { OR: [{ active: true }, { id: { in: [...staffIds] } }] },
      select: { id: true, name: true, phone: true },
      orderBy: { name: "asc" },
    }),
    prisma.partner.findMany({
      where: {
        OR: [
          { status: "dang_dung", roles: { some: { role: "khoan_nhan_cong" } } },
          { id: { in: [...partnerIds] } },
        ],
      },
      select: { id: true, code: true, name: true, phone: true },
      orderBy: { name: "asc" },
    }),
  ]);
  return {
    members: rows.map((row) => ({
      id: row.id,
      kind: row.kind as TeamKind,
      staffId: row.staffId ?? "",
      partnerId: row.partnerId ?? "",
      name: row.kind === "khoan" ? row.partner?.name ?? "" : row.staff?.name ?? "",
      phone: row.kind === "khoan" ? row.partner?.phone ?? "" : row.staff?.phone ?? "",
      role: row.role as TeamRole,
      roleLabel: teamRoleLabel[row.role as TeamRole] ?? row.role,
      startedOn: row.startedOn,
      endedOn: row.endedOn,
      note: row.note,
    })),
    staff,
    partners,
  };
}

export async function listProjectTeam(user: User, projectId: string) {
  await visibleProject(user, projectId);
  return present(projectId);
}

function cleanDate(value: unknown, label: string) {
  const raw = text(value);
  if (!raw) return "";
  if (!isYmd(raw)) throw new AppError(`${label} không hợp lệ.`, 400);
  return raw;
}

export async function replaceProjectTeam(user: User, projectId: string, input: unknown) {
  assertAny(user, ["projects.update", "projects.create"]);
  const project = await visibleProject(user, projectId);
  if (!Array.isArray(input)) throw new AppError("Cần gửi danh sách team thi công.", 400);
  const today = todayYmd(new Date());
  const staffIds = new Set<string>();
  const partnerIds = new Set<string>();
  let leaders = 0;
  const rows = input.map((raw, index) => {
    const item = (raw ?? {}) as TeamInput;
    const kind = text(item.kind) === "khoan" ? "khoan" : "noi_bo";
    const startedOn = cleanDate(item.startedOn, "Ngày vào");
    const endedOn = cleanDate(item.endedOn, "Ngày ra");
    if (startedOn && endedOn && endedOn < startedOn) throw new AppError("Ngày ra không được trước ngày vào.", 400);
    const note = text(item.note).slice(0, 300);
    if (kind === "khoan") {
      const partnerId = text(item.partnerId);
      if (!partnerId) throw new AppError(`Dòng ${index + 1}: chọn đội khoán.`, 400);
      if (partnerIds.has(partnerId)) throw new AppError("Một đội khoán chỉ gắn một lần trên công trình.", 400);
      partnerIds.add(partnerId);
      return { kind, staffId: null, partnerId, role: "doi_khoan", startedOn, endedOn, note, sortOrder: index + 1 };
    }
    const staffId = text(item.staffId);
    if (!staffId) throw new AppError(`Dòng ${index + 1}: chọn nhân viên.`, 400);
    if (staffIds.has(staffId)) throw new AppError("Một nhân viên chỉ có một dòng trên công trình.", 400);
    staffIds.add(staffId);
    const role = text(item.role);
    if (role !== "doi_truong" && role !== "tho" && role !== "phu_viec") throw new AppError(`Dòng ${index + 1}: chọn vai trò.`, 400);
    if (role === "doi_truong" && dangLam(endedOn, today)) leaders += 1;
    return { kind, staffId, partnerId: null, role, startedOn, endedOn, note, sortOrder: index + 1 };
  });
  if (leaders > 1) throw new AppError("Mỗi công trình chỉ có một đội trưởng đang làm.", 400);

  const dangCo = await prisma.projectTeamMember.findMany({
    where: { projectId: project.id },
    select: { staffId: true, partnerId: true },
  });
  const staffCu = new Set(dangCo.map((row) => row.staffId).filter((id): id is string => Boolean(id)));
  const partnerCu = new Set(dangCo.map((row) => row.partnerId).filter((id): id is string => Boolean(id)));

  if (staffIds.size > 0) {
    const staff = await prisma.staff.findMany({ where: { id: { in: [...staffIds] } }, select: { id: true, active: true, name: true } });
    if (staff.length !== staffIds.size) throw new AppError("Có nhân viên không còn trong danh sách.", 400);
    const nghi = staff.find((item) => !item.active && !staffCu.has(item.id));
    if (nghi) throw new AppError(`${nghi.name} đã ngừng làm, không thêm vào team.`, 400);
  }
  if (partnerIds.size > 0) {
    const partners = await prisma.partner.findMany({
      where: { id: { in: [...partnerIds] } },
      select: { id: true, name: true, status: true, roles: { select: { role: true } } },
    });
    if (partners.length !== partnerIds.size) throw new AppError("Có đội khoán không còn trong danh sách.", 400);
    const sai = partners.find((item) => {
      if (partnerCu.has(item.id)) return false;
      return item.status !== "dang_dung" || !item.roles.some((role) => role.role === "khoan_nhan_cong");
    });
    if (sai) throw new AppError(`${sai.name} chưa phải đối tác khoán nhân công đang dùng.`, 400);
  }

  await prisma.$transaction(async (tx) => {
    await tx.projectTeamMember.deleteMany({ where: { projectId: project.id } });
    if (rows.length > 0) {
      await tx.projectTeamMember.createMany({
        data: rows.map((row) => ({ ...row, projectId: project.id })),
      });
    }
    await writeAudit(tx, user.id, "sua", "cong_trinh", project.id, `Lưu team thi công ${project.code}`);
  });
  return present(project.id);
}
