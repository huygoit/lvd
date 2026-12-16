/** Rút gọn số tiền kiểu báo cáo điều hành: 1,25 tỷ · 350 tr. */
export function gonTien(value: number, truc = false) {
  const am = value < 0 ? "-" : "";
  const v = Math.abs(value);
  const so = (n: number, le: number) => n.toLocaleString("vi-VN", { maximumFractionDigits: le });
  if (v >= 1e9) return `${am}${so(v / 1e9, truc ? 1 : 2)} tỷ`;
  if (v >= 1e6) return `${am}${so(v / 1e6, truc ? 0 : 1)} tr`;
  if (v >= 1e3) return `${am}${so(v / 1e3, 0)} k`;
  return `${am}${so(v, 0)}`;
}
