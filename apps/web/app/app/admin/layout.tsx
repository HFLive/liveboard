import type { ReactNode } from "react";
import type { Metadata } from "next";
import { AdminAccessProvider } from "@/components/admin/AdminAccessProvider";
import { AdminShell } from "@/components/admin/AdminShell";
import "./admin.css";

export const metadata: Metadata = { title: "管理中心" };

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <AdminAccessProvider>
      <AdminShell>{children}</AdminShell>
    </AdminAccessProvider>
  );
}
