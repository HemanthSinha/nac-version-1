import { useState, useEffect, useMemo } from "react";
import { DollarSign, Clock, CheckCircle2, TrendingUp, Search, ChevronDown, Download, Eye, X, Plus, AlertTriangle, Printer } from "lucide-react";
import { invoicesApi, clientsApi } from "../../../services/api";

type InvoiceStatus = "Paid"|"Pending"|"Overdue";
interface Invoice { id:string; client:string; client_id:string; service:string; amount:number; status:InvoiceStatus; date:string; due:string; }
interface ClientOpt { id:string; name:string; }
const SERVICE_OPTIONS = ["Full Facility Management","Electrical & Plumbing","Housekeeping & Pool","STP/WTP Maintenance","Electrical Only","Plumbing & STP/WTP","Pool & Housekeeping","Chemical Management","Plumbing Only"];
const statusStyle:Record<InvoiceStatus,string> = { Paid:"bg-green-100 text-green-700", Pending:"bg-yellow-100 text-yellow-700", Overdue:"bg-red-100 text-red-700" };
const Rs = (n:number) => `₹${n.toLocaleString("en-IN")}`;
function fmtDate(iso:string) { if(!iso) return "—"; return new Date(iso+"T00:00:00").toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"}); }
function today() { return new Date().toISOString().split("T")[0]; }
function nextId(list:Invoice[]) { const nums=list.map(i=>parseInt(i.id.replace("INV-",""))).filter(Boolean); return `INV-${Math.max(...nums,5024)+1}`; }
function Spinner() { return <div className="flex items-center justify-center py-20"><div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" /></div>; }

function buildInvoiceHTML(inv:Invoice):string {
  const sc = inv.status==="Paid"?"#16a34a":inv.status==="Overdue"?"#dc2626":"#d97706";
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"/><title>Invoice ${inv.id}</title><style>*{box-sizing:border-box;margin:0;padding:0}body{font-family:Arial,sans-serif;color:#1e293b;padding:40px}.header{display:flex;justify-content:space-between;margin-bottom:36px}.brand{font-size:22px;font-weight:800;color:#1d4ed8}.inv-id{font-size:20px;font-weight:700}.badge{display:inline-block;padding:3px 10px;border-radius:20px;font-size:11px;font-weight:600;color:${sc};background:${sc}18;margin-top:6px}.divider{border:none;border-top:1px solid #e2e8f0;margin:24px 0}.grid2{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-bottom:32px}.label{font-size:10px;color:#94a3b8;text-transform:uppercase;margin-bottom:4px}.value{font-size:13px;font-weight:500}table{width:100%;border-collapse:collapse;margin-bottom:24px}th{text-align:left;padding:10px 14px;font-size:10px;color:#64748b;border-bottom:1px solid #e2e8f0}td{padding:12px 14px;font-size:13px;border-bottom:1px solid #f1f5f9}.footer{text-align:center;color:#94a3b8;font-size:11px;margin-top:40px}</style></head><body><div class="header"><div class="brand">FaciliPro<span style="display:block;font-size:11px;font-weight:400;color:#64748b">Facility Management System</span></div><div style="text-align:right"><div class="inv-id">${inv.id}</div><div class="badge">${inv.status}</div></div></div><hr class="divider"/><div class="grid2"><div><div class="label">Billed To</div><div class="value">${inv.client}</div></div><div style="text-align:right"><div class="label">Issue Date</div><div class="value">${fmtDate(inv.date)}</div><div class="label" style="margin-top:8px">Due Date</div><div class="value">${fmtDate(inv.due)}</div></div></div><table><thead><tr><th>Description</th><th style="text-align:right">Amount</th></tr></thead><tbody><tr><td>${inv.service}</td><td style="text-align:right">${Rs(inv.amount)}</td></tr><tr style="background:#f8fafc"><td><strong>Total Due</strong></td><td style="text-align:right;color:#1d4ed8;font-weight:700">${Rs(inv.amount)}</td></tr></tbody></table><div class="footer">Thank you for your business · FaciliPro Management Systems · Generated ${new Date().toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"})}</div></body></html>`;
}

export function Invoices() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [clients, setClients] = useState<ClientOpt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string|null>(null);
  const [search, setSearch] = useState(""); const [statusFilter, setStatusFilter] = useState("All");
  const [createOpen, setCreateOpen] = useState(false); const [viewTarget, setViewTarget] = useState<Invoice|null>(null);
  const [form, setForm] = useState({ client_id:"", service:SERVICE_OPTIONS[0], amount:"", date:today(), due:"", status:"Pending" as InvoiceStatus });
  const [formErrors, setFormErrors] = useState<Record<string,string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => { fetchAll(); }, []);

  async function fetchAll() {
    try { setLoading(true); setError(null);
      const [invRes, cliRes] = await Promise.all([invoicesApi.list({limit:"100"}), clientsApi.list({limit:"100"})]);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setInvoices((invRes.data as any[]).map(r=>({ id:r.id, client:r.client_name||r.client_id, client_id:r.client_id||"", service:r.service_description||"", amount:Number(r.amount), status:r.status, date:r.invoice_date?.split("T")[0]||r.invoice_date||"", due:r.due_date?.split("T")[0]||r.due_date||"" })));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setClients((cliRes.data as any[]).map(c=>({id:c.id,name:c.name})));
    } catch(e) { setError(e instanceof Error?e.message:"Failed to load"); } finally { setLoading(false); }
  }

  const filtered = useMemo(() => invoices.filter(inv => { const q=search.toLowerCase(); return (inv.id.toLowerCase().includes(q)||inv.client.toLowerCase().includes(q)) && (statusFilter==="All"||inv.status===statusFilter); }), [invoices,search,statusFilter]);
  const totalAmt=invoices.reduce((s,i)=>s+i.amount,0), paidAmt=invoices.filter(i=>i.status==="Paid").reduce((s,i)=>s+i.amount,0), pendingAmt=invoices.filter(i=>i.status==="Pending").reduce((s,i)=>s+i.amount,0), overdueAmt=invoices.filter(i=>i.status==="Overdue").reduce((s,i)=>s+i.amount,0);
  const paidCount=invoices.filter(i=>i.status==="Paid").length;

  function validate() { const e:Record<string,string>={}; if(!form.client_id) e.client_id="Select a client."; if(!form.amount||Number(form.amount)<=0) e.amount="Enter a valid amount."; if(!form.date) e.date="Issue date required."; if(!form.due) e.due="Due date required."; setFormErrors(e); return Object.keys(e).length===0; }

  async function handleCreate() {
    if(!validate()) return; setSaving(true);
    try {
      await invoicesApi.create({ id:nextId(invoices), client_id:form.client_id, service_description:form.service, amount:Number(form.amount), status:form.status, invoice_date:form.date, due_date:form.due });
      await fetchAll(); setCreateOpen(false); setForm({client_id:"",service:SERVICE_OPTIONS[0],amount:"",date:today(),due:"",status:"Pending"});
    } catch(e) { alert(e instanceof Error?e.message:"Failed"); } finally { setSaving(false); }
  }

  async function handleMarkPaid(inv:Invoice) {
    try { await invoicesApi.markPaid(inv.id); await fetchAll(); }
    catch(e) { alert(e instanceof Error?e.message:"Failed"); }
  }

  function downloadInvoice(inv:Invoice) { const html=buildInvoiceHTML(inv); const url=URL.createObjectURL(new Blob([html],{type:"text/html;charset=utf-8"})); const a=document.createElement("a"); a.href=url; a.download=`${inv.id}.html`; a.click(); URL.revokeObjectURL(url); }
  function printInvoice(inv:Invoice) { const win=window.open("","_blank"); if(!win) return; win.document.write(buildInvoiceHTML(inv)); win.document.close(); win.focus(); setTimeout(()=>win.print(),400); }

  const cls=(err?:string)=>`w-full px-3 py-2 rounded-lg border text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 ${err?"border-red-400 bg-red-50":"border-slate-200"}`;

  if(loading) return <Spinner />;
  if(error) return <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-700 text-sm">{error}</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between"><div><h1 className="text-xl font-bold text-slate-900">Invoices</h1><p className="text-slate-500 text-sm">Manage billing, payments and invoice history</p></div><button onClick={()=>{setForm({client_id:"",service:SERVICE_OPTIONS[0],amount:"",date:today(),due:"",status:"Pending"});setFormErrors({});setCreateOpen(true);}} className="flex items-center gap-2 px-4 py-2 bg-blue-700 text-white rounded-lg text-sm font-medium hover:bg-blue-800"><Plus className="w-4 h-4" /> New Invoice</button></div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">{[{label:"Total Revenue",v:Rs(totalAmt),icon:TrendingUp,c:"bg-blue-50 text-blue-700",sub:`${invoices.length} invoices`},{label:"Paid",v:Rs(paidAmt),icon:CheckCircle2,c:"bg-green-50 text-green-700",sub:`${paidCount} invoices`},{label:"Pending",v:Rs(pendingAmt),icon:Clock,c:"bg-yellow-50 text-yellow-700",sub:"Awaiting payment"},{label:"Overdue",v:Rs(overdueAmt),icon:DollarSign,c:"bg-red-50 text-red-700",sub:"Past due date"}].map(s=><div key={s.label} className="bg-white rounded-xl p-4 border border-slate-200"><div className={`w-9 h-9 rounded-lg flex items-center justify-center mb-3 ${s.c}`}><s.icon className="w-4 h-4" /></div><p className="text-lg font-bold text-slate-900 leading-tight">{s.v}</p><p className="text-slate-500 text-xs mt-0.5">{s.label}</p><p className="text-slate-400 text-[10px] mt-0.5">{s.sub}</p></div>)}</div>
      {invoices.some(i=>i.status==="Overdue")&&<div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3"><AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" /><div><p className="text-red-800 text-sm font-semibold">Overdue Invoices</p><p className="text-red-600 text-xs mt-0.5">{invoices.filter(i=>i.status==="Overdue").length} invoice(s) past due totalling {Rs(overdueAmt)}. Follow up immediately.</p></div></div>}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" /><input type="text" placeholder="Search by invoice ID or client..." value={search} onChange={e=>setSearch(e.target.value)} className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500" /></div>
          <div className="relative"><select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)} className="pl-3 pr-8 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 appearance-none bg-white">{["All","Paid","Pending","Overdue"].map(s=><option key={s}>{s}</option>)}</select><ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" /></div>
        </div>
        <div className="overflow-x-auto"><table className="w-full text-xs"><thead className="bg-slate-50"><tr>{["Invoice ID","Client","Service Provided","Amount (₹)","Issue Date","Due Date","Status","Actions"].map(h=><th key={h} className="text-left px-4 py-3 text-slate-400 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
          <tbody>{filtered.length===0?<tr><td colSpan={8} className="px-5 py-10 text-center text-slate-400 text-sm">No invoices found.</td></tr>:filtered.map(inv=>(
            <tr key={inv.id} className="border-t border-slate-50 hover:bg-slate-50 transition-colors">
              <td className="px-4 py-3 font-medium text-blue-600">{inv.id}</td><td className="px-4 py-3 font-medium text-slate-800 whitespace-nowrap">{inv.client}</td><td className="px-4 py-3 text-slate-600 whitespace-nowrap max-w-[200px] truncate">{inv.service}</td>
              <td className="px-4 py-3 font-semibold text-slate-800">{Rs(inv.amount)}</td><td className="px-4 py-3 text-slate-500 whitespace-nowrap">{fmtDate(inv.date)}</td>
              <td className={`px-4 py-3 whitespace-nowrap font-medium ${inv.status==="Overdue"?"text-red-600":"text-slate-500"}`}>{fmtDate(inv.due)}</td>
              <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${statusStyle[inv.status]}`}>{inv.status}</span></td>
              <td className="px-4 py-3"><div className="flex items-center gap-1">
                <button onClick={()=>setViewTarget(inv)} className="p-1.5 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50"><Eye className="w-3.5 h-3.5" /></button>
                <button onClick={()=>downloadInvoice(inv)} className="p-1.5 rounded-md text-slate-400 hover:text-green-600 hover:bg-green-50"><Download className="w-3.5 h-3.5" /></button>
                {inv.status!=="Paid"&&<button onClick={()=>handleMarkPaid(inv)} className="px-2 py-1 text-[10px] bg-green-50 text-green-700 rounded font-medium hover:bg-green-100">Mark Paid</button>}
              </div></td>
            </tr>
          ))}</tbody></table></div>
        <div className="px-5 py-3 border-t border-slate-100"><p className="text-xs text-slate-400">Showing {filtered.length} of {invoices.length} invoices</p></div>
      </div>

      {createOpen&&(<div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"><div className="bg-white rounded-2xl w-full max-w-md shadow-2xl"><div className="flex items-center justify-between px-6 py-4 border-b border-slate-100"><h3 className="font-bold text-slate-900">New Invoice</h3><button onClick={()=>setCreateOpen(false)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"><X className="w-4 h-4" /></button></div>
        <div className="px-6 py-5 space-y-4 max-h-[72vh] overflow-y-auto">
          <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Client <span className="text-red-500">*</span></label><select value={form.client_id} onChange={e=>setForm(f=>({...f,client_id:e.target.value}))} className={cls(formErrors.client_id)}><option value="">— Select client —</option>{clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>{formErrors.client_id&&<p className="text-red-500 text-[11px] mt-1">{formErrors.client_id}</p>}</div>
          <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Service Provided</label><select value={form.service} onChange={e=>setForm(f=>({...f,service:e.target.value}))} className={cls()}>{SERVICE_OPTIONS.map(s=><option key={s}>{s}</option>)}</select></div>
          <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Amount (₹) <span className="text-red-500">*</span></label><div className="relative"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">₹</span><input type="number" min={0} value={form.amount} onChange={e=>setForm(f=>({...f,amount:e.target.value}))} className={`${cls(formErrors.amount)} pl-7`} /></div>{formErrors.amount&&<p className="text-red-500 text-[11px] mt-1">{formErrors.amount}</p>}</div>
          <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Status</label><select value={form.status} onChange={e=>setForm(f=>({...f,status:e.target.value as InvoiceStatus}))} className={cls()}>{["Pending","Paid","Overdue"].map(s=><option key={s}>{s}</option>)}</select></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Issue Date <span className="text-red-500">*</span></label><input type="date" value={form.date} onChange={e=>setForm(f=>({...f,date:e.target.value}))} className={cls(formErrors.date)} />{formErrors.date&&<p className="text-red-500 text-[11px] mt-1">{formErrors.date}</p>}</div>
            <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Due Date <span className="text-red-500">*</span></label><input type="date" value={form.due} onChange={e=>setForm(f=>({...f,due:e.target.value}))} className={cls(formErrors.due)} />{formErrors.due&&<p className="text-red-500 text-[11px] mt-1">{formErrors.due}</p>}</div>
          </div>
        </div>
        <div className="px-6 pb-5 flex gap-3"><button onClick={()=>setCreateOpen(false)} className="flex-1 py-2 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50">Cancel</button><button onClick={handleCreate} disabled={saving} className="flex-1 py-2 bg-blue-700 text-white rounded-lg text-sm font-medium hover:bg-blue-800 disabled:opacity-60">{saving?"Saving…":"Generate Invoice"}</button></div></div></div>)}

      {viewTarget&&(<div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"><div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden"><div className="flex items-center justify-between px-6 py-4 border-b border-slate-100"><h3 className="font-bold text-slate-900">Invoice Preview</h3><button onClick={()=>setViewTarget(null)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"><X className="w-4 h-4" /></button></div>
        <div className="px-8 py-7"><div className="flex items-start justify-between mb-6"><div><p className="text-xl font-extrabold text-blue-700">FaciliPro</p><p className="text-xs text-slate-400 mt-0.5">Facility Management System</p></div><div className="text-right"><p className="text-lg font-bold text-slate-900">{viewTarget.id}</p><span className={`inline-block mt-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${statusStyle[viewTarget.status]}`}>{viewTarget.status}</span></div></div>
          <hr className="border-slate-100 mb-5" />
          <div className="flex justify-between mb-6"><div><p className="text-[10px] text-slate-400 uppercase tracking-wider mb-1">Billed To</p><p className="text-sm font-semibold text-slate-800">{viewTarget.client}</p></div><div className="text-right"><p className="text-[10px] text-slate-400 uppercase tracking-wider mb-1">Issue Date</p><p className="text-sm text-slate-700">{fmtDate(viewTarget.date)}</p><p className="text-[10px] text-slate-400 uppercase tracking-wider mt-2 mb-1">Due Date</p><p className={`text-sm font-medium ${viewTarget.status==="Overdue"?"text-red-600":"text-slate-700"}`}>{fmtDate(viewTarget.due)}</p></div></div>
          <div className="bg-slate-50 rounded-xl overflow-hidden mb-5"><table className="w-full text-sm"><thead><tr className="border-b border-slate-200"><th className="text-left px-4 py-2.5 text-xs text-slate-400 font-medium">Description</th><th className="text-right px-4 py-2.5 text-xs text-slate-400 font-medium">Amount</th></tr></thead><tbody><tr className="border-b border-slate-100"><td className="px-4 py-3 text-slate-700">{viewTarget.service}</td><td className="px-4 py-3 text-right text-slate-700">{Rs(viewTarget.amount)}</td></tr><tr className="bg-white"><td className="px-4 py-3 font-bold text-slate-900">Total Due</td><td className="px-4 py-3 text-right font-bold text-blue-700 text-base">{Rs(viewTarget.amount)}</td></tr></tbody></table></div>
          <p className="text-center text-xs text-slate-400">Thank you for your business · FaciliPro Management Systems</p>
        </div>
        <div className="px-6 pb-5 flex gap-3 border-t border-slate-100 pt-4"><button onClick={()=>setViewTarget(null)} className="flex-1 py-2 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50">Close</button><button onClick={()=>printInvoice(viewTarget)} className="flex items-center justify-center gap-2 px-4 py-2 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50"><Printer className="w-4 h-4" /> Print</button><button onClick={()=>downloadInvoice(viewTarget)} className="flex-1 flex items-center justify-center gap-2 py-2 bg-blue-700 text-white rounded-lg text-sm font-medium hover:bg-blue-800"><Download className="w-4 h-4" /> Download</button></div></div></div>)}
    </div>
  );
}
