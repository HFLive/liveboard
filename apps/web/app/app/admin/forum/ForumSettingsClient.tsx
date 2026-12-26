"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { MessageSquare, Plus, Save, Search, Trash2, X } from "lucide-react";
import type { ForumCategorySummary } from "@liveboard/shared";
import {
  createForumCategory,
  deleteForumCategory,
  listForumCategories,
  updateForumCategory,
} from "@/lib/api";
import { AutoTextarea } from "@/components/AutoTextarea";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { SkeletonRows } from "@/components/system/ProgressiveLoading";
import { InlineLoading } from "@/components/system/Loading";
import { WorkbenchDialog } from "@/components/ui/workbench-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DialogTitle } from "@/components/ui/dialog";

type CategoryDraft = {
  name: string;
  description: string;
  sortOrder: number;
};

const emptyDraft: CategoryDraft = {
  name: "",
  description: "",
  sortOrder: 100,
};

export function ForumSettingsClient() {
  const [categories, setCategories] = useState<ForumCategorySummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createDraft, setCreateDraft] = useState<CategoryDraft>(emptyDraft);
  const [editDraft, setEditDraft] = useState<CategoryDraft>(emptyDraft);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const visibleCategories = categories.filter((category) =>
    `${category.name} ${category.description ?? ""}`
      .toLocaleLowerCase()
      .includes(query.trim().toLocaleLowerCase()),
  );
  const selectedCategory = useMemo(
    () => categories.find((category) => category.id === selectedId) ?? null,
    [categories, selectedId],
  );
  const dirty =
    selectedCategory !== null &&
    (editDraft.name !== selectedCategory.name ||
      editDraft.description !== (selectedCategory.description ?? "") ||
      editDraft.sortOrder !== selectedCategory.sortOrder);

  async function loadCategories() {
    const result = await listForumCategories();
    setCategories(result.categories);
    setSelectedId((current) =>
      result.categories.some((category) => category.id === current)
        ? current
        : (result.categories[0]?.id ?? null),
    );
  }

  useEffect(() => {
    loadCategories()
      .catch((caught) => {
        setError(caught instanceof Error ? caught.message : "加载论坛版块失败");
      })
      .finally(() => setLoadingCategories(false));
  }, []);

  useEffect(() => {
    if (!selectedCategory) {
      setEditDraft(emptyDraft);
      return;
    }

    setEditDraft({
      name: selectedCategory.name,
      description: selectedCategory.description ?? "",
      sortOrder: selectedCategory.sortOrder,
    });
  }, [selectedCategory]);

  async function onCreateCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);

    try {
      const result = await createForumCategory(createDraft);
      setCreateDraft(emptyDraft);
      setShowCreateModal(false);
      setQuery("");
      setMessage("版块已创建");
      await loadCategories();
      setSelectedId(result.category.id);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "创建版块失败");
    }
  }

  async function onSaveCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedCategory || saving || !dirty) {
      return;
    }

    setError(null);
    setMessage(null);
    setSaving(true);

    try {
      const result = await updateForumCategory(selectedCategory.id, editDraft);
      setCategories((current) =>
        current.map((category) =>
          category.id === selectedCategory.id ? result.category : category,
        ),
      );
      setMessage("版块已保存");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "保存版块失败");
    } finally {
      setSaving(false);
    }
  }

  async function onDeleteCategory() {
    if (
      !selectedCategory ||
      !window.confirm(
        `确定删除「${selectedCategory.name}」吗？已有帖子的版块不能删除。`,
      )
    ) {
      return;
    }

    setError(null);
    setMessage(null);

    try {
      await deleteForumCategory(selectedCategory.id);
      setMessage("版块已删除");
      setSelectedId(null);
      await loadCategories();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "删除版块失败");
    }
  }

  return (
    <div className="workspace admin-workspace admin-page admin-page--standard forum-admin-page">
      <AdminPageHeader
        description="创建、编辑和排序论坛版块。"
        title="版块管理"
        actions={
          <Button
            className="button"
            type="button"
            onClick={() => setShowCreateModal(true)}
          >
            <Plus aria-hidden="true" className="button-icon" />
            新建版块
          </Button>
        }
      />

      {error ? <p className="error-text">{error}</p> : null}
      {message ? <p className="success-text">{message}</p> : null}

      <section className="workbench forum-admin-layout">
        <aside className="forum-admin-side">
          <div className="panel-head">
            <h2>
              <MessageSquare aria-hidden="true" className="heading-icon" />
              版块
            </h2>
            <div className="button-row">
              <span className="muted">
                {loadingCategories ? (
                  <InlineLoading label="正在加载" />
                ) : (
                  `${categories.length} 个`
                )}
              </span>
            </div>
          </div>
          <label className="search-field forum-admin-search">
            <Search aria-hidden="true" />
            <Input
              aria-label="搜索论坛版块"
              placeholder="搜索版块"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>

          <div className="forum-admin-category-list">
            {loadingCategories ? <SkeletonRows compact count={4} /> : null}
            {visibleCategories.map((category) => (
              <button
                className={
                  selectedId === category.id
                    ? "forum-admin-category-row active"
                    : "forum-admin-category-row"
                }
                key={category.id}
                onClick={() => {
                  if (
                    !dirty ||
                    category.id === selectedId ||
                    window.confirm("当前版块有未保存的修改，是否切换？")
                  )
                    setSelectedId(category.id);
                }}
                aria-pressed={selectedId === category.id}
                type="button"
              >
                <span>
                  <strong>{category.name}</strong>
                  <small>{category.description || "—"}</small>
                </span>
                <em>{category.threadCount} 帖</em>
              </button>
            ))}
            {!loadingCategories &&
            categories.length > 0 &&
            visibleCategories.length === 0 ? (
              <p className="admin-subpage-empty">没有匹配的版块</p>
            ) : null}
            {!loadingCategories && categories.length === 0 ? (
              <div className="empty-panel compact">
                <strong>还没有论坛版块</strong>
                <span>创建版块后即可发布帖子。</span>
              </div>
            ) : null}
          </div>
        </aside>

        <section className="workbench-main">
          <div className="panel-head">
            <div>
              <h2>{selectedCategory?.name ?? "版块信息"}</h2>
              {selectedCategory ? (
                <p>
                  {selectedCategory.threadCount} 个帖子 · 排序{" "}
                  {selectedCategory.sortOrder}
                </p>
              ) : null}
            </div>
          </div>

          {loadingCategories ? (
            <SkeletonRows count={4} />
          ) : selectedCategory ? (
            <form className="profile-form" onSubmit={onSaveCategory}>
              <label className="label">
                名称
                <Input
                  className="input"
                  maxLength={40}
                  value={editDraft.name}
                  onChange={(event) =>
                    setEditDraft((current) => ({
                      ...current,
                      name: event.target.value,
                    }))
                  }
                />
              </label>
              <label className="label">
                描述
                <AutoTextarea
                  className="textarea"
                  maxLength={140}
                  value={editDraft.description}
                  onChange={(event) =>
                    setEditDraft((current) => ({
                      ...current,
                      description: event.target.value,
                    }))
                  }
                />
              </label>
              <label className="label">
                排序
                <Input
                  className="input"
                  min={0}
                  type="number"
                  value={editDraft.sortOrder}
                  onChange={(event) =>
                    setEditDraft((current) => ({
                      ...current,
                      sortOrder: Number(event.target.value),
                    }))
                  }
                />
                <small className="field-hint">
                  数值越小，在论坛发布页和版块列表中越靠前。
                </small>
              </label>
              <div className="button-row left forum-category-save-row">
                <Button
                  className="button"
                  disabled={!editDraft.name.trim() || !dirty || saving}
                  type="submit"
                >
                  <Save aria-hidden="true" className="button-icon" />
                  {saving ? "保存中…" : "保存版块信息"}
                </Button>
                {dirty ? (
                  <Button
                    variant="secondary"
                    type="button"
                    className="button secondary"
                    disabled={saving}
                    onClick={() =>
                      setEditDraft({
                        name: selectedCategory.name,
                        description: selectedCategory.description ?? "",
                        sortOrder: selectedCategory.sortOrder,
                      })
                    }
                  >
                    撤销修改
                  </Button>
                ) : null}
              </div>
              <div className="forum-category-danger-zone">
                <div>
                  <strong>删除版块</strong>
                  <span>
                    {selectedCategory.threadCount > 0
                      ? `已有 ${selectedCategory.threadCount} 个帖子，无法删除。`
                      : "空版块可删除，且无法恢复。"}
                  </span>
                </div>
                {selectedCategory.threadCount === 0 ? (
                  <Button
                    variant="destructive"
                    className="button danger"
                    onClick={onDeleteCategory}
                    type="button"
                  >
                    <Trash2 aria-hidden="true" className="button-icon" />
                    删除版块
                  </Button>
                ) : null}
              </div>
            </form>
          ) : (
            <div className="empty-panel">
              <strong>暂无版块</strong>
              <span>请先创建版块。</span>
            </div>
          )}
        </section>
      </section>

      {showCreateModal ? (
        <WorkbenchDialog onClose={() => setShowCreateModal(false)}>
          <form className="modal-panel" onSubmit={onCreateCategory}>
            <div className="modal-head">
              <DialogTitle>新建版块</DialogTitle>
              <Button
                variant="ghost"
                size="icon"
                className="icon-button subtle"
                onClick={() => setShowCreateModal(false)}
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
                  maxLength={40}
                  placeholder="版块名称"
                  value={createDraft.name}
                  onChange={(event) =>
                    setCreateDraft((current) => ({
                      ...current,
                      name: event.target.value,
                    }))
                  }
                />
              </label>
              <label className="label">
                描述
                <AutoTextarea
                  className="textarea"
                  maxLength={140}
                  placeholder="版块说明"
                  value={createDraft.description}
                  onChange={(event) =>
                    setCreateDraft((current) => ({
                      ...current,
                      description: event.target.value,
                    }))
                  }
                />
              </label>
              <label className="label">
                排序
                <Input
                  className="input"
                  min={0}
                  type="number"
                  value={createDraft.sortOrder}
                  onChange={(event) =>
                    setCreateDraft((current) => ({
                      ...current,
                      sortOrder: Number(event.target.value),
                    }))
                  }
                />
                <small className="field-hint">数值越小越靠前。</small>
              </label>
            </div>
            <div className="modal-foot">
              <div className="button-row">
                <Button
                  variant="secondary"
                  className="button secondary"
                  onClick={() => setShowCreateModal(false)}
                  type="button"
                >
                  取消
                </Button>
                <Button
                  className="button"
                  disabled={!createDraft.name.trim()}
                  type="submit"
                >
                  创建
                </Button>
              </div>
            </div>
          </form>
        </WorkbenchDialog>
      ) : null}
    </div>
  );
}
