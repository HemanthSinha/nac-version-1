import { useState, useEffect } from "react";
import { Users, UserCheck, UserX, Briefcase, Plus, Search, Filter, Pencil, Trash2, X, ChevronDown, AlertTriangle } from "lucide-react";
import { employeesApi } from "../../../services/api";
import { useSettings } from "../../../context/SettingsContext";

const STATUSES = ["Active","Inactive","On Leave"] as const;
type Status = typeof STATUSES[number];

interface Employee { id:string; name:string; phone:string; department:string; role:string; joined_date:string; status:Status; }
const statusStyle:Record<Status,string> = { Active:"bg-green-100 text-green-700", Inactive:"bg-red-100 text-red-700", "On Leave":"bg-yellow-100 text-yellow-700" };

function fmtDate(iso:string) { if(!iso) return "—"; return new Date(iso).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"}); }
function nextId(employees:Employee[]) { const nums=employees.map(e=>parseInt(e.id.replace("EMP-",""))).filter(Boolean); const max=nums.length?Math.max(...nums):0; return `EMP-${String(max+1).padStart(3,"0")}`; }
function Spinner() { return <div className="flex items-center justify-center py-20"><div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" /></div>; }

export function Employees() {
  const { settings } = useSettings();
  const DEPARTMENTS = settings.departments;
  const EMPTY_FORM = { name:"", phone:"", department: DEPARTMENTS[0] || "Electrical", role:"", joined_date:"", status:"Active" as Status };
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string|null>(null);
  const [search, setSearch] = useState("");
  const [dept, setDept] = useState("All");
  const [modal, setModal] = useState<null|"add"|Employee>(null);
  const [form, setForm] = useState({...EMPTY_FORM});
  const [errors, setErrors] = useState<Record<string,string>>({});
  const [deleteTarget, setDeleteTarget] = useState<Employee|null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => { fetchData(); }, []);

  async function fetchData() {
    try { setLoading(true); setError(null);
      const res = await employeesApi.list({ limit:"100" });
      setEmployees(res.data as Employee[]);
    } catch(e) { setError(e instanceof Error ? e.message : "Failed to load"); }
    finally { setLoading(false); }
  }

  const filtered = employees.filter(e => {
    const q = search.toLowerCase();
    return (e.name.toLowerCase().includes(q)||e.id.toLowerCase().includes(q)) && (dept==="All"||e.department===dept);
  });

  const totalActive   = employees.filter(e=>e.status==="Active").length;
  const totalInactive = employees.filter(e=>e.status==="Inactive").length;
  const deptCount     = new Set(employees.map(e=>e.department)).size;

  function validate() {
    const e:Record<string,string>={};
    if(!form.name.trim()) e.name="Full name is required.";
    if(!form.phone.trim()) e.phone="Phone required.";
    if(!form.role.trim()) e.role="Role required.";
    if(!form.joined_date) e.joined_date="Joining date required.";
    setErrors(e); return Object.keys(e).length===0;
  }

  async function handleSave() {
    if(!validate()) return;
    setSaving(true);
    try {
      if(modal==="add") {
        const newId = nextId(employees);
        await employeesApi.create({ id:newId, name:form.name, phone:form.phone, department:form.department, role:form.role, joined_date:form.joined_date, status:form.status });
      } else {
        const target = modal as Employee;
        await employeesApi.update(target.id, { name:form.name, phone:form.phone, department:form.department, role:form.role, joined_date:form.joined_date, status:form.status });
      }
      await fetchData(); setModal(null);
    } catch(e) { alert(e instanceof Error ? e.message : "Save failed"); }
    finally { setSaving(false); }
  }

  async function handleDelete() {
    if(!deleteTarget) return;
    try { await employeesApi.delete(deleteTarget.id); await fetchData(); setDeleteTarget(null); }
    catch(e) { alert(e instanceof Error ? e.message : "Delete failed"); }
  }

  function openAdd() { setForm({...EMPTY_FORM}); setErrors({}); setModal("add"); }
  function openEdit(emp:Employee) { setForm({name:emp.name,phone:emp.phone,department:emp.department,role:emp.role,joined_date:emp.joined_date||"",status:emp.status}); setErrors({}); setModal(emp); }
  const isEditing = modal!==null && modal!=="add";

  if(loading) return <Spinner />;
  if(error) return <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-700 text-sm">{error}</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div><h1 className="text-xl font-bold text-slate-900">Employees</h1><p className="text-slate-500 text-sm">Manage all employee profiles and records</p></div>
        <button onClick={openAdd} className="flex items-center gap-2 px-4 py-2 bg-blue-700 text-white rounded-lg text-sm font-medium hover:bg-blue-800 transition-colors"><Plus className="w-4 h-4" /> Add Employee</button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[{label:"Total Employees",value:employees.length,icon:Users,c:"bg-blue-50 text-blue-700"},{label:"Active",value:totalActive,icon:UserCheck,c:"bg-green-50 text-green-700"},{label:"Inactive",value:totalInactive,icon:UserX,c:"bg-red-50 text-red-700"},{label:"Departments",value:deptCount,icon:Briefcase,c:"bg-purple-50 text-purple-700"}].map(s=>(
          <div key={s.label} className="bg-white rounded-xl p-4 border border-slate-200">
            <div className={`w-9 h-9 rounded-lg flex items-center justify-center mb-3 ${s.c}`}><s.icon className="w-4 h-4" /></div>
            <p className="text-2xl font-bold text-slate-900">{s.value}</p>
            <p className="text-slate-400 text-xs mt-0.5">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" /><input type="text" placeholder="Search by name or ID..." value={search} onChange={e=>setSearch(e.target.value)} className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500" /></div>
          <div className="relative"><Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" /><select value={dept} onChange={e=>setDept(e.target.value)} className="pl-9 pr-8 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 appearance-none bg-white">{["All",...DEPARTMENTS].map(d=><option key={d}>{d}</option>)}</select><ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" /></div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50"><tr>{["Employee ID","Name","Phone","Department","Role","Joining Date","Status","Actions"].map(h=><th key={h} className="text-left px-5 py-3 text-slate-400 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
            <tbody>
              {filtered.length===0?(<tr><td colSpan={8} className="px-5 py-10 text-center text-slate-400 text-sm">No employees found.</td></tr>):filtered.map(e=>(
                <tr key={e.id} className="border-t border-slate-50 hover:bg-slate-50 transition-colors">
                  <td className="px-5 py-3 font-medium text-blue-600">{e.id}</td>
                  <td className="px-5 py-3 font-medium text-slate-800 whitespace-nowrap">{e.name}</td>
                  <td className="px-5 py-3 text-slate-600">{e.phone}</td>
                  <td className="px-5 py-3 text-slate-600">{e.department}</td>
                  <td className="px-5 py-3 text-slate-600">{e.role}</td>
                  <td className="px-5 py-3 text-slate-500">{fmtDate(e.joined_date)}</td>
                  <td className="px-5 py-3"><span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${statusStyle[e.status]}`}>{e.status}</span></td>
                  <td className="px-5 py-3"><div className="flex items-center gap-2">
                    <button onClick={()=>openEdit(e)} className="p-1.5 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"><Pencil className="w-3.5 h-3.5" /></button>
                    <button onClick={()=>setDeleteTarget(e)} className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="px-5 py-3 border-t border-slate-100"><p className="text-xs text-slate-400">Showing {filtered.length} of {employees.length} employees</p></div>
      </div>

      {modal!==null&&(
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100"><h3 className="font-bold text-slate-900">{isEditing?"Edit Employee":"Add New Employee"}</h3><button onClick={()=>setModal(null)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"><X className="w-4 h-4" /></button></div>
            <div className="px-6 py-5 space-y-4 max-h-[70vh] overflow-y-auto">
              {(["name","phone","role"] as const).map(field=>(
                <div key={field}>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5 capitalize">{field==="name"?"Full Name":field==="phone"?"Phone Number":"Role / Position"} <span className="text-red-500">*</span></label>
                  <input type={field==="phone"?"tel":"text"} value={form[field]} onChange={e=>setForm(f=>({...f,[field]:e.target.value}))} className={`w-full px-3 py-2 rounded-lg border text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 ${errors[field]?"border-red-400 bg-red-50":"border-slate-200"}`} />
                  {errors[field]&&<p className="text-red-500 text-[11px] mt-1">{errors[field]}</p>}
                </div>
              ))}
              <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Department</label><select value={form.department} onChange={e=>setForm(f=>({...f,department:e.target.value}))} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500">{DEPARTMENTS.map(d=><option key={d}>{d}</option>)}</select></div>
              {isEditing&&<div><label className="block text-xs font-medium text-slate-700 mb-1.5">Status</label><select value={form.status} onChange={e=>setForm(f=>({...f,status:e.target.value as Status}))} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500">{STATUSES.map(s=><option key={s}>{s}</option>)}</select></div>}
              <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Joining Date <span className="text-red-500">*</span></label><input type="date" value={form.joined_date} onChange={e=>setForm(f=>({...f,joined_date:e.target.value}))} className={`w-full px-3 py-2 rounded-lg border text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 ${errors.joined_date?"border-red-400 bg-red-50":"border-slate-200"}`} />{errors.joined_date&&<p className="text-red-500 text-[11px] mt-1">{errors.joined_date}</p>}</div>
            </div>
            <div className="px-6 pb-5 flex gap-3">
              <button onClick={()=>setModal(null)} className="flex-1 py-2 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50">Cancel</button>
              <button onClick={handleSave} disabled={saving} className="flex-1 py-2 bg-blue-700 text-white rounded-lg text-sm font-medium hover:bg-blue-800 disabled:opacity-60">{saving?"Saving…":isEditing?"Save Changes":"Add Employee"}</button>
            </div>
          </div>
        </div>
      )}

      {deleteTarget&&(
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm shadow-2xl">
            <div className="px-6 py-6 text-center"><div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-4"><AlertTriangle className="w-5 h-5 text-red-600" /></div><h3 className="font-bold text-slate-900 mb-1">Delete Employee?</h3><p className="text-sm text-slate-500">You're about to delete <span className="font-semibold text-slate-700">{deleteTarget.name}</span> ({deleteTarget.id}).</p></div>
            <div className="px-6 pb-5 flex gap-3"><button onClick={()=>setDeleteTarget(null)} className="flex-1 py-2 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50">Cancel</button><button onClick={handleDelete} className="flex-1 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700">Yes, Delete</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
