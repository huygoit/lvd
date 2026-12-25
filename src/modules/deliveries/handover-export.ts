import type { User } from "@/shared/auth/types";
import { formatStockQty } from "@/shared/catalog/stock";
import { prisma } from "@/shared/db";
import { AppError } from "@/shared/errors";
import { assertAny, assertOwn } from "@/modules/system/access";
import { thayBienTrongChuoi } from "@/modules/contracts/template-scan";
import { docFixedTemplateBytes } from "@/modules/settings/fixed-templates";
import { formatCount } from "@/shared/lib/money";

const HO_SO = "mac-dinh";

export type HangBanGiao = {
  stt: number;
  ma_hang: string;
  ten_vat_tu: string;
  mau: string;
  so_luong: string;
  do_dai: string;
  khoi_luong: string;
  ghi_chu: string;
};

export type BanGiaoFormData = {
  slipId: string;
  projectId: string;
  fileStem: string;
  ben_giao_ten: string;
  loai_vat_tu: string;
  so_pxk: string;
  ngay_lap: string;
  ben_giao_dia_chi: string;
  ben_giao_dai_dien: string;
  ben_giao_chuc_vu: string;
  ben_giao_dien_thoai: string;
  ben_nhan_ten: string;
  ben_nhan_dia_chi: string;
  ben_nhan_dai_dien: string;
  ben_nhan_chuc_vu: string;
  ben_nhan_dien_thoai: string;
  can_cu: string;
  cong_trinh: string;
  goi_thau: string;
  noi_dung_ban_giao: string;
  sai_lech: string;
  so_ban: string;
  so_ban_moi_ben: string;
  nguoi_ky_giao: string;
  nguoi_ky_nhan: string;
  hang: HangBanGiao[];
  tong_so_luong: string;
};

function chuoi(value: unknown, duPhong = "") {
  const text = String(value ?? "").trim();
  return text || duPhong;
}

function ngayVanBan(ymdOrIso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymdOrIso);
  if (!m) {
    const d = new Date(ymdOrIso);
    if (Number.isNaN(d.getTime())) return "Ngày …… tháng …… năm ……";
    return `Ngày ${String(d.getDate()).padStart(2, "0")} tháng ${String(d.getMonth() + 1).padStart(2, "0")} năm ${d.getFullYear()}`;
  }
  return `Ngày ${m[3]} tháng ${m[2]} năm ${m[1]}`;
}

function metTuMm(mm: number) {
  if (!mm || mm <= 0) return "";
  const m = Math.round(mm / 10) / 100;
  return String(m).replace(".", ",");
}

/**
 * Đổ dữ liệu biên bản bàn giao vật tư từ phiếu giao hàng.
 * Nguồn mẫu: templates/giao-hang/mau-ban-giao-vat-tu.xlsx
 */
const projectSelect = {
  id: true,
  code: true,
  name: true,
  location: true,
  bidPackage: true,
  ownerId: true,
  customer: {
    select: {
      name: true,
      address: true,
      phone: true,
      representativeName: true,
      representativeTitle: true,
    },
  },
} as const;

export async function layDuLieuBienBanBanGiao(user: User, projectId: string, slipId: string): Promise<BanGiaoFormData> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: projectSelect,
  });
  if (!project) throw new AppError("Không tìm thấy công trình.", 404);
  assertOwn(user, "projects.view", "projects.view.assigned", project.ownerId);
  return dungBienBan(project, slipId, projectId);
}

/** Biên bản phiếu giao từ kho: có công trình hoặc trả nhà cung cấp. */
export async function layDuLieuBienBanKho(user: User, slipId: string): Promise<BanGiaoFormData> {
  assertAny(user, ["inventory.view"]);
  const slip = await prisma.stockSlip.findFirst({
    where: { id: slipId, kind: "giao_hang", fromKind: "kho" },
    select: { id: true, projectId: true },
  });
  if (!slip) throw new AppError("Không tìm thấy phiếu giao hàng.", 404);
  const project = slip.projectId
    ? await prisma.project.findUnique({ where: { id: slip.projectId }, select: projectSelect })
    : null;
  if (slip.projectId && !project) throw new AppError("Không tìm thấy công trình.", 404);
  return dungBienBan(project, slipId, slip.projectId ?? "");
}

async function dungBienBan(
  project: {
    id: string;
    code: string;
    name: string;
    location: string;
    bidPackage: string;
    ownerId: string;
    customer: {
      name: string;
      address: string;
      phone: string;
      representativeName: string;
      representativeTitle: string;
    };
  } | null,
  slipId: string,
  projectId: string,
): Promise<BanGiaoFormData> {
  const slip = await prisma.stockSlip.findFirst({
    where: projectId ? { id: slipId, projectId, kind: "giao_hang" } : { id: slipId, kind: "giao_hang", fromKind: "kho" },
    select: {
      id: true,
      code: true,
      status: true,
      toKind: true,
      toRef: true,
      note: true,
      freightAmount: true,
      shipperId: true,
      shipperName: true,
      shipperPhone: true,
      shipperTitle: true,
      receiverName: true,
      receiverPhone: true,
      receiverTitle: true,
      postedAt: true,
      createdAt: true,
      carrier: { select: { name: true, phone: true } },
      partner: { select: { name: true, address: true, phone: true, representativeName: true, representativeTitle: true } },
      order: { select: { code: true, kind: true } },
      fabricationContract: {
        select: {
          code: true,
          name: true,
          partner: {
            select: {
              name: true,
              address: true,
              phone: true,
              representativeName: true,
              representativeTitle: true,
              contacts: {
                where: { isPrimary: true },
                take: 1,
                select: { name: true, title: true, phone: true },
              },
            },
          },
        },
      },
      lines: {
        orderBy: { sortOrder: "asc" },
        select: {
          documentQty: true,
          receivedQty: true,
          receiveReason: true,
          lengthMm: true,
          note: true,
          material: { select: { code: true, name: true, groupName: true, stockUnit: true, color: true } },
          orderLineId: true,
        },
      },
    },
  });
  if (!slip) throw new AppError("Không tìm thấy phiếu giao hàng.", 404);

  const [profile, audits, shipper] = await Promise.all([
    prisma.companyProfile.findUnique({
      where: { id: HO_SO },
      select: {
        name: true,
        address: true,
        contactAddress: true,
        phone: true,
        representativeName: true,
        representativeTitle: true,
        fieldLine: true,
      },
    }),
    prisma.auditLog.findMany({
      where: { entityType: "phieu_kho", entityId: slip.id, action: { in: ["giao", "nhan"] } },
      orderBy: { createdAt: "asc" },
      select: { action: true, actorId: true },
    }),
    slip.shipperId
      ? prisma.staff.findFirst({
          where: { id: slip.shipperId },
          select: { name: true, phone: true, position: { select: { name: true } } },
        })
      : Promise.resolve(null),
  ]);

  const actorIds = [...new Set(audits.map((a) => a.actorId))];
  const staff = actorIds.length
    ? await prisma.staff.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } })
    : [];
  const tenNv = new Map(staff.map((s) => [s.id, s.name]));
  let nguoiGiaoNhatKy = "";
  let nguoiNhan = "";
  for (const a of audits) {
    const ten = tenNv.get(a.actorId) || "";
    if (a.action === "giao" && !nguoiGiaoNhatKy) nguoiGiaoNhatKy = ten;
    if (a.action === "nhan") nguoiNhan = ten;
  }
  // Người giao đã chọn trên phiếu → đại diện bên giao + ký biên bản.
  const nguoiGiao = chuoi(slip.shipperName, chuoi(shipper?.name, nguoiGiaoNhatKy));
  const chucVuGiao = chuoi(slip.shipperTitle, chuoi(shipper?.position?.name));
  const dienThoaiGiao = chuoi(slip.shipperPhone, shipper?.phone);
  // Người nhận đã chọn trên form → đại diện bên nhận + ký biên bản.
  const nguoiNhanPhieu = chuoi(slip.receiverName);

  const toKind = slip.toKind || "cong_trinh";
  const fabPartner = slip.fabricationContract?.partner;
  const contact = fabPartner?.contacts[0];

  let benNhanTen = project?.customer.name ?? "";
  let benNhanDiaChi = project?.customer.address || project?.location || "";
  let benNhanDaiDien = project?.customer.representativeName ?? "";
  let benNhanChucVu = project?.customer.representativeTitle ?? "";
  let benNhanDienThoai = project?.customer.phone ?? "";

  if (toKind === "xuong" && fabPartner) {
    benNhanTen = fabPartner.name;
    benNhanDiaChi = fabPartner.address || "";
    benNhanDaiDien = contact?.name || fabPartner.representativeName || "";
    benNhanChucVu = contact?.title || fabPartner.representativeTitle || "";
    benNhanDienThoai = contact?.phone || fabPartner.phone || "";
  } else if (toKind === "kho") {
    benNhanTen = chuoi(profile?.name, "Kho công ty");
    benNhanDiaChi = chuoi(profile?.contactAddress || profile?.address);
    benNhanDaiDien = chuoi(profile?.representativeName);
    benNhanChucVu = chuoi(profile?.representativeTitle);
    benNhanDienThoai = chuoi(profile?.phone);
  } else if (toKind === "ncc") {
    benNhanTen = chuoi(slip.partner?.name);
    benNhanDiaChi = chuoi(slip.partner?.address);
    benNhanDaiDien = chuoi(slip.partner?.representativeName);
    benNhanChucVu = chuoi(slip.partner?.representativeTitle);
    benNhanDienThoai = chuoi(slip.partner?.phone);
  } else if (toKind === "cong_trinh" && project) {
    // Đến công trình: bên nhận là đội thi công, không lấy đại diện khách hàng.
    benNhanTen = project.name;
    benNhanDiaChi = project.location || project.customer.address || "";
    benNhanDaiDien = "";
    benNhanChucVu = "";
    benNhanDienThoai = "";
  }
  if (nguoiNhanPhieu) {
    benNhanDaiDien = nguoiNhanPhieu;
    benNhanChucVu = chuoi(slip.receiverTitle);
    benNhanDienThoai = chuoi(slip.receiverPhone);
  }

  const hangHoaKhac = !slip.order && Boolean(chuoi(slip.note));
  const loaiVatTu = hangHoaKhac
    ? "Hàng hóa vận chuyển"
    : slip.order?.kind === "nhom"
      ? "Vật tư nhôm / thanh"
      : slip.lines[0]?.material.groupName
        ? `Vật tư ${slip.lines[0].material.groupName}`
        : chuoi(profile?.fieldLine, "Vật tư / hàng hóa vận chuyển");

  const doiTacXe = chuoi(slip.carrier?.name);
  const cuocXe =
    slip.freightAmount === null || slip.freightAmount === undefined ? "" : formatCount(Number(slip.freightAmount));
  const dongVanTai = [
    doiTacXe ? `Đối tác vận tải: ${doiTacXe}` : "",
    slip.carrier?.phone ? `ĐT xe: ${slip.carrier.phone}` : "",
    cuocXe ? `Cước vận chuyển: ${cuocXe} đồng` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  const canCu = [
    slip.order && project
      ? `Đơn đặt hàng ${slip.order.code} · Công trình ${project.code}`
      : slip.fabricationContract
        ? `Hợp đồng gia công ${slip.fabricationContract.code}${slip.fabricationContract.name ? ` — ${slip.fabricationContract.name}` : ""}`
        : hangHoaKhac && project
          ? `Phiếu giao hàng hóa vận chuyển ${slip.code} · Công trình ${project.code}`
          : toKind === "ncc"
            ? `Phiếu trả nhà cung cấp ${slip.code}`
            : project
              ? `Phiếu giao hàng ${slip.code} · Công trình ${project.code}`
              : `Phiếu giao hàng ${slip.code}`,
    dongVanTai,
  ]
    .filter(Boolean)
    .join(". ");

  let hang: HangBanGiao[] = slip.lines.map((dong, index) => {
    const slGiao = formatStockQty(dong.documentQty);
    const slNhan = slip.status === "da_nhan" ? formatStockQty(dong.receivedQty) : "";
    const lech =
      slip.status === "da_nhan" && dong.receivedQty !== dong.documentQty
        ? `Giao ${slGiao} / nhận ${slNhan}`
        : "";
    return {
      stt: index + 1,
      ma_hang: dong.material.code,
      ten_vat_tu: dong.material.name,
      mau: chuoi(dong.material.color),
      so_luong: slGiao,
      do_dai: metTuMm(dong.lengthMm ?? 0),
      khoi_luong: "",
      ghi_chu: chuoi(dong.note || lech || dong.material.stockUnit),
    };
  });

  // Hàng hóa khác (không gắn đơn): đưa nội dung vận chuyển vào bảng để biên bản không trống.
  if (hang.length === 0 && hangHoaKhac) {
    hang = [
      {
        stt: 1,
        ma_hang: "HH-VC",
        ten_vat_tu: chuoi(slip.note),
        mau: "",
        so_luong: "1",
        do_dai: "",
        khoi_luong: "",
        ghi_chu: dongVanTai || "Hàng hóa vận chuyển",
      },
    ];
  }

  // Ghi nhận sai lệch số lượng nhận.
  const saiLechDong = slip.lines
    .filter((d) => slip.status === "da_nhan" && d.receivedQty !== d.documentQty)
    .map((d) => {
      const dong = `${d.material.code}: giao ${formatStockQty(d.documentQty)}, nhận ${formatStockQty(d.receivedQty)}`;
      return d.receiveReason ? `${dong} — ${d.receiveReason}` : dong;
    });
  const saiLech = saiLechDong.length
    ? saiLechDong.join("; ")
    : slip.status === "da_nhan"
      ? "Không có sai lệch."
      : "Chưa xác nhận nhận hàng.";

  const ngayGoc = (slip.postedAt ?? slip.createdAt).toISOString();
  const noiDung = hangHoaKhac
    ? [
        `Bên giao bàn giao, bên nhận tiếp nhận hàng hóa vận chuyển theo phiếu ${slip.code}.`,
        chuoi(slip.note) ? `Nội dung hàng hóa: ${chuoi(slip.note)}.` : "",
        dongVanTai ? `${dongVanTai}.` : "",
      ]
        .filter(Boolean)
        .join(" ")
    : [
        chuoi(slip.note) ||
          (toKind === "ncc"
            ? `Bên giao bàn giao, bên nhận tiếp nhận hàng trả theo phiếu ${slip.code}.`
            : project
              ? `Bên giao bàn giao, bên nhận tiếp nhận vật tư theo phiếu ${slip.code}, phục vụ công trình ${project.name}.`
              : `Bên giao bàn giao, bên nhận tiếp nhận vật tư theo phiếu ${slip.code}.`),
        dongVanTai ? `${dongVanTai}.` : "",
      ]
        .filter(Boolean)
        .join(" ");

  return {
    slipId: slip.id,
    projectId: project?.id ?? "",
    fileStem: `${slip.code}-bien-ban-ban-giao`.replace(/[^\w.-]+/g, "_"),
    ben_giao_ten: chuoi(profile?.name, "CÔNG TY TNHH LIÊN VIỆT DOOR"),
    loai_vat_tu: loaiVatTu,
    so_pxk: slip.code,
    ngay_lap: ngayVanBan(ngayGoc),
    ben_giao_dia_chi: chuoi(profile?.address || profile?.contactAddress, "…………………………"),
    // Đại diện bên giao = người giao trên phiếu.
    // Chức vụ lấy từ chức danh nhân viên đó — không fallback Giám đốc hồ sơ công ty.
    ben_giao_dai_dien: chuoi(nguoiGiao, "…………………………"),
    ben_giao_chuc_vu: chuoi(chucVuGiao, "…………………………"),
    ben_giao_dien_thoai: chuoi(dienThoaiGiao, "…………………………"),
    ben_nhan_ten: chuoi(benNhanTen, "…………………………"),
    ben_nhan_dia_chi: chuoi(benNhanDiaChi, "…………………………"),
    ben_nhan_dai_dien: chuoi(nguoiNhanPhieu || benNhanDaiDien || nguoiNhan, "…………………………"),
    ben_nhan_chuc_vu: chuoi(benNhanChucVu, "…………………………"),
    ben_nhan_dien_thoai: chuoi(benNhanDienThoai, "…………………………"),
    can_cu: canCu,
    cong_trinh: project ? [project.name, project.location].filter(Boolean).join(" — ") || project.code : "…………………………",
    goi_thau: chuoi(project?.bidPackage, "…………………………"),
    noi_dung_ban_giao: noiDung,
    sai_lech: saiLech,
    so_ban: "02",
    so_ban_moi_ben: "01",
    nguoi_ky_giao: chuoi(nguoiGiao, "…………………………"),
    nguoi_ky_nhan: chuoi(nguoiNhanPhieu || nguoiNhan || benNhanDaiDien, "…………………………"),
    hang,
    // Cộng số lượng các dòng, không đếm số dòng.
    tong_so_luong: hangHoaKhac && slip.lines.length === 0
      ? "1"
      : formatStockQty(slip.lines.reduce((tong, dong) => tong + dong.documentQty, 0)),
  };
}

function mapBien(data: BanGiaoFormData): Record<string, string> {
  return {
    ben_giao_ten: data.ben_giao_ten,
    loai_vat_tu: data.loai_vat_tu,
    so_pxk: data.so_pxk,
    ngay_lap: data.ngay_lap,
    ben_giao_dia_chi: data.ben_giao_dia_chi,
    ben_giao_dai_dien: data.ben_giao_dai_dien,
    ben_giao_chuc_vu: data.ben_giao_chuc_vu,
    ben_giao_dien_thoai: data.ben_giao_dien_thoai,
    ben_nhan_ten: data.ben_nhan_ten,
    ben_nhan_dia_chi: data.ben_nhan_dia_chi,
    ben_nhan_dai_dien: data.ben_nhan_dai_dien,
    ben_nhan_chuc_vu: data.ben_nhan_chuc_vu,
    ben_nhan_dien_thoai: data.ben_nhan_dien_thoai,
    can_cu: data.can_cu,
    cong_trinh: data.cong_trinh,
    goi_thau: data.goi_thau,
    noi_dung_ban_giao: data.noi_dung_ban_giao,
    sai_lech: data.sai_lech,
    so_ban: data.so_ban,
    so_ban_moi_ben: data.so_ban_moi_ben,
    nguoi_ky_giao: data.nguoi_ky_giao,
    nguoi_ky_nhan: data.nguoi_ky_nhan,
    bang_vat_tu: "",
  };
}

/** Xuất Excel biên bản từ mẫu (Cài đặt biểu mẫu) + bảng vật tư. */
export async function xuatExcelBienBanBanGiao(user: User, projectId: string, slipId: string) {
  const data = await layDuLieuBienBanBanGiao(user, projectId, slipId);
  const mau = await docFixedTemplateBytes("ban-giao-vat-tu");

  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (wb.xlsx as any).load(mau.bytes);
  const ws = wb.worksheets[0];
  if (!ws) throw new AppError("File mẫu biên bản không có sheet.", 500);

  const values = mapBien(data);

  // Tìm dòng neo {{bang_vat_tu}}.
  let hangNeo = 0;
  ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    row.eachCell({ includeEmpty: false }, (cell) => {
      const raw = String(cell.value ?? "");
      if (raw.includes("{{bang_vat_tu}}")) hangNeo = rowNumber;
    });
  });
  if (!hangNeo) throw new AppError("Mẫu thiếu neo {{bang_vat_tu}}.", 500);

  // Đổ biến chữ (trừ bảng).
  ws.eachRow({ includeEmpty: false }, (row) => {
    row.eachCell({ includeEmpty: false }, (cell) => {
      const raw = String(cell.value ?? "");
      if (!raw.includes("{{") || raw.includes("{{bang_vat_tu}}")) return;
      cell.value = thayBienTrongChuoi(raw, values);
    });
  });

  const soDongBang = 1 + Math.max(data.hang.length, 1) + 1; // header + dòng + tổng
  if (soDongBang > 1) ws.spliceRows(hangNeo + 1, 0, ...Array.from({ length: soDongBang - 1 }, () => []));

  const headers = ["STT", "Mã hàng", "Tên / quy cách vật tư", "Màu", "Số lượng", "Độ dài (m)", "KL (kg)", "Ghi chú"];
  const border = {
    top: { style: "thin" as const },
    left: { style: "thin" as const },
    bottom: { style: "thin" as const },
    right: { style: "thin" as const },
  };

  const ghiHang = (r: number, cols: string[], dam = false) => {
    cols.forEach((text, i) => {
      const cell = ws.getCell(r, i + 1);
      cell.value = text;
      cell.border = border;
      cell.font = { name: "Times New Roman", size: 10, bold: dam };
      cell.alignment = {
        vertical: "middle",
        horizontal: i === 0 || i >= 4 ? "center" : "left",
        wrapText: true,
      };
    });
  };

  ghiHang(hangNeo, headers, true);
  if (data.hang.length === 0) {
    ghiHang(hangNeo + 1, ["", "", "(Không có dòng vật tư — xem nội dung phiếu)", "", "", "", "", ""]);
  } else {
    data.hang.forEach((dong, i) => {
      ghiHang(hangNeo + 1 + i, [
        String(dong.stt),
        dong.ma_hang,
        dong.ten_vat_tu,
        dong.mau || "—",
        dong.so_luong,
        dong.do_dai || "—",
        dong.khoi_luong || "—",
        dong.ghi_chu || "",
      ]);
    });
  }
  const hangTong = hangNeo + 1 + Math.max(data.hang.length, 1);
  ghiHang(hangTong, ["", "", "TỔNG CỘNG", "", data.tong_so_luong, "", "", ""], true);

  const out = Buffer.from(await wb.xlsx.writeBuffer());
  return { bytes: out, fileName: `${data.fileStem}.xlsx`, data };
}
