"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Factory, FileText, Package, Truck, X } from "lucide-react";
import { callApi } from "@/shared/client/api";
import { GioNgayChon } from "@/shared/components/gio-ngay-chon";
import { formatStockQty } from "@/shared/catalog/stock";
import { Button } from "@/shared/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/shared/components/ui/sheet";
import { cn } from "@/shared/lib/cn";
import { digitsVnd, formatCount } from "@/shared/lib/money";

type PlanLine = {
  lineId: string;
  code: string;
  name: string;
  unit: string;
  lengthMm: number;
  ordered: number;
  site: number;
  kho: number;
  xuong: number;
  shipping: number;
  remaining: number;
};

type Workshop = {
  id: string;
  name: string;
  ready: boolean;
  phone: string;
  representativeName: string;
  representativeTitle: string;
  contactName: string;
  contactTitle: string;
  contactPhone: string;
};

type TeamNhan = {
  id: string;
  name: string;
  phone: string;
  role: string;
  roleLabel: string;
  endedOn: string;
};

type Contract = {
  id: string;
  code: string;
  name: string;
  status: string;
  statusLabel: string;
  partnerId: string;
  partnerName: string;
};

type DoiTac = { id: string; name: string };

type NguoiGiaoDon = { id: "dai_dien" | "lien_lac"; name: string; title: string; phone: string };

type Plan = {
  code: string;
  lines: PlanLine[];
  workshops: Workshop[];
  contracts: Contract[];
  carriers: DoiTac[];
  shippers: NguoiGiaoDon[];
};

type MetaKhac = { workshops: Workshop[]; contracts: Contract[]; carriers: DoiTac[] };

type Dong = PlanLine & { chon: boolean; qty: string };

type DonLuaChon = {
  id: string;
  code: string;
  supplierName: string;
  status: string;
  canShip: boolean;
};

/** Giá trị đặc biệt trong dropdown đơn — giao nội dung tự do, không gắn đơn. */
export const HANG_HOA_KHAC = "__hang_hoa_khac__";

// Ô đang lỗi validate phía client — dùng scroll/focus.
type LoiO = "" | "luc" | "hopDong" | "donHang" | "noiDung" | "nguoiGiao" | "nguoiNhan";

const o = "h-10 w-full rounded-lg border border-line bg-white px-3 text-sm text-ink outline-none focus:border-primary";
const oLoi = "h-10 w-full rounded-lg border border-danger bg-white px-3 text-sm text-ink outline-none focus:border-danger";
const oSl = "h-10 w-full rounded-lg border border-line px-3 text-right text-sm font-semibold tabular-nums outline-none focus:border-primary disabled:bg-soft";
const oSlLoi = "h-10 w-full rounded-lg border border-danger bg-danger/5 px-3 text-right text-sm font-semibold tabular-nums text-danger outline-none focus:border-danger disabled:bg-soft";

function so(milli: number) {
  return formatStockQty(milli);
}

function dai(mm: number) {
  if (!mm) return "";
  const met = Math.round(mm / 10) / 100;
  return Number.isInteger(met) ? `${met} m` : `${String(met).replace(".", ",")} m`;
}

// Đổi chuỗi SL form → milli (cùng quy ước API). null = không hợp lệ.
function qtyMilliTuChuoi(value: string) {
  const raw = value.trim().replace(",", ".");
  const amount = Number(raw);
  if (!raw || !Number.isFinite(amount) || amount <= 0) return null;
  const qty = Math.round(amount * 1000);
  if (qty <= 0 || qty > 1_000_000_000) return null;
  return qty;
}

function dongTuPlan(data: Plan): Dong[] {
  return data.lines.map((line) => ({
    ...line,
    chon: line.remaining > 0,
    qty: line.remaining > 0 ? so(line.remaining) : "",
  }));
}

export function ProjectShip({
  projectId,
  orderId = "",
  open,
  onClose,
  onDone,
  chonDon = false,
}: {
  projectId: string;
  orderId?: string;
  open: boolean;
  onClose: () => void;
  onDone: (message: string) => void;
  /** true = hiện dropdown chọn đơn trong khối hàng hóa (tab Vận chuyển). */
  chonDon?: boolean;
}) {
  const [donHang, setDonHang] = useState<DonLuaChon[] | null>(null);
  const [donId, setDonId] = useState(chonDon ? "" : orderId);
  const [goiPlan, setGoiPlan] = useState<{ orderId: string; plan: Plan } | null>(null);
  const [metaKhac, setMetaKhac] = useState<MetaKhac | null>(null);
  const [carriers, setCarriers] = useState<DoiTac[]>([]);
  const [rows, setRows] = useState<Dong[]>([]);
  const [noiDung, setNoiDung] = useState("");
  const [noi, setNoi] = useState<"cong_trinh" | "kho" | "xuong">("cong_trinh");
  const [xuong, setXuong] = useState("");
  const [hopDongId, setHopDongId] = useState("");
  const [luc, setLuc] = useState("");
  const [doiTacId, setDoiTacId] = useState("");
  const [cuoc, setCuoc] = useState("");
  const [nhanVien, setNhanVien] = useState<{ id: string; name: string }[]>([]);
  const [nguoiGiaoId, setNguoiGiaoId] = useState("");
  const [team, setTeam] = useState<TeamNhan[]>([]);
  const [nguoiNhanId, setNguoiNhanId] = useState("");
  const [error, setError] = useState("");
  const [loiO, setLoiO] = useState<LoiO>("");
  // Dòng vật tư đang lỗi SL — highlight + focus ô số lượng.
  const [loiDongId, setLoiDongId] = useState("");
  const [saving, setSaving] = useState(false);

  const khoiLucRef = useRef<HTMLDivElement>(null);
  const gioRef = useRef<HTMLSelectElement>(null);
  const khoiHopDongRef = useRef<HTMLLabelElement>(null);
  const hopDongRef = useRef<HTMLSelectElement>(null);
  const khoiDonRef = useRef<HTMLDivElement>(null);
  const donRef = useRef<HTMLSelectElement>(null);
  const khoiNoiDungRef = useRef<HTMLDivElement>(null);
  const noiDungRef = useRef<HTMLTextAreaElement>(null);
  const khoiNguoiGiaoRef = useRef<HTMLLabelElement>(null);
  const nguoiGiaoRef = useRef<HTMLSelectElement>(null);
  const khoiNguoiNhanRef = useRef<HTMLLabelElement>(null);
  const nguoiNhanRef = useRef<HTMLSelectElement>(null);
  const dongRefs = useRef(new Map<string, HTMLLabelElement>());
  const qtyRefs = useRef(new Map<string, HTMLInputElement>());

  const orderHieuLuc = chonDon ? donId : orderId;
  const hangKhac = orderHieuLuc === HANG_HOA_KHAC;
  // Chỉ hiện plan khớp đơn đang chọn — đổi đơn thì ẩn dòng cũ ngay, không cần reset sync trong effect.
  const plan = !hangKhac && goiPlan?.orderId === orderHieuLuc ? goiPlan.plan : null;
  const rowsHien = plan ? rows : [];
  const nguonXuong = hangKhac ? metaKhac : plan;

  const hopTheoXuong = useMemo(
    () => (nguonXuong?.contracts ?? []).filter((item) => item.partnerId === xuong),
    [nguonXuong?.contracts, xuong],
  );
  const homNay = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
  const teamDangLam = useMemo(
    () => team.filter((item) => item.name && (!item.endedOn || item.endedOn >= homNay)),
    [team, homNay],
  );
  const xuongDangChon = (nguonXuong?.workshops ?? []).find((item) => item.id === xuong);
  const giaoTuDon = Boolean(orderHieuLuc) && !hangKhac;
  const nguoiGiaoDon = plan?.shippers ?? [];

  // Đến công trình: mặc định đội trưởng khi team đã tải.
  useEffect(() => {
    if (!open || noi !== "cong_trinh") return;
    setNguoiNhanId((hien) => {
      if (hien && teamDangLam.some((item) => item.id === hien)) return hien;
      return teamDangLam.find((item) => item.role === "doi_truong")?.id ?? "";
    });
  }, [open, noi, teamDangLam]);

  // Đến nhà xưởng: mặc định người liên lạc, không có thì người đại diện.
  useEffect(() => {
    if (!open || noi !== "xuong") return;
    setNguoiNhanId((hien) => {
      if (hien === "lien_lac" && xuongDangChon?.contactName) return hien;
      if (hien === "dai_dien" && xuongDangChon?.representativeName) return hien;
      return nguoiNhanMacDinhXuong(xuongDangChon);
    });
  }, [open, noi, xuongDangChon]);

  // Tải đối tác vận tải + danh sách nhân viên khi mở form.
  useEffect(() => {
    if (!open) return;
    const huy = new AbortController();
    callApi<{ carriers: DoiTac[] }>(`/api/cong-trinh/${projectId}/van-chuyen`, { signal: huy.signal })
      .then((data) => {
        if (huy.signal.aborted) return;
        setCarriers(data.carriers);
      })
      .catch(() => {
        // Không chặn form; plan đơn sẽ bổ sung carriers nếu có.
      });
    callApi<{ rows: { id: string; name: string }[] }>("/api/nhan-su", { signal: huy.signal })
      .then((data) => {
        if (huy.signal.aborted) return;
        setNhanVien(data.rows);
      })
      .catch(() => {
        // Form vẫn mở được; thiếu list thì chọn người giao sẽ báo lỗi.
      });
    callApi<{ members: TeamNhan[] }>(`/api/cong-trinh/${projectId}/team`, { signal: huy.signal })
      .then((data) => {
        if (huy.signal.aborted) return;
        setTeam(data.members);
      })
      .catch(() => {
        if (huy.signal.aborted) return;
        setTeam([]);
      });
    return () => huy.abort();
  }, [open, projectId]);

  // Tab vận chuyển: tải danh sách đơn còn hàng khi mở sheet.
  useEffect(() => {
    if (!open || !chonDon) return;
    const huy = new AbortController();
    callApi<DonLuaChon[]>(`/api/cong-trinh/${projectId}/don-hang`, { signal: huy.signal })
      .then((rowsApi) => {
        if (huy.signal.aborted) return;
        setDonHang(rowsApi.filter((row) => row.status === "da_luu" && row.canShip));
      })
      .catch((caught: unknown) => {
        if (huy.signal.aborted) return;
        setDonHang([]);
        setError(caught instanceof Error ? caught.message : "Không tải được đơn hàng.");
      });
    return () => huy.abort();
  }, [open, chonDon, projectId]);

  const dangTaiDon = chonDon && open && donHang === null;

  // Tải plan theo đơn đang chọn (bỏ qua khi chọn hàng hóa khác).
  useEffect(() => {
    if (!open || !orderHieuLuc || orderHieuLuc === HANG_HOA_KHAC) return;
    const huy = new AbortController();
    callApi<Plan>(`/api/cong-trinh/${projectId}/don-hang/${orderHieuLuc}/giao`, { signal: huy.signal })
      .then((data) => {
        if (huy.signal.aborted) return;
        const macDinhXuong = data.workshops.find((item) => item.ready)?.id ?? data.workshops[0]?.id ?? "";
        const hop = data.contracts.filter((item) => item.partnerId === macDinhXuong);
        setGoiPlan({ orderId: orderHieuLuc, plan: data });
        setXuong(macDinhXuong);
        setHopDongId(hop.length === 1 ? hop[0].id : "");
        setRows(dongTuPlan(data));
        const macDinhGiao = data.shippers.find((item) => item.id === "lien_lac") ?? data.shippers.find((item) => item.id === "dai_dien");
        setNguoiGiaoId(macDinhGiao?.id ?? "");
        // Bổ sung carriers từ plan nếu API vận chuyển chưa về / lỗi quyền.
        if (data.carriers.length > 0) {
          setCarriers((hien) => (hien.length > 0 ? hien : data.carriers));
        }
        setLoiDongId("");
        setError("");
      })
      .catch((caught: unknown) => {
        if (huy.signal.aborted) return;
        setError(caught instanceof Error ? caught.message : "Không mở được phiếu giao.");
      });
    return () => huy.abort();
  }, [open, orderHieuLuc, projectId]);

  // Meta xưởng / HĐ khi giao hàng hóa khác.
  useEffect(() => {
    if (!open || orderHieuLuc !== HANG_HOA_KHAC) return;
    const huy = new AbortController();
    callApi<MetaKhac>(`/api/cong-trinh/${projectId}/giao-khac`, { signal: huy.signal })
      .then((data) => {
        if (huy.signal.aborted) return;
        setMetaKhac(data);
        const macDinhXuong = data.workshops.find((item) => item.ready)?.id ?? data.workshops[0]?.id ?? "";
        const hop = data.contracts.filter((item) => item.partnerId === macDinhXuong);
        setXuong(macDinhXuong);
        setHopDongId(hop.length === 1 ? hop[0].id : "");
        if (data.carriers.length > 0) {
          setCarriers((hien) => (hien.length > 0 ? hien : data.carriers));
        }
        setError("");
      })
      .catch((caught: unknown) => {
        if (huy.signal.aborted) return;
        setError(caught instanceof Error ? caught.message : "Không tải được form hàng hóa khác.");
      });
    return () => huy.abort();
  }, [open, orderHieuLuc, projectId]);

  function nguoiNhanMacDinhXuong(item?: Workshop) {
    if (!item) return "";
    if (item.contactName) return "lien_lac";
    if (item.representativeName) return "dai_dien";
    return "";
  }

  function doiNoi(next: "cong_trinh" | "kho" | "xuong") {
    setNoi(next);
    setLoiO((hien) => (hien === "nguoiNhan" ? "" : hien));
    if (next === "cong_trinh") {
      const doiTruong = teamDangLam.find((item) => item.role === "doi_truong");
      setNguoiNhanId(doiTruong?.id ?? "");
      return;
    }
    if (next === "xuong") {
      setNguoiNhanId(nguoiNhanMacDinhXuong(xuongDangChon));
      return;
    }
    // Đến kho: chọn lại nhân viên nhận.
    setNguoiNhanId("");
  }

  function doiXuong(next: string) {
    setXuong(next);
    setLoiO((hien) => (hien === "hopDong" || hien === "nguoiNhan" ? "" : hien));
    const hop = (nguonXuong?.contracts ?? []).filter((item) => item.partnerId === next);
    setHopDongId(hop.length === 1 ? hop[0].id : "");
    const xuongMoi = (nguonXuong?.workshops ?? []).find((item) => item.id === next);
    setNguoiNhanId(nguoiNhanMacDinhXuong(xuongMoi));
  }

  function doiDon(next: string) {
    setDonId(next);
    setLoiO((hien) => (hien === "donHang" || hien === "noiDung" ? "" : hien));
    if (next === HANG_HOA_KHAC) {
      setNoiDung("");
      setNguoiGiaoId("");
    }
    if (error) setError("");
  }

  // Cuộn tới khối lỗi rồi focus control đầu tiên.
  function nhayToiLoi(oLoiMoi: LoiO) {
    const khoi =
      oLoiMoi === "luc" ? khoiLucRef.current
        : oLoiMoi === "hopDong" ? khoiHopDongRef.current
          : oLoiMoi === "noiDung" ? khoiNoiDungRef.current
            : oLoiMoi === "nguoiGiao" ? khoiNguoiGiaoRef.current
              : oLoiMoi === "nguoiNhan" ? khoiNguoiNhanRef.current
                : khoiDonRef.current;
    const control =
      oLoiMoi === "luc" ? gioRef.current
        : oLoiMoi === "hopDong" ? hopDongRef.current
          : oLoiMoi === "noiDung" ? noiDungRef.current
            : oLoiMoi === "nguoiGiao" ? nguoiGiaoRef.current
              : oLoiMoi === "nguoiNhan" ? nguoiNhanRef.current
                : donRef.current;
    requestAnimationFrame(() => {
      khoi?.scrollIntoView({ behavior: "smooth", block: "center" });
      window.setTimeout(() => control?.focus(), 280);
    });
  }

  function nhayToiDong(lineId: string) {
    requestAnimationFrame(() => {
      dongRefs.current.get(lineId)?.scrollIntoView({ behavior: "smooth", block: "center" });
      window.setTimeout(() => {
        const oSlInput = qtyRefs.current.get(lineId);
        oSlInput?.focus();
        oSlInput?.select();
      }, 280);
    });
  }

  function danhDauLoiDong(lineId: string, msg: string) {
    setError(msg);
    setLoiDongId(lineId);
    setLoiO("");
    nhayToiDong(lineId);
  }

  async function gui() {
    setSaving(true);
    setError("");
    setLoiO("");
    setLoiDongId("");
    try {
      if (!orderHieuLuc) {
        const msg = "Chọn đơn hàng để giao.";
        setError(msg);
        setLoiO("donHang");
        nhayToiLoi("donHang");
        return;
      }
      if (!nguoiGiaoId) {
        const msg = "Chọn người giao hàng.";
        setError(msg);
        setLoiO("nguoiGiao");
        nhayToiLoi("nguoiGiao");
        return;
      }
      if (!nguoiNhanId) {
        const msg = "Chọn người nhận.";
        setError(msg);
        setLoiO("nguoiNhan");
        nhayToiLoi("nguoiNhan");
        return;
      }
      if (!luc) {
        const msg = "Chọn giờ, phút và ngày hàng tới.";
        setError(msg);
        setLoiO("luc");
        nhayToiLoi("luc");
        return;
      }
      if (noi === "xuong" && !hopDongId) {
        const msg = "Chọn hợp đồng gia công cho phiếu giao này.";
        setError(msg);
        setLoiO("hopDong");
        nhayToiLoi("hopDong");
        return;
      }

      const nhan = noi === "kho" ? "kho công ty" : noi === "xuong" ? "xưởng" : "công trình";
      const chung = {
        destination: noi,
        workshopId: xuong,
        fabricationContractId: hopDongId,
        expectedAt: luc,
        carrierId: doiTacId,
        freightAmount: cuoc.trim() === "" ? null : Number(digitsVnd(cuoc)),
        shipperId: nguoiGiaoId,
        receiverId: nguoiNhanId,
      };

      if (hangKhac) {
        const content = noiDung.trim();
        if (!content) {
          const msg = "Nhập nội dung hàng hóa.";
          setError(msg);
          setLoiO("noiDung");
          nhayToiLoi("noiDung");
          return;
        }
        await callApi(`/api/cong-trinh/${projectId}/giao-khac`, {
          method: "POST",
          body: JSON.stringify({ ...chung, content }),
        });
        onDone(`Đã báo ${nhan} nhận hàng`);
        return;
      }

      const chon = rowsHien.filter((row) => row.chon && row.qty.trim());
      if (chon.length === 0) {
        setError("Chọn ít nhất một mã để giao.");
        return;
      }
      // Validate SL trước khi gọi API — highlight đúng dòng vượt phần còn lại.
      for (const row of chon) {
        const milli = qtyMilliTuChuoi(row.qty);
        if (milli === null) {
          danhDauLoiDong(row.lineId, "Số lượng phải lớn hơn 0.");
          return;
        }
        if (milli > row.remaining) {
          danhDauLoiDong(row.lineId, `${row.code} chỉ còn ${so(row.remaining)} chưa giao.`);
          return;
        }
      }
      const lines = chon.map((row) => ({ lineId: row.lineId, qty: row.qty }));
      await callApi(`/api/cong-trinh/${projectId}/don-hang/${orderHieuLuc}/giao`, {
        method: "POST",
        body: JSON.stringify({ ...chung, lines }),
      });
      onDone(`Đã báo ${nhan} nhận hàng`);
    } catch (caught) {
      const msg = caught instanceof Error ? caught.message : "Không giao được hàng.";
      setError(msg);
      // API trả "C3329 chỉ còn …" → tìm dòng theo mã và nhảy tới ô SL.
      const ma = msg.match(/^(\S+)\s+chỉ còn\b/)?.[1];
      const dong = ma ? rowsHien.find((row) => row.code === ma) : undefined;
      if (dong) {
        setLoiDongId(dong.lineId);
        nhayToiDong(dong.lineId);
      }
    } finally {
      setSaving(false);
    }
  }

  const tieuDe = chonDon
    ? (hangKhac ? "Thêm đợt giao hàng · Hàng hóa khác" : plan ? `Thêm đợt giao hàng · ${plan.code}` : "Thêm đợt giao hàng")
    : `Giao hàng ${plan ? plan.code : ""}`;

  return (
    <Sheet open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <SheetContent className="z-[60] sm:w-[820px] sm:max-w-none">
        <SheetHeader>
          <SheetTitle>{tieuDe}</SheetTitle>
          <SheetDescription>
            {chonDon
              ? "Chọn đơn hàng, mã vật tư, số lượng lần này và nơi hàng đến."
              : "Chọn mã, số lượng lần này và nơi hàng đến. Số gợi ý là phần còn chưa giao."}
          </SheetDescription>
        </SheetHeader>
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {error ? <p role="alert" className="rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p> : null}
          <div className="grid gap-2 sm:grid-cols-3">
            {([
              ["cong_trinh", "Đến công trình"],
              ["kho", "Đến kho công ty"],
              ["xuong", "Đến nhà xưởng"],
            ] as const).map(([id, label]) => (
              <button key={id} type="button" onClick={() => doiNoi(id)} className={id === noi ? "h-11 rounded-xl border border-primary bg-primary/10 text-sm font-semibold text-primary" : "h-11 rounded-xl border border-line bg-white text-sm font-medium text-ink"}>
                {label}
              </button>
            ))}
          </div>

          {noi === "xuong" ? (
            <div className="space-y-3 rounded-2xl border border-line bg-soft/40 p-4">
              <div>
                <p className="text-sm font-semibold text-ink">Giao ra xưởng gia công</p>
                <p className="mt-0.5 text-xs text-muted">Chọn xưởng rồi chọn hợp đồng đã ký / đang thực hiện để gắn phiếu vào đúng HĐ.</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
                    <Factory className="size-3.5" aria-hidden />
                    Nhà xưởng nhận
                  </span>
                  {(nguonXuong?.workshops ?? []).length === 0 ? (
                    <p className="rounded-xl border border-dashed border-line bg-white px-3 py-2.5 text-sm text-muted">
                      {orderHieuLuc ? "Chưa có đối tác vai trò xưởng gia công." : "Chọn đơn hàng trước."}
                    </p>
                  ) : (
                    <select value={xuong} onChange={(event) => doiXuong(event.target.value)} className={o}>
                      {nguonXuong?.workshops.map((item) => (
                        <option key={item.id} value={item.id}>{item.name}{item.ready ? "" : " · chưa có người nhận"}</option>
                      ))}
                    </select>
                  )}
                </label>
                <label ref={khoiHopDongRef} className="block space-y-1.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
                    <FileText className="size-3.5" aria-hidden />
                    Hợp đồng gia công
                  </span>
                  {!orderHieuLuc ? (
                    <p className="rounded-xl border border-dashed border-line bg-white px-3 py-2.5 text-sm text-muted">Chọn đơn hàng trước.</p>
                  ) : !xuong ? (
                    <p className="rounded-xl border border-dashed border-line bg-white px-3 py-2.5 text-sm text-muted">Chọn nhà xưởng trước.</p>
                  ) : hopTheoXuong.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-amber-300 bg-amber-50 px-3 py-2.5 text-sm text-amber-800">
                      Xưởng này chưa có HĐ đã ký / đang thực hiện trên công trình.
                    </p>
                  ) : (
                    <>
                      <select
                        ref={hopDongRef}
                        value={hopDongId}
                        aria-invalid={loiO === "hopDong" || undefined}
                        onChange={(event) => {
                          setHopDongId(event.target.value);
                          setLoiO((hien) => (hien === "hopDong" ? "" : hien));
                          if (error) setError("");
                        }}
                        className={cn(loiO === "hopDong" ? oLoi : o)}
                      >
                        <option value="">Chọn hợp đồng…</option>
                        {hopTheoXuong.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.code} · {item.name || "Không tên"} · {item.statusLabel}
                          </option>
                        ))}
                      </select>
                      {loiO === "hopDong" ? (
                        <p className="text-xs text-danger">Chọn hợp đồng gia công cho phiếu giao này.</p>
                      ) : null}
                    </>
                  )}
                </label>
              </div>
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <label ref={khoiNguoiGiaoRef} className="block space-y-1.5">
              <span className={cn("text-xs font-medium", loiO === "nguoiGiao" ? "text-danger" : "text-muted")}>
                Người giao
              </span>
              <select
                ref={nguoiGiaoRef}
                value={nguoiGiaoId}
                aria-invalid={loiO === "nguoiGiao" || undefined}
                aria-label="Người giao"
                onChange={(event) => {
                  setNguoiGiaoId(event.target.value);
                  setLoiO((hien) => (hien === "nguoiGiao" ? "" : hien));
                  if (error) setError("");
                }}
                className={cn(loiO === "nguoiGiao" ? oLoi : o)}
              >
                <option value="">{giaoTuDon ? "Chọn người giao…" : "Chọn nhân viên…"}</option>
                {giaoTuDon
                  ? nguoiGiaoDon.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.id === "dai_dien" ? "Người đại diện" : "Người liên lạc"} · {item.name}
                      </option>
                    ))
                  : nhanVien.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
              </select>
              {loiO === "nguoiGiao" ? (
                <p className="text-xs text-danger">Chọn người giao — sẽ là đại diện bên giao ký biên bản.</p>
              ) : giaoTuDon && plan && nguoiGiaoDon.length === 0 ? (
                <p className="text-xs text-muted">Nhà cung cấp chưa có người đại diện hoặc người liên lạc.</p>
              ) : (
                <p className="text-xs text-muted">Người này là đại diện bên giao và ký biên bản bàn giao.</p>
              )}
            </label>
            <label ref={khoiNguoiNhanRef} className="block space-y-1.5">
              <span className={cn("text-xs font-medium", loiO === "nguoiNhan" ? "text-danger" : "text-muted")}>
                Người nhận
              </span>
              <select
                ref={nguoiNhanRef}
                value={nguoiNhanId}
                aria-invalid={loiO === "nguoiNhan" || undefined}
                aria-label="Người nhận"
                onChange={(event) => {
                  setNguoiNhanId(event.target.value);
                  setLoiO((hien) => (hien === "nguoiNhan" ? "" : hien));
                  if (error) setError("");
                }}
                className={cn(loiO === "nguoiNhan" ? oLoi : o)}
              >
                <option value="">Chọn người nhận…</option>
                {noi === "kho"
                  ? nhanVien.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))
                  : noi === "cong_trinh"
                    ? teamDangLam.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name} · {item.roleLabel}
                        </option>
                      ))
                    : (
                      <>
                        {xuongDangChon?.representativeName ? (
                          <option value="dai_dien">Người đại diện · {xuongDangChon.representativeName}</option>
                        ) : null}
                        {xuongDangChon?.contactName ? (
                          <option value="lien_lac">Người liên lạc · {xuongDangChon.contactName}</option>
                        ) : null}
                      </>
                    )}
              </select>
              {loiO === "nguoiNhan" ? (
                <p className="text-xs text-danger">Chọn người nhận — sẽ là đại diện bên nhận ký biên bản.</p>
              ) : noi === "kho" && nhanVien.length === 0 ? (
                <p className="text-xs text-muted">Chưa có nhân viên để chọn người nhận.</p>
              ) : noi === "cong_trinh" && teamDangLam.length === 0 ? (
                <p role="alert" className="text-xs font-medium text-danger">Công trình chưa có team thi công nên không thể nhận hàng.</p>
              ) : noi === "xuong" && xuongDangChon && !xuongDangChon.representativeName && !xuongDangChon.contactName ? (
                <p className="text-xs text-muted">Xưởng chưa có người đại diện hoặc người liên lạc.</p>
              ) : (
                <p className="text-xs text-muted">Người này là đại diện bên nhận và ký biên bản bàn giao.</p>
              )}
            </label>
            <label className="block space-y-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
                <Truck className="size-3.5" aria-hidden />
                Đối tác giao hàng
              </span>
              <select value={doiTacId} onChange={(event) => setDoiTacId(event.target.value)} className={o}>
                <option value="">Không chọn</option>
                {carriers.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
              {carriers.length === 0 ? (
                <p className="text-xs text-muted">Chưa có đối tác vai trò vận tải. Có thể giao mà không chọn.</p>
              ) : null}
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

          <div ref={khoiLucRef}>
            <span className={cn("text-xs font-medium", loiO === "luc" ? "text-danger" : "text-muted")}>Ngày giờ dự kiến hàng tới</span>
            <div className="mt-1">
              <GioNgayChon
                key={orderHieuLuc || "chua-chon-don"}
                ref={gioRef}
                loi={loiO === "luc"}
                onChange={(value) => {
                  setLuc(value);
                  setLoiO((hien) => (hien === "luc" ? "" : hien));
                  if (error) setError("");
                }}
              />
            </div>
            {loiO === "luc" ? (
              <p className="mt-1.5 text-xs text-danger">Chọn giờ, phút và ngày hàng tới.</p>
            ) : null}
          </div>

          <div className="space-y-3">
            <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
              <Package className="size-4" aria-hidden />
              Hàng hóa vận chuyển
            </p>

            {chonDon ? (
              <div ref={khoiDonRef} className="space-y-1.5">
                {dangTaiDon ? (
                  <p className="text-sm text-muted">Đang tải đơn hàng...</p>
                ) : donHang && donHang.length === 0 ? (
                  <p className="text-sm text-muted">Không còn đơn nào có hàng để giao.</p>
                ) : (
                  <>
                    <select
                      ref={donRef}
                      value={donId}
                      aria-label="Đơn hàng"
                      aria-invalid={loiO === "donHang" || undefined}
                      onChange={(event) => doiDon(event.target.value)}
                      className={cn(loiO === "donHang" ? oLoi : o)}
                    >
                      <option value="">Chọn đơn hàng…</option>
                      <option value={HANG_HOA_KHAC}>Hàng hóa khác</option>
                      {(donHang ?? []).map((don) => (
                        <option key={don.id} value={don.id}>
                          {don.code}{don.supplierName ? ` · ${don.supplierName}` : ""}
                        </option>
                      ))}
                    </select>
                    {loiO === "donHang" ? (
                      <p className="text-xs text-danger">Chọn đơn hàng để giao.</p>
                    ) : null}
                  </>
                )}
              </div>
            ) : null}

            {hangKhac ? (
              <div ref={khoiNoiDungRef} className="space-y-1.5">
                <textarea
                  ref={noiDungRef}
                  value={noiDung}
                  rows={4}
                  placeholder="Nội dung hàng hóa…"
                  aria-label="Nội dung hàng hóa"
                  aria-invalid={loiO === "noiDung" || undefined}
                  onChange={(event) => {
                    setNoiDung(event.target.value);
                    setLoiO((hien) => (hien === "noiDung" ? "" : hien));
                    if (error) setError("");
                  }}
                  className={cn(
                    "w-full rounded-lg border bg-white px-3 py-2 text-sm text-ink outline-none",
                    loiO === "noiDung" ? "border-danger focus:border-danger" : "border-line focus:border-primary",
                  )}
                />
                {loiO === "noiDung" ? (
                  <p className="text-xs text-danger">Nhập nội dung hàng hóa.</p>
                ) : null}
              </div>
            ) : null}

            {!orderHieuLuc && chonDon ? (
              <p className="text-sm text-muted">Chọn đơn hàng để hiện danh sách vật tư giao.</p>
            ) : null}
            {orderHieuLuc && !hangKhac && !plan && !error ? <p className="text-sm text-muted">Đang tải các mã trên đơn...</p> : null}
            {plan && rowsHien.length === 0 ? <p className="text-sm text-muted">Đơn chưa có mã vật tư để giao.</p> : null}
            <div className="space-y-2">
              {rowsHien.map((row) => {
                const dangLoi = loiDongId === row.lineId;
                return (
                  <label
                    key={row.lineId}
                    ref={(node) => {
                      if (node) dongRefs.current.set(row.lineId, node);
                      else dongRefs.current.delete(row.lineId);
                    }}
                    className={cn(
                      "grid gap-3 rounded-2xl border bg-white px-3 py-3 sm:grid-cols-[auto_1fr_120px]",
                      dangLoi ? "border-danger bg-danger/5" : "border-line",
                    )}
                  >
                    <input type="checkbox" checked={row.chon} disabled={row.remaining <= 0} onChange={(event) => setRows((current) => current.map((item) => item.lineId === row.lineId ? { ...item, chon: event.target.checked } : item))} className="mt-1 size-4" />
                    <span>
                      <span className={cn("block text-sm font-semibold", dangLoi ? "text-danger" : "text-ink")}>{row.code} · {row.name}</span>
                      <span className="mt-1 block text-xs text-muted">
                        Đặt {so(row.ordered)} {row.unit}
                        {row.lengthMm ? ` · ${dai(row.lengthMm)}` : ""}
                        {row.site > 0 ? ` · Công trình ${so(row.site)}` : ""}
                        {row.kho > 0 ? ` · Kho ${so(row.kho)}` : ""}
                        {row.xuong > 0 ? ` · Xưởng ${so(row.xuong)}` : ""}
                        {row.shipping > 0 ? ` · Đang giao ${so(row.shipping)}` : ""}
                        {` · Còn ${so(row.remaining)}`}
                      </span>
                      {dangLoi ? (
                        <span className="mt-1 block text-xs text-danger">Sửa số lượng ≤ phần còn chưa giao.</span>
                      ) : null}
                    </span>
                    <input
                      ref={(node) => {
                        if (node) qtyRefs.current.set(row.lineId, node);
                        else qtyRefs.current.delete(row.lineId);
                      }}
                      inputMode="decimal"
                      value={row.qty}
                      disabled={!row.chon || row.remaining <= 0}
                      aria-invalid={dangLoi || undefined}
                      onChange={(event) => {
                        const value = event.target.value;
                        setRows((current) => current.map((item) => item.lineId === row.lineId ? { ...item, qty: value } : item));
                        if (loiDongId === row.lineId) setLoiDongId("");
                        if (error) setError("");
                      }}
                      className={dangLoi ? oSlLoi : oSl}
                    />
                  </label>
                );
              })}
            </div>
          </div>
        </div>
        <SheetFooter className="flex items-center justify-end gap-2">
          <Button type="button" variant="outline" className="gap-1.5" onClick={onClose}>
            <X className="size-4" />
            Đóng
          </Button>
          <Button
            type="button"
            className="gap-1.5"
            onClick={() => void gui()}
            disabled={
              saving
              || (!hangKhac && !plan)
              || (hangKhac && !metaKhac)
              || (noi === "xuong" && (!xuong || hopTheoXuong.length === 0))
            }
          >
            <Truck className="size-4" />
            {saving ? "Đang giao" : "Giao hàng"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
