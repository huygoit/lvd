"use client";

import { useEffect, useRef, useState } from "react";
import { Download, FileSpreadsheet, RefreshCw, Save, Trash2, Upload } from "lucide-react";
import { callApi } from "@/shared/client/api";
import { buttonPrimary, panelClass } from "@/shared/components/controls";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";
import { cn } from "@/shared/lib/cn";
import type { ContractTemplateRow } from "@/modules/contracts/contract-templates";
import {
  NHAN_KIEU_NHAP,
  type ContractTemplateVar,
  type ContractVarInput,
  type TemplateLine,
} from "@/modules/contracts/template-scan";

type Bundle = {
  templates: ContractTemplateRow[];
  active: ContractTemplateRow | null;
  lines: TemplateLine[];
};

const KIEU_OPTIONS: ContractVarInput[] = ["so", "chuoi", "doan_van"];

export function ContractTemplateScreen({ initial }: { initial: Bundle }) {
  const [bundle, setBundle] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [name, setName] = useState("");
  const [draftVars, setDraftVars] = useState<ContractTemplateVar[]>(initial.active?.vars ?? []);
  const fileRef = useRef<HTMLInputElement>(null);
  const doiFileRef = useRef<HTMLInputElement>(null);
  const doiFileIdRef = useRef<string | null>(null);

  useEffect(() => {
    setDraftVars(bundle.active?.vars ?? []);
  }, [bundle.active?.id, bundle.active?.updatedAt]);

  async function refresh(action: () => Promise<Bundle>) {
    setBusy(true);
    setError("");
    setOk("");
    try {
      setBundle(await action());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không lưu được.");
    } finally {
      setBusy(false);
    }
  }

  function upload() {
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setError("Chọn file .xlsx trước.");
      return;
    }
    void refresh(async () => {
      const body = new FormData();
      body.set("file", file);
      if (name.trim()) body.set("name", name.trim());
      body.set("kind", "thi_cong");
      const result = await callApi<Bundle>("/api/cai-dat/bieu-mau-hop-dong", { method: "POST", body });
      if (fileRef.current) fileRef.current.value = "";
      setName("");
      setOk("Đã nạp mẫu và quét biến.");
      return result;
    });
  }

  function moDoiFile(id: string) {
    doiFileIdRef.current = id;
    setError("");
    setOk("");
    doiFileRef.current?.click();
  }

  function khiChonDoiFile(file: File | undefined) {
    const id = doiFileIdRef.current;
    doiFileIdRef.current = null;
    if (doiFileRef.current) doiFileRef.current.value = "";
    if (!id || !file) return;
    void refresh(async () => {
      const body = new FormData();
      body.set("file", file);
      const result = await callApi<Bundle>(`/api/cai-dat/bieu-mau-hop-dong/${id}`, { method: "PUT", body });
      setOk(`Đã đổi file mẫu → ${file.name}.`);
      return result;
    });
  }

  function xoaMau(row: ContractTemplateRow) {
    if (!window.confirm(`Xóa mẫu “${row.name}”? File Excel lưu trên máy chủ cũng bị xóa.`)) return;
    void refresh(async () => {
      const result = await callApi<Bundle>(`/api/cai-dat/bieu-mau-hop-dong/${row.id}`, { method: "DELETE" });
      setOk(`Đã xóa mẫu “${row.name}”.`);
      return result;
    });
  }

  function luuBien() {
    const active = bundle.active;
    if (!active) return;
    void refresh(async () => {
      const result = await callApi<Bundle>(`/api/cai-dat/bieu-mau-hop-dong/${active.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          action: "vars",
          vars: draftVars.map((row) => ({ key: row.key, label: row.label, input: row.input })),
        }),
      });
      setOk("Đã lưu kiểu nhập / mô tả biến.");
      return result;
    });
  }

  const active = bundle.active;

  return (
    <div className="space-y-4">
      {error ? (
        <p className="rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
      {ok ? <p className="text-sm font-medium text-emerald-700">{ok}</p> : null}

      <input
        ref={doiFileRef}
        type="file"
        accept=".xlsx"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => khiChonDoiFile(event.target.files?.[0])}
      />

      <section className={cn(panelClass, "space-y-3 p-4 sm:p-5")}>
        <div>
          <h2 className="text-sm font-semibold text-ink">Nạp mẫu Excel hợp đồng</h2>
          <p className="mt-1 text-xs text-muted">
            Chỉ cần sheet nội dung có <code className="text-ink">{"{{ten_bien}}"}</code>. App quét biến vào DB; kiểu nhập
            chỉnh trên bảng bên dưới (Số / Chuỗi / Đoạn văn). Muốn thay file của mẫu sẵn có thì dùng nút{" "}
            <strong>Đổi file</strong> trên dòng tương ứng.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="block min-w-[12rem] flex-1">
            <span className="mb-1 block text-xs text-muted">Tên mẫu (tuỳ chọn)</span>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="HĐ thi công…" disabled={busy} />
          </label>
          <input ref={fileRef} type="file" accept=".xlsx" className="text-sm" disabled={busy} aria-label="Chọn file Excel mẫu" />
          <Button type="button" disabled={busy} onClick={upload}>
            <Upload className="size-4" aria-hidden />
            Nạp mẫu mới
          </Button>
        </div>
      </section>

      <section className={cn(panelClass, "overflow-hidden")}>
        <Table>
          <TableHeader>
            <TableRow className="bg-soft hover:bg-soft">
              <TableHead>Tên</TableHead>
              <TableHead>File</TableHead>
              <TableHead>Sheet</TableHead>
              <TableHead>Biến</TableHead>
              <TableHead>Trạng thái</TableHead>
              <TableHead className="text-right">Thao tác</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {bundle.templates.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-6 text-center text-sm text-muted">
                  Chưa có mẫu. Nạp file .xlsx ở phía trên.
                </TableCell>
              </TableRow>
            ) : null}
            {bundle.templates.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="font-medium text-ink">{row.name}</TableCell>
                <TableCell className="text-muted">{row.fileName}</TableCell>
                <TableCell className="text-muted">{row.sheetName}</TableCell>
                <TableCell className="tabular-nums text-muted">{row.vars.length}</TableCell>
                <TableCell>{row.active ? <span className="font-semibold text-emerald-700">Đang dùng</span> : "—"}</TableCell>
                <TableCell className="text-right">
                  <div className="flex flex-wrap justify-end gap-1">
                    {!row.active ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() =>
                          void refresh(() =>
                            callApi<Bundle>(`/api/cai-dat/bieu-mau-hop-dong/${row.id}`, {
                              method: "PATCH",
                              body: JSON.stringify({}),
                            }),
                          )
                        }
                      >
                        Dùng mẫu này
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      title="Thay file Excel của mẫu này (giữ kiểu biến đã chỉnh nếu còn)"
                      onClick={() => moDoiFile(row.id)}
                    >
                      <Upload className="size-3.5" aria-hidden />
                      Đổi file
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      title="Quét lại {{bien}} từ file (giữ kiểu đã chỉnh)"
                      onClick={() =>
                        void refresh(() =>
                          callApi<Bundle>(`/api/cai-dat/bieu-mau-hop-dong/${row.id}`, {
                            method: "PATCH",
                            body: JSON.stringify({ action: "rescan" }),
                          }),
                        )
                      }
                    >
                      <RefreshCw className="size-3.5" aria-hidden />
                      Quét biến
                    </Button>
                    <a
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-line px-2.5 text-sm font-medium text-ink hover:bg-soft"
                      href={`/api/cai-dat/bieu-mau-hop-dong/${row.id}`}
                    >
                      <Download className="size-3.5" aria-hidden />
                      Tải
                    </a>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      className="text-danger hover:bg-danger/10"
                      title="Xóa mẫu và file trên máy chủ"
                      onClick={() => xoaMau(row)}
                    >
                      <Trash2 className="size-3.5" aria-hidden />
                      Xóa
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>

      {active ? (
        <section className={cn(panelClass, "space-y-3 p-4 sm:p-5")}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="size-4 text-primary" aria-hidden />
              <h2 className="text-sm font-semibold text-ink">
                Biến mẫu đang dùng ({draftVars.length}) — chỉnh kiểu nhập tại đây
              </h2>
            </div>
            <button type="button" className={buttonPrimary} disabled={busy} onClick={luuBien}>
              <Save className="size-4" aria-hidden />
              Lưu biến
            </button>
          </div>
          <p className="text-xs text-muted">
            Biến mới sau khi quét mặc định là <strong>Chuỗi</strong>. Đổi sang Số / Đoạn văn rồi bấm Lưu biến.
          </p>
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full min-w-[720px] border-collapse text-sm">
              <thead>
                <tr className="bg-soft text-xs text-muted">
                  <th className="px-2 py-2 text-left font-medium">Biến</th>
                  <th className="w-24 px-2 py-2 text-left font-medium">Ô</th>
                  <th className="w-40 px-2 py-2 text-left font-medium">Kiểu nhập</th>
                  <th className="px-2 py-2 text-left font-medium">Mô tả</th>
                </tr>
              </thead>
              <tbody>
                {draftVars.map((row) => (
                  <tr key={row.key} className="border-t border-line/70">
                    <td className="px-2 py-1.5 font-mono text-xs text-primary">{`{{${row.key}}}`}</td>
                    <td className="px-2 py-1.5 text-muted">{row.cell || "—"}</td>
                    <td className="px-2 py-1.5">
                      {row.computed ? (
                        <span className="text-muted">tính tự động</span>
                      ) : (
                        <select
                          className="h-9 w-full rounded-md border border-input bg-white px-2 text-sm"
                          value={row.input}
                          disabled={busy}
                          aria-label={`Kiểu nhập ${row.key}`}
                          onChange={(event) => {
                            const input = event.target.value as ContractVarInput;
                            setDraftVars((current) =>
                              current.map((item) => (item.key === row.key ? { ...item, input } : item)),
                            );
                            setOk("");
                          }}
                        >
                          {KIEU_OPTIONS.map((kieu) => (
                            <option key={kieu} value={kieu}>
                              {NHAN_KIEU_NHAP[kieu]}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        className="h-9 w-full rounded-md border border-input bg-white px-2 text-sm"
                        value={row.label}
                        disabled={busy || Boolean(row.computed)}
                        aria-label={`Mô tả ${row.key}`}
                        onChange={(event) => {
                          const label = event.target.value;
                          setDraftVars((current) =>
                            current.map((item) => (item.key === row.key ? { ...item, label } : item)),
                          );
                          setOk("");
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
