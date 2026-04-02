import { useState, useRef } from "react";
import {
  Settings2, Plus, X, RotateCcw, Check, ChevronRight,
  Building2, Wrench, Users, Package, ClipboardList,
  Star, Clock, ShieldCheck, Briefcase, Home, Save, AlertCircle
} from "lucide-react";
import { useSettings } from "../../../context/SettingsContext";
import { type AppSettings } from "../../../services/api";

// ── Category metadata ──────────────────────────────────────────────────────
const CATEGORIES: {
  key: keyof AppSettings;
  label: string;
  description: string;
  icon: React.ElementType;
  color: string;
  hint?: string;
}[] = [
  {
    key: "departments",
    label: "Departments",
    description: "Employee departments shown in forms, filters and reports",
    icon: Users,
    color: "bg-blue-50 text-blue-700 border-blue-200",
    hint: "Used in: Employee forms, Attendance filters, Salary reports, Offer Letters",
  },
  {
    key: "service_types",
    label: "Service Types",
    description: "Types of services offered — shown in Service Requests, Work Orders and Client portal",
    icon: Wrench,
    color: "bg-purple-50 text-purple-700 border-purple-200",
    hint: "Used in: Service Requests, Work Orders, Client submit-request form",
  },
  {
    key: "contract_types",
    label: "Contract Types",
    description: "Contract categories available when creating or editing a client",
    icon: Briefcase,
    color: "bg-indigo-50 text-indigo-700 border-indigo-200",
    hint: "Used in: Clients page — contract type field & filter",
  },
  {
    key: "inventory_categories",
    label: "Inventory Categories",
    description: "Item categories used to organise the inventory and stock alerts",
    icon: Package,
    color: "bg-orange-50 text-orange-700 border-orange-200",
    hint: "Used in: Inventory page — category field & filter",
  },
  {
    key: "building_types",
    label: "Building Types",
    description: "Property types for client site classification",
    icon: Home,
    color: "bg-teal-50 text-teal-700 border-teal-200",
    hint: "Used in: Clients page & Client portal — site type",
  },
  {
    key: "employee_roles",
    label: "Employee Roles / Positions",
    description: "Preset job titles employees can be assigned — type freely or pick from list",
    icon: ShieldCheck,
    color: "bg-cyan-50 text-cyan-700 border-cyan-200",
    hint: "Used in: Employee forms — role/position field",
  },
  {
    key: "priorities",
    label: "Priority Levels",
    description: "Priority options for service requests (High, Medium, Low by default)",
    icon: Star,
    color: "bg-red-50 text-red-700 border-red-200",
    hint: "Used in: Service Requests, Work Orders — priority picker",
  },
  {
    key: "attendance_statuses",
    label: "Attendance Statuses",
    description: "Status options for marking daily attendance",
    icon: Clock,
    color: "bg-emerald-50 text-emerald-700 border-emerald-200",
    hint: "Used in: Attendance admin form — status dropdown",
  },
  {
    key: "work_order_statuses",
    label: "Work Order Statuses",
    description: "Lifecycle stages for work orders",
    icon: ClipboardList,
    color: "bg-yellow-50 text-yellow-700 border-yellow-200",
    hint: "Used in: Work Orders — status filter & edit form",
  },
  {
    key: "client_statuses",
    label: "Client Statuses",
    description: "Status options for client contracts",
    icon: Building2,
    color: "bg-slate-50 text-slate-700 border-slate-200",
    hint: "Used in: Clients page — status field & filter",
  },
  {
    key: "employee_statuses",
    label: "Employee Statuses",
    description: "Status options for employee records",
    icon: Users,
    color: "bg-pink-50 text-pink-700 border-pink-200",
    hint: "Used in: Employees page — status field",
  },
];

// ── Tag list editor ─────────────────────────────────────────────────────────
function TagEditor({
  items,
  onChange,
  disabled,
}: {
  items: string[];
  onChange: (items: string[]) => void;
  disabled?: boolean;
}) {
  const [inputVal, setInputVal] = useState("");
  const [editIdx, setEditIdx] = useState<number | null>(null);
  const [editVal, setEditVal] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  function addItem() {
    const trimmed = inputVal.trim();
    if (!trimmed || items.includes(trimmed)) { setInputVal(""); return; }
    onChange([...items, trimmed]);
    setInputVal("");
    inputRef.current?.focus();
  }

  function removeItem(idx: number) {
    if (items.length <= 1) return; // prevent empty list
    onChange(items.filter((_, i) => i !== idx));
  }

  function startEdit(idx: number) {
    setEditIdx(idx);
    setEditVal(items[idx]);
  }

  function commitEdit() {
    if (editIdx === null) return;
    const trimmed = editVal.trim();
    if (!trimmed) { setEditIdx(null); return; }
    const updated = [...items];
    updated[editIdx] = trimmed;
    onChange(updated);
    setEditIdx(null);
  }

  return (
    <div className="space-y-3">
      {/* Tag grid */}
      <div className="flex flex-wrap gap-2 min-h-[40px]">
        {items.map((item, idx) => (
          editIdx === idx ? (
            <div key={idx} className="flex items-center gap-1">
              <input
                autoFocus
                value={editVal}
                onChange={e => setEditVal(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") commitEdit(); if (e.key === "Escape") setEditIdx(null); }}
                onBlur={commitEdit}
                className="px-2 py-1 text-xs border border-blue-400 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-300 w-32"
              />
            </div>
          ) : (
            <div
              key={idx}
              className={`group flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border bg-white border-slate-200 text-slate-700 hover:border-slate-300 transition-all ${disabled ? "opacity-60" : "cursor-default"}`}
            >
              <span
                className={`${disabled ? "" : "cursor-pointer hover:text-blue-600"}`}
                onClick={() => !disabled && startEdit(idx)}
                title="Click to rename"
              >
                {item}
              </span>
              {!disabled && (
                <button
                  onClick={() => removeItem(idx)}
                  disabled={items.length <= 1}
                  className="text-slate-300 hover:text-red-500 transition-colors disabled:opacity-30 disabled:cursor-not-allowed ml-0.5"
                  title="Remove"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          )
        ))}
      </div>

      {/* Add new */}
      {!disabled && (
        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            value={inputVal}
            onChange={e => setInputVal(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") addItem(); }}
            placeholder="Type new item and press Enter or +"
            className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400 placeholder-slate-400 bg-slate-50"
          />
          <button
            onClick={addItem}
            disabled={!inputVal.trim()}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-800 text-white text-xs rounded-lg font-medium hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </div>
      )}
    </div>
  );
}

// ── Category panel ──────────────────────────────────────────────────────────
function CategoryPanel({ cat, settings, onUpdate }: {
  cat: typeof CATEGORIES[number];
  settings: AppSettings;
  onUpdate: (key: keyof AppSettings, value: string[]) => Promise<void>;
}) {
  const original = settings[cat.key] as string[];
  const [local, setLocal] = useState<string[]>(original);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);

  const isDirty = JSON.stringify(local) !== JSON.stringify(settings[cat.key]);

  async function save() {
    setSaving(true); setError(null);
    try {
      await onUpdate(cat.key, local);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally { setSaving(false); }
  }

  async function reset() {
    setResetting(true);
    try {
      const res = await fetch(
        `${(import.meta as any).env?.VITE_API_URL || "http://localhost:5000/api"}/settings/reset/${cat.key}`,
        { method: "POST", headers: { Authorization: `Bearer ${localStorage.getItem("facilipro_token")}` } }
      );
      if (!res.ok) throw new Error("Reset failed");
      const data = await res.json();
      const defaults = data[cat.key] as string[];
      setLocal(defaults);
      await onUpdate(cat.key, defaults);
    } catch (e) { setError(e instanceof Error ? e.message : "Reset failed"); }
    finally { setResetting(false); }
  }

  // Sync local when settings change from outside
  const currentStr = JSON.stringify(settings[cat.key]);
  if (JSON.stringify(local) !== currentStr && !isDirty) {
    setLocal(settings[cat.key] as string[]);
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 border-b border-slate-100 flex items-start gap-4">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${cat.color}`}>
          <cat.icon className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm font-bold text-slate-900">{cat.label}</h3>
            <span className="text-[10px] bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full font-mono">{local.length} items</span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">{cat.description}</p>
          {cat.hint && (
            <p className="text-[10px] text-slate-400 mt-1 flex items-center gap-1">
              <ChevronRight className="w-3 h-3" /> {cat.hint}
            </p>
          )}
        </div>
      </div>

      {/* Editor */}
      <div className="px-6 py-5">
        <TagEditor items={local} onChange={setLocal} />
      </div>

      {/* Footer actions */}
      <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center gap-3 flex-wrap">
        {error && (
          <div className="flex items-center gap-1.5 text-xs text-red-600">
            <AlertCircle className="w-3.5 h-3.5" /> {error}
          </div>
        )}
        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={reset}
            disabled={resetting || saving}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-slate-500 border border-slate-200 rounded-lg hover:bg-white hover:text-slate-700 disabled:opacity-50 transition-all"
            title="Reset to default values"
          >
            <RotateCcw className={`w-3.5 h-3.5 ${resetting ? "animate-spin" : ""}`} />
            Reset defaults
          </button>
          <button
            onClick={save}
            disabled={!isDirty || saving}
            className={`flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-lg transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
              saved
                ? "bg-emerald-600 text-white"
                : "bg-slate-900 text-white hover:bg-slate-700"
            }`}
          >
            {saved ? <><Check className="w-3.5 h-3.5" /> Saved!</> : saving ? <><Save className="w-3.5 h-3.5 animate-pulse" /> Saving…</> : <><Save className="w-3.5 h-3.5" /> Save changes</>}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main Settings page ──────────────────────────────────────────────────────
export function Settings() {
  const { settings, loading, update } = useSettings();
  const [activeGroup, setActiveGroup] = useState<string>("all");

  const groups = [
    { id: "all",       label: "All Settings",  keys: CATEGORIES.map(c => c.key) },
    { id: "people",    label: "People",         keys: ["departments","employee_roles","employee_statuses","attendance_statuses"] },
    { id: "services",  label: "Services",       keys: ["service_types","work_order_statuses","priorities"] },
    { id: "clients",   label: "Clients",        keys: ["contract_types","building_types","client_statuses"] },
    { id: "inventory", label: "Inventory",      keys: ["inventory_categories"] },
  ] as const;

  const visibleCats = CATEGORIES.filter(c =>
    groups.find(g => g.id === activeGroup)?.keys.includes(c.key as any)
  );

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-900 flex items-center justify-center">
            <Settings2 className="w-5 h-5 text-amber-400" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">System Settings</h1>
            <p className="text-slate-500 text-sm">Configure all dropdown options and system-wide lists</p>
          </div>
        </div>
        {loading && (
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <div className="w-3.5 h-3.5 rounded-full border-2 border-slate-300 border-t-slate-600 animate-spin" />
            Loading…
          </div>
        )}
      </div>

      {/* Info banner */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl px-5 py-3.5 flex items-start gap-3">
        <AlertCircle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
        <div>
          <p className="text-xs font-semibold text-amber-800">Changes apply immediately</p>
          <p className="text-xs text-amber-700 mt-0.5">
            Editing an item renames it everywhere it appears. Removing an item won't affect existing records — only future selections.
            Click a tag to rename it in-place, or click <strong>×</strong> to remove it.
          </p>
        </div>
      </div>

      {/* Group filter tabs */}
      <div className="flex gap-2 flex-wrap">
        {groups.map(g => (
          <button
            key={g.id}
            onClick={() => setActiveGroup(g.id)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-all ${
              activeGroup === g.id
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
            }`}
          >
            {g.label}
            <span className={`ml-1.5 text-[10px] px-1.5 py-0.5 rounded-full ${activeGroup === g.id ? "bg-white/20 text-white" : "bg-slate-100 text-slate-400"}`}>
              {groups.find(gr => gr.id === g.id)?.keys.length}
            </span>
          </button>
        ))}
      </div>

      {/* Category panels */}
      <div className="space-y-4">
        {loading
          ? Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="bg-white rounded-2xl border border-slate-200 h-40 animate-pulse" />
            ))
          : visibleCats.map(cat => (
              <CategoryPanel
                key={cat.key}
                cat={cat}
                settings={settings}
                onUpdate={update}
              />
            ))
        }
      </div>
    </div>
  );
}
