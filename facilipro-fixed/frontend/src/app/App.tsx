import { BrowserRouter, Routes, Route, Navigate } from "react-router";
import { useAuth } from "../context/AuthContext";
import { ROLE_LANDING } from "../context/AuthContext";
import { Login } from "./pages/Login";
import { DashboardLayout } from "./layouts/DashboardLayout";
import { Overview } from "./pages/dashboard/Overview";
import { Employees } from "./pages/dashboard/Employees";
import { Attendance } from "./pages/dashboard/Attendance";
import { DashboardClients } from "./pages/dashboard/Clients";
import { ServiceRequests } from "./pages/dashboard/ServiceRequests";
import { WorkOrders } from "./pages/dashboard/WorkOrders";
import { Inventory } from "./pages/dashboard/Inventory";
import { Invoices } from "./pages/dashboard/Invoices";
import { Salary } from "./pages/dashboard/Salary";
import { OfferLetters } from "./pages/dashboard/OfferLetters";
import { SupportContacts } from "./pages/dashboard/SupportContacts";
import { Settings } from "./pages/dashboard/Settings";
import { Reports } from "./pages/dashboard/reports/Reports";
import { EmployeePortal } from "./pages/employee/EmployeePortal";
import { ManagerPortal } from "./pages/manager/ManagerPortal";
import { ClientPortal } from "./pages/client/ClientPortal";

function AuthGuard({ children, allow }: { children: React.ReactNode; allow: string[] }) {
  const { user, isAuthenticated } = useAuth();
  if (!isAuthenticated || !user) return <Navigate to="/login" replace />;
  if (!allow.includes(user.role)) return <Navigate to={ROLE_LANDING[user.role]} replace />;
  return <>{children}</>;
}

function Placeholder({ title }: { title: string }) {
  return <div className="flex items-center justify-center h-64"><p className="text-slate-400 text-lg">{title} — coming soon</p></div>;
}

function RootRedirect() {
  const { user, isAuthenticated } = useAuth();
  if (isAuthenticated && user) return <Navigate to={ROLE_LANDING[user.role]} replace />;
  return <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<RootRedirect />} />
        <Route path="/login" element={<Login />} />

        {/* Admin portal */}
        <Route path="/admin" element={<AuthGuard allow={["admin"]}><DashboardLayout /></AuthGuard>}>
          <Route index element={<Overview />} />
          <Route path="employees" element={<Employees />} />
          <Route path="attendance" element={<Attendance />} />
          <Route path="clients" element={<DashboardClients />} />
          <Route path="service-requests" element={<ServiceRequests />} />
          <Route path="work-orders" element={<WorkOrders />} />
          <Route path="inventory" element={<Inventory />} />
          <Route path="invoices" element={<Invoices />} />
          <Route path="salary" element={<Salary />} />
          <Route path="offer-letters" element={<OfferLetters />} />
          <Route path="reports" element={<Reports />} />
          <Route path="support" element={<SupportContacts />} />
          <Route path="settings" element={<Settings />} />
        </Route>

        {/* Manager portal */}
        <Route path="/manager/*" element={<AuthGuard allow={["manager", "admin"]}><ManagerPortal /></AuthGuard>} />

        {/* Employee portal */}
        <Route path="/employee/*" element={<AuthGuard allow={["employee", "admin"]}><EmployeePortal /></AuthGuard>} />

        {/* Client portal */}
        <Route path="/client/*" element={<AuthGuard allow={["client", "admin"]}><ClientPortal /></AuthGuard>} />

        {/* Legacy redirects */}
        <Route path="/dashboard/*" element={<Navigate to="/admin" replace />} />

        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
