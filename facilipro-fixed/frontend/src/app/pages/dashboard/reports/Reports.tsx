import { useState, useCallback } from "react";
import { Download, FileText, Users, ClipboardList, DollarSign, TrendingUp } from "lucide-react";
import { ReportFiltersPanel, type ReportFilters, type ReportType } from "./ReportFilters";
import { ReportTable, type ReportRow } from "./ReportTable";
import { ReportCharts } from "./ReportCharts";

// ─── API helpers ──────────────────────────────────────────────────────────────
// Structured so real API calls can replace mock functions trivially.
// Each fetcher accepts { startDate, endDate } and returns ReportRow[].

const BASE_URL = (import.meta as any).env?.VITE_API_URL || "http://localhost:5000/api";
const getToken  = () => localStorage.getItem("facilipro_token");

async function apiFetch(path: string): Promise<any[]> {
  try {
    const res = await fetch(`${BASE_URL}${path}`, {
      headers: { Authorization: `Bearer ${getToken()}` },
    });
    if (!res.ok) throw new Error("API error");
    const json = await res.json();
    return json.data ?? json ?? [];
  } catch {
    return [];
  }
}

// ─── Mock data (fallback when API is unavailable) ────────────────────────────
const MOCK: Record<ReportType, ReportRow[]> = {
  employee: [
    { name: "Ali Hassan",       department: "Electrical",    role: "Senior Technician",  joined_date: "2021-01-12", status: "Active" },
    { name: "Raj Patel",        department: "Plumbing",      role: "Lead Plumber",        joined_date: "2020-03-03", status: "Active" },
    { name: "Maria Santos",     department: "Housekeeping",  role: "Supervisor",          joined_date: "2019-07-15", status: "Active" },
    { name: "Khalid Mohammed",  department: "STP/WTP",       role: "Plant Operator",      joined_date: "2021-11-22", status: "Active" },
    { name: "James Kimani",     department: "Pool",          role: "Pool Technician",     joined_date: "2022-02-08", status: "Active" },
    { name: "Nour Al-Zahra",    department: "Administration",role: "HR Officer",          joined_date: "2020-09-01", status: "Active" },
    { name: "Priya Sharma",     department: "Electrical",    role: "Electrician",         joined_date: "2022-05-20", status: "On Leave" },
    { name: "Yusuf Osman",      department: "Plumbing",      role: "Plumber",             joined_date: "2021-08-11", status: "Active" },
    { name: "Chen Wei",         department: "STP/WTP",       role: "Lab Analyst",         joined_date: "2023-01-09", status: "Active" },
    { name: "Fatima Al-Sayed",  department: "Administration",role: "Accountant",          joined_date: "2020-06-15", status: "Inactive" },
    { name: "Daniel Okafor",    department: "Electrical",    role: "Technician",          joined_date: "2022-11-01", status: "Active" },
    { name: "Lena Petrova",     department: "Housekeeping",  role: "Cleaner",             joined_date: "2021-03-22", status: "Active" },
  ],
  attendance: [
    { employee_name: "Ali Hassan",     department: "Electrical",    date: "2026-03-16", check_in: "07:52", check_out: "17:10", status: "Present",  method: "biometric" },
    { employee_name: "Raj Patel",      department: "Plumbing",      date: "2026-03-16", check_in: "08:03", check_out: "17:00", status: "Present",  method: "biometric" },
    { employee_name: "Maria Santos",   department: "Housekeeping",  date: "2026-03-16", check_in: "07:45", check_out: "16:45", status: "Present",  method: "manual" },
    { employee_name: "Khalid Mohammed",department: "STP/WTP",       date: "2026-03-16", check_in: "—",     check_out: "—",     status: "Absent",   method: "manual" },
    { employee_name: "James Kimani",   department: "Pool",          date: "2026-03-16", check_in: "08:15", check_out: "—",     status: "Present",  method: "mock" },
    { employee_name: "Nour Al-Zahra",  department: "Administration",date: "2026-03-16", check_in: "—",     check_out: "—",     status: "On Leave", method: "manual" },
    { employee_name: "Priya Sharma",   department: "Electrical",    date: "2026-03-16", check_in: "08:32", check_out: "17:00", status: "Late",     method: "biometric" },
    { employee_name: "Yusuf Osman",    department: "Plumbing",      date: "2026-03-16", check_in: "07:58", check_out: "17:05", status: "Present",  method: "mock" },
    { employee_name: "Chen Wei",       department: "STP/WTP",       date: "2026-03-15", check_in: "—",     check_out: "—",     status: "Absent",   method: "manual" },
    { employee_name: "Fatima Al-Sayed",department: "Administration",date: "2026-03-15", check_in: "—",     check_out: "—",     status: "On Leave", method: "manual" },
    { employee_name: "Daniel Okafor",  department: "Electrical",    date: "2026-03-15", check_in: "07:50", check_out: "17:00", status: "Present",  method: "biometric" },
    { employee_name: "Lena Petrova",   department: "Housekeeping",  date: "2026-03-15", check_in: "08:10", check_out: "16:55", status: "Present",  method: "mock" },
  ],
  "service-requests": [
    { client_name: "Marina Heights FM",  service_type: "Electrical",        priority: "High",   status: "In Progress", requested_date: "2026-03-16" },
    { client_name: "Jumeirah Living",     service_type: "Plumbing",          priority: "Medium", status: "Completed",   requested_date: "2026-03-16" },
    { client_name: "Al Barsha Towers",   service_type: "Housekeeping",       priority: "Low",    status: "Pending",     requested_date: "2026-03-15" },
    { client_name: "Palm Residences",    service_type: "Pool Maintenance",   priority: "Medium", status: "Completed",   requested_date: "2026-03-15" },
    { client_name: "Business Bay Plaza", service_type: "STP Maintenance",    priority: "High",   status: "In Progress", requested_date: "2026-03-14" },
    { client_name: "Downtown Views",     service_type: "Electrical",         priority: "High",   status: "Assigned",    requested_date: "2026-03-14" },
    { client_name: "Marina Heights FM",  service_type: "Chemical Management",priority: "Low",    status: "Completed",   requested_date: "2026-03-13" },
    { client_name: "DIFC Offices",       service_type: "Plumbing",           priority: "Medium", status: "Assigned",    requested_date: "2026-03-13" },
    { client_name: "Green Valley Villas",service_type: "Housekeeping",       priority: "Low",    status: "Pending",     requested_date: "2026-03-12" },
    { client_name: "Nakheel Properties", service_type: "STP Maintenance",    priority: "High",   status: "Completed",   requested_date: "2026-03-12" },
  ],
  financial: [
    { id: "INV-5024", client_name: "Marina Heights FM",   service_description: "Full Facility Management – March", amount: 18500, status: "Paid",    invoice_date: "2026-03-01", due_date: "2026-03-15" },
    { id: "INV-5023", client_name: "Jumeirah Living",      service_description: "Electrical & Plumbing – March",   amount: 9200,  status: "Paid",    invoice_date: "2026-03-01", due_date: "2026-03-15" },
    { id: "INV-5022", client_name: "Al Barsha Towers",    service_description: "Housekeeping & Pool – February",  amount: 12400, status: "Overdue", invoice_date: "2026-02-01", due_date: "2026-02-15" },
    { id: "INV-5021", client_name: "Palm Residences",      service_description: "Full Facility Management – March",amount: 22000, status: "Pending", invoice_date: "2026-03-01", due_date: "2026-03-15" },
    { id: "INV-5020", client_name: "Business Bay Plaza",  service_description: "STP/WTP Maintenance – March",     amount: 6800,  status: "Paid",    invoice_date: "2026-03-01", due_date: "2026-03-15" },
    { id: "INV-5019", client_name: "Downtown Views",      service_description: "Electrical – February",           amount: 4500,  status: "Overdue", invoice_date: "2026-02-01", due_date: "2026-02-15" },
    { id: "INV-5018", client_name: "DIFC Offices",        service_description: "Plumbing & STP/WTP – March",      amount: 11000, status: "Pending", invoice_date: "2026-03-01", due_date: "2026-03-20" },
    { id: "INV-5017", client_name: "Green Valley Villas", service_description: "Full Facility Management – March",amount: 16500, status: "Paid",    invoice_date: "2026-03-01", due_date: "2026-03-15" },
    { id: "INV-5016", client_name: "Nakheel Properties",  service_description: "STP/WTP Maintenance – February",  amount: 7200,  status: "Paid",    invoice_date: "2026-02-01", due_date: "2026-02-15" },
    { id: "INV-5015", client_name: "Aldar Community",     service_description: "Pool & Housekeeping – March",     amount: 8900,  status: "Pending", invoice_date: "2026-03-01", due_date: "2026-03-20" },
  ],
};

// ─── Fetch real data or fall back to mock ─────────────────────────────────────
async function fetchReport(type: ReportType, startDate: string, endDate: string): Promise<ReportRow[]> {
  const params = new URLSearchParams({ start_date: startDate, end_date: endDate, limit: "500" });

  const endpointMap: Record<ReportType, string> = {
    employee:          `/employees?${params}`,
    attendance:        `/attendance?${params}`,
    "service-requests":`/service-requests?${params}`,
    financial:         `/invoices?${params}`,
  };

  const raw = await apiFetch(endpointMap[type]);
  if (raw.length > 0) return raw as ReportRow[];
  return MOCK[type]; // fallback to mock
}

// ─── CSV export ───────────────────────────────────────────────────────────────
function exportCSV(data: ReportRow[], reportType: ReportType) {
  if (data.length === 0) return;
  const keys = Object.keys(data[0]);
  const header = keys.map(k => `"${k}"`).join(",");
  const rows = data.map(r => keys.map(k => `"${String(r[k] ?? "").replace(/"/g, '""')}"`).join(","));
  const csv = [header, ...rows].join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
  const a = document.createElement("a");
  a.href = url; a.download = `${reportType}_report_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click(); URL.revokeObjectURL(url);
}

// ─── PDF export (print-based, no external lib) ───────────────────────────────
function exportPDF(data: ReportRow[], reportType: ReportType) {
  if (data.length === 0) return;
  const keys = Object.keys(data[0]);
  const title = reportType.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase()) + " Report";
  const date  = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

  const header = keys.map(k => `<th>${k.replace(/_/g, " ")}</th>`).join("");
  const rows   = data.map(r =>
    `<tr>${keys.map(k => `<td>${r[k] ?? "—"}</td>`).join("")}</tr>`
  ).join("");

  const html = `<!DOCTYPE html><html><head><title>${title}</title>
  <style>
    body { font-family: Arial, sans-serif; font-size: 11px; color: #1e293b; padding: 24px; }
    h1   { font-size: 18px; margin-bottom: 4px; }
    p    { color: #64748b; margin: 0 0 16px; font-size: 11px; }
    table{ border-collapse: collapse; width: 100%; }
    th   { background: #1e40af; color: white; padding: 7px 10px; text-align: left; text-transform: capitalize; }
    td   { padding: 6px 10px; border-bottom: 1px solid #e2e8f0; }
    tr:nth-child(even) td { background: #f8fafc; }
    @media print { @page { margin: 1cm; } }
  </style></head><body>
  <h1>FaciliPro — ${title}</h1>
  <p>Generated on ${date}</p>
  <table><thead><tr>${header}</tr></thead><tbody>${rows}</tbody></table>
  </body></html>`;

  const win = window.open("", "_blank");
  if (!win) return;
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => { win.print(); win.close(); }, 500);
}

// ─── Summary card data ────────────────────────────────────────────────────────
interface SummaryCard {
  label: string; value: string | number; sub: string;
  icon: React.ElementType; color: string;
}

function buildSummary(type: ReportType, data: ReportRow[]): SummaryCard[] {
  if (type === "employee") {
    const active   = data.filter(r => r.status === "Active").length;
    const onLeave  = data.filter(r => r.status === "On Leave").length;
    const inactive = data.filter(r => r.status === "Inactive").length;
    const depts    = new Set(data.map(r => r.department)).size;
    return [
      { label: "Total Employees", value: data.length, sub: "in report",              icon: Users,        color: "bg-blue-50 text-blue-700" },
      { label: "Active",          value: active,       sub: "currently working",      icon: TrendingUp,   color: "bg-green-50 text-green-700" },
      { label: "On Leave",        value: onLeave,      sub: "employees on leave",     icon: FileText,     color: "bg-yellow-50 text-yellow-700" },
      { label: "Departments",     value: depts,        sub: `${inactive} inactive`,   icon: ClipboardList,color: "bg-purple-50 text-purple-700" },
    ];
  }
  if (type === "attendance") {
    const present = data.filter(r => r.status === "Present").length;
    const absent  = data.filter(r => r.status === "Absent").length;
    const late    = data.filter(r => r.status === "Late").length;
    const leave   = data.filter(r => r.status === "On Leave").length;
    return [
      { label: "Total Records",  value: data.length, sub: "attendance entries",  icon: ClipboardList, color: "bg-blue-50 text-blue-700" },
      { label: "Present",        value: present,     sub: "on time or late",     icon: TrendingUp,    color: "bg-green-50 text-green-700" },
      { label: "Absent",         value: absent,      sub: "no check-in",         icon: Users,         color: "bg-red-50 text-red-700" },
      { label: "Late / Leave",   value: late+leave,  sub: `${late} late, ${leave} on leave`, icon: FileText, color: "bg-yellow-50 text-yellow-700" },
    ];
  }
  if (type === "service-requests") {
    const open      = data.filter(r => !["Completed","Cancelled"].includes(r.status as string)).length;
    const completed = data.filter(r => r.status === "Completed").length;
    const high      = data.filter(r => r.priority === "High").length;
    const clients   = new Set(data.map(r => r.client_name)).size;
    return [
      { label: "Total Requests", value: data.length,  sub: "in date range",     icon: ClipboardList, color: "bg-blue-50 text-blue-700" },
      { label: "Open",           value: open,          sub: "pending / assigned",icon: TrendingUp,    color: "bg-yellow-50 text-yellow-700" },
      { label: "Completed",      value: completed,     sub: "resolved",          icon: FileText,      color: "bg-green-50 text-green-700" },
      { label: "High Priority",  value: high,          sub: `across ${clients} clients`, icon: Users, color: "bg-red-50 text-red-700" },
    ];
  }
  // financial
  const total   = data.reduce((s, r) => s + Number(r.amount ?? 0), 0);
  const paid    = data.filter(r => r.status === "Paid").reduce((s, r) => s + Number(r.amount ?? 0), 0);
  const pending = data.filter(r => r.status === "Pending").reduce((s, r) => s + Number(r.amount ?? 0), 0);
  const overdue = data.filter(r => r.status === "Overdue").reduce((s, r) => s + Number(r.amount ?? 0), 0);
  const fmt = (n: number) => `AED ${n.toLocaleString()}`;
  return [
    { label: "Total Revenue",  value: fmt(total),   sub: `${data.length} invoices`,       icon: DollarSign,  color: "bg-blue-50 text-blue-700" },
    { label: "Collected",      value: fmt(paid),    sub: "paid invoices",                  icon: TrendingUp,  color: "bg-green-50 text-green-700" },
    { label: "Pending",        value: fmt(pending), sub: "awaiting payment",               icon: ClipboardList,color:"bg-yellow-50 text-yellow-700" },
    { label: "Overdue",        value: fmt(overdue), sub: "past due date",                  icon: FileText,    color: "bg-red-50 text-red-700" },
  ];
}

// ─── Loading skeleton ─────────────────────────────────────────────────────────
function Skeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="bg-slate-100 rounded-xl h-24" />
        ))}
      </div>
      <div className="bg-slate-100 rounded-xl h-64" />
      <div className="bg-slate-100 rounded-xl h-80" />
    </div>
  );
}

// ─── Main Reports page ────────────────────────────────────────────────────────
export function Reports() {
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = today.slice(0, 8) + "01";

  const [filters, setFilters] = useState<ReportFilters>({
    reportType: "employee",
    startDate: monthStart,
    endDate: today,
    attendanceMethod: "all",
  });
  const [data, setData]       = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [generated, setGenerated] = useState(false);

  const summary = buildSummary(filters.reportType, data);

  const generate = useCallback(async () => {
    setLoading(true);
    try {
      let rows = await fetchReport(filters.reportType, filters.startDate, filters.endDate);
      // Apply attendance method filter client-side
      if (filters.reportType === "attendance" && filters.attendanceMethod !== "all") {
        rows = rows.filter(r => (r.method ?? "manual") === filters.attendanceMethod);
      }
      setData(rows);
      setGenerated(true);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Reports</h1>
          <p className="text-slate-500 text-sm">Generate, analyse, and export reports across all modules</p>
        </div>
        {generated && data.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => exportCSV(data, filters.reportType)}
              className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50 transition-colors"
            >
              <Download className="w-4 h-4" /> Export CSV
            </button>
            <button
              onClick={() => exportPDF(data, filters.reportType)}
              className="flex items-center gap-2 px-4 py-2 bg-blue-700 text-white rounded-lg text-sm font-medium hover:bg-blue-800 transition-colors"
            >
              <FileText className="w-4 h-4" /> Export PDF
            </button>
          </div>
        )}
      </div>

      {/* Filters */}
      <ReportFiltersPanel
        filters={filters}
        onChange={f => { setFilters(f); setGenerated(false); setData([]); }}
        onGenerate={generate}
        loading={loading}
      />

      {/* Loading */}
      {loading && <Skeleton />}

      {/* Empty state */}
      {!loading && !generated && (
        <div className="bg-white rounded-xl border border-slate-200 p-16 text-center">
          <FileText className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-500 text-sm font-medium">Select a report type and date range, then click Generate Report.</p>
        </div>
      )}

      {/* Results */}
      {!loading && generated && (
        <div className="space-y-6">
          {/* Summary cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {summary.map(card => (
              <div key={card.label} className="bg-white rounded-xl border border-slate-200 p-4">
                <div className={`w-9 h-9 rounded-lg flex items-center justify-center mb-3 ${card.color}`}>
                  <card.icon className="w-4 h-4" />
                </div>
                <p className="text-xl font-bold text-slate-900 truncate">{card.value}</p>
                <p className="text-slate-700 text-xs font-medium mt-0.5">{card.label}</p>
                <p className="text-slate-400 text-xs">{card.sub}</p>
              </div>
            ))}
          </div>

          {/* Charts */}
          <ReportCharts reportType={filters.reportType} data={data} />

          {/* Table */}
          <ReportTable reportType={filters.reportType} data={data} />
        </div>
      )}
    </div>
  );
}
