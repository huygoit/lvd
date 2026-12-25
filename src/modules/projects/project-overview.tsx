"use client";

import { useEffect, useState, type RefObject } from "react";
import { cn } from "@/shared/lib/cn";
import { ProjectFinanceOverview } from "@/modules/projects/project-finance-overview";
import { ProjectItems, type HangMucActions } from "@/modules/projects/project-items";
import { ProjectCosts } from "@/modules/projects/project-costs";
import { ProjectMaterials } from "@/modules/projects/project-materials";
import { ProjectOrders } from "@/modules/projects/project-orders";
import { ProjectDocuments } from "@/modules/projects/project-documents";
import { ProjectFabrication } from "@/modules/projects/project-fabrication";
import { ProjectTransport } from "@/modules/projects/project-transport";
import { ProjectContractPayments } from "@/modules/projects/project-contract-payments";
import { ProjectInvoices } from "@/modules/projects/project-invoices";
import { ProjectProgressPanel } from "@/modules/projects/project-progress";
import { ProjectSettlement, type QuyetToanActions } from "@/modules/projects/project-settlement";
import { ProjectTeam, type TeamActions } from "@/modules/projects/project-team";

export function dateLabel(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return "—";
  return `${match[3]}/${match[2]}/${match[1]}`;
}

const tabs = [
  "Tổng quan",
  "Hạng mục",
  "Team thi công",
  "Mua vật tư",
  "Vật tư công trình",
  "Gia công",
  "Vận chuyển",
  "Hóa đơn",
  "Chi phí",
  "Đợt thanh toán",
  "Bảng quyết toán",
  "Tài liệu",
] as const;

type Tab = (typeof tabs)[number];

export function ProjectOverview({
  project,
  staff,
  canEdit,
  canSeeShared,
  canSeeFabrication,
  canEditFabrication,
  canSeeTransport,
  canEditTransport,
  canEditPayment,
  onHangMuc,
  onQuyetToan,
  onTeam,
  addLineRef,
  quyetToanRef,
  teamRef,
}: {
  project: {
    id: string;
    code: string;
    name: string;
    customerName: string;
    ownerId: string;
    ownerName: string;
    stage: string;
    location: string;
    venture: string;
    bidPackage: string;
    startedOn: string;
    endedOn: string;
    vatPercent: number | null;
  };
  staff: { id: string; name: string }[];
  canEdit: boolean;
  canSeeShared: boolean;
  canSeeFabrication: boolean;
  canEditFabrication: boolean;
  canSeeTransport: boolean;
  canEditTransport: boolean;
  canEditPayment: boolean;
  onHangMuc: (active: boolean) => void;
  onQuyetToan: (active: boolean) => void;
  onTeam: (active: boolean) => void;
  addLineRef: RefObject<HangMucActions | null>;
  quyetToanRef: RefObject<QuyetToanActions | null>;
  teamRef: RefObject<TeamActions | null>;
}) {
  const [tab, setTab] = useState<Tab>("Tổng quan");
  const hangMuc = tab === "Hạng mục";
  const quyetToan = tab === "Bảng quyết toán";
  const team = tab === "Team thi công";

  // Báo cho board biết tab đang mở — chỉ trong effect, tránh setState lúc render.
  useEffect(() => {
    onHangMuc(hangMuc);
  }, [hangMuc, onHangMuc]);

  useEffect(() => {
    onQuyetToan(quyetToan);
  }, [quyetToan, onQuyetToan]);

  useEffect(() => {
    onTeam(team);
  }, [team, onTeam]);

  useEffect(
    () => () => {
      onHangMuc(false);
      onQuyetToan(false);
      onTeam(false);
    },
    [onHangMuc, onQuyetToan, onTeam],
  );

  return (
    <div className="w-full space-y-4">
      <div className="flex gap-1 overflow-x-auto border-b border-line">
        {tabs.map((item) => (
          <button
            key={item}
            type="button"
            className={cn(
              "shrink-0 border-b-2 px-3 py-2 text-sm font-medium",
              tab === item ? "border-primary text-primary" : "border-transparent text-muted hover:text-ink",
            )}
            onClick={() => setTab(item)}
          >
            {item}
          </button>
        ))}
      </div>
      {tab === "Tổng quan" ? (
        <div className="space-y-4">
          <ProjectProgressPanel projectId={project.id} />
          <ProjectFinanceOverview project={project} />
        </div>
      ) : tab === "Hạng mục" ? (
        <ProjectItems projectId={project.id} defaultOwnerId={project.ownerId} staff={staff} canEdit={canEdit} addLineRef={addLineRef} vatPercent={project.vatPercent} />
      ) : tab === "Team thi công" ? (
        <ProjectTeam projectId={project.id} canEdit={canEdit} actionsRef={teamRef} />
      ) : tab === "Bảng quyết toán" ? (
        <ProjectSettlement
          projectId={project.id}
          canEdit={canEdit}
          vatPercent={project.vatPercent}
          actionsRef={quyetToanRef}
        />
      ) : tab === "Mua vật tư" ? (
        <ProjectOrders projectId={project.id} staff={staff} canEdit={canEdit} />
      ) : tab === "Vật tư công trình" ? (
        <ProjectMaterials projectId={project.id} />
      ) : tab === "Gia công" ? (
        canSeeFabrication
          ? <ProjectFabrication projectId={project.id} staff={staff} canEdit={canEditFabrication} defaultPayerId={project.ownerId} />
          : <section className="rounded-xl border border-dashed border-line bg-soft px-4 py-16 text-center"><p className="text-sm text-muted">Bạn không có quyền xem hợp đồng gia công.</p></section>
      ) : tab === "Vận chuyển" ? (
        canSeeTransport
          ? <ProjectTransport projectId={project.id} canEdit={canEditTransport} />
          : <section className="rounded-xl border border-dashed border-line bg-soft px-4 py-16 text-center"><p className="text-sm text-muted">Bạn không có quyền xem hợp đồng vận chuyển.</p></section>
      ) : tab === "Đợt thanh toán" ? (
        <ProjectContractPayments projectId={project.id} canEdit={canEditPayment} />
      ) : tab === "Hóa đơn" ? (
        <ProjectInvoices projectId={project.id} canEdit={canEdit} />
      ) : tab === "Chi phí" ? (
        <ProjectCosts projectId={project.id} staff={staff} canEdit={canEdit} canSeeShared={canSeeShared} defaultPayerId={project.ownerId} />
      ) : tab === "Tài liệu" ? (
        <ProjectDocuments projectId={project.id} canEdit={canEdit} />
      ) : (
        <section className="rounded-xl border border-dashed border-line bg-soft px-4 py-16 text-center">
          <h2 className="text-base font-semibold text-ink">{tab}</h2>
          <p className="mt-2 text-sm text-muted">Chưa nối dữ liệu.</p>
        </section>
      )}
    </div>
  );
}
