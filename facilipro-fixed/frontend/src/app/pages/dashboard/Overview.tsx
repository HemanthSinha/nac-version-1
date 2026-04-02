import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import {
  Users, Wrench, ClipboardList, AlertTriangle,
  DollarSign, TrendingUp, Building2, Package,
  ChevronRight, CheckCircle2, Clock, XCircle
} from "lucide-react";
import { dashboardApi } from "../../../services/api";

interface Summary {
  employees: { total: string; active: string };
  serviceRequests: { total: string; pending: string; in_progress: string };
  workOrders: { total: string };
  inventoryAlerts: { alerts: string };
  revenue: { paid_revenue: string; pending_revenue: string; overdue_revenue: string };
}

const Rs = (n: number) => `₹${n.toLocaleString("en-IN")}`;

function StatCard({
  label, value, sub, icon: Icon, color, href, navigate,
}: {
  label: string; value: string | number; sub: string;
  icon: React.ElementType; color: string; href?: string;
  navigate: ReturnType<typeof useNavigate>;
}) {
  return (
    <div
      onClick={() => href && navigate(href)}
      className={`bg-white rounded-xl p-5 border border-slate-200 shadow-sm transition-all ${href ? "cursor-pointer hover:shadow-md hover:-translate-y-0.5" : ""}`}
    >
      <div className="flex items-start justify-between mb-3">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${color}`}>
          <Icon className="w-5 h-5" />
        </div>
        {href && <ChevronRight className="w-4 h-4 text-slate-300 mt-1" />}
      </div>
      <p className="text-2xl font-bold text-slate-900 leading-tight">{value}</p>
      <p className="text-slate-600 text-sm font-medium mt-0.5">{label}</p>
      <p className="text-slate-400 text-xs mt-1">{sub}</p>
    </div>
  );
}

export function Overview() {
  const navigate = useNavigate();
  const [s, setS] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    dashboardApi.summary()
      .then(d => setS(d as Summary))
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return (
    <div className="flex items-center justify-center py-20">
      <div className="w-6 h-6 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  if (error) return (
    <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-700 text-sm">{error}</div>
  );

  const stats = [
    {
      label: "Total Employees", value: s?.employees.total ?? 0,
      sub: `${s?.employees.active ?? 0} active`,
      icon: Users, color: "bg-blue-50 text-blue-700", href: "/admin/employees",
    },
    {
      label: "Service Requests", value: s?.serviceRequests.total ?? 0,
      sub: `${s?.serviceRequests.pending ?? 0} pending`,
      icon: ClipboardList, color: "bg-purple-50 text-purple-700", href: "/admin/service-requests",
    },
    {
      label: "Work Orders", value: s?.workOrders.total ?? 0,
      sub: `${s?.serviceRequests.in_progress ?? 0} in progress`,
      icon: Wrench, color: "bg-yellow-50 text-yellow-700", href: "/admin/work-orders",
    },
    {
      label: "Inventory Alerts", value: s?.inventoryAlerts.alerts ?? 0,
      sub: "items need restocking",
      icon: AlertTriangle, color: "bg-red-50 text-red-700", href: "/admin/inventory",
    },
    {
      label: "Revenue Collected", value: Rs(Number(s?.revenue.paid_revenue ?? 0)),
      sub: "paid invoices",
      icon: DollarSign, color: "bg-emerald-50 text-emerald-700", href: "/admin/invoices",
    },
    {
      label: "Pending Revenue", value: Rs(Number(s?.revenue.pending_revenue ?? 0)),
      sub: `${Rs(Number(s?.revenue.overdue_revenue ?? 0))} overdue`,
      icon: TrendingUp, color: "bg-orange-50 text-orange-700", href: "/admin/invoices",
    },
  ];

  const quickLinks = [
    { label: "Employees",        icon: Users,        href: "/admin/employees",        desc: "Manage your team" },
    { label: "Clients",          icon: Building2,    href: "/admin/clients",          desc: "Site contracts" },
    { label: "Attendance",       icon: Clock,        href: "/admin/attendance",       desc: "Daily records" },
    { label: "Inventory",        icon: Package,      href: "/admin/inventory",        desc: "Stock levels" },
    { label: "Salary",           icon: DollarSign,   href: "/admin/salary",           desc: "Payroll management" },
    { label: "Offer Letters",    icon: CheckCircle2, href: "/admin/offer-letters",    desc: "HR documents" },
    { label: "Support Contacts", icon: XCircle,      href: "/admin/support",          desc: "Key contacts" },
    { label: "Settings",         icon: AlertTriangle,href: "/admin/settings",         desc: "Configure lists" },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold text-slate-900">Dashboard</h1>
        <p className="text-slate-500 text-sm">FaciliPro — Master control overview</p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        {stats.map(card => (
          <StatCard key={card.label} {...card} navigate={navigate} />
        ))}
      </div>

      {/* Quick navigation */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="text-sm font-bold text-slate-800">Quick Navigation</h2>
          <p className="text-xs text-slate-400 mt-0.5">Jump to any section</p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4">
          {quickLinks.map((link, i) => (
            <button
              key={link.label}
              onClick={() => navigate(link.href)}
              className={`flex items-center gap-3 px-5 py-4 hover:bg-amber-50 transition-colors text-left border-slate-50 ${
                i % 4 !== 3 ? "border-r" : ""
              } ${i < quickLinks.length - 4 ? "border-b" : ""}`}
            >
              <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                <link.icon className="w-4 h-4 text-slate-600" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-800 truncate">{link.label}</p>
                <p className="text-[10px] text-slate-400 truncate">{link.desc}</p>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* System status */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-xs font-semibold text-slate-700">System Status</span>
          </div>
          <p className="text-sm font-bold text-emerald-600">All Systems Operational</p>
          <p className="text-xs text-slate-400 mt-1">API · Database · Services</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Roles Active</p>
          <div className="flex flex-wrap gap-1.5">
            {["Admin","Manager","Employee","Client"].map(r => (
              <span key={r} className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{r}</span>
            ))}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Today</p>
          <p className="text-sm font-bold text-slate-800">
            {new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
          </p>
        </div>
      </div>
    </div>
  );
}
