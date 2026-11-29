"use client";

import { Fragment, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { FileDown, FileSpreadsheet, Pencil, Plus, Save, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { callApi } from "@/shared/client/api";
import { buttonGhost, buttonPrimary, Field, inputClass } from "@/shared/components/controls";
import { NgayNhap } from "@/shared/components/ngay-nhap";
import { Button } from "@/shared/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/shared/components/ui/sheet";
import { routes } from "@/shared/config/routes";
import { cn } from "@/shared/lib/cn";
import {
  boNhanVv,
  damBaoBienMau,
  dieuKhoanThanhToan,
  dongGiaTriHienThi,
  setBienHopDong,
  valueMapHopDong,
  type ContractContent,
  type ContractPaymentTerm,
} from "@/modules/contracts/document";
import {
  locDongMau,
  tachHaiCotNhan,
  type ContractTemplateVar,
  type TemplateLine,
} from "@/modules/contracts/template-scan";
import { loiTongPhanTramThanhToan, tongPhanTramThanhToan } from "@/modules/quotations/document";

type Dot = ContractPaymentTerm & { key: string };

const TOKEN = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

const oBienTextarea =
  "m-0 box-border block h-auto w-full resize-y rounded-none border-0 border-b border-dashed border-primary/40 bg-transparent p-0 text-[13.5px] font-normal leading-[1.65] text-primary shadow-none outline-none focus:border-solid focus:border-primary disabled:opacity-70 [field-sizing:content]";

function fromTerms(rows: ContractPaymentTerm[]): Dot[] {
  if (!rows.length) return [{ key: crypto.randomUUID(), content: "", value: "" }];
  return rows.map((row) => ({
    key: crypto.randomUUID(),
    content: row.content,
    value: String(row.value ?? "").replace(/\D/g, "").slice(0, 3),
  }));
}

function gianCaoTextarea(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${Math.max(el.scrollHeight, 40)}px`;
}

function metaBien(vars: ContractTemplateVar[], key: string): ContractTemplateVar {
  return (
    vars.find((item) => item.key === key) || {
      key,
      label: key,
      cell: "",
      input: "chuoi",
    }
  );
}

function Bien({
  value,
  onChange,
  className = "",
  wide = false,
  size,
  disabled = false,
}: {
  value: string;
  onChange: (next: string) => void;
  className?: string;
  wide?: boolean;
  size?: "ngay" | "thang" | "nam" | "so" | "vua";
  disabled?: boolean;
}) {
  if (disabled) {
    return <span className={cn("font-semibold text-ink", className)}>{value || "—"}</span>;
  }
  const doRong =
    size === "ngay" || size === "thang"
      ? "w-7 min-w-0 text-center"
      : size === "so"
        ? "w-8 min-w-0 text-center"
        : size === "nam"
          ? "w-11 min-w-0 text-center"
          : size === "vua"
            ? "min-w-[6rem] max-w-[16rem]"
            : wide
              ? "min-w-[10rem] max-w-full align-baseline"
              : "min-w-[3.5rem] max-w-[14rem]";
  // Số: hẹp vừa phải (dễ đọc/gõ); chuỗi dài theo độ dài chữ.
  const theoChu =
    size === "ngay" || size === "thang"
      ? { width: "2.75ch" }
      : size === "so"
        ? { width: `${Math.min(5, Math.max(3, (value || "").length + 1))}ch` }
        : size === "nam"
          ? { width: "5ch" }
          : {
              width: `${Math.min(36, Math.max(size === "vua" ? 10 : wide ? 14 : 6, (value || "").length + 2))}ch`,
            };
  return (
    <input
      className={cn(
        "mx-0.5 inline border-0 border-b border-dashed border-primary/40 bg-transparent px-0.5 py-0 align-baseline font-normal text-primary outline-none focus:border-solid focus:border-primary",
        doRong,
        className,
      )}
      style={theoChu}
      value={value}
      maxLength={size === "nam" ? 4 : size === "ngay" || size === "thang" ? 2 : size === "so" ? 5 : undefined}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function doRongBien(key: string, input: ContractTemplateVar["input"]): "ngay" | "thang" | "nam" | "so" | "vua" | undefined {
  if (key === "ngay_ky") return "ngay";
  if (key === "thang_ky") return "thang";
  if (key === "nam_ky") return "nam";
  // Ô số hẹp — ngày/%/tháng/giờ/số bản…; không áp so_hd / MST.
  if (input === "so") return "so";
  if (
    key === "tong_so_ban" ||
    key === "so_ban_moi_ben" ||
    key === "thang_bao_hanh" ||
    key.startsWith("phan_") ||
    key.startsWith("ty_le") ||
    key.startsWith("ngay_") ||
    key.startsWith("gio_") ||
    key.startsWith("muc_") ||
    key.startsWith("tran_") ||
    key.includes("phan_tram")
  ) {
    return "so";
  }
  if (
    key.includes("dien_thoai") ||
    key.includes("dai_dien") ||
    key.includes("chuc_vu") ||
    key === "mst_b" ||
    key === "so_dinh_danh_a" ||
    key === "email_b"
  ) {
    return "vua";
  }
  return undefined;
}

export function ContractDocumentEditor({
  id,
  revision,
  canEdit,
  initial,
  name,
  signedOn,
  kind = "thi_cong",
  templateVars,
  templateLines,
  templateName,
}: {
  id: string;
  revision: number;
  canEdit: boolean;
  initial: ContractContent;
  name: string;
  signedOn: string;
  kind?: string;
  templateVars: ContractTemplateVar[];
  templateLines: TemplateLine[];
  templateName: string;
}) {
  const router = useRouter();
  const [rev, setRev] = useState(revision);
  const [content, setContent] = useState(() =>
    damBaoBienMau(
      initial,
      templateVars.map((v) => v.key),
    ),
  );
  const [tenHd, setTenHd] = useState(name);
  const [ngayKy, setNgayKy] = useState(signedOn);
  const [dots, setDots] = useState<Dot[]>(() => fromTerms(initial.paymentTerms));
  const [draftDots, setDraftDots] = useState<Dot[]>([]);
  const [moTt, setMoTt] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");

  const moc = useMemo(
    () => dots.map((row) => ({ content: row.content.trim(), value: row.value.trim() })),
    [dots],
  );
  const draftMoc = useMemo(
    () => draftDots.map((row) => ({ content: row.content.trim(), value: row.value.trim() })),
    [draftDots],
  );
  const loiPhanTram = useMemo(() => loiTongPhanTramThanhToan(moc), [moc]);
  const loiDraft = useMemo(() => loiTongPhanTramThanhToan(draftMoc), [draftMoc]);
  const tongDraft = useMemo(() => tongPhanTramThanhToan(draftMoc), [draftMoc]);

  const contentTt = useMemo(
    () => ({ ...content, paymentTerms: moc.filter((r) => r.content || r.value) }),
    [content, moc],
  );

  function docBien(key: string) {
    if (key === "dieu_khoan_thanh_toan") {
      return dieuKhoanThanhToan(contentTt.paymentTerms, contentTt.gia_tri_sau_thue).join("\n");
    }
    if (key === "dong_gia_tri_1" || key === "dong_gia_tri_2" || key === "dong_gia_tri_3") {
      return dongGiaTriHienThi(contentTt)[key];
    }
    return valueMapHopDong(contentTt)[key] ?? "";
  }

  function suaBien(key: string, value: string) {
    setContent((current) => setBienHopDong(current, key, value));
    setOk("");
  }

  function moChinhSuaTt() {
    setDraftDots(fromTerms(dots.map(({ content: c, value }) => ({ content: c, value }))));
    setMoTt(true);
  }

  function apDungTt() {
    if (loiDraft) return;
    setDots(draftDots);
    setMoTt(false);
    setOk("");
  }

  async function luu() {
    setBusy(true);
    setError("");
    setOk("");
    try {
      if (loiPhanTram) throw new Error(loiPhanTram);
      const paymentTerms = dots
        .filter((row) => row.content.trim() || row.value.trim())
        .map((row) => ({ content: row.content.trim(), value: row.value.trim() }));
      const payload: ContractContent = {
        ...damBaoBienMau(
          content,
          templateVars.map((v) => v.key),
        ),
        paymentTerms,
      };
      const saved = await callApi<{
        revision: number;
        content: ContractContent | null;
        name: string;
        signedOn: string | null;
      }>(`/api/hop-dong/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          revision: rev,
          name: tenHd.trim() || payload.noi_dung_hd,
          signedOn: ngayKy.trim(),
          content: payload,
        }),
      });
      setRev(saved.revision);
      if (saved.content) {
        setContent(
          damBaoBienMau(
            saved.content,
            templateVars.map((v) => v.key),
          ),
        );
        setDots(fromTerms(saved.content.paymentTerms));
      }
      setTenHd(saved.name);
      setNgayKy(saved.signedOn ?? "");
      setOk("Đã lưu nội dung hợp đồng.");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không lưu được hợp đồng.");
    } finally {
      setBusy(false);
    }
  }

  async function xuatExcel() {
    setBusy(true);
    setError("");
    setOk("");
    try {
      const res = await fetch(`/api/hop-dong/${id}/xuat-excel`, { credentials: "same-origin" });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { message?: string } | null;
        throw new Error(body?.message || "Không xuất được Excel.");
      }
      const blob = await res.blob();
      const cd = res.headers.get("Content-Disposition") || "";
      const match = /filename="([^"]+)"/i.exec(cd);
      const ten = match?.[1] || "hop-dong.xlsx";
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = ten;
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setOk("Đã tải file Excel (đổ từ mẫu đang dùng).");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không xuất được Excel.");
    } finally {
      setBusy(false);
    }
  }

  const khoa = !canEdit;

  function veOBien(key: string, giuaCau = false): ReactNode {
    const meta = metaBien(templateVars, key);
    // noi_dung_hd: mẫu đã có «V/v:» — chỉ hiện phần việc.
    const value = key === "noi_dung_hd" ? boNhanVv(docBien(key)) : docBien(key);

    if (key === "dieu_khoan_thanh_toan") {
      const dong = value ? value.split("\n").filter(Boolean) : [];
      return (
        <span className="block w-full space-y-1">
          {canEdit ? (
            <span className="flex justify-end">
              <button type="button" className={`${buttonGhost} mb-0.5 h-7 gap-1.5 px-2 text-xs`} onClick={moChinhSuaTt}>
                <Pencil className="size-3.5" aria-hidden />
                Chỉnh sửa đợt thanh toán
              </button>
            </span>
          ) : null}
          {dong.length ? (
            dong.map((item, index) => (
              <span key={`tt-${index}`} className="block whitespace-pre-wrap">
                {item}
              </span>
            ))
          ) : (
            <span className="block italic text-muted">Chưa có đợt thanh toán.</span>
          )}
        </span>
      );
    }

    // Giá trị HĐ: lấy từ số trên hợp đồng (báo giá lúc lập) — không nhập tay.
    if (key === "dong_gia_tri_1" || key === "dong_gia_tri_2" || key === "dong_gia_tri_3") {
      const gia = dongGiaTriHienThi(contentTt);
      if (gia.thieu) {
        if (key !== "dong_gia_tri_1") return null;
        return (
          <span className="block italic text-danger">
            Chưa có giá trị trên hợp đồng (trước thuế / VAT / sau thuế). HĐ cần lập từ báo giá đã duyệt hoặc bổ sung số tiền.
          </span>
        );
      }
      const chu = gia[key];
      if (!chu) return null;
      return <span className="font-semibold text-ink">{chu}</span>;
    }

    // Tên người ký dưới cột chữ ký — luôn giữa cột.
    if (key.includes("nguoi_ky")) {
      if (khoa) {
        return <span className="mx-auto block w-full text-center font-semibold text-ink">{value || "—"}</span>;
      }
      return (
        <Bien
          value={value}
          onChange={(next) => suaBien(key, next)}
          className="mx-auto block w-full max-w-[14rem] text-center"
        />
      );
    }

    // Giữa câu luôn input một dòng — textarea block làm lệch như Excel bị gãy.
    const dungTextarea =
      !giuaCau &&
      meta.input === "doan_van" &&
      !/dai_dien|chuc_vu|dien_thoai|mst_|so_dinh_danh|email_|noi_dung_hd|dia_diem/.test(key);

    if (dungTextarea || (!giuaCau && khoa && value.includes("\n"))) {
      if (khoa) {
        return <span className="block whitespace-pre-wrap font-semibold text-ink">{value || "—"}</span>;
      }
      return (
        <textarea
          className={`${oBienTextarea} min-h-[3.3rem]`}
          style={{ padding: 0 }}
          rows={2}
          value={value}
          onChange={(event) => suaBien(key, event.target.value)}
        />
      );
    }

    const size = doRongBien(key, meta.input);
    // Giữa câu: ô rộng vừa chữ, không flex full hàng.
    const wide =
      !giuaCau &&
      !size &&
      (key.includes("ten_") ||
        key.includes("dia_") ||
        key.includes("noi_") ||
        key.includes("tai_khoan") ||
        key.includes("linh_vuc") ||
        key.includes("co_quan") ||
        key.includes("noi_dung"));

    return (
      <Bien
        value={value}
        onChange={(next) => suaBien(key, next)}
        disabled={khoa}
        wide={wide || (giuaCau && !size)}
        size={size}
      />
    );
  }

  /** Ghép chữ + ô biến trong một nửa dòng (trái/phải). */
  function veNoiDong(text: string, index: number, side: "l" | "r"): ReactNode {
    // Dòng chỉ còn {{bien}} → cho phép đoạn văn; còn lại = giữa câu (inline).
    const chiMotBien = /^\{\{\s*[a-zA-Z0-9_]+\s*\}\}$/.test(text.trim());
    const parts: ReactNode[] = [];
    let last = 0;
    TOKEN.lastIndex = 0;
    let match: RegExpExecArray | null;
    let piece = 0;
    while ((match = TOKEN.exec(text))) {
      if (match.index > last) {
        parts.push(<Fragment key={`t-${index}-${side}-${piece++}`}>{text.slice(last, match.index)}</Fragment>);
      }
      const key = match[1];
      parts.push(
        <Fragment key={`v-${index}-${side}-${key}-${piece++}`}>{veOBien(key, !chiMotBien)}</Fragment>,
      );
      last = match.index + match[0].length;
    }
    if (last < text.length) {
      parts.push(<Fragment key={`t-${index}-${side}-${piece++}`}>{text.slice(last)}</Fragment>);
    }
    return parts.length ? parts : text;
  }

  function lopDong(text: string) {
    const trim = text.trim();
    const dam = /^(ĐIỀU|BÊN |CỘNG HÒA|HỢP ĐỒNG|Độc lập|ĐẠI DIỆN)/i.test(trim);
    // Quốc hiệu, tiêu đề, V/v, gạch dưới tiêu ngữ — luôn giữa (không justify).
    const canhGiua =
      /^(CỘNG HÒA|Độc lập|HỢP ĐỒNG|Số:|V\/v:|ĐẠI DIỆN|\(Ký)/i.test(trim) ||
      /^[─–—\-_=]{5,}$/.test(trim) ||
      /^Số:\s*\{\{so_hd\}\}\s*$/i.test(trim) ||
      /^V\/v:\s*\{\{noi_dung_hd\}\}\s*$/i.test(trim) ||
      /^\{\{nguoi_ky_/i.test(trim);
    const canhTraiNgay = text.includes("{{ngay_ky}}");
    const laKy = /ĐẠI DIỆN|nguoi_ky|\(Ký/i.test(text);
    return { dam, canhGiua, canhTraiNgay, laKy };
  }

  function veDongMau(line: TemplateLine, index: number): ReactNode {
    const left = line.left ?? "";
    const right = line.right?.trim() ? line.right : undefined;
    if (!left.trim() && !right) return <div key={`l-${index}`} className="h-2" />;

    // Ẩn dòng {{dong_gia_tri_x}} khi không có chữ (tránh khoảng trống trước 2.2).
    const chiBien = /^\{\{\s*([a-zA-Z0-9_]+)\s*\}\}$/.exec(left.trim());
    if (!right && chiBien?.[1]?.startsWith("dong_gia_tri_")) {
      const gia = dongGiaTriHienThi(contentTt);
      const key = chiBien[1] as "dong_gia_tri_1" | "dong_gia_tri_2" | "dong_gia_tri_3";
      if (gia.thieu && key !== "dong_gia_tri_1") return null;
      if (!gia.thieu && !gia[key]) return null;
    }

    // Hai cột Excel (chữ ký Bên A | Bên B) — tiêu đề + tên ký canh giữa từng cột.
    if (right) {
      const metaL = lopDong(left);
      const metaR = lopDong(right);
      const chu = `${left} ${right}`;
      const laTieuDeKy = /ĐẠI DIỆN/i.test(chu);
      const laHuongDanKy = /^\(Ký/i.test(left.trim()) || /^\(Ký/i.test(right.trim());
      return (
        <div
          key={`l-${index}`}
          className={cn(
            "grid grid-cols-2 gap-x-6",
            // Chỉ cách khối chữ ký với phần trên; dòng (Ký…) sát tiêu đề ĐẠI DIỆN.
            laTieuDeKy && "mt-6",
            laHuongDanKy && "-mt-1",
          )}
        >
          <div
            className={cn(
              "flex justify-center text-center",
              metaL.dam && "font-bold uppercase text-[#1e3a5f]",
              laHuongDanKy && "text-[12px] font-normal text-muted",
              /nguoi_ky/i.test(left) && "mt-10 font-semibold",
            )}
          >
            {veNoiDong(left, index, "l")}
          </div>
          <div
            className={cn(
              "flex justify-center text-center",
              metaR.dam && "font-bold uppercase text-[#1e3a5f]",
              laHuongDanKy && "text-[12px] font-normal text-muted",
              /nguoi_ky/i.test(right) && "mt-10 font-semibold",
            )}
          >
            {veNoiDong(right, index, "r")}
          </div>
        </div>
      );
    }

    // Chỉ tách 2 cột với cặp nhãn (Đại diện/Chức vụ…) — không tách điều 7.4 khi biến trống.
    const cotTrongDong = tachHaiCotNhan(left);
    if (cotTrongDong) {
      return (
        <div key={`l-${index}`} className="grid grid-cols-2 gap-x-8 text-left">
          {cotTrongDong.map((phan, cot) => (
            <p key={`l-${index}-c${cot}`} className="text-left">
              {veNoiDong(phan, index, cot === 0 ? "l" : "r")}
            </p>
          ))}
        </div>
      );
    }

    const meta = lopDong(left);
    // Không gắn text-justify + text-center cùng lúc (Tailwind đè nhau → lệch quốc hiệu).
    const canhChu = meta.canhGiua
      ? "text-center font-semibold"
      : meta.canhTraiNgay
        ? "text-left font-normal"
        : "text-justify";
    return (
      <p
        key={`l-${index}`}
        className={cn(
          canhChu,
          meta.dam && "mt-3 font-bold text-[#1e3a5f]",
          /^[─–—\-_=]{5,}$/.test(left.trim()) && "tracking-wide",
        )}
      >
        {veNoiDong(left, index, "l")}
      </p>
    );
  }

  return (
    <div className="flex min-h-[calc(100vh-5rem)] flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-white/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-white/90 sm:px-6">
        <div className="mx-auto flex max-w-[210mm] flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1 space-y-2">
            <Link href="/hop-dong" className="text-xs font-semibold text-primary">
              ← Danh sách hợp đồng
            </Link>
            <div className="grid gap-3 sm:grid-cols-[1fr_11rem]">
              <Field label="Tên hợp đồng">
                <input
                  className={inputClass}
                  value={tenHd}
                  disabled={khoa}
                  onChange={(event) => {
                    setTenHd(event.target.value);
                    setOk("");
                  }}
                />
              </Field>
              <Field label="Ngày ký">
                <NgayNhap
                  name="signedOn"
                  value={ngayKy}
                  disabled={khoa}
                  className={inputClass}
                  onChange={(value) => {
                    setNgayKy(value);
                    setOk("");
                  }}
                />
              </Field>
            </div>
            <p className="text-[11px] text-muted">
              Mẫu: {templateName || "—"} · sửa trực tiếp trên nội dung ·{" "}
              <Link href={routes.contractTemplate} className="font-semibold text-primary">
                Quản lý mẫu Excel
              </Link>
              <span className="sr-only"> {kind}</span>
            </p>
          </div>
        </div>
      </header>

      <div className="flex-1 bg-[#f3f1eb] px-3 py-5 pb-28 sm:px-6">
        <article className="mx-auto max-w-[210mm] rounded-sm border border-[#d6d0c4] bg-[#fffdf8] px-7 py-9 text-[13.5px] leading-[1.65] text-ink shadow-[0_20px_48px_rgba(28,25,23,0.08)] sm:px-12 sm:py-11">
          {templateLines.length ? (
            <div className="space-y-1">
              {locDongMau(templateLines).map((line, index) => veDongMau(line, index))}
            </div>
          ) : (
            <p className="text-sm text-muted">
              Chưa có mẫu Excel. Vào{" "}
              <Link href={routes.contractTemplate} className="font-semibold text-primary">
                Cài đặt → Mẫu hợp đồng
              </Link>{" "}
              để nạp file có {"{{bien}}"}.
            </p>
          )}
        </article>
      </div>

      <footer className="sticky bottom-0 z-30 border-t border-line bg-white/95 px-4 py-3 shadow-[0_-8px_24px_rgba(15,23,42,0.06)] backdrop-blur supports-[backdrop-filter]:bg-white/90 sm:px-6">
        <div className="mx-auto flex max-w-[210mm] flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 text-sm">
            {error ? <p className="text-danger">{error}</p> : null}
            {ok ? <p className="font-medium text-emerald-700">{ok}</p> : null}
            {!error && !ok ? <p className="text-muted">Sửa trực tiếp trên bản hợp đồng, rồi lưu.</p> : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/in/hop-dong/${id}`} target="_blank" rel="noopener noreferrer" className={buttonGhost}>
              <FileDown className="size-4" aria-hidden />
              Xuất PDF
            </Link>
            <button type="button" className={buttonGhost} disabled={busy} onClick={() => void xuatExcel()}>
              <FileSpreadsheet className="size-4" aria-hidden />
              Xuất Excel
            </button>
            {canEdit ? (
              <button type="button" className={buttonPrimary} disabled={busy} onClick={() => void luu()}>
                <Save className="size-4" aria-hidden />
                {busy ? "Đang lưu…" : "Lưu hợp đồng"}
              </button>
            ) : null}
          </div>
        </div>
      </footer>

      <Sheet open={moTt} onOpenChange={setMoTt}>
        <SheetContent className="sm:w-1/2 sm:max-w-none">
          <SheetHeader>
            <SheetTitle>Đợt thanh toán</SheetTitle>
            <SheetDescription>
              Đổ vào {"{{dieu_khoan_thanh_toan}}"} trên mẫu. Thêm / xóa đợt tùy ý.
            </SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-ink">Thanh toán</p>
              <button
                type="button"
                className="inline-flex items-center gap-1 text-sm font-semibold text-primary"
                onClick={() =>
                  setDraftDots((current) => [...current, { key: crypto.randomUUID(), content: "", value: "" }])
                }
              >
                <Plus className="size-4" aria-hidden />
                Thêm đợt
              </button>
            </div>
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full min-w-[480px] table-fixed border-collapse text-sm">
                <thead>
                  <tr className="bg-soft text-xs text-muted">
                    <th className="w-14 px-2 py-2 text-center font-medium">STT</th>
                    <th className="px-2 py-2 text-left font-medium">Nội dung</th>
                    <th className="w-36 px-2 py-2 text-right font-medium">Giá trị (%)</th>
                    <th className="w-12 px-1 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {draftDots.map((row, index) => (
                    <tr key={row.key} className="border-t border-line/70">
                      <td className="px-2 py-1.5 text-center tabular-nums text-muted">{index + 1}</td>
                      <td className="px-2 py-1.5 align-top">
                        <textarea
                          className={`${inputClass} min-h-10 h-auto resize-none overflow-hidden border-transparent px-0 py-1.5 shadow-none [field-sizing:content]`}
                          rows={1}
                          value={row.content}
                          placeholder="Tạm ứng, ngay sau khi ký…"
                          aria-label={`Nội dung đợt ${index + 1}`}
                          ref={(el) => gianCaoTextarea(el)}
                          onInput={(event) => gianCaoTextarea(event.currentTarget)}
                          onChange={(event) => {
                            const el = event.currentTarget;
                            setDraftDots((current) =>
                              current.map((item) =>
                                item.key === row.key ? { ...item, content: event.target.value } : item,
                              ),
                            );
                            requestAnimationFrame(() => gianCaoTextarea(el));
                          }}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          className={`${inputClass} border-transparent px-0 text-right shadow-none tabular-nums`}
                          inputMode="numeric"
                          value={row.value}
                          placeholder="40"
                          aria-label={`Giá trị đợt ${index + 1}`}
                          onChange={(event) => {
                            const digits = event.target.value.replace(/\D/g, "").slice(0, 3);
                            setDraftDots((current) =>
                              current.map((item) => (item.key === row.key ? { ...item, value: digits } : item)),
                            );
                          }}
                        />
                      </td>
                      <td className="px-1 py-1.5 text-center">
                        <button
                          type="button"
                          className="inline-flex h-8 items-center justify-center px-1 text-danger"
                          title="Xóa đợt"
                          aria-label={`Xóa đợt ${index + 1}`}
                          onClick={() => setDraftDots((current) => current.filter((item) => item.key !== row.key))}
                        >
                          <Trash2 className="size-4" aria-hidden />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className={`text-xs ${loiDraft ? "font-medium text-danger" : "text-muted"}`}>
              {loiDraft || `Tổng tỷ lệ thanh toán: ${tongDraft}%`}
            </p>
          </div>
          <SheetFooter className="flex flex-wrap justify-end gap-2 bg-white">
            <Button type="button" variant="outline" onClick={() => setMoTt(false)}>
              Hủy
            </Button>
            <Button type="button" disabled={Boolean(loiDraft)} onClick={apDungTt}>
              Áp dụng
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
