import { createContext, useContext, useState, useEffect, type ReactNode } from "react";
import { authApi, setToken, clearToken, getToken } from "../services/api";

export type UserRole = "admin" | "manager" | "employee" | "client";

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  dbRole: string;
  initials: string;
}

interface AuthContextType {
  user: AuthUser | null;
  login: (email: string, password: string) => Promise<UserRole>;
  logout: () => void;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);
const STORAGE_KEY = "facilipro_user";

const DB_TO_ROLE: Record<string, UserRole> = {
  admin: "admin",
  hr: "admin",
  accounts: "admin",
  manager: "manager",
  technician: "employee",
  client: "client",
};

export const ROLE_LANDING: Record<UserRole, string> = {
  admin:    "/admin",
  manager:  "/manager",
  employee: "/employee",
  client:   "/client",
};

function initials(name: string) {
  return name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    const s = localStorage.getItem(STORAGE_KEY);
    if (s) { try { setUser(JSON.parse(s)); } catch { localStorage.removeItem(STORAGE_KEY); } }
  }, []);

  async function login(email: string, password: string): Promise<UserRole> {
    const { token, user: u } = await authApi.login({ email, password });
    setToken(token);
    const role: UserRole = DB_TO_ROLE[u.role] ?? "employee";
    const au: AuthUser = { id: u.id, name: u.name, email: u.email, role, dbRole: u.role, initials: initials(u.name) };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(au));
    setUser(au);
    return role;
  }

  function logout() {
    clearToken();
    localStorage.removeItem(STORAGE_KEY);
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, login, logout, isAuthenticated: !!user && !!getToken() }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be inside AuthProvider");
  return ctx;
}
