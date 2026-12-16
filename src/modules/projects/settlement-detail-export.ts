import type ExcelJS from "exceljs";
import type { User } from "@/shared/auth/types";
import { prisma } from "@/shared/db";
import { AppError } from "@/shared/errors";
import { assertOwn } from "@/modules/system/access";
import { thayBienTrongChuoi } from "@/modules/contracts/template-scan";
import { chuanNoiDungHopDong } from "@/modules/contracts/document";
import { laDotTamUng, tienDotDaThu } from "@/modules/contracts/payments";
import { docFixedTemplateBytes } from "@/modules/settings/fixed-templates";
import { listSettlement } from "@/modules/projects/settlement";
import { hangMucAmount } from "@/modules/projects/item-fields";
import { normalizeAccessories, priceItem, sumAccessories, type AccessoryInput } from "@/modules/quotations/calc";
import { formatCount } from "@/shared/lib/money";
import { readVnd } from "@/shared/lib/vnd-words";
import { todayYmd } from "@/shared/lib/dates";

const HO_SO = "mac-dinh";

type DongBang = {
  kind: "item" | "nhom";
  name: string;
  unit: string;
  widthMm: number | null;
  heightMm: number | null;
  quantity: number;
  unitPrice: number;
  accessoryAmount: number;
  amount: number;
  note: string;
};

export type ChiTietQuyetToanData = {
  projectId: string;
  fileStem: string;
  hang: DongBang[];
  tongTruocThue: number;
  vat: number | null;
  tongSauThue: number | null;
};

function chuoi(value: unknown, duPhong = "") {
  const text = String(value ?? "").trim();
  return text || duPhong;
}

function ngayVanBan(ymd: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd);
  if (!m) return "Đà Nẵng, ngày …… tháng …… năm ……";
  return `Đà Nẵng, ngày ${m[3]} tháng ${m[2]} năm ${m[1]}`;
}

function tinhDongTuHang(row: {
  kind: string;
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
}): DongBang {
  const accessories = normalizeAccessories(row.accessories);
  const kind = row.kind === "nhom" ? "nhom" : "item";
  const tien = phuKienVaTien({
    kind,
    name: row.name,
    unit: row.unit,
    widthMm: row.widthMm,
    heightMm: row.heightMm,
    quantity: row.quantity,
    quantityMilli: row.quantityMilli,
    unitPrice: row.unitPrice,
    accessories,
  });
  const ten = row.spec?.trim() ? `${row.name} — ${row.spec}` : row.name;
  return {
    kind,
    name: ten,
    unit: row.unit || "bộ",
    widthMm: row.widthMm,
    heightMm: row.heightMm,
    quantity: row.quantity,
    unitPrice: row.unitPrice,
    accessoryAmount: tien.accessoryAmount,
    amount: tien.amount,
    note: row.note,
  };
}

function phuKienVaTien(row: {
  kind: string;
  name: string;
  spec?: string;
  unit: string;
  widthMm: number | null;
  heightMm: number | null;
  quantity: number;
  quantityMilli: number;
  unitPrice: number;
  accessories: AccessoryInput[];
}): { amount: number; accessoryAmount: number } {
  if (row.kind === "nhom") return { amount: 0, accessoryAmount: 0 };
  try {
    const areaM2 = row.quantityMilli > 0 ? row.quantityMilli / 1000 : null;
    const priced = priceItem({
      name: row.name,
      quantity: row.quantity > 0 ? row.quantity : 1,
      mainUnitPrice: row.unitPrice,
      widthMm: areaM2 != null && areaM2 > 0 ? null : row.widthMm,
      heightMm: areaM2 != null && areaM2 > 0 ? null : row.heightMm,
      areaOverride: areaM2,
      accessories: row.accessories,
    });
    return { amount: priced.pretax, accessoryAmount: priced.accessoryAmount };
  } catch {
    const accessoryAmount = sumAccessories(row.accessories);
    return {
      amount: hangMucAmount(row.unitPrice, row.quantityMilli) + accessoryAmount,
      accessoryAmount,
    };
  }
}

/** Ưu tiên bảng quyết toán; trống thì lấy hạng mục công trình. */
async function layDongBang(user: User, projectId: string): Promise<ChiTietQuyetToanData> {
  const bang = await listSettlement(user, projectId);
  let hang: DongBang[] = [];

  if (bang.lines.length > 0) {
    hang = bang.lines.map((row) => {
      const tien = phuKienVaTien({
        kind: row.kind,
        name: row.name,
        spec: row.spec,
        unit: row.unit,
        widthMm: row.widthMm,
        heightMm: row.heightMm,
        quantity: row.quantity,
        quantityMilli: row.quantityMilli,
        unitPrice: row.unitPrice,
        accessories: row.accessories,
      });
      return {
        kind: row.kind === "nhom" ? ("nhom" as const) : ("item" as const),
        name: row.spec?.trim() ? `${row.name} — ${row.spec}` : row.name,
        unit: row.unit,
        widthMm: row.widthMm,
        heightMm: row.heightMm,
        quantity: row.quantity,
        unitPrice: row.unitPrice,
        accessoryAmount: tien.accessoryAmount,
        amount: row.amount || tien.amount,
        note: row.note,
      };
    });
  } else {
    const items = await prisma.projectItem.findMany({
      where: { projectId },
      orderBy: { sortOrder: "asc" },
    });
    hang = items.map((row) => tinhDongTuHang(row));
  }

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, code: true, name: true },
  });
  if (!project) throw new AppError("Không tìm thấy công trình.", 404);

  const ma = chuoi(project.code, project.id.slice(0, 8));
  return {
    projectId,
    fileStem: `Chi-tiet-quyet-toan-${ma}`,
    hang,
    tongTruocThue: bang.lines.length > 0 ? bang.tongTruocThue : hang.reduce((s, r) => s + r.amount, 0),
    vat: bang.vat,
    tongSauThue: bang.tongSauThue,
  };
}

const VIEN_MANH = { style: "thin" as const, color: { argb: "FF808080" } };
const VIEN = { top: VIEN_MANH, left: VIEN_MANH, bottom: VIEN_MANH, right: VIEN_MANH };
const NEN_NHOM = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FFF2F2F2" } };
const NEN_TONG = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FFFFF2CC" } };
/** Căn lề từng cột: STT, nội dung, ĐVT, rộng, cao, SL, ĐG cửa, ĐG PK, thành tiền, ghi chú. */
const CAN_COT: ExcelJS.Alignment["horizontal"][] = [
  "center", "left", "center", "right", "right", "center", "right", "right", "right", "left",
];
/** Số ký tự vừa một dòng ở cột Nội dung (rộng 40) và Ghi chú (rộng 20). */
const KY_TU_DONG_B = 44;
const KY_TU_DONG_J = 22;

function kieuO(cell: ExcelJS.Cell, col: number, bold = false) {
  cell.font = { name: "Times New Roman", size: 11, bold };
  cell.border = VIEN;
  cell.alignment = { horizontal: CAN_COT[col - 1], vertical: "middle", wrapText: true };
}

function ghiSo(cell: ExcelJS.Cell, value: number | null) {
  if (value == null || value === 0) return;
  cell.value = value;
  cell.numFmt = "#,##0";
}

function soDongChu(text: string, kyTuMoiDong: number) {
  return text.split("\n").reduce((s, doan) => s + Math.max(1, Math.ceil(doan.length / kyTuMoiDong)), 0);
}

function chieuCaoDong(ten: string, ghiChu: string) {
  const soDong = Math.max(soDongChu(ten, KY_TU_DONG_B), soDongChu(ghiChu, KY_TU_DONG_J));
  return Math.max(22, soDong * 15 + 6);
}

function soLaMa(n: number) {
  const bang: [number, string][] = [
    [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"],
  ];
  let con = n;
  let kq = "";
  for (const [gt, kyTu] of bang) {
    while (con >= gt) {
      kq += kyTu;
      con -= gt;
    }
  }
  return kq;
}

type Vung = { c1: string; r1: number; c2: string; r2: number };

function tachVung(range: string): Vung | null {
  const m = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(range);
  return m ? { c1: m[1], r1: Number(m[2]), c2: m[3], r2: Number(m[4]) } : null;
}

/** Chèn dòng nhưng giữ merge phía dưới — ExcelJS spliceRows tự làm rơi merge. */
function chenDongGiuMerge(ws: ExcelJS.Worksheet, sauDong: number, soDong: number) {
  if (soDong <= 0) return;
  const duoi = ((ws.model.merges ?? []) as string[])
    .map(tachVung)
    .filter((v): v is Vung => !!v && v.r1 > sauDong);
  for (const v of duoi) ws.unMergeCells(`${v.c1}${v.r1}:${v.c2}${v.r2}`);
  ws.spliceRows(sauDong + 1, 0, ...Array.from({ length: soDong }, () => []));
  for (const v of duoi) ws.mergeCells(`${v.c1}${v.r1 + soDong}:${v.c2}${v.r2 + soDong}`);
}

/** Dữ liệu + bản đồ biến chữ cho mẫu Excel. */
export async function layDuLieuChiTietQuyetToan(user: User, projectId: string) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      id: true,
      code: true,
      name: true,
      location: true,
      venture: true,
      bidPackage: true,
      ownerId: true,
      vatPercent: true,
      customer: {
        select: {
          code: true,
          name: true,
          address: true,
          invoiceAddress: true,
        },
      },
      contracts: {
        where: {
          OR: [{ signStatus: "da_ky" }, { effectStatus: "co_hieu_luc" }, { executionStatus: "dang_thuc_hien" }],
        },
        orderBy: { signedOn: "desc" },
        take: 1,
        select: { code: true, signedOn: true, contentJson: true },
      },
    },
  });
  if (!project) throw new AppError("Không tìm thấy công trình.", 404);
  assertOwn(user, "projects.view", "projects.view.assigned", project.ownerId);

  const payload = await layDongBang(user, projectId);
  if (payload.hang.length === 0) {
    throw new AppError("Chưa có dòng quyết toán hoặc hạng mục để in chi tiết.", 400);
  }

  const profile = await prisma.companyProfile.findUnique({
    where: { id: HO_SO },
    select: {
      name: true,
      address: true,
      contactAddress: true,
      taxCode: true,
      phone: true,
      email: true,
      representativeName: true,
    },
  });

  const hopDong = project.contracts[0];
  const content = hopDong ? chuanNoiDungHopDong(hopDong.contentJson) : null;
  const soHd = chuoi(content?.so_hd, hopDong?.code ?? "");
  const ngayHd = hopDong?.signedOn || todayYmd(new Date());

  const tongTruoc = payload.tongTruocThue;
  const vat =
    payload.vat != null
      ? payload.vat
      : project.vatPercent != null && project.vatPercent >= 0
        ? Math.round((tongTruoc * project.vatPercent) / 100)
        : null;
  const tongSau = payload.tongSauThue != null ? payload.tongSauThue : vat != null ? tongTruoc + vat : tongSauThueNull(tongTruoc, vat);

  const gtIn = tongSau ?? tongTruoc;

  const payments = await prisma.contractPayment.findMany({
    where: { status: "da_thu", contract: { projectId } },
    select: {
      name: true,
      formTemplate: true,
      amount: true,
      percent: true,
      contract: { select: { contentJson: true } },
    },
  });
  let daTamUng = 0;
  let daThanhToan = 0;
  for (const p of payments) {
    const noiDung = chuanNoiDungHopDong(p.contract.contentJson);
    const giaHopDong = Number(noiDung?.gia_tri_sau_thue || 0) || Number(noiDung?.gia_tri_truoc_thue || 0);
    const tien = tienDotDaThu(p, giaHopDong, gtIn);
    if (laDotTamUng(p.formTemplate, p.name)) daTamUng += tien;
    else daThanhToan += tien;
  }
  const conLai = Math.max(0, gtIn - daTamUng - daThanhToan);

  const maKh = chuoi(project.customer.code, "KH");
  const tenCt = [project.name, project.location].filter(Boolean).join(" tại ");
  const diaChiKhach = chuoi(project.customer.invoiceAddress, project.customer.address);

  const values: Record<string, string> = {
    ten_cong_ty: chuoi(profile?.name, "CÔNG TY TNHH LIÊN VIỆT DOOR"),
    dia_chi_cong_ty: chuoi(profile?.contactAddress || profile?.address, "07 Phước Hòa 2, P. Cẩm Lệ, TP. Đà Nẵng"),
    ngay_lap: ngayVanBan(ngayHd),
    dong_mst_dien_thoai: `MST: ${chuoi(profile?.taxCode, "0401511308")} – ĐT: ${chuoi(profile?.phone, "0945.698.468")}`,
    dong_email: `Email: ${chuoi(profile?.email, "lienvietdoor.co@gmail.com")}`,
    so_quyet_toan: `Số: QT-${maKh}/LVD${soHd ? ` (HĐ ${soHd})` : ""}`,
    kinh_gui: `Kính gửi: ${project.customer.name}`,
    dia_chi_khach: diaChiKhach ? `Địa chỉ: ${diaChiKhach}` : "",
    mo_ta_cong_trinh: `Công ty TNHH Liên Việt Door xin gửi đến Quý Công ty bảng chi tiết giá trị quyết toán: ${tenCt || project.name}.`,
    bang_chi_tiet_quyet_toan: "",
    bang_chu_gt_quyet_toan: readVnd(gtIn),
    dong_gt_quyet_toan: `- Giá trị quyết toán${vat != null ? " sau thuế" : " trước thuế"}: ${formatCount(gtIn)}`,
    dong_da_tam_ung: `- Đã tạm ứng: ${formatCount(daTamUng)}`,
    dong_da_thanh_toan: `- Đã thanh toán: ${formatCount(daThanhToan)}`,
    dong_con_lai_thanh_toan: `- Giá trị còn lại phải thanh toán: ${formatCount(conLai)}`,
    dai_dien_cong_ty: chuoi(profile?.representativeName, "Ông Trần Quang Dũng"),
  };

  return {
    payload,
    values,
    projectCode: project.code,
    tong: { truocThue: tongTruoc, vat, sauThue: tongSau, vatPercent: project.vatPercent },
  };
}

function tongSauThueNull(tongTruoc: number, vat: number | null) {
  if (vat == null) return null;
  return tongTruoc + vat;
}

/** Xuất Excel Chi tiết giá trị quyết toán. */
export async function xuatExcelChiTietQuyetToan(user: User, projectId: string) {
  const { payload, values, tong } = await layDuLieuChiTietQuyetToan(user, projectId);
  const mau = await docFixedTemplateBytes("chi-tiet-quyet-toan");

  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (wb.xlsx as any).load(mau.bytes);
  const ws = wb.worksheets[0];
  if (!ws) throw new AppError("File mẫu không có sheet.", 500);

  let hangNeo = 0;
  ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    row.eachCell({ includeEmpty: false }, (cell) => {
      const raw = String(cell.value ?? "");
      if (raw.includes("{{bang_chi_tiet_quyet_toan}}")) hangNeo = rowNumber;
    });
  });
  if (!hangNeo) throw new AppError("Mẫu thiếu neo {{bang_chi_tiet_quyet_toan}}.", 500);

  ws.eachRow({ includeEmpty: false }, (row) => {
    row.eachCell({ includeEmpty: false }, (cell) => {
      const raw = String(cell.value ?? "");
      if (!raw.includes("{{") || raw.includes("{{bang_chi_tiet_quyet_toan}}")) return;
      cell.value = thayBienTrongChuoi(raw, values);
    });
  });

  // Dòng tổng cuối bảng: trước thuế, (VAT, sau thuế nếu có thuế).
  const dongTong: { nhan: string; giaTri: number }[] = [{ nhan: "Cộng giá trị trước thuế", giaTri: tong.truocThue }];
  if (tong.vat != null) {
    const phanTram = tong.vatPercent != null ? ` (${tong.vatPercent}%)` : "";
    dongTong.push({ nhan: `Thuế GTGT${phanTram}`, giaTri: tong.vat });
    dongTong.push({ nhan: "Tổng giá trị quyết toán sau thuế", giaTri: tong.sauThue ?? tong.truocThue + tong.vat });
  }

  const tongSoDong = payload.hang.length + dongTong.length;
  const vungIn = tachVung(String(ws.pageSetup.printArea ?? ""));
  chenDongGiuMerge(ws, hangNeo, tongSoDong - 1);

  let stt = 0;
  let sttNhom = 0;
  payload.hang.forEach((dong, index) => {
    const r = hangNeo + index;
    const row = ws.getRow(r);
    for (let c = 1; c <= 10; c++) {
      ws.getCell(r, c).value = null;
      kieuO(ws.getCell(r, c), c, dong.kind === "nhom");
    }

    if (dong.kind === "nhom") {
      sttNhom += 1;
      ws.getCell(r, 1).value = soLaMa(sttNhom);
      ws.mergeCells(r, 2, r, 10);
      ws.getCell(r, 2).value = dong.name;
      for (let c = 1; c <= 10; c++) ws.getCell(r, c).fill = NEN_NHOM;
      row.height = chieuCaoDong(dong.name, "");
      return;
    }

    stt += 1;
    ws.getCell(r, 1).value = stt;
    ws.getCell(r, 2).value = dong.name;
    ws.getCell(r, 3).value = dong.unit;
    ghiSo(ws.getCell(r, 4), dong.widthMm);
    ghiSo(ws.getCell(r, 5), dong.heightMm);
    ghiSo(ws.getCell(r, 6), dong.quantity);
    ghiSo(ws.getCell(r, 7), dong.unitPrice);
    ghiSo(ws.getCell(r, 8), dong.accessoryAmount);
    ghiSo(ws.getCell(r, 9), dong.amount);
    // Ghi chú tự sinh khi chép từ báo giá chỉ chứa mã nội bộ, không in ra cho khách.
    const ghiChu = /^Từ báo giá \S+$/.test(dong.note?.trim() ?? "") ? "" : (dong.note ?? "");
    ws.getCell(r, 10).value = ghiChu || null;
    row.height = chieuCaoDong(dong.name, ghiChu);
  });

  dongTong.forEach((dong, index) => {
    const r = hangNeo + payload.hang.length + index;
    const laDongCuoi = index === dongTong.length - 1;
    for (let c = 1; c <= 10; c++) {
      ws.getCell(r, c).value = null;
      kieuO(ws.getCell(r, c), c, true);
      if (laDongCuoi) ws.getCell(r, c).fill = NEN_TONG;
    }
    ws.mergeCells(r, 1, r, 8);
    ws.getCell(r, 1).value = dong.nhan;
    ws.getCell(r, 1).alignment = { horizontal: "right", vertical: "middle" };
    ghiSo(ws.getCell(r, 9), dong.giaTri);
    ws.getRow(r).height = 22;
  });

  if (vungIn) {
    ws.pageSetup.printArea = `${vungIn.c1}${vungIn.r1}:${vungIn.c2}${vungIn.r2 + tongSoDong - 1}`;
  }

  const out = Buffer.from(await wb.xlsx.writeBuffer());
  return { bytes: out, fileName: `${payload.fileStem}.xlsx` };
}