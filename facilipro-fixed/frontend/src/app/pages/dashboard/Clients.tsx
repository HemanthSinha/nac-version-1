import { useState, useEffect, useMemo } from "react";
import { UserCheck, Building, FileCheck, AlertCircle, Plus, Search, ChevronDown, Pencil, Trash2, X, AlertTriangle } from "lucide-react";
import { clientsApi } from "../../../services/api";
import { useSettings } from "../../../context/SettingsContext";

type ClientStatus = "Active"|"Expiring"|"Expired";
interface Client { id:string; name:string; contact_person:string; phone:string; email:string; contract_type:string; contract_end:string; status:ClientStatus; }
const statusStyle:Record<ClientStatus,string> = { Active:"bg-green-100 text-green-700", Expiring:"bg-yellow-100 text-yellow-700", Expired:"bg-red-100 text-red-700" };

function formatDate(iso:string) { if(!iso) return "—"; return new Date(iso+"T00:00:00").toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"}); }
function deriveStatus(contractEnd:string, dbStatus:string):ClientStatus {
  if(dbStatus==="Inactive") return "Expired";
  if(!contractEnd) return dbStatus as ClientStatus;
  const daysLeft = (new Date(contractEnd).getTime() - Date.now()) / 86400000;
  if(daysLeft < 0) return "Expired";
  if(daysLeft <= 60) return "Expiring";
  return "Active";
}
function nextId(list:Client[]) { const nums=list.map(c=>parseInt(c.id.replace("CLT-",""))).filter(Boolean); return `CLT-${String(Math.max(...nums,0)+1).padStart(3,"0")}`; }
function Spinner() { return <div className="flex items-center justify-center py-20"><div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" /></div>; }

export function DashboardClients() {
  const { settings } = useSettings();
  const CONTRACT_TYPES = settings.contract_types;
  const EMPTY_FORM = { name:"", contact_person:"", phone:"", email:"", contract_type: CONTRACT_TYPES[0] || "Full Facility Management", contract_end:"", status:"Active" as ClientStatus };
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string|null>(null);
  const [search, setSearch] = useState("");
  const [contractFilter, setContractFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [addOpen, setAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Client|null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Client|null>(null);
  const [form, setForm] = useState({...EMPTY_FORM});
  const [formErrors, setFormErrors] = useState<Record<string,string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => { fetchData(); }, []);

  async function fetchData() {
    try { setLoading(true); setError(null);
      const res = await clientsApi.list({ limit:"100" });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mapped = (res.data as any[]).map(r => ({
        id: r.id, name: r.name,
        contact_person: r.contact_person ?? "",
        phone: r.phone ?? "", email: r.email ?? "",
        contract_type: r.contract_type ?? (r.services?.[0] ?? ""),
        contract_end: r.contract_end ? r.contract_end.split("T")[0] : "",
        status: deriveStatus(r.contract_end ? r.contract_end.split("T")[0] : "", r.status),
      }));
      setClients(mapped);
    } catch(e) { setError(e instanceof Error ? e.message : "Failed to load"); }
    finally { setLoading(false); }
  }

  const filtered = useMemo(() => clients.filter(c => {
    const q=search.toLowerCase(); const matchSearch=c.name.toLowerCase().includes(q)||c.contact_person.toLowerCase().includes(q)||c.id.toLowerCase().includes(q);
    return matchSearch && (contractFilter==="All"||c.contract_type===contractFilter) && (statusFilter==="All"||c.status===statusFilter);
  }), [clients, search, contractFilter, statusFilter]);

  const active=clients.filter(c=>c.status==="Active").length, expiring=clients.filter(c=>c.status==="Expiring").length, expired=clients.filter(c=>c.status==="Expired").length;

  function validate(f:typeof EMPTY_FORM) {
    const e:Record<string,string>={};
    if(!f.name.trim()) e.name="Client name required."; if(!f.contact_person.trim()) e.contact_person="Contact person required.";
    if(!f.phone.trim()) e.phone="Phone required."; if(!f.email.trim()) e.email="Email required.";
    else if(!/\S+@\S+\.\S+/.test(f.email)) e.email="Valid email required."; if(!f.contract_end) e.contract_end="Contract end date required.";
    setFormErrors(e); return Object.keys(e).length===0;
  }

  async function handleAdd() {
    if(!validate(form)) return; setSaving(true);
    try {
      const dbStatus = form.status==="Expired"?"Inactive":form.status==="Expiring"?"Active":"Active";
      await clientsApi.create({ id:nextId(clients), name:form.name, contact_person:form.contact_person, phone:form.phone, email:form.email, contract_type:form.contract_type, services:[form.contract_type], contract_end:form.contract_end, status:dbStatus });
      await fetchData(); setAddOpen(false); setForm({...EMPTY_FORM});
    } catch(e) { alert(e instanceof Error?e.message:"Save failed"); }
    finally { setSaving(false); }
  }

  async function handleEditSave() {
    if(!editTarget) return;
    const f:typeof EMPTY_FORM = { name:editTarget.name, contact_person:editTarget.contact_person, phone:editTarget.phone, email:editTarget.email, contract_type:editTarget.contract_type, contract_end:editTarget.contract_end, status:editTarget.status };
    if(!validate(f)) return; setSaving(true);
    try {
      const dbStatus = editTarget.status==="Expired"?"Inactive":editTarget.status==="Expiring"?"Active":"Active";
      await clientsApi.update(editTarget.id, { name:editTarget.name, contact_person:editTarget.contact_person, phone:editTarget.phone, email:editTarget.email, contract_type:editTarget.contract_type, services:[editTarget.contract_type], contract_end:editTarget.contract_end, status:dbStatus });
      await fetchData(); setEditTarget(null);
    } catch(e) { alert(e instanceof Error?e.message:"Save failed"); }
    finally { setSaving(false); }
  }

  async function handleDelete() {
    if(!deleteTarget) return;
    try { await clientsApi.delete(deleteTarget.id); await fetchData(); setDeleteTarget(null); }
    catch(e) { alert(e instanceof Error?e.message:"Delete failed"); }
  }

  const cls=(err?:string)=>`w-full px-3 py-2 rounded-lg border text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 ${err?"border-red-400 bg-red-50":"border-slate-200"}`;

  if(loading) return <Spinner />;
  if(error) return <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-700 text-sm">{error}</div>;

  const FormFields = ({ values, onChange }:{ values:typeof EMPTY_FORM; onChange:(k:keyof typeof EMPTY_FORM, v:string)=>void }) => (
    <div className="space-y-4">
      <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Company / Client Name <span className="text-red-500">*</span></label><input type="text" value={values.name} onChange={e=>onChange("name",e.target.value)} placeholder="e.g. Marina Heights" className={cls(formErrors.name)} />{formErrors.name&&<p className="text-red-500 text-[11px] mt-1">{formErrors.name}</p>}</div>
      <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Contact Person <span className="text-red-500">*</span></label><input type="text" value={values.contact_person} onChange={e=>onChange("contact_person",e.target.value)} className={cls(formErrors.contact_person)} />{formErrors.contact_person&&<p className="text-red-500 text-[11px] mt-1">{formErrors.contact_person}</p>}</div>
      <div className="grid grid-cols-2 gap-3">
        <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Phone <span className="text-red-500">*</span></label><input type="tel" value={values.phone} onChange={e=>onChange("phone",e.target.value)} className={cls(formErrors.phone)} />{formErrors.phone&&<p className="text-red-500 text-[11px] mt-1">{formErrors.phone}</p>}</div>
        <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Email <span className="text-red-500">*</span></label><input type="email" value={values.email} onChange={e=>onChange("email",e.target.value)} className={cls(formErrors.email)} />{formErrors.email&&<p className="text-red-500 text-[11px] mt-1">{formErrors.email}</p>}</div>
      </div>
      <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Service Contract</label><select value={values.contract_type} onChange={e=>onChange("contract_type",e.target.value)} className={cls()}>{CONTRACT_TYPES.map(c=><option key={c}>{c}</option>)}</select></div>
      <div className="grid grid-cols-2 gap-3">
        <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Contract End Date <span className="text-red-500">*</span></label><input type="date" value={values.contract_end} onChange={e=>onChange("contract_end",e.target.value)} className={cls(formErrors.contract_end)} />{formErrors.contract_end&&<p className="text-red-500 text-[11px] mt-1">{formErrors.contract_end}</p>}</div>
        <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Status</label><select value={values.status} onChange={e=>onChange("status",e.target.value)} className={cls()}>{(["Active","Expiring","Expired"] as ClientStatus[]).map(s=><option key={s}>{s}</option>)}</select></div>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div><h1 className="text-xl font-bold text-slate-900">Clients</h1><p className="text-slate-500 text-sm">Manage client records and service contracts</p></div>
        <button onClick={()=>{setForm({...EMPTY_FORM});setFormErrors({});setAddOpen(true);}} className="flex items-center gap-2 px-4 py-2 bg-blue-700 text-white rounded-lg text-sm font-medium hover:bg-blue-800"><Plus className="w-4 h-4" /> Add Client</button>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[{label:"Total Clients",v:clients.length,icon:UserCheck,c:"bg-blue-50 text-blue-700"},{label:"Active Contracts",v:active,icon:FileCheck,c:"bg-green-50 text-green-700"},{label:"Expiring Soon",v:expiring,icon:AlertCircle,c:"bg-yellow-50 text-yellow-700"},{label:"Expired",v:expired,icon:Building,c:"bg-red-50 text-red-700"}].map(s=>(
          <div key={s.label} className="bg-white rounded-xl p-4 border border-slate-200"><div className={`w-9 h-9 rounded-lg flex items-center justify-center mb-3 ${s.c}`}><s.icon className="w-4 h-4" /></div><p className="text-2xl font-bold text-slate-900">{s.v}</p><p className="text-slate-400 text-xs mt-0.5">{s.label}</p></div>
        ))}
      </div>
      {(expiring+expired)>0&&<div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4 flex items-start gap-3"><AlertCircle className="w-4 h-4 text-yellow-600 shrink-0 mt-0.5" /><div><p className="text-yellow-800 text-sm font-semibold">Contract Alert</p><p className="text-yellow-700 text-xs mt-0.5">{expiring} expiring soon · {expired} already expired. Please follow up for renewal.</p></div></div>}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" /><input type="text" placeholder="Search by name, contact or ID..." value={search} onChange={e=>setSearch(e.target.value)} className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500" /></div>
          <div className="flex gap-2">
            <div className="relative"><select value={contractFilter} onChange={e=>setContractFilter(e.target.value)} className="pl-3 pr-7 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 appearance-none bg-white">{["All",...CONTRACT_TYPES].map(c=><option key={c}>{c}</option>)}</select><ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" /></div>
            <div className="relative"><select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)} className="pl-3 pr-7 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 appearance-none bg-white">{["All","Active","Expiring","Expired"].map(s=><option key={s}>{s}</option>)}</select><ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" /></div>
          </div>
        </div>
        <div className="overflow-x-auto"><table className="w-full text-xs"><thead className="bg-slate-50"><tr>{["Client ID","Client Name","Contact Person","Phone","Email","Service Contract","Contract End","Status","Actions"].map(h=><th key={h} className="text-left px-4 py-3 text-slate-400 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
          <tbody>{filtered.length===0?(<tr><td colSpan={9} className="px-5 py-10 text-center text-slate-400 text-sm">No clients found.</td></tr>):filtered.map(c=>(
            <tr key={c.id} className="border-t border-slate-50 hover:bg-slate-50 transition-colors">
              <td className="px-4 py-3 font-medium text-blue-600">{c.id}</td><td className="px-4 py-3 font-medium text-slate-800 whitespace-nowrap">{c.name}</td>
              <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{c.contact_person}</td><td className="px-4 py-3 text-slate-600 whitespace-nowrap">{c.phone}</td>
              <td className="px-4 py-3 text-slate-500">{c.email}</td><td className="px-4 py-3 text-slate-600 whitespace-nowrap">{c.contract_type}</td>
              <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{formatDate(c.contract_end)}</td>
              <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${statusStyle[c.status]}`}>{c.status}</span></td>
              <td className="px-4 py-3"><div className="flex items-center gap-1"><button onClick={()=>{setEditTarget({...c});setFormErrors({});}} className="p-1.5 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50"><Pencil className="w-3.5 h-3.5" /></button><button onClick={()=>setDeleteTarget(c)} className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50"><Trash2 className="w-3.5 h-3.5" /></button></div></td>
            </tr>
          ))}</tbody>
        </table></div>
        <div className="px-5 py-3 border-t border-slate-100"><p className="text-xs text-slate-400">Showing {filtered.length} of {clients.length} clients</p></div>
      </div>

      {addOpen&&(<div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"><div className="bg-white rounded-2xl w-full max-w-md shadow-2xl"><div className="flex items-center justify-between px-6 py-4 border-b border-slate-100"><h3 className="font-bold text-slate-900">Add New Client</h3><button onClick={()=>setAddOpen(false)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"><X className="w-4 h-4" /></button></div><div className="px-6 py-5 max-h-[72vh] overflow-y-auto"><FormFields values={form} onChange={(k,v)=>setForm(f=>({...f,[k]:v}))} /></div><div className="px-6 pb-5 flex gap-3"><button onClick={()=>setAddOpen(false)} className="flex-1 py-2 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50">Cancel</button><button onClick={handleAdd} disabled={saving} className="flex-1 py-2 bg-blue-700 text-white rounded-lg text-sm font-medium hover:bg-blue-800 disabled:opacity-60">{saving?"Saving…":"Save Client"}</button></div></div></div>)}

      {editTarget&&(<div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"><div className="bg-white rounded-2xl w-full max-w-md shadow-2xl"><div className="flex items-center justify-between px-6 py-4 border-b border-slate-100"><div><h3 className="font-bold text-slate-900">Edit Client</h3><p className="text-xs text-slate-400">{editTarget.id}</p></div><button onClick={()=>setEditTarget(null)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"><X className="w-4 h-4" /></button></div><div className="px-6 py-5 max-h-[72vh] overflow-y-auto"><FormFields values={{name:editTarget.name,contact_person:editTarget.contact_person,phone:editTarget.phone,email:editTarget.email,contract_type:editTarget.contract_type,contract_end:editTarget.contract_end,status:editTarget.status}} onChange={(k,v)=>setEditTarget(t=>t?{...t,[k]:v}:t)} /></div><div className="px-6 pb-5 flex gap-3"><button onClick={()=>setEditTarget(null)} className="flex-1 py-2 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50">Cancel</button><button onClick={handleEditSave} disabled={saving} className="flex-1 py-2 bg-blue-700 text-white rounded-lg text-sm font-medium hover:bg-blue-800 disabled:opacity-60">{saving?"Saving…":"Save Changes"}</button></div></div></div>)}

      {deleteTarget&&(<div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"><div className="bg-white rounded-2xl w-full max-w-sm shadow-2xl"><div className="px-6 py-6 text-center"><div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-4"><AlertTriangle className="w-5 h-5 text-red-600" /></div><h3 className="font-bold text-slate-900 mb-1">Delete Client?</h3><p className="text-sm text-slate-500">Delete <span className="font-semibold text-slate-700">{deleteTarget.name}</span>? This cannot be undone.</p></div><div className="px-6 pb-5 flex gap-3"><button onClick={()=>setDeleteTarget(null)} className="flex-1 py-2 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50">Cancel</button><button onClick={handleDelete} className="flex-1 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700">Yes, Delete</button></div></div></div>)}
    </div>
  );
}
