import { useState, useEffect, useMemo } from "react";
import { Wrench, Clock, CheckCircle2, AlertCircle, Plus, Search, ChevronDown, X, UserCheck, CheckCheck, XCircle, AlertTriangle } from "lucide-react";
import { workOrdersApi, clientsApi, employeesApi } from "../../../services/api";
import { useSettings } from "../../../context/SettingsContext";

type WOStatus = "Pending"|"Assigned"|"In Progress"|"Completed";
type Outcome = "Success"|"Failure"|null;
interface WO { id:string; request:string; client:string; client_id:string; service:string; technician:string; technician_id:string|null; start:string; completion:string; status:WOStatus; outcome:Outcome; notes:string; }
interface ClientOpt { id:string; name:string; }
interface EmpOpt { id:string; name:string; department:string; }
const statusStyle:Record<WOStatus,string> = { Pending:"bg-yellow-100 text-yellow-700", Assigned:"bg-purple-100 text-purple-700", "In Progress":"bg-blue-100 text-blue-700", Completed:"bg-green-100 text-green-700" };
function today() { return new Date().toISOString().split("T")[0]; }
function nextId(list:WO[]) { const nums=list.map(w=>parseInt(w.id.replace("WO-",""))).filter(Boolean); return `WO-${Math.max(...nums,1024)+1}`; }
function Spinner() { return <div className="flex items-center justify-center py-20"><div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" /></div>; }

export function WorkOrders() {
  const { settings } = useSettings();
  const SERVICE_TYPES = settings.service_types;
  const [orders, setOrders] = useState<WO[]>([]);
  const [clients, setClients] = useState<ClientOpt[]>([]);
  const [employees, setEmployees] = useState<EmpOpt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string|null>(null);
  const [search, setSearch] = useState(""); const [statusFilter, setStatusFilter] = useState("All");
  const [createOpen, setCreateOpen] = useState(false);
  const [assignTarget, setAssignTarget] = useState<WO|null>(null);
  const [outcomeTarget, setOutcomeTarget] = useState<WO|null>(null);
  const [form, setForm] = useState({ request_id:"", client_id:"", service:SERVICE_TYPES[0] || "Electrical" || "Electrical", start_date:today(), completion_date:"", notes:"" });
  const [formErrors, setFormErrors] = useState<Record<string,string>>({});
  const [assignedEmpId, setAssignedEmpId] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => { fetchAll(); }, []);

  async function fetchAll() {
    try { setLoading(true); setError(null);
      const [woRes, cliRes, empRes] = await Promise.all([workOrdersApi.list({limit:"100"}), clientsApi.list({limit:"100"}), employeesApi.list({limit:"100"})]);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setOrders((woRes.data as any[]).map(r=>({ id:r.id, request:r.request_id||"", client:r.client_name||r.client_id, client_id:r.client_id||"", service:r.service_type, technician:r.technician_name||"Unassigned", technician_id:r.technician_id||null, start:r.start_date||"", completion:r.completion_date||"", status:r.status, outcome:r.outcome||null, notes:r.notes||"" })));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setClients((cliRes.data as any[]).map(c=>({id:c.id,name:c.name})));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setEmployees((empRes.data as any[]).map(e=>({id:e.id,name:e.name,department:e.department})));
    } catch(e) { setError(e instanceof Error?e.message:"Failed to load"); } finally { setLoading(false); }
  }

  const filtered = useMemo(() => orders.filter(w=>{ const q=search.toLowerCase(); return (w.id.toLowerCase().includes(q)||w.client.toLowerCase().includes(q)||w.technician.toLowerCase().includes(q)) && (statusFilter==="All"||w.status===statusFilter); }), [orders,search,statusFilter]);
  const pending=orders.filter(w=>w.status==="Pending").length, inProgress=orders.filter(w=>w.status==="In Progress").length, completed=orders.filter(w=>w.status==="Completed").length;

  function techsForService(svc:string) { const depts=DEPT_MAP[svc]||[]; return employees.filter(e=>depts.includes(e.department)); }

  function validate() { const e:Record<string,string>={}; if(!form.client_id) e.client_id="Client required."; if(!form.start_date) e.start_date="Start date required."; setFormErrors(e); return Object.keys(e).length===0; }

  async function handleCreate() {
    if(!validate()) return; setSaving(true);
    try {
      const id = nextId(orders);
      await workOrdersApi.create({ id, request_id:form.request_id||undefined, client_id:form.client_id, service_type:form.service, start_date:form.start_date, completion_date:form.completion_date||undefined, notes:form.notes||undefined });
      await fetchAll(); setCreateOpen(false); setForm({request_id:"",client_id:"",service:SERVICE_TYPES[0] || "Electrical",start_date:today(),completion_date:"",notes:""});
    } catch(e) { alert(e instanceof Error?e.message:"Failed"); } finally { setSaving(false); }
  }

  async function handleAssign() {
    if(!assignTarget||!assignedEmpId) return; setSaving(true);
    try { await workOrdersApi.update(assignTarget.id, { technician_id:assignedEmpId, status:"Assigned" }); await fetchAll(); setAssignTarget(null); setAssignedEmpId(""); }
    catch(e) { alert(e instanceof Error?e.message:"Failed"); } finally { setSaving(false); }
  }

  async function handleOutcome(outcome:"Success"|"Failure") {
    if(!outcomeTarget) return;
    try { await workOrdersApi.update(outcomeTarget.id, { status:"Completed", outcome }); await fetchAll(); setOutcomeTarget(null); }
    catch(e) { alert(e instanceof Error?e.message:"Failed"); }
  }

  if(loading) return <Spinner />;
  if(error) return <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-700 text-sm">{error}</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between"><div><h1 className="text-xl font-bold text-slate-900">Work Orders</h1><p className="text-slate-500 text-sm">Assign technicians and track work order progress</p></div><button onClick={()=>{setForm({request_id:"",client_id:"",service:SERVICE_TYPES[0] || "Electrical",start_date:today(),completion_date:"",notes:""});setFormErrors({});setCreateOpen(true);}} className="flex items-center gap-2 px-4 py-2 bg-blue-700 text-white rounded-lg text-sm font-medium hover:bg-blue-800"><Plus className="w-4 h-4" /> New Work Order</button></div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">{[{label:"Total",v:orders.length,icon:Wrench,c:"bg-blue-50 text-blue-700"},{label:"Pending",v:pending,icon:Clock,c:"bg-yellow-50 text-yellow-700"},{label:"In Progress",v:inProgress,icon:AlertCircle,c:"bg-blue-50 text-blue-600"},{label:"Completed",v:completed,icon:CheckCircle2,c:"bg-green-50 text-green-700"}].map(s=><div key={s.label} className="bg-white rounded-xl p-4 border border-slate-200"><div className={`w-9 h-9 rounded-lg flex items-center justify-center mb-3 ${s.c}`}><s.icon className="w-4 h-4" /></div><p className="text-2xl font-bold text-slate-900">{s.v}</p><p className="text-slate-400 text-xs mt-0.5">{s.label}</p></div>)}</div>
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" /><input type="text" placeholder="Search by ID, client or technician..." value={search} onChange={e=>setSearch(e.target.value)} className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500" /></div>
          <div className="relative"><select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)} className="pl-3 pr-8 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 appearance-none bg-white">{["All","Pending","Assigned","In Progress","Completed"].map(s=><option key={s}>{s}</option>)}</select><ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" /></div>
        </div>
        <div className="overflow-x-auto"><table className="w-full text-xs"><thead className="bg-slate-50"><tr>{["Work Order","SR Ref","Client","Service","Technician","Start","Completion","Status","Outcome","Actions"].map(h=><th key={h} className="text-left px-4 py-3 text-slate-400 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
          <tbody>{filtered.length===0?<tr><td colSpan={10} className="px-5 py-10 text-center text-slate-400 text-sm">No work orders found.</td></tr>:filtered.map(w=>(
            <tr key={w.id} className="border-t border-slate-50 hover:bg-slate-50 transition-colors">
              <td className="px-4 py-3 font-medium text-blue-600">{w.id}</td><td className="px-4 py-3 text-slate-500">{w.request||"—"}</td><td className="px-4 py-3 font-medium text-slate-800 whitespace-nowrap">{w.client}</td><td className="px-4 py-3 text-slate-600 whitespace-nowrap">{w.service}</td>
              <td className="px-4 py-3 whitespace-nowrap">{w.technician==="Unassigned"?<span className="text-slate-400 italic">Unassigned</span>:<span className="text-slate-700 font-medium">{w.technician}</span>}</td>
              <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{w.start||"—"}</td><td className="px-4 py-3 text-slate-500 whitespace-nowrap">{w.completion||"—"}</td>
              <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${statusStyle[w.status]}`}>{w.status}</span></td>
              <td className="px-4 py-3">{w.outcome==="Success"?<span className="flex items-center gap-1 text-green-600 font-medium whitespace-nowrap"><CheckCheck className="w-3.5 h-3.5" /> Success</span>:w.outcome==="Failure"?<span className="flex items-center gap-1 text-red-500 font-medium whitespace-nowrap"><XCircle className="w-3.5 h-3.5" /> Failure</span>:<span className="text-slate-300">—</span>}</td>
              <td className="px-4 py-3"><div className="flex items-center gap-1">
                {w.status!=="Completed"&&<button onClick={()=>{setAssignTarget(w);const techs=techsForService(w.service);setAssignedEmpId(w.technician_id||(techs[0]?.id||""));}} className="p-1.5 rounded-md text-slate-400 hover:text-purple-600 hover:bg-purple-50"><UserCheck className="w-3.5 h-3.5" /></button>}
                {(w.status==="Assigned"||w.status==="In Progress")&&<button onClick={()=>setOutcomeTarget(w)} className="p-1.5 rounded-md text-slate-400 hover:text-green-600 hover:bg-green-50"><CheckCircle2 className="w-3.5 h-3.5" /></button>}
              </div></td>
            </tr>
          ))}</tbody></table></div>
        <div className="px-5 py-3 border-t border-slate-100"><p className="text-xs text-slate-400">Showing {filtered.length} of {orders.length} work orders</p></div>
      </div>

      {/* CREATE MODAL */}
      {createOpen&&(<div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"><div className="bg-white rounded-2xl w-full max-w-md shadow-2xl"><div className="flex items-center justify-between px-6 py-4 border-b border-slate-100"><h3 className="font-bold text-slate-900">New Work Order</h3><button onClick={()=>setCreateOpen(false)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"><X className="w-4 h-4" /></button></div>
        <div className="px-6 py-5 space-y-4 max-h-[72vh] overflow-y-auto">
          <div><label className="block text-xs font-medium text-slate-700 mb-1.5">SR Reference (optional)</label><input type="text" value={form.request_id} onChange={e=>setForm(f=>({...f,request_id:e.target.value}))} placeholder="e.g. SR-2025" className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500" /></div>
          <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Client <span className="text-red-500">*</span></label><select value={form.client_id} onChange={e=>setForm(f=>({...f,client_id:e.target.value}))} className={`w-full px-3 py-2 rounded-lg border text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 ${formErrors.client_id?"border-red-400 bg-red-50":"border-slate-200"}`}><option value="">— Select client —</option>{clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>{formErrors.client_id&&<p className="text-red-500 text-[11px] mt-1">{formErrors.client_id}</p>}</div>
          <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Service Type</label><select value={form.service} onChange={e=>setForm(f=>({...f,service:e.target.value}))} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500">{SERVICE_TYPES.map(s=><option key={s}>{s}</option>)}</select></div>
          {form.service&&techsForService(form.service).length>0&&<div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5"><p className="text-[11px] font-medium text-slate-500 mb-1">Available for <span className="text-blue-600">{form.service}</span>:</p><div className="flex flex-wrap gap-1.5">{techsForService(form.service).map(t=><span key={t.id} className="px-2 py-0.5 bg-blue-100 text-blue-700 text-[10px] rounded-full font-medium">{t.name}</span>)}</div></div>}
          <div className="grid grid-cols-2 gap-3">
            <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Start Date <span className="text-red-500">*</span></label><input type="date" value={form.start_date} onChange={e=>setForm(f=>({...f,start_date:e.target.value}))} className={`w-full px-3 py-2 rounded-lg border text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 ${formErrors.start_date?"border-red-400 bg-red-50":"border-slate-200"}`} /></div>
            <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Expected Completion</label><input type="date" value={form.completion_date} onChange={e=>setForm(f=>({...f,completion_date:e.target.value}))} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500" /></div>
          </div>
          <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Notes</label><textarea rows={3} value={form.notes} onChange={e=>setForm(f=>({...f,notes:e.target.value}))} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-500" /></div>
        </div>
        <div className="px-6 pb-5 flex gap-3"><button onClick={()=>setCreateOpen(false)} className="flex-1 py-2 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50">Cancel</button><button onClick={handleCreate} disabled={saving} className="flex-1 py-2 bg-blue-700 text-white rounded-lg text-sm font-medium hover:bg-blue-800 disabled:opacity-60">{saving?"Saving…":"Create Order"}</button></div></div></div>)}

      {/* ASSIGN MODAL */}
      {assignTarget&&(<div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"><div className="bg-white rounded-2xl w-full max-w-sm shadow-2xl"><div className="flex items-center justify-between px-6 py-4 border-b border-slate-100"><div><h3 className="font-bold text-slate-900">Assign Technician</h3><p className="text-xs text-slate-400">{assignTarget.id} · {assignTarget.service}</p></div><button onClick={()=>setAssignTarget(null)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"><X className="w-4 h-4" /></button></div>
        <div className="px-6 py-5 space-y-3">
          {techsForService(assignTarget.service).length===0?(<div className="flex items-center gap-2 bg-yellow-50 border border-yellow-200 rounded-lg px-3 py-2.5"><AlertTriangle className="w-4 h-4 text-yellow-500 shrink-0" /><p className="text-xs text-yellow-700">No technicians available for this service.</p></div>):techsForService(assignTarget.service).map(t=>(
            <label key={t.id} className={`flex items-center gap-3 px-4 py-3 rounded-xl border cursor-pointer transition-all ${assignedEmpId===t.id?"border-blue-500 bg-blue-50":"border-slate-200 hover:border-slate-300"}`}>
              <input type="radio" name="tech" value={t.id} checked={assignedEmpId===t.id} onChange={()=>setAssignedEmpId(t.id)} className="accent-blue-600" />
              <div><p className="text-sm font-medium text-slate-800">{t.name}</p><p className="text-[11px] text-slate-400">{t.department} · {assignTarget.service}</p></div>
            </label>
          ))}
        </div>
        <div className="px-6 pb-5 flex gap-3"><button onClick={()=>setAssignTarget(null)} className="flex-1 py-2 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50">Cancel</button><button onClick={handleAssign} disabled={!assignedEmpId||saving} className="flex-1 py-2 bg-purple-600 text-white rounded-lg text-sm font-medium hover:bg-purple-700 disabled:opacity-40">{saving?"Assigning…":"Assign & Update"}</button></div></div></div>)}

      {/* OUTCOME MODAL */}
      {outcomeTarget&&(<div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"><div className="bg-white rounded-2xl w-full max-w-sm shadow-2xl"><div className="flex items-center justify-between px-6 py-4 border-b border-slate-100"><div><h3 className="font-bold text-slate-900">Mark as Completed</h3><p className="text-xs text-slate-400">{outcomeTarget.id} · {outcomeTarget.client}</p></div><button onClick={()=>setOutcomeTarget(null)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"><X className="w-4 h-4" /></button></div><div className="px-6 py-6"><p className="text-sm text-slate-600 mb-5 text-center">Was the work completed successfully?</p><div className="flex gap-3"><button onClick={()=>handleOutcome("Success")} className="flex-1 flex flex-col items-center gap-2 py-4 rounded-xl border-2 border-green-200 bg-green-50 hover:border-green-400 hover:bg-green-100 group"><CheckCheck className="w-7 h-7 text-green-500 group-hover:scale-110 transition-transform" /><span className="text-sm font-semibold text-green-700">Success</span></button><button onClick={()=>handleOutcome("Failure")} className="flex-1 flex flex-col items-center gap-2 py-4 rounded-xl border-2 border-red-200 bg-red-50 hover:border-red-400 hover:bg-red-100 group"><XCircle className="w-7 h-7 text-red-500 group-hover:scale-110 transition-transform" /><span className="text-sm font-semibold text-red-600">Failure</span></button></div></div></div></div>)}
    </div>
  );
}
