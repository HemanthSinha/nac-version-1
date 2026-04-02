import { useState, useEffect, useMemo } from "react";
import { Users, CheckCircle2, XCircle, CalendarClock, Search, ChevronDown, Download, Clock, Calendar } from "lucide-react";
import { attendanceApi } from "../../../services/api";
import { useSettings } from "../../../context/SettingsContext";

type AttendanceStatus = "Present" | "Absent" | "On Leave" | "Late";
interface AttendanceRecord {
  employee_id: string;
  employee_name: string;
  department: string;
  date: string;
  check_in: string;
  check_out: string;
  status: AttendanceStatus;
  total_duration_minutes?: number;
}
interface MonthlySummaryRow {
  employee_id: string; employee_name: string; department: string;
  days_present: number; days_late: number; days_absent: number;
  days_on_leave: number; total_marked: number; total_minutes: number;
}

const statusStyle: Record<AttendanceStatus, string> = {
  Present: "bg-green-100 text-green-700",
  Absent: "bg-red-100 text-red-700",
  "On Leave": "bg-yellow-100 text-yellow-700",
  Late: "bg-orange-100 text-orange-700",
};
const DEPTS_PLACEHOLDER = ["All"]; // replaced by settings at runtime

function todayISO() { return new Date().toISOString().split("T")[0]; }
function currentMonthISO() { return new Date().toISOString().slice(0, 7); }
function fmtLabel(iso: string) {
  if (!iso) return "";
  return new Date(iso + "T00:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}
function fmtTime(t: string | null | undefined) {
  if (!t) return "—";
  if (/^\d{2}:\d{2}/.test(t)) {
    const [h, m] = t.split(":");
    const hr = parseInt(h);
    return `${hr % 12 || 12}:${m} ${hr >= 12 ? "PM" : "AM"}`;
  }
  return t;
}
function fmtDuration(mins: number | null | undefined): string {
  if (!mins || mins <= 0) return "—";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}
function fmtMonthLabel(ym: string) {
  if (!ym) return "";
  return new Date(ym + "-01T00:00:00").toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}
function Spinner() {
  return <div className="flex items-center justify-center py-20"><div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" /></div>;
}

// ─── Daily View ───────────────────────────────────────────────────────────────
function DailyView() {
  const { settings } = useSettings();
  const DEPTS = ["All", ...settings.departments];
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [dept, setDept] = useState("All");
  const [date, setDate] = useState(todayISO());

  useEffect(() => { fetchData(); }, [date]);

  async function fetchData() {
    try {
      setLoading(true); setError(null);
      const res = await attendanceApi.list({ date, limit: "200" });
      setRecords((res.data as AttendanceRecord[]) || []);
    } catch (e) { setError(e instanceof Error ? e.message : "Failed to load"); }
    finally { setLoading(false); }
  }

  const filtered = useMemo(() =>
    records.filter(r =>
      r.employee_name?.toLowerCase().includes(search.toLowerCase()) &&
      (dept === "All" || r.department === dept)
    ), [records, search, dept]);

  const present = records.filter(r => r.status === "Present").length;
  const absent = records.filter(r => r.status === "Absent").length;
  const onLeave = records.filter(r => r.status === "On Leave").length;
  const late = records.filter(r => r.status === "Late").length;
  const total = records.length;

  function exportToCSV() {
    const rows = filtered.map(r =>
      [r.employee_name, r.department, r.date, fmtTime(r.check_in), fmtTime(r.check_out),
       fmtDuration(r.total_duration_minutes), r.status].map(v => `"${v}"`).join(",")
    );
    const csv = ['"Employee","Department","Date","Check-In","Check-Out","Duration","Status"', ...rows].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a"); a.href = url; a.download = `attendance_${date}.csv`; a.click();
    URL.revokeObjectURL(url);
  }

  if (loading) return <Spinner />;
  if (error) return <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-700 text-sm">{error}</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div />
        <div className="flex items-center gap-2">
          <input type="date" value={date}
            onChange={e => { setDate(e.target.value); setSearch(""); setDept("All"); }}
            className="px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500" />
          <button onClick={exportToCSV} disabled={filtered.length === 0}
            className="flex items-center gap-2 px-4 py-2 bg-blue-700 text-white rounded-lg text-sm font-medium hover:bg-blue-800 disabled:opacity-40">
            <Download className="w-4 h-4" /> Export CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Total Employees", v: total, icon: Users, c: "bg-blue-50 text-blue-700" },
          { label: "Present", v: present, icon: CheckCircle2, c: "bg-green-50 text-green-700" },
          { label: "Absent", v: absent, icon: XCircle, c: "bg-red-50 text-red-700" },
          { label: "On Leave / Late", v: onLeave + late, icon: CalendarClock, c: "bg-yellow-50 text-yellow-700" },
        ].map(s => (
          <div key={s.label} className="bg-white rounded-xl p-4 border border-slate-200">
            <div className={`w-9 h-9 rounded-lg flex items-center justify-center mb-3 ${s.c}`}><s.icon className="w-4 h-4" /></div>
            <p className="text-2xl font-bold text-slate-900">{s.v}</p>
            <p className="text-slate-400 text-xs mt-0.5">{s.label}</p>
          </div>
        ))}
      </div>

      {total > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-800">Attendance Overview</h3>
            <span className="text-xs text-slate-400">{fmtLabel(date)}</span>
          </div>
          <div className="flex h-4 rounded-full overflow-hidden gap-0.5">
            <div className="bg-green-500" style={{ width: `${(present / total) * 100}%` }} />
            <div className="bg-orange-400" style={{ width: `${(late / total) * 100}%` }} />
            <div className="bg-red-400" style={{ width: `${(absent / total) * 100}%` }} />
            <div className="bg-yellow-400" style={{ width: `${(onLeave / total) * 100}%` }} />
          </div>
          <div className="flex flex-wrap gap-5 mt-3">
            {[{ l: "Present", c: "bg-green-500", n: present }, { l: "Late", c: "bg-orange-400", n: late },
              { l: "Absent", c: "bg-red-400", n: absent }, { l: "On Leave", c: "bg-yellow-400", n: onLeave }].map(i => (
              <div key={i.l} className="flex items-center gap-1.5">
                <span className={`w-2.5 h-2.5 rounded-full ${i.c}`} />
                <span className="text-xs text-slate-500">{i.l}: <strong className="text-slate-700">{i.n}</strong></span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input type="text" placeholder="Search employee..." value={search} onChange={e => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div className="relative">
            <select value={dept} onChange={e => setDept(e.target.value)}
              className="pl-3 pr-8 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 appearance-none bg-white">
              {DEPTS.map(d => <option key={d}>{d}</option>)}
            </select>
            <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50">
              <tr>{["Employee Name", "Department", "Date", "Check-In", "Check-Out", "Duration", "Status"].map(h =>
                <th key={h} className="text-left px-5 py-3 text-slate-400 font-medium whitespace-nowrap">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {total === 0
                ? <tr><td colSpan={7} className="px-5 py-12 text-center text-slate-400 text-sm">No attendance records for {fmtLabel(date)}.</td></tr>
                : filtered.length === 0
                  ? <tr><td colSpan={7} className="px-5 py-10 text-center text-slate-400 text-sm">No records match your search.</td></tr>
                  : filtered.map((a, i) => (
                    <tr key={i} className="border-t border-slate-50 hover:bg-slate-50 transition-colors">
                      <td className="px-5 py-3 font-medium text-slate-800 whitespace-nowrap">{a.employee_name}</td>
                      <td className="px-5 py-3 text-slate-600">{a.department}</td>
                      <td className="px-5 py-3 text-slate-500">{fmtLabel(a.date).replace(/^\w+, /, "")}</td>
                      <td className="px-5 py-3 text-slate-600 font-medium">{fmtTime(a.check_in)}</td>
                      <td className="px-5 py-3 text-slate-600 font-medium">{fmtTime(a.check_out)}</td>
                      <td className="px-5 py-3 text-slate-700 font-semibold">{fmtDuration(a.total_duration_minutes)}</td>
                      <td className="px-5 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${statusStyle[a.status]}`}>{a.status}</span>
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
        <div className="px-5 py-3 border-t border-slate-100">
          <p className="text-xs text-slate-400">
            {total === 0 ? "No records for this date" : `Showing ${filtered.length} of ${total} records for ${fmtLabel(date)}`}
          </p>
        </div>
      </div>
    </div>
  );
}

// ─── Monthly Summary View ─────────────────────────────────────────────────────
function MonthlyView() {
  const { settings } = useSettings();
  const DEPTS = ["All", ...settings.departments];
  const [rows, setRows] = useState<MonthlySummaryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [month, setMonth] = useState(currentMonthISO());
  const [search, setSearch] = useState("");
  const [dept, setDept] = useState("All");

  useEffect(() => { fetchData(); }, [month]);

  async function fetchData() {
    try {
      setLoading(true); setError(null);
      // Call the new monthly-summary endpoint
      const BASE = (import.meta as any).env?.VITE_API_URL || "http://localhost:5000/api";
      const token = localStorage.getItem("facilipro_token");
      const params = new URLSearchParams({ month });
      const res = await fetch(`${BASE}/attendance/monthly-summary?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed to load monthly summary");
      const data = await res.json();
      setRows(data.data || []);
    } catch (e) { setError(e instanceof Error ? e.message : "Failed to load"); }
    finally { setLoading(false); }
  }

  const filtered = useMemo(() =>
    rows.filter(r =>
      r.employee_name?.toLowerCase().includes(search.toLowerCase()) &&
      (dept === "All" || r.department === dept)
    ), [rows, search, dept]);

  function exportCSV() {
    const csvRows = filtered.map(r =>
      [r.employee_name, r.department, r.days_present, r.days_late,
       r.days_absent, r.days_on_leave, fmtDuration(r.total_minutes)].map(v => `"${v}"`).join(",")
    );
    const csv = ['"Employee","Department","Present","Late","Absent","On Leave","Total Hours"', ...csvRows].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a"); a.href = url; a.download = `monthly_attendance_${month}.csv`; a.click();
    URL.revokeObjectURL(url);
  }

  // Aggregate totals
  const totals = filtered.reduce((acc, r) => ({
    present: acc.present + r.days_present,
    late: acc.late + r.days_late,
    absent: acc.absent + r.days_absent,
    leave: acc.leave + r.days_on_leave,
    minutes: acc.minutes + r.total_minutes,
  }), { present: 0, late: 0, absent: 0, leave: 0, minutes: 0 });

  if (loading) return <Spinner />;
  if (error) return <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-700 text-sm">{error}</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div />
        <div className="flex items-center gap-2">
          <input type="month" value={month} onChange={e => setMonth(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500" />
          <button onClick={exportCSV} disabled={filtered.length === 0}
            className="flex items-center gap-2 px-4 py-2 bg-blue-700 text-white rounded-lg text-sm font-medium hover:bg-blue-800 disabled:opacity-40">
            <Download className="w-4 h-4" /> Export CSV
          </button>
        </div>
      </div>

      {/* Monthly aggregate cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: "Total Present", v: totals.present, c: "bg-green-50 text-green-700", icon: CheckCircle2 },
          { label: "Total Late", v: totals.late, c: "bg-orange-50 text-orange-700", icon: Clock },
          { label: "Total Absent", v: totals.absent, c: "bg-red-50 text-red-700", icon: XCircle },
          { label: "Total On Leave", v: totals.leave, c: "bg-yellow-50 text-yellow-700", icon: CalendarClock },
          { label: "Total Hours", v: fmtDuration(totals.minutes), c: "bg-blue-50 text-blue-700", icon: Clock },
        ].map(s => (
          <div key={s.label} className="bg-white rounded-xl p-4 border border-slate-200">
            <div className={`w-9 h-9 rounded-lg flex items-center justify-center mb-3 ${s.c}`}><s.icon className="w-4 h-4" /></div>
            <p className="text-xl font-bold text-slate-900">{s.v}</p>
            <p className="text-slate-400 text-xs mt-0.5">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row gap-3 items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input type="text" placeholder="Search employee..." value={search} onChange={e => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div className="relative">
            <select value={dept} onChange={e => setDept(e.target.value)}
              className="pl-3 pr-8 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 appearance-none bg-white">
              {DEPTS.map(d => <option key={d}>{d}</option>)}
            </select>
            <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50">
              <tr>
                {["Employee Name", "Department", "Present", "Late", "Absent", "On Leave", "Total Hours"].map(h =>
                  <th key={h} className="text-left px-5 py-3 text-slate-400 font-medium whitespace-nowrap">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0
                ? <tr><td colSpan={7} className="px-5 py-12 text-center text-slate-400 text-sm">
                    No attendance data for {fmtMonthLabel(month)}.
                  </td></tr>
                : filtered.map((r, i) => (
                  <tr key={i} className="border-t border-slate-50 hover:bg-slate-50 transition-colors">
                    <td className="px-5 py-3 font-medium text-slate-800 whitespace-nowrap">{r.employee_name}</td>
                    <td className="px-5 py-3 text-slate-600">{r.department}</td>
                    <td className="px-5 py-3">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-green-100 text-green-700">
                        {r.days_present} days
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-orange-100 text-orange-700">
                        {r.days_late} days
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-100 text-red-700">
                        {r.days_absent} days
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-yellow-100 text-yellow-700">
                        {r.days_on_leave} days
                      </span>
                    </td>
                    <td className="px-5 py-3 font-semibold text-slate-700">{fmtDuration(r.total_minutes)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        <div className="px-5 py-3 border-t border-slate-100">
          <p className="text-xs text-slate-400">
            {filtered.length} employees · {fmtMonthLabel(month)}
          </p>
        </div>
      </div>
    </div>
  );
}

// ─── Main Attendance Component ────────────────────────────────────────────────
export function Attendance() {
  const [view, setView] = useState<"daily" | "monthly">("daily");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Attendance</h1>
          <p className="text-slate-500 text-sm">Track employee attendance records and monthly summaries</p>
        </div>
        {/* Toggle */}
        <div className="flex items-center bg-slate-100 rounded-xl p-1 gap-1">
          <button
            onClick={() => setView("daily")}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              view === "daily" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
            }`}
          >
            <CalendarClock className="w-4 h-4" /> Daily
          </button>
          <button
            onClick={() => setView("monthly")}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              view === "monthly" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
            }`}
          >
            <Calendar className="w-4 h-4" /> Monthly Summary
          </button>
        </div>
      </div>

      {view === "daily" ? <DailyView /> : <MonthlyView />}
    </div>
  );
}
