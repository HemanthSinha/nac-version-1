import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import {
  Building2, LayoutDashboard, Users, ClipboardList, Wrench,
  Package, UserCheck, FileText, DollarSign, Mail,
  BarChart2, HeadphonesIcon, ChevronLeft, ChevronRight,
  CalendarClock, LogOut, Shield, Settings2
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";

const menuItems = [
  { icon: LayoutDashboard, label: "Dashboard",        href: "/admin" },
  { icon: Users,           label: "Employees",         href: "/admin/employees" },
  { icon: CalendarClock,   label: "Attendance",        href: "/admin/attendance" },
  { icon: UserCheck,       label: "Clients",           href: "/admin/clients" },
  { icon: ClipboardList,   label: "Service Requests",  href: "/admin/service-requests" },
  { icon: Wrench,          label: "Work Orders",       href: "/admin/work-orders" },
  { icon: Package,         label: "Inventory",         href: "/admin/inventory" },
  { icon: FileText,        label: "Invoices",          href: "/admin/invoices" },
  { icon: DollarSign,      label: "Salary",            href: "/admin/salary" },
  { icon: Mail,            label: "Offer Letters",     href: "/admin/offer-letters" },
  { icon: BarChart2,       label: "Reports",           href: "/admin/reports" },
  { icon: HeadphonesIcon,  label: "Support",           href: "/admin/support" },
  { icon: Settings2,       label: "Settings",          href: "/admin/settings" },
];

export function DashboardSidebar() {
  const [collapsed, setCollapsed] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  function doLogout() { logout(); navigate("/login", { replace: true }); }

  return (
    <aside className={`bg-[#09090b] text-white flex flex-col transition-all duration-300 shrink-0 min-h-screen ${collapsed ? "w-16" : "w-60"}`}>
      {/* Logo */}
      <div className={`flex items-center gap-2.5 px-4 py-4 border-b border-white/10 ${collapsed ? "justify-center" : ""}`}>
        <div className="w-8 h-8 rounded-lg bg-amber-500 flex items-center justify-center shrink-0">
          <Shield className="w-4 h-4 text-black" />
        </div>
        {!collapsed && (
          <div>
            <span className="block text-white font-bold text-sm leading-tight">FaciliPro</span>
            <span className="block text-[10px] text-amber-400 uppercase tracking-widest">Admin</span>
          </div>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 px-2 py-3 space-y-0.5 overflow-y-auto">
        {menuItems.map((item) => {
          const isActive = location.pathname === item.href || (item.href !== "/admin" && location.pathname.startsWith(item.href));
          return (
            <Link key={item.href} to={item.href}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                isActive ? "bg-amber-500/20 text-amber-300 border border-amber-500/30" : "text-slate-400 hover:text-white hover:bg-white/5"
              } ${collapsed ? "justify-center" : ""}`}
              title={collapsed ? item.label : undefined}
            >
              <item.icon className="w-4 h-4 shrink-0" />
              {!collapsed && item.label}
            </Link>
          );
        })}
      </nav>

      {/* User + collapse */}
      <div className="border-t border-white/10 px-2 py-3 space-y-1">
        {!collapsed && user && (
          <div className="flex items-center gap-2.5 px-3 mb-2">
            <div className="w-8 h-8 rounded-full bg-amber-600 flex items-center justify-center text-xs font-bold text-black shrink-0">{user.initials}</div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-white truncate">{user.name}</p>
              <p className="text-[10px] text-slate-400 truncate">{user.email}</p>
            </div>
          </div>
        )}
        <button onClick={doLogout} className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm text-slate-400 hover:text-white hover:bg-white/5 transition-all ${collapsed ? "justify-center" : ""}`}>
          <LogOut className="w-4 h-4" />
          {!collapsed && "Sign out"}
        </button>
        <button onClick={() => setCollapsed(!collapsed)} className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm text-slate-500 hover:text-white hover:bg-white/5 transition-all ${collapsed ? "justify-center" : ""}`}>
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <><ChevronLeft className="w-4 h-4" /><span>Collapse</span></>}
        </button>
      </div>
    </aside>
  );
}
