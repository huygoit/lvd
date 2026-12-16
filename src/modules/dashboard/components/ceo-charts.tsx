"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { gonTien } from "@/modules/dashboard/components/ceo-format";
import { formatCount } from "@/shared/lib/money";
import type { DiemThang } from "@/modules/dashboard/services/ceo";

const MAU = {
  thu: "#0ea5a4",
  chi: "#f97366",
  rong: "#08384a",
  doanhSo: "#0087b3",
  luoi: "#e5eef3",
  chu: "#5b7280",
};

const MAU_VONG = ["#0087b3", "#00a7e1", "#7ed6f5", "#f59e0b", "#94a3b8"];

const truc = { stroke: MAU.chu, fontSize: 11, tickLine: false, axisLine: false } as const;

function HopTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { name?: string; value?: number; color?: string }[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-[12px] border border-line bg-white/95 px-3 py-2 text-[12px] shadow-lg backdrop-blur">
      {label ? <p className="mb-1 font-semibold text-ink">{label}</p> : null}
      {payload.map((p) => (
        <p key={p.name} className="flex items-center justify-between gap-4 tabular-nums">
          <span className="flex items-center gap-1.5 text-muted">
            <span className="size-2 rounded-full" style={{ background: p.color }} />
            {p.name}
          </span>
          <span className="font-semibold text-ink">{formatCount(Math.round(Number(p.value ?? 0)))} đ</span>
        </p>
      ))}
    </div>
  );
}

/** Đồ thị nhỏ trong thẻ KPI. */
export function Sparkline({ data, mau = "#0087b3" }: { data: number[]; mau?: string }) {
  if (data.length === 0 || data.every((v) => v === 0)) return <div className="h-10" />;
  const diem = data.map((v, i) => ({ i, v }));
  const id = `sp-${mau.replace("#", "")}`;
  return (
    <div className="h-10">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={diem} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={mau} stopOpacity={0.35} />
              <stop offset="100%" stopColor={mau} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area type="monotone" dataKey="v" stroke={mau} strokeWidth={2} fill={`url(#${id})`} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Dòng tiền 12 tháng: cột thu/chi + đường lũy kế ròng. */
export function BieuDoDongTien({ data }: { data: DiemThang[] }) {
  return (
    <div className="h-80">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2}>
          <CartesianGrid stroke={MAU.luoi} vertical={false} />
          <XAxis dataKey="nhan" {...truc} />
          <YAxis {...truc} width={56} tickFormatter={(v) => gonTien(Number(v), true)} />
          <Tooltip content={<HopTooltip />} cursor={{ fill: "rgba(0,135,179,0.06)" }} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
          <Bar dataKey="thu" name="Tiền thu" fill={MAU.thu} radius={[6, 6, 0, 0]} maxBarSize={22} />
          <Bar dataKey="chi" name="Tiền chi" fill={MAU.chi} radius={[6, 6, 0, 0]} maxBarSize={22} />
          <Line
            dataKey="luyKe"
            name="Dòng tiền lũy kế"
            type="monotone"
            stroke={MAU.rong}
            strokeWidth={2.5}
            dot={{ r: 3, fill: "#fff", strokeWidth: 2 }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Doanh số ký so với tiền thu theo tháng. */
export function BieuDoDoanhSo({ data }: { data: DiemThang[] }) {
  return (
    <div className="h-72">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="g-ds" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={MAU.doanhSo} stopOpacity={0.3} />
              <stop offset="100%" stopColor={MAU.doanhSo} stopOpacity={0} />
            </linearGradient>
            <linearGradient id="g-thu" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={MAU.thu} stopOpacity={0.25} />
              <stop offset="100%" stopColor={MAU.thu} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={MAU.luoi} vertical={false} />
          <XAxis dataKey="nhan" {...truc} />
          <YAxis {...truc} width={56} tickFormatter={(v) => gonTien(Number(v), true)} />
          <Tooltip content={<HopTooltip />} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
          <Area type="monotone" dataKey="doanhSo" name="Doanh số ký" stroke={MAU.doanhSo} strokeWidth={2.5} fill="url(#g-ds)" />
          <Area type="monotone" dataKey="thu" name="Tiền thu" stroke={MAU.thu} strokeWidth={2} fill="url(#g-thu)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Vòng cơ cấu chi. */
export function BieuDoCoCau({ data }: { data: { nhan: string; giaTri: number }[] }) {
  const tong = data.reduce((t, d) => t + d.giaTri, 0);
  if (tong <= 0) return <p className="grid h-64 place-items-center text-sm text-muted">Chưa phát sinh chi trong kỳ.</p>;
  return (
    <div>
      <div className="relative h-52">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="giaTri" nameKey="nhan" innerRadius={62} outerRadius={88} paddingAngle={2} stroke="none">
              {data.map((d, i) => (
                <Cell key={d.nhan} fill={MAU_VONG[i % MAU_VONG.length]} />
              ))}
            </Pie>
            <Tooltip content={<HopTooltip />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="text-[11px] uppercase tracking-wide text-muted">Tổng chi</p>
            <p className="text-lg font-semibold tabular-nums text-ink">{gonTien(tong)}</p>
          </div>
        </div>
      </div>
      <ul className="mt-3 space-y-2">
        {data.map((d, i) => (
          <li key={d.nhan} className="flex items-center justify-between gap-3 text-[13px]">
            <span className="flex items-center gap-2 text-ink">
              <span className="size-2.5 rounded-full" style={{ background: MAU_VONG[i % MAU_VONG.length] }} />
              {d.nhan}
            </span>
            <span className="tabular-nums text-muted">
              <span className="font-semibold text-ink">{gonTien(d.giaTri)}</span> · {Math.round((d.giaTri / tong) * 100)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Thanh ngang: giá trị tiền theo nhãn (khách còn nợ…). */
export function BieuDoThanhNgang({ data, mau = "#0087b3" }: { data: { nhan: string; giaTri: number }[]; mau?: string }) {
  if (data.length === 0) return <p className="grid h-56 place-items-center text-sm text-muted">Không có số liệu.</p>;
  return (
    <div style={{ height: Math.max(180, data.length * 44) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 64, bottom: 0, left: 0 }}>
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="nhan" width={180} {...truc} tick={{ fontSize: 12, fill: "#0c2430" }} />
          <Tooltip content={<HopTooltip />} cursor={{ fill: "rgba(0,135,179,0.06)" }} />
          <Bar
            dataKey="giaTri"
            name="Còn phải thu"
            fill={mau}
            radius={[0, 6, 6, 0]}
            barSize={18}
            label={{ position: "right", fontSize: 12, fill: "#0c2430", formatter: (v: unknown) => gonTien(Number(v)) }}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Biên lợi nhuận % theo công trình, tô màu theo ngưỡng. */
export function BieuDoBienLn({ data }: { data: { nhan: string; bien: number }[] }) {
  if (data.length === 0) return <p className="grid h-56 place-items-center text-sm text-muted">Chưa có công trình đang chạy.</p>;
  const mau = (v: number) => (v < 0 ? "#dc2626" : v < 10 ? "#f59e0b" : v < 20 ? "#00a7e1" : "#0ea5a4");
  return (
    <div style={{ height: Math.max(180, data.length * 40) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 48, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={MAU.luoi} horizontal={false} />
          <XAxis type="number" {...truc} tickFormatter={(v) => `${v}%`} />
          <YAxis type="category" dataKey="nhan" width={180} {...truc} tick={{ fontSize: 12, fill: "#0c2430" }} />
          <Tooltip
            cursor={{ fill: "rgba(0,135,179,0.06)" }}
            formatter={(v) => [`${Number(v).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`, "Biên lợi nhuận"]}
          />
          <Bar
            dataKey="bien"
            radius={[0, 6, 6, 0]}
            barSize={16}
            label={{
              position: "right",
              fontSize: 12,
              fill: "#0c2430",
              formatter: (v: unknown) => `${Number(v).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`,
            }}
          >
            {data.map((d) => (
              <Cell key={d.nhan} fill={mau(d.bien)} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
