// ─── Employee Self-Service API ─────────────────────────────────────────────
// Add this block to the existing src/services/api.ts file.
// These endpoints are mounted at /api/employee/* and are scoped
// to the currently logged-in technician/employee.

export interface MyAttendanceRecord {
  id: number;
  date: string;
  check_in: string | null;
  check_out: string | null;
  status: "Present" | "Absent" | "On Leave" | "Late";
  notes: string | null;
}

export interface AttendanceSummary {
  total: number;
  present: number;
  late: number;
  absent: number;
  on_leave: number;
}

export interface MyWorkOrder {
  id: string;
  request_id: string | null;
  client_id: string;
  client_name: string;
  service_type: string;
  start_date: string | null;
  completion_date: string | null;
  status: "Pending" | "Assigned" | "In Progress" | "Completed";
  outcome: "Success" | "Failure" | null;
  progress: number;
  notes: string | null;
}

export interface WorkOrderSummary {
  total: number;
  pending: number;
  assigned: number;
  in_progress: number;
  completed: number;
  success: number;
}

export interface MySalaryRecord {
  id: number;
  month: string;
  basic: number;
  allowances: number;
  overtime: number;
  deductions: number;
  net: number;
  pay_date: string | null;
  status: "Paid" | "Pending";
}

export interface MyProfile {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  department: string;
  role: string;
  joined_date: string | null;
  status: "Active" | "Inactive" | "On Leave";
  login_email: string;
}

// Drop these into the existing `api.ts` after the `contactApi` block:
export const employeeSelfApi = {
  /** My profile (derived from the logged-in user's linked employee record) */
  me: () => get<MyProfile>("/employee/me"),

  /** Attendance log. Pass { from, to } or { month: "YYYY-MM" } */
  attendance: (params?: Record<string, string>) => {
    const qs = params ? "?" + new URLSearchParams(params).toString() : "";
    return get<{ data: MyAttendanceRecord[]; summary: AttendanceSummary }>(`/employee/attendance${qs}`);
  },

  /** Today's single attendance record (or null) */
  attendanceToday: () => get<MyAttendanceRecord | null>("/employee/attendance/today"),

  /** My assigned work orders */
  workOrders: (params?: Record<string, string>) => {
    const qs = params ? "?" + new URLSearchParams(params).toString() : "";
    return get<{ data: MyWorkOrder[]; summary: WorkOrderSummary }>(`/employee/work-orders${qs}`);
  },

  /** Single work order detail (must be assigned to me) */
  workOrder: (id: string) => get<MyWorkOrder>(`/employee/work-orders/${id}`),

  /** Update my work order progress */
  updateProgress: (id: string, payload: { progress?: number; notes?: string; status?: string }) =>
    patch<MyWorkOrder>(`/employee/work-orders/${id}/progress`, payload),

  /** My salary history */
  salary: (params?: Record<string, string>) => {
    const qs = params ? "?" + new URLSearchParams(params).toString() : "";
    return get<{ data: MySalaryRecord[]; ytd_paid: number }>(`/employee/salary${qs}`);
  },

  /** Single month salary detail */
  salaryMonth: (month: string) =>
    get<MySalaryRecord & { employee_name: string; department: string; employee_role: string }>(
      `/employee/salary/${encodeURIComponent(month)}`
    ),

  /** Support contacts (all, including inactive) */
  supportContacts: () => get<SupportContact[]>("/employee/support-contacts"),
};
