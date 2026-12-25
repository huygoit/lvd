"use client";

import { useEffect, useImperativeHandle, useMemo, useState, type RefObject } from "react";
import { Plus, Trash2, Users } from "lucide-react";
import { callApi } from "@/shared/client/api";
import {
  tableCellInputClass,
  tableCellPadClass,
  tableCellSelectClass,
  tableHeadClass,
} from "@/shared/components/controls";
import { Button } from "@/shared/components/ui/button";
import { NgayNhap } from "@/shared/components/ngay-nhap";
import { todayYmd } from "@/shared/lib/dates";
import { cn } from "@/shared/lib/cn";

export type TeamActions = {
  addStaff: () => void;
  addKhoan: () => void;
  save: () => void;
  busy: boolean;
};

type StaffOpt = { id: string; name: string; phone: string };
type PartnerOpt = { id: string; code: string; name: string; phone: string };
type TeamRole = "doi_truong" | "tho" | "phu_viec" | "doi_khoan";

type MemberApi = {
  id: string;
  kind: "noi_bo" | "khoan";
  staffId: string;
  partnerId: string;
  name: string;
  phone: string;
  role: TeamRole;
  startedOn: string;
  endedOn: string;
  note: string;
};

type Goi = { members: MemberApi[]; staff: StaffOpt[]; partners: PartnerOpt[] };

type Line = {
  key: string;
  kind: "noi_bo" | "khoan";
  staffId: string;
  partnerId: string;
  role: TeamRole;
  startedOn: string;
  endedOn: string;
  note: string;
};

const oNgay = "box-border flex h-9 w-full items-center justify-between gap-1 rounded-md border border-transparent bg-transparent px-2 text-left text-sm text-ink outline-none hover:border-line focus:border-primary focus:bg-white";

const roleLabel: Record<TeamRole, string> = {
  doi_truong: "Đội trưởng",
  tho: "Thợ",
  phu_viec: "Phụ việc",
  doi_khoan: "Đội khoán",
};

function ngay(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return "—";
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function tuApi(row: MemberApi): Line {
  return {
    key: row.id,
    kind: row.kind,
    staffId: row.staffId,
    partnerId: row.partnerId,
    role: row.role,
    startedOn: row.startedOn,
    endedOn: row.endedOn,
    note: row.note,
  };
}

function dongMoi(kind: "noi_bo" | "khoan"): Line {
  return {
    key: crypto.randomUUID(),
    kind,
    staffId: "",
    partnerId: "",
    role: kind === "khoan" ? "doi_khoan" : "tho",
    startedOn: todayYmd(new Date()),
    endedOn: "",
    note: "",
  };
}

function anh(lines: Line[]) {
  return JSON.stringify(lines.map((line) => ({
    kind: line.kind,
    staffId: line.staffId,
    partnerId: line.partnerId,
    role: line.role,
    startedOn: line.startedOn,
    endedOn: line.endedOn,
    note: line.note.trim(),
  })));
}

export function ProjectTeam({
  projectId,
  canEdit,
  actionsRef,
}: {
  projectId: string;
  canEdit: boolean;
  actionsRef: RefObject<TeamActions | null>;
}) {
  const [lines, setLines] = useState<Line[] | null>(null);
  const [staff, setStaff] = useState<StaffOpt[]>([]);
  const [partners, setPartners] = useState<PartnerOpt[]>([]);
  const [saved, setSaved] = useState("");
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const huy = new AbortController();
    callApi<Goi>(`/api/cong-trinh/${projectId}/team`, { signal: huy.signal })
      .then((data) => {
        const next = data.members.map(tuApi);
        setLines(next);
        setStaff(data.staff);
        setPartners(data.partners);
        setSaved(anh(next));
        setError("");
      })
      .catch((caught: unknown) => {
        if (!huy.signal.aborted) setError(caught instanceof Error ? caught.message : "Không tải được team thi công.");
      });
    return () => huy.abort();
  }, [projectId]);

  const dirty = lines !== null && anh(lines) !== saved;
  const today = todayYmd(new Date());
  const tomTat = useMemo(() => {
    const rows = lines ?? [];
    const dangLam = rows.filter((row) => !row.endedOn || row.endedOn >= today);
    const leader = dangLam.find((row) => row.role === "doi_truong");
    const leaderName = leader ? staff.find((item) => item.id === leader.staffId)?.name ?? "" : "";
    return { dangLam: dangLam.length, daRut: rows.length - dangLam.length, leaderName };
  }, [lines, staff, today]);

  function sua(key: string, patch: Partial<Line>) {
    setLines((current) => current?.map((line) => (line.key === key ? { ...line, ...patch } : line)) ?? current);
    setOk("");
  }

  function them(kind: "noi_bo" | "khoan") {
    setLines((current) => [...(current ?? []), dongMoi(kind)]);
    setOk("");
  }

  async function luu() {
    if (!lines) return;
    setBusy(true);
    setError("");
    setOk("");
    try {
      const data = await callApi<Goi>(`/api/cong-trinh/${projectId}/team`, {
        method: "PUT",
        body: JSON.stringify({
          members: lines.map((line) => ({
            kind: line.kind,
            staffId: line.staffId,
            partnerId: line.partnerId,
            role: line.role,
            startedOn: line.startedOn,
            endedOn: line.endedOn,
            note: line.note,
          })),
        }),
      });
      const next = data.members.map(tuApi);
      setLines(next);
      setStaff(data.staff);
      setPartners(data.partners);
      setSaved(anh(next));
      setOk("Đã lưu team thi công.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không lưu được team thi công.");
    } finally {
      setBusy(false);
    }
  }

  useImperativeHandle(actionsRef, () => ({
    addStaff: () => them("noi_bo"),
    addKhoan: () => them("khoan"),
    save: () => void luu(),
    busy,
  }));

  if (!lines && !error) return <p className="text-sm text-muted">Đang tải team thi công...</p>;

  return (
    <section className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-line bg-white px-4 py-3 shadow-[var(--shadow-card)]">
          <p className="text-xs font-medium text-muted">Đội trưởng</p>
          <p className="mt-1 text-base font-semibold text-ink">{tomTat.leaderName || "Chưa chọn"}</p>
        </div>
        <div className="rounded-2xl border border-line bg-white px-4 py-3 shadow-[var(--shadow-card)]">
          <p className="text-xs font-medium text-muted">Đang làm</p>
          <p className="mt-1 text-base font-semibold tabular-nums text-ink">{tomTat.dangLam}</p>
        </div>
        <div className="rounded-2xl border border-line bg-white px-4 py-3 shadow-[var(--shadow-card)]">
          <p className="text-xs font-medium text-muted">Đã rút</p>
          <p className="mt-1 text-base font-semibold tabular-nums text-ink">{tomTat.daRut}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">Người phụ trách hồ sơ vẫn là người trên danh sách công trình. Team này là người làm ngoài hiện trường.</p>
        {canEdit ? (
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => them("noi_bo")}>
              <Plus className="size-4" aria-hidden /> Thêm thành viên
            </Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => them("khoan")}>
              <Plus className="size-4" aria-hidden /> Thêm đội khoán
            </Button>
            <Button type="button" disabled={busy || !dirty} onClick={() => void luu()}>
              {busy ? "Đang lưu…" : "Lưu team"}
            </Button>
          </div>
        ) : null}
      </div>

      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {ok ? <p className="text-sm text-emerald-700">{ok}</p> : null}
      {canEdit && partners.length === 0 ? (
        <p className="text-sm text-muted">Chưa có đối tác vai trò Khoán nhân công. Thêm ở mục Đối tác trước khi gắn đội khoán.</p>
      ) : null}

      {!lines || lines.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-soft px-4 py-14 text-center">
          <Users className="mx-auto size-8 text-muted" aria-hidden />
          <p className="mt-3 text-sm font-medium text-ink">Chưa có thành viên</p>
          <p className="mt-1 text-sm text-muted">Thêm đội trưởng, thợ hoặc đội khoán đang làm công trình này.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-line bg-white">
          <table className="w-full min-w-[980px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-line bg-soft/80">
                <th className={cn(tableHeadClass, "w-10")}>#</th>
                <th className={cn(tableHeadClass, "w-28")}>Loại</th>
                <th className={tableHeadClass}>Thành viên</th>
                <th className={cn(tableHeadClass, "w-36")}>Vai trò</th>
                <th className={cn(tableHeadClass, "w-40")}>Ngày vào</th>
                <th className={cn(tableHeadClass, "w-40")}>Ngày ra</th>
                <th className={tableHeadClass}>Ghi chú</th>
                {canEdit ? <th className={cn(tableHeadClass, "w-12")} /> : null}
              </tr>
            </thead>
            <tbody>
              {lines.map((line, index) => {
                const ten = line.kind === "khoan"
                  ? partners.find((item) => item.id === line.partnerId)?.name ?? ""
                  : staff.find((item) => item.id === line.staffId)?.name ?? "";
                return (
                  <tr key={line.key} className={cn("border-b border-line last:border-0", line.role === "doi_truong" && "bg-emerald-50/50")}>
                    <td className={tableCellPadClass}>
                      <span className="block px-2 py-2 text-muted tabular-nums">{index + 1}</span>
                    </td>
                    <td className={tableCellPadClass}>
                      <span className="block px-2 py-2 text-ink">{line.kind === "khoan" ? "Khoán" : "Nội bộ"}</span>
                    </td>
                    <td className={tableCellPadClass}>
                      {canEdit ? (
                        line.kind === "khoan" ? (
                          <select className={tableCellSelectClass} value={line.partnerId} onChange={(event) => sua(line.key, { partnerId: event.target.value })} aria-label="Đội khoán">
                            <option value="">Chọn đội khoán</option>
                            {partners.map((item) => (
                              <option key={item.id} value={item.id}>{item.code} · {item.name}</option>
                            ))}
                          </select>
                        ) : (
                          <select className={tableCellSelectClass} value={line.staffId} onChange={(event) => sua(line.key, { staffId: event.target.value })} aria-label="Nhân viên">
                            <option value="">Chọn nhân viên</option>
                            {staff.map((item) => (
                              <option key={item.id} value={item.id}>{item.name}</option>
                            ))}
                          </select>
                        )
                      ) : (
                        <span className="block px-2 py-2 text-ink">{ten || "—"}</span>
                      )}
                    </td>
                    <td className={tableCellPadClass}>
                      {canEdit && line.kind === "noi_bo" ? (
                        <select className={tableCellSelectClass} value={line.role} onChange={(event) => sua(line.key, { role: event.target.value as TeamRole })} aria-label="Vai trò">
                          <option value="doi_truong">Đội trưởng</option>
                          <option value="tho">Thợ</option>
                          <option value="phu_viec">Phụ việc</option>
                        </select>
                      ) : (
                        <span className="block px-2 py-2 text-ink">{roleLabel[line.role]}</span>
                      )}
                    </td>
                    <td className={tableCellPadClass}>
                      {canEdit ? (
                        <NgayNhap value={line.startedOn} onChange={(value) => sua(line.key, { startedOn: value })} className={oNgay} />
                      ) : (
                        <span className="block px-2 py-2 text-ink">{ngay(line.startedOn)}</span>
                      )}
                    </td>
                    <td className={tableCellPadClass}>
                      {canEdit ? (
                        <NgayNhap value={line.endedOn} onChange={(value) => sua(line.key, { endedOn: value })} className={oNgay} />
                      ) : (
                        <span className="block px-2 py-2 text-ink">{ngay(line.endedOn)}</span>
                      )}
                    </td>
                    <td className={tableCellPadClass}>
                      {canEdit ? (
                        <input className={tableCellInputClass} value={line.note} onChange={(event) => sua(line.key, { note: event.target.value })} placeholder="Ghi chú" aria-label="Ghi chú" />
                      ) : (
                        <span className="block px-2 py-2 text-ink">{line.note || "—"}</span>
                      )}
                    </td>
                    {canEdit ? (
                      <td className={tableCellPadClass}>
                        <button type="button" className="flex h-9 w-full items-center justify-center text-danger hover:bg-danger/10" onClick={() => setLines((current) => current?.filter((row) => row.key !== line.key) ?? current)} aria-label="Xóa dòng" disabled={busy}>
                          <Trash2 className="size-4" aria-hidden />
                        </button>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
