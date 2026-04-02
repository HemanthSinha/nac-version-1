import { useState, useEffect, useMemo } from "react";
import { Package, AlertTriangle, XCircle, Plus, Search, ChevronDown, Pencil, Trash2, X, AlertCircle, Minus } from "lucide-react";
import { inventoryApi } from "../../../services/api";
import { useSettings } from "../../../context/SettingsContext";

interface InvItem { id:string; name:string; category:string; quantity:number; min_quantity:number; unit:string; supplier:string; last_updated:string; status:string; }
const UNITS = ["pcs","rolls","bags","drums","cans","sets","packs","L","kg","m"];
const statusStyle:Record<string,string> = { "In Stock":"bg-green-100 text-green-700", "Low Stock":"bg-yellow-100 text-yellow-700", "Out of Stock":"bg-red-100 text-red-700" };
function todayStr() { return new Date().toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"}); }
function nextId(items:InvItem[]) { const nums=items.map(i=>parseInt(i.id.replace("INV-",""))).filter(Boolean); return `INV-${String(Math.max(...nums,0)+1).padStart(3,"0")}`; }
function Spinner() { return <div className="flex items-center justify-center py-20"><div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" /></div>; }

export function Inventory() {
  const { settings } = useSettings();
  const CATEGORIES = settings.inventory_categories;
  const EMPTY_FORM = { name:"", category: CATEGORIES[0] || "Electrical", quantity:"", min_quantity:"", unit:"pcs", supplier:"" };
  const [items, setItems] = useState<InvItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string|null>(null);
  const [search, setSearch] = useState(""); const [categoryFilter, setCategoryFilter] = useState("All"); const [statusFilter, setStatusFilter] = useState("All");
  const [addOpen, setAddOpen] = useState(false); const [editTarget, setEditTarget] = useState<InvItem|null>(null); const [deleteTarget, setDeleteTarget] = useState<InvItem|null>(null); const [adjustTarget, setAdjustTarget] = useState<InvItem|null>(null);
  const [form, setForm] = useState({...EMPTY_FORM}); const [formErrors, setFormErrors] = useState<Record<string,string>>({});
  const [adjustQty, setAdjustQty] = useState(""); const [adjustMode, setAdjustMode] = useState<"add"|"remove">("add");
  const [saving, setSaving] = useState(false);

  useEffect(() => { fetchData(); }, []);

  async function fetchData() {
    try { setLoading(true); setError(null);
      const res = await inventoryApi.list({ limit:"100" });
      setItems(res.data as InvItem[]);
    } catch(e) { setError(e instanceof Error?e.message:"Failed to load"); } finally { setLoading(false); }
  }

  const filtered = useMemo(() => items.filter(i => {
    const q=search.toLowerCase(); const matchSearch=i.name.toLowerCase().includes(q)||i.id.toLowerCase().includes(q);
    return matchSearch && (categoryFilter==="All"||i.category===categoryFilter) && (statusFilter==="All"||i.status===statusFilter);
  }), [items,search,categoryFilter,statusFilter]);

  const inStock=items.filter(i=>i.status==="In Stock").length, lowStock=items.filter(i=>i.status==="Low Stock").length, outOfStock=items.filter(i=>i.status==="Out of Stock").length;

  function validate(f:typeof EMPTY_FORM) {
    const e:Record<string,string>={};
    if(!f.name.trim()) e.name="Name required.";
    if(f.quantity===""||Number(f.quantity)<0) e.quantity="Valid quantity required.";
    if(f.min_quantity===""||Number(f.min_quantity)<0) e.min_quantity="Valid minimum required.";
    if(!f.supplier.trim()) e.supplier="Supplier required.";
    setFormErrors(e); return Object.keys(e).length===0;
  }

  async function handleAdd() {
    if(!validate(form)) return; setSaving(true);
    try {
      await inventoryApi.create({ id:nextId(items), name:form.name, category:form.category, quantity:Number(form.quantity), min_quantity:Number(form.min_quantity), unit:form.unit, supplier:form.supplier, last_updated:todayStr() });
      await fetchData(); setAddOpen(false); setForm({...EMPTY_FORM});
    } catch(e) { alert(e instanceof Error?e.message:"Failed"); } finally { setSaving(false); }
  }

  async function handleEditSave() {
    if(!editTarget) return;
    const f = { name:editTarget.name, category:editTarget.category, quantity:String(editTarget.quantity), min_quantity:String(editTarget.min_quantity), unit:editTarget.unit, supplier:editTarget.supplier };
    if(!validate(f)) return; setSaving(true);
    try {
      await inventoryApi.update(editTarget.id, { name:editTarget.name, category:editTarget.category, quantity:editTarget.quantity, min_quantity:editTarget.min_quantity, unit:editTarget.unit, supplier:editTarget.supplier });
      await fetchData(); setEditTarget(null);
    } catch(e) { alert(e instanceof Error?e.message:"Failed"); } finally { setSaving(false); }
  }

  async function handleDelete() {
    if(!deleteTarget) return;
    try { await inventoryApi.delete(deleteTarget.id); await fetchData(); setDeleteTarget(null); }
    catch(e) { alert(e instanceof Error?e.message:"Delete failed"); }
  }

  async function handleAdjust() {
    if(!adjustTarget||adjustQty==="") return; setSaving(true);
    try {
      const delta = adjustMode==="add" ? Number(adjustQty) : -Number(adjustQty);
      await inventoryApi.adjust(adjustTarget.id, delta);
      await fetchData(); setAdjustTarget(null); setAdjustQty("");
    } catch(e) { alert(e instanceof Error?e.message:"Failed"); } finally { setSaving(false); }
  }

  const inputCls=(err?:string)=>`w-full px-3 py-2 rounded-lg border text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 ${err?"border-red-400 bg-red-50":"border-slate-200"}`;

  if(loading) return <Spinner />;
  if(error) return <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-700 text-sm">{error}</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between"><div><h1 className="text-xl font-bold text-slate-900">Inventory</h1><p className="text-slate-500 text-sm">Track and manage maintenance materials and supplies</p></div><button onClick={()=>{setForm({...EMPTY_FORM});setFormErrors({});setAddOpen(true);}} className="flex items-center gap-2 px-4 py-2 bg-blue-700 text-white rounded-lg text-sm font-medium hover:bg-blue-800"><Plus className="w-4 h-4" /> Add Item</button></div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">{[{label:"Total Items",v:items.length,icon:Package,c:"bg-blue-50 text-blue-700"},{label:"In Stock",v:inStock,icon:Package,c:"bg-green-50 text-green-700"},{label:"Low Stock",v:lowStock,icon:AlertTriangle,c:"bg-yellow-50 text-yellow-700"},{label:"Out of Stock",v:outOfStock,icon:XCircle,c:"bg-red-50 text-red-700"}].map(s=><div key={s.label} className="bg-white rounded-xl p-4 border border-slate-200"><div className={`w-9 h-9 rounded-lg flex items-center justify-center mb-3 ${s.c}`}><s.icon className="w-4 h-4" /></div><p className="text-2xl font-bold text-slate-900">{s.v}</p><p className="text-slate-400 text-xs mt-0.5">{s.label}</p></div>)}</div>
      {(lowStock+outOfStock)>0&&<div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3"><AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" /><div><p className="text-red-800 text-sm font-semibold">Inventory Alert</p><p className="text-red-600 text-xs mt-0.5">{lowStock} item{lowStock!==1?"s":""} running low · {outOfStock} item{outOfStock!==1?"s":""} out of stock.</p></div></div>}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" /><input type="text" placeholder="Search items..." value={search} onChange={e=>setSearch(e.target.value)} className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500" /></div>
          <div className="flex gap-2">
            <div className="relative"><select value={categoryFilter} onChange={e=>setCategoryFilter(e.target.value)} className="pl-3 pr-7 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 appearance-none bg-white">{["All",...CATEGORIES].map(c=><option key={c}>{c}</option>)}</select><ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" /></div>
            <div className="relative"><select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)} className="pl-3 pr-7 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 appearance-none bg-white">{["All","In Stock","Low Stock","Out of Stock"].map(s=><option key={s}>{s}</option>)}</select><ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" /></div>
          </div>
        </div>
        <div className="overflow-x-auto"><table className="w-full text-xs"><thead className="bg-slate-50"><tr>{["Item ID","Item Name","Category","Qty","Unit","Min Qty","Supplier","Last Updated","Status","Actions"].map(h=><th key={h} className="text-left px-4 py-3 text-slate-400 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
          <tbody>{filtered.length===0?<tr><td colSpan={10} className="px-5 py-10 text-center text-slate-400 text-sm">No items found.</td></tr>:filtered.map(item=>(
            <tr key={item.id} className="border-t border-slate-50 hover:bg-slate-50 transition-colors">
              <td className="px-4 py-3 font-medium text-blue-600">{item.id}</td><td className="px-4 py-3 font-medium text-slate-800 max-w-[160px] truncate whitespace-nowrap">{item.name}</td><td className="px-4 py-3 text-slate-600">{item.category}</td>
              <td className={`px-4 py-3 font-bold ${item.quantity===0?"text-red-600":item.quantity<item.min_quantity?"text-yellow-600":"text-slate-700"}`}>{item.quantity}</td>
              <td className="px-4 py-3 text-slate-500">{item.unit}</td><td className="px-4 py-3 text-slate-400">{item.min_quantity}</td><td className="px-4 py-3 text-slate-600 whitespace-nowrap">{item.supplier}</td><td className="px-4 py-3 text-slate-400 whitespace-nowrap">{item.last_updated}</td>
              <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${statusStyle[item.status]||"bg-slate-100 text-slate-600"}`}>{item.status}</span></td>
              <td className="px-4 py-3"><div className="flex items-center gap-1">
                <button onClick={()=>{setAdjustTarget(item);setAdjustQty("");setAdjustMode("add");}} className="p-1.5 rounded-md text-slate-400 hover:text-green-600 hover:bg-green-50"><Plus className="w-3.5 h-3.5" /></button>
                <button onClick={()=>{setEditTarget({...item});setFormErrors({});}} className="p-1.5 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50"><Pencil className="w-3.5 h-3.5" /></button>
                <button onClick={()=>setDeleteTarget(item)} className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50"><Trash2 className="w-3.5 h-3.5" /></button>
              </div></td>
            </tr>
          ))}</tbody></table></div>
        <div className="px-5 py-3 border-t border-slate-100"><p className="text-xs text-slate-400">Showing {filtered.length} of {items.length} items</p></div>
      </div>

      {/* ADD MODAL */}
      {addOpen&&(<div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"><div className="bg-white rounded-2xl w-full max-w-md shadow-2xl"><div className="flex items-center justify-between px-6 py-4 border-b border-slate-100"><h3 className="font-bold text-slate-900">Add Inventory Item</h3><button onClick={()=>setAddOpen(false)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"><X className="w-4 h-4" /></button></div>
        <div className="px-6 py-5 space-y-4 max-h-[72vh] overflow-y-auto">
          <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Item Name *</label><input type="text" value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))} className={inputCls(formErrors.name)} />{formErrors.name&&<p className="text-red-500 text-[11px] mt-1">{formErrors.name}</p>}</div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Category</label><select value={form.category} onChange={e=>setForm(f=>({...f,category:e.target.value}))} className={inputCls()}>{CATEGORIES.map(c=><option key={c}>{c}</option>)}</select></div>
            <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Unit</label><select value={form.unit} onChange={e=>setForm(f=>({...f,unit:e.target.value}))} className={inputCls()}>{UNITS.map(u=><option key={u}>{u}</option>)}</select></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Quantity *</label><input type="number" min={0} value={form.quantity} onChange={e=>setForm(f=>({...f,quantity:e.target.value}))} className={inputCls(formErrors.quantity)} />{formErrors.quantity&&<p className="text-red-500 text-[11px] mt-1">{formErrors.quantity}</p>}</div>
            <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Min Quantity *</label><input type="number" min={0} value={form.min_quantity} onChange={e=>setForm(f=>({...f,min_quantity:e.target.value}))} className={inputCls(formErrors.min_quantity)} />{formErrors.min_quantity&&<p className="text-red-500 text-[11px] mt-1">{formErrors.min_quantity}</p>}</div>
          </div>
          <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Supplier *</label><input type="text" value={form.supplier} onChange={e=>setForm(f=>({...f,supplier:e.target.value}))} className={inputCls(formErrors.supplier)} />{formErrors.supplier&&<p className="text-red-500 text-[11px] mt-1">{formErrors.supplier}</p>}</div>
        </div>
        <div className="px-6 pb-5 flex gap-3"><button onClick={()=>setAddOpen(false)} className="flex-1 py-2 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50">Cancel</button><button onClick={handleAdd} disabled={saving} className="flex-1 py-2 bg-blue-700 text-white rounded-lg text-sm font-medium hover:bg-blue-800 disabled:opacity-60">{saving?"Saving…":"Add Item"}</button></div></div></div>)}

      {/* EDIT MODAL */}
      {editTarget&&(<div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"><div className="bg-white rounded-2xl w-full max-w-md shadow-2xl"><div className="flex items-center justify-between px-6 py-4 border-b border-slate-100"><div><h3 className="font-bold text-slate-900">Edit Item</h3><p className="text-xs text-slate-400">{editTarget.id}</p></div><button onClick={()=>setEditTarget(null)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"><X className="w-4 h-4" /></button></div>
        <div className="px-6 py-5 space-y-4 max-h-[72vh] overflow-y-auto">
          <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Item Name *</label><input type="text" value={editTarget.name} onChange={e=>setEditTarget(t=>t?{...t,name:e.target.value}:t)} className={inputCls(formErrors.name)} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Category</label><select value={editTarget.category} onChange={e=>setEditTarget(t=>t?{...t,category:e.target.value}:t)} className={inputCls()}>{CATEGORIES.map(c=><option key={c}>{c}</option>)}</select></div>
            <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Unit</label><select value={editTarget.unit} onChange={e=>setEditTarget(t=>t?{...t,unit:e.target.value}:t)} className={inputCls()}>{UNITS.map(u=><option key={u}>{u}</option>)}</select></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Quantity *</label><input type="number" min={0} value={editTarget.quantity} onChange={e=>setEditTarget(t=>t?{...t,quantity:Number(e.target.value)}:t)} className={inputCls(formErrors.quantity)} /></div>
            <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Min Quantity *</label><input type="number" min={0} value={editTarget.min_quantity} onChange={e=>setEditTarget(t=>t?{...t,min_quantity:Number(e.target.value)}:t)} className={inputCls(formErrors.min_quantity)} /></div>
          </div>
          <div><label className="block text-xs font-medium text-slate-700 mb-1.5">Supplier *</label><input type="text" value={editTarget.supplier} onChange={e=>setEditTarget(t=>t?{...t,supplier:e.target.value}:t)} className={inputCls(formErrors.supplier)} /></div>
        </div>
        <div className="px-6 pb-5 flex gap-3"><button onClick={()=>setEditTarget(null)} className="flex-1 py-2 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50">Cancel</button><button onClick={handleEditSave} disabled={saving} className="flex-1 py-2 bg-blue-700 text-white rounded-lg text-sm font-medium hover:bg-blue-800 disabled:opacity-60">{saving?"Saving…":"Save Changes"}</button></div></div></div>)}

      {/* ADJUST STOCK MODAL */}
      {adjustTarget&&(<div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"><div className="bg-white rounded-2xl w-full max-w-sm shadow-2xl"><div className="flex items-center justify-between px-6 py-4 border-b border-slate-100"><div><h3 className="font-bold text-slate-900">Adjust Stock</h3><p className="text-xs text-slate-400 truncate max-w-[220px]">{adjustTarget.name}</p></div><button onClick={()=>setAdjustTarget(null)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"><X className="w-4 h-4" /></button></div>
        <div className="px-6 py-5 space-y-4">
          <div className="flex items-center justify-between bg-slate-50 rounded-xl px-4 py-3 border border-slate-200"><span className="text-xs text-slate-500">Current Stock</span><span className={`text-lg font-bold ${adjustTarget.quantity===0?"text-red-600":adjustTarget.quantity<adjustTarget.min_quantity?"text-yellow-600":"text-slate-800"}`}>{adjustTarget.quantity} <span className="text-xs font-normal text-slate-400">{adjustTarget.unit}</span></span></div>
          <div className="flex rounded-lg overflow-hidden border border-slate-200">
            <button onClick={()=>setAdjustMode("add")} className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-sm font-medium transition-colors ${adjustMode==="add"?"bg-green-600 text-white":"bg-white text-slate-500 hover:bg-slate-50"}`}><Plus className="w-4 h-4" /> Add Stock</button>
            <button onClick={()=>setAdjustMode("remove")} className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-sm font-medium transition-colors ${adjustMode==="remove"?"bg-red-500 text-white":"bg-white text-slate-500 hover:bg-slate-50"}`}><Minus className="w-4 h-4" /> Remove Stock</button>
          </div>
          <div><label className="block text-xs font-medium text-slate-700 mb-1.5">{adjustMode==="add"?"Quantity to Add":"Quantity to Remove"} ({adjustTarget.unit})</label><input type="number" min={1} value={adjustQty} onChange={e=>setAdjustQty(e.target.value)} placeholder="Enter quantity..." className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500" /></div>
          {adjustQty!==""&&Number(adjustQty)>0&&(<div className="flex items-center gap-2 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2.5"><AlertCircle className="w-3.5 h-3.5 text-blue-500 shrink-0" /><p className="text-xs text-blue-700">Stock will change: <strong>{adjustTarget.quantity}</strong> → <strong>{adjustMode==="add"?adjustTarget.quantity+Number(adjustQty):Math.max(0,adjustTarget.quantity-Number(adjustQty))}</strong> {adjustTarget.unit}</p></div>)}
        </div>
        <div className="px-6 pb-5 flex gap-3"><button onClick={()=>setAdjustTarget(null)} className="flex-1 py-2 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50">Cancel</button><button onClick={handleAdjust} disabled={!adjustQty||Number(adjustQty)<=0||saving} className={`flex-1 py-2 text-white rounded-lg text-sm font-medium transition-colors disabled:opacity-40 ${adjustMode==="add"?"bg-green-600 hover:bg-green-700":"bg-red-500 hover:bg-red-600"}`}>{saving?"Saving…":"Confirm"}</button></div></div></div>)}

      {deleteTarget&&(<div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"><div className="bg-white rounded-2xl w-full max-w-sm shadow-2xl"><div className="px-6 py-6 text-center"><div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-4"><AlertTriangle className="w-5 h-5 text-red-600" /></div><h3 className="font-bold text-slate-900 mb-1">Delete Item?</h3><p className="text-sm text-slate-500">Delete <span className="font-semibold text-slate-700">{deleteTarget.name}</span>? This cannot be undone.</p></div><div className="px-6 pb-5 flex gap-3"><button onClick={()=>setDeleteTarget(null)} className="flex-1 py-2 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50">Cancel</button><button onClick={handleDelete} className="flex-1 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700">Yes, Delete</button></div></div></div>)}
    </div>
  );
}
