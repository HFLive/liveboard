"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { SystemRole } from "@liveboard/shared";
import { getMe } from "@/lib/api";
import { getAdminNavGroups } from "./adminNavigation";

type AccessState = {
  status: "loading" | "ready" | "error";
  role: SystemRole | null;
};
const AdminAccessContext = createContext<
  (AccessState & { retry: () => void }) | null
>(null);

export function AdminAccessProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AccessState>({
    status: "loading",
    role: null,
  });
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((current) => current + 1), []);

  useEffect(() => {
    let active = true;
    setState({ status: "loading", role: null });
    void getMe()
      .then(({ user }) => {
        if (active) setState({ status: "ready", role: user.systemRole });
      })
      .catch(() => {
        if (active) setState({ status: "error", role: null });
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  return (
    <AdminAccessContext.Provider value={{ ...state, retry }}>
      {children}
    </AdminAccessContext.Provider>
  );
}

export function useAdminAccess() {
  const access = useContext(AdminAccessContext);
  if (!access) throw new Error("AdminAccessProvider is required");
  return { ...access, groups: getAdminNavGroups(access.role) };
}
