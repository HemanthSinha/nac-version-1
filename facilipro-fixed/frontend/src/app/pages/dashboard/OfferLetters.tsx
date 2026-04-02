import { useState, useEffect, useMemo, useRef } from "react";
import { Mail, CheckCircle2, Clock, XCircle, Plus, Search, Download, X, Printer, FileText, Paperclip, Eye, AlertTriangle, ChevronDown } from "lucide-react";
import { offerLettersApi } from "../../../services/api";
import { useSettings } from "../../../context/SettingsContext";

type OfferStatus = "Accepted"|"Pending"|"Declined";
interface OfferLetter { id:string; name:string; position:string; department:string; salary:number; joining:string; issued:string; status:OfferStatus; notes:string; }
const statusStyle:Record<OfferStatus,string> = { Accepted:"bg-green-100 text-green-700", Pending:"bg-yellow-100 text-yellow-700", Declined:"bg-red-100 text-red-700" };
const Rs = (n:number) => `₹${Number(n).toLocaleString("en-IN")}`;
function fmtDate(iso:string) { if(!iso) return "—"; return new Date(iso+"T00:00:00").toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"}); }
function today() { return new Date().toISOString().split("T")[0]; }
function nextId(list:OfferLetter[]) { const nums=list.map(o=>parseInt(o.id.replace("OFR-",""))).filter(Boolean); return `OFR-${Math.max(...nums,1012)+1}`; }
// Map between frontend statuses and DB statuses
const STATUS_TO_DB:Record<OfferStatus,string> = { Accepted:"Accepted", Pending:"Sent", Declined:"Rejected" };
const STATUS_FROM_DB:Record<string,OfferStatus> = { Accepted:"Accepted", Sent:"Pending", Drafted:"Pending", Rejected:"Declined", Expired:"Declined" };
function Spinner() { return <div className="flex items-center justify-center py-20"><div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" /></div>; }

function buildOfferHTML(o:OfferLetter):string {
  const sc = o.status==="Accepted"?"#16a34a":o.status==="Declined"?"#dc2626":"#d97706";
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"/><title>Offer Letter – ${o.name}</title><style>*{box-sizing:border-box;margin:0;padding:0}body{font-family:Arial,sans-serif;color:#1e293b;padding:48px;line-height:1.6}.header{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:32px}.brand{font-size:22px;font-weight:800;color:#1d4ed8}.badge{display:inline-block;padding:3px 12px;border-radius:20px;font-size:11px;font-weight:700;color:${sc};background:${sc}18;border:1px solid ${sc}40}.divider{border:none;border-top:1px solid #e2e8f0;margin:24px 0}.meta{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:28px;background:#f8fafc;border-radius:10px;padding:16px}.label{font-size:10px;color:#94a3b8;text-transform:uppercase;margin-bottom:3px}.val{font-size:13px;font-weight:600}p{font-size:13px;color:#334155;margin-bottom:14px}.sign-line{border-bottom:1px solid #cbd5e1;width:180px;margin-bottom:4px}.footer{margin-top:48px;padding-top:20px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;font-size:11px;color:#94a3b8}</style></head><body><div class="header"><div class="brand">FaciliPro<span style="display:block;font-size:11px;font-weight:400;color:#64748b">Facility Management System</span></div><div style="text-align:right"><span class="badge">${o.status}</span><p style="font-size:11px;color:#64748b;margin-top:6px">${o.id}</p></div></div><hr class="divider"/><p style="font-size:11px;color:#94a3b8">Date: ${fmtDate(o.issued)}</p><p><strong>Dear ${o.name},</strong></p><p>We are delighted to offer you the position of <strong style="color:#1d4ed8">${o.position}</strong> at FaciliPro Management Systems, within the <strong style="color:#1d4ed8">${o.department}</strong> department.</p><div class="meta"><div><div class="label">Position</div><div class="val">${o.position}</div></div><div><div class="label">Department</div><div class="val">${o.department}</div></div><div><div class="label">Monthly Salary</div><div class="val">${Rs(o.salary)}</div></div><div><div class="label">Joining Date</div><div class="val">${fmtDate(o.joining)}</div></div></div><p>Your compensation includes a monthly salary of <strong style="color:#1d4ed8">${Rs(o.salary)}</strong>. Please confirm acceptance before your joining date of <strong style="color:#1d4ed8">${fmtDate(o.joining)}</strong>.</p>${o.notes?`<p><em>Note: ${o.notes}</em></p>`:""}<p>We look forward to welcoming you.</p><div style="margin-top:40px"><p style="font-size:13px;font-weight:700;margin-bottom:24px">Warm regards,<br/><span style="color:#1d4ed8">FaciliPro HR Department</span></p><div style="display:flex;gap:80px"><div><div class="sign-line"></div><p style="font-size:11px;color:#64748b">Authorised Signatory</p></div><div><div class="sign-line"></div><p style="font-size:11px;color:#64748b">Candidate Signature &amp; Date</p></div></div></div><div class="footer"><span>FaciliPro Management Systems · Confidential</span><span>Generated ${new Date().toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"})}</span></div></body></html>`;
}

export function OfferLetters() {
  const { settings } = useSettings();
  const DEPARTMENTS = settings.departments;
  const [offers, setOffers] = useState<OfferLetter[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string|null>(null);
  const [search, setSearch] = useState(""); const [statusFilter, setStatusFilter] = useState("All");
  const [createOpen, setCreateOpen] = useState(false); const [previewOffer, setPreviewOffer] = useState<OfferLetter|null>(null); const [deleteTarget, setDeleteTarget] = useState<OfferLetter|null>(null);
  const [form, setForm] = useState({ name:"", position:"", department:DEPARTMENTS[0] || "Administration" || "Administration", salary:"", joining:"", notes:"", status:"Pending" as OfferStatus });
  const [formErrors, setFormErrors] = useState<Record<string,string>>({});
  const [attachment, setAttachment] = useState<{name:string;data:string}|null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => { fetchData(); }, []);

  async function fetchData() {
    try { setLoading(true); setError(null);
      const res = await offerLettersApi.list({ limit:"100" });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setOffers((res.data as any[]).map(r=>({ id:r.id, name:r.candidate_name, position:r.position, department:r.department||"", salary:Number(r.salary_offered||0), joining:r.joining_date?.split("T")[0]||"", issued:r.issued_date?.split("T")[0]||"", status:STATUS_FROM_DB[r.status]||"Pending", notes:r.notes||"" })));
    } catch(e) { setError(e instanceof Error?e.message:"Failed to load"); } finally { setLoading(false); }
  }

  const filtered = useMemo(() => offers.filter(o=>{ const q=search.toLowerCase(); return (o.name.toLowerCase().includes(q)||o.position.toLowerCase().includes(q)||o.id.toLowerCase().includes(q)) && (statusFilter==="All"||o.status===statusFilter); }), [offers,search,statusFilter]);
  const accepted=offers.filter(o=>o.status==="Accepted").length, pending=offers.filter(o=>o.status==="Pending").length, declined=offers.filter(o=>o.status==="Declined").length;

  function handleFileChange(e:React.ChangeEvent<HTMLInputElement>) {
    const file=e.target.files?.[0]; if(!file) return;
    const allowed=["application/pdf","application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document"];
    if(!allowed.includes(file.type)) { alert("Only PDF or Word documents allowed."); return; }
    if(file.size>5*1024*1024) { alert("File size must be under 5 MB."); return; }
    const reader=new FileReader(); reader.onload=ev=>{ setAttachment({name:file.name,data:ev.target?.result as string}); }; reader.readAsDataURL(file);
  }

  function validate() { const e:Record<string,string>={}; if(!form.name.trim()) e.name="Candidate name required."; if(!form.position.trim()) e.position="Position required."; if(!form.salary||Number(form.salary)<=0) e.salary="Enter a valid salary."; if(!form.joining) e.joining="Joining date required."; setFormErrors(e); return Object.keys(e).length===0; }

  async function handleCreate() {
    if(!validate()) return; setSaving(true);
    try {
      await offerLettersApi.create({ id:nextId(offers), candidate_name:form.name, position:form.position, department:form.department, salary_offered:Number(form.salary), joining_date:form.joining, issued_date:today(), status:STATUS_TO_DB[form.status] as "Accepted"|"Sent"|"Rejected", notes:form.notes||undefined });
      await fetchData(); setCreateOpen(false); setForm({name:"",position:"",department:DEPARTMENTS[0] || "Administration",salary:"",joining:"",notes:"",status:"Pending"}); setAttachment(null);
    } catch(e) { alert(e instanceof Error?e.message:"Failed"); } finally { setSaving(false); }
  }

  async function handleDelete() {
    if(!deleteTarget) return;
    try { await offerLettersApi.delete(deleteTarget.id); await fetchData(); setDeleteTarget(null); }
    catch(e) { alert(e instanceof Error?e.message:"Delete failed"); }
  }

  function downloadOffer(o:OfferLetter) { const html=buildOfferHTML(o); const url=URL.createObjectURL(new Blob([html],{type:"text/html;charset=utf-8"})); const a=document.createElement("a"); a.href=url; a.download=`OfferLetter_${o.id}_${o.name.replace(/\s+/g,"_")}.html`; a.click(); URL.revokeObjectURL(url); }
  function printOffer(o:OfferLetter) { const win=window.open("","_blank"); if(!win) return; win.document.write(buildOfferHTML(o)); win.document.close(); win.focus(); setTimeout(()=>win.print(),400); }

  const cls=(err?:string)=>`w-full px-3 py-2 rounded-lg border text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 ${err?"border-red-400 bg-red-50":"border-slate-200"}`;

  if(loading) return <Spinner />;
  if(error) return <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-700 text-sm">{error}</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between"><div><h1 className="text-xl font-bold text-slate-900">Offer Letters</h1><p className="text-slate-500 text-sm">Generate and manage employee offer letters</p></div><button onClick={()=>{setForm({name:"",position:"",department:DEPARTMENTS[0] || "Administration",salary:"",joining:"",notes:"",status:"Pending"});setAttachment(null);setFormErrors({});setCreateOpen(true);}} className="flex items-center gap-2 px-4 py-2 bg-blue-700 text-white rounded-lg text-sm font-medium hover:bg-blue-800"><Plus className="w-4 h-4" /> Generate Offer Letter</button></div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">{[{label:"Total Issued",v:offers.length,icon:Mail,c:"bg-blue-50 text-blue-700"},{label:"Accepted",v:accepted,icon:CheckCircle2,c:"bg-green-50 text-green-700"},{label:"Pending Response",v:pending,icon:Clock,c:"bg-yellow-50 text-yellow-700"},{label:"Declined",v:declined,icon:XCircle,c:"bg-red-50 text-red-700"}].map(s=><div key={s.label} className="bg-white rounded-xl p-4 border border-slate-200"><div className={`w-9 h-9 rounded-lg flex items-center justify-center mb-3 ${s.c}`}><s.icon className="w-4 h-4" /></div><p className="text-2xl font-bold text-slate-900">{s.v}</p><p className="text-slate-400 text-xs mt-0.5">{s.label}</p></div>)}</div>
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" /><input type="text" placeholder="Search by name, position or ID..." value={search} onChange={e=>setSearch(e.target.value)} className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500" /></div>
          <div className="relative"><select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)} className="pl-3 pr-8 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 appearance-none bg-white">{["All","Accepted","Pending","Declined"].map(s=><option key={s}>{s}</option>)}</select><ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" /></div>
        </div>
        <div className="overflow-x-auto"><table className="w-full text-xs"><thead className="bg-slate-50"><tr>{["Offer ID","Candidate Name","Position","Department","Salary (₹)","Joining Date","Issued Date","Status","Actions"].map(h=><th key={h} className="text-left px-4 py-3 text-slate-400 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
          <tbody>{filtered.length===0?<tr><td colSpan={9} className="px-5 py-10 text-center text-slate-400 text-sm">No offer letters found.</td></tr>:filtered.map(o=>(
            <tr key={o.id} className="border-t border-slate-50 hover:bg-slate-50 transition-colors">
              <td className="px-4 py-3 font-medium text-blue-600">{o.id}</td><td className="px-4 py-3 font-medium text-slate-800 whitespace-nowrap">{o.name}</td><td className="px-4 py-3 text-slate-600 whitespace-nowrap">{o.position}</td><td className="px-4 py-3 text-slate-500">{o.department}</td>
              <td className="px-4 py-3 font-semibold text-slate-800">{Rs(o.salary)}</td><td className="px-4 py-3 text-slate-500 whitespace-nowrap">{fmtDate(o.joining)}</td><td className="px-4 py-3 text-slate-400 whitespace-nowrap">{fmtDate(o.issued)}</td>
              <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${statusStyle[o.status]}`}>{o.status}</span></td>
              <td className="px-4 py-3"><div className="flex items-center gap-1">
                <button onClick={()=>setPreviewOffer(o)} className="p-1.5 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50"><Eye className="w-3.5 h-3.5" /></button>
                <button onClick={()=>downloadOffer(o)} className="p-1.5 rounded-md text-slate-400 hover:text-green-600 hover:bg-green-50"><Download className="w-3.5 h-3.5" /></button>
                <button onClick={()=>setDeleteTarget(o)} className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50"><XCircle className="w-3.5 h-3.5" /></button>
              </div></td>
            </tr>
          ))}</tbody></table></div>
        <div className="px-5 py-3 border-t border-slate-100"><p className="text-xs text-slate-400">Showing {filtered.length} of {offers.length} offer letters</p></div>
      </div>

      {createOpen&&(<div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"><div className="bg-white rounded-2xl w-full max-w-md shadow-2xl"><div className="flex items-center justify-between px-6 py-4 border-b border-slate-100"><h3 className="font-bold text-slate-900">Generate Offer Letter</h3><button onClick={()=>setCreateOpen(false)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"><X className="w-4 h-4" /></button></div>
        <div className="px-6 py-5 space-y-4 max-h-[72vh] overflow-y-auto">
          <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Candidate Full Name <span className="text-red-500">*</span></label><input type="text" value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))} placeholder="e.g. Ahmed Al-Hassan" className={cls(formErrors.name)} />{formErrors.name&&<p className="text-red-500 text-[11px] mt-1">{formErrors.name}</p>}</div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Position / Role <span className="text-red-500">*</span></label><input type="text" value={form.position} onChange={e=>setForm(f=>({...f,position:e.target.value}))} placeholder="e.g. Senior Electrician" className={cls(formErrors.position)} />{formErrors.position&&<p className="text-red-500 text-[11px] mt-1">{formErrors.position}</p>}</div>
            <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Department</label><select value={form.department} onChange={e=>setForm(f=>({...f,department:e.target.value}))} className={cls()}>{DEPARTMENTS.map(d=><option key={d}>{d}</option>)}</select></div>
          </div>
          <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Salary Offered (₹) <span className="text-red-500">*</span></label><div className="relative"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">₹</span><input type="number" min={0} value={form.salary} onChange={e=>setForm(f=>({...f,salary:e.target.value}))} className={`${cls(formErrors.salary)} pl-7`} /></div>{formErrors.salary&&<p className="text-red-500 text-[11px] mt-1">{formErrors.salary}</p>}</div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Joining Date <span className="text-red-500">*</span></label><input type="date" value={form.joining} onChange={e=>setForm(f=>({...f,joining:e.target.value}))} className={cls(formErrors.joining)} />{formErrors.joining&&<p className="text-red-500 text-[11px] mt-1">{formErrors.joining}</p>}</div>
            <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Status</label><select value={form.status} onChange={e=>setForm(f=>({...f,status:e.target.value as OfferStatus}))} className={cls()}>{(["Pending","Accepted","Declined"] as OfferStatus[]).map(s=><option key={s}>{s}</option>)}</select></div>
          </div>
          <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Additional Notes</label><textarea rows={2} value={form.notes} onChange={e=>setForm(f=>({...f,notes:e.target.value}))} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-500" /></div>
          <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Attach Document <span className="text-slate-400 font-normal">(PDF or Word, max 5 MB)</span></label>
            {attachment?(<div className="flex items-center gap-2 px-3 py-2.5 bg-blue-50 border border-blue-200 rounded-lg"><FileText className="w-4 h-4 text-blue-600 shrink-0" /><span className="text-xs text-blue-700 font-medium flex-1 truncate">{attachment.name}</span><button type="button" onClick={()=>{setAttachment(null);if(fileRef.current)fileRef.current.value="";}} className="p-0.5 rounded text-blue-400 hover:text-red-500"><X className="w-3.5 h-3.5" /></button></div>):(<button type="button" onClick={()=>fileRef.current?.click()} className="w-full flex flex-col items-center gap-2 px-4 py-5 rounded-xl border-2 border-dashed border-slate-200 hover:border-blue-400 hover:bg-blue-50 transition-all text-slate-400 hover:text-blue-600"><Paperclip className="w-5 h-5" /><span className="text-xs font-medium">Click to upload PDF or Word document</span></button>)}
            <input ref={fileRef} type="file" accept=".pdf,.doc,.docx" onChange={handleFileChange} className="hidden" />
          </div>
        </div>
        <div className="px-6 pb-5 flex gap-3"><button onClick={()=>setCreateOpen(false)} className="flex-1 py-2 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50">Cancel</button><button onClick={handleCreate} disabled={saving} className="flex-1 py-2 bg-blue-700 text-white rounded-lg text-sm font-medium hover:bg-blue-800 disabled:opacity-60 flex items-center justify-center gap-1.5"><Mail className="w-4 h-4" />{saving?"Saving…":"Generate & Save"}</button></div></div></div>)}

      {previewOffer&&(<div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"><div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden"><div className="flex items-center justify-between px-6 py-4 border-b border-slate-100"><div><h3 className="font-bold text-slate-900">Offer Letter Preview</h3><p className="text-xs text-slate-400">{previewOffer.id}</p></div><button onClick={()=>setPreviewOffer(null)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"><X className="w-4 h-4" /></button></div>
        <div className="px-8 py-6 max-h-[60vh] overflow-y-auto">
          <div className="flex items-start justify-between mb-5"><div><p className="text-xl font-extrabold text-blue-700">FaciliPro</p><p className="text-xs text-slate-400">Facility Management System</p></div><div className="text-right"><span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${statusStyle[previewOffer.status]}`}>{previewOffer.status}</span><p className="text-[10px] text-slate-400 mt-1">{previewOffer.id}</p></div></div>
          <hr className="border-slate-100 mb-4" /><p className="text-[11px] text-slate-400 mb-3">Date: {fmtDate(previewOffer.issued)}</p><p className="text-sm font-semibold text-slate-800 mb-3">Dear {previewOffer.name},</p>
          <p className="text-xs text-slate-600 leading-relaxed mb-3">We are delighted to offer you the position of <strong className="text-slate-800">{previewOffer.position}</strong> at FaciliPro Management Systems, within the <strong className="text-slate-800">{previewOffer.department}</strong> department.</p>
          <div className="grid grid-cols-2 gap-3 bg-slate-50 rounded-xl p-4 mb-4">{[{label:"Position",value:previewOffer.position},{label:"Department",value:previewOffer.department},{label:"Monthly Salary",value:Rs(previewOffer.salary)},{label:"Joining Date",value:fmtDate(previewOffer.joining)}].map(row=><div key={row.label}><p className="text-[10px] text-slate-400 uppercase tracking-wider mb-0.5">{row.label}</p><p className="text-xs font-semibold text-slate-800">{row.value}</p></div>)}</div>
          <p className="text-xs text-slate-600 mb-3">Compensation includes a monthly gross salary of <strong className="text-blue-700">{Rs(previewOffer.salary)}</strong>. Kindly confirm acceptance before your joining date.</p>
          {previewOffer.notes&&<p className="text-xs text-slate-500 italic mb-3">Note: {previewOffer.notes}</p>}
          <p className="text-xs font-bold text-slate-800">FaciliPro HR Department</p>
        </div>
        <div className="px-6 pb-5 flex gap-2 border-t border-slate-100 pt-4"><button onClick={()=>setPreviewOffer(null)} className="py-2 px-3 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50">Close</button><button onClick={()=>printOffer(previewOffer)} className="flex items-center gap-1.5 py-2 px-3 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50"><Printer className="w-4 h-4" /> Print</button><button onClick={()=>downloadOffer(previewOffer)} className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-blue-700 text-white rounded-lg text-sm font-medium hover:bg-blue-800"><Download className="w-4 h-4" /> Download</button></div></div></div>)}

      {deleteTarget&&(<div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"><div className="bg-white rounded-2xl w-full max-w-sm shadow-2xl"><div className="px-6 py-6 text-center"><div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-4"><AlertTriangle className="w-5 h-5 text-red-600" /></div><h3 className="font-bold text-slate-900 mb-1">Delete Offer Letter?</h3><p className="text-sm text-slate-500">Remove offer for <span className="font-semibold text-slate-700">{deleteTarget.name}</span>? This cannot be undone.</p></div><div className="px-6 pb-5 flex gap-3"><button onClick={()=>setDeleteTarget(null)} className="flex-1 py-2 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50">Cancel</button><button onClick={handleDelete} className="flex-1 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700">Yes, Delete</button></div></div></div>)}
    </div>
  );
}
