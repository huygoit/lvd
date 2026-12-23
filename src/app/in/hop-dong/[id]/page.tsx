import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/shared/auth/session";
import { rethrowPage } from "@/shared/page";
import { ContractPrintFooter } from "@/modules/contracts/contract-print-footer";
import { ContractPrintView } from "@/modules/contracts/contract-print-view";
import { getContractTemplateBundle } from "@/modules/contracts/contract-templates";
import { valueMapHopDong } from "@/modules/contracts/document";
import { locDongMau, thayBienTrongChuoi } from "@/modules/contracts/template-scan";
import { getContract } from "@/modules/contracts/service";

export const metadata: Metadata = { title: "In hợp đồng PDF" };

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={null}>
      <Body params={params} />
    </Suspense>
  );
}

async function Body({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  let contract: Awaited<ReturnType<typeof getContract>> | null = null;
  try {
    contract = await getContract(user, id);
  } catch (error) {
    rethrowPage(error);
  }
  if (!contract?.content) notFound();
  // Mẫu khách là gốc: không in mẫu Liên Việt Door.
  if (contract.customerTemplate) {
    return (
      <main className="mx-auto max-w-lg px-4 py-16 text-center">
        <p className="text-sm text-muted">Hợp đồng {contract.code} dùng mẫu khách hàng.</p>
        <a className="mt-4 inline-flex text-sm font-semibold text-primary" href={`/api/hop-dong/${contract.id}/mau-khach`}>
          Tải {contract.customerTemplate.fileName}
        </a>
      </main>
    );
  }

  const mau = await getContractTemplateBundle();
  const values = valueMapHopDong(contract.content);
  const lines = locDongMau(mau.lines).map((line) => ({
    left: thayBienTrongChuoi(line.left, values),
    right: line.right != null ? thayBienTrongChuoi(line.right, values) : undefined,
  }));

  return (
    <main className="phieu-in mx-auto min-h-screen max-w-[210mm] bg-[#f5f2ea] px-3 py-6 pb-28 print:min-h-0 print:max-w-none print:bg-white print:px-0 print:py-0 print:pb-0">
      <style>{`
        .phieu-in, .phieu-in * {
          font-family: "Times New Roman", "Times", "Segoe UI", serif !important;
        }
        .hd-giay {
          background: #fffef9;
          box-shadow: 0 18px 48px rgba(28, 25, 23, 0.1);
        }
        @page { size: A4; margin: 16mm 16mm 18mm 16mm; }
        @media print {
          html, body { background: #fff !important; }
          .no-print, nextjs-portal, [data-nextjs-dialog-overlay], [data-nextjs-toast] { display: none !important; }
          .phieu-in { background: #fff !important; }
          .hd-giay {
            box-shadow: none !important;
            border: none !important;
            border-radius: 0 !important;
            padding: 0 !important;
            background: #fff !important;
          }
          .phieu-in {
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
        }
      `}</style>
      <ContractPrintFooter backHref={`/hop-dong/${contract.id}`} />
      <div className="hd-giay rounded-sm border border-[#ddd6c8] px-8 py-10 sm:px-12 sm:py-12">
        <p className="no-print mb-4 text-center text-[11px] text-[#78716c]">
          Mẫu: {mau.active?.name || "—"} · {contract.code}
        </p>
        <ContractPrintView lines={lines} title={contract.name || contract.code} />
      </div>
    </main>
  );
}
