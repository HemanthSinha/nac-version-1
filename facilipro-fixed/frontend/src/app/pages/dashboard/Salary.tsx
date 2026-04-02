import { useState, useEffect, useMemo } from "react";
import { DollarSign, Users, TrendingUp, FileText, Search, ChevronDown, Download, X, CheckCircle2, AlertTriangle, Printer, Play } from "lucide-react";
import { salaryApi } from "../../../services/api";
import { useSettings } from "../../../context/SettingsContext";

type PayStatus = "Paid"|"Pending";
interface SalaryRecord { id:number; employee_id:string; employee_name:string; department:string; basic:number; allowances:number; overtime:number; deductions:number; net:number; pay_date:string; status:PayStatus; }
interface Stats { total_payroll:string; total_employees:string; paid_count:string; pending_count:string; }
const MONTHS = ["March 2026","February 2026","January 2026","December 2025"];
const statusStyle:Record<PayStatus,string> = { Paid:"bg-green-100 text-green-700", Pending:"bg-yellow-100 text-yellow-700" };
const Rs = (n:number) => `₹${Number(n).toLocaleString("en-IN")}`;
function Spinner() { return <div className="flex items-center justify-center py-20"><div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" /></div>; }

function buildPayslipHTML(r:SalaryRecord, month:string):string {
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"/><title>Payslip – ${r.employee_name} – ${month}</title><style>*{box-sizing:border-box;margin:0;padding:0}body{font-family:Arial,sans-serif;color:#1e293b;padding:40px}.brand{font-size:20px;font-weight:800;color:#1d4ed8}.header{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:28px}.divider{border:none;border-top:1px solid #e2e8f0;margin:20px 0}.avatar{width:48px;height:48px;border-radius:50%;background:#dbeafe;color:#1d4ed8;font-size:16px;font-weight:700;display:flex;align-items:center;justify-content:center}.emp-block{display:flex;align-items:center;gap:16px;margin-bottom:24px}table{width:100%;border-collapse:collapse;margin-bottom:20px}tr{border-bottom:1px solid #f1f5f9}td{padding:10px 0;font-size:13px}td:last-child{text-align:right;font-weight:600}.total-row td{border-top:2px solid #e2e8f0;padding-top:14px;font-size:15px;font-weight:700}.footer{text-align:center;color:#94a3b8;font-size:11px;margin-top:36px}</style></head><body><div class="header"><div class="brand">FaciliPro<span style="display:block;font-size:11px;font-weight:400;color:#64748b">Facility Management System</span></div><div style="text-align:right"><h2 style="font-size:14px;color:#64748b;font-weight:500">PAYSLIP</h2><p style="font-size:12px;color:#64748b;margin-top:4px">${month}</p></div></div><hr class="divider"/><div class="emp-block"><div class="avatar">${r.employee_name.split(" ").map((n:string)=>n[0]).join("").slice(0,2)}</div><div><div style="font-size:16px;font-weight:700">${r.employee_name}</div><div style="font-size:12px;color:#64748b;margin-top:2px">${r.department} · ${r.employee_id}</div></div></div><table><tr><td>Basic Salary</td><td>${Rs(r.basic)}</td></tr><tr><td>Allowances</td><td style="color:#16a34a">+ ${Rs(r.allowances)}</td></tr><tr><td>Overtime</td><td style="color:#2563eb">+ ${Rs(r.overtime)}</td></tr><tr><td>Deductions</td><td style="color:#dc2626">− ${Rs(r.deductions)}</td></tr><tr class="total-row"><td>Net Salary</td><td style="color:#1d4ed8">${Rs(r.net)}</td></tr></table><div style="display:flex;justify-content:space-between;align-items:center"><p style="font-size:12px;color:#64748b">Payment Date: <strong style="color:#1e293b">${r.pay_date||"—"}</strong></p><span style="background:#dcfce7;color:#16a34a;padding:2px 10px;border-radius:20px;font-size:11px;font-weight:600">Paid</span></div><div class="footer">FaciliPro Management Systems · Confidential Payslip</div></body></html>`;
}

export function Salary() {
  const { settings } = useSettings();
  const DEPTS = ["All", ...settings.departments];
  const [records, setRecords] = useState<SalaryRecord[]>([]);
  const [stats, setStats] = useState<Stats|null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string|null>(null);
  const [month, setMonth] = useState("March 2026");
  const [search, setSearch] = useState(""); const [dept, setDept] = useState("All");
  const [selectedEmp, setSelectedEmp] = useState<SalaryRecord|null>(null);
  const [showRunConfirm, setShowRunConfirm] = useState(false);
  const [running, setRunning] = useState(false);

  useEffect(() => { fetchData(); }, [month]);

  async function fetchData() {
    try { setLoading(true); setError(null);
      const [recRes, statsRes] = await Promise.all([salaryApi.list({ month, limit:"100" }), salaryApi.stats(month)]);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setRecords((recRes.data as any[]).map(r=>({...r, net:Number(r.net), basic:Number(r.basic), allowances:Number(r.allowances), overtime:Number(r.overtime), deductions:Number(r.deductions)})));
      setStats(statsRes as Stats);
    } catch(e) { setError(e instanceof Error?e.message:"Failed to load"); } finally { setLoading(false); }
  }

  const filtered = useMemo(() => records.filter(r => {
    const q=search.toLowerCase(); const matchSearch=r.employee_name?.toLowerCase().includes(q)||r.employee_id?.toLowerCase().includes(q);
    return matchSearch && (dept==="All"||r.department===dept);
  }), [records, search, dept]);

  const payrollRun = records.length>0 && records.every(r=>r.status==="Paid");
  const pendingCount = records.filter(r=>r.status==="Pending").length;
  const totalPayroll = Number(stats?.total_payroll??0);

  async function handleRunPayroll() {
    setRunning(true);
    try {
      const pending = records.filter(r=>r.status==="Pending");
      await Promise.all(pending.map(r=>salaryApi.markPaid(r.id)));
      await fetchData(); setShowRunConfirm(false);
    } catch(e) { alert(e instanceof Error?e.message:"Failed"); } finally { setRunning(false); }
  }

  function downloadPayslip(r:SalaryRecord) { const html=buildPayslipHTML(r,month); const url=URL.createObjectURL(new Blob([html],{type:"text/html;charset=utf-8"})); const a=document.createElement("a"); a.href=url; a.download=`Payslip_${r.employee_id}_${month.replace(" ","_")}.html`; a.click(); URL.revokeObjectURL(url); }
  function printPayslip(r:SalaryRecord) { const win=window.open("","_blank"); if(!win) return; win.document.write(buildPayslipHTML(r,month)); win.document.close(); win.focus(); setTimeout(()=>win.print(),400); }

  if(loading) return <Spinner />;
  if(error) return <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-700 text-sm">{error}</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div><h1 className="text-xl font-bold text-slate-900">Salary Management</h1><p className="text-slate-500 text-sm">Manage employee payroll, allowances, and payslips</p></div>
        <div className="flex items-center gap-2">
          <div className="relative"><select value={month} onChange={e=>{setMonth(e.target.value);setSearch("");setDept("All");}} className="pl-3 pr-8 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 appearance-none bg-white">{MONTHS.map(m=><option key={m}>{m}</option>)}</select><ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" /></div>
          {payrollRun?<span className="flex items-center gap-1.5 px-4 py-2 bg-green-50 text-green-700 border border-green-200 rounded-lg text-sm font-medium"><CheckCircle2 className="w-4 h-4" /> Payroll Processed</span>:<button onClick={()=>setShowRunConfirm(true)} className="flex items-center gap-2 px-4 py-2 bg-blue-700 text-white rounded-lg text-sm font-medium hover:bg-blue-800"><Play className="w-4 h-4" /> Run Payroll</button>}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">{[{label:"Total Payroll",v:Rs(totalPayroll),icon:DollarSign,c:"bg-blue-50 text-blue-700",sub:month},{label:"Employees Paid",v:Number(stats?.paid_count??0),icon:CheckCircle2,c:"bg-green-50 text-green-700",sub:"Completed"},{label:"Pending Payments",v:Number(stats?.pending_count??0),icon:TrendingUp,c:"bg-yellow-50 text-yellow-700",sub:"Awaiting processing"},{label:"Total Employees",v:Number(stats?.total_employees??0),icon:Users,c:"bg-purple-50 text-purple-700",sub:"On payroll"}].map(s=><div key={s.label} className="bg-white rounded-xl p-4 border border-slate-200"><div className={`w-9 h-9 rounded-lg flex items-center justify-center mb-3 ${s.c}`}><s.icon className="w-4 h-4" /></div><p className="text-xl font-bold text-slate-900 leading-tight">{s.v}</p><p className="text-slate-500 text-xs mt-0.5">{s.label}</p><p className="text-slate-400 text-[10px]">{s.sub}</p></div>)}</div>

      {!payrollRun&&pendingCount>0&&<div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4 flex items-start gap-3"><AlertTriangle className="w-4 h-4 text-yellow-600 shrink-0 mt-0.5" /><div className="flex-1"><p className="text-yellow-800 text-sm font-semibold">Payroll Not Processed</p><p className="text-yellow-700 text-xs mt-0.5">{pendingCount} employee{pendingCount!==1?"s":""} for <strong>{month}</strong> pending. Click <strong>Run Payroll</strong> to process.</p></div><button onClick={()=>setShowRunConfirm(true)} className="shrink-0 px-3 py-1.5 bg-yellow-600 text-white text-xs font-medium rounded-lg hover:bg-yellow-700">Run Now</button></div>}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" /><input type="text" placeholder="Search employees..." value={search} onChange={e=>setSearch(e.target.value)} className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500" /></div>
          <div className="relative"><select value={dept} onChange={e=>setDept(e.target.value)} className="pl-3 pr-8 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 appearance-none bg-white">{DEPTS.map(d=><option key={d}>{d}</option>)}</select><ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" /></div>
        </div>
        <div className="overflow-x-auto"><table className="w-full text-xs"><thead className="bg-slate-50"><tr>{["Emp ID","Employee Name","Department","Basic (₹)","Allowances","Overtime","Deductions","Net Salary","Status","Payslip"].map(h=><th key={h} className="text-left px-4 py-3 text-slate-400 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
          <tbody>{filtered.length===0?<tr><td colSpan={10} className="px-5 py-10 text-center text-slate-400 text-sm">No records found.</td></tr>:filtered.map(r=>(
            <tr key={r.id} className="border-t border-slate-50 hover:bg-slate-50 transition-colors">
              <td className="px-4 py-3 font-medium text-blue-600">{r.employee_id}</td><td className="px-4 py-3 font-medium text-slate-800 whitespace-nowrap">{r.employee_name}</td><td className="px-4 py-3 text-slate-600">{r.department}</td>
              <td className="px-4 py-3 text-slate-700 font-medium">{Rs(r.basic)}</td><td className="px-4 py-3 text-green-600 font-medium">+{Rs(r.allowances)}</td><td className="px-4 py-3 text-blue-600 font-medium">+{Rs(r.overtime)}</td><td className="px-4 py-3 text-red-500 font-medium">−{Rs(r.deductions)}</td>
              <td className="px-4 py-3 font-bold text-slate-900">{Rs(r.net)}</td>
              <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${statusStyle[r.status]}`}>{r.status}</span></td>
              <td className="px-4 py-3"><button onClick={()=>setSelectedEmp(r)} disabled={r.status==="Pending"} title={r.status==="Pending"?"Run payroll first":""} className="flex items-center gap-1 px-2 py-1 bg-blue-50 text-blue-600 rounded-md hover:bg-blue-100 text-[10px] font-medium disabled:opacity-40 disabled:cursor-not-allowed"><FileText className="w-3 h-3" /> Payslip</button></td>
            </tr>
          ))}</tbody></table></div>
        <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-between"><p className="text-xs text-slate-400">Showing {filtered.length} of {records.length} employees · {month}</p>{payrollRun&&<span className="flex items-center gap-1 text-[10px] text-green-600 font-medium"><CheckCircle2 className="w-3 h-3" /> Payroll processed</span>}</div>
      </div>

      {showRunConfirm&&(<div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"><div className="bg-white rounded-2xl w-full max-w-sm shadow-2xl"><div className="px-6 py-6 text-center"><div className="w-14 h-14 rounded-full bg-blue-100 flex items-center justify-center mx-auto mb-4"><Play className="w-6 h-6 text-blue-700" /></div><h3 className="font-bold text-slate-900 text-lg mb-1">Run Payroll?</h3><p className="text-sm text-slate-500 mb-1">This will process salaries for <strong className="text-slate-700">{pendingCount} pending employee{pendingCount!==1?"s":""}</strong> for <strong className="text-slate-700">{month}</strong>.</p></div><div className="px-6 pb-5 flex gap-3"><button onClick={()=>setShowRunConfirm(false)} className="flex-1 py-2 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50">Cancel</button><button onClick={handleRunPayroll} disabled={running} className="flex-1 py-2 bg-blue-700 text-white rounded-lg text-sm font-medium hover:bg-blue-800 disabled:opacity-60">{running?"Processing…":"Confirm & Process"}</button></div></div></div>)}

      {selectedEmp&&(<div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"><div className="bg-white rounded-2xl w-full max-w-sm shadow-2xl overflow-hidden"><div className="flex items-center justify-between px-6 py-4 border-b border-slate-100"><div><h3 className="font-bold text-slate-900">Payslip</h3><p className="text-xs text-slate-400">{month}</p></div><button onClick={()=>setSelectedEmp(null)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"><X className="w-4 h-4" /></button></div>
        <div className="px-6 py-5">
          <div className="flex items-center gap-3 pb-4 border-b border-slate-100 mb-4"><div className="w-11 h-11 rounded-full bg-blue-100 flex items-center justify-center text-blue-700 text-sm font-bold shrink-0">{selectedEmp.employee_name?.split(" ").map((n:string)=>n[0]).join("").slice(0,2)}</div><div><p className="font-bold text-slate-900">{selectedEmp.employee_name}</p><p className="text-xs text-slate-400">{selectedEmp.department} · {selectedEmp.employee_id}</p></div></div>
          <div className="space-y-2.5">{[{label:"Basic Salary",v:Rs(selectedEmp.basic),cls:"text-slate-700"},{label:"Allowances",v:`+ ${Rs(selectedEmp.allowances)}`,cls:"text-green-600"},{label:"Overtime",v:`+ ${Rs(selectedEmp.overtime)}`,cls:"text-blue-600"},{label:"Deductions",v:`− ${Rs(selectedEmp.deductions)}`,cls:"text-red-500"}].map(row=><div key={row.label} className="flex justify-between text-sm"><span className="text-slate-500">{row.label}</span><span className={`font-medium ${row.cls}`}>{row.v}</span></div>)}<div className="border-t border-slate-200 pt-3 flex justify-between"><span className="font-bold text-slate-900">Net Salary</span><span className="font-bold text-blue-700 text-base">{Rs(selectedEmp.net)}</span></div></div>
          <div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-100"><p className="text-xs text-slate-400">Payment Date: <span className="font-medium text-slate-700">{selectedEmp.pay_date||"—"}</span></p><span className="px-2 py-0.5 bg-green-100 text-green-700 text-[10px] font-semibold rounded-full">Paid</span></div>
        </div>
        <div className="px-6 pb-5 flex gap-2"><button onClick={()=>setSelectedEmp(null)} className="py-2 px-3 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50">Close</button><button onClick={()=>printPayslip(selectedEmp)} className="flex items-center gap-1.5 py-2 px-3 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50"><Printer className="w-4 h-4" /> Print</button><button onClick={()=>downloadPayslip(selectedEmp)} className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-blue-700 text-white rounded-lg text-sm font-medium hover:bg-blue-800"><Download className="w-4 h-4" /> Download</button></div></div></div>)}
    </div>
  );
}
