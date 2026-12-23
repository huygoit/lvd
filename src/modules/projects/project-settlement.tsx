"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type RefObject } from "react";
import { Copy, Plus, Trash2 } from "lucide-react";
import { isMeasureUnit, measureUnits } from "@/shared/catalog/units";
import { callApi } from "@/shared/client/api";
import { listPanelClass } from "@/shared/components/action-badge";
import {
  tableCellInputClass,
  tableCellInputRightClass,
  tableCellPadClass,
  tableCellSelectClass,
  tableHeadClass,
  tableHeadRightClass,
} from "@/shared/components/controls";
import { Button } from "@/shared/components/ui/button";
import {
  areaFromSizeMilli,
  formatAreaMilli,
  priceItem,
  type AccessoryInput,
} from "@/modules/quotations/calc";
import { digitsVnd, formatCount, formatVnd } from "@/shared/lib/money";
import { cn } from "@/shared/lib/cn";

type DongApi = {
  id: string;
  sortOrder: number;
  kind: "item" | "nhom";
  symbol: string;
  name: string;
  spec: string;
  unit: string;
  widthMm: number | null;
  heightMm: number | null;
  quantity: number;
  quantityMilli: number;
  areaText: string;
  unitPrice: number;
  accessories: AccessoryInput[];
  amount: number;
  note: string;
  sourceItemId: string;
};

type Goi = {
  vatPercent: number | null;
  lines: DongApi[];
  tongTruocThue: number;
  vat: number | null;
  tongSauThue: number | null;
  daChot: boolean;
};

type Dong = {
  key: string;
  kind: "item" | "nhom";
  symbol: string;
  name: string;
  unit: string;
  widthMm: string;
  heightMm: string;
  quantity: string;
  areaOverride: string;
  unitPrice: string;
  note: string;
  sourceItemId: string;
};

function money(value: string) {
  const digits = digitsVnd(value);
  return digits ? Number(digits) : 0;
}

function tuApi(row: DongApi): Dong {
  return {
    key: row.id || crypto.randomUUID(),
    kind: row.kind === "nhom" ? "nhom" : "item",
    symbol: row.symbol ?? "",
    name: row.name,
    unit: row.unit || "bộ",
    widthMm: row.widthMm ? String(row.widthMm) : "",
    heightMm: row.heightMm ? String(row.heightMm) : "",
    quantity: row.quantity ? String(row.quantity) : "",
    areaOverride: row.areaText || (row.quantityMilli ? formatAreaMilli(row.quantityMilli) : ""),
    unitPrice: row.unitPrice ? formatCount(row.unitPrice) : "",
    note: row.note ?? "",
    sourceItemId: row.sourceItemId ?? "",
  };
}

function dongNhom(): Dong {
  return {
    key: crypto.randomUUID(),
    kind: "nhom",
    symbol: "",
    name: "",
    unit: "bộ",
    widthMm: "",
    heightMm: "",
    quantity: "",
    areaOverride: "",
    unitPrice: "",
    note: "",
    sourceItemId: "",
  };
}

function dongTrong(): Dong {
  return {
    key: crypto.randomUUID(),
    kind: "item",
    symbol: "",
    name: "",
    unit: "bộ",
    widthMm: "",
    heightMm: "",
    quantity: "1",
    areaOverride: "",
    unitPrice: "",
    note: "",
    sourceItemId: "",
  };
}

function thanhTien(dong: Dong) {
  if (dong.kind === "nhom") return 0;
  try {
    const width = dong.widthMm.trim() ? Number(dong.widthMm) : null;
    const height = dong.heightMm.trim() ? Number(dong.heightMm) : null;
    const qty = dong.quantity.trim() ? Number(dong.quantity) : 0;
    const area = dong.areaOverride.trim() ? Number(dong.areaOverride.replace(",", ".")) : null;
    return priceItem({
      name: dong.name || "x",
      quantity: qty > 0 ? qty : 1,
      mainUnitPrice: money(dong.unitPrice),
      widthMm: area != null && area > 0 ? null : width,
      heightMm: area != null && area > 0 ? null : height,
      areaOverride: area != null && area > 0 ? area : null,
      accessories: [],
    }).pretax;
  } catch {
    return 0;
  }
}

/** m² hiện trên ô: ưu tiên nhập tay, không thì tính từ Rộng×Cao×SL. */
function khoiLuongHienThi(dong: Dong) {
  if (dong.areaOverride.trim()) return dong.areaOverride.trim();
  const width = Number(dong.widthMm);
  const height = Number(dong.heightMm);
  const qty = Number(dong.quantity);
  if (width > 0 && height > 0 && qty > 0) return formatAreaMilli(areaFromSizeMilli(width, height, qty));
  return "";
}

function payload(dong: Dong, index: number) {
  return {
    sortOrder: index + 1,
    kind: dong.kind,
    symbol: dong.symbol.trim(),
    name: dong.name.trim(),
    spec: "",
    unit: isMeasureUnit(dong.unit) ? dong.unit : "bộ",
    widthMm: dong.widthMm.trim() || null,
    heightMm: dong.heightMm.trim() || null,
    pieceCount: dong.quantity.trim() || 0,
    quantity: dong.areaOverride.trim() || "",
    unitPrice: money(dong.unitPrice),
    accessories: [],
    note: dong.note.trim(),
    sourceItemId: dong.sourceItemId,
  };
}

export type QuyetToanActions = {
  luuNhap: () => void;
  chot: () => void;
  dongBoHangMuc: () => void;
  themDong: () => void;
  themNhom: () => void;
  taiDeNghi: () => void;
  taiChiTiet: () => void;
  taiThanhLy: () => void;
  busy: boolean;
};

/** Tab Bảng quyết toán — nhập khối lượng nghiệm thu, có thể lệch hạng mục. */
export function ProjectSettlement({
  projectId,
  canEdit,
  vatPercent,
  actionsRef,
}: {
  projectId: string;
  canEdit: boolean;
  vatPercent: number | null;
  actionsRef?: RefObject<QuyetToanActions | null>;
}) {
  const router = useRouter();
  const [dong, setDong] = useState<Dong[] | null>(null);
  const [loi, setLoi] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);
  const [vatHs, setVatHs] = useState(vatPercent);

  useEffect(() => {
    setDong(null);
    setLoi("");
    setOk("");
    const huy = new AbortController();
    void (async () => {
      try {
        const data = await callApi<Goi>(`/api/cong-trinh/${projectId}/quyet-toan`, { signal: huy.signal });
        if (huy.signal.aborted) return;

        // Lần đầu trống → tự đổ từ hạng mục (đã có dữ liệu thì giữ nguyên).
        if (canEdit && data.lines.length === 0) {
          try {
            const copied = await callApi<Goi>(`/api/cong-trinh/${projectId}/quyet-toan`, {
              method: "PUT",
              body: JSON.stringify({ tuHangMuc: true }),
              signal: huy.signal,
            });
            if (huy.signal.aborted) return;
            setDong(copied.lines.map(tuApi));
            setVatHs(copied.vatPercent);
            if (copied.lines.length > 0) {
              setOk("Đã đổ từ hạng mục — chỉnh khối lượng/đơn giá cho khớp nghiệm thu rồi Lưu.");
            }
            return;
          } catch {
            // Hạng mục trống hoặc không chép được → để bảng trống, không báo lỗi ồn.
            if (huy.signal.aborted) return;
          }
        }

        setDong(data.lines.map(tuApi));
        setVatHs(data.vatPercent);
      } catch (caught: unknown) {
        if (huy.signal.aborted) return;
        setLoi(caught instanceof Error ? caught.message : "Không tải được bảng quyết toán.");
        setDong([]);
      }
    })();
    return () => huy.abort();
  }, [projectId, canEdit]);

  const tongTruoc = useMemo(() => (dong ?? []).reduce((s, row) => s + thanhTien(row), 0), [dong]);
  const vat =
    vatHs != null && vatHs >= 0 ? Math.round((tongTruoc * vatHs) / 100) : null;
  const tongSau = vat != null ? tongTruoc + vat : null;

  function sua(key: string, patch: Partial<Dong>) {
    setDong((hien) => (hien ?? []).map((row) => (row.key === key ? { ...row, ...patch } : row)));
    setOk("");
  }

  async function luu(rows: Dong[], chot: boolean) {
    if (chot && !window.confirm("Lưu và chốt quyết toán? Dự kiến thu, lợi nhuận và chi phí chung sẽ chuyển sang tổng bảng quyết toán.")) {
      return;
    }
    setBusy(true);
    setLoi("");
    setOk("");
    try {
      const hopLe = rows.filter((row) => row.name.trim());
      await callApi<Goi>(`/api/cong-trinh/${projectId}/quyet-toan`, {
        method: "PUT",
        body: JSON.stringify({ items: hopLe.map((row, i) => payload(row, i)) }),
      });
      const data = chot
        ? await callApi<Goi>(`/api/cong-trinh/${projectId}/quyet-toan`, {
            method: "PUT",
            body: JSON.stringify({ chot: true }),
          })
        : await callApi<Goi>(`/api/cong-trinh/${projectId}/quyet-toan`);
      setDong(data.lines.map(tuApi));
      setVatHs(data.vatPercent);
      setOk(chot ? "Đã lưu và chốt quyết toán." : "Đã lưu nháp bảng quyết toán.");
      // Chốt xong thì tải lại danh sách để trạng thái công trình hiện Đã quyết toán.
      if (chot) router.refresh();
    } catch (caught) {
      setLoi(caught instanceof Error ? caught.message : "Không lưu được.");
    } finally {
      setBusy(false);
    }
  }

  /** Chỉ thêm hạng mục chưa có — không ghi đè dòng đã chỉnh. */
  async function dongBoTuHangMuc() {
    if (!canEdit) return;
    setBusy(true);
    setLoi("");
    setOk("");
    try {
      const truoc = (dong ?? []).length;
      const data = await callApi<Goi>(`/api/cong-trinh/${projectId}/quyet-toan`, {
        method: "PUT",
        body: JSON.stringify({ dongBoHangMuc: true }),
      });
      setDong(data.lines.map(tuApi));
      setVatHs(data.vatPercent);
      const them = data.lines.length - truoc;
      setOk(
        them > 0
          ? `Đã thêm ${them} hạng mục mới. Dòng cũ giữ nguyên — chỉnh rồi Lưu nếu cần.`
          : "Không có hạng mục mới để thêm. Bảng quyết toán đã đủ.",
      );
    } catch (caught) {
      setLoi(caught instanceof Error ? caught.message : "Không đồng bộ được từ hạng mục.");
    } finally {
      setBusy(false);
    }
  }

  async function taiBieuMau(loai: "de-nghi" | "chi-tiet" | "thanh-ly") {
    setBusy(true);
    setLoi("");
    try {
      const res = await fetch(`/api/cong-trinh/${projectId}/quyet-toan/bieu-mau?loai=${loai}`, {
        credentials: "include",
      });
      if (!res.ok) {
        let message = "Không tải được biểu mẫu.";
        try {
          const body = (await res.json()) as { message?: string };
          if (body.message) message = body.message;
        } catch {
          /* bỏ qua */
        }
        throw new Error(message);
      }
      const blob = await res.blob();
      const cd = res.headers.get("Content-Disposition") || "";
      const match = /filename="([^"]+)"/.exec(cd);
      const ten = match?.[1] || `bieu-mau-${loai}.xlsx`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = ten;
      a.click();
      URL.revokeObjectURL(url);
    } catch (caught) {
      setLoi(caught instanceof Error ? caught.message : "Không tải được biểu mẫu.");
    } finally {
      setBusy(false);
    }
  }

  if (actionsRef) {
    actionsRef.current = {
      luuNhap: () => void luu(dong ?? [], false),
      chot: () => void luu(dong ?? [], true),
      dongBoHangMuc: () => void dongBoTuHangMuc(),
      themDong: () => setDong((hien) => [...(hien ?? []), dongTrong()]),
      themNhom: () => setDong((hien) => [...(hien ?? []), dongNhom()]),
      taiDeNghi: () => void taiBieuMau("de-nghi"),
      taiChiTiet: () => void taiBieuMau("chi-tiet"),
      taiThanhLy: () => void taiBieuMau("thanh-ly"),
      busy,
    };
  }

  if (dong === null) {
    return <p className="px-1 py-8 text-sm text-muted">Đang tải bảng quyết toán…</p>;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className="text-base font-semibold text-ink">Bảng quyết toán</h2>
        {canEdit ? (
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" className="gap-1.5" disabled={busy} onClick={() => void dongBoTuHangMuc()}>
              <Copy className="size-3.5" aria-hidden />
              Đồng bộ từ hạng mục
            </Button>
            <Button
              type="button"
              variant="outline"
              className="gap-1.5"
              disabled={busy}
              onClick={() => setDong((hien) => [...(hien ?? []), dongNhom()])}
            >
              <Plus className="size-3.5" aria-hidden />
              Thêm nhóm
            </Button>
            <Button
              type="button"
              variant="outline"
              className="gap-1.5"
              disabled={busy}
              onClick={() => setDong((hien) => [...(hien ?? []), dongTrong()])}
            >
              <Plus className="size-3.5" aria-hidden />
              Thêm dòng
            </Button>
          </div>
        ) : null}
      </div>

      {loi ? (
        <p className="rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">
          {loi}
        </p>
      ) : null}
      {ok ? (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800" role="status">
          {ok}
        </p>
      ) : null}

      <div className={listPanelClass}>
        {dong.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <p className="text-sm font-medium text-ink">Chưa có bảng quyết toán</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-muted">
              Bước nhanh: đồng bộ từ tab Hạng mục rồi chỉnh khối lượng/đơn giá cho đúng nghiệm thu. Hoặc thêm dòng/nhóm thủ công.
            </p>
            {canEdit ? (
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <Button type="button" className="gap-1.5" disabled={busy} onClick={() => void dongBoTuHangMuc()}>
                  <Copy className="size-3.5" aria-hidden />
                  Đồng bộ từ hạng mục
                </Button>
                <Button type="button" variant="outline" className="gap-1.5" disabled={busy} onClick={() => setDong([dongNhom()])}>
                  <Plus className="size-3.5" aria-hidden />
                  Thêm nhóm
                </Button>
                <Button type="button" variant="outline" className="gap-1.5" disabled={busy} onClick={() => setDong([dongTrong()])}>
                  <Plus className="size-3.5" aria-hidden />
                  Thêm dòng
                </Button>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-line bg-soft/80">
                  <th className={cn(tableHeadClass, "w-10")}>#</th>
                  <th className={cn(tableHeadClass, "w-24")}>Ký hiệu</th>
                  <th className={tableHeadClass}>Nội dung</th>
                  <th className={cn(tableHeadClass, "w-20")}>ĐVT</th>
                  <th className={cn(tableHeadRightClass, "w-20")}>Rộng</th>
                  <th className={cn(tableHeadRightClass, "w-20")}>Cao</th>
                  <th className={cn(tableHeadRightClass, "w-16")}>SL</th>
                  <th className={cn(tableHeadRightClass, "w-24")}>m²</th>
                  <th className={cn(tableHeadRightClass, "w-28")}>Đơn giá</th>
                  <th className={cn(tableHeadRightClass, "w-32")}>Thành tiền</th>
                  {canEdit ? <th className={cn(tableHeadClass, "w-12")} /> : null}
                </tr>
              </thead>
              <tbody>
                {(() => {
                  let stt = 0;
                  return dong.map((row) => {
                  const tien = thanhTien(row);
                  const nhom = row.kind === "nhom";
                  if (!nhom) stt += 1;
                  return (
                    <tr
                      key={row.key}
                      className={cn(
                        "border-b border-line last:border-0 hover:bg-soft/40",
                        nhom && "bg-soft/70",
                      )}
                    >
                      <td className={tableCellPadClass}>
                        <span className="block px-2 py-2 text-center text-muted tabular-nums">{nhom ? "" : stt}</span>
                      </td>
                      <td className={tableCellPadClass}>
                        {canEdit && !nhom ? (
                          <input
                            className={tableCellInputClass}
                            value={row.symbol}
                            onChange={(e) => sua(row.key, { symbol: e.target.value })}
                            aria-label="Ký hiệu"
                          />
                        ) : (
                          <span className="block px-2 py-2 text-muted">{row.symbol || "—"}</span>
                        )}
                      </td>
                      <td className={tableCellPadClass}>
                        {canEdit ? (
                          <input
                            className={cn(tableCellInputClass, nhom && "font-semibold")}
                            value={row.name}
                            onChange={(e) => sua(row.key, { name: e.target.value })}
                            placeholder={nhom ? "Tên nhóm…" : "Nội dung hạng mục…"}
                            aria-label="Nội dung"
                          />
                        ) : (
                          <span className={cn("block px-2 py-2", nhom && "font-semibold")}>{row.name}</span>
                        )}
                      </td>
                      <td className={tableCellPadClass}>
                        {canEdit && !nhom ? (
                          <select
                            className={tableCellSelectClass}
                            value={row.unit}
                            onChange={(e) => sua(row.key, { unit: e.target.value })}
                            aria-label="Đơn vị"
                          >
                            {measureUnits.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="block px-2 py-2 text-muted">{nhom ? "" : row.unit}</span>
                        )}
                      </td>
                      {(["widthMm", "heightMm", "quantity"] as const).map((field) => (
                        <td key={field} className={tableCellPadClass}>
                          {canEdit && !nhom ? (
                            <input
                              className={tableCellInputRightClass}
                              inputMode="numeric"
                              value={row[field]}
                              onChange={(e) => {
                                const so = e.target.value.replace(/\D/g, "").slice(0, field === "quantity" ? 6 : 5);
                                // Đổi Rộng/Cao/SL → bỏ m² tay để thành tiền tính lại theo kích thước.
                                sua(row.key, { [field]: so, areaOverride: "" });
                              }}
                              aria-label={
                                field === "widthMm" ? "Rộng mm" : field === "heightMm" ? "Cao mm" : "Số lượng"
                              }
                            />
                          ) : (
                            <span className="block px-2 py-2 text-right tabular-nums text-muted">
                              {nhom ? "" : row[field] || "—"}
                            </span>
                          )}
                        </td>
                      ))}
                      <td className={tableCellPadClass}>
                        {canEdit && !nhom ? (
                          <input
                            className={tableCellInputRightClass}
                            inputMode="decimal"
                            value={row.areaOverride}
                            placeholder={khoiLuongHienThi({ ...row, areaOverride: "" }) || "m²"}
                            onChange={(e) =>
                              sua(row.key, {
                                areaOverride: e.target.value,
                              })
                            }
                            aria-label="Diện tích m²"
                          />
                        ) : (
                          <span className="block px-2 py-2 text-right tabular-nums text-muted">
                            {nhom ? "" : khoiLuongHienThi(row) || "—"}
                          </span>
                        )}
                      </td>
                      <td className={tableCellPadClass}>
                        {canEdit && !nhom ? (
                          <input
                            className={tableCellInputRightClass}
                            inputMode="numeric"
                            value={row.unitPrice}
                            onChange={(e) => {
                              const digits = digitsVnd(e.target.value);
                              sua(row.key, { unitPrice: digits ? formatCount(Number(digits)) : "" });
                            }}
                            aria-label="Đơn giá"
                          />
                        ) : (
                          <span className="block px-2 py-2 text-right tabular-nums text-muted">
                            {nhom ? "" : row.unitPrice || "—"}
                          </span>
                        )}
                      </td>
                      <td className={tableCellPadClass}>
                        <span className="block px-2 py-2 text-right font-medium tabular-nums">
                          {nhom ? "" : formatCount(tien)}
                        </span>
                      </td>
                      {canEdit ? (
                        <td className={cn(tableCellPadClass, "px-1 text-center")}>
                          <button
                            type="button"
                            className="inline-flex size-8 items-center justify-center rounded-md text-muted hover:bg-danger/10 hover:text-danger"
                            title="Xóa dòng"
                            onClick={() => setDong((hien) => (hien ?? []).filter((x) => x.key !== row.key))}
                          >
                            <Trash2 className="size-3.5" aria-hidden />
                          </button>
                        </td>
                      ) : null}
                    </tr>
                  );
                });
                })()}
              </tbody>
              <tfoot>
                <tr className="border-t border-line bg-soft/60">
                  <td colSpan={9} className="px-3 py-2.5 text-right text-sm font-medium text-muted">
                    Giá trị quyết toán trước thuế
                  </td>
                  <td className="px-2 py-2.5 text-right text-sm font-semibold tabular-nums text-ink">
                    {formatVnd(tongTruoc)}
                  </td>
                  {canEdit ? <td /> : null}
                </tr>
                <tr className="bg-soft/40">
                  <td colSpan={9} className="px-3 py-2.5 text-right text-sm text-muted">
                    VAT{vatHs != null ? ` (${vatHs}%)` : ""}
                  </td>
                  <td className="px-2 py-2.5 text-right text-sm tabular-nums text-ink">
                    {vat == null ? "Chưa nhập thuế CT" : formatVnd(vat)}
                  </td>
                  {canEdit ? <td /> : null}
                </tr>
                <tr className="bg-soft/60">
                  <td colSpan={9} className="px-3 py-2.5 text-right text-sm font-semibold text-ink">
                    Giá trị quyết toán sau thuế
                  </td>
                  <td className="px-2 py-2.5 text-right text-base font-semibold tabular-nums text-primary">
                    {tongSau == null ? "—" : formatVnd(tongSau)}
                  </td>
                  {canEdit ? <td /> : null}
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
