import { useState, useEffect } from "react";
import { useNavigate } from "react-router";
import { useAuth, ROLE_LANDING, type UserRole } from "../../context/AuthContext";
import { Building2, Eye, EyeOff, ArrowRight } from "lucide-react";

// ── Role configs (light theme) ────────────────────────────────────────────────
const ROLES: {
  id: UserRole;
  label: string;
  tagline: string;
  icon: string;
  demo: { email: string; password: string };
  accent: string;         // tailwind bg colour class for selected tab + button
  accentLight: string;    // light tint for pill/icon bg
  accentText: string;     // text colour for accent
  borderActive: string;   // border on active tab
  dot: string;            // dot colour
}[] = [
  {
    id: "admin",
    label: "Admin",
    tagline: "Master control & full system access",
    icon: "⬡",
    demo: { email: "admin@facilipro.com", password: "FaciliPro@2026" },
    accent: "bg-slate-900",
    accentLight: "bg-slate-100",
    accentText: "text-slate-900",
    borderActive: "border-slate-900",
    dot: "bg-slate-900",
  },
  {
    id: "manager",
    label: "Manager",
    tagline: "Site operations & team management",
    icon: "◉",
    demo: { email: "manager@facilipro.com", password: "FaciliPro@2026" },
    accent: "bg-blue-600",
    accentLight: "bg-blue-50",
    accentText: "text-blue-700",
    borderActive: "border-blue-600",
    dot: "bg-blue-500",
  },
  {
    id: "employee",
    label: "Employee",
    tagline: "Field attendance & work orders",
    icon: "⬟",
    demo: { email: "employee@facilipro.com", password: "FaciliPro@2026" },
    accent: "bg-emerald-600",
    accentLight: "bg-emerald-50",
    accentText: "text-emerald-700",
    borderActive: "border-emerald-600",
    dot: "bg-emerald-500",
  },
  {
    id: "client",
    label: "Client",
    tagline: "Service requests & billing",
    icon: "⬠",
    demo: { email: "client@facilipro.com", password: "FaciliPro@2026" },
    accent: "bg-amber-500",
    accentLight: "bg-amber-50",
    accentText: "text-amber-700",
    borderActive: "border-amber-500",
    dot: "bg-amber-400",
  },
];

export function Login() {
  const navigate = useNavigate();
  const { login, isAuthenticated, user } = useAuth();
  const [active, setActive] = useState<UserRole>("admin");
  const [email, setEmail] = useState("admin@facilipro.com");
  const [password, setPassword] = useState("FaciliPro@2026");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [mounted, setMounted] = useState(false);

  const cfg = ROLES.find(r => r.id === active)!;

  useEffect(() => {
    setMounted(true);
    if (isAuthenticated && user) navigate(ROLE_LANDING[user.role], { replace: true });
  }, []);

  function pickRole(role: UserRole) {
    setActive(role);
    setError("");
    const r = ROLES.find(x => x.id === role)!;
    setEmail(r.demo.email);
    setPassword(r.demo.password);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setLoading(true);
    try {
      const role = await login(email, password);
      navigate(ROLE_LANDING[role], { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed. Please check your credentials.");
    } finally { setLoading(false); }
  }

  return (
    <div
      className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100 flex flex-col lg:flex-row"
      style={{ fontFamily: "'DM Sans', 'Segoe UI', sans-serif" }}
    >
      {/* ── Left panel (branding) ── */}
      <div className="hidden lg:flex flex-col justify-between w-[420px] shrink-0 bg-slate-900 text-white p-12">
        <div>
          {/* Logo */}
          <div className="flex items-center gap-3 mb-16">
            <div className="w-10 h-10 rounded-xl bg-amber-400 flex items-center justify-center">
              <Building2 className="w-5 h-5 text-slate-900" />
            </div>
            <div>
              <p className="font-black text-lg tracking-tight">FaciliPro</p>
              <p className="text-slate-400 text-xs">Facility Management</p>
            </div>
          </div>

          {/* Headlines */}
          <h1 className="text-4xl font-black leading-tight mb-4">
            One platform.<br />
            Four portals.<br />
            <span className="text-amber-400">Total control.</span>
          </h1>
          <p className="text-slate-400 text-sm leading-relaxed">
            Manage employees, clients, sites, service requests, attendance, payroll and inventory — all from a single system built for modern facilities.
          </p>

          {/* Role pills */}
          <div className="mt-10 space-y-3">
            {ROLES.map(r => (
              <div key={r.id} className="flex items-center gap-3">
                <div className={`w-2 h-2 rounded-full ${r.dot}`} />
                <span className="text-sm font-semibold text-slate-300">{r.label}</span>
                <span className="text-xs text-slate-500">— {r.tagline}</span>
              </div>
            ))}
          </div>
        </div>

        <p className="text-slate-600 text-xs">© 2026 FaciliPro · All rights reserved</p>
      </div>

      {/* ── Right panel (form) ── */}
      <div className="flex-1 flex flex-col items-center justify-center p-6 lg:p-12">
        {/* Mobile logo */}
        <div className="flex lg:hidden items-center gap-2.5 mb-8">
          <div className="w-9 h-9 rounded-xl bg-slate-900 flex items-center justify-center">
            <Building2 className="w-5 h-5 text-amber-400" />
          </div>
          <span className="font-black text-xl text-slate-900">FaciliPro</span>
        </div>

        <div
          className="w-full max-w-md"
          style={{
            opacity: mounted ? 1 : 0,
            transform: mounted ? "translateY(0)" : "translateY(16px)",
            transition: "opacity 0.4s ease, transform 0.4s ease",
          }}
        >
          {/* Welcome */}
          <div className="mb-7">
            <h2 className="text-2xl font-black text-slate-900">Welcome back</h2>
            <p className="text-slate-500 text-sm mt-1">Sign in to your portal below</p>
          </div>

          {/* Role tabs */}
          <div className="grid grid-cols-4 gap-1.5 mb-6 bg-slate-100 p-1.5 rounded-xl">
            {ROLES.map(r => (
              <button
                key={r.id}
                onClick={() => pickRole(r.id)}
                className={`flex flex-col items-center gap-1 py-2.5 px-1 rounded-lg transition-all duration-200 ${
                  active === r.id
                    ? "bg-white shadow-sm " + r.accentText
                    : "text-slate-400 hover:text-slate-600"
                }`}
              >
                <span className="text-base leading-none">{r.icon}</span>
                <span className="text-[10px] font-bold uppercase tracking-wider leading-none">{r.label}</span>
              </button>
            ))}
          </div>

          {/* Tagline strip */}
          <div className={`flex items-center gap-2.5 px-4 py-2.5 rounded-xl mb-6 ${cfg.accentLight}`}>
            <div className={`w-2 h-2 rounded-full ${cfg.dot} shrink-0`} />
            <p className={`text-xs font-semibold ${cfg.accentText}`}>{cfg.tagline}</p>
          </div>

          {/* Form */}
          <form onSubmit={submit} className="space-y-4">
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-xs px-4 py-3 rounded-xl">
                {error}
              </div>
            )}

            {/* Email */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Email Address</label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
                autoComplete="email"
                placeholder="you@example.com"
                className="w-full px-4 py-3 bg-white border-2 border-slate-200 rounded-xl text-sm text-slate-800 placeholder-slate-300 focus:outline-none focus:border-slate-400 transition-colors"
              />
            </div>

            {/* Password */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Password</label>
              <div className="relative">
                <input
                  type={showPw ? "text" : "password"}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                  placeholder="••••••••"
                  className="w-full px-4 py-3 pr-12 bg-white border-2 border-slate-200 rounded-xl text-sm text-slate-800 placeholder-slate-300 focus:outline-none focus:border-slate-400 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPw(!showPw)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Submit */}
            <button
              type="submit"
              disabled={loading}
              className={`w-full flex items-center justify-center gap-2 py-3.5 rounded-xl font-bold text-sm transition-all duration-200 mt-2 disabled:opacity-60 disabled:cursor-not-allowed text-white active:scale-[0.98] ${cfg.accent} hover:opacity-90`}
            >
              {loading ? (
                <div className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
              ) : (
                <>Sign in as {cfg.label} <ArrowRight className="w-4 h-4" /></>
              )}
            </button>
          </form>

          {/* Demo credentials */}
          <div className="mt-6 p-4 bg-slate-50 border border-slate-200 rounded-xl">
            <div className="flex items-center justify-between mb-2">
              <p className="text-[10px] uppercase tracking-widest font-bold text-slate-400">Demo Credentials</p>
              <button
                onClick={() => { setEmail(cfg.demo.email); setPassword(cfg.demo.password); }}
                className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg transition-colors ${cfg.accentLight} ${cfg.accentText}`}
              >
                Auto-fill
              </button>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-slate-600 font-mono">
                <span className="text-slate-400">email  </span>{cfg.demo.email}
              </p>
              <p className="text-xs text-slate-600 font-mono">
                <span className="text-slate-400">pass   </span>FaciliPro@2026
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5 mt-3">
              {ROLES.map(r => (
                <button
                  key={r.id}
                  onClick={() => pickRole(r.id)}
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border transition-all ${
                    active === r.id
                      ? `${r.accentLight} ${r.accentText} border-transparent`
                      : "bg-white text-slate-400 border-slate-200 hover:border-slate-300"
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
