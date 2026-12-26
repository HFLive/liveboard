"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { BadgeCheck, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import type {
  AdminBadgeSummary,
  AdminUserSummary,
  BadgeColor,
} from "@liveboard/shared";
import {
  awardBadge,
  createBadge,
  deleteBadge,
  listAdminBadges,
  listUsers,
  revokeBadge,
  updateBadge,
} from "@/lib/api";
import { UserBadges } from "@/components/UserBadges";
import { UserProfileLink } from "@/components/UserProfileLink";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminSectionSwitch } from "@/components/admin/AdminSectionSwitch";
import { SkeletonRows } from "@/components/system/ProgressiveLoading";
import { WorkbenchDialog } from "@/components/ui/workbench-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";

const colorOptions: Array<{ value: BadgeColor; label: string }> = [
  { value: "gold", label: "金色" },
  { value: "blue", label: "蓝色" },
  { value: "green", label: "绿色" },
  { value: "purple", label: "紫色" },
  { value: "red", label: "红色" },
  { value: "gray", label: "灰色" },
];

type BadgeDraft = {
  name: string;
  description: string;
  color: BadgeColor;
};

const emptyDraft: BadgeDraft = {
  name: "",
  description: "",
  color: "gold",
};

export function BadgeManagementClient() {
  const [badges, setBadges] = useState<AdminBadgeSummary[]>([]);
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [selectedBadgeId, setSelectedBadgeId] = useState<string | null>(null);
  const [editingBadge, setEditingBadge] = useState<AdminBadgeSummary | null>(
    null,
  );
  const [badgeEditorOpen, setBadgeEditorOpen] = useState(false);
  const [draft, setDraft] = useState<BadgeDraft>(emptyDraft);
  const [search, setSearch] = useState("");
  const [recipientScope, setRecipientScope] = useState<
    "all" | "assigned" | "available"
  >("all");
  const [badgeSearch, setBadgeSearch] = useState("");
  const [tagId, setTagId] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const selectedBadge =
    badges.find((badge) => badge.id === selectedBadgeId) ?? badges[0] ?? null;
  const visibleBadges = badges.filter((badge) =>
    `${badge.name} ${badge.description ?? ""}`
      .toLocaleLowerCase()
      .includes(badgeSearch.trim().toLocaleLowerCase()),
  );

  const tags = useMemo(() => {
    const byId = new Map<string, string>();
    users.forEach((user) =>
      user.tags?.forEach((tag) => byId.set(tag.id, tag.name)),
    );
    return [...byId.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((left, right) => left.name.localeCompare(right.name, "zh-CN"));
  }, [users]);

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("zh-CN");
    return users.filter((user) => {
      const matchesSearch =
        !query ||
        user.displayName.toLocaleLowerCase("zh-CN").includes(query) ||
        user.username.toLocaleLowerCase("zh-CN").includes(query);
      const matchesTag = !tagId || user.tags?.some((tag) => tag.id === tagId);
      const assigned = selectedBadge?.recipientIds.includes(user.id) ?? false;
      return (
        matchesSearch &&
        matchesTag &&
        (recipientScope === "all" ||
          (recipientScope === "assigned" ? assigned : !assigned))
      );
    });
  }, [search, tagId, users, selectedBadge, recipientScope]);

  async function load() {
    setError(null);
    try {
      await Promise.all([
        listAdminBadges()
          .then(({ badges: next }) => {
            setBadges(next);
            setSelectedBadgeId((current) =>
              next.some((badge) => badge.id === current)
                ? current
                : (next[0]?.id ?? null),
            );
          })
          .finally(() => setLoading(false)),
        listUsers()
          .then(({ users: next }) => setUsers(next))
          .finally(() => setLoadingUsers(false)),
      ]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "加载徽章失败");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  function openCreate() {
    setEditingBadge(null);
    setDraft(emptyDraft);
    setBadgeEditorOpen(true);
  }

  function openEdit(badge: AdminBadgeSummary) {
    setEditingBadge(badge);
    setDraft({
      name: badge.name,
      description: badge.description ?? "",
      color: badge.color,
    });
    setBadgeEditorOpen(true);
  }

  async function saveBadge(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.name.trim()) {
      setError("徽章名称不能为空");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (editingBadge) {
        await updateBadge(editingBadge.id, {
          name: draft.name.trim(),
          description: draft.description,
          color: draft.color,
        });
        setMessage("徽章已更新");
      } else {
        const result = await createBadge({
          name: draft.name.trim(),
          description: draft.description,
          color: draft.color,
        });
        setSelectedBadgeId(result.badge.id);
        setBadgeSearch("");
        setMessage("徽章已创建");
      }
      setBadgeEditorOpen(false);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "保存徽章失败");
    } finally {
      setSaving(false);
    }
  }

  async function removeBadge(badge: AdminBadgeSummary) {
    if (
      !window.confirm(
        `确定删除“${badge.name}”吗？该徽章会从 ${badge.recipientCount} 位成员的账户中移除。`,
      )
    ) {
      return;
    }
    setError(null);
    try {
      await deleteBadge(badge.id);
      setMessage("徽章已删除");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "删除徽章失败");
    }
  }

  async function toggleRecipient(userId: string, awarded: boolean) {
    if (!selectedBadge) return;
    setBusyUserId(userId);
    setError(null);
    try {
      if (awarded) {
        await revokeBadge(selectedBadge.id, userId);
        setMessage("已收回徽章");
      } else {
        await awardBadge(selectedBadge.id, userId);
        setMessage("徽章已派发");
      }
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "更新派发状态失败");
    } finally {
      setBusyUserId(null);
    }
  }

  return (
    <div className="workspace admin-workspace admin-page admin-page--standard admin-badges-page">
      <AdminPageHeader
        actions={
          <Button className="button" onClick={openCreate} type="button">
            <Plus aria-hidden="true" className="button-icon" />
            新建徽章
          </Button>
        }
        description="创建徽章并分配给成员，成员最多佩戴 3 个。"
        title="徽章管理"
      />

      {error ? <p className="error-text">{error}</p> : null}
      {message ? <p className="success-text">{message}</p> : null}

      <section
        className={`badge-admin-layout${!loading && !selectedBadge ? " is-empty" : ""}`}
      >
        <div className="badge-catalog">
          <div className="panel-head">
            <h2>徽章</h2>
            <span className="muted">{badges.length} 个</span>
          </div>
          {badges.length > 0 ? (
            <label className="search-field badge-catalog-search">
              <Search aria-hidden="true" />
              <Input
                aria-label="搜索徽章"
                placeholder="搜索徽章"
                value={badgeSearch}
                onChange={(event) => setBadgeSearch(event.target.value)}
              />
            </label>
          ) : null}
          {loading ? <div className="skeleton badge-list-skeleton" /> : null}
          {!loading && badges.length === 0 ? (
            <div className="empty-panel">
              <BadgeCheck aria-hidden="true" />
              <strong>还没有徽章</strong>
              <Button
                variant="secondary"
                type="button"
                className="button secondary"
                onClick={openCreate}
              >
                创建第一个徽章
              </Button>
            </div>
          ) : null}
          <div className="badge-catalog-list">
            {visibleBadges.map((badge) => (
              <button
                className={selectedBadge?.id === badge.id ? "active" : ""}
                key={badge.id}
                onClick={() => {
                  setSelectedBadgeId(badge.id);
                  setRecipientScope("all");
                }}
                aria-pressed={selectedBadge?.id === badge.id}
                type="button"
              >
                <UserBadges badges={[badge]} />
                <span>{badge.recipientCount} 人获得</span>
              </button>
            ))}
            {badges.length > 0 && visibleBadges.length === 0 ? (
              <p className="admin-subpage-empty">没有匹配的徽章</p>
            ) : null}
          </div>
        </div>

        <div className="badge-detail" hidden={!loading && !selectedBadge}>
          {selectedBadge ? (
            <>
              <div className="panel-head badge-detail-head">
                <div>
                  <UserBadges badges={[selectedBadge]} />
                  <p>{selectedBadge.recipientCount} 位成员已获得</p>
                  {selectedBadge.description ? (
                    <p>{selectedBadge.description}</p>
                  ) : null}
                </div>
                <div className="inline-actions">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="inline-icon-button"
                    onClick={() => openEdit(selectedBadge)}
                    title="编辑徽章"
                    type="button"
                  >
                    <Pencil aria-hidden="true" />
                  </Button>
                  <Button
                    variant="destructive"
                    size="icon"
                    className="inline-icon-button danger"
                    onClick={() => void removeBadge(selectedBadge)}
                    title="删除徽章"
                    type="button"
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
              </div>
              <AdminSectionSwitch
                label="徽章派发范围"
                value={recipientScope}
                onChange={setRecipientScope}
                options={[
                  {
                    value: "all",
                    label: "全部成员",
                    count: loadingUsers ? undefined : users.length,
                  },
                  {
                    value: "assigned",
                    label: "已分配",
                    count: selectedBadge.recipientCount,
                  },
                  { value: "available", label: "未分配" },
                ]}
              />
              <div className="badge-member-toolbar">
                <label className="search-field">
                  <Search aria-hidden="true" />
                  <Input
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="搜索姓名或账号"
                    value={search}
                  />
                </label>
                <NativeSelect
                  aria-label="按成员标签筛选"
                  className="select"
                  onChange={(event) => setTagId(event.target.value)}
                  value={tagId}
                >
                  <option value="">全部标签</option>
                  {tags.map((tag) => (
                    <option key={tag.id} value={tag.id}>
                      {tag.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="badge-member-list">
                {loadingUsers ? (
                  <SkeletonRows compact count={5} />
                ) : (
                  filteredUsers.map((user) => {
                    const awarded = selectedBadge.recipientIds.includes(
                      user.id,
                    );
                    return (
                      <label key={user.id}>
                        <input
                          checked={awarded}
                          disabled={busyUserId !== null}
                          aria-label={`${awarded ? "收回" : "派发"}${user.displayName}的徽章`}
                          onChange={() =>
                            void toggleRecipient(user.id, awarded)
                          }
                          type="checkbox"
                        />
                        <span className="badge-member-identity">
                          <UserProfileLink compactBadges user={user} />
                          <small>@{user.username}</small>
                        </span>
                        <span className="user-tag-list">
                          {user.tags?.map((tag) => (
                            <Badge
                              variant="outline"
                              className="user-tag"
                              key={tag.id}
                            >
                              {tag.name}
                            </Badge>
                          ))}
                        </span>
                        <span className="muted">
                          {awarded ? "已分配" : "未分配"}
                        </span>
                      </label>
                    );
                  })
                )}
                {!loadingUsers && filteredUsers.length === 0 ? (
                  <p className="empty-cell">没有匹配的成员</p>
                ) : null}
              </div>
            </>
          ) : loading ? (
            <SkeletonRows count={4} />
          ) : (
            <div className="empty-panel">
              <span>选择或新建徽章后分配成员。</span>
            </div>
          )}
        </div>
      </section>

      {badgeEditorOpen ? (
        <WorkbenchDialog onClose={() => setBadgeEditorOpen(false)}>
          <form className="modal-panel badge-editor-modal" onSubmit={saveBadge}>
            <div className="modal-head">
              <DialogTitle>
                {editingBadge ? "编辑徽章" : "新建徽章"}
              </DialogTitle>
              <Button
                variant="ghost"
                size="icon"
                className="icon-button subtle"
                onClick={() => setBadgeEditorOpen(false)}
                title="关闭"
                type="button"
              >
                <X aria-hidden="true" />
              </Button>
            </div>
            <div className="modal-body">
              <label className="label">
                名称
                <Input
                  autoFocus
                  className="input"
                  maxLength={20}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      name: event.target.value,
                    }))
                  }
                  placeholder="例如：认证教师"
                  value={draft.name}
                />
              </label>
              <label className="label">
                说明
                <Textarea
                  className="textarea"
                  maxLength={120}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      description: event.target.value,
                    }))
                  }
                  placeholder="可选，用于说明徽章含义"
                  rows={3}
                  value={draft.description}
                />
              </label>
              <fieldset className="badge-color-field">
                <legend>颜色</legend>
                <div>
                  {colorOptions.map((option) => (
                    <label key={option.value}>
                      <input
                        checked={draft.color === option.value}
                        name="badge-color"
                        onChange={() =>
                          setDraft((current) => ({
                            ...current,
                            color: option.value,
                          }))
                        }
                        type="radio"
                      />
                      <UserBadges
                        badges={[
                          {
                            id: option.value,
                            name: option.label,
                            description: null,
                            color: option.value,
                          },
                        ]}
                      />
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
            <div className="modal-foot">
              <Button
                variant="secondary"
                className="button secondary"
                onClick={() => setBadgeEditorOpen(false)}
                type="button"
              >
                取消
              </Button>
              <Button className="button" disabled={saving} type="submit">
                {saving ? "保存中" : editingBadge ? "保存修改" : "创建徽章"}
              </Button>
            </div>
          </form>
        </WorkbenchDialog>
      ) : null}
    </div>
  );
}
