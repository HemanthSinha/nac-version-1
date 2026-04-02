import { Search, Calendar } from "lucide-react";

export type ReportType = "employee" | "attendance" | "service-requests" | "financial";

export interface ReportFilters {
  reportType: ReportType;
  startDate: string;
  endDate: string;
  attendanceMethod: "all" | "manual" | "biometric" | "mock";
}

interface Props {
  filters: ReportFilters;
  onChange: (f: ReportFilters) => void;
  onGenerate: () => void;
  loading: boolean;
}

const REPORT_TYPES: { value: ReportType; label: string }[] = [
  { value: "employee",          label: "Employee Report" },
  { value: "attendance",        label: "Attendance Report" },
  { value: "service-requests",  label: "Service Requests Report" },
  { value: "financial",         label: "Financial Report" },
];

export function ReportFiltersPanel({ filters, onChange, onGenerate, loading }: Props) {
  function set(patch: Partial<ReportFilters>) {
    onChange({ ...filters, ...patch });
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5">
      <h2 className="text-sm font-semibold text-slate-700 mb-4 flex items-center gap-2">
        <Calendar className="w-4 h-4 text-slate-400" /> Report Filters
      </h2>
      <div className="flex flex-wrap gap-3 items-end">
        {/* Report Type */}
        <div className="flex flex-col gap-1.5 min-w-[200px]">
          <label className="text-xs font-medium text-slate-500">Report Type</label>
          <select
            value={filters.reportType}
            onChange={e => set({ reportType: e.target.value as ReportType })}
            className="px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
          >
            {REPORT_TYPES.map(t => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
        </div>

        {/* Start Date */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-medium text-slate-500">Start Date</label>
          <input
            type="date"
            value={filters.startDate}
            onChange={e => set({ startDate: e.target.value })}
            className="px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* End Date */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-medium text-slate-500">End Date</label>
          <input
            type="date"
            value={filters.endDate}
            onChange={e => set({ endDate: e.target.value })}
            className="px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Attendance method filter — only shown for attendance report */}
        {filters.reportType === "attendance" && (
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium text-slate-500">Attendance Method</label>
            <select
              value={filters.attendanceMethod}
              onChange={e => set({ attendanceMethod: e.target.value as ReportFilters["attendanceMethod"] })}
              className="px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            >
              <option value="all">All Methods</option>
              <option value="biometric">Biometric</option>
              <option value="mock">Simulated</option>
              <option value="manual">Manual</option>
            </select>
          </div>
        )}

        {/* Generate */}
        <button
          onClick={onGenerate}
          disabled={loading}
          className="flex items-center gap-2 px-5 py-2 bg-blue-700 text-white rounded-lg text-sm font-medium hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          <Search className="w-4 h-4" />
          {loading ? "Generating…" : "Generate Report"}
        </button>
      </div>
    </div>
  );
}
