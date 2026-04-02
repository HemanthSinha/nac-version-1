/**
 * FaciliPro – Client (Resident) Portal
 * Warm amber/bronze theme — apartment building feel
 */
import { useState, useEffect, useCallback, useMemo } from "react";
import {
  Home, ClipboardList, FileText, Users, LogOut, Menu, X,
  Plus, Star, Clock, CheckCircle2, AlertCircle, ChevronRight,
  Building2, RefreshCw, Send, Shield
} from "lucide-react";
import { useAuth } from "../../../context/AuthContext";
import { useSettings } from "../../../context/SettingsContext";
import { useNavigate } from "react-router";

const BASE = (import.meta as any).env?.VITE_API_URL || "http://localhost:5000/api";
const getToken = () => localStorage.getItem("facilipro_token");

async function apiFetch<T>(path: string, opts: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...opts,
    headers: { "Content-Type": "application/json", ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}), ...(opts.headers || {}) },
  });
  if (res.status === 401) { window.location.href = "/login"; throw new Error("Session expired"); }
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(d.error || `Request failed (${res.status})`);
  return d as T;
}

// ── Types ────────────────────────────────────────────────────────────────────
interface ClientProfile { id: string; name: string; building_type: string; total_units: number; site_address: string; status: string; manager_name: string | null; manager_email: string | null; contract_end: string | null; }
interface OverviewData { recentRequests: SR[]; recentInvoices: Invoice[]; assignedEmployees: Employee[]; stats: { total_requests: number; open_requests: number; completed_requests: number }; }
interface SR { id: string; service_type: string; status: string; priority: string; requested_date: string; description: string; estimated_completion: string | null; submitted_by_client: boolean; work_order_id: string | null; technician_name: string | null; progress: number | null; client_rating: number | null; }
interface Invoice { id: string; amount: number; status: string; invoice_date: string; due_date: string | null; service_description: string; }
interface Employee { id: string; name: string; department: string; role: string; employee_type: string; status: string; }

// SERVICE_TYPES and PRIORITIES loaded from settings context at component level

const Rs = (n: number) => `₹${Number(n).toLocaleString("en-IN")}`;
const statusColor: Record<string, string> = {
  Pending: "bg-yellow-100 text-yellow-700", Assigned: "bg-blue-100 text-blue-700",
  "In Progress": "bg-indigo-100 text-indigo-700", Completed: "bg-emerald-100 text-emerald-700",
  Cancelled: "bg-red-100 text-red-700", Paid: "bg-emerald-100 text-emerald-700", Overdue: "bg-red-100 text-red-700",
};
function Spinner() { return <div className="flex justify-center py-16"><div className="w-6 h-6 rounded-full border-2 border-amber-500 border-t-transparent animate-spin" /></div>; }

// ── Overview ─────────────────────────────────────────────────────────────────
function Overview({ profile }: { profile: ClientProfile | null }) {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    try { setLoading(true); setData(await apiFetch("/client/overview")); }
    catch { } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  if (loading) return <Spinner />;
  if (!data) return null;

  return (
    <div className="space-y-6">
      {/* Site header */}
      {profile && (
        <div className="bg-gradient-to-r from-amber-800 to-amber-900 rounded-2xl p-6 text-white">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
              <Building2 className="w-6 h-6 text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-xl font-bold">{profile.name}</h2>
              <p className="text-amber-200 text-sm mt-0.5">{profile.site_address || profile.building_type}</p>
              <div className="flex gap-3 mt-3 flex-wrap">
                <span className="text-xs bg-white/20 px-2.5 py-1 rounded-full">{profile.total_units} Units</span>
                <span className="text-xs bg-white/20 px-2.5 py-1 rounded-full">{profile.building_type}</span>
                {profile.manager_name && <span className="text-xs bg-white/20 px-2.5 py-1 rounded-full">Manager: {profile.manager_name}</span>}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: "Total Requests", v: data.stats.total_requests, icon: ClipboardList, c: "bg-amber-50 text-amber-700" },
          { label: "Open", v: data.stats.open_requests, icon: AlertCircle, c: "bg-orange-50 text-orange-700" },
          { label: "Completed", v: data.stats.completed_requests, icon: CheckCircle2, c: "bg-emerald-50 text-emerald-700" },
        ].map(s => (
          <div key={s.label} className="bg-white rounded-xl p-4 border border-stone-200 shadow-sm">
            <div className={`w-8 h-8 rounded-lg flex items-center justify-center mb-2 ${s.c}`}><s.icon className="w-4 h-4" /></div>
            <p className="text-2xl font-bold text-stone-900">{s.v}</p>
            <p className="text-xs text-stone-500">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Recent requests */}
      <div className="bg-white rounded-xl border border-stone-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-stone-100 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-stone-800">Recent Service Requests</h3>
        </div>
        {data.recentRequests.length === 0
          ? <p className="px-5 py-8 text-center text-stone-400 text-sm">No requests yet. Submit your first request!</p>
          : data.recentRequests.map(r => (
            <div key={r.id} className="px-5 py-3.5 border-t border-stone-50 flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-stone-800">{r.service_type}</p>
                <p className="text-xs text-stone-400">{r.id} · {new Date(r.requested_date).toLocaleDateString("en-GB")}</p>
                {r.technician_name && <p className="text-xs text-stone-400 mt-0.5">Assigned to: {r.technician_name}</p>}
              </div>
              {r.progress != null && r.progress > 0 && (
                <div className="w-16 h-1.5 bg-stone-100 rounded-full overflow-hidden shrink-0">
                  <div className="h-full bg-amber-500 rounded-full" style={{ width: `${r.progress}%` }} />
                </div>
              )}
              <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${statusColor[r.status] || "bg-stone-100 text-stone-600"}`}>{r.status}</span>
            </div>
          ))}
      </div>

      {/* Assigned employees */}
      {data.assignedEmployees.length > 0 && (
        <div className="bg-white rounded-xl border border-stone-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-stone-100"><h3 className="text-sm font-semibold text-stone-800">Your On-Site Team</h3></div>
          <div className="divide-y divide-stone-50">
            {data.assignedEmployees.map(e => (
              <div key={e.id} className="px-5 py-3.5 flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-amber-100 flex items-center justify-center text-amber-700 font-bold text-xs shrink-0">
                  {e.name.split(" ").map((n:string) => n[0]).join("").slice(0, 2).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-stone-800">{e.name}</p>
                  <p className="text-xs text-stone-400">{e.department} · {e.role}</p>
                </div>
                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${e.status === "Active" ? "bg-emerald-100 text-emerald-700" : "bg-stone-100 text-stone-500"}`}>{e.status}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent invoices */}
      {data.recentInvoices.length > 0 && (
        <div className="bg-white rounded-xl border border-stone-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-stone-100"><h3 className="text-sm font-semibold text-stone-800">Recent Invoices</h3></div>
          <div className="divide-y divide-stone-50">
            {data.recentInvoices.map(inv => (
              <div key={inv.id} className="px-5 py-3.5 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-stone-800 truncate">{inv.service_description || inv.id}</p>
                  <p className="text-xs text-stone-400">{new Date(inv.invoice_date).toLocaleDateString("en-GB")}{inv.due_date ? ` · Due ${new Date(inv.due_date).toLocaleDateString("en-GB")}` : ""}</p>
                </div>
                <p className="font-semibold text-stone-800 text-sm whitespace-nowrap">{Rs(inv.amount)}</p>
                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${statusColor[inv.status] || "bg-stone-100 text-stone-600"}`}>{inv.status}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Submit Request ────────────────────────────────────────────────────────────
function SubmitRequest({ onSuccess }: { onSuccess: () => void }) {
  const { settings } = useSettings();
  const SERVICE_TYPES = settings.service_types;
  const PRIORITIES = [...settings.priorities].reverse(); // Low → High visually
  const [serviceType, setServiceType] = useState(SERVICE_TYPES[0] || "Electrical");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("Medium");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setSubmitting(true);
    try {
      await apiFetch("/client/service-requests", { method: "POST", body: JSON.stringify({ service_type: serviceType, description, priority }) });
      setDone(true);
      setTimeout(onSuccess, 1500);
    } catch (err) { setError(err instanceof Error ? err.message : "Failed"); }
    finally { setSubmitting(false); }
  }

  if (done) return (
    <div className="flex flex-col items-center justify-center py-20 space-y-3">
      <div className="w-14 h-14 rounded-full bg-emerald-100 flex items-center justify-center">
        <CheckCircle2 className="w-7 h-7 text-emerald-600" />
      </div>
      <p className="text-lg font-bold text-stone-800">Request Submitted!</p>
      <p className="text-sm text-stone-500">Our team will respond shortly.</p>
    </div>
  );

  return (
    <div className="space-y-5">
      <div><h1 className="text-xl font-bold text-stone-900">Submit a Service Request</h1><p className="text-stone-500 text-sm">Describe the issue and our team will get right to it</p></div>
      <form onSubmit={submit} className="bg-white rounded-xl border border-stone-200 p-6 space-y-4 shadow-sm">
        {error && <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}
        <div>
          <label className="block text-xs font-medium text-stone-700 mb-1.5">Service Type</label>
          <select value={serviceType} onChange={e => setServiceType(e.target.value)} className="w-full px-3 py-2.5 rounded-lg border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400 bg-white">
            {SERVICE_TYPES.map(s => <option key={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-stone-700 mb-1.5">Priority</label>
          <div className="flex gap-2">
            {PRIORITIES.map(p => (
              <button key={p} type="button" onClick={() => setPriority(p)}
                className={`flex-1 py-2 rounded-lg text-xs font-semibold border transition-all ${priority === p ? (p === "High" ? "bg-red-500 text-white border-red-500" : p === "Medium" ? "bg-amber-500 text-white border-amber-500" : "bg-stone-500 text-white border-stone-500") : "border-stone-200 text-stone-500 hover:border-stone-300"}`}>
                {p}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-stone-700 mb-1.5">Description</label>
          <textarea value={description} onChange={e => setDescription(e.target.value)} required rows={4}
            placeholder="Describe the issue in detail…"
            className="w-full px-3 py-2.5 rounded-lg border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400 resize-none" />
        </div>
        <button type="submit" disabled={submitting || !description.trim()}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-amber-700 text-white font-semibold text-sm hover:bg-amber-800 disabled:opacity-50 transition-colors">
          <Send className="w-4 h-4" />
          {submitting ? "Submitting…" : "Submit Request"}
        </button>
      </form>
    </div>
  );
}

// ── My Requests ───────────────────────────────────────────────────────────────
function MyRequests({ onNew }: { onNew: () => void }) {
  const [requests, setRequests] = useState<SR[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("All");
  const [feedbackId, setFeedbackId] = useState<string | null>(null);
  const [rating, setRating] = useState(5);
  const [feedback, setFeedback] = useState("");

  const load = useCallback(async () => {
    try { setLoading(true); setRequests(await apiFetch<SR[]>("/client/service-requests")); }
    catch { } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => filter === "All" ? requests : requests.filter(r => r.status === filter), [requests, filter]);

  async function submitFeedback(id: string) {
    try { await apiFetch(`/client/service-requests/${id}/feedback`, { method: "POST", body: JSON.stringify({ rating, feedback }) }); setFeedbackId(null); await load(); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); }
  }

  if (loading) return <Spinner />;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div><h1 className="text-xl font-bold text-stone-900">My Requests</h1><p className="text-stone-500 text-sm">{requests.length} total requests</p></div>
        <button onClick={onNew} className="flex items-center gap-2 px-4 py-2 bg-amber-700 text-white rounded-xl text-sm font-semibold hover:bg-amber-800">
          <Plus className="w-4 h-4" /> New Request
        </button>
      </div>

      <div className="flex gap-2 flex-wrap">
        {["All","Pending","Assigned","In Progress","Completed"].map(s => (
          <button key={s} onClick={() => setFilter(s)} className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${filter === s ? "bg-amber-700 text-white border-amber-700" : "border-stone-200 text-stone-600 hover:border-amber-300"}`}>{s}</button>
        ))}
      </div>

      <div className="space-y-3">
        {filtered.length === 0
          ? <div className="bg-white rounded-xl border border-stone-200 p-10 text-center text-stone-400 text-sm">No requests found.</div>
          : filtered.map(r => (
            <div key={r.id} className="bg-white rounded-xl border border-stone-200 p-5 shadow-sm">
              <div className="flex items-start gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className="font-semibold text-stone-800 text-sm">{r.service_type}</span>
                    <span className="text-[10px] font-mono text-stone-400">{r.id}</span>
                    {r.submitted_by_client && <span className="text-[10px] bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded font-semibold">You submitted this</span>}
                  </div>
                  <p className="text-xs text-stone-500 mt-1 line-clamp-2">{r.description}</p>
                  {r.technician_name && <p className="text-xs text-stone-400 mt-1">👷 {r.technician_name}</p>}
                  {r.estimated_completion && <p className="text-xs text-stone-400 mt-1">📅 Est. completion: {new Date(r.estimated_completion).toLocaleDateString("en-GB")}</p>}
                </div>
                <div className="flex flex-col items-end gap-2 shrink-0">
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${statusColor[r.status] || "bg-stone-100 text-stone-600"}`}>{r.status}</span>
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${r.priority === "High" ? "bg-red-100 text-red-700" : r.priority === "Medium" ? "bg-yellow-100 text-yellow-700" : "bg-stone-100 text-stone-500"}`}>{r.priority}</span>
                </div>
              </div>

              {r.progress != null && r.progress > 0 && (
                <div className="mt-3">
                  <div className="flex justify-between mb-1"><span className="text-[10px] text-stone-400">Progress</span><span className="text-[10px] font-semibold text-stone-700">{r.progress}%</span></div>
                  <div className="h-1.5 bg-stone-100 rounded-full overflow-hidden"><div className="h-full bg-amber-500 rounded-full" style={{ width: `${r.progress}%` }} /></div>
                </div>
              )}

              {r.status === "Completed" && !r.client_rating && (
                feedbackId === r.id
                  ? <div className="mt-3 pt-3 border-t border-stone-100 space-y-2">
                      <div className="flex gap-1">{[1,2,3,4,5].map(n => <button key={n} onClick={() => setRating(n)} className="text-xl">{n <= rating ? "★" : "☆"}</button>)}</div>
                      <textarea value={feedback} onChange={e => setFeedback(e.target.value)} placeholder="Share your experience…" rows={2} className="w-full text-xs border border-stone-200 rounded-lg px-3 py-2 focus:outline-none resize-none" />
                      <div className="flex gap-2">
                        <button onClick={() => submitFeedback(r.id)} className="px-3 py-1.5 bg-amber-700 text-white text-xs rounded-lg font-semibold">Submit</button>
                        <button onClick={() => setFeedbackId(null)} className="px-3 py-1.5 border border-stone-200 text-stone-500 text-xs rounded-lg">Cancel</button>
                      </div>
                    </div>
                  : <button onClick={() => setFeedbackId(r.id)} className="mt-3 text-xs text-amber-700 font-semibold flex items-center gap-1"><Star className="w-3.5 h-3.5" /> Rate this service</button>
              )}
              {r.client_rating && (
                <p className="mt-2 text-xs text-stone-400">Your rating: {"★".repeat(r.client_rating)}{"☆".repeat(5 - r.client_rating)}</p>
              )}
            </div>
          ))}
      </div>
    </div>
  );
}

// ── Invoices ──────────────────────────────────────────────────────────────────
function Invoices() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    try { setLoading(true); setInvoices(await apiFetch<Invoice[]>("/client/invoices")); }
    catch { } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  if (loading) return <Spinner />;
  const total = invoices.reduce((s, i) => s + parseFloat(String(i.amount)), 0);
  const paid = invoices.filter(i => i.status === "Paid").reduce((s, i) => s + parseFloat(String(i.amount)), 0);
  const pending = invoices.filter(i => i.status === "Pending" || i.status === "Overdue").reduce((s, i) => s + parseFloat(String(i.amount)), 0);

  return (
    <div className="space-y-5">
      <div><h1 className="text-xl font-bold text-stone-900">Invoices & Payments</h1><p className="text-stone-500 text-sm">Your billing history</p></div>
      <div className="grid grid-cols-3 gap-4">
        {[{ label: "Total Billed", v: total, c: "text-stone-800" }, { label: "Paid", v: paid, c: "text-emerald-700" }, { label: "Pending", v: pending, c: "text-red-600" }].map(s => (
          <div key={s.label} className="bg-white rounded-xl border border-stone-200 p-4 shadow-sm">
            <p className={`text-xl font-bold ${s.c}`}>{Rs(s.v)}</p>
            <p className="text-xs text-stone-400 mt-0.5">{s.label}</p>
          </div>
        ))}
      </div>
      <div className="bg-white rounded-xl border border-stone-200 overflow-hidden">
        <table className="w-full text-xs">
          <thead className="bg-stone-50"><tr>{["Invoice","Description","Amount","Due Date","Status"].map(h => <th key={h} className="text-left px-4 py-3 text-stone-400 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
          <tbody>
            {invoices.length === 0
              ? <tr><td colSpan={5} className="px-4 py-10 text-center text-stone-400">No invoices yet.</td></tr>
              : invoices.map(inv => (
                <tr key={inv.id} className="border-t border-stone-50 hover:bg-stone-50">
                  <td className="px-4 py-3 font-mono text-stone-600">{inv.id}</td>
                  <td className="px-4 py-3 text-stone-700 max-w-[200px] truncate">{inv.service_description || "—"}</td>
                  <td className="px-4 py-3 font-semibold text-stone-800">{Rs(inv.amount)}</td>
                  <td className="px-4 py-3 text-stone-400">{inv.due_date ? new Date(inv.due_date).toLocaleDateString("en-GB") : "—"}</td>
                  <td className="px-4 py-3"><span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${statusColor[inv.status] || "bg-stone-100 text-stone-600"}`}>{inv.status}</span></td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
//  ROOT
// ════════════════════════════════════════════════════════════════════════════
const NAV = [
  { id: "overview", label: "Home", icon: Home },
  { id: "new-request", label: "New Request", icon: Plus },
  { id: "requests", label: "My Requests", icon: ClipboardList },
  { id: "invoices", label: "Invoices", icon: FileText },
  { id: "team", label: "My Team", icon: Users },
];

export function ClientPortal() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [page, setPage] = useState("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profile, setProfile] = useState<ClientProfile | null>(null);

  useEffect(() => {
    if (!user || user.role !== "client") { navigate("/login", { replace: true }); return; }
    apiFetch<ClientProfile>("/client/me").then(setProfile).catch(() => {});
  }, [user]);

  function doLogout() { logout(); navigate("/login", { replace: true }); }

  const PageContent = () => {
    if (page === "overview") return <Overview profile={profile} />;
    if (page === "new-request") return <SubmitRequest onSuccess={() => setPage("requests")} />;
    if (page === "requests") return <MyRequests onNew={() => setPage("new-request")} />;
    if (page === "invoices") return <Invoices />;
    if (page === "team") return <TeamPage />;
    return null;
  };

  return (
    <div className="min-h-screen flex" style={{ background: "#f5f0e8", fontFamily: "'DM Sans', 'Segoe UI', sans-serif" }}>
      {/* Sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-40 w-60 bg-[#1a1209] text-white flex flex-col transition-transform duration-300 ${sidebarOpen ? "translate-x-0" : "-translate-x-full"} lg:relative lg:translate-x-0 lg:shrink-0`}>
        <div className="flex items-center gap-2.5 px-5 py-5 border-b border-amber-900/30">
          <div className="w-8 h-8 rounded-lg bg-amber-600 flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4 text-white" />
          </div>
          <div><p className="font-bold text-sm text-amber-50">{profile?.name || "FaciliPro"}</p><p className="text-[10px] text-amber-400 uppercase tracking-widest">Resident Portal</p></div>
        </div>
        <nav className="flex-1 px-3 py-4 space-y-1">
          {NAV.map(item => (
            <button key={item.id} onClick={() => { setPage(item.id); setSidebarOpen(false); }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${page === item.id ? "bg-amber-700/30 text-amber-300 border border-amber-600/30" : "text-amber-200/60 hover:text-amber-100 hover:bg-white/5"}`}>
              <item.icon className="w-4 h-4" />
              {item.label}
            </button>
          ))}
        </nav>
        <div className="px-3 py-4 border-t border-amber-900/30">
          <div className="flex items-center gap-2.5 px-3 mb-3">
            <div className="w-8 h-8 rounded-full bg-amber-700 flex items-center justify-center text-xs font-bold text-white">{user?.initials}</div>
            <div className="min-w-0"><p className="text-sm font-medium text-amber-50 truncate">{user?.name}</p><p className="text-[10px] text-amber-400 truncate">{user?.email}</p></div>
          </div>
          <button onClick={doLogout} className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-sm text-amber-300/60 hover:text-amber-200 hover:bg-white/5 transition-all">
            <LogOut className="w-4 h-4" /> Sign out
          </button>
        </div>
      </aside>

      {sidebarOpen && <div className="fixed inset-0 bg-black/50 z-30 lg:hidden" onClick={() => setSidebarOpen(false)} />}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-stone-200 px-5 py-3 flex items-center gap-3 sticky top-0 z-20 shadow-sm">
          <button className="lg:hidden p-2 rounded-lg hover:bg-stone-100" onClick={() => setSidebarOpen(!sidebarOpen)}>
            {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <div className="flex-1"><p className="text-sm font-semibold text-stone-800">{NAV.find(n => n.id === page)?.label ?? "Portal"}</p></div>
          <button onClick={() => setPage("new-request")} className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-700 text-white rounded-lg text-xs font-semibold hover:bg-amber-800 transition-colors">
            <Plus className="w-3.5 h-3.5" /> Request
          </button>
        </header>
        <main className="flex-1 p-5 overflow-auto max-w-2xl mx-auto w-full"><PageContent /></main>
      </div>
    </div>
  );
}

function TeamPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => { try { setLoading(true); setEmployees(await apiFetch<Employee[]>("/client/employees")); } catch {} finally { setLoading(false); } }, []);
  useEffect(() => { load(); }, [load]);
  if (loading) return <Spinner />;
  return (
    <div className="space-y-5">
      <div><h1 className="text-xl font-bold text-stone-900">Your On-Site Team</h1><p className="text-stone-500 text-sm">{employees.length} employees assigned to your site</p></div>
      {employees.length === 0
        ? <div className="bg-white rounded-xl border border-stone-200 p-10 text-center text-stone-400 text-sm">No employees assigned yet.</div>
        : <div className="grid sm:grid-cols-2 gap-4">
            {employees.map(e => (
              <div key={e.id} className="bg-white rounded-xl border border-stone-200 p-5 shadow-sm flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center text-amber-700 font-bold text-sm shrink-0">
                  {e.name.split(" ").map((n:string) => n[0]).join("").slice(0,2).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-stone-800 truncate">{e.name}</p>
                  <p className="text-xs text-stone-500">{e.department} · {e.role}</p>
                  <div className="flex gap-2 mt-1.5">
                    <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${e.employee_type === "designated" ? "bg-purple-100 text-purple-700" : "bg-stone-100 text-stone-500"}`}>{e.employee_type}</span>
                    <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${e.status === "Active" ? "bg-emerald-100 text-emerald-700" : "bg-stone-100 text-stone-500"}`}>{e.status}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>}
    </div>
  );
}
