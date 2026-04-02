import { Outlet } from "react-router";
import { DashboardSidebar } from "../components/DashboardSidebar";
import { DashboardHeader } from "../components/DashboardHeader";
import { ProtectedRoute } from "../components/ProtectedRoute";

export function DashboardLayout() {
  return (
    <ProtectedRoute>
      <div className="min-h-screen flex bg-slate-100">
        <DashboardSidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <DashboardHeader />
          <main className="flex-1 p-6 overflow-auto">
            <Outlet />
          </main>
        </div>
      </div>
    </ProtectedRoute>
  );
}
