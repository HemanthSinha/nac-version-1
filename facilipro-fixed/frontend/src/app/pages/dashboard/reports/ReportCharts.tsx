import type { ReportType } from "./ReportFilters";
import type { ReportRow } from "./ReportTable";

interface Props {
  reportType: ReportType;
  data: ReportRow[];
}

// ─── Colour palette ───────────────────────────────────────────────────────────
const PALETTE = ["#3b82f6","#22c55e","#f59e0b","#ef4444","#8b5cf6","#06b6d4","#f97316","#ec4899"];

// ─── Helper: count by key ─────────────────────────────────────────────────────
function countBy(data: ReportRow[], key: string): { label: string; value: number }[] {
  const map: Record<string, number> = {};
  data.forEach(r => {
    const k = String(r[key] ?? "Unknown");
    map[k] = (map[k] ?? 0) + 1;
  });
  return Object.entries(map).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
}

// ─── Bar Chart (SVG) ─────────────────────────────────────────────────────────
function BarChart({ title, items }: { title: string; items: { label: string; value: number }[] }) {
  const max = Math.max(...items.map(i => i.value), 1);
  const W = 560, H = 240, PAD = { top: 20, right: 20, bottom: 60, left: 45 };
  const chartW = W - PAD.left - PAD.right;
  const chartH = H - PAD.top - PAD.bottom;
  const barW = Math.min(48, chartW / items.length - 8);

  const yTicks = 4;
  const tickStep = Math.ceil(max / yTicks);

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5">
      <h3 className="text-sm font-semibold text-slate-700 mb-4">{title}</h3>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ maxHeight: 260 }}>
        {/* Y grid + labels */}
        {Array.from({ length: yTicks + 1 }, (_, i) => {
          const v = i * tickStep;
          const y = PAD.top + chartH - (v / max) * chartH;
          return (
            <g key={i}>
              <line x1={PAD.left} y1={y} x2={W - PAD.right} y2={y} stroke="#e2e8f0" strokeWidth={1} />
              <text x={PAD.left - 6} y={y + 4} fontSize={10} textAnchor="end" fill="#94a3b8">{v}</text>
            </g>
          );
        })}
        {/* Bars */}
        {items.map((item, i) => {
          const x = PAD.left + (chartW / items.length) * i + (chartW / items.length - barW) / 2;
          const barH = (item.value / max) * chartH;
          const y = PAD.top + chartH - barH;
          const color = PALETTE[i % PALETTE.length];
          return (
            <g key={item.label}>
              <rect x={x} y={y} width={barW} height={barH} rx={4} fill={color} opacity={0.85} />
              <text x={x + barW / 2} y={y - 4} fontSize={10} textAnchor="middle" fill="#475569" fontWeight="600">
                {item.value}
              </text>
              <text
                x={x + barW / 2} y={H - PAD.bottom + 14}
                fontSize={9} textAnchor="middle" fill="#94a3b8"
                transform={`rotate(-30, ${x + barW / 2}, ${H - PAD.bottom + 14})`}
              >
                {item.label.length > 12 ? item.label.slice(0, 11) + "…" : item.label}
              </text>
            </g>
          );
        })}
        {/* Axes */}
        <line x1={PAD.left} y1={PAD.top} x2={PAD.left} y2={PAD.top + chartH} stroke="#cbd5e1" strokeWidth={1} />
        <line x1={PAD.left} y1={PAD.top + chartH} x2={W - PAD.right} y2={PAD.top + chartH} stroke="#cbd5e1" strokeWidth={1} />
      </svg>
    </div>
  );
}

// ─── Pie Chart (SVG) ─────────────────────────────────────────────────────────
function PieChart({ title, items }: { title: string; items: { label: string; value: number }[] }) {
  const total = items.reduce((s, i) => s + i.value, 0) || 1;
  const R = 80, CX = 110, CY = 100;
  let angle = -Math.PI / 2;

  const slices = items.map((item, idx) => {
    const frac = item.value / total;
    const startAngle = angle;
    angle += frac * 2 * Math.PI;
    const endAngle = angle;
    const large = frac > 0.5 ? 1 : 0;
    const x1 = CX + R * Math.cos(startAngle);
    const y1 = CY + R * Math.sin(startAngle);
    const x2 = CX + R * Math.cos(endAngle);
    const y2 = CY + R * Math.sin(endAngle);
    const d = `M ${CX} ${CY} L ${x1} ${y1} A ${R} ${R} 0 ${large} 1 ${x2} ${y2} Z`;
    return { d, color: PALETTE[idx % PALETTE.length], label: item.label, value: item.value, pct: Math.round(frac * 100) };
  });

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5">
      <h3 className="text-sm font-semibold text-slate-700 mb-4">{title}</h3>
      <div className="flex items-center gap-6 flex-wrap">
        <svg viewBox="0 0 220 200" className="w-48 shrink-0">
          {slices.map((s, i) => (
            <path key={i} d={s.d} fill={s.color} stroke="white" strokeWidth={2} opacity={0.9} />
          ))}
        </svg>
        <div className="space-y-2">
          {slices.map((s, i) => (
            <div key={i} className="flex items-center gap-2 text-xs">
              <span className="w-3 h-3 rounded-full shrink-0" style={{ background: s.color }} />
              <span className="text-slate-600">{s.label}</span>
              <span className="font-semibold text-slate-800">{s.value}</span>
              <span className="text-slate-400">({s.pct}%)</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Line Chart (SVG) ────────────────────────────────────────────────────────
function LineChart({ title, items }: { title: string; items: { label: string; value: number }[] }) {
  const max = Math.max(...items.map(i => i.value), 1);
  const W = 560, H = 220, PAD = { top: 20, right: 20, bottom: 50, left: 50 };
  const chartW = W - PAD.left - PAD.right;
  const chartH = H - PAD.top - PAD.bottom;
  const yTicks = 4;

  const pts = items.map((item, i) => ({
    x: PAD.left + (i / Math.max(items.length - 1, 1)) * chartW,
    y: PAD.top + chartH - (item.value / max) * chartH,
    label: item.label,
    value: item.value,
  }));

  const pathD = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
  const areaD = pts.length > 0
    ? `${pathD} L ${pts[pts.length - 1].x} ${PAD.top + chartH} L ${pts[0].x} ${PAD.top + chartH} Z`
    : "";

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5">
      <h3 className="text-sm font-semibold text-slate-700 mb-4">{title}</h3>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ maxHeight: 240 }}>
        <defs>
          <linearGradient id="lineGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.15" />
            <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
          </linearGradient>
        </defs>
        {/* Y grid */}
        {Array.from({ length: yTicks + 1 }, (_, i) => {
          const v = Math.round((i / yTicks) * max);
          const y = PAD.top + chartH - (v / max) * chartH;
          return (
            <g key={i}>
              <line x1={PAD.left} y1={y} x2={W - PAD.right} y2={y} stroke="#e2e8f0" strokeWidth={1} />
              <text x={PAD.left - 6} y={y + 4} fontSize={10} textAnchor="end" fill="#94a3b8">{v}</text>
            </g>
          );
        })}
        {/* Area fill */}
        {areaD && <path d={areaD} fill="url(#lineGrad)" />}
        {/* Line */}
        {pathD && <path d={pathD} fill="none" stroke="#3b82f6" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />}
        {/* Dots + labels */}
        {pts.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r={4} fill="#3b82f6" stroke="white" strokeWidth={2} />
            <text x={p.x} y={H - PAD.bottom + 14} fontSize={9} textAnchor="middle" fill="#94a3b8"
              transform={`rotate(-30, ${p.x}, ${H - PAD.bottom + 14})`}>
              {p.label.length > 10 ? p.label.slice(0, 9) + "…" : p.label}
            </text>
          </g>
        ))}
        {/* Axes */}
        <line x1={PAD.left} y1={PAD.top} x2={PAD.left} y2={PAD.top + chartH} stroke="#cbd5e1" strokeWidth={1} />
        <line x1={PAD.left} y1={PAD.top + chartH} x2={W - PAD.right} y2={PAD.top + chartH} stroke="#cbd5e1" strokeWidth={1} />
      </svg>
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────
export function ReportCharts({ reportType, data }: Props) {
  if (data.length === 0) return null;

  if (reportType === "employee") {
    const byDept   = countBy(data, "department");
    const byStatus = countBy(data, "status");
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <BarChart title="Employees by Department" items={byDept} />
        <PieChart title="Employees by Status"     items={byStatus} />
      </div>
    );
  }

  if (reportType === "attendance") {
    const byStatus = countBy(data, "status");
    const byDept   = countBy(data, "department");
    const byMethod = countBy(data, "method");
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <BarChart title="Attendance by Status"     items={byStatus} />
          <BarChart title="Attendance by Department" items={byDept} />
        </div>
        <PieChart title="Attendance Method Breakdown (Biometric vs Manual vs Simulated)" items={byMethod} />
      </div>
    );
  }

  if (reportType === "service-requests") {
    const byStatus  = countBy(data, "status");
    const byService = countBy(data, "service_type");
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <PieChart title="Requests by Status"       items={byStatus} />
        <BarChart title="Requests by Service Type" items={byService} />
      </div>
    );
  }

  if (reportType === "financial") {
    // Revenue by status (pie)
    const byStatus = countBy(data, "status");
    // Revenue over time (line) — sum amount by invoice_date month
    const monthly: Record<string, number> = {};
    data.forEach(r => {
      const month = String(r.invoice_date ?? "").slice(0, 7);
      if (month) monthly[month] = (monthly[month] ?? 0) + Number(r.amount ?? 0);
    });
    const lineItems = Object.entries(monthly)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([label, value]) => ({ label, value }));
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <LineChart title="Revenue Over Time (AED)" items={lineItems} />
        <PieChart  title="Invoices by Status"      items={byStatus} />
      </div>
    );
  }

  return null;
}
