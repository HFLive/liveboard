"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { APP_ROUTES } from "@/lib/routes";
import { useAdminAccess } from "./AdminAccessProvider";
import { AdminSubnav } from "./AdminSubnav";
import { canViewAdminPage } from "./adminNavigation";

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { status, role, retry } = useAdminAccess();
  const allowed = canViewAdminPage(role, pathname);
  return (
    <div className="admin-shell">
      <AdminSubnav />
      <div className="admin-shell-main">
        {status === "loading" ? (
          <div className="admin-page-skeleton" aria-label="正在加载管理中心">
            <span className="skeleton-block" />
            <span className="skeleton-block" />
            <span className="skeleton-block" />
          </div>
        ) : status === "error" ? (
          <div className="admin-access-message">
            <strong>无法加载管理权限</strong>
            <button className="button secondary" type="button" onClick={retry}>
              重新加载
            </button>
          </div>
        ) : allowed ? (
          children
        ) : (
          <div className="admin-access-message">
            <strong>你没有权限访问此管理功能</strong>
            <Link
              className="button secondary"
              href={role === "admin" ? APP_ROUTES.admin : APP_ROUTES.classrooms}
            >
              返回{role === "admin" ? "管理总览" : "课堂"}
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
