/**
 * FaciliPro – Employee Self-Service Portal
 * File: src/app/pages/employee/EmployeePortal.tsx
 *
 * Covers all employee-role pages:
 *  • My Profile      – /api/employee/me
 *  • My Attendance   – /api/employee/attendance + /api/employee/attendance/today
 *  • My Work Orders  – /api/employee/work-orders
 *  • My Payslips     – /api/employee/salary
 *  • Support Contacts– /api/employee/support-contacts
 */

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  User, CalendarCheck2, Wrench, Banknote, Headphones,
  Menu, ChevronDown, Download, Printer, RefreshCw,
  CheckCircle2, AlertCircle, Search,
  MapPin, Timer, TrendingUp,
} from "lucide-react";
import { useAuth } from "../../../context/AuthContext";

// ─── Types ───────────────────────────────────────────────────────────────────
interface MyProfile {
  id: string; name: string; email: string | null; phone: string | null;
  department: string; role: string; joined_date: string | null;
  status: "Active" | "Inactive" | "On Leave"; login_email: string;
}

interface AttSession {
  id: number;
  check_in: string;
  check_in_lat: number | null;
  check_in_lng: number | null;
  check_out: string | null;
  check_out_lat: number | null;
  check_out_lng: number | null;
}

interface TodayRecord {
  id: number; date: string; status: "Present" | "Absent" | "On Leave" | "Late";
  notes: string | null; total_minutes: number; sessions: AttSession[];
}

interface AttRecord {
  id: number; date: string; check_in: string | null; check_out: string | null;
  status: "Present" | "Absent" | "On Leave" | "Late"; notes: string | null;
  total_minutes: number;
}

interface AttSummary { total: number; present: number; late: number; absent: number; on_leave: number; }

interface MyWO {
  id: string; request_id: string | null; client_id: string; client_name: string;
  service_type: string; start_date: string | null; completion_date: string | null;
  status: "Pending" | "Assigned" | "In Progress" | "Completed";
  outcome: "Success" | "Failure" | null; progress: number; notes: string | null;
}

interface WOSummary { total: number; pending: number; assigned: number; in_progress: number; completed: number; success: number; }

interface MySalary {
  id: number; month: string; basic: number; allowances: number;
  overtime: number; deductions: number; net: number;
  pay_date: string | null; status: "Paid" | "Pending";
  // joined from /salary/:month
  employee_name?: string; department?: string; employee_role?: string;
}

interface SupportContact {
  id: number; name: string; role: string | null; department: string | null;
  phone: string; email: string | null; availability: string | null; is_active: boolean;
}

// ─── API helper ──────────────────────────────────────────────────────────────
const BASE = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
const TOKEN_KEY = "facilipro_token";
const getToken = () => localStorage.getItem(TOKEN_KEY);

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, { ...options, headers });
  if (res.status === 401) { window.location.href = "/login"; throw new Error("Session expired"); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data as T;
}

const api = {
  me:               () => apiFetch<MyProfile>("/employee/me"),
  attendance:       (p?: Record<string, string>) => apiFetch<{ data: AttRecord[]; summary: AttSummary }>(`/employee/attendance${p ? "?" + new URLSearchParams(p) : ""}`),
  attendanceToday:  () => apiFetch<TodayRecord | null>("/employee/attendance/today"),
  checkIn:          (body: { latitude?: number; longitude?: number }) =>
    apiFetch<{ attendance: TodayRecord; session: AttSession; sessions: AttSession[] }>("/employee/attendance/checkin", { method: "POST", body: JSON.stringify(body) }),
  checkOut:         (body: { latitude?: number; longitude?: number }) =>
    apiFetch<{ attendance: TodayRecord; sessions: AttSession[] }>("/employee/attendance/checkout", { method: "POST", body: JSON.stringify(body) }),
  workOrders:       (p?: Record<string, string>) => apiFetch<{ data: MyWO[]; summary: WOSummary }>(`/employee/work-orders${p ? "?" + new URLSearchParams(p) : ""}`),
  salary:           (p?: Record<string, string>) => apiFetch<{ data: MySalary[]; ytd_paid: number }>(`/employee/salary${p ? "?" + new URLSearchParams(p) : ""}`),
  salaryMonth:      (month: string) => apiFetch<MySalary & { employee_name: string; department: string; employee_role: string }>(`/employee/salary/${encodeURIComponent(month)}`),
  support:          () => apiFetch<SupportContact[]>("/employee/support-contacts"),
  updateProgress:   (id: string, body: object) => apiFetch<MyWO>(`/employee/work-orders/${id}/progress`, { method: "PATCH", body: JSON.stringify(body) }),
};

// ─── Helpers ─────────────────────────────────────────────────────────────────
const Rs = (n: number) => `₹${Number(n).toLocaleString("en-IN")}`;

function fmtDate(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso + "T00:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function fmtTime(t: string | null | undefined) {
  if (!t) return "—";
  const [h, m] = t.split(":");
  const hr = parseInt(h);
  return `${hr % 12 || 12}:${m} ${hr >= 12 ? "PM" : "AM"}`;
}

function fmtTS(ts: string | null | undefined): string {
  if (!ts) return "—";
  const d = new Date(ts);
  const hr = d.getHours(), m = String(d.getMinutes()).padStart(2, "0");
  return `${hr % 12 || 12}:${m} ${hr >= 12 ? "PM" : "AM"}`;
}

function fmtDuration(mins: number): string {
  if (!mins || mins <= 0) return "0m";
  const h = Math.floor(mins / 60), m = mins % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

function tenure(iso: string | null) {
  if (!iso) return "—";
  const months = Math.round((Date.now() - new Date(iso).getTime()) / (1000 * 60 * 60 * 24 * 30));
  if (months < 12) return `${months} month${months !== 1 ? "s" : ""}`;
  const yr = Math.floor(months / 12), rem = months % 12;
  return `${yr} yr${yr !== 1 ? "s" : ""}${rem ? ` ${rem} mo` : ""}`;
}

// ─── Payslip HTML builder ────────────────────────────────────────────────────
function buildPayslipHTML(r: MySalary, empName: string, empId: string, dept: string, role: string) {
  const ini = empName.split(" ").map(n => n[0]).join("").slice(0, 2);
  const Rs2 = (n: number) => `₹${Number(n).toLocaleString("en-IN")}`;
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"/><title>Payslip – ${empName} – ${r.month}</title>
  <style>*{box-sizing:border-box;margin:0;padding:0}body{font-family:Georgia,serif;color:#1e293b;padding:40px;background:#fafaf9}
  .brand{font-size:22px;font-weight:800;color:#1d4ed8}.header{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:28px}
  .divider{border:none;border-top:2px solid #1d4ed8;margin:20px 0}.avatar{width:52px;height:52px;border-radius:50%;background:#dbeafe;color:#1d4ed8;font-size:18px;font-weight:700;display:flex;align-items:center;justify-content:center}
  .emp-block{display:flex;align-items:center;gap:16px;margin-bottom:24px;background:#f8faff;padding:16px;border-radius:8px;border:1px solid #dbeafe}
  table{width:100%;border-collapse:collapse;margin-bottom:20px}tr{border-bottom:1px solid #f1f5f9}td{padding:12px 0;font-size:13px;font-family:Arial,sans-serif}
  td:last-child{text-align:right;font-weight:600}.total-row td{border-top:2px solid #1d4ed8;padding-top:16px;font-size:15px;font-weight:700}
  .footer{text-align:center;color:#94a3b8;font-size:11px;margin-top:48px;padding-top:20px;border-top:1px solid #e2e8f0;font-family:Arial,sans-serif}</style>
  </head><body>
  <div class="header"><div><div class="brand">FaciliPro</div><span style="font-size:11px;color:#64748b;font-family:Arial">FACILITY MANAGEMENT SYSTEMS</span></div>
  <div style="text-align:right;font-family:Arial"><div style="font-size:11px;letter-spacing:2px;color:#64748b;text-transform:uppercase">Payslip</div>
  <div style="font-size:13px;font-weight:600;color:#1e293b;margin-top:4px">${r.month}</div></div></div>
  <hr class="divider"/>
  <div class="emp-block"><div class="avatar">${ini}</div><div>
  <div style="font-size:17px;font-weight:700">${empName}</div>
  <div style="font-size:12px;color:#64748b;margin-top:3px;font-family:Arial">${dept} · ${role} · ${empId}</div></div></div>
  <table>
  <tr><td>Basic Salary</td><td>${Rs2(r.basic)}</td></tr>
  <tr><td style="color:#16a34a">Allowances</td><td style="color:#16a34a">+ ${Rs2(r.allowances)}</td></tr>
  <tr><td style="color:#2563eb">Overtime</td><td style="color:#2563eb">+ ${Rs2(r.overtime)}</td></tr>
  <tr><td style="color:#dc2626">Deductions (PF + Tax)</td><td style="color:#dc2626">− ${Rs2(r.deductions)}</td></tr>
  <tr class="total-row"><td>Net Salary</td><td style="color:#1d4ed8">${Rs2(r.net)}</td></tr></table>
  ${r.status === "Paid"
    ? `<div style="display:flex;justify-content:space-between;align-items:center;font-family:Arial"><p style="font-size:12px;color:#64748b">Payment Date: <strong style="color:#1e293b">${fmtDate(r.pay_date)}</strong></p><span style="background:#dcfce7;color:#16a34a;padding:4px 12px;border-radius:20px;font-size:11px;font-weight:600">PAID</span></div>`
    : `<div style="text-align:right"><span style="background:#fef9c3;color:#a16207;padding:4px 12px;border-radius:20px;font-size:11px;font-weight:600">PENDING</span></div>`}
  <div class="footer">FaciliPro Management Systems · Confidential Payslip · Not for redistribution</div>
  </body></html>`;
}

// ─── Reusable atoms ───────────────────────────────────────────────────────────
function Spinner() {
  return <div className="flex items-center justify-center py-16"><div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" /></div>;
}

function ErrorBox({ msg, onRetry }: { msg: string; onRetry?: () => void }) {
  return (
    <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700 flex items-center gap-3">
      <AlertCircle className="w-4 h-4 shrink-0" />
      <span className="flex-1">{msg}</span>
      {onRetry && <button onClick={onRetry} className="flex items-center gap-1 text-xs font-medium hover:underline"><RefreshCw className="w-3 h-3" /> Retry</button>}
    </div>
  );
}

function Badge({ text, color }: { text: string; color: string }) {
  return <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${color}`}>{text}</span>;
}

const attColor: Record<string, string> = {
  Present:   "bg-emerald-100 text-emerald-700 border border-emerald-200",
  Late:      "bg-orange-100 text-orange-700 border border-orange-200",
  Absent:    "bg-red-100 text-red-700 border border-red-200",
  "On Leave":"bg-amber-100 text-amber-700 border border-amber-200",
};
const woColor: Record<string, string> = {
  Pending:    "bg-amber-100 text-amber-700",
  Assigned:   "bg-violet-100 text-violet-700",
  "In Progress": "bg-blue-100 text-blue-700",
  Completed:  "bg-emerald-100 text-emerald-700",
};

// ─── Page: My Profile ─────────────────────────────────────────────────────────
function MyProfile() {
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setLoading(true); setError(null); setProfile(await api.me()); }
    catch (e) { setError(e instanceof Error ? e.message : "Failed to load"); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) return <Spinner />;
  if (error || !profile) return <ErrorBox msg={error || "No profile found"} onRetry={load} />;

  const ini = profile.name.split(" ").map(n => n[0]).join("").slice(0, 2);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">My Profile</h1>
        <p className="text-slate-500 text-sm">Your personal information and employment details</p>
      </div>

      {/* Hero card */}
      <div className="bg-gradient-to-br from-blue-700 to-blue-900 rounded-2xl p-6 text-white shadow-lg">
        <div className="flex items-center gap-5">
          <div className="w-16 h-16 rounded-2xl bg-white/20 flex items-center justify-center text-2xl font-bold">{ini}</div>
          <div>
            <h2 className="text-xl font-bold">{profile.name}</h2>
            <p className="text-blue-200 text-sm mt-0.5">{profile.role} · {profile.department}</p>
            <div className="flex items-center gap-2 mt-2">
              <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                profile.status === "Active" ? "bg-emerald-400/20 text-emerald-300 border-emerald-400/30"
                  : profile.status === "On Leave" ? "bg-amber-400/20 text-amber-300 border-amber-400/30"
                  : "bg-red-400/20 text-red-300 border-red-400/30"}`}>● {profile.status}</span>
              <span className="text-blue-300 text-[11px]">{profile.id}</span>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-4 mt-6 pt-5 border-t border-white/20">
          {[{ label: "Employee ID", v: profile.id }, { label: "Joined", v: fmtDate(profile.joined_date) }, { label: "Tenure", v: tenure(profile.joined_date) }].map(i => (
            <div key={i.label}>
              <p className="text-blue-300 text-[10px] uppercase tracking-wider">{i.label}</p>
              <p className="text-white font-semibold text-sm mt-0.5">{i.v}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Details */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[
          { label: "Full Name", value: profile.name, emoji: "👤" },
          { label: "Email Address", value: profile.email || profile.login_email, emoji: "✉️" },
          { label: "Phone Number", value: profile.phone || "—", emoji: "📞" },
          { label: "Department", value: profile.department, emoji: "🏢" },
          { label: "Job Role", value: profile.role, emoji: "💼" },
          { label: "Date of Joining", value: fmtDate(profile.joined_date), emoji: "📅" },
        ].map(f => (
          <div key={f.label} className="bg-white rounded-xl p-4 border border-slate-100 shadow-sm flex items-start gap-3">
            <span className="text-lg">{f.emoji}</span>
            <div>
              <p className="text-[10px] text-slate-400 uppercase tracking-wider font-medium">{f.label}</p>
              <p className="text-slate-800 text-sm font-semibold mt-0.5">{f.value}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-800">
        <strong>Need to update your info?</strong> Contact HR at <span className="font-semibold">hr@facilipro.in</span> or reach out via Support Contacts.
      </div>
    </div>
  );
}

// ─── Page: My Attendance ──────────────────────────────────────────────────────
function MyAttendance() {
  const [records, setRecords]         = useState<AttRecord[]>([]);
  const [summary, setSummary]         = useState<AttSummary | null>(null);
  const [todayRecord, setTodayRecord] = useState<TodayRecord | null>(null);
  const [loading, setLoading]         = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError]             = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("All");
  const [liveSecs, setLiveSecs]       = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ── derived ───────────────────────────────────────────────────────────────
  const sessions    = todayRecord?.sessions ?? [];
  const openSession = sessions.find(s => s.check_in && !s.check_out) ?? null;
  const isCheckedIn = !!openSession;

  const closedMins = sessions.reduce((acc, s) => {
    if (!s.check_out) return acc;
    return acc + Math.floor(
      (new Date(s.check_out).getTime() - new Date(s.check_in).getTime()) / 60000
    );
  }, 0);

  const openSessionSecs = openSession
    ? Math.floor((Date.now() - new Date(openSession.check_in).getTime()) / 1000)
    : 0;
  const totalTodaySecs = closedMins * 60 + liveSecs;

  // ── live timer ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (openSession) {
      setLiveSecs(openSessionSecs);
      timerRef.current = setInterval(() => setLiveSecs(s => s + 1), 1000);
    } else {
      if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
      setLiveSecs(0);
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [openSession?.id]);

  // ── data load ─────────────────────────────────────────────────────────────
  const load = useCallback(async () => {
    try {
      setLoading(true); setError(null);
      const [res, today] = await Promise.all([api.attendance(), api.attendanceToday()]);
      setRecords(res.data);
      setSummary(res.summary);
      setTodayRecord(today);
    } catch (e) { setError(e instanceof Error ? e.message : "Failed to load"); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  // ── geo helper ────────────────────────────────────────────────────────────
  async function getGeo(): Promise<{ latitude?: number; longitude?: number }> {
    return new Promise(resolve => {
      if (!navigator.geolocation) { resolve({}); return; }
      navigator.geolocation.getCurrentPosition(
        p => resolve({ latitude: p.coords.latitude, longitude: p.coords.longitude }),
        () => resolve({}),
        { timeout: 6000 }
      );
    });
  }

  // ── actions ───────────────────────────────────────────────────────────────
  async function handleCheckIn() {
    setActionLoading(true); setActionError(null);
    try {
      const geo = await getGeo();
      await api.checkIn(geo);
      await load();
    } catch (e) { setActionError(e instanceof Error ? e.message : "Check-in failed"); }
    finally { setActionLoading(false); }
  }

  async function handleCheckOut() {
    setActionLoading(true); setActionError(null);
    try {
      const geo = await getGeo();
      await api.checkOut(geo);
      await load();
    } catch (e) { setActionError(e instanceof Error ? e.message : "Check-out failed"); }
    finally { setActionLoading(false); }
  }

  const filtered = useMemo(
    () => records.filter(r => statusFilter === "All" || r.status === statusFilter),
    [records, statusFilter]
  );

  if (loading) return <Spinner />;
  if (error)   return <ErrorBox msg={error} onRetry={load} />;

  const rate = summary && summary.total > 0
    ? Math.round(((summary.present + summary.late) / summary.total) * 100) : 0;

  const todayStatus = todayRecord?.status;
  const statusBg = !todayStatus      ? "from-slate-50 to-slate-100 border-slate-200"
    : todayStatus === "Present"      ? "from-emerald-50 to-green-50 border-emerald-200"
    : todayStatus === "Late"         ? "from-orange-50 to-amber-50 border-orange-200"
    : todayStatus === "On Leave"     ? "from-amber-50 to-yellow-50 border-amber-200"
    : "from-slate-50 to-slate-100 border-slate-200";
  const statusTxt = !todayStatus      ? "text-slate-500"
    : todayStatus === "Present"      ? "text-emerald-700"
    : todayStatus === "Late"         ? "text-orange-700"
    : todayStatus === "On Leave"     ? "text-amber-700"
    : "text-slate-600";

  function secsToHMS(secs: number) {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    return [h, m, s].map(n => String(n).padStart(2, "0")).join(":");
  }

  return (
    <div className="space-y-5">
      {/* ── Header ── */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">My Attendance</h1>
          <p className="text-slate-500 text-sm">Track your daily check-ins and attendance history</p>
        </div>
        <button onClick={load} disabled={actionLoading}
          className="flex items-center gap-2 text-xs text-slate-500 hover:text-blue-600 px-3 py-1.5 border border-slate-200 rounded-lg hover:bg-blue-50 transition-colors disabled:opacity-50">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      {/* ── Today's Card with Check In / Check Out ── */}
      <div className={`rounded-2xl border bg-gradient-to-br p-5 shadow-sm ${statusBg}`}>
        <div className="flex items-start justify-between mb-4">
          <div>
            <p className="text-[10px] uppercase tracking-widest font-bold text-slate-400 mb-1">
              Today · {new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}
            </p>
            <p className={`text-2xl font-black ${statusTxt}`}>
              {todayStatus ?? "Not Marked Yet"}
            </p>
          </div>
          {/* Live timer */}
          <div className={`flex flex-col items-center px-4 py-2.5 rounded-xl border shadow-sm ${isCheckedIn ? "bg-emerald-600 border-emerald-700 text-white" : "bg-white/70 border-slate-200 text-slate-500"}`}>
            <Timer className="w-4 h-4 mb-1 opacity-80" />
            <span className={`text-lg font-black font-mono tracking-tight leading-none ${isCheckedIn ? "text-white" : "text-slate-600"}`}>
              {secsToHMS(isCheckedIn ? totalTodaySecs : closedMins * 60)}
            </span>
            <span className="text-[9px] uppercase tracking-widest opacity-70 mt-0.5">
              {isCheckedIn ? "Live" : "Today"}
            </span>
          </div>
        </div>

        {/* Check In / Check Out buttons */}
        <div className="flex gap-3">
          <button
            onClick={handleCheckIn}
            disabled={actionLoading || isCheckedIn}
            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-sm transition-all shadow-sm
              ${isCheckedIn
                ? "bg-slate-200 text-slate-400 cursor-not-allowed"
                : "bg-emerald-600 hover:bg-emerald-700 text-white active:scale-95"}`}
          >
            <CheckCircle2 className="w-4 h-4" />
            {actionLoading && !isCheckedIn ? "Checking in…" : "Check In"}
          </button>
          <button
            onClick={handleCheckOut}
            disabled={actionLoading || !isCheckedIn}
            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-sm transition-all shadow-sm
              ${!isCheckedIn
                ? "bg-slate-200 text-slate-400 cursor-not-allowed"
                : "bg-slate-800 hover:bg-slate-900 text-white active:scale-95"}`}
          >
            <AlertCircle className="w-4 h-4" />
            {actionLoading && isCheckedIn ? "Checking out…" : "Check Out"}
          </button>
        </div>

        {actionError && (
          <p className="mt-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 flex items-center gap-2">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {actionError}
          </p>
        )}

        {/* Today's sessions */}
        {sessions.length > 0 && (
          <div className="mt-4 space-y-2">
            <p className="text-[10px] uppercase tracking-widest font-bold text-slate-400">Today's Sessions</p>
            {sessions.map((s, i) => {
              const dur = s.check_out
                ? Math.floor((new Date(s.check_out).getTime() - new Date(s.check_in).getTime()) / 60000)
                : null;
              return (
                <div key={s.id} className="flex items-center gap-3 bg-white/80 border border-white rounded-xl px-4 py-2.5 shadow-sm">
                  <div className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center text-[10px] font-black shrink-0">
                    {i + 1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="text-xs font-semibold text-slate-700">
                        <span className="text-slate-400 font-normal">In </span>{fmtTS(s.check_in)}
                      </span>
                      {s.check_out
                        ? <span className="text-xs font-semibold text-slate-700">
                            <span className="text-slate-400 font-normal">Out </span>{fmtTS(s.check_out)}
                          </span>
                        : <span className="text-[10px] font-bold text-emerald-600 animate-pulse flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" /> Active
                          </span>
                      }
                    </div>
                    {(s.check_in_lat || s.check_in_lng) && (
                      <p className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                        <MapPin className="w-2.5 h-2.5" />
                        {s.check_in_lat?.toFixed(4)}, {s.check_in_lng?.toFixed(4)}
                      </p>
                    )}
                  </div>
                  {dur !== null && (
                    <span className="text-[10px] font-bold text-slate-500 bg-slate-100 rounded-full px-2.5 py-1 whitespace-nowrap shrink-0">
                      {fmtDuration(dur)}
                    </span>
                  )}
                </div>
              );
            })}
            <div className="flex items-center justify-between px-4 py-2 bg-white/60 rounded-xl border border-white/80">
              <span className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-emerald-500" /> Total today
              </span>
              <span className="text-sm font-black text-slate-800">
                {isCheckedIn ? secsToHMS(totalTodaySecs) : fmtDuration(closedMins)}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* ── Monthly summary cards ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: "Present",  value: summary?.present,  emoji: "✅", color: "bg-emerald-50 text-emerald-700 border-emerald-100" },
          { label: "Late",     value: summary?.late,     emoji: "⏰", color: "bg-orange-50 text-orange-700 border-orange-100" },
          { label: "Absent",   value: summary?.absent,   emoji: "❌", color: "bg-red-50 text-red-600 border-red-100" },
          { label: "On Leave", value: summary?.on_leave, emoji: "🌴", color: "bg-amber-50 text-amber-700 border-amber-100" },
        ].map(s => (
          <div key={s.label} className={`rounded-xl p-4 border shadow-sm ${s.color}`}>
            <div className="text-xl mb-1">{s.emoji}</div>
            <p className="text-2xl font-black">{s.value ?? "—"}</p>
            <p className="text-xs font-semibold opacity-70">{s.label}</p>
          </div>
        ))}
      </div>

      {/* ── Attendance rate bar ── */}
      <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-5">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-bold text-slate-700">Attendance Rate</span>
          <span className={`text-sm font-black ${rate >= 90 ? "text-emerald-600" : rate >= 75 ? "text-orange-500" : "text-red-500"}`}>
            {rate}%
          </span>
        </div>
        <div className="h-3 rounded-full bg-slate-100 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-700 ${rate >= 90 ? "bg-gradient-to-r from-emerald-400 to-emerald-500" : rate >= 75 ? "bg-gradient-to-r from-orange-400 to-amber-400" : "bg-gradient-to-r from-red-400 to-rose-400"}`}
            style={{ width: `${rate}%` }}
          />
        </div>
        <p className="text-[10px] text-slate-400 mt-1.5">Last 60 days · {summary?.total ?? 0} recorded days</p>
      </div>

      {/* ── Attendance log table ── */}
      <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center gap-3">
          <span className="text-sm font-bold text-slate-700 flex-1">Attendance Log</span>
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white">
            {["All","Present","Late","Absent","On Leave"].map(s => <option key={s}>{s}</option>)}
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50">
              <tr>
                {["Date","Day","First In","Last Out","Total Time","Status"].map(h => (
                  <th key={h} className="text-left px-5 py-3 text-slate-400 font-semibold whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0
                ? <tr><td colSpan={6} className="px-5 py-10 text-center text-slate-400">No records found.</td></tr>
                : filtered.map(r => {
                  const day = new Date(r.date + "T00:00:00").toLocaleDateString("en-GB", { weekday: "short" });
                  return (
                    <tr key={r.id} className="border-t border-slate-50 hover:bg-slate-50 transition-colors">
                      <td className="px-5 py-3 font-semibold text-slate-700">{fmtDate(r.date)}</td>
                      <td className="px-5 py-3 text-slate-400">{day}</td>
                      <td className="px-5 py-3 text-slate-600">{fmtTime(r.check_in)}</td>
                      <td className="px-5 py-3 text-slate-600">{fmtTime(r.check_out)}</td>
                      <td className="px-5 py-3 font-bold text-slate-700">{fmtDuration(r.total_minutes)}</td>
                      <td className="px-5 py-3"><Badge text={r.status} color={attColor[r.status]} /></td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
        <div className="px-5 py-3 border-t border-slate-100">
          <p className="text-xs text-slate-400">Showing {filtered.length} of {records.length} days</p>
        </div>
      </div>
    </div>
  );
}


// ─── Page: My Work Orders ─────────────────────────────────────────────────────
function MyWorkOrders() {
  const [orders, setOrders] = useState<MyWO[]>([]);
  const [summary, setSummary] = useState<WOSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("All");
  const [updating, setUpdating] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true); setError(null);
      const res = await api.workOrders();
      setOrders(res.data); setSummary(res.summary);
    } catch (e) { setError(e instanceof Error ? e.message : "Failed to load"); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() =>
    orders.filter(w => statusFilter === "All" || w.status === statusFilter), [orders, statusFilter]);

  const activeWO = orders.find(w => w.status === "In Progress");
  const successRate = summary && summary.completed > 0
    ? Math.round((summary.success / summary.completed) * 100) : 0;

  async function markInProgress(wo: MyWO) {
    setUpdating(wo.id);
    try { await api.updateProgress(wo.id, { status: "In Progress", progress: 10 }); await load(); }
    catch (e) { alert(e instanceof Error ? e.message : "Update failed"); }
    finally { setUpdating(null); }
  }

  if (loading) return <Spinner />;
  if (error) return <ErrorBox msg={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">My Work Orders</h1>
          <p className="text-slate-500 text-sm">Work orders assigned to you</p>
        </div>
        <button onClick={load} className="flex items-center gap-2 text-xs text-slate-500 hover:text-blue-600 px-3 py-1.5 border border-slate-200 rounded-lg hover:bg-blue-50 transition-colors">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: "Total", value: summary?.total, emoji: "🔧", color: "bg-blue-50 text-blue-700" },
          { label: "In Progress", value: summary?.in_progress, emoji: "⚡", color: "bg-blue-50 text-blue-600" },
          { label: "Completed", value: summary?.completed, emoji: "✅", color: "bg-emerald-50 text-emerald-700" },
          { label: "Success Rate", value: `${successRate}%`, emoji: "🎯", color: "bg-purple-50 text-purple-700" },
        ].map(s => (
          <div key={s.label} className="bg-white rounded-xl p-4 border border-slate-100 shadow-sm">
            <div className={`w-9 h-9 rounded-lg flex items-center justify-center mb-2 ${s.color} text-base`}>{s.emoji}</div>
            <p className="text-2xl font-bold text-slate-900">{s.value ?? "—"}</p>
            <p className="text-slate-400 text-xs">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Active highlight */}
      {activeWO && (
        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-5">
          <div className="flex items-start justify-between flex-wrap gap-2">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[10px] font-bold text-blue-600 bg-blue-100 px-2 py-0.5 rounded-full">ACTIVE</span>
                <span className="text-[10px] text-slate-500">{activeWO.id}</span>
              </div>
              <p className="text-slate-900 font-bold text-base">{activeWO.client_name}</p>
              <p className="text-slate-600 text-sm mt-0.5">{activeWO.service_type} {activeWO.notes ? `· ${activeWO.notes}` : ""}</p>
              {/* Progress bar */}
              <div className="mt-3">
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-slate-500">Progress</span>
                  <span className="font-semibold text-blue-700">{activeWO.progress}%</span>
                </div>
                <div className="h-2 bg-blue-100 rounded-full overflow-hidden">
                  <div className="h-full bg-blue-500 rounded-full" style={{ width: `${activeWO.progress}%` }} />
                </div>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-slate-400">Started</p>
              <p className="text-sm font-semibold text-slate-700">{fmtDate(activeWO.start_date)}</p>
              {activeWO.completion_date && (
                <><p className="text-[10px] text-slate-400 mt-1">Due</p>
                <p className="text-sm font-semibold text-orange-600">{fmtDate(activeWO.completion_date)}</p></>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center gap-3">
          <span className="text-sm font-semibold text-slate-700 flex-1">All Work Orders</span>
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white">
            {["All", "Assigned", "In Progress", "Completed"].map(s => <option key={s}>{s}</option>)}
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50">
              <tr>{["Order ID", "Client", "Service", "Progress", "Start", "Due", "Status", "Outcome", "Action"].map(h =>
                <th key={h} className="text-left px-4 py-3 text-slate-400 font-medium whitespace-nowrap">{h}</th>)}</tr>
            </thead>
            <tbody>
              {filtered.length === 0
                ? <tr><td colSpan={9} className="px-5 py-10 text-center text-slate-400">No work orders found.</td></tr>
                : filtered.map(w => (
                  <tr key={w.id} className="border-t border-slate-50 hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3 font-bold text-blue-600">{w.id}</td>
                    <td className="px-4 py-3 font-medium text-slate-800 whitespace-nowrap">{w.client_name}</td>
                    <td className="px-4 py-3 text-slate-600">{w.service_type}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 min-w-[80px]">
                        <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div className="h-full bg-blue-500 rounded-full" style={{ width: `${w.progress}%` }} />
                        </div>
                        <span className="text-slate-500 text-[10px] w-8">{w.progress}%</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{fmtDate(w.start_date)}</td>
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{fmtDate(w.completion_date)}</td>
                    <td className="px-4 py-3"><Badge text={w.status} color={woColor[w.status]} /></td>
                    <td className="px-4 py-3">
                      {w.outcome === "Success" ? <span className="text-emerald-600 font-semibold">✓ Success</span>
                        : w.outcome === "Failure" ? <span className="text-red-500 font-semibold">✗ Failure</span>
                          : <span className="text-slate-300">—</span>}
                    </td>
                    <td className="px-4 py-3">
                      {w.status === "Assigned" && (
                        <button
                          onClick={() => markInProgress(w)}
                          disabled={updating === w.id}
                          className="px-2 py-1 bg-blue-600 text-white text-[10px] font-semibold rounded-md hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap">
                          {updating === w.id ? "…" : "Start"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        <div className="px-5 py-3 border-t border-slate-100">
          <p className="text-xs text-slate-400">Showing {filtered.length} of {orders.length} work orders</p>
        </div>
      </div>
    </div>
  );
}

// ─── Page: My Payslips ────────────────────────────────────────────────────────
function MyPayslips() {
  const [records, setRecords] = useState<MySalary[]>([]);
  const [ytd, setYtd] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [profile, setProfile] = useState<MyProfile | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true); setError(null);
      const [salRes, prof] = await Promise.all([api.salary(), api.me()]);
      setRecords(salRes.data); setYtd(salRes.ytd_paid); setProfile(prof);
    } catch (e) { setError(e instanceof Error ? e.message : "Failed to load"); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  function downloadPayslip(r: MySalary) {
    if (!profile) return;
    const html = buildPayslipHTML(r, profile.name, profile.id, profile.department, profile.role);
    const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = `Payslip_${profile.id}_${r.month.replace(" ", "_")}.html`; a.click();
    URL.revokeObjectURL(url);
  }

  function printPayslip(r: MySalary) {
    if (!profile) return;
    const html = buildPayslipHTML(r, profile.name, profile.id, profile.department, profile.role);
    const win = window.open("", "_blank");
    if (!win) return;
    win.document.write(html); win.document.close(); win.focus();
    setTimeout(() => win.print(), 400);
  }

  if (loading) return <Spinner />;
  if (error) return <ErrorBox msg={error} onRetry={load} />;

  const latest = records[0];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">My Payslips</h1>
        <p className="text-slate-500 text-sm">View and download your salary slips</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        {[
          { label: latest?.month || "Current Month", value: latest ? Rs(latest.net) : "—", sub: "Net salary", emoji: "💰", color: "bg-blue-50 text-blue-700" },
          { label: "YTD Earnings", value: Rs(ytd), sub: "Paid payslips", emoji: "📈", color: "bg-emerald-50 text-emerald-700" },
          { label: "Status", value: latest?.status || "—", sub: latest?.status === "Paid" ? `Paid ${fmtDate(latest.pay_date)}` : "Awaiting processing", emoji: latest?.status === "Paid" ? "✅" : "⏳", color: latest?.status === "Paid" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700" },
        ].map(s => (
          <div key={s.label} className="bg-white rounded-xl p-4 border border-slate-100 shadow-sm">
            <div className={`w-9 h-9 rounded-lg flex items-center justify-center mb-2 ${s.color} text-base`}>{s.emoji}</div>
            <p className="text-xl font-bold text-slate-900 leading-tight">{s.value}</p>
            <p className="text-slate-500 text-xs mt-0.5">{s.label}</p>
            <p className="text-slate-400 text-[10px] mt-0.5">{s.sub}</p>
          </div>
        ))}
      </div>

      {/* Salary list */}
      <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100">
          <p className="text-sm font-semibold text-slate-700">Salary History</p>
        </div>
        {records.length === 0
          ? <p className="px-5 py-10 text-center text-slate-400 text-sm">No salary records found.</p>
          : <div className="divide-y divide-slate-50">
            {records.map(r => (
              <div key={r.id} className="px-5 py-4 hover:bg-slate-50 transition-colors cursor-pointer" onClick={() => setExpanded(expanded === r.month ? null : r.month)}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center text-base ${r.status === "Paid" ? "bg-emerald-50" : "bg-amber-50"}`}>
                      {r.status === "Paid" ? "✅" : "⏳"}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-800">{r.month}</p>
                      <p className="text-[10px] text-slate-400">{r.status === "Paid" ? `Paid on ${fmtDate(r.pay_date)}` : "Pending processing"}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="text-sm font-bold text-slate-900">{Rs(r.net)}</p>
                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${r.status === "Paid" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>{r.status}</span>
                    </div>
                    <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${expanded === r.month ? "rotate-180" : ""}`} />
                  </div>
                </div>

                {expanded === r.month && (
                  <div className="mt-4 pt-4 border-t border-slate-100 space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { l: "Basic Salary", v: Rs(r.basic), c: "text-slate-700" },
                        { l: "Allowances", v: `+ ${Rs(r.allowances)}`, c: "text-emerald-600" },
                        { l: "Overtime", v: `+ ${Rs(r.overtime)}`, c: "text-blue-600" },
                        { l: "Deductions", v: `− ${Rs(r.deductions)}`, c: "text-red-500" },
                      ].map(item => (
                        <div key={item.l} className="bg-slate-50 rounded-lg p-3">
                          <p className="text-[10px] text-slate-400">{item.l}</p>
                          <p className={`text-sm font-bold mt-0.5 ${item.c}`}>{item.v}</p>
                        </div>
                      ))}
                    </div>
                    <div className="bg-blue-50 border border-blue-100 rounded-lg p-3 flex items-center justify-between">
                      <span className="text-sm font-bold text-blue-800">Net Salary</span>
                      <span className="text-lg font-bold text-blue-700">{Rs(r.net)}</span>
                    </div>
                    {r.status === "Paid" && (
                      <div className="flex gap-2">
                        <button onClick={e => { e.stopPropagation(); downloadPayslip(r); }}
                          className="flex-1 flex items-center justify-center gap-2 py-2 bg-blue-700 text-white rounded-lg text-xs font-semibold hover:bg-blue-800 transition-colors">
                          <Download className="w-3.5 h-3.5" /> Download Payslip
                        </button>
                        <button onClick={e => { e.stopPropagation(); printPayslip(r); }}
                          className="flex-1 flex items-center justify-center gap-2 py-2 border border-slate-200 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-100 transition-colors">
                          <Printer className="w-3.5 h-3.5" /> Print
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        }
      </div>
    </div>
  );
}

// ─── Page: Support Contacts ───────────────────────────────────────────────────
function SupportContacts() {
  const [contacts, setContacts] = useState<SupportContact[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    try { setLoading(true); setError(null); setContacts(await api.support()); }
    catch (e) { setError(e instanceof Error ? e.message : "Failed to load"); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() =>
    contacts.filter(c =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      (c.role || "").toLowerCase().includes(search.toLowerCase()) ||
      (c.department || "").toLowerCase().includes(search.toLowerCase())
    ), [contacts, search]);

  if (loading) return <Spinner />;
  if (error) return <ErrorBox msg={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Support Contacts</h1>
        <p className="text-slate-500 text-sm">Key contacts for HR queries, payroll, and emergencies</p>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input type="text" placeholder="Search by name, role, or department..." value={search}
          onChange={e => setSearch(e.target.value)}
          className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map(c => (
          <div key={c.id} className={`bg-white rounded-xl border shadow-sm p-5 ${!c.is_active ? "opacity-60 border-slate-100" : "border-slate-100"}`}>
            <div className="flex items-start gap-4">
              <div className={`w-12 h-12 rounded-xl flex items-center justify-center text-base font-bold shrink-0 ${c.is_active ? "bg-blue-50 text-blue-700" : "bg-slate-100 text-slate-400"}`}>
                {c.name.split(" ").map(n => n[0]).join("").slice(0, 2)}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-bold text-slate-800 text-sm">{c.name}</p>
                  {!c.is_active && <span className="text-[10px] bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full">Unavailable</span>}
                </div>
                <p className="text-slate-500 text-xs mt-0.5">{c.role}{c.department ? ` · ${c.department}` : ""}</p>
                <div className="mt-3 space-y-1.5">
                  <a href={`tel:${c.phone}`} className="flex items-center gap-2 text-xs text-slate-600 hover:text-blue-600 transition-colors">
                    <span>📞</span> {c.phone}
                  </a>
                  {c.email && (
                    <a href={`mailto:${c.email}`} className="flex items-center gap-2 text-xs text-slate-600 hover:text-blue-600 transition-colors">
                      <span>✉️</span> {c.email}
                    </a>
                  )}
                  {c.availability && (
                    <p className="flex items-center gap-2 text-xs text-slate-400">
                      <span>🕐</span> {c.availability}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <p className="col-span-2 text-center text-slate-400 py-10 text-sm">No contacts found.</p>
        )}
      </div>

      <div className="bg-red-50 border border-red-200 rounded-xl p-4">
        <p className="text-sm font-bold text-red-800">🚨 On-Site Emergency</p>
        <p className="text-xs text-red-700 mt-1">Contact the Safety Officer or Operations Head directly. Their numbers are listed above.</p>
      </div>
    </div>
  );
}

// ─── Nav config ───────────────────────────────────────────────────────────────
const NAV = [
  { id: "profile",    label: "My Profile",     Icon: User },
  { id: "attendance", label: "My Attendance",  Icon: CalendarCheck2 },
  { id: "workorders", label: "My Work Orders", Icon: Wrench },
  { id: "payslips",   label: "My Payslips",    Icon: Banknote },
  { id: "support",    label: "Support Contacts", Icon: Headphones },
];

// ─── Root ─────────────────────────────────────────────────────────────────────
export function EmployeePortal() {
  const [page, setPage] = useState("profile");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, logout } = useAuth();

  const renderPage = () => {
    switch (page) {
      case "profile":    return <MyProfile />;
      case "attendance": return <MyAttendance />;
      case "workorders": return <MyWorkOrders />;
      case "payslips":   return <MyPayslips />;
      case "support":    return <SupportContacts />;
      default:           return <MyProfile />;
    }
  };

  return (
    <div className="flex h-screen bg-slate-50 overflow-hidden">
      {/* Mobile overlay */}
      {sidebarOpen && <div className="fixed inset-0 bg-black/40 z-40 lg:hidden" onClick={() => setSidebarOpen(false)} />}

      {/* Sidebar */}
      <aside className={`fixed lg:static inset-y-0 left-0 z-50 lg:z-auto bg-slate-900 text-white flex flex-col w-60 min-h-screen transform transition-transform duration-300 ease-in-out ${sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}>
        <div className="flex items-center gap-2.5 px-4 py-4 border-b border-slate-700">
          <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-sm font-bold shrink-0">FP</div>
          <div>
            <span className="block text-white font-bold text-sm leading-tight">FaciliPro</span>
            <span className="block text-slate-400 text-[9px] tracking-widest uppercase">Employee Portal</span>
          </div>
        </div>

        {user && (
          <div className="px-4 py-3 border-b border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-500/20 text-blue-300 flex items-center justify-center text-xs font-bold">{user.initials}</div>
              <div className="overflow-hidden">
                <p className="text-white text-xs font-semibold truncate">{user.name}</p>
                <p className="text-slate-400 text-[10px] truncate">Technician</p>
              </div>
            </div>
          </div>
        )}

        <nav className="flex-1 py-3 overflow-y-auto">
          {NAV.map(({ id, label, Icon }) => (
            <button key={id} onClick={() => { setPage(id); setSidebarOpen(false); }}
              className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm text-left transition-colors ${page === id ? "bg-blue-600 text-white" : "text-slate-400 hover:bg-slate-800 hover:text-white"}`}>
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
              {page === id && <span className="ml-auto w-1.5 h-1.5 rounded-full bg-white" />}
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-700">
          <button onClick={logout} className="w-full text-left text-slate-400 hover:text-white text-xs px-2 py-2 rounded-md hover:bg-slate-800 transition-colors">
            ← Sign Out
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="bg-white border-b border-slate-100 shadow-sm px-4 lg:px-6 py-3.5 flex items-center gap-3">
          <button onClick={() => setSidebarOpen(!sidebarOpen)} className="lg:hidden p-2 rounded-lg text-slate-500 hover:bg-slate-100">
            <Menu className="w-5 h-5" />
          </button>
          <p className="text-sm font-semibold text-slate-700 flex-1">
            {NAV.find(n => n.id === page)?.label}
          </p>
          {user && (
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white text-xs font-bold">{user.initials}</div>
              <div className="hidden sm:block">
                <p className="text-xs font-semibold text-slate-700">{user.name}</p>
                <p className="text-[10px] text-slate-400">Employee</p>
              </div>
            </div>
          )}
        </header>

        <main className="flex-1 overflow-y-auto">
          <div className="max-w-4xl mx-auto px-4 lg:px-6 py-6">
            {renderPage()}
          </div>
        </main>
      </div>
    </div>
  );
}
