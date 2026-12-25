"use client";

import { useEffect, useMemo, useState } from "react";
import { Factory, FileText, Package, Trash2, Truck, X } from "lucide-react";
import { callApi } from "@/shared/client/api";
import { GioNgayChon } from "@/shared/components/gio-ngay-chon";
import { formatStockQty } from "@/shared/catalog/stock";
import { Button } from "@/shared/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/shared/components/ui/sheet";
import { cn } from "@/shared/lib/cn";
import { digitsVnd, formatCount } from "@/shared/lib/money";

type NoiDen = "cong_trinh" | "xuong" | "ncc";

type DongKho = {
  materialId: string;
  code: string;
  name: string;
  unit: string;
  qty: number;
};

type ProjectChoice = { id: string; code: string; name: string };

type Workshop = {
  id: string;
  name: string;
  ready: boolean;
  representativeName: string;
  contactName: string;
};

type Supplier = {
  id: string;
  name: string;
  representativeName: string;
  contactName: string;
};

type Contract = {
  id: string;
  code: string;
  name: string;
  statusLabel: string;
  partnerId: string;
};

type TeamNhan = {
  id: string;
  name: string;
  role: string;
  roleLabel: string;
  endedOn: string;
};

type Meta = {
  lines: DongKho[];
  projects: ProjectChoice[];
  workshops: Workshop[];
  suppliers: Supplier[];
  carriers: { id: string; name: string }[];
  staff: { id: string; name: string }[];
  team: TeamNhan[];
  contracts: Contract[];
};

type DongGiao = DongKho & { sl: string };

const o = "h-10 w-full rounded-lg border border-line bg-white px-3 text-sm text-ink outline-none focus:border-primary";
const oSl = "h-10 w-full rounded-lg border border-line px-3 text-right text-sm font-semibold tabular-nums outline-none focus:border-primary";

function so(milli: number) {
  return formatStockQty(milli);
}

function qtyMilliTuChuoi(value: string) {
  const raw = value.trim().replace(",", ".");
  const amount = Number(raw);
  if (!raw || !Number.isFinite(amount) || amount <= 0) return null;
  const qty = Math.round(amount * 1000);
  if (qty <= 0 || qty > 1_000_000_000) return null;
  return qty;
}

function nguoiNhanMacDinhXuong(item: { representativeName: string; contactName: string } | undefined) {
  if (item?.contactName) return "lien_lac";
  if (item?.representativeName) return "dai_dien";
  return "";
}

export function StockShip({
  open,
  onClose,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [noi, setNoi] = useState<NoiDen>("cong_trinh");
  const [projectId, setProjectId] = useState("");
  const [xuong, setXuong] = useState("");
  const [hopDongId, setHopDongId] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [nguoiGiaoId, setNguoiGiaoId] = useState("");
  const [nguoiNhanId, setNguoiNhanId] = useState("");
  const [doiTacId, setDoiTacId] = useState("");
  const [cuoc, setCuoc] = useState("");
  const [luc, setLuc] = useState("");
  const [rows, setRows] = useState<DongGiao[]>([]);
  const [tim, setTim] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const homNay = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
  const teamDangLam = useMemo(
    () => (meta?.team ?? []).filter((item) => item.name && (!item.endedOn || item.endedOn >= homNay)),
    [meta?.team, homNay],
  );
  const hopTheoXuong = useMemo(
    () => (meta?.contracts ?? []).filter((item) => item.partnerId === xuong),
    [meta?.contracts, xuong],
  );
  const xuongDangChon = meta?.workshops.find((item) => item.id === xuong);
  const nccDangChon = meta?.suppliers.find((item) => item.id === supplierId);
  const khoGoc = meta?.lines ?? [];
  const daXoa = khoGoc.filter((item) => !rows.some((row) => row.materialId === item.materialId));
  const rowsHien = rows.filter((row) => {
    const q = tim.trim().toLocaleLowerCase("vi");
    return !q || `${row.code} ${row.name}`.toLocaleLowerCase("vi").includes(q);
  });

  useEffect(() => {
    if (!open) return;
    setNoi("cong_trinh");
    setProjectId("");
    setXuong("");
    setHopDongId("");
    setSupplierId("");
    setNguoiGiaoId("");
    setNguoiNhanId("");
    setDoiTacId("");
    setCuoc("");
    setLuc("");
    setTim("");
    setError("");
    const huy = new AbortController();
    callApi<Meta>("/api/kho/giao", { signal: huy.signal })
      .then((data) => {
        if (huy.signal.aborted) return;
        setMeta(data);
        setRows(data.lines.map((line) => ({ ...line, sl: so(line.qty) })));
        setXuong(data.workshops[0]?.id ?? "");
        setSupplierId(data.suppliers.find((item) => item.representativeName || item.contactName)?.id ?? data.suppliers[0]?.id ?? "");
      })
      .catch((caught) => {
        if (!huy.signal.aborted) setError(caught instanceof Error ? caught.message : "Không tải được form giao hàng.");
      });
    return () => huy.abort();
  }, [open]);

  useEffect(() => {
    if (!open || !projectId || (noi !== "cong_trinh" && noi !== "xuong")) return;
    const huy = new AbortController();
    callApi<Meta>(`/api/kho/giao?projectId=${encodeURIComponent(projectId)}`, { signal: huy.signal })
      .then((data) => {
        if (huy.signal.aborted) return;
        setMeta((hien) => hien ? { ...hien, team: data.team, contracts: data.contracts } : data);
      })
      .catch(() => {
        if (!huy.signal.aborted) setMeta((hien) => hien ? { ...hien, team: [], contracts: [] } : hien);
      });
    return () => huy.abort();
  }, [open, projectId, noi]);

  useEffect(() => {
    if (!open || noi !== "cong_trinh") return;
    setNguoiNhanId((hien) => {
      if (hien && teamDangLam.some((item) => item.id === hien)) return hien;
      return teamDangLam.find((item) => item.role === "doi_truong")?.id ?? "";
    });
  }, [open, noi, teamDangLam]);

  useEffect(() => {
    if (!open || (noi !== "xuong" && noi !== "ncc")) return;
    const nguon = noi === "xuong" ? xuongDangChon : nccDangChon;
    setNguoiNhanId((hien) => {
      if (hien === "lien_lac" && nguon?.contactName) return hien;
      if (hien === "dai_dien" && nguon?.representativeName) return hien;
      return nguoiNhanMacDinhXuong(nguon);
    });
  }, [open, noi, xuongDangChon, nccDangChon]);

  function doiNoi(next: NoiDen) {
    setNoi(next);
    setNguoiNhanId("");
    setHopDongId("");
    if (error) setError("");
  }

  async function gui() {
    setSaving(true);
    setError("");
    try {
      if (noi !== "ncc" && !projectId) throw new Error("Chọn công trình.");
      if (noi === "xuong" && !xuong) throw new Error("Chọn nhà xưởng.");
      if (noi === "xuong" && !hopDongId) throw new Error("Chọn hợp đồng gia công.");
      if (noi === "ncc" && !supplierId) throw new Error("Chọn nhà cung cấp để trả hàng.");
      if (!nguoiGiaoId) throw new Error("Chọn người giao.");
      if (!nguoiNhanId) throw new Error("Chọn người nhận.");
      if (!luc) throw new Error("Chọn ngày giờ dự kiến hàng tới.");
      if (!rows.length) throw new Error("Giữ lại ít nhất một vật tư để giao.");
      const lines = rows.map((row) => {
        const qty = qtyMilliTuChuoi(row.sl);
        if (qty == null) throw new Error(`Số lượng ${row.code} không hợp lệ.`);
        if (qty > row.qty) throw new Error(`${row.code} chỉ còn ${so(row.qty)} trong kho.`);
        return { materialId: row.materialId, qty: row.sl };
      });
      const saved = await callApi<{ code: string }>("/api/kho/giao", {
        method: "POST",
        body: JSON.stringify({
          destination: noi,
          projectId: noi === "ncc" ? "" : projectId,
          workshopId: noi === "xuong" ? xuong : "",
          fabricationContractId: noi === "xuong" ? hopDongId : "",
          supplierId: noi === "ncc" ? supplierId : "",
          shipperId: nguoiGiaoId,
          receiverId: nguoiNhanId,
          carrierId: doiTacId,
          freightAmount: cuoc ? Number(cuoc.replace(/\./g, "")) : null,
          expectedAt: luc,
          lines,
        }),
      });
      onDone(`Đã tạo ${saved.code}. Người nhận sẽ xác nhận khi hàng tới.`);
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không giao được.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <SheetContent className="z-[60] sm:w-[820px] sm:max-w-none">
        <SheetHeader>
          <SheetTitle>Giao hàng từ kho</SheetTitle>
          <SheetDescription>Chọn nơi hàng đến, thông tin giao nhận và vật tư xuất từ kho công ty.</SheetDescription>
        </SheetHeader>
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {error ? <p role="alert" className="rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p> : null}
          <div className="grid gap-2 sm:grid-cols-3">
            {([
              ["cong_trinh", "Đến công trình"],
              ["xuong", "Đến nhà xưởng"],
              ["ncc", "Trả nhà cung cấp"],
            ] as const).map(([id, label]) => (
              <button key={id} type="button" onClick={() => doiNoi(id)} className={id === noi ? "h-11 rounded-xl border border-primary bg-primary/10 text-sm font-semibold text-primary" : "h-11 rounded-xl border border-line bg-white text-sm font-medium text-ink"}>
                {label}
              </button>
            ))}
          </div>

          {/* Panel giao nhận thu gọn được để ưu tiên danh sách vật tư. */}
          <details open className="rounded-2xl border border-line bg-soft/40 p-4">
            <summary className="cursor-pointer text-sm font-semibold text-ink">Thông tin giao nhận</summary>
            <div className="mt-3 space-y-3">
              {noi !== "ncc" ? (
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-muted">Công trình</span>
                  <select value={projectId} onChange={(event) => { setProjectId(event.target.value); setHopDongId(""); setNguoiNhanId(""); }} className={o}>
                    <option value="">Chọn công trình…</option>
                    {(meta?.projects ?? []).map((item) => (
                      <option key={item.id} value={item.id}>{item.code} · {item.name}</option>
                    ))}
                  </select>
                </label>
              ) : (
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-muted">Nhà cung cấp</span>
                  <select value={supplierId} onChange={(event) => { setSupplierId(event.target.value); setNguoiNhanId(""); }} className={o}>
                    <option value="">Chọn nhà cung cấp…</option>
                    {(meta?.suppliers ?? []).map((item) => (
                      <option key={item.id} value={item.id}>{item.name}</option>
                    ))}
                  </select>
                </label>
              )}

              {noi === "xuong" ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block space-y-1.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
                      <Factory className="size-3.5" aria-hidden />
                      Nhà xưởng nhận
                    </span>
                    <select value={xuong} onChange={(event) => { setXuong(event.target.value); setHopDongId(""); setNguoiNhanId(""); }} className={o}>
                      {(meta?.workshops ?? []).map((item) => (
                        <option key={item.id} value={item.id}>{item.name}{item.ready ? "" : " · chưa có người nhận"}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
                      <FileText className="size-3.5" aria-hidden />
                      Hợp đồng gia công
                    </span>
                    {!projectId ? (
                      <p className="rounded-xl border border-dashed border-line bg-white px-3 py-2.5 text-sm text-muted">Chọn công trình trước.</p>
                    ) : hopTheoXuong.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-amber-300 bg-amber-50 px-3 py-2.5 text-sm text-amber-800">Xưởng này chưa có HĐ đã ký / đang thực hiện trên công trình.</p>
                    ) : (
                      <select value={hopDongId} onChange={(event) => setHopDongId(event.target.value)} className={o}>
                        <option value="">Chọn hợp đồng…</option>
                        {hopTheoXuong.map((item) => (
                          <option key={item.id} value={item.id}>{item.code} · {item.name || "Không tên"} · {item.statusLabel}</option>
                        ))}
                      </select>
                    )}
                  </label>
                </div>
              ) : null}

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-muted">Người giao</span>
                  <select value={nguoiGiaoId} onChange={(event) => setNguoiGiaoId(event.target.value)} className={o} aria-label="Người giao">
                    <option value="">Chọn nhân viên…</option>
                    {(meta?.staff ?? []).map((item) => (
                      <option key={item.id} value={item.id}>{item.name}</option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-muted">Người nhận</span>
                  <select value={nguoiNhanId} onChange={(event) => setNguoiNhanId(event.target.value)} className={o} aria-label="Người nhận">
                    <option value="">Chọn người nhận…</option>
                    {noi === "cong_trinh"
                      ? teamDangLam.map((item) => (
                          <option key={item.id} value={item.id}>{item.name} · {item.roleLabel}</option>
                        ))
                      : (
                        <>
                          {(noi === "xuong" ? xuongDangChon : nccDangChon)?.representativeName ? (
                            <option value="dai_dien">Người đại diện · {(noi === "xuong" ? xuongDangChon : nccDangChon)?.representativeName}</option>
                          ) : null}
                          {(noi === "xuong" ? xuongDangChon : nccDangChon)?.contactName ? (
                            <option value="lien_lac">Người liên lạc · {(noi === "xuong" ? xuongDangChon : nccDangChon)?.contactName}</option>
                          ) : null}
                        </>
                      )}
                  </select>
                  {noi === "cong_trinh" && projectId && teamDangLam.length === 0 ? (
                    <p role="alert" className="text-xs font-medium text-danger">Công trình chưa có team thi công nên không thể nhận hàng.</p>
                  ) : null}
                </label>
                <label className="block space-y-1.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
                    <Truck className="size-3.5" aria-hidden />
                    Đối tác giao hàng
                  </span>
                  <select value={doiTacId} onChange={(event) => setDoiTacId(event.target.value)} className={o}>
                    <option value="">Không chọn</option>
                    {(meta?.carriers ?? []).map((item) => (
                      <option key={item.id} value={item.id}>{item.name}</option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-muted">Cước phí vận chuyển</span>
                  <input
                    inputMode="numeric"
                    value={cuoc}
                    placeholder="Không bắt buộc"
                    aria-label="Cước phí vận chuyển"
                    onChange={(event) => {
                      const digits = digitsVnd(event.target.value);
                      setCuoc(digits === "" ? "" : formatCount(Number(digits)));
                    }}
                    className={cn(o, "text-right tabular-nums")}
                  />
                </label>
              </div>
              <div>
                <span className="text-xs font-medium text-muted">Ngày giờ dự kiến hàng tới</span>
                <div className="mt-1">
                  <GioNgayChon onChange={setLuc} />
                </div>
              </div>
            </div>
          </details>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
                <Package className="size-4" aria-hidden />
                Vật tư cần giao
              </p>
              <p className="text-xs text-muted">{rows.length} dòng từ kho công ty</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <input value={tim} onChange={(event) => setTim(event.target.value)} placeholder="Lọc mã, tên vật tư" className={`${o} max-w-sm`} />
              {daXoa.length ? (
                <select
                  value=""
                  aria-label="Thêm lại vật tư"
                  onChange={(event) => {
                    const item = khoGoc.find((row) => row.materialId === event.target.value);
                    if (!item) return;
                    setRows((current) => [...current, { ...item, sl: so(item.qty) }]);
                  }}
                  className={`${o} max-w-[240px]`}
                >
                  <option value="">Thêm lại vật tư…</option>
                  {daXoa.map((item) => (
                    <option key={item.materialId} value={item.materialId}>{item.code} · {item.name}</option>
                  ))}
                </select>
              ) : null}
            </div>
            {!meta ? <p className="text-sm text-muted">Đang tải tồn kho...</p> : null}
            {meta && khoGoc.length === 0 ? <p className="text-sm text-muted">Kho công ty chưa có vật tư để giao.</p> : null}
            {meta && khoGoc.length > 0 && rows.length === 0 ? <p className="text-sm text-muted">Đã xóa hết vật tư. Thêm lại mã cần giao.</p> : null}
            <div className="space-y-2">
              {rowsHien.map((row) => (
                <div key={row.materialId} className="grid gap-3 rounded-2xl border border-line bg-white px-3 py-3 sm:grid-cols-[1fr_120px_auto]">
                  <span>
                    <span className="block text-sm font-semibold text-ink">{row.code} · {row.name}</span>
                    <span className="mt-1 block text-xs text-muted">Tồn kho {so(row.qty)} {row.unit}</span>
                  </span>
                  <input
                    inputMode="decimal"
                    value={row.sl}
                    aria-label={`Số lượng ${row.code}`}
                    onChange={(event) => setRows((current) => current.map((item) => item.materialId === row.materialId ? { ...item, sl: event.target.value } : item))}
                    className={oSl}
                  />
                  <button
                    type="button"
                    className="inline-flex h-10 items-center justify-center rounded-lg border border-line px-3 text-sm text-danger hover:bg-danger/5"
                    aria-label={`Xóa ${row.code} khỏi danh sách giao`}
                    onClick={() => setRows((current) => current.filter((item) => item.materialId !== row.materialId))}
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
        <SheetFooter className="flex items-center justify-end gap-2">
          <Button type="button" variant="outline" className="gap-1.5" onClick={onClose}>
            <X className="size-4" />
            Đóng
          </Button>
          <Button type="button" className="gap-1.5" onClick={() => void gui()} disabled={saving || !meta}>
            <Truck className="size-4" />
            {saving ? "Đang giao" : "Giao hàng"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
