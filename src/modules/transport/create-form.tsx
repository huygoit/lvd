"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Save, Trash2, Truck, Wallet, X } from "lucide-react";
import { callApi } from "@/shared/client/api";
import { NgayNhap } from "@/shared/components/ngay-nhap";
import { Button } from "@/shared/components/ui/button";
import { cn } from "@/shared/lib/cn";
import { digitsVnd, formatVnd } from "@/shared/lib/money";
import {
  donViMacDinh,
  transportPricingLabel,
  transportStatusLabel,
  transportUnits,
  type TransportPricing,
} from "@/modules/transport/fields";
import { contractStatusList, contractStatusMoTa } from "@/shared/catalog/contract-status";

type Project = { id: string; code: string; name: string };
type Partner = { id: string; code: string; name: string };

type Line = {
  key: string;
  name: string;
  routeText: string;
  unit: string;
  quantity: string;
  unitPrice: string;
  note: string;
};

const o = "h-9 w-full rounded-md border border-line bg-white px-3 text-sm text-ink outline-none focus:border-primary";
const cell = "box-border h-9 w-full rounded-md border border-transparent bg-transparent px-2 py-0 text-sm text-ink outline-none hover:border-line focus:border-primary focus:bg-white";
const num = cn(cell, "text-right tabular-nums");
const tieuDe = "h-10 px-2 text-left align-middle text-sm font-medium";
const tieuDeSo = "h-10 px-2 text-right align-middle text-sm font-medium tabular-nums";

function thanhTien(qty: string, price: string) {
  const q = Number(String(qty).replace(",", "."));
  const don = Number(String(price).replace(/\D/g, ""));
  if (!Number.isFinite(q) || q <= 0 || !don) return 0;
  return Math.round(q * don);
}

function dongTrong(rate: string, unit: string): Line {
  return { key: crypto.randomUUID(), name: "", routeText: "", unit, quantity: "", unitPrice: rate, note: "" };
}

/** Form thêm HĐ vận chuyển — cùng nội dung sheet bên công trình, thêm chọn công trình. */
export function TransportCreateForm({
  projects,
  carriers,
}: {
  projects: Project[];
  carriers: Partner[];
}) {
  const router = useRouter();
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [partnerId, setPartnerId] = useState(carriers[0]?.id ?? "");
  const [name, setName] = useState("");
  const [pricingKind, setPricingKind] = useState<TransportPricing>("theo_chuyen");
  const [signedOn, setSignedOn] = useState("");
  const [unitPrice, setUnitPrice] = useState("");
  const [note, setNote] = useState("");
  const [status, setStatus] = useState("dang_thuc_hien");
  const [lines, setLines] = useState<Line[]>([dongTrong("", "chuyến")]);
  const [loi, setLoi] = useState("");
  const [dangLuu, setDangLuu] = useState(false);

  const tongDong = useMemo(
    () => lines.reduce((tong, dong) => tong + thanhTien(dong.quantity, dong.unitPrice), 0),
    [lines],
  );

  async function luu() {
    if (!projectId) {
      setLoi("Chọn công trình.");
      return;
    }
    setDangLuu(true);
    setLoi("");
    try {
      await callApi(`/api/cong-trinh/${projectId}/van-chuyen`, {
        method: "POST",
        body: JSON.stringify({
          partnerId,
          name,
          pricingKind,
          signedOn,
          unitPrice,
          note,
          status,
          lines: lines.map((dong) => ({
            name: dong.name,
            routeText: dong.routeText,
            unit: dong.unit,
            quantity: dong.quantity,
            unitPrice: dong.unitPrice,
            note: dong.note,
          })),
        }),
      });
      router.push("/hop-dong?loai=van-chuyen");
      router.refresh();
    } catch (caught) {
      setLoi(caught instanceof Error ? caught.message : "Không lưu được hợp đồng vận chuyển.");
      setDangLuu(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-[18px] border border-line bg-white p-4 shadow-[var(--shadow-card)]">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Truck className="size-4" aria-hidden />
          </span>
          <div>
            <p className="text-base font-semibold text-ink">Thêm hợp đồng vận chuyển</p>
            <div className="mt-1 flex flex-wrap gap-2">
              <span className="inline-flex h-7 items-center rounded-full border border-line bg-white px-3 text-xs font-medium text-muted">
                {transportStatusLabel[status as keyof typeof transportStatusLabel] ?? status}
              </span>
              <span className="inline-flex h-7 items-center rounded-full border border-primary/30 bg-primary/10 px-3 text-xs font-semibold text-primary">
                {transportPricingLabel[pricingKind] ?? pricingKind}
              </span>
            </div>
          </div>
        </div>
        <dl className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-soft px-4 py-2">
          <div className="flex items-center gap-1.5">
            <dt className="text-xs text-muted">Số dòng</dt>
            <dd className="text-sm font-semibold tabular-nums text-ink">{lines.length}</dd>
          </div>
          <div className="flex items-center gap-1.5 rounded-lg bg-primary/10 px-2 py-1 text-primary">
            <Wallet className="size-3.5 shrink-0" aria-hidden />
            <dt className="text-xs text-primary">Tổng thanh toán</dt>
            <dd className="text-sm font-semibold tabular-nums">{formatVnd(tongDong)}</dd>
          </div>
        </dl>
      </div>

      {loi ? (
        <p className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">
          {loi}
        </p>
      ) : null}
      {carriers.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line bg-soft px-3 py-4 text-sm text-muted">
          Chưa có đối tác vai trò vận tải. Thêm ở Đối tác rồi gán vai trò Vận tải.
        </p>
      ) : null}
      {projects.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line bg-soft px-3 py-4 text-sm text-muted">
          Chưa có công trình để gắn hợp đồng.
        </p>
      ) : null}

      <div className="space-y-3 rounded-2xl border border-line bg-white px-4 py-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm sm:col-span-2">
            <span className="text-xs font-medium text-muted">Công trình</span>
            <select className={o} value={projectId} onChange={(event) => setProjectId(event.target.value)}>
              <option value="">Chọn công trình</option>
              {projects.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code} · {item.name}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-xs font-medium text-muted">Nhà xe / đơn vị vận tải</span>
            <select className={o} value={partnerId} onChange={(event) => setPartnerId(event.target.value)}>
              <option value="">Chọn nhà xe</option>
              {carriers.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-xs font-medium text-muted">Cách tính cước</span>
            <select
              className={o}
              value={pricingKind}
              onChange={(event) => {
                const next = event.target.value as TransportPricing;
                setPricingKind(next);
                setLines((current) => current.map((item) => ({ ...item, unit: donViMacDinh(next) })));
              }}
            >
              {Object.entries(transportPricingLabel).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm sm:col-span-2">
            <span className="text-xs font-medium text-muted">Tên hợp đồng</span>
            <input className={o} value={name} onChange={(event) => setName(event.target.value)} placeholder="Vận chuyển kính Dom C" />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-xs font-medium text-muted">Ngày ký</span>
            <NgayNhap value={signedOn} onChange={setSignedOn} />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-xs font-medium text-muted">Đơn giá mặc định</span>
            <input
              className={cn(o, "text-right tabular-nums")}
              value={unitPrice ? formatVnd(Number(unitPrice)) : ""}
              onChange={(event) => setUnitPrice(digitsVnd(event.target.value))}
              inputMode="numeric"
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-xs font-medium text-muted">Trạng thái</span>
            <select
              className={o}
              value={status}
              title={contractStatusMoTa[status as keyof typeof contractStatusMoTa]}
              onChange={(event) => setStatus(event.target.value)}
            >
              {contractStatusList.map((id) => (
                <option key={id} value={id} title={contractStatusMoTa[id]}>
                  {transportStatusLabel[id]}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm sm:col-span-2">
            <span className="text-xs font-medium text-muted">Ghi chú</span>
            <input className={o} value={note} onChange={(event) => setNote(event.target.value)} />
          </label>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-line bg-white">
        <table className="w-full min-w-[960px] text-sm">
          <thead>
            <tr className="border-b border-line bg-soft text-muted">
              <th className={tieuDe}>Nội dung</th>
              <th className={tieuDe}>Tuyến</th>
              <th className={cn(tieuDe, "w-24")}>ĐVT</th>
              <th className={cn(tieuDeSo, "w-24")}>SL</th>
              <th className={cn(tieuDeSo, "w-28")}>Đơn giá</th>
              <th className={cn(tieuDeSo, "w-28")}>Thành tiền</th>
              <th className={cn(tieuDe, "w-16")}>Xóa</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((dong) => (
              <tr key={dong.key} className="border-b border-line last:border-0">
                <td className="p-0 align-top">
                  <input
                    className={cell}
                    value={dong.name}
                    onChange={(event) =>
                      setLines((current) => current.map((item) => (item.key === dong.key ? { ...item, name: event.target.value } : item)))
                    }
                  />
                </td>
                <td className="p-0 align-top">
                  <input
                    className={cell}
                    value={dong.routeText}
                    onChange={(event) =>
                      setLines((current) =>
                        current.map((item) => (item.key === dong.key ? { ...item, routeText: event.target.value } : item)),
                      )
                    }
                    placeholder="Kho → công trình"
                  />
                </td>
                <td className="p-0 align-top">
                  <select
                    className={cell}
                    value={dong.unit}
                    onChange={(event) =>
                      setLines((current) => current.map((item) => (item.key === dong.key ? { ...item, unit: event.target.value } : item)))
                    }
                  >
                    {transportUnits.map((unit) => (
                      <option key={unit} value={unit}>
                        {unit}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="p-0 align-top">
                  <input
                    className={num}
                    value={dong.quantity}
                    onChange={(event) =>
                      setLines((current) =>
                        current.map((item) => (item.key === dong.key ? { ...item, quantity: event.target.value } : item)),
                      )
                    }
                  />
                </td>
                <td className="p-0 align-top">
                  <input
                    className={num}
                    value={dong.unitPrice ? formatVnd(Number(dong.unitPrice)) : ""}
                    onChange={(event) =>
                      setLines((current) =>
                        current.map((item) => (item.key === dong.key ? { ...item, unitPrice: digitsVnd(event.target.value) } : item)),
                      )
                    }
                    inputMode="numeric"
                  />
                </td>
                <td className="p-0 align-top">
                  <span className="flex h-9 items-center justify-end px-2 text-sm font-medium tabular-nums">
                    {formatVnd(thanhTien(dong.quantity, dong.unitPrice))}
                  </span>
                </td>
                <td className="p-0 align-top">
                  <button
                    type="button"
                    disabled={lines.length <= 1}
                    onClick={() => setLines((current) => current.filter((item) => item.key !== dong.key))}
                    className="flex h-9 items-center px-2 text-xs font-semibold text-danger hover:bg-danger/10 disabled:opacity-40"
                  >
                    <Trash2 className="size-4" aria-hidden /> Xóa
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1.5"
          onClick={() => setLines((current) => [...current, dongTrong(unitPrice, donViMacDinh(pricingKind))])}
        >
          <Plus className="size-4" />
          Thêm dòng
        </Button>
        <div className="flex gap-2">
          <Button type="button" variant="outline" className="gap-1.5" onClick={() => router.push("/hop-dong?loai=van-chuyen")}>
            <X className="size-4" aria-hidden />
            Hủy
          </Button>
          <Button
            type="button"
            className="gap-1.5"
            disabled={dangLuu || carriers.length === 0 || projects.length === 0}
            onClick={() => void luu()}
          >
            <Save className="size-4" />
            {dangLuu ? "Đang lưu" : "Lưu hợp đồng"}
          </Button>
        </div>
      </div>
    </div>
  );
}
