import { Bell, Search } from "lucide-react";
import { useAuth } from "../../context/AuthContext";

export function DashboardHeader() {
  const { user } = useAuth();
  return (
    <header className="bg-white border-b border-slate-200 px-6 py-3 flex items-center gap-4 sticky top-0 z-20">
      <div className="relative flex-1 max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input placeholder="Search…" className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400 bg-slate-50" />
      </div>
      <div className="flex items-center gap-3 ml-auto">
        <button className="p-2 rounded-lg hover:bg-slate-100 relative">
          <Bell className="w-4 h-4 text-slate-500" />
        </button>
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-amber-600 flex items-center justify-center text-xs font-bold text-black">{user?.initials}</div>
          <div className="hidden sm:block">
            <p className="text-xs font-semibold text-slate-800">{user?.name}</p>
            <p className="text-[10px] text-slate-400 capitalize">Admin</p>
          </div>
        </div>
      </div>
    </header>
  );
}
