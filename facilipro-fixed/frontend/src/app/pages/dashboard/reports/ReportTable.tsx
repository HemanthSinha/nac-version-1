import { useState, useMemo } from "react";
import { ChevronUp, ChevronDown, ChevronsUpDown } from "lucide-react";
import type { ReportType } from "./ReportFilters";

export interface ReportRow {
  [key: string]: string | number;
}

interface ColDef {
  key: string;
  label: string;
  render?: (val: string | number, row: ReportRow) => React.ReactNode;
}

const COLUMNS: Record<ReportType, ColDef[]> = {
  employee: [
    { key: "name",       label: "Name" },
    { key: "department", label: "Department" },
    { key: "role",       label: "Role" },
    { key: "joined_date",label: "Joined Date" },
    {
      key: "status", label: "Status",
      render: (v) => {
        const colors: Record<string, string> = {
          Active: "bg-green-100 text-green-700",
          Inactive: "bg-red-100 text-red-700",
          "On Leave": "bg-yellow-100 text-yellow-700",
        };
        return (
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${colors[v as string] ?? "bg-slate-100 text-slate-600"}`}>
            {v}
          </span>
        );
      },
    },
  ],
  attendance: [
    { key: "employee_name", label: "Employee" },
    { key: "department",    label: "Department" },
    { key: "date",          label: "Date" },
    { key: "check_in",      label: "Check-In" },
    { key: "check_out",     label: "Check-Out" },
    {
      key: "method", label: "Method",
      render: (v) => {
        const colors: Record<string, string> = {
          biometric: "bg-purple-100 text-purple-700",
          mock:      "bg-blue-100 text-blue-700",
          manual:    "bg-slate-100 text-slate-600",
        };
        const val = String(v || "manual");
        return <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${colors[val] ?? colors.manual}`}>{val}</span>;
      },
    },
    {
      key: "status", label: "Status",
      render: (v) => {
        const colors: Record<string, string> = {
          Present:  "bg-green-100 text-green-700",
          Absent:   "bg-red-100 text-red-700",
          "On Leave":"bg-yellow-100 text-yellow-700",
          Late:     "bg-orange-100 text-orange-700",
        };
        return (
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${colors[v as string] ?? "bg-slate-100 text-slate-600"}`}>
            {v}
          </span>
        );
      },
    },
  ],
  "service-requests": [
    { key: "client_name",  label: "Client" },
    { key: "service_type", label: "Service Type" },
    { key: "priority",     label: "Priority",
      render: (v) => {
        const colors: Record<string, string> = {
          High:   "bg-red-100 text-red-700",
          Medium: "bg-yellow-100 text-yellow-700",
          Low:    "bg-green-100 text-green-700",
        };
        return <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${colors[v as string] ?? ""}`}>{v}</span>;
      },
    },
    {
      key: "status", label: "Status",
      render: (v) => {
        const colors: Record<string, string> = {
          Pending:     "bg-slate-100 text-slate-600",
          Assigned:    "bg-blue-100 text-blue-700",
          "In Progress":"bg-yellow-100 text-yellow-700",
          Completed:   "bg-green-100 text-green-700",
          Cancelled:   "bg-red-100 text-red-700",
        };
        return <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${colors[v as string] ?? ""}`}>{v}</span>;
      },
    },
    { key: "requested_date", label: "Date" },
  ],
  financial: [
    { key: "id",                  label: "Invoice ID" },
    { key: "client_name",         label: "Client" },
    { key: "service_description", label: "Description" },
    {
      key: "amount", label: "Amount",
      render: (v) => <span className="font-semibold text-slate-800">AED {Number(v).toLocaleString()}</span>,
    },
    {
      key: "status", label: "Status",
      render: (v) => {
        const colors: Record<string, string> = {
          Paid:      "bg-green-100 text-green-700",
          Pending:   "bg-yellow-100 text-yellow-700",
          Overdue:   "bg-red-100 text-red-700",
          Cancelled: "bg-slate-100 text-slate-500",
        };
        return <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${colors[v as string] ?? ""}`}>{v}</span>;
      },
    },
    { key: "invoice_date", label: "Invoice Date" },
    { key: "due_date",     label: "Due Date" },
  ],
};

const PAGE_SIZES = [10, 25, 50];

interface Props {
  reportType: ReportType;
  data: ReportRow[];
}

export function ReportTable({ reportType, data }: Props) {
  const cols = COLUMNS[reportType];
  const [sortKey, setSortKey] = useState<string>(cols[0].key);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");

  function toggleSort(key: string) {
    if (sortKey === key) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortKey(key); setSortDir("asc"); }
    setPage(1);
  }

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return data.filter(row =>
      Object.values(row).some(v => String(v).toLowerCase().includes(q))
    );
  }, [data, search]);

  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => {
      const av = a[sortKey] ?? "";
      const bv = b[sortKey] ?? "";
      if (av < bv) return sortDir === "asc" ? -1 : 1;
      if (av > bv) return sortDir === "asc" ? 1 : -1;
      return 0;
    });
  }, [filtered, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const paged = sorted.slice((page - 1) * pageSize, page * pageSize);

  function SortIcon({ col }: { col: string }) {
    if (sortKey !== col) return <ChevronsUpDown className="w-3 h-3 text-slate-300" />;
    return sortDir === "asc"
      ? <ChevronUp className="w-3 h-3 text-blue-600" />
      : <ChevronDown className="w-3 h-3 text-blue-600" />;
  }

  if (data.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-16 text-center">
        <p className="text-slate-400 text-sm">No data available. Apply filters and click Generate Report.</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
      {/* Search + page size */}
      <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row gap-3 items-center justify-between">
        <input
          type="text"
          placeholder="Search in results…"
          value={search}
          onChange={e => { setSearch(e.target.value); setPage(1); }}
          className="w-full sm:w-64 px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <div className="flex items-center gap-2 text-xs text-slate-500">
          Rows per page:
          <select
            value={pageSize}
            onChange={e => { setPageSize(Number(e.target.value)); setPage(1); }}
            className="px-2 py-1 rounded border border-slate-200 text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {PAGE_SIZES.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-slate-50">
            <tr>
              {cols.map(col => (
                <th
                  key={col.key}
                  onClick={() => toggleSort(col.key)}
                  className="text-left px-5 py-3 text-slate-500 font-medium whitespace-nowrap cursor-pointer hover:text-slate-800 select-none"
                >
                  <span className="flex items-center gap-1">
                    {col.label} <SortIcon col={col.key} />
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {paged.length === 0 ? (
              <tr>
                <td colSpan={cols.length} className="px-5 py-10 text-center text-slate-400">
                  No records match your search.
                </td>
              </tr>
            ) : paged.map((row, i) => (
              <tr key={i} className="border-t border-slate-50 hover:bg-slate-50 transition-colors">
                {cols.map(col => (
                  <td key={col.key} className="px-5 py-3 text-slate-700 whitespace-nowrap">
                    {col.render ? col.render(row[col.key] ?? "", row) : String(row[col.key] ?? "—")}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-between flex-wrap gap-3">
        <p className="text-xs text-slate-400">
          Showing {filtered.length === 0 ? 0 : (page - 1) * pageSize + 1}–{Math.min(page * pageSize, filtered.length)} of {filtered.length} records
        </p>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setPage(1)} disabled={page === 1}
            className="px-2 py-1 rounded text-xs text-slate-500 hover:bg-slate-100 disabled:opacity-40"
          >«</button>
          <button
            onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
            className="px-2 py-1 rounded text-xs text-slate-500 hover:bg-slate-100 disabled:opacity-40"
          >‹</button>
          {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
            const start = Math.max(1, Math.min(page - 2, totalPages - 4));
            const p = start + i;
            if (p > totalPages) return null;
            return (
              <button
                key={p}
                onClick={() => setPage(p)}
                className={`px-2.5 py-1 rounded text-xs font-medium ${p === page ? "bg-blue-700 text-white" : "text-slate-500 hover:bg-slate-100"}`}
              >{p}</button>
            );
          })}
          <button
            onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}
            className="px-2 py-1 rounded text-xs text-slate-500 hover:bg-slate-100 disabled:opacity-40"
          >›</button>
          <button
            onClick={() => setPage(totalPages)} disabled={page === totalPages}
            className="px-2 py-1 rounded text-xs text-slate-500 hover:bg-slate-100 disabled:opacity-40"
          >»</button>
        </div>
      </div>
    </div>
  );
}
