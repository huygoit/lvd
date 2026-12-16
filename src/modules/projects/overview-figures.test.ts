import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  GHI_CHU_DA_TRU_THUE,
  GHI_CHU_LOI_NHUAN_RONG,
  congHoaDonTongQuan,
  tinhSoTongQuan,
} from "@/modules/projects/overview-figures";

describe("số tổng quan một công trình", () => {
  it("cộng thành tiền rồi làm tròn VAT đầu ra trên tổng", () => {
    const so = tinhSoTongQuan({ vatPercent: 10, thanhTien: [1_000, 2_500], tyLeChungBps: [], tienDonHang: 0, tienCongTrinh: 400 });
    assert.equal(so.truocThue, 3_500);
    assert.equal(so.vatDauRa, 350);
    assert.equal(so.sauThue, 3_850);
    assert.equal(so.cpTruocThue, 400);
    assert.equal(so.loiNhuanTruocThue, 3_100);
    assert.equal(so.vatPhaiNop, 350);
    assert.equal(so.loiNhuanRong, null);
    assert.equal(so.ghiChuRong, GHI_CHU_LOI_NHUAN_RONG);
  });

  it("làm tròn đồng khi thuế lẻ", () => {
    const so = tinhSoTongQuan({ vatPercent: 10, thanhTien: [333], tyLeChungBps: [], tienDonHang: 0, tienCongTrinh: 1 });
    assert.equal(so.vatDauRa, 33);
    assert.equal(so.sauThue, 366);
  });

  it("thuế suất 0 vẫn ra số sau thuế", () => {
    const so = tinhSoTongQuan({ vatPercent: 0, thanhTien: [1_000], tyLeChungBps: [], tienDonHang: 0, tienCongTrinh: 200 });
    assert.equal(so.vatDauRa, 0);
    assert.equal(so.sauThue, 1_000);
    assert.equal(so.loiNhuanTruocThue, 800);
  });

  it("chưa nhập thuế vẫn tính (A) từ trước thuế, chưa có (B) và LN ròng", () => {
    const so = tinhSoTongQuan({ vatPercent: null, thanhTien: [1_000], tyLeChungBps: [], tienDonHang: 0, tienCongTrinh: 200 });
    assert.equal(so.truocThue, 1_000);
    assert.equal(so.sauThue, null);
    assert.equal(so.loiNhuanTruocThue, 800);
    assert.equal(so.vatPhaiNop, null);
    assert.equal(so.loiNhuanRong, null);
  });

  it("chưa ghi khoản chi thì CP = 0 và vẫn ra (A)", () => {
    const so = tinhSoTongQuan({ vatPercent: 8, thanhTien: [1_000], tyLeChungBps: [], tienDonHang: 0, tienCongTrinh: 0 });
    assert.equal(so.sauThue, 1_080);
    assert.equal(so.cpTruocThue, 0);
    assert.equal(so.loiNhuanTruocThue, 1_000);
  });

  it("có tỷ lệ chung nhưng chưa có hạng mục thì không bịa chi phí chung", () => {
    const so = tinhSoTongQuan({ vatPercent: 8, thanhTien: [], tyLeChungBps: [300], tienDonHang: 100, tienCongTrinh: 50 });
    assert.equal(so.chiPhiChung, null);
    assert.equal(so.cpTruocThue, null);
    assert.equal(so.loiNhuanTruocThue, null);
  });

  it("(A) = trước thuế − CP trước thuế; CP sau thuế = CP trước + VAT đầu vào", () => {
    const so = tinhSoTongQuan({
      vatPercent: 8,
      thanhTien: [1_000_000],
      tyLeChungBps: [250, 100],
      tienDonHangTruocThue: 200_000,
      vatDonHang: 16_000,
      tienCongTrinh: 50_000,
    });
    assert.equal(so.truocThue, 1_000_000);
    assert.equal(so.vatDauRa, 80_000);
    assert.equal(so.sauThue, 1_080_000);
    assert.equal(so.chiPhiChung, 35_000);
    assert.equal(so.cpTruocThue, 285_000);
    assert.equal(so.vatDauVao, 16_000);
    assert.equal(so.cpSauThue, 301_000);
    assert.equal(so.loiNhuanTruocThue, 715_000);
    assert.equal(so.vatPhaiNop, 64_000);
  });

  it("TNDN = % × (A); LN ròng = (A) − (B) − TNDN", () => {
    const so = tinhSoTongQuan({
      vatPercent: 8,
      thanhTien: [1_000_000],
      tyLeChungBps: [250, 100],
      tienDonHangTruocThue: 200_000,
      vatDonHang: 16_000,
      tienCongTrinh: 50_000,
      thueTndnBps: 2000,
    });
    // (A) = 1_000_000 − 285_000 = 715_000
    assert.equal(so.loiNhuanTruocThue, 715_000);
    assert.equal(so.thueTndn, 143_000);
    assert.equal(so.vatPhaiNop, 64_000);
    assert.equal(so.loiNhuanRong, 715_000 - 64_000 - 143_000);
    assert.equal(so.ghiChuRong, GHI_CHU_DA_TRU_THUE);
  });

  it("chưa chốt TNDN thì không trừ và không coi là 0", () => {
    const so = tinhSoTongQuan({
      vatPercent: 8,
      thanhTien: [1_000_000],
      tyLeChungBps: [],
      tienDonHangTruocThue: 200_000,
      vatDonHang: 0,
      tienCongTrinh: 50_000,
      thueTndnBps: null,
    });
    assert.equal(so.loiNhuanTruocThue, 750_000);
    assert.equal(so.thueTndn, null);
    assert.equal(so.loiNhuanRong, null);
    assert.equal(so.ghiChuRong, GHI_CHU_LOI_NHUAN_RONG);
  });

  it("lợi nhuận trước thuế âm khi CP lớn hơn doanh thu trước thuế", () => {
    const so = tinhSoTongQuan({ vatPercent: 10, thanhTien: [1_000], tyLeChungBps: [], tienDonHang: 0, tienCongTrinh: 2_000 });
    assert.equal(so.loiNhuanTruocThue, -1_000);
  });

  it("chưa có hóa đơn → VAT lấy cam kết hạng mục / đơn HĐ", () => {
    const so = tinhSoTongQuan({
      vatPercent: 10,
      thanhTien: [1_000_000],
      tyLeChungBps: [],
      tienDonHangTruocThue: 100_000,
      vatDonHang: 8_000,
      tienCongTrinh: 0,
      hoaDon: {
        soDauRa: 0,
        vatDauRa: 0,
        truocThueDauRa: 0,
        sauThueDauRa: 0,
        soDauVao: 0,
        vatDauVao: 0,
        truocThueDauVao: 0,
        sauThueDauVao: 0,
      },
    });
    assert.equal(so.vatDauRa, 100_000);
    assert.equal(so.vatDauRaNguon, "cam_ket");
    assert.equal(so.vatDauVao, 8_000);
    assert.equal(so.vatDauVaoNguon, "cam_ket");
    assert.equal(so.vatPhaiNop, 92_000);
  });

  it("có hóa đơn → VAT trên Tổng quan lấy đúng số trên HĐ, giữ cam kết để đối chiếu", () => {
    const so = tinhSoTongQuan({
      vatPercent: 10,
      thanhTien: [1_000_000],
      tyLeChungBps: [],
      tienDonHangTruocThue: 100_000,
      vatDonHang: 8_000,
      vatGiaCong: 2_000,
      tienCongTrinh: 0,
      thueTndnBps: 2000,
      hoaDon: {
        soDauRa: 1,
        vatDauRa: 90_000,
        truocThueDauRa: 900_000,
        sauThueDauRa: 990_000,
        soDauVao: 2,
        vatDauVao: 12_500,
        truocThueDauVao: 150_000,
        sauThueDauVao: 162_500,
      },
    });
    assert.equal(so.vatDauRa, 90_000);
    assert.equal(so.vatDauRaNguon, "hoa_don");
    assert.equal(so.vatDauRaCamKet, 100_000);
    assert.equal(so.sauThue, 1_090_000);
    assert.equal(so.vatDauVao, 12_500);
    assert.equal(so.vatDauVaoNguon, "hoa_don");
    assert.equal(so.vatDauVaoCamKet, 10_000);
    assert.equal(so.cpSauThue, 100_000 + 12_500);
    assert.equal(so.vatPhaiNop, 90_000 - 12_500);
    assert.equal(so.soHoaDonDauRa, 1);
    assert.equal(so.soHoaDonDauVao, 2);
    // (A) vẫn từ trước thuế hạng mục − CP trước thuế (không đổi vì VAT).
    assert.equal(so.loiNhuanTruocThue, 900_000);
    assert.equal(so.loiNhuanRong, 900_000 - 77_500 - 180_000);
  });

  it("chỉ có HĐ đầu vào → chỉ VAT đầu vào chuyển sang hóa đơn", () => {
    const so = tinhSoTongQuan({
      vatPercent: 10,
      thanhTien: [500_000],
      tyLeChungBps: [],
      tienDonHangTruocThue: 50_000,
      vatDonHang: 4_000,
      tienCongTrinh: 0,
      hoaDon: {
        soDauRa: 0,
        vatDauRa: 0,
        truocThueDauRa: 0,
        sauThueDauRa: 0,
        soDauVao: 1,
        vatDauVao: 7_000,
        truocThueDauVao: 80_000,
        sauThueDauVao: 87_000,
      },
    });
    assert.equal(so.vatDauRaNguon, "cam_ket");
    assert.equal(so.vatDauRa, 50_000);
    assert.equal(so.vatDauVaoNguon, "hoa_don");
    assert.equal(so.vatDauVao, 7_000);
    assert.equal(so.vatPhaiNop, 43_000);
  });
});

describe("cộng sổ hóa đơn tổng quan", () => {
  it("tách đầu vào / đầu ra đúng", () => {
    const tong = congHoaDonTongQuan([
      { kind: "dau_vao", amountPreTax: 100, vatAmount: 8, amountWithTax: 108 },
      { kind: "dau_vao", amountPreTax: 50, vatAmount: 4, amountWithTax: 54 },
      { kind: "dau_ra", amountPreTax: 1000, vatAmount: 100, amountWithTax: 1100 },
    ]);
    assert.equal(tong.soDauVao, 2);
    assert.equal(tong.vatDauVao, 12);
    assert.equal(tong.truocThueDauVao, 150);
    assert.equal(tong.sauThueDauVao, 162);
    assert.equal(tong.soDauRa, 1);
    assert.equal(tong.vatDauRa, 100);
    assert.equal(tong.sauThueDauRa, 1100);
  });
});
