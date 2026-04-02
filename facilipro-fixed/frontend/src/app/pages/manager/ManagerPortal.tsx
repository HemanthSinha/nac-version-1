/**
 * FaciliPro – Manager Portal
 * Routes: /manager, /manager/attendance, /manager/salary, /manager/requests, /manager/employees
 */
import { useState, useEffect, useCallback, useMemo } from "react";
import {
  LayoutDashboard, Users, CalendarCheck2, DollarSign, ClipboardList,
  Building2, LogOut, Menu, X, CheckCircle2, Clock, AlertCircle,
  ChevronRight, Search, RefreshCw, Shield, XCircle, MapPin
} from "lucide-react";
import { useAuth } from "../../../context/AuthContext";
import { useNavigate } from "react-router";

const BASE = (import.meta as any).env?.VITE_API_URL || "http://localhost:5000/api";
const getToken = () => localStorage.getItem("facilipro_token");

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(options.headers || {}) },
  });
  if (res.status === 401) { window.location.href = "/login"; throw new Error("Session expired"); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data as T;
}

// ── Types ────────────────────────────────────────────────────────────────────
interface Overview { clients: Client[]; employees: Employee[]; pendingAttendance: number; pendingSalaries: number; recentRequests: Request[]; }
interface Client { id: string; name: string; building_type: string; status: string; total_units: number; is_primary: boolean; }
interface Employee { id: string; name: string; department: string; role: string; status: string; employee_type: string; designated_client_id: string | null; client_name: string | null; manager_user_id: number; }
interface AttRecord { id: number; employee_id: string; employee_name: string; department: string; date: string; check_in: string | null; check_out: string | null; status: string; total_duration_minutes: number; is_validated: boolean; validated_by_name: string | null; employee_type: string; }
interface SalaryRecord { id: number; employee_id: string; employee_name: string; department: string; month: string; basic: number; allowances: number; overtime: number; deductions: number; net: number; status: string; manager_approved: boolean; approved_by_name: string | null; }
interface Request { id: string; client_id: string; client_name: string; service_type: string; status: string; priority: string; requested_date: string; submitted_by_client: boolean; }

// ── Helpers ──────────────────────────────────────────────────────────────────
const Rs = (n: number) => `₹${Number(n).toLocaleString("en-IN")}`;
const fmtTime = (t: string | null) => { if (!t) return "—"; const [h, m] = t.split(":"); const hr = parseInt(h); return `${hr % 12 || 12}:${m} ${hr >= 12 ? "PM" : "AM"}`; };
const fmtDur = (m: number) => { if (!m) return "—"; const h = Math.floor(m / 60); const min = m % 60; return h === 0 ? `${min}m` : `${h}h${min > 0 ? ` ${min}m` : ""}`; };
const statusBadge = (s: string) => {
  const map: Record<string, string> = { Present: "bg-emerald-100 text-emerald-700", Late: "bg-orange-100 text-orange-700", Absent: "bg-red-100 text-red-700", "On Leave": "bg-yellow-100 text-yellow-700", Pending: "bg-yellow-100 text-yellow-700", Assigned: "bg-blue-100 text-blue-700", "In Progress": "bg-indigo-100 text-indigo-700", Completed: "bg-emerald-100 text-emerald-700", Active: "bg-emerald-100 text-emerald-700", Inactive: "bg-slate-100 text-slate-500" };
  return map[s] || "bg-slate-100 text-slate-600";
};
function Spinner() { return <div className="flex justify-center py-16"><div className="w-6 h-6 rounded-full border-2 border-cyan-500 border-t-transparent animate-spin" /></div>; }
function ErrorBox({ msg, onRetry }: { msg: string; onRetry?: () => void }) {
  return <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-sm flex items-center gap-3">{msg} {onRetry && <button onClick={onRetry} className="ml-auto underline text-xs">Retry</button>}</div>;
}

// ── Sidebar nav ──────────────────────────────────────────────────────────────
const NAV = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "employees", label: "My Team", icon: Users },
  { id: "attendance", label: "Attendance", icon: CalendarCheck2 },
  { id: "salary", label: "Payroll", icon: DollarSign },
  { id: "requests", label: "Service Requests", icon: ClipboardList },
];

// ════════════════════════════════════════════════════════════════════════════
//  OVERVIEW
// ════════════════════════════════════════════════════════════════════════════
function Overview({ user }: { user: { name: string } }) {
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setLoading(true); setError(null); setData(await apiFetch("/manager/overview")); }
    catch (e) { setError(e instanceof Error ? e.message : "Failed"); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  if (loading) return <Spinner />;
  if (error) return <ErrorBox msg={error} onRetry={load} />;
  if (!data) return null;

  const stats = [
    { label: "Sites Managed", value: data.clients.length, icon: Building2, color: "bg-cyan-50 text-cyan-700" },
    { label: "Team Members", value: data.employees.length, icon: Users, color: "bg-blue-50 text-blue-700" },
    { label: "Pending Attendance", value: data.pendingAttendance, icon: AlertCircle, color: "bg-orange-50 text-orange-700" },
    { label: "Pending Salaries", value: data.pendingSalaries, icon: DollarSign, color: "bg-purple-50 text-purple-700" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Good morning, {user.name.split(" ")[0]} 👋</h1>
        <p className="text-slate-500 text-sm mt-0.5">Here's what's happening across your sites today</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map(s => (
          <div key={s.label} className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm">
            <div className={`w-9 h-9 rounded-lg flex items-center justify-center mb-3 ${s.color}`}><s.icon className="w-4 h-4" /></div>
            <p className="text-2xl font-bold text-slate-900">{s.value}</p>
            <p className="text-xs text-slate-500 mt-0.5">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Sites */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100"><h3 className="text-sm font-semibold text-slate-800">Assigned Sites</h3></div>
        <div className="divide-y divide-slate-50">
          {data.clients.map(c => (
            <div key={c.id} className="px-5 py-3.5 flex items-center gap-4">
              <div className="w-9 h-9 rounded-lg bg-navy-100 bg-cyan-50 flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4 text-cyan-700" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-slate-800 truncate">{c.name}</p>
                <p className="text-xs text-slate-400">{c.building_type} · {c.total_units} units</p>
              </div>
              {c.is_primary && <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-cyan-100 text-cyan-700">Primary</span>}
              <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${statusBadge(c.status)}`}>{c.status}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Recent requests */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100"><h3 className="text-sm font-semibold text-slate-800">Recent Service Requests</h3></div>
        <div className="divide-y divide-slate-50">
          {data.recentRequests.slice(0, 5).map(r => (
            <div key={r.id} className="px-5 py-3.5 flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-slate-800">{r.service_type}</p>
                <p className="text-xs text-slate-400">{r.id} · {r.client_name || r.client_id}</p>
              </div>
              <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${r.priority === "High" ? "bg-red-100 text-red-700" : r.priority === "Medium" ? "bg-yellow-100 text-yellow-700" : "bg-slate-100 text-slate-600"}`}>{r.priority}</span>
              <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${statusBadge(r.status)}`}>{r.status}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
//  MY TEAM
// ════════════════════════════════════════════════════════════════════════════
function MyTeam() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    try { setLoading(true); setData(await apiFetch<Employee[]>("/manager/employees")); }
    catch (e) { setError(e instanceof Error ? e.message : "Failed"); } finally { setLoading(false); }
  }, []);

  function setData(data: Employee[]) { setEmployees(data); setError(null); }
  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => employees.filter(e => e.name.toLowerCase().includes(search.toLowerCase())), [employees, search]);

  if (loading) return <Spinner />;
  if (error) return <ErrorBox msg={error} onRetry={load} />;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div><h1 className="text-xl font-bold text-slate-900">My Team</h1><p className="text-slate-500 text-sm">{employees.length} employees under your management</p></div>
        <button onClick={load} className="flex items-center gap-2 text-xs text-slate-500 hover:text-cyan-600 px-3 py-1.5 border border-slate-200 rounded-lg"><RefreshCw className="w-3.5 h-3.5" /> Refresh</button>
      </div>
      <div className="relative"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search employee…" className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400" /></div>
      <div className="grid sm:grid-cols-2 gap-4">
        {filtered.map(emp => (
          <div key={emp.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-cyan-100 flex items-center justify-center text-cyan-700 font-bold text-sm shrink-0">
                {emp.name.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-slate-800 truncate">{emp.name}</p>
                <p className="text-xs text-slate-500">{emp.department} · {emp.role}</p>
                <div className="flex gap-2 mt-2 flex-wrap">
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${statusBadge(emp.status)}`}>{emp.status}</span>
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${emp.employee_type === "designated" ? "bg-purple-100 text-purple-700" : "bg-slate-100 text-slate-600"}`}>{emp.employee_type}</span>
                </div>
                {emp.client_name && <p className="text-[10px] text-slate-400 mt-1.5 flex items-center gap-1"><MapPin className="w-3 h-3" />{emp.client_name}</p>}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
//  ATTENDANCE
// ════════════════════════════════════════════════════════════════════════════
function AttendanceView() {
  const [records, setRecords] = useState<AttRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [validating, setValidating] = useState<number | null>(null);

  const load = useCallback(async () => {
    try { setLoading(true); setError(null); setRecords(await apiFetch<AttRecord[]>(`/manager/attendance?date=${date}`)); }
    catch (e) { setError(e instanceof Error ? e.message : "Failed"); } finally { setLoading(false); }
  }, [date]);
  useEffect(() => { load(); }, [load]);

  async function validate(id: number) {
    setValidating(id);
    try { await apiFetch(`/manager/attendance/${id}/validate`, { method: "POST" }); await load(); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); } finally { setValidating(null); }
  }

  if (loading) return <Spinner />;
  if (error) return <ErrorBox msg={error} onRetry={load} />;

  const unvalidated = records.filter(r => !r.is_validated).length;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div><h1 className="text-xl font-bold text-slate-900">Attendance Validation</h1><p className="text-slate-500 text-sm">{unvalidated} records awaiting your validation</p></div>
        <div className="flex gap-2">
          <input type="date" value={date} onChange={e => setDate(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400" />
          <button onClick={load} className="flex items-center gap-2 text-xs px-3 py-2 border border-slate-200 rounded-lg text-slate-500 hover:text-cyan-600"><RefreshCw className="w-3.5 h-3.5" /></button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50"><tr>{["Employee","Dept","Type","Check-In","Check-Out","Duration","Status","Action"].map(h => <th key={h} className="text-left px-4 py-3 text-slate-400 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
            <tbody>
              {records.length === 0
                ? <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-400">No attendance records for this date.</td></tr>
                : records.map(r => (
                  <tr key={r.id} className={`border-t border-slate-50 hover:bg-slate-50 transition-colors ${r.is_validated ? "opacity-60" : ""}`}>
                    <td className="px-4 py-3 font-medium text-slate-800 whitespace-nowrap">{r.employee_name}</td>
                    <td className="px-4 py-3 text-slate-500">{r.department}</td>
                    <td className="px-4 py-3"><span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${r.employee_type === "designated" ? "bg-purple-100 text-purple-700" : "bg-slate-100 text-slate-500"}`}>{r.employee_type}</span></td>
                    <td className="px-4 py-3 text-slate-600">{fmtTime(r.check_in)}</td>
                    <td className="px-4 py-3 text-slate-600">{fmtTime(r.check_out)}</td>
                    <td className="px-4 py-3 font-semibold text-slate-700">{fmtDur(r.total_duration_minutes)}</td>
                    <td className="px-4 py-3"><span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${statusBadge(r.status)}`}>{r.status}</span></td>
                    <td className="px-4 py-3">
                      {r.is_validated
                        ? <span className="text-[10px] text-emerald-600 font-semibold flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> Validated</span>
                        : <button onClick={() => validate(r.id)} disabled={validating === r.id} className="text-[10px] font-semibold px-2.5 py-1 rounded-lg bg-cyan-600 text-white hover:bg-cyan-700 disabled:opacity-50 transition-colors">
                            {validating === r.id ? "…" : "Validate"}
                          </button>
                      }
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
//  PAYROLL
// ════════════════════════════════════════════════════════════════════════════
function Payroll() {
  const [records, setRecords] = useState<SalaryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [approving, setApproving] = useState<number | null>(null);

  const load = useCallback(async () => {
    try { setLoading(true); setError(null); setRecords(await apiFetch<SalaryRecord[]>(`/manager/salary?month=${month}`)); }
    catch (e) { setError(e instanceof Error ? e.message : "Failed"); } finally { setLoading(false); }
  }, [month]);
  useEffect(() => { load(); }, [load]);

  async function approve(id: number) {
    setApproving(id);
    try { await apiFetch(`/manager/salary/${id}/approve`, { method: "POST", body: JSON.stringify({}) }); await load(); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); } finally { setApproving(null); }
  }

  if (loading) return <Spinner />;
  if (error) return <ErrorBox msg={error} onRetry={load} />;

  const pending = records.filter(r => !r.manager_approved).length;
  const totalNet = records.reduce((s, r) => s + parseFloat(String(r.net || 0)), 0);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div><h1 className="text-xl font-bold text-slate-900">Payroll Approval</h1><p className="text-slate-500 text-sm">{pending} pending approval · Total: {Rs(totalNet)}</p></div>
        <input type="month" value={month} onChange={e => setMonth(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400" />
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50"><tr>{["Employee","Dept","Month","Basic","Net","Status","Approved","Action"].map(h => <th key={h} className="text-left px-4 py-3 text-slate-400 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
            <tbody>
              {records.length === 0
                ? <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-400">No payroll records for {month}.</td></tr>
                : records.map(r => (
                  <tr key={r.id} className={`border-t border-slate-50 hover:bg-slate-50 ${r.manager_approved ? "opacity-70" : ""}`}>
                    <td className="px-4 py-3 font-medium text-slate-800 whitespace-nowrap">{r.employee_name}</td>
                    <td className="px-4 py-3 text-slate-500">{r.department}</td>
                    <td className="px-4 py-3 text-slate-500">{r.month}</td>
                    <td className="px-4 py-3 text-slate-600">{Rs(r.basic)}</td>
                    <td className="px-4 py-3 font-semibold text-slate-800">{Rs(r.net)}</td>
                    <td className="px-4 py-3"><span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${r.status === "Paid" ? "bg-emerald-100 text-emerald-700" : "bg-yellow-100 text-yellow-700"}`}>{r.status}</span></td>
                    <td className="px-4 py-3">
                      {r.manager_approved
                        ? <span className="text-[10px] text-emerald-600 font-semibold flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> {r.approved_by_name || "Yes"}</span>
                        : <span className="text-[10px] text-slate-400">Pending</span>}
                    </td>
                    <td className="px-4 py-3">
                      {!r.manager_approved && (
                        <button onClick={() => approve(r.id)} disabled={approving === r.id} className="text-[10px] font-semibold px-2.5 py-1 rounded-lg bg-cyan-600 text-white hover:bg-cyan-700 disabled:opacity-50">
                          {approving === r.id ? "…" : "Approve"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
//  SERVICE REQUESTS
// ════════════════════════════════════════════════════════════════════════════
function ServiceRequests() {
  const [requests, setRequests] = useState<Request[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setLoading(true); setError(null); setRequests(await apiFetch<Request[]>("/manager/service-requests")); }
    catch (e) { setError(e instanceof Error ? e.message : "Failed"); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  if (loading) return <Spinner />;
  if (error) return <ErrorBox msg={error} onRetry={load} />;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div><h1 className="text-xl font-bold text-slate-900">Service Requests</h1><p className="text-slate-500 text-sm">Across all your assigned sites</p></div>
        <button onClick={load} className="flex items-center gap-2 text-xs px-3 py-2 border border-slate-200 rounded-lg text-slate-500 hover:text-cyan-600"><RefreshCw className="w-3.5 h-3.5" /> Refresh</button>
      </div>
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50"><tr>{["ID","Client","Service Type","Priority","Status","Date","Source"].map(h => <th key={h} className="text-left px-4 py-3 text-slate-400 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
            <tbody>
              {requests.length === 0
                ? <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-400">No service requests found.</td></tr>
                : requests.map(r => (
                  <tr key={r.id} className="border-t border-slate-50 hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-slate-600 whitespace-nowrap">{r.id}</td>
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">{r.client_name || r.client_id}</td>
                    <td className="px-4 py-3 text-slate-600">{r.service_type}</td>
                    <td className="px-4 py-3"><span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${r.priority === "High" ? "bg-red-100 text-red-700" : r.priority === "Medium" ? "bg-yellow-100 text-yellow-700" : "bg-slate-100 text-slate-500"}`}>{r.priority}</span></td>
                    <td className="px-4 py-3"><span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${statusBadge(r.status)}`}>{r.status}</span></td>
                    <td className="px-4 py-3 text-slate-400">{new Date(r.requested_date).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}</td>
                    <td className="px-4 py-3">
                      {r.submitted_by_client && <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-purple-100 text-purple-700">Client</span>}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
//  ROOT PORTAL
// ════════════════════════════════════════════════════════════════════════════
export function ManagerPortal() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [page, setPage] = useState<string>("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (!user || user.role !== "manager") navigate("/login", { replace: true });
  }, [user]);

  function doLogout() { logout(); navigate("/login", { replace: true }); }

  const PageContent = () => {
    if (page === "overview") return <Overview user={user!} />;
    if (page === "employees") return <MyTeam />;
    if (page === "attendance") return <AttendanceView />;
    if (page === "salary") return <Payroll />;
    if (page === "requests") return <ServiceRequests />;
    return null;
  };

  return (
    <div className="min-h-screen flex bg-slate-100" style={{ fontFamily: "'DM Sans', 'Segoe UI', sans-serif" }}>
      {/* Sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-40 w-60 bg-[#0a1628] text-white flex flex-col transition-transform duration-300 ${sidebarOpen ? "translate-x-0" : "-translate-x-full"} lg:relative lg:translate-x-0 lg:shrink-0`}>
        <div className="flex items-center gap-2.5 px-5 py-5 border-b border-white/10">
          <div className="w-8 h-8 rounded-lg bg-cyan-500 flex items-center justify-center shrink-0">
            <Shield className="w-4 h-4 text-white" />
          </div>
          <div><p className="font-bold text-sm text-white">FaciliPro</p><p className="text-[10px] text-cyan-400 uppercase tracking-widest">Manager</p></div>
        </div>
        <nav className="flex-1 px-3 py-4 space-y-1">
          {NAV.map(item => (
            <button key={item.id} onClick={() => { setPage(item.id); setSidebarOpen(false); }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${page === item.id ? "bg-cyan-600/20 text-cyan-300 border border-cyan-500/30" : "text-slate-400 hover:text-white hover:bg-white/5"}`}>
              <item.icon className="w-4 h-4" />
              {item.label}
            </button>
          ))}
        </nav>
        <div className="px-3 py-4 border-t border-white/10">
          <div className="flex items-center gap-2.5 px-3 mb-3">
            <div className="w-8 h-8 rounded-full bg-cyan-700 flex items-center justify-center text-xs font-bold text-white">
              {user?.initials}
            </div>
            <div className="min-w-0"><p className="text-sm font-medium text-white truncate">{user?.name}</p><p className="text-[10px] text-slate-400 truncate">{user?.email}</p></div>
          </div>
          <button onClick={doLogout} className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-sm text-slate-400 hover:text-white hover:bg-white/5 transition-all">
            <LogOut className="w-4 h-4" /> Sign out
          </button>
        </div>
      </aside>

      {/* Overlay */}
      {sidebarOpen && <div className="fixed inset-0 bg-black/50 z-30 lg:hidden" onClick={() => setSidebarOpen(false)} />}

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-5 py-3 flex items-center gap-3 sticky top-0 z-20">
          <button className="lg:hidden p-2 rounded-lg hover:bg-slate-100" onClick={() => setSidebarOpen(!sidebarOpen)}>
            {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <div className="flex-1">
            <p className="text-sm font-semibold text-slate-800">{NAV.find(n => n.id === page)?.label ?? "Manager Portal"}</p>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <div className="w-2 h-2 rounded-full bg-cyan-500 animate-pulse" />
            Site Manager
          </div>
        </header>
        <main className="flex-1 p-5 overflow-auto"><PageContent /></main>
      </div>
    </div>
  );
}
