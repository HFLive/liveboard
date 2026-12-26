"use client";

import Link from "next/link";
import { ChevronRight, Search, X } from "lucide-react";
import { useState } from "react";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { useAdminAccess } from "@/components/admin/AdminAccessProvider";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function AdminOverviewClient() {
  const { groups } = useAdminAccess();
  const [query, setQuery] = useState("");
  useDocumentTitle("管理中心");
  const term = query.trim().toLowerCase();
  const visibleGroups = groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) =>
        `${group.label} ${item.label} ${item.description}`
          .toLowerCase()
          .includes(term),
      ),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <div className="workspace admin-workspace admin-page admin-page--standard admin-overview-page">
      <AdminPageHeader
        description="选择管理工具，处理人员、资源和站点设置。"
        title="管理总览"
        actions={
          <label className="admin-tool-search">
            <Search aria-hidden="true" />
            <Input
              aria-label="搜索管理工具"
              placeholder="搜索管理工具"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            {query ? (
              <button
                type="button"
                aria-label="清空搜索"
                onClick={() => setQuery("")}
              >
                <X aria-hidden="true" />
              </button>
            ) : null}
          </label>
        }
      />

      <div className="admin-overview-groups">
        {visibleGroups.map((group) => {
          return (
            <section className="admin-overview-group" key={group.label}>
              <div className="admin-overview-group-head">
                <h2>{group.label}</h2>
                <p>{group.description}</p>
              </div>
              <div className="admin-overview-links">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link href={item.href} key={item.href}>
                      <Icon aria-hidden="true" />
                      <span>
                        <strong>{item.label}</strong>
                        <small>{item.description}</small>
                      </span>
                      <ChevronRight aria-hidden="true" />
                    </Link>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
      {term && visibleGroups.length === 0 ? (
        <div className="admin-access-message" role="status">
          没有匹配的管理工具
          <Button
            variant="secondary"
            className="button secondary"
            type="button"
            onClick={() => setQuery("")}
          >
            清空搜索
          </Button>
        </div>
      ) : null}
    </div>
  );
}
