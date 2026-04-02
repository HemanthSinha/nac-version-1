import { useState, useEffect, useMemo } from "react";
import { ClipboardList, Clock, Wrench, CheckCircle2, Plus, Search, ChevronDown, X, Pencil, CheckCheck, XCircle } from "lucide-react";
import { serviceRequestsApi, clientsApi } from "../../../services/api";
import { useSettings } from "../../../context/SettingsContext";

type Priority = "High"|"Medium"|"Low";
type SRStatus = "Pending"|"Assigned"|"In Progress"|"Completed";
type Outcome = "Success"|"Failure"|null;
interface SR { id:string; client:string; client_id:string; service:string; date:string; priority:Priority; status:SRStatus; technician:string; description:string; outcome:Outcome; }
interface ClientOpt { id:string; name:string; }
const statusStyle:Record<SRStatus,string> = { Pending:"bg-yellow-100 text-yellow-700", Assigned:"bg-purple-100 text-purple-700", "In Progress":"bg-blue-100 text-blue-700", Completed:"bg-green-100 text-green-700" };
const priorityStyle:Record<Priority,string> = { High:"text-red-600 font-semibold", Medium:"text-yellow-600 font-semibold", Low:"text-green-600 font-semibold" };
function today() { return new Date().toISOString().split("T")[0]; }
function nextId(list:SR[]) { const nums=list.map(r=>parseInt(r.id.replace("SR-",""))).filter(Boolean); return `SR-${Math.max(...nums,2024)+1}`; }
function Spinner() { return <div className="flex items-center justify-center py-20"><div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" /></div>; }

export function ServiceRequests() {
  const { settings } = useSettings();
  const SERVICE_TYPES = settings.service_types;
  const [requests, setRequests] = useState<SR[]>([]);
  const [clients, setClients] = useState<ClientOpt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string|null>(null);
  const [search, setSearch] = useState(""); const [svcFilter, setSvcFilter] = useState("All"); const [statusFilter, setStatusFilter] = useState("All");
  const [createOpen, setCreateOpen] = useState(false); const [editTarget, setEditTarget] = useState<SR|null>(null); const [outcomeTarget, setOutcomeTarget] = useState<SR|null>(null);
  const [form, setForm] = useState({ client_id:"", service:SERVICE_TYPES[0] || "Electrical" || "Electrical", date:today(), priority:"Medium" as Priority, description:"" });
  const [formErrors, setFormErrors] = useState<Record<string,string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => { fetchAll(); }, []);

  async function fetchAll() {
    try { setLoading(true); setError(null);
      const [srRes, cliRes] = await Promise.all([serviceRequestsApi.list({limit:"100"}), clientsApi.list({limit:"100"})]);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setRequests((srRes.data as any[]).map(r => ({ id:r.id, client:r.client_name||r.client_id, client_id:r.client_id||"", service:r.service_type, date:r.requested_date?.split("T")[0]||r.requested_date, priority:r.priority, status:r.status, technician:r.technician_name||"Unassigned", description:r.description||"", outcome:r.outcome||null })));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setClients((cliRes.data as any[]).map(c=>({id:c.id,name:c.name})));
    } catch(e) { setError(e instanceof Error?e.message:"Failed to load"); }
    finally { setLoading(false); }
  }

  const filtered = useMemo(() => requests.filter(r => { const q=search.toLowerCase(); return (r.id.toLowerCase().includes(q)||r.client.toLowerCase().includes(q)) && (svcFilter==="All"||r.service===svcFilter) && (statusFilter==="All"||r.status===statusFilter); }), [requests,search,svcFilter,statusFilter]);
  const pending=requests.filter(r=>r.status==="Pending").length, assigned=requests.filter(r=>r.status==="Assigned").length, inProgress=requests.filter(r=>r.status==="In Progress").length, completed=requests.filter(r=>r.status==="Completed").length;

  function validate() { const e:Record<string,string>={}; if(!form.client_id) e.client_id="Client required."; if(!form.date) e.date="Date required."; setFormErrors(e); return Object.keys(e).length===0; }

  async function handleCreate() {
    if(!validate()) return; setSaving(true);
    try {
      const id = nextId(requests);
      await serviceRequestsApi.create({ id, client_id:form.client_id, service_type:form.service, description:form.description, priority:form.priority });
      await fetchAll(); setCreateOpen(false); setForm({client_id:"",service:SERVICE_TYPES[0] || "Electrical",date:today(),priority:"Medium",description:""});
    } catch(e) { alert(e instanceof Error?e.message:"Failed"); } finally { setSaving(false); }
  }

  async function handleEditSave() {
    if(!editTarget) return; setSaving(true);
    try { await serviceRequestsApi.update(editTarget.id, { service_type:editTarget.service, description:editTarget.description, priority:editTarget.priority, status:editTarget.status }); await fetchAll(); setEditTarget(null); }
    catch(e) { alert(e instanceof Error?e.message:"Failed"); } finally { setSaving(false); }
  }

  async function handleOutcome(outcome:"Success"|"Failure") {
    if(!outcomeTarget) return;
    try { await serviceRequestsApi.update(outcomeTarget.id, { status:"Completed", outcome }); await fetchAll(); setOutcomeTarget(null); }
    catch(e) { alert(e instanceof Error?e.message:"Failed"); }
  }

  if(loading) return <Spinner />;
  if(error) return <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-700 text-sm">{error}</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between"><div><h1 className="text-xl font-bold text-slate-900">Service Requests</h1><p className="text-slate-500 text-sm">Manage and track all facility service requests</p></div><button onClick={()=>{setForm({client_id:"",service:SERVICE_TYPES[0] || "Electrical",date:today(),priority:"Medium",description:""});setFormErrors({});setCreateOpen(true);}} className="flex items-center gap-2 px-4 py-2 bg-blue-700 text-white rounded-lg text-sm font-medium hover:bg-blue-800"><Plus className="w-4 h-4" /> Create Request</button></div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">{[{label:"Pending",v:pending,icon:Clock,c:"bg-yellow-50 text-yellow-700"},{label:"Assigned",v:assigned,icon:ClipboardList,c:"bg-purple-50 text-purple-700"},{label:"In Progress",v:inProgress,icon:Wrench,c:"bg-blue-50 text-blue-700"},{label:"Completed",v:completed,icon:CheckCircle2,c:"bg-green-50 text-green-700"}].map(s=><div key={s.label} className="bg-white rounded-xl p-4 border border-slate-200"><div className={`w-9 h-9 rounded-lg flex items-center justify-center mb-3 ${s.c}`}><s.icon className="w-4 h-4" /></div><p className="text-2xl font-bold text-slate-900">{s.v}</p><p className="text-slate-400 text-xs mt-0.5">{s.label}</p></div>)}</div>
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" /><input type="text" placeholder="Search by ID or client..." value={search} onChange={e=>setSearch(e.target.value)} className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500" /></div>
          <div className="flex gap-2">
            <div className="relative"><select value={svcFilter} onChange={e=>setSvcFilter(e.target.value)} className="pl-3 pr-7 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 appearance-none bg-white">{["All",...SERVICE_TYPES].map(s=><option key={s}>{s}</option>)}</select><ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" /></div>
            <div className="relative"><select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)} className="pl-3 pr-7 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 appearance-none bg-white">{["All","Pending","Assigned","In Progress","Completed"].map(s=><option key={s}>{s}</option>)}</select><ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" /></div>
          </div>
        </div>
        <div className="overflow-x-auto"><table className="w-full text-xs"><thead className="bg-slate-50"><tr>{["Request ID","Client","Service","Date","Priority","Status","Technician","Outcome","Actions"].map(h=><th key={h} className="text-left px-4 py-3 text-slate-400 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
          <tbody>{filtered.length===0?<tr><td colSpan={9} className="px-5 py-10 text-center text-slate-400 text-sm">No requests found.</td></tr>:filtered.map(r=>(
            <tr key={r.id} className="border-t border-slate-50 hover:bg-slate-50 transition-colors">
              <td className="px-4 py-3 font-medium text-blue-600">{r.id}</td><td className="px-4 py-3 font-medium text-slate-800 whitespace-nowrap">{r.client}</td><td className="px-4 py-3 text-slate-600 whitespace-nowrap">{r.service}</td><td className="px-4 py-3 text-slate-500 whitespace-nowrap">{r.date}</td>
              <td className={`px-4 py-3 ${priorityStyle[r.priority]}`}>{r.priority}</td>
              <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${statusStyle[r.status]}`}>{r.status}</span></td>
              <td className="px-4 py-3 whitespace-nowrap">{r.technician==="Unassigned"?<span className="text-slate-400 italic">Unassigned</span>:<span className="text-slate-700">{r.technician}</span>}</td>
              <td className="px-4 py-3">{r.outcome==="Success"?<span className="flex items-center gap-1 text-green-600 font-medium whitespace-nowrap"><CheckCheck className="w-3.5 h-3.5" /> Success</span>:r.outcome==="Failure"?<span className="flex items-center gap-1 text-red-500 font-medium whitespace-nowrap"><XCircle className="w-3.5 h-3.5" /> Failure</span>:<span className="text-slate-300">—</span>}</td>
              <td className="px-4 py-3"><div className="flex items-center gap-1">
                <button onClick={()=>setEditTarget({...r})} className="p-1.5 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50"><Pencil className="w-3.5 h-3.5" /></button>
                {(r.status==="Assigned"||r.status==="In Progress")&&<button onClick={()=>setOutcomeTarget(r)} className="p-1.5 rounded-md text-slate-400 hover:text-green-600 hover:bg-green-50"><CheckCircle2 className="w-3.5 h-3.5" /></button>}
              </div></td>
            </tr>
          ))}</tbody></table></div>
        <div className="px-5 py-3 border-t border-slate-100"><p className="text-xs text-slate-400">Showing {filtered.length} of {requests.length} requests</p></div>
      </div>

      {createOpen&&(<div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"><div className="bg-white rounded-2xl w-full max-w-md shadow-2xl"><div className="flex items-center justify-between px-6 py-4 border-b border-slate-100"><h3 className="font-bold text-slate-900">Create Service Request</h3><button onClick={()=>setCreateOpen(false)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"><X className="w-4 h-4" /></button></div>
        <div className="px-6 py-5 space-y-4 max-h-[72vh] overflow-y-auto">
          <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Client <span className="text-red-500">*</span></label><select value={form.client_id} onChange={e=>setForm(f=>({...f,client_id:e.target.value}))} className={`w-full px-3 py-2 rounded-lg border text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 ${formErrors.client_id?"border-red-400 bg-red-50":"border-slate-200"}`}><option value="">— Select client —</option>{clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>{formErrors.client_id&&<p className="text-red-500 text-[11px] mt-1">{formErrors.client_id}</p>}</div>
          <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Service Type</label><select value={form.service} onChange={e=>setForm(f=>({...f,service:e.target.value}))} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500">{SERVICE_TYPES.map(s=><option key={s}>{s}</option>)}</select></div>
          <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Priority</label><select value={form.priority} onChange={e=>setForm(f=>({...f,priority:e.target.value as Priority}))} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500">{["High","Medium","Low"].map(p=><option key={p}>{p}</option>)}</select></div>
          <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Requested Date <span className="text-red-500">*</span></label><input type="date" value={form.date} onChange={e=>setForm(f=>({...f,date:e.target.value}))} className={`w-full px-3 py-2 rounded-lg border text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 ${formErrors.date?"border-red-400 bg-red-50":"border-slate-200"}`} /></div>
          <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Description</label><textarea rows={3} value={form.description} onChange={e=>setForm(f=>({...f,description:e.target.value}))} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-500" /></div>
        </div>
        <div className="px-6 pb-5 flex gap-3"><button onClick={()=>setCreateOpen(false)} className="flex-1 py-2 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50">Cancel</button><button onClick={handleCreate} disabled={saving} className="flex-1 py-2 bg-blue-700 text-white rounded-lg text-sm font-medium hover:bg-blue-800 disabled:opacity-60">{saving?"Saving…":"Submit Request"}</button></div></div></div>)}

      {editTarget&&(<div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"><div className="bg-white rounded-2xl w-full max-w-md shadow-2xl"><div className="flex items-center justify-between px-6 py-4 border-b border-slate-100"><div><h3 className="font-bold text-slate-900">Edit Request</h3><p className="text-xs text-slate-400">{editTarget.id}</p></div><button onClick={()=>setEditTarget(null)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"><X className="w-4 h-4" /></button></div>
        <div className="px-6 py-5 space-y-4 max-h-[72vh] overflow-y-auto">
          {[{label:"Service Type",key:"service",opts:SERVICE_TYPES},{label:"Priority",key:"priority",opts:["High","Medium","Low"]},{label:"Status",key:"status",opts:["Pending","Assigned","In Progress","Completed"]}].map(({label,key,opts})=>(
            <div key={key}><label className="block text-xs font-medium text-slate-700 mb-1.5">{label}</label><select value={(editTarget as Record<string,string>)[key]} onChange={e=>setEditTarget(t=>t?{...t,[key]:e.target.value}:t)} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500">{opts.map(o=><option key={o}>{o}</option>)}</select></div>
          ))}
          <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Description</label><textarea rows={3} value={editTarget.description} onChange={e=>setEditTarget(t=>t?{...t,description:e.target.value}:t)} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-500" /></div>
        </div>
        <div className="px-6 pb-5 flex gap-3"><button onClick={()=>setEditTarget(null)} className="flex-1 py-2 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50">Cancel</button><button onClick={handleEditSave} disabled={saving} className="flex-1 py-2 bg-blue-700 text-white rounded-lg text-sm font-medium hover:bg-blue-800 disabled:opacity-60">{saving?"Saving…":"Save Changes"}</button></div></div></div>)}

      {outcomeTarget&&(<div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"><div className="bg-white rounded-2xl w-full max-w-sm shadow-2xl"><div className="flex items-center justify-between px-6 py-4 border-b border-slate-100"><div><h3 className="font-bold text-slate-900">Mark as Completed</h3><p className="text-xs text-slate-400">{outcomeTarget.id} · {outcomeTarget.client}</p></div><button onClick={()=>setOutcomeTarget(null)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"><X className="w-4 h-4" /></button></div><div className="px-6 py-6"><p className="text-sm text-slate-600 mb-5 text-center">Was the service completed successfully?</p><div className="flex gap-3"><button onClick={()=>handleOutcome("Success")} className="flex-1 flex flex-col items-center gap-2 py-4 rounded-xl border-2 border-green-200 bg-green-50 hover:border-green-400 hover:bg-green-100 group"><CheckCheck className="w-7 h-7 text-green-500 group-hover:scale-110 transition-transform" /><span className="text-sm font-semibold text-green-700">Success</span></button><button onClick={()=>handleOutcome("Failure")} className="flex-1 flex flex-col items-center gap-2 py-4 rounded-xl border-2 border-red-200 bg-red-50 hover:border-red-400 hover:bg-red-100 group"><XCircle className="w-7 h-7 text-red-500 group-hover:scale-110 transition-transform" /><span className="text-sm font-semibold text-red-600">Failure</span></button></div></div></div></div>)}
    </div>
  );
}
