/**
 * Xuất Excel đề nghị QT / biên bản QT–thanh lý từ công trình (tab Bảng quyết toán).
 */
import type { User } from "@/shared/auth/types";
import { prisma } from "@/shared/db";
import { AppError } from "@/shared/errors";
import { assertOwn } from "@/modules/system/access";
import { chuanNoiDungHopDong } from "@/modules/contracts/document";
import { laDotTamUng, tienDotDaThu } from "@/modules/contracts/payments";
import { doBienVaoWorkbook } from "@/modules/contracts/template-scan";
import { docFixedTemplateBytes } from "@/modules/settings/fixed-templates";
import { listSettlement } from "@/modules/projects/settlement";
import { formatCount } from "@/shared/lib/money";
import { readVnd } from "@/shared/lib/vnd-words";
import { todayYmd } from "@/shared/lib/dates";

const HO_SO = "mac-dinh";

function chuoi(value: unknown, duPhong = "") {
  const text = String(value ?? "").trim();
  return text || duPhong;
}

function tachNgay(ymd: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd);
  if (!m) return { ngay: "……", thang: "……", nam: "……", ymd: todayYmd(new Date()) };
  return { ngay: m[3], thang: m[2], nam: m[1], ymd: `${m[1]}-${m[2]}-${m[3]}` };
}

async function boCanhCongTrinh(user: User, projectId: string) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      id: true,
      code: true,
      name: true,
      location: true,
      ownerId: true,
      vatPercent: true,
      customer: {
        select: {
          code: true,
          type: true,
          name: true,
          address: true,
          invoiceAddress: true,
          taxCode: true,
          phone: true,
          representativeName: true,
          representativeTitle: true,
        },
      },
      contracts: {
        orderBy: [{ signedOn: "desc" }, { createdAt: "desc" }],
        take: 1,
        select: {
          id: true,
          code: true,
          signedOn: true,
          contentJson: true,
        },
      },
    },
  });
  if (!project) throw new AppError("Không tìm thấy công trình.", 404);
  assertOwn(user, "projects.view", "projects.view.assigned", project.ownerId);

  const bang = await listSettlement(user, projectId);
  const hopDong = project.contracts[0] ?? null;
  const content = hopDong ? chuanNoiDungHopDong(hopDong.contentJson) : null;

  const payments = await prisma.contractPayment.findMany({
    where: { status: "da_thu", contract: hopDong ? { id: hopDong.id } : { projectId } },
    select: {
      name: true,
      formTemplate: true,
      amount: true,
      percent: true,
      contract: { select: { contentJson: true } },
    },
  });

  const gtTruoc =
    bang.tongTruocThue > 0
      ? bang.tongTruocThue
      : Number(content?.gia_tri_truoc_thue || 0);
  const vat =
    bang.vat != null
      ? bang.vat
      : project.vatPercent != null && project.vatPercent >= 0 && gtTruoc > 0
        ? Math.round((gtTruoc * project.vatPercent) / 100)
        : Number(content?.thue_gtgt || 0) || 0;
  const gtSau =
    bang.tongSauThue != null
      ? bang.tongSauThue
      : Number(content?.gia_tri_sau_thue || 0) || gtTruoc + vat;

  let daTamUng = 0;
  let daThanhToan = 0;
  const nen = gtSau > 0 ? gtSau : gtTruoc;
  for (const p of payments) {
    const noiDung = chuanNoiDungHopDong(p.contract.contentJson);
    const giaHopDong = Number(noiDung?.gia_tri_sau_thue || 0) || Number(noiDung?.gia_tri_truoc_thue || 0);
    const tien = tienDotDaThu(p, giaHopDong, nen);
    if (laDotTamUng(p.formTemplate, p.name)) daTamUng += tien;
    else if (p.formTemplate !== "quyet_toan") daThanhToan += tien;
  }
  const conLai = Math.max(0, gtSau - daTamUng - daThanhToan);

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
      representativeTitle: true,
    },
  });

  const ngayGoc = hopDong?.signedOn || todayYmd(new Date());
  const ngay = tachNgay(ngayGoc);
  const soHd = chuoi(content?.so_hd, hopDong?.code || project.code);
  const tenA = chuoi(content?.ten_ben_a, project.customer.name);
  const tenB = chuoi(content?.ten_ben_b, profile?.name || "CÔNG TY TNHH LIÊN VIỆT DOOR");
  const noiKy = chuoi(content?.noi_ky, "Đà Nẵng");

  return {
    project,
    hopDong,
    content,
    profile,
    soHd,
    tenA,
    tenB,
    ngay,
    noiKy,
    gtTruoc,
    vat,
    gtSau,
    daTamUng,
    daThanhToan,
    conLai,
    maFile: (soHd || project.code).replace(/[^\w.-]+/g, "_"),
  };
}

/** Đề nghị quyết toán — mẫu de-nghi-quyet-toan. */
export async function xuatExcelDeNghiQuyetToanCongTrinh(user: User, projectId: string) {
  const d = await boCanhCongTrinh(user, projectId);
  if (d.gtSau <= 0 && d.gtTruoc <= 0) {
    throw new AppError("Chưa có giá trị quyết toán — lưu bảng quyết toán hoặc kiểm tra hợp đồng.", 400);
  }

  const maKh = chuoi(d.project.customer.code, "KH");
  const soPhieu = `${maKh}/ĐNQT-LVD`;
  const values: Record<string, string> = {
    ben_b_ten: d.tenB.toLocaleUpperCase("vi"),
    so_phieu: soPhieu,
    ngay_dong: `${d.noiKy}, ngày ${d.ngay.ngay} tháng ${d.ngay.thang} năm ${d.ngay.nam}`,
    tieu_de: "ĐỀ NGHỊ QUYẾT TOÁN",
    vv: `V/v: Quyết toán giá trị Hợp đồng số ${d.soHd}`,
    kinh_gui: `Kính gửi: ${d.tenA}`,
    can_cu:
      `Căn cứ Hợp đồng số ${d.soHd} ngày ${d.ngay.ngay}/${d.ngay.thang}/${d.ngay.nam}` +
      ` về việc ${chuoi(d.content?.noi_dung_hd, d.project.name)} giữa ${d.tenA} (Bên A) và ${d.tenB} (Bên B);`,
    mo_dau:
      "Công việc theo hợp đồng đã hoàn thành và được nghiệm thu bàn giao. " +
      `${d.tenB} đề nghị Quý Công ty quyết toán như sau:`,
    nhan_dong_1: "Giá trị quyết toán trước thuế (đồng)",
    gia_dong_1: formatCount(d.gtTruoc),
    nhan_dong_2: "Thuế giá trị gia tăng (đồng)",
    gia_dong_2: formatCount(d.vat),
    nhan_dong_3: "Giá trị quyết toán sau thuế (đồng)",
    gia_dong_3: formatCount(d.gtSau),
    nhan_dong_4: "Đã tạm ứng (đồng)",
    gia_dong_4: formatCount(d.daTamUng),
    nhan_dong_5: "Đã thanh toán (đồng)",
    gia_dong_5: formatCount(d.daThanhToan),
    nhan_dong_6: "Giá trị còn lại đề nghị thanh toán (đồng)",
    gia_dong_6: formatCount(d.conLai),
    bang_chu: readVnd(d.conLai),
    de_nghi:
      "Đề nghị hai bên ký Biên bản quyết toán giá trị, thanh lý hợp đồng và Bên A thanh toán phần còn lại theo thỏa thuận.",
    ket: "Kính đề nghị Quý Công ty xem xét, giải quyết. Trân trọng cảm ơn!",
    chu_ky: [chuoi(d.content?.chuc_vu_b, d.profile?.representativeTitle || "Giám đốc"), chuoi(d.content?.dai_dien_b, d.profile?.representativeName)]
      .filter(Boolean)
      .join(" "),
  };

  const mau = await docFixedTemplateBytes("de-nghi-quyet-toan");
  const bytes = await doBienVaoWorkbook(mau.bytes, values);
  return { bytes, fileName: `${d.maFile}-DNQT.xlsx` };
}

/** Biên bản quyết toán & thanh lý HĐ — mẫu quyet-toan-thanh-ly. */
export async function xuatExcelBienBanThanhLyCongTrinh(user: User, projectId: string) {
  const d = await boCanhCongTrinh(user, projectId);
  if (d.gtSau <= 0 && d.gtTruoc <= 0) {
    throw new AppError("Chưa có giá trị quyết toán — lưu bảng quyết toán hoặc kiểm tra hợp đồng.", 400);
  }

  const c = d.content;
  const khachLe = d.project.customer.type !== "doanh_nghiep";
  const homNay = tachNgay(todayYmd(new Date()));
  const thangBaoHanh = Number(c?.thang_bao_hanh || 0);
  const cach = "        ";

  // Khách lẻ không xuất hóa đơn: 4 dòng tiền theo giá trị sau thuế; doanh nghiệp tách thuế 6 dòng.
  const dongTien: [string, number | null][] = khachLe
    ? [
        ["Giá trị quyết toán (đồng)", d.gtSau],
        ["Bên A đã tạm ứng (đồng)", d.daTamUng],
        ["Bên A đã thanh toán (đồng)", d.daThanhToan],
        ["Giá trị còn lại Bên A phải thanh toán (đồng)", d.conLai],
        ["", null],
        ["", null],
      ]
    : [
        ["Giá trị quyết toán trước thuế (đồng)", d.gtTruoc],
        ["Thuế giá trị gia tăng (đồng)", d.vat],
        ["Giá trị quyết toán sau thuế (đồng)", d.gtSau],
        ["Bên A đã tạm ứng (đồng)", d.daTamUng],
        ["Bên A đã thanh toán (đồng)", d.daThanhToan],
        ["Giá trị còn lại Bên A phải thanh toán (đồng)", d.conLai],
      ];

  let hoaDon = "";
  if (!khachLe) {
    const hd = await prisma.projectInvoice.findFirst({
      where: { projectId, kind: "dau_ra" },
      orderBy: { issuedOn: "desc" },
      select: { invoiceNo: true, series: true, issuedOn: true },
    });
    const ngayHoaDon = hd?.issuedOn ? tachNgay(hd.issuedOn) : null;
    hoaDon =
      `Hóa đơn giá trị gia tăng số ${chuoi(hd?.invoiceNo, "……………")}, ký hiệu ${chuoi(hd?.series, "……………")}, ` +
      `ngày ${ngayHoaDon ? `${ngayHoaDon.ngay}/${ngayHoaDon.thang}/${ngayHoaDon.nam}` : "…/…/……"}.`;
  }

  const values: Record<string, string> = {
    so_hd: d.soHd,
    ngay_hd: d.hopDong?.signedOn ? `${d.ngay.ngay}/${d.ngay.thang}/${d.ngay.nam}` : "…/…/……",
    hom_nay: `Hôm nay, ngày ${homNay.ngay} tháng ${homNay.thang} năm ${homNay.nam}, tại ${d.noiKy}, chúng tôi gồm:`,
    ben_a_ten: chuoi(c?.ten_ben_a, d.tenA).toLocaleUpperCase("vi"),
    ben_a_dia_chi: chuoi(c?.dia_chi_a, d.project.customer.invoiceAddress || d.project.customer.address),
    dong_mst_a:
      `${khachLe ? "CCCD số" : "Mã số thuế"}: ${chuoi(c?.so_dinh_danh_a, d.project.customer.taxCode)}` +
      `${cach}Điện thoại: ${chuoi(c?.dien_thoai_a, d.project.customer.phone)}`,
    dong_dai_dien_a:
      `Đại diện: ${chuoi(c?.dai_dien_a, d.project.customer.representativeName)}` +
      `${cach}Chức vụ: ${chuoi(c?.chuc_vu_a, d.project.customer.representativeTitle)}`,
    ben_b_ten: chuoi(c?.ten_ben_b, d.tenB).toLocaleUpperCase("vi"),
    ben_b_dia_chi: chuoi(c?.dia_chi_b, d.profile?.contactAddress || d.profile?.address),
    ben_b_mst: chuoi(c?.mst_b, d.profile?.taxCode),
    ben_b_dien_thoai: chuoi(c?.dien_thoai_b, d.profile?.phone),
    ben_b_email: chuoi(c?.email_b, d.profile?.email),
    ben_b_dai_dien: chuoi(c?.dai_dien_b, d.profile?.representativeName),
    ben_b_chuc_vu: chuoi(c?.chuc_vu_b, d.profile?.representativeTitle || "Giám đốc"),
    cong_viec: `Công việc: ${chuoi(c?.noi_dung_hd, d.project.name)}. Nghiệm thu bàn giao ngày …/…/…….`,
    bang_chu_con_lai: readVnd(d.conLai),
    hoa_don: hoaDon,
    bao_hanh:
      thangBaoHanh > 0
        ? `2.3. Thời gian bảo hành: ${thangBaoHanh} tháng kể từ ngày nghiệm thu bàn giao.`
        : "2.3. Hợp đồng không áp dụng bảo hành.",
    ky_ben_a: chuoi(c?.dai_dien_a, d.project.customer.representativeName),
    ky_ben_b: chuoi(c?.dai_dien_b, d.profile?.representativeName),
  };
  dongTien.forEach(([nhan, tien], i) => {
    values[`nhan_dong_${i + 1}`] = nhan;
    values[`gia_dong_${i + 1}`] = tien == null ? "" : formatCount(tien);
  });

  const mau = await docFixedTemplateBytes("quyet-toan-thanh-ly");
  const bytes = await doBienVaoWorkbook(mau.bytes, values);
  return { bytes, fileName: `${d.maFile}-BBQT-TL.xlsx` };
}
