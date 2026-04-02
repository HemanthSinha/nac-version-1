import { useState, useEffect, useMemo } from "react";
import {
  Headphones, Plus, Search, Phone, Mail, X, Edit2,
  CheckCircle2, Clock, ChevronDown
} from "lucide-react";
import { supportContactsApi, type SupportContact } from "../../../services/api";
import { useSettings } from "../../../context/SettingsContext";

const EMPTY: Partial<SupportContact> = {
  name: "", role: "", department: "", phone: "", email: "",
  availability: "Mon–Fri, 9 AM – 6 PM", is_active: true,
};

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <h3 className="font-bold text-slate-900 text-sm">{title}</h3>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"><X className="w-4 h-4" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function ContactForm({
  values, onChange, errors, departments,
}: {
  values: Partial<SupportContact>;
  onChange: (k: keyof SupportContact, v: string | boolean) => void;
  errors: Record<string, string>;
  departments: string[];
}) {
  const cls = (k: string) =>
    `w-full px-3 py-2.5 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-amber-400 ${errors[k] ? "border-red-400" : "border-slate-200"}`;

  return (
    <div className="px-6 py-5 space-y-3 max-h-[65vh] overflow-y-auto">
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className="block text-xs font-medium text-slate-700 mb-1.5">Full Name *</label>
          <input value={values.name || ""} onChange={e => onChange("name", e.target.value)} className={cls("name")} placeholder="e.g. Ahmed Al-Rashid" />
          {errors.name && <p className="text-xs text-red-500 mt-1">{errors.name}</p>}
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">Role / Title</label>
          <input value={values.role || ""} onChange={e => onChange("role", e.target.value)} className={cls("role")} placeholder="e.g. Supervisor" />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">Department</label>
          <select value={values.department || ""} onChange={e => onChange("department", e.target.value)} className={cls("department")}>
            <option value="">— Select —</option>
            {departments.map(d => <option key={d}>{d}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">Phone *</label>
          <input value={values.phone || ""} onChange={e => onChange("phone", e.target.value)} className={cls("phone")} placeholder="+971 50 123 4567" />
          {errors.phone && <p className="text-xs text-red-500 mt-1">{errors.phone}</p>}
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">Email</label>
          <input value={values.email || ""} onChange={e => onChange("email", e.target.value)} className={cls("email")} placeholder="name@facilipro.com" />
        </div>
        <div className="col-span-2">
          <label className="block text-xs font-medium text-slate-700 mb-1.5">Availability</label>
          <input value={values.availability || ""} onChange={e => onChange("availability", e.target.value)} className={cls("availability")} placeholder="e.g. Mon–Fri, 9 AM – 6 PM" />
        </div>
        <div className="col-span-2">
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={values.is_active ?? true} onChange={e => onChange("is_active", e.target.checked)} className="w-4 h-4 accent-amber-600" />
            <span className="text-sm text-slate-700">Active contact</span>
          </label>
        </div>
      </div>
    </div>
  );
}

export function SupportContacts() {
  const { settings } = useSettings();
  const [contacts, setContacts] = useState<SupportContact[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("All");
  const [showInactive, setShowInactive] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<SupportContact | null>(null);
  const [form, setForm] = useState<Partial<SupportContact>>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const load = () =>
    supportContactsApi.list().then(setContacts).catch(() => {}).finally(() => setLoading(false));

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    return contacts.filter(c => {
      const matchSearch = c.name.toLowerCase().includes(search.toLowerCase()) ||
        (c.role || "").toLowerCase().includes(search.toLowerCase());
      const matchDept = deptFilter === "All" || c.department === deptFilter;
      const matchActive = showInactive || c.is_active;
      return matchSearch && matchDept && matchActive;
    });
  }, [contacts, search, deptFilter, showInactive]);

  function validate(v: Partial<SupportContact>) {
    const e: Record<string, string> = {};
    if (!v.name?.trim()) e.name = "Name is required";
    if (!v.phone?.trim()) e.phone = "Phone is required";
    return e;
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const errs = validate(form);
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setSaving(true);
    try {
      await supportContactsApi.create(form);
      await load();
      setCreateOpen(false);
      setForm(EMPTY);
    } finally { setSaving(false); }
  }

  async function handleEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget) return;
    const errs = validate(editTarget);
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setSaving(true);
    try {
      await supportContactsApi.update(editTarget.id, editTarget);
      await load();
      setEditTarget(null);
    } finally { setSaving(false); }
  }

  async function handleDelete(id: number) {
    if (!confirm("Remove this support contact?")) return;
    await supportContactsApi.delete(id);
    await load();
  }

  const deptOptions = ["All", ...settings.departments];
  const active = contacts.filter(c => c.is_active).length;

  if (loading) return <div className="flex justify-center py-20"><div className="w-6 h-6 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" /></div>;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Support Contacts</h1>
          <p className="text-slate-500 text-sm">{active} active contacts across {settings.departments.length} departments</p>
        </div>
        <button
          onClick={() => { setForm(EMPTY); setErrors({}); setCreateOpen(true); }}
          className="flex items-center gap-2 px-4 py-2 bg-slate-900 text-white rounded-lg text-sm font-semibold hover:bg-slate-700 transition-colors"
        >
          <Plus className="w-4 h-4" /> Add Contact
        </button>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Total", v: contacts.length, c: "bg-slate-50" },
          { label: "Active", v: active, c: "bg-emerald-50 text-emerald-700" },
          { label: "Inactive", v: contacts.length - active, c: "bg-slate-50 text-slate-500" },
          { label: "Departments", v: [...new Set(contacts.map(c => c.department).filter(Boolean))].length, c: "bg-amber-50 text-amber-700" },
        ].map(s => (
          <div key={s.label} className={`rounded-xl p-4 border border-slate-200 ${s.c}`}>
            <p className="text-2xl font-bold">{s.v}</p>
            <p className="text-xs mt-0.5 opacity-70">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by name or role…"
            className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400" />
        </div>
        <div className="relative">
          <select value={deptFilter} onChange={e => setDeptFilter(e.target.value)}
            className="pl-3 pr-8 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400 appearance-none bg-white">
            {deptOptions.map(d => <option key={d}>{d}</option>)}
          </select>
          <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
        </div>
        <label className="flex items-center gap-2 cursor-pointer text-sm text-slate-600 whitespace-nowrap px-1">
          <input type="checkbox" checked={showInactive} onChange={e => setShowInactive(e.target.checked)} className="accent-amber-600" />
          Show inactive
        </label>
      </div>

      {/* Contact cards */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-400">
          <Headphones className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="text-sm">No contacts match your search.</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map(c => (
            <div key={c.id} className={`bg-white rounded-xl border shadow-sm p-5 transition-all hover:shadow-md ${c.is_active ? "border-slate-200" : "border-slate-100 opacity-60"}`}>
              <div className="flex items-start justify-between gap-2 mb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center text-amber-700 font-bold text-sm shrink-0">
                    {c.name.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-800 truncate">{c.name}</p>
                    <p className="text-xs text-slate-400 truncate">{c.role || "—"}</p>
                  </div>
                </div>
                <div className="flex gap-1 shrink-0">
                  <button onClick={() => { setEditTarget({...c}); setErrors({}); }} className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"><Edit2 className="w-3.5 h-3.5" /></button>
                  <button onClick={() => handleDelete(c.id)} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"><X className="w-3.5 h-3.5" /></button>
                </div>
              </div>

              <div className="space-y-1.5">
                {c.department && (
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{c.department}</span>
                  </div>
                )}
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <a href={`tel:${c.phone}`} className="hover:text-amber-600 transition-colors">{c.phone}</a>
                </div>
                {c.email && (
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <a href={`mailto:${c.email}`} className="hover:text-amber-600 transition-colors truncate">{c.email}</a>
                  </div>
                )}
                {c.availability && (
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    {c.availability}
                  </div>
                )}
              </div>

              <div className="mt-3 pt-3 border-t border-slate-50 flex items-center">
                <span className={`flex items-center gap-1 text-[10px] font-semibold ${c.is_active ? "text-emerald-600" : "text-slate-400"}`}>
                  <CheckCircle2 className="w-3 h-3" /> {c.is_active ? "Active" : "Inactive"}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create modal */}
      {createOpen && (
        <Modal title="Add Support Contact" onClose={() => setCreateOpen(false)}>
          <form onSubmit={handleCreate}>
            <ContactForm values={form} onChange={(k, v) => setForm(f => ({ ...f, [k]: v }))} errors={errors} departments={settings.departments} />
            <div className="px-6 pb-5 flex gap-3">
              <button type="button" onClick={() => setCreateOpen(false)} className="flex-1 py-2.5 border border-slate-200 rounded-xl text-sm text-slate-600 hover:bg-slate-50">Cancel</button>
              <button type="submit" disabled={saving} className="flex-1 py-2.5 bg-slate-900 text-white rounded-xl text-sm font-semibold hover:bg-slate-700 disabled:opacity-60">{saving ? "Saving…" : "Add Contact"}</button>
            </div>
          </form>
        </Modal>
      )}

      {/* Edit modal */}
      {editTarget && (
        <Modal title="Edit Support Contact" onClose={() => setEditTarget(null)}>
          <form onSubmit={handleEdit}>
            <ContactForm
              values={editTarget}
              onChange={(k, v) => setEditTarget(t => t ? { ...t, [k]: v } : t)}
              errors={errors}
              departments={settings.departments}
            />
            <div className="px-6 pb-5 flex gap-3">
              <button type="button" onClick={() => setEditTarget(null)} className="flex-1 py-2.5 border border-slate-200 rounded-xl text-sm text-slate-600 hover:bg-slate-50">Cancel</button>
              <button type="submit" disabled={saving} className="flex-1 py-2.5 bg-slate-900 text-white rounded-xl text-sm font-semibold hover:bg-slate-700 disabled:opacity-60">{saving ? "Saving…" : "Save Changes"}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
