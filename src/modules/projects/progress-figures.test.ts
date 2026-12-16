import assert from "node:assert/strict";
import test from "node:test";
import { tinhTienDo, TIEN_DO_TRONG_SO } from "@/modules/projects/progress-figures";

test("trọng số cộng đúng 100", () => {
  const tong = Object.values(TIEN_DO_TRONG_SO).reduce((a, b) => a + b, 0);
  assert.equal(tong, 100);
});

test("mới tạo công trình = 5%", () => {
  const so = tinhTienDo({
    daKhoiTao: true,
    coBaoGia: false,
    khachChot: false,
    daKyHopDong: false,
    giaoDa: 0,
    giaoKeHoach: 0,
    giaCongTyLe: 0,
    lapDatDa: 0,
    lapDatKeHoach: 0,
    quyetToanTyLe: 0,
  });
  assert.equal(so.percent, 5);
});

test("đủ kinh doanh + nửa giao + nửa gia công/lắp", () => {
  const so = tinhTienDo({
    daKhoiTao: true,
    coBaoGia: true,
    khachChot: true,
    daKyHopDong: true,
    giaoDa: 50,
    giaoKeHoach: 100,
    giaCongTyLe: 0.5,
    lapDatDa: 50,
    lapDatKeHoach: 100,
    quyetToanTyLe: 0,
  });
  // 5+5+5+5 + 10*0.5 + 30*0.5 + 30*0.5 + 0 = 20 + 5 + 15 + 15 = 55
  assert.equal(so.percent, 55);
});

test("hoàn thành 100%", () => {
  const so = tinhTienDo({
    daKhoiTao: true,
    coBaoGia: true,
    khachChot: true,
    daKyHopDong: true,
    giaoDa: 100,
    giaoKeHoach: 100,
    giaCongTyLe: 1,
    lapDatDa: 100,
    lapDatKeHoach: 100,
    quyetToanTyLe: 1,
  });
  assert.equal(so.percent, 100);
});
