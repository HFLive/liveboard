"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { APP_ROUTES } from "@/lib/routes";
import { useAdminAccess } from "./AdminAccessProvider";
import { AdminSubnav } from "./AdminSubnav";
import { canViewAdminPage } from "./adminNavigation";
import { Button, ButtonLink } from "@/components/ui/button";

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
            <Button
              variant="secondary"
              className="button secondary"
              type="button"
              onClick={retry}
            >
              重新加载
            </Button>
          </div>
        ) : allowed ? (
          children
        ) : (
          <div className="admin-access-message">
            <strong>你没有权限访问此管理功能</strong>
            <ButtonLink
              variant="secondary"
              className="button secondary"
              render={
                <Link
                  href={
                    role === "admin" ? APP_ROUTES.admin : APP_ROUTES.classrooms
                  }
                />
              }
            >
              返回{role === "admin" ? "管理总览" : "课堂"}
            </ButtonLink>
          </div>
        )}
      </div>
    </div>
  );
}
