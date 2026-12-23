"use client";

import { useState } from "react";
import { Pencil, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { callApi } from "@/shared/client/api";
import { buttonGhost, buttonPrimary, Field, inputClass, selectClass } from "@/shared/components/controls";
import {
  contractWorkStatusLabel,
  contractWorkStatuses,
  hopDongKhoaNoiDung,
  type ContractWorkStatus,
} from "@/modules/contracts/labels";
import { NgayNhap } from "@/shared/components/ngay-nhap";
import { cn } from "@/shared/lib/cn";
import { ContractDocumentEditor } from "@/modules/contracts/contract-document-editor";
import { CustomerTemplatePanel } from "@/modules/contracts/customer-template-panel";
import type { ContractContent } from "@/modules/contracts/document";
import type { ContractTemplateVar, TemplateLine } from "@/modules/contracts/template-scan";

type TabMau = "lvd" | "khach";

/** Chi tiết HĐ: tên + ngày ký dùng chung, hai tab chỉ đổi mẫu. */
export function ContractDetailTabs({
  id,
  revision,
  canEdit,
  name,
  signedOn,
  status,
  content,
  templateVars,
  templateLines,
  customerFileName,
  customerKind,
  defaultTab,
}: {
  id: string;
  revision: number;
  canEdit: boolean;
  name: string;
  signedOn: string;
  status: ContractWorkStatus;
  content: ContractContent;
  templateVars: ContractTemplateVar[];
  templateLines: TemplateLine[];
  customerFileName: string;
  customerKind: string;
  defaultTab: TabMau;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<TabMau>(defaultTab);
  const [rev, setRev] = useState(revision);
  const [tenHd, setTenHd] = useState(name);
  const [ngayKy, setNgayKy] = useState(signedOn);
  const [trangThai, setTrangThai] = useState<ContractWorkStatus>(status);
  const [banLuu, setBanLuu] = useState({ name, signedOn, status });
  // Khóa theo trạng thái đã lưu, không khóa khi người dùng mới chọn trên form.
  const khoaNoiDung = hopDongKhoaNoiDung(banLuu.status);
  const [dangSua, setDangSua] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const khoa = !canEdit || !dangSua;

  function huySua() {
    setTenHd(banLuu.name);
    setNgayKy(banLuu.signedOn);
    setTrangThai(banLuu.status);
    setDangSua(false);
    setError("");
    setOk("");
  }

  async function luuThongTin() {
    const ten = tenHd.trim();
    if (!ten) {
      setError("Cần tên hợp đồng.");
      return;
    }
    if ((trangThai === "da_ky" || trangThai === "da_thanh_ly") && !ngayKy.trim()) {
      setError("Cần ngày ký trước khi ghi Đã ký hoặc Đã thanh lý.");
      return;
    }
    setBusy(true);
    setError("");
    setOk("");
    try {
      const saved = await callApi<{ revision: number; name: string; signedOn: string | null; status: ContractWorkStatus }>(
        `/api/hop-dong/${id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ revision: rev, name: ten, signedOn: ngayKy.trim(), status: trangThai }),
        },
      );
      setRev(saved.revision);
      setTenHd(saved.name);
      setNgayKy(saved.signedOn ?? "");
      setTrangThai(saved.status);
      setBanLuu({ name: saved.name, signedOn: saved.signedOn ?? "", status: saved.status });
      setDangSua(false);
      setOk("Đã lưu thông tin hợp đồng.");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không lưu được thông tin hợp đồng.");
    } finally {
      setBusy(false);
    }
  }

  const tabClass = (active: boolean) =>
    cn(
      "shrink-0 border-b-2 px-0 py-2.5 text-sm font-semibold",
      active ? "border-primary text-primary" : "border-transparent text-muted hover:text-ink",
    );

  return (
    <div>
      <header className="border-b border-line bg-white px-3 sm:px-6">
        <div className="mx-auto max-w-[210mm] pt-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-[minmax(0,1fr)_11rem_11rem]">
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
              <Field label="Trạng thái">
                <select
                  className={selectClass}
                  value={trangThai}
                  disabled={khoa}
                  onChange={(event) => {
                    setTrangThai(event.target.value as ContractWorkStatus);
                    setOk("");
                  }}
                >
                  {contractWorkStatuses.map((ma) => (
                    <option
                      key={ma}
                      value={ma}
                      disabled={ma === "da_thanh_ly" && banLuu.status !== "da_ky" && banLuu.status !== "da_thanh_ly"}
                    >
                      {contractWorkStatusLabel[ma]}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            {canEdit && !dangSua ? (
              <button type="button" className={buttonPrimary} onClick={() => setDangSua(true)}>
                <Pencil className="size-4" aria-hidden />
                Chỉnh sửa
              </button>
            ) : null}
            {canEdit && dangSua ? (
              <div className="flex gap-2">
                <button type="button" className={buttonGhost} disabled={busy} onClick={huySua}>
                  Hủy
                </button>
                <button type="button" className={buttonPrimary} disabled={busy} onClick={() => void luuThongTin()}>
                  <Save className="size-4" aria-hidden />
                  {busy ? "Đang lưu…" : "Lưu"}
                </button>
              </div>
            ) : null}
          </div>
          {error ? <p className="mt-2 text-sm text-danger">{error}</p> : null}
          {ok ? <p className="mt-2 text-sm font-medium text-emerald-700">{ok}</p> : null}
          <div className="mt-3 flex gap-6 overflow-x-auto">
            <button type="button" className={tabClass(tab === "lvd")} onClick={() => setTab("lvd")}>
              Mẫu hợp đồng Liên Việt Door
            </button>
            <button type="button" className={tabClass(tab === "khach")} onClick={() => setTab("khach")}>
              Mẫu hợp đồng khách hàng
            </button>
          </div>
        </div>
      </header>

      <div className={tab === "lvd" ? "" : "hidden"}>
        <ContractDocumentEditor
          id={id}
          revision={rev}
          canEdit={canEdit && !khoaNoiDung}
          initial={content}
          name={tenHd}
          signedOn={ngayKy}
          templateVars={templateVars}
          templateLines={templateLines}
          onSaved={(next) => setRev(next)}
        />
      </div>
      <div className={tab === "khach" ? "" : "hidden"}>
        <CustomerTemplatePanel
          contractId={id}
          canEdit={canEdit && !khoaNoiDung}
          fileName={customerFileName}
          kind={customerKind}
        />
      </div>
    </div>
  );
}
