/**
 * FaciliPro API Service Layer
 * Drop this file into: src/services/api.ts
 *
 * Provides typed wrappers for every backend route.
 * Token is stored in localStorage and auto-attached to every request.
 */

const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

// ─── Token helpers ─────────────────────────────────────────────────────────
const TOKEN_KEY = "facilipro_token";

export const setToken = (token: string) => localStorage.setItem(TOKEN_KEY, token);
export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

// ─── Fetch wrapper ─────────────────────────────────────────────────────────
async function request<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${BASE_URL}${path}`, { ...options, headers });

  if (res.status === 401) {
    clearToken();
    window.location.href = "/login";
    throw new Error("Session expired. Please log in again.");
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data as T;
}

const get  = <T>(path: string)              => request<T>(path, { method: "GET" });
const post = <T>(path: string, body: unknown) => request<T>(path, { method: "POST", body: JSON.stringify(body) });
const put  = <T>(path: string, body: unknown) => request<T>(path, { method: "PUT",  body: JSON.stringify(body) });
const patch= <T>(path: string, body?: unknown)=> request<T>(path, { method: "PATCH",body: JSON.stringify(body) });
const del  = <T>(path: string)              => request<T>(path, { method: "DELETE" });

// ─── Auth ──────────────────────────────────────────────────────────────────
export interface LoginPayload { email: string; password: string; role?: string }
export interface AuthUser { id: number; name: string; email: string; role: string }
export interface LoginResponse { token: string; user: AuthUser }

export const authApi = {
  login:          (data: LoginPayload)   => post<LoginResponse>("/auth/login", data),
  me:             ()                     => get<AuthUser>("/auth/me"),
  changePassword: (data: { currentPassword: string; newPassword: string }) =>
                                           post("/auth/change-password", data),
};

// ─── Dashboard ─────────────────────────────────────────────────────────────
export const dashboardApi = {
  summary:         () => get("/dashboard/summary"),
  recentRequests:  () => get("/dashboard/recent-requests"),
  inventoryAlerts: () => get("/dashboard/inventory-alerts"),
};

// ─── Employees ─────────────────────────────────────────────────────────────
export interface Employee {
  id: string; name: string; email?: string; phone?: string;
  department: string; role: string; joined_date?: string;
  status: "Active" | "Inactive" | "On Leave";
}

export const employeesApi = {
  list:   (params?: Record<string, string>) => {
    const qs = params ? "?" + new URLSearchParams(params).toString() : "";
    return get<{ data: Employee[]; total: number }>(`/employees${qs}`);
  },
  stats:  ()             => get("/employees/stats"),
  get:    (id: string)   => get<Employee>(`/employees/${id}`),
  create: (data: Partial<Employee>) => post<Employee>("/employees", data),
  update: (id: string, data: Partial<Employee>) => put<Employee>(`/employees/${id}`, data),
  delete: (id: string)   => del(`/employees/${id}`),
};

// ─── Attendance ────────────────────────────────────────────────────────────
export interface AttendanceRecord {
  id: number; employee_id: string; employee_name: string;
  department: string; date: string; check_in?: string;
  check_out?: string; status: string;
}

export const attendanceApi = {
  list:   (params?: Record<string, string>) => {
    const qs = params ? "?" + new URLSearchParams(params).toString() : "";
    return get<{ data: AttendanceRecord[]; total: number }>(`/attendance${qs}`);
  },
  stats:  (date?: string) => get(`/attendance/stats${date ? "?date=" + date : ""}`),
  create: (data: Partial<AttendanceRecord>) => post<AttendanceRecord>("/attendance", data),
  update: (id: number, data: Partial<AttendanceRecord>) => put<AttendanceRecord>(`/attendance/${id}`, data),
};

// ─── Clients ───────────────────────────────────────────────────────────────
export interface Client {
  id: string; name: string; contact_person?: string; email?: string;
  phone?: string; location?: string; services?: string[];
  contract_start?: string; contract_end?: string;
  status: "Active" | "Inactive" | "Pending";
}

export const clientsApi = {
  list:   (params?: Record<string, string>) => {
    const qs = params ? "?" + new URLSearchParams(params).toString() : "";
    return get<{ data: Client[]; total: number }>(`/clients${qs}`);
  },
  stats:  ()             => get("/clients/stats"),
  get:    (id: string)   => get<Client>(`/clients/${id}`),
  create: (data: Partial<Client>) => post<Client>("/clients", data),
  update: (id: string, data: Partial<Client>) => put<Client>(`/clients/${id}`, data),
  delete: (id: string)   => del(`/clients/${id}`),
};

// ─── Service Requests ──────────────────────────────────────────────────────
export interface ServiceRequest {
  id: string; client_id: string; client_name?: string;
  service_type: string; description?: string;
  priority: "High" | "Medium" | "Low"; status: string;
  requested_date: string; technician_name?: string;
}

export const serviceRequestsApi = {
  list:   (params?: Record<string, string>) => {
    const qs = params ? "?" + new URLSearchParams(params).toString() : "";
    return get<{ data: ServiceRequest[]; total: number }>(`/service-requests${qs}`);
  },
  stats:  ()             => get("/service-requests/stats"),
  get:    (id: string)   => get<ServiceRequest>(`/service-requests/${id}`),
  create: (data: Partial<ServiceRequest>) => post<ServiceRequest>("/service-requests", data),
  update: (id: string, data: Partial<ServiceRequest>) =>
                           put<ServiceRequest>(`/service-requests/${id}`, data),
  delete: (id: string)   => del(`/service-requests/${id}`),
};

// ─── Work Orders ───────────────────────────────────────────────────────────
export interface WorkOrder {
  id: string; request_id?: string; technician_id?: string;
  client_id: string; client_name?: string; technician_name?: string;
  service_type: string; start_date?: string; completion_date?: string;
  status: string; progress: number; notes?: string;
}

export const workOrdersApi = {
  list:   (params?: Record<string, string>) => {
    const qs = params ? "?" + new URLSearchParams(params).toString() : "";
    return get<{ data: WorkOrder[]; total: number }>(`/work-orders${qs}`);
  },
  stats:  ()             => get("/work-orders/stats"),
  get:    (id: string)   => get<WorkOrder>(`/work-orders/${id}`),
  create: (data: Partial<WorkOrder>) => post<WorkOrder>("/work-orders", data),
  update: (id: string, data: Partial<WorkOrder>) => put<WorkOrder>(`/work-orders/${id}`, data),
  delete: (id: string)   => del(`/work-orders/${id}`),
};

// ─── Inventory ─────────────────────────────────────────────────────────────
export interface InventoryItem {
  id: string; name: string; category: string;
  quantity: number; min_quantity: number;
  supplier?: string; unit: string; last_updated: string;
  status?: string;
}

export const inventoryApi = {
  list:          (params?: Record<string, string>) => {
    const qs = params ? "?" + new URLSearchParams(params).toString() : "";
    return get<{ data: InventoryItem[]; total: number }>(`/inventory${qs}`);
  },
  stats:         ()             => get("/inventory/stats"),
  lowStockAlerts:()             => get<InventoryItem[]>("/inventory/low-stock-alerts"),
  get:           (id: string)   => get<InventoryItem>(`/inventory/${id}`),
  create:        (data: Partial<InventoryItem>) => post<InventoryItem>("/inventory", data),
  update:        (id: string, data: Partial<InventoryItem>) =>
                                   put<InventoryItem>(`/inventory/${id}`, data),
  adjust:        (id: string, adjustment: number) =>
                                   patch<InventoryItem>(`/inventory/${id}/adjust`, { adjustment }),
  delete:        (id: string)   => del(`/inventory/${id}`),
};

// ─── Invoices ──────────────────────────────────────────────────────────────
export interface Invoice {
  id: string; client_id: string; client_name?: string;
  service_description?: string; amount: number;
  status: "Paid" | "Pending" | "Overdue" | "Cancelled";
  invoice_date: string; due_date?: string; paid_date?: string;
}

export const invoicesApi = {
  list:     (params?: Record<string, string>) => {
    const qs = params ? "?" + new URLSearchParams(params).toString() : "";
    return get<{ data: Invoice[]; total: number }>(`/invoices${qs}`);
  },
  stats:    ()             => get("/invoices/stats"),
  get:      (id: string)   => get<Invoice>(`/invoices/${id}`),
  create:   (data: Partial<Invoice>) => post<Invoice>("/invoices", data),
  update:   (id: string, data: Partial<Invoice>) => put<Invoice>(`/invoices/${id}`, data),
  markPaid: (id: string)   => patch<Invoice>(`/invoices/${id}/mark-paid`),
  delete:   (id: string)   => del(`/invoices/${id}`),
};

// ─── Salary ────────────────────────────────────────────────────────────────
export interface SalaryRecord {
  id: number; employee_id: string; employee_name?: string;
  department?: string; month: string; basic: number;
  allowances: number; overtime: number; deductions: number;
  net: number; pay_date?: string; status: "Paid" | "Pending";
}

export const salaryApi = {
  list:     (params?: Record<string, string>) => {
    const qs = params ? "?" + new URLSearchParams(params).toString() : "";
    return get<{ data: SalaryRecord[]; total: number }>(`/salary${qs}`);
  },
  stats:    (month?: string) => get(`/salary/stats${month ? "?month=" + encodeURIComponent(month) : ""}`),
  get:      (empId: string, month: string) =>
              get<SalaryRecord>(`/salary/${empId}/${encodeURIComponent(month)}`),
  create:   (data: Partial<SalaryRecord>) => post<SalaryRecord>("/salary", data),
  update:   (id: number, data: Partial<SalaryRecord>) => put<SalaryRecord>(`/salary/${id}`, data),
  markPaid: (id: number) => patch<SalaryRecord>(`/salary/${id}/mark-paid`),
};

// ─── Offer Letters ─────────────────────────────────────────────────────────
export interface OfferLetter {
  id: string; candidate_name: string; position: string;
  department?: string; salary_offered?: number;
  joining_date?: string; issued_date?: string;
  status: "Drafted" | "Sent" | "Accepted" | "Rejected" | "Expired";
  valid_till?: string; issued_by_name?: string;
}

export const offerLettersApi = {
  list:   (params?: Record<string, string>) => {
    const qs = params ? "?" + new URLSearchParams(params).toString() : "";
    return get<{ data: OfferLetter[]; total: number }>(`/offer-letters${qs}`);
  },
  stats:  ()             => get("/offer-letters/stats"),
  get:    (id: string)   => get<OfferLetter>(`/offer-letters/${id}`),
  create: (data: Partial<OfferLetter>) => post<OfferLetter>("/offer-letters", data),
  update: (id: string, data: Partial<OfferLetter>) => put<OfferLetter>(`/offer-letters/${id}`, data),
  delete: (id: string)   => del(`/offer-letters/${id}`),
};

// ─── Support Contacts ──────────────────────────────────────────────────────
export interface SupportContact {
  id: number; name: string; role?: string; department?: string;
  phone: string; email?: string; availability?: string; is_active: boolean;
}

export const supportContactsApi = {
  list:   (params?: Record<string, string>) => {
    const qs = params ? "?" + new URLSearchParams(params).toString() : "";
    return get<SupportContact[]>(`/support-contacts${qs}`);
  },
  create: (data: Partial<SupportContact>) => post<SupportContact>("/support-contacts", data),
  update: (id: number, data: Partial<SupportContact>) =>
                           put<SupportContact>(`/support-contacts/${id}`, data),
  delete: (id: number)   => del(`/support-contacts/${id}`),
};

// ─── Contact Enquiries (public form) ──────────────────────────────────────
export const contactApi = {
  submit: (data: { name: string; phone?: string; email: string; service?: string; message: string }) =>
    post("/contact", data),
  list:          (params?: Record<string, string>) => {
    const qs = params ? "?" + new URLSearchParams(params).toString() : "";
    return get(`/contact${qs}`);
  },
  updateStatus: (id: number, status: string) =>
    patch(`/contact/${id}/status`, { status }),
};

// ─── Settings ───────────────────────────────────────────────────────────────
export interface AppSettings {
  departments: string[];
  service_types: string[];
  contract_types: string[];
  inventory_categories: string[];
  building_types: string[];
  employee_roles: string[];
  priorities: string[];
  attendance_statuses: string[];
  work_order_statuses: string[];
  client_statuses: string[];
  employee_statuses: string[];
}

export const settingsApi = {
  get:    ()                              => get<AppSettings>("/settings"),
  update: (key: keyof AppSettings, value: string[]) =>
            put<AppSettings>("/settings", { key, value }),
};
