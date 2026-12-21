"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAdminAccess } from "./AdminAccessProvider";
import { adminOverviewItem } from "./adminNavigation";

export function AdminSubnav() {
  const pathname = usePathname();
  const { status, groups, role } = useAdminAccess();
  const OverviewIcon = adminOverviewItem.icon;

  return (
    <nav aria-label="管理中心导航" className="admin-context-nav">
      <div className="admin-context-head">
        <strong>管理中心</strong>
      </div>
      {status === "loading" ? (
        <div className="admin-context-skeleton" aria-label="正在加载管理导航">
          {Array.from({ length: 9 }, (_, index) => (
            <span className="skeleton-block" key={index} />
          ))}
        </div>
      ) : null}
      {role === "admin" || role === "super_admin" ? (
        <Link
          aria-current={
            pathname === adminOverviewItem.href ? "page" : undefined
          }
          className={
            pathname === adminOverviewItem.href
              ? "admin-overview-nav active"
              : "admin-overview-nav"
          }
          href={adminOverviewItem.href}
        >
          <OverviewIcon aria-hidden="true" />
          <span>{adminOverviewItem.label}</span>
        </Link>
      ) : null}
      {groups.map((group) => {
        return (
          <section className="admin-nav-group" key={group.label}>
            <h2>{group.label}</h2>
            <div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href ||
                  pathname.startsWith(`${item.href}/`);

                return (
                  <Link
                    aria-current={active ? "page" : undefined}
                    className={active ? "active" : undefined}
                    href={item.href}
                    key={item.href}
                  >
                    <Icon aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </section>
        );
      })}
    </nav>
  );
}
