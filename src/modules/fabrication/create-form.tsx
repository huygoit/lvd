"use client";

import { Save } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { callApi, formDataOf } from "@/shared/client/api";
import { buttonPrimary, Field, inputClass, selectClass } from "@/shared/components/controls";
import { NgayNhap } from "@/shared/components/ngay-nhap";

type Project = { id: string; code: string; name: string };
type Partner = { id: string; code: string; name: string };

/** Form tạo HĐ gia công từ danh sách Hợp đồng — chọn công trình + xưởng. */
export function FabricationCreateForm({
  projects,
  workshops,
}: {
  projects: Project[];
  workshops: Partner[];
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = formDataOf(event);
    const projectId = String(form.get("projectId") ?? "").trim();
    if (!projectId) {
      setError("Chọn công trình.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await callApi(`/api/cong-trinh/${projectId}/gia-cong`, {
        method: "POST",
        body: JSON.stringify({
          partnerId: String(form.get("partnerId") ?? "").trim(),
          name: String(form.get("name") ?? "").trim() || undefined,
          signedOn: String(form.get("signedOn") ?? "").trim() || undefined,
          note: String(form.get("note") ?? "").trim() || undefined,
          lines: [],
        }),
      });
      router.push("/hop-dong?loai=gia-cong");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không tạo được hợp đồng gia công.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {error ? (
        <p className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}

      <div className="space-y-4 rounded-[18px] border border-line bg-white p-4 shadow-[var(--shadow-card)]">
        <Field label="Công trình">
          <select name="projectId" className={selectClass} required defaultValue="">
            <option value="">Chọn công trình</option>
            {projects.map((item) => (
              <option key={item.id} value={item.id}>
                {item.code} · {item.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Xưởng gia công">
          {workshops.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line bg-soft px-3 py-2.5 text-sm text-muted">
              Chưa có đối tác vai trò xưởng gia công. Thêm ở Đối tác rồi gán vai trò Xưởng gia công.
            </p>
          ) : (
            <select name="partnerId" className={selectClass} required defaultValue="">
              <option value="">Chọn xưởng</option>
              {workshops.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code} · {item.name}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Tên hợp đồng">
          <input name="name" className={inputClass} placeholder="Để trống sẽ lấy tên theo xưởng" />
        </Field>
        <Field label="Ngày ký">
          <NgayNhap name="signedOn" className={inputClass} />
        </Field>
        <Field label="Ghi chú">
          <input name="note" className={inputClass} placeholder="Không bắt buộc" />
        </Field>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="submit" className={buttonPrimary} disabled={busy || workshops.length === 0 || projects.length === 0}>
          <Save className="size-4" aria-hidden />
          {busy ? "Đang lưu…" : "Lưu hợp đồng"}
        </button>
      </div>
      <p className="text-xs text-muted">Sau khi tạo có thể bổ sung khối lượng gia công trong tab Gia công của công trình.</p>
    </form>
  );
}
