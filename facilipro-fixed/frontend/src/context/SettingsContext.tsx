import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from "react";
import { settingsApi, type AppSettings } from "../services/api";
import { useAuth } from "./AuthContext";

const DEFAULTS: AppSettings = {
  departments:          ["Electrical","Plumbing","Housekeeping","STP/WTP","Pool","Administration","Civil","Security"],
  service_types:        ["Electrical","Plumbing","Housekeeping","Pool Maintenance","STP Maintenance","Chemical Management","Civil Works","Painting","Carpentry","Other"],
  contract_types:       ["Full Facility Management","Electrical & Plumbing","Housekeeping & Pool","STP/WTP Maintenance","Electrical Only","Plumbing & STP/WTP","Pool & Housekeeping","Plumbing Only","Chemical Management"],
  inventory_categories: ["Electrical","Plumbing","Pool Chemical","Housekeeping","Fuel","STP/WTP","Civil","Tools","Safety"],
  building_types:       ["Residential","Commercial","Industrial","Hospitality","Mixed Use","Healthcare","Educational"],
  employee_roles:       ["Senior Technician","Lead Plumber","Technician","Electrician","Plumber","Supervisor","Plant Operator","Pool Technician","Maintenance Engineer","HR Officer","Accounts Officer","Cleaner","Security Guard"],
  priorities:           ["High","Medium","Low"],
  attendance_statuses:  ["Present","Absent","On Leave","Late"],
  work_order_statuses:  ["Pending","Assigned","In Progress","Completed","Cancelled"],
  client_statuses:      ["Active","Inactive","Pending","Expiring","Expired"],
  employee_statuses:    ["Active","Inactive","On Leave"],
};

interface SettingsContextType {
  settings: AppSettings;
  loading: boolean;
  refresh: () => Promise<void>;
  update: (key: keyof AppSettings, value: string[]) => Promise<void>;
}

const SettingsContext = createContext<SettingsContextType>({
  settings: DEFAULTS,
  loading: false,
  refresh: async () => {},
  update: async () => {},
});

export function SettingsProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const [settings, setSettings] = useState<AppSettings>(DEFAULTS);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      setLoading(true);
      const data = await settingsApi.get();
      setSettings(data);
    } catch {
      // Fall back to defaults silently
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => { refresh(); }, [refresh]);

  const update = useCallback(async (key: keyof AppSettings, value: string[]) => {
    const updated = await settingsApi.update(key, value);
    setSettings(updated);
  }, []);

  return (
    <SettingsContext.Provider value={{ settings, loading, refresh, update }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  return useContext(SettingsContext);
}
