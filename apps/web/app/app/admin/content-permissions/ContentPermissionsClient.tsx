"use client";

import { Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type {
  PermissionLevel,
  UserSummary,
  UserTagSummary,
} from "@liveboard/shared";
import {
  apiResourceUrl,
  deletePermissionGrant,
  getDefaultPermissionWorkspace,
  listAssignablePermissionUsers,
  listPermissionGrants,
  type PermissionGrantSummary,
  upsertPermissionGrant,
} from "@/lib/api";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { IdentityName } from "@/components/IdentityName";
import { AdminSectionSwitch } from "@/components/admin/AdminSectionSwitch";
import { SkeletonRows } from "@/components/system/ProgressiveLoading";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";

const permissionOptions: Array<{
  value: PermissionLevel;
  label: string;
}> = [
  { value: "viewer", label: "可查看" },
  { value: "lecturer", label: "可制作课件" },
  { value: "editor", label: "可编辑" },
  { value: "owner", label: "可管理" },
  { value: "no_access", label: "禁止访问" },
];

export function ContentPermissionsClient() {
  useDocumentTitle("文档权限");
  const [workspace, setWorkspace] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [tags, setTags] = useState<UserTagSummary[]>([]);
  const [grants, setGrants] = useState<PermissionGrantSummary[]>([]);
  const [query, setQuery] = useState("");
  const [tagId, setTagId] = useState("all");
  const [scope, setScope] = useState<"all" | "overrides" | "default">("all");
  const [loading, setLoading] = useState(true);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const grantByUserId = useMemo(
    () => new Map(grants.map((grant) => [grant.userId, grant])),
    [grants],
  );
  const filteredUsers = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return users.filter(
      (user) =>
        (tagId === "all" || user.tags?.some((tag) => tag.id === tagId)) &&
        (scope === "all" ||
          (scope === "overrides"
            ? grantByUserId.has(user.id)
            : !grantByUserId.has(user.id))) &&
        (!normalizedQuery ||
          `${user.displayName} ${user.username}`
            .toLocaleLowerCase()
            .includes(normalizedQuery)),
    );
  }, [query, tagId, users, scope, grantByUserId]);

  async function load() {
    const workspaceResult = await getDefaultPermissionWorkspace();
    const [grantResult, userResult] = await Promise.all([
      listPermissionGrants("workspace", workspaceResult.workspace.id),
      listAssignablePermissionUsers({
        targetType: "workspace",
        targetId: workspaceResult.workspace.id,
      }),
    ]);
    setWorkspace(workspaceResult.workspace);
    setGrants(grantResult.grants);
    setUsers(userResult.users);
    setTags(userResult.tags);
  }

  useEffect(() => {
    load()
      .catch((caught) => {
        setError(caught instanceof Error ? caught.message : "加载文档权限失败");
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function updatePermission(
    user: UserSummary,
    level: PermissionLevel | "",
  ) {
    if (!workspace) return;
    setSavingUserId(user.id);
    setError(null);
    setMessage(null);
    try {
      const current = grantByUserId.get(user.id);
      if (!level) {
        if (current) await deletePermissionGrant(current.id);
      } else {
        await upsertPermissionGrant({
          targetType: "workspace",
          targetId: workspace.id,
          userId: user.id,
          level,
        });
      }
      const result = await listPermissionGrants("workspace", workspace.id);
      setGrants(result.grants);
      setMessage(`已更新 ${user.displayName} 的文档权限`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "保存权限失败");
    } finally {
      setSavingUserId(null);
    }
  }

  return (
    <div className="workspace admin-workspace admin-page admin-page--focused content-permissions-workspace">
      <AdminPageHeader
        description="设置成员对文档空间的默认权限。"
        title="文档权限"
      />

      {error ? <p className="error-text">{error}</p> : null}
      {message ? <p className="success-text">{message}</p> : null}

      <section className="content-permission-panel">
        <div className="panel-head content-permission-head">
          <div>
            <h2>{workspace?.name ?? "文档默认权限"}</h2>
            <p>文件夹和文档会继承此处设置，也可单独覆盖。</p>
          </div>
          <span>成员默认可查看</span>
        </div>
        <AdminSectionSwitch
          label="权限范围"
          value={scope}
          onChange={setScope}
          options={[
            {
              value: "all",
              label: "全部成员",
              count: loading ? undefined : users.length,
            },
            {
              value: "overrides",
              label: "单独授权",
              count: loading
                ? undefined
                : users.filter((user) => grantByUserId.has(user.id)).length,
            },
            { value: "default", label: "使用默认" },
          ]}
        />
        <div className="content-permission-filters">
          <label>
            <Search aria-hidden="true" />
            <Input
              aria-label="搜索文档权限成员"
              className="input"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索姓名或用户名"
              value={query}
            />
          </label>
          <NativeSelect
            aria-label="按成员标签筛选"
            className="select"
            onChange={(event) => setTagId(event.target.value)}
            value={tagId}
          >
            <option value="all">全部标签</option>
            {tags.map((tag) => (
              <option key={tag.id} value={tag.id}>
                {tag.name}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="content-permission-list">
          <div className="content-permission-column-head">
            <span>成员</span>
            <span>权限来源</span>
            <span>权限设置</span>
          </div>
          {loading ? (
            <SkeletonRows count={5} compact />
          ) : (
            filteredUsers.map((user) => {
              const grant = grantByUserId.get(user.id);
              return (
                <div className="content-permission-row" key={user.id}>
                  <div className="permission-member-cell">
                    <span className="admin-shared-avatar" aria-hidden="true">
                      {user.avatarUrl ? (
                        <img src={apiResourceUrl(user.avatarUrl)} alt="" />
                      ) : (
                        user.displayName.slice(0, 1).toUpperCase()
                      )}
                    </span>
                    <div>
                      <strong>
                        <IdentityName user={user} />
                      </strong>
                      {user.tags?.length ? (
                        <span>
                          {user.tags.map((tag) => tag.name).join(" · ")}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <span className="permission-source">
                    {grant ? "单独授权" : "工作区默认"}
                  </span>
                  <label>
                    <NativeSelect
                      aria-label={`${user.displayName}的文档权限`}
                      className="select"
                      disabled={savingUserId !== null}
                      onChange={(event) =>
                        void updatePermission(
                          user,
                          event.target.value as PermissionLevel | "",
                        )
                      }
                      value={grant?.level ?? ""}
                    >
                      <option value="">使用默认（可查看）</option>
                      {permissionOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </NativeSelect>
                    {savingUserId === user.id ? (
                      <small role="status">保存中…</small>
                    ) : null}
                  </label>
                </div>
              );
            })
          )}
          {!loading && filteredUsers.length === 0 ? (
            <div className="empty-panel compact">
              <strong>没有匹配的成员</strong>
              <span>请调整搜索或筛选条件。</span>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
